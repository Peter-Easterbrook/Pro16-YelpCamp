const Campground = require('../models/campground');
const mbxGeocoding = require('@mapbox/mapbox-sdk/services/geocoding');
const mapBoxToken = process.env.MAPBOX_TOKEN;
const geocoder = mbxGeocoding({ accessToken: mapBoxToken });

const { cloudinary, deleteUploads } = require('../cloudinary');
const parseCoordinates = require('../utils/parseCoordinates');
const search = require('../utils/campgroundSearch');
const { MAX_FAVOURITES, MAX_COMPARE, parseIds } = require('../utils/shortlist');
const { MAX_CAMPS, MAX_PHOTOS, visibleTo, ownerMark } = require('../utils/visitors');
const { rejectForm } = require('../middleware');

module.exports.home = async (req, res) => {
  const camps = await search.find(search.readQuery({}), req.user);
  // Popular: the most reviewed of the well rated ones
  const top = camps
    .filter((c) => c.ratingAvg >= 4)
    .sort((a, b) => b.ratingCount - a.ratingCount)
    .slice(0, 3);
  res.render('home', { top, regions: search.countRegions(camps), features: search.toFeatures(camps) });
};

module.exports.index = async (req, res) => {
  const query = search.readQuery(req.query);
  const highestPrice = await search.highestPrice(req.user);
  // The slider's end position means "any price"
  if (query.price >= highestPrice) query.price = null;
  const camps = await search.find(query, req.user);
  const pages = Math.max(1, Math.ceil(camps.length / search.PAGE_SIZE));
  const page = Math.min(query.page, pages);
  res.render('campgrounds/index', {
    query,
    highestPrice,
    ratings: search.RATINGS,
    sorts: search.SORTS,
    total: camps.length,
    camps: camps.slice((page - 1) * search.PAGE_SIZE, page * search.PAGE_SIZE),
    features: search.toFeatures(camps),
    page,
    pages,
  });
};

// Your own list, or one somebody shared: /favourites?ids=a,b,c
module.exports.favourites = async (req, res) => {
  const shared = parseIds(req.query.ids, MAX_FAVOURITES);
  const camps = await search.byIds(shared.length ? shared : res.locals.favourites, req.user);
  res.render('campgrounds/favourites', { camps, shared: Boolean(shared.length) });
};

module.exports.compare = async (req, res) => {
  const camps = await search.byIds(parseIds(req.query.ids, MAX_COMPARE), req.user);
  res.render('campgrounds/compare', { camps });
};

// Demo only: checks the form and thanks the visitor. Nothing is sent or stored.
module.exports.enquire = async (req, res) => {
  const { email, message } = req.body ?? {};
  const complete = [email, message].every((v) => typeof v === 'string' && v.trim());
  req.flash(complete ? 'success' : 'error', req.t(complete ? 'flash.enquiry' : 'flash.enquiryIncomplete'));
  res.redirect(`/campgrounds/${req.params.id}`);
};

module.exports.renderNewForm = (req, res) => {
  res.render('campgrounds/new', { campground: { images: [] }, errors: {}, hadPhotos: false });
};

// Place names go into the location field, which the Joi escapeHTML rule
// re-checks on every edit, so drop the characters it would reject
const toSafeText = (text) => text.replace(/[<>]/g, '');

const formatCoordinates = ({ lat, lng }) =>
  `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? 'S' : 'N'}, ` +
  `${Math.abs(lng).toFixed(5)}° ${lng < 0 ? 'W' : 'E'}`;

// Resolves the location field to { geometry, location } or { error }, where
// error is a message key from locales/*.json.
// Coordinates (in either order) are used exactly as typed, and the stored
// location text becomes the nearest place name; anything else is geocoded.
const geocode = async (location, lang) => {
  const coords = parseCoordinates(location);
  if (coords?.error) return { error: coords.error };
  if (coords) {
    const geoData = await geocoder
      .reverseGeocode({ query: [coords.lng, coords.lat], language: [lang] })
      .send();
    const placeName = geoData.body.features[0]?.place_name;
    return {
      geometry: { type: 'Point', coordinates: [coords.lng, coords.lat] },
      location: placeName ? toSafeText(placeName) : formatCoordinates(coords),
      coordinates: formatCoordinates(coords),
      ambiguous: coords.ambiguous,
    };
  }
  const geoData = await geocoder
    .forwardGeocode({ query: location, limit: 1, language: [lang] })
    .send();
  const feature = geoData.body.features[0];
  if (!feature?.geometry) {
    return { error: 'error.placeNotFound' };
  }
  return { geometry: feature.geometry, location, match: feature.place_name, bounds: feature.bbox };
};

