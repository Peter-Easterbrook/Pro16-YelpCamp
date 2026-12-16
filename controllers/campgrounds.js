const Campground = require('../models/campground');
const mbxGeocoding = require('@mapbox/mapbox-sdk/services/geocoding');
const mapBoxToken = process.env.MAPBOX_TOKEN;
const geocoder = mbxGeocoding({ accessToken: mapBoxToken });

const { cloudinary, deleteUploads } = require('../cloudinary');
const parseCoordinates = require('../utils/parseCoordinates');

module.exports.index = async (req, res) => {
  const campgrounds = await Campground.find({});
  res.render('campgrounds/index', { campgrounds });
};

module.exports.renderNewForm = (req, res) => {
  res.render('campgrounds/new');
};

// Place names go into the location field, which the Joi escapeHTML rule
// re-checks on every edit, so drop the characters it would reject
const toSafeText = (text) => text.replace(/[<>]/g, '');

const formatCoordinates = ({ lat, lng }) =>
  `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? 'S' : 'N'}, ` +
  `${Math.abs(lng).toFixed(5)}° ${lng < 0 ? 'W' : 'E'}`;

// Resolves the location field to { geometry, location } or { error }.
// Coordinates (in either order) are used exactly as typed, and the stored
// location text becomes the nearest place name; anything else is geocoded.
const geocode = async (location) => {
  const coords = parseCoordinates(location);
  if (coords?.error) return { error: coords.error };
  if (coords) {
    const geoData = await geocoder
      .reverseGeocode({ query: [coords.lng, coords.lat] })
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
    .forwardGeocode({ query: location, limit: 1 })
    .send();
  const feature = geoData.body.features[0];
  if (!feature?.geometry) {
    return { error: 'Could not find that location. Please try a different one.' };
  }
  return { geometry: feature.geometry, location, match: feature.place_name };
};

// Live preview for the location field on the new/edit forms: runs the same
// lookup a save would, so what the preview shows is what gets stored
module.exports.locate = async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2 || q.length > 200) {
    return res.status(400).json({ error: 'Enter a place name or coordinates.' });
  }
  const place = await geocode(q);
  if (place.error) return res.json({ error: place.error });
  const [lng, lat] = place.geometry.coordinates;
  res.json({
    lat,
    lng,
    // For coordinates: the stored text; for a search: what Mapbox matched
    place: place.match ?? place.location,
    coordinates: place.coordinates ?? null,
    ambiguous: Boolean(place.ambiguous),
  });
};

const locationNotFound = async (req, res, redirectUrl, message) => {
  // Don't leave the just-uploaded images orphaned on Cloudinary
  await deleteUploads(req.files);
  req.flash('error', message);
  res.redirect(redirectUrl);
};

module.exports.createCampground = async (req, res) => {
  const place = await geocode(req.body.campground.location);
  if (place.error) {
    return locationNotFound(req, res, '/campgrounds/new', place.error);
  }
  const campground = new Campground(req.body.campground);
  campground.geometry = place.geometry;
  campground.location = place.location;
  campground.images = req.files.map((f) => ({
    url: f.path,
    filename: f.filename,
  }));
  campground.author = req.user._id;
  await campground.save();
  req.flash('success', 'Successfully made a new campground!');
  res.redirect(`/campgrounds/${campground._id}`);
};

module.exports.showCampground = async (req, res) => {
  const campground = await Campground.findById(req.params.id)
    .populate({
      path: 'reviews',
      populate: {
        path: 'author',
      },
    })
    .populate('author');
  if (!campground) {
    req.flash('error', 'Cannot find that campground!');
    return res.redirect('/campgrounds');
  }
  res.render('campgrounds/show', { campground });
};

module.exports.renderEditForm = async (req, res) => {
  const { id } = req.params;
  const campground = await Campground.findById(id);
  if (!campground) {
    req.flash('error', 'Cannot find that campground!');
    return res.redirect('/campgrounds');
  }
  res.render('campgrounds/edit', { campground });
};

module.exports.updateCampground = async (req, res) => {
  const { id } = req.params;
  const campground = await Campground.findById(id);
  const { location } = req.body.campground;
  let place;
  if (location !== campground.location) {
    place = await geocode(location);
    if (place.error) {
      return locationNotFound(req, res, `/campgrounds/${id}/edit`, place.error);
    }
  }
  campground.set(req.body.campground);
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
  req.flash('success', 'Successfully updated campground!');
  res.redirect(`/campgrounds/${campground._id}`);
};

module.exports.deleteCampground = async (req, res) => {
  const { id } = req.params;
  await Campground.findByIdAndDelete(id);
  req.flash('success', 'Successfully deleted campground');
  res.redirect('/campgrounds');
};
