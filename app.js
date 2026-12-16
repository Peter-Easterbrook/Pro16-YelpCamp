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

app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public')));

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
  'https://kit.fontawesome.com/',
  'https://cdnjs.cloudflare.com/',
  'https://cdn.jsdelivr.net',
  'https://res.cloudinary.com/onestep-webdev/',
];
const styleSrcUrls = [
  'https://kit-free.fontawesome.com/',
  'https://api.mapbox.com/',
  'https://api.tiles.mapbox.com/',
  'https://fonts.googleapis.com/',
  'https://use.fontawesome.com/',
  'https://cdn.jsdelivr.net',
];
const connectSrcUrls = [
  'https://api.mapbox.com/',
  'https://*.tiles.mapbox.com',
  'https://events.mapbox.com/',
  'https://res.cloudinary.com/onestep-webdev/',
  'https://cdn.jsdelivr.net/',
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
          'https://images.unsplash.com/',
        ],
        fontSrc: ["'self'", ...fontSrcUrls],
        mediaSrc: ['https://res.cloudinary.com/onestep-webdev/'],
        childSrc: ['blob:'],
        // defaultSrc is empty (block anything not listed), so the web manifest needs its own rule
        manifestSrc: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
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

app.get('/', (req, res) => {
  res.render('home');
});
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
  if (!err.message) err.message = 'Oh No, Something Went Wrong!';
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
