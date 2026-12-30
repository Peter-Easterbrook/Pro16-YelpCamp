if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
  // Workaround: Node.js v25 c-ares fails to read DHCP DNS on Windows, falling
  // back to 127.0.0.1 (nothing listening). Force a working DNS server in dev.
  const dns = require('dns');
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}
const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const ejsMate = require('ejs-mate');
const session = require('express-session');
const flash = require('connect-flash');
const ExpressError = require('./utils/ExpressError');
const methodOverride = require('method-override');
const passport = require('passport');
const LocalStrategy = require('passport-local');
const User = require('./models/user');
const helmet = require('helmet');
const userRoutes = require('./routes/users');
const campgroundRoutes = require('./routes/campgrounds');
const reviewRoutes = require('./routes/reviews');
const { MongoStore } = require('connect-mongo');
const i18n = require('./utils/i18n');
const catchAsync = require('./utils/catchAsync');
const campgrounds = require('./controllers/campgrounds');
const { FACILITIES, PITCHES } = require('./utils/campOptions');
const { REGIONS } = require('./utils/geo');
const shortlist = require('./utils/shortlist');

const dbUrl = process.env.MONGODB_URL || 'mongodb://localhost:27017/yelp-camp';

mongoose.connect(dbUrl);
const db = mongoose.connection;
db.on('error', console.error.bind(console, 'connection error:'));
db.once('open', () => {
  console.log('Database connected');
});

const app = express();

app.engine('ejs', ejsMate);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Ask search engines not to index images shown on our pages. robots.txt can't
// do this: the campground photos are served from res.cloudinary.com, and a
// robots.txt only covers files on its own host.
app.use((req, res, next) => {
  res.set('X-Robots-Tag', 'noimageindex');
  next();
});

app.locals.FACILITIES = FACILITIES;
app.locals.PITCHES = PITCHES;
app.locals.REGIONS = REGIONS;
app.locals.images = require('./utils/images');

// Pictures, styles and scripts get the release in their address, so browsers
// can keep them without asking again and still fetch each new release. Anything
// asked for without it is checked for changes every time; otherwise a browser
// shows an old logo for as long as it was told to keep it.
const release = process.env.RENDER_GIT_COMMIT?.slice(0, 8) ?? Date.now().toString(36);
app.locals.asset = (file) => `${file}?v=${release}`;

app.use(
  express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, file) => {
      const versioned = process.env.NODE_ENV === 'production' && res.req.query.v;
      if (versioned) res.set('Cache-Control', 'public, max-age=31536000, immutable');
      else if (file.endsWith('.woff2')) res.set('Cache-Control', 'public, max-age=86400');
      else res.set('Cache-Control', 'no-cache');
    },
  }),
);
app.use(i18n);
app.use((req, res, next) => {
  res.locals.favourites = shortlist.cookieFavourites(req);
  next();
});
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));

// Custom mongo sanitize middleware (Express 5 compatible)
const sanitize = (obj) => {
  if (obj && typeof obj === 'object') {
    for (const key in obj) {
      if (key.startsWith('$') || key.includes('.')) {
        delete obj[key];
      } else if (typeof obj[key] === 'object') {
        sanitize(obj[key]);
      }
    }
  }
  return obj;
};
app.use((req, res, next) => {
  if (req.body) sanitize(req.body);
  if (req.params) sanitize(req.params);
  next();
});

const isProduction = process.env.NODE_ENV === 'production';

const secret = process.env.SECRET;
if (!secret) {
  if (isProduction) throw new Error('SECRET environment variable must be set');
  console.warn('SECRET not set; using an insecure development secret');
}
const sessionSecret = secret || 'thisshouldbeabettersecret!';

// Render terminates TLS at its proxy; trust it so secure cookies and req.secure work
if (isProduction) app.set('trust proxy', 1);

const store = MongoStore.create({
  mongoUrl: dbUrl,
  // New collection: documents in the old connect-mongodb-session 'sessions' collection use an incompatible format
  collectionName: 'app_sessions',
  touchAfter: 24 * 60 * 60,
});

store.on('error', function (e) {
  console.log('SESSION STORE ERROR', e);
});

const sessionConfig = {
  store,
  name: 'session',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    maxAge: 1000 * 60 * 60 * 24 * 7,
  },
};

app.use(session(sessionConfig));
app.use(flash());

const scriptSrcUrls = [
  'https://api.tiles.mapbox.com/',
  'https://api.mapbox.com/',
  'https://res.cloudinary.com/onestep-webdev/',
];
const styleSrcUrls = [
  'https://api.mapbox.com/',
  'https://api.tiles.mapbox.com/',
];
const connectSrcUrls = [
  'https://api.mapbox.com/',
  'https://*.tiles.mapbox.com',
  'https://events.mapbox.com/',
  'https://res.cloudinary.com/onestep-webdev/',
];
const fontSrcUrls = ['https://res.cloudinary.com/onestep-webdev/'];

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: [],
        connectSrc: ["'self'", ...connectSrcUrls],
        scriptSrc: ["'unsafe-inline'", "'self'", ...scriptSrcUrls],
        styleSrc: ["'self'", "'unsafe-inline'", ...styleSrcUrls],
        workerSrc: ["'self'", 'blob:'],
        objectSrc: [],
        imgSrc: [
          "'self'",
          'blob:',
          'data:',
          'https://res.cloudinary.com/onestep-webdev/', //SHOULD MATCH YOUR CLOUDINARY ACCOUNT!
        ],
        fontSrc: ["'self'", ...fontSrcUrls],
        mediaSrc: ['https://res.cloudinary.com/onestep-webdev/'],
        childSrc: ['blob:'],
        // defaultSrc is empty (block anything not listed), so the web manifest needs its own rule
        manifestSrc: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    // Helmet's default never says where a request comes from. The public Mapbox
    // token only works from our own address, so Mapbox refused map tiles (403)
    // that it didn't happen to have in its cache. Other sites get the address
    // without the path.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
);

app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));

passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

app.use((req, res, next) => {
  res.locals.currentUser = req.user || null;
  // Reading flash creates req.session.flash, which would save a session for every visitor
  const hasFlash = Boolean(req.session.flash);
  res.locals.success = hasFlash ? req.flash('success') : [];
  res.locals.error = hasFlash ? req.flash('error') : [];
  next();
});

app.use('/', userRoutes);
app.use('/campgrounds', campgroundRoutes);
app.use('/campgrounds/:id/reviews', reviewRoutes);

app.get('/', catchAsync(campgrounds.home));
app.get('/favourites', catchAsync(campgrounds.favourites));
app.get('/compare', catchAsync(campgrounds.compare));
app.get('/about', (req, res) => {
  res.render('about');
});

// Changed: use app-level middleware as catch-all instead of a route pattern
app.use((req, res, next) => {
  next(new ExpressError('Page Not Found', 404));
});

app.use((err, req, res, next) => {
  // Malformed ObjectId in the URL (e.g. /campgrounds/abc) means the page doesn't exist
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    err = new ExpressError('Page Not Found', 404);
  }
  const { statusCode = 500 } = err;
  // Only log server errors, not 404s
  if (statusCode >= 500) {
    console.error('Error:', err.message);
    console.error('Stack:', err.stack);
  }
  res.status(statusCode).render('error', { err });
});

const port = process.env.PORT || 3002;

app.listen(port, () => {
  console.log(`Serving on port ${port}`);
});