// Live preview for the location field on the new/edit forms: runs the same
// lookup a save would, so what the preview shows is what gets stored
module.exports.locate = async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2 || q.length > 200) {
    return res.status(400).json({ error: req.t('error.placeShort') });
  }
  const place = await geocode(q, res.locals.lang);
  if (place.error) return res.json({ error: req.t(place.error) });
  const [lng, lat] = place.geometry.coordinates;
  res.json({
    lat,
    lng,
    // For coordinates: the stored text; for a search: what Mapbox matched
    place: place.match ?? place.location,
    coordinates: place.coordinates ?? null,
    bounds: place.bounds ?? null,
    ambiguous: Boolean(place.ambiguous),
  });
};

// Every editable field is listed, so a box that was unticked or emptied is
// also cleared in the database
const formFields = ({ title, price, description, facilities, pitches, seasonFrom, seasonTo, addedBy, website }) => ({
  title,
  price,
  description,
  facilities: facilities ?? [],
  pitches: pitches ?? [],
  seasonFrom,
  seasonTo,
  addedBy,
  website,
});

// Visitors can add a few campgrounds, not fill the database
module.exports.hasRoom = async (req, res, next) => {
  if (req.user.visitor && (await Campground.countDocuments({ author: req.user._id })) >= MAX_CAMPS) {
    req.flash('error', req.t('flash.campLimit', { n: MAX_CAMPS }));
    return res.redirect('/account');
  }
  next();
};

module.exports.createCampground = async (req, res) => {
  const place = await geocode(req.body.campground.location, res.locals.lang);
  if (place.error) return rejectForm(req, res, { location: place.error });
  const campground = new Campground(formFields(req.body.campground));
  campground.geometry = place.geometry;
  campground.location = place.location;
  campground.images = req.files.map((f) => ({
    url: f.path,
    filename: f.filename,
  }));
  campground.author = req.user._id;
  campground.set(ownerMark(req.user));
  await campground.save();
  req.flash('success', req.t('flash.created'));
  res.redirect(`/campgrounds/${campground._id}`);
};

module.exports.showCampground = async (req, res) => {
  const campground = await Campground.findOne({ _id: req.params.id, ...visibleTo(req.user) })
    .populate({
      path: 'reviews',
      match: visibleTo(req.user),
      options: { sort: { _id: -1 } },
      // Names only: email addresses must never reach the page
      populate: { path: 'author', select: 'username' },
    })
    .populate('author', 'username');
  if (!campground) {
    req.flash('error', req.t('flash.noCamp'));
    return res.redirect('/campgrounds');
  }
  const ratings = campground.reviews.map((r) => r.rating);
  const isMine = (r) => Boolean(req.user) && r.author?._id.equals(req.user._id);
  res.render('campgrounds/show', {
    campground,
    ratingAvg: ratings.length ? ratings.reduce((a, b) => a + b) / ratings.length : null,
    stars: [5, 4, 3, 2, 1].map((n) => ({ n, count: ratings.filter((r) => r === n).length })),
    // One review per person: whoever has written one edits it (the newest, for
    // people who wrote several before this rule)
    myReview: campground.reviews.find(isMine) ?? null,
    nearby: await search.nearby(campground, req.user),
  });
};

module.exports.renderEditForm = async (req, res) => {
  const { id } = req.params;
  const campground = await Campground.findById(id);
  if (!campground) {
    req.flash('error', req.t('flash.noCamp'));
    return res.redirect('/campgrounds');
  }
  res.render('campgrounds/edit', { campground, errors: {}, hadPhotos: false });
};

module.exports.updateCampground = async (req, res) => {
  const { id } = req.params;
  const campground = await Campground.findById(id);
  // Checked here because only now both numbers are known
  if (req.files.length && campground.images.length + req.files.length > MAX_PHOTOS) {
    return rejectForm(req, res, { photos: 'error.photos' });
  }
  const { location } = req.body.campground;
  let place;
  if (location !== campground.location) {
    place = await geocode(location, res.locals.lang);
    if (place.error) return rejectForm(req, res, { location: place.error });
  }
  campground.set(formFields(req.body.campground));
  if (place) {
    campground.geometry = place.geometry;
    campground.location = place.location;
  }
  const imgs = req.files.map((f) => ({ url: f.path, filename: f.filename }));
  campground.images.push(...imgs);
  // Only delete images that belong to this campground, never arbitrary Cloudinary IDs
  const toDelete = campground.images.filter((img) =>
    req.body.deleteImages?.includes(img.filename)
  );
  campground.images = campground.images.filter((img) => !toDelete.includes(img));
  await campground.save();
  await Promise.all(
    toDelete.map((img) => cloudinary.uploader.destroy(img.filename))
  );
  req.flash('success', req.t('flash.updated'));
  res.redirect(`/campgrounds/${campground._id}`);
};

module.exports.deleteCampground = async (req, res) => {
  const { id } = req.params;
  await Campground.findByIdAndDelete(id);
  req.flash('success', req.t('flash.deleted'));
  res.redirect('/campgrounds');
};
