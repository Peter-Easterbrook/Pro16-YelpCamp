const { campgroundSchema, reviewSchema } = require('./schemas.js');
const Campground = require('./models/campground');
const Review = require('./models/review');
const { deleteUploads } = require('./cloudinary');

module.exports.isLoggedIn = (req, res, next) => {
  if (!req.isAuthenticated()) {
    // Only GET URLs can be revisited after login; a POST/PUT/DELETE target would 404
    if (req.method === 'GET') req.session.returnTo = req.originalUrl;
    req.flash('error', req.t('flash.loginFirst'));
    return res.redirect('/login');
  }
  next();
};

// Passport 0.6+ regenerates the session on login, wiping returnTo, so keep a copy on res.locals
module.exports.storeReturnTo = (req, res, next) => {
  if (req.session.returnTo) {
    res.locals.returnTo = req.session.returnTo;
  }
  next();
};

// Turns Joi's result into { field: message key }, one message per field
const fieldErrors = (error) => {
  const errors = {};
  for (const { type, path } of error.details) {
    const field = path.at(-1);
    if (type === 'object.and') errors.season = 'error.season';
    else if (type === 'string.escapeHTML') errors[field] = 'error.tags';
    else if (field?.startsWith?.('season')) errors.season = 'error.season';
    else errors[field] ??= `error.${field}`;
  }
  return errors;
};

// Shows the add or edit form again with everything the person typed. Photos
// can't be put back into a form, so the ones just uploaded are removed.
const rejectForm = async (req, res, errors) => {
  await deleteUploads(req.files);
  const { id } = req.params;
  res.status(400).render(`campgrounds/${id ? 'edit' : 'new'}`, {
    campground: { ...req.body.campground, _id: id, images: id ? (await Campground.findById(id)).images : [] },
    errors,
    hadPhotos: Boolean(req.files?.length),
  });
};
module.exports.rejectForm = rejectForm;

module.exports.validateCampground = async (req, res, next) => {
  const { error, value } = campgroundSchema.validate(req.body, { abortEarly: false });
  if (error) return rejectForm(req, res, fieldErrors(error));
  req.body = value;
  next();
};

module.exports.isAuthor = async (req, res, next) => {
  const { id } = req.params;
  const campground = await Campground.findById(id);
  if (!campground) {
    req.flash('error', req.t('flash.noCamp'));
    return res.redirect('/campgrounds');
  }
  if (!campground.author?.equals(req.user._id)) {
    req.flash('error', req.t('flash.noPermission'));
    return res.redirect(`/campgrounds/${id}`);
  }
  next();
};

module.exports.isReviewAuthor = async (req, res, next) => {
  const { id, reviewId } = req.params;
  const review = await Review.findById(reviewId);
  if (!review) {
    req.flash('error', req.t('flash.noReview'));
    return res.redirect(`/campgrounds/${id}`);
  }
  if (!review.author?.equals(req.user._id)) {
    req.flash('error', req.t('flash.noPermission'));
    return res.redirect(`/campgrounds/${id}`);
  }
  next();
};

// The page checks the same rules before sending, so this only catches forms
// sent without JavaScript
module.exports.validateReview = (req, res, next) => {
  const { error, value } = reviewSchema.validate(req.body);
  if (error) {
    const { type, path } = error.details[0];
    const key =
      type === 'string.escapeHTML' ? 'error.tags' : path.at(-1) === 'body' ? 'error.reviewBody' : 'error.stars';
    req.flash('error', req.t(key));
    return res.redirect(`/campgrounds/${req.params.id}#review-form`);
  }
  req.body = value;
  next();
};
