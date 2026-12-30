const Campground = require('../models/campground');
const Review = require('../models/review');
const { visibleTo, ownerMark } = require('../utils/visitors');

module.exports.createReview = async (req, res) => {
  const campground = await Campground.findOne({ _id: req.params.id, ...visibleTo(req.user) });
  if (!campground) {
    req.flash('error', req.t('flash.noCamp'));
    return res.redirect('/campgrounds');
  }
  const written = await Review.exists({ _id: { $in: campground.reviews }, author: req.user._id });
  if (written) {
    req.flash('error', req.t('flash.reviewExists'));
    return res.redirect(`/campgrounds/${campground._id}#reviews`);
  }
  const review = new Review(req.body.review);
  review.author = req.user._id;
  review.set(ownerMark(req.user));
  campground.reviews.push(review);
  await review.save();
  await campground.save();
  req.flash('success', req.t('flash.reviewCreated'));
  res.redirect(`/campgrounds/${campground._id}`);
};

module.exports.updateReview = async (req, res) => {
  const { id, reviewId } = req.params;
  await Review.findByIdAndUpdate(reviewId, req.body.review);
  req.flash('success', req.t('flash.reviewUpdated'));
  res.redirect(`/campgrounds/${id}`);
};

module.exports.deleteReview = async (req, res) => {
  const { id, reviewId } = req.params;
  await Campground.findByIdAndUpdate(id, { $pull: { reviews: reviewId } });
  await Review.findByIdAndDelete(reviewId);
  req.flash('success', req.t('flash.reviewDeleted'));
  res.redirect(`/campgrounds/${id}`);
};
