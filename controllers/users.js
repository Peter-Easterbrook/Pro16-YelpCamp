const User = require('../models/user');
const Campground = require('../models/campground');
const Review = require('../models/review');
const visitors = require('../utils/visitors');
const search = require('../utils/campgroundSearch');

const MIN_PASSWORD = 8; // for new passwords; older, shorter ones keep working
const longEnough = (password) => typeof password === 'string' && password.length >= MIN_PASSWORD;

module.exports.renderRegister = (req, res) => {
  res.render('users/register', { minPassword: MIN_PASSWORD });
};

module.exports.register = async (req, res, next) => {
  try {
    const { email, username, password } = req.body;
    if (!longEnough(password)) {
      req.flash('error', req.t('error.newPassword', { n: MIN_PASSWORD }));
      return res.redirect('/register');
    }
    const user = new User({ email, username, visitor: true });
    const registeredUser = await User.register(user, password);
    req.login(registeredUser, (err) => {
      if (err) return next(err);
      req.flash('success', req.t('flash.welcome'));
      res.redirect('/campgrounds');
    });
  } catch (e) {
    const key =
      e.name === 'UserExistsError'
        ? 'flash.userExists'
        : e.code === 11000
          ? 'flash.emailExists'
          : 'flash.registerFailed';
    req.flash('error', req.t(key));
    res.redirect('/register');
  }
};

// "Try the demo": a private account for a day, without any form
module.exports.startDemo = async (req, res, next) => {
  if (req.user) return res.redirect('/account');
  const guest = await visitors.createGuest(req.t);
  req.login(guest, (err) => {
    if (err) return next(err);
    req.flash('success', req.t('flash.demoStarted'));
    res.redirect(res.locals.returnTo || '/account');
  });
};

module.exports.logout = async (req, res, next) => {
  const { user } = req;
  req.logout(async (err) => {
    if (err) return next(err);
    try {
      if (user?.expiresAt) await visitors.removeGuest(user);
    } catch (e) {
      return next(e);
    }
    req.flash('success', req.t(user?.expiresAt ? 'flash.demoEnded' : 'flash.goodbye'));
    res.redirect('/campgrounds');
  });
};

module.exports.renderLogin = (req, res) => {
  res.render('users/login');
};

module.exports.login = (req, res) => {
  req.flash('success', req.t('flash.welcomeBack'));
  const redirectUrl = res.locals.returnTo || '/campgrounds';
  res.redirect(redirectUrl);
};

module.exports.account = async (req, res) => {
  const [own, reviews] = await Promise.all([
    Campground.find({ author: req.user._id }, '_id').sort({ _id: -1 }),
    Review.find({ author: req.user._id }).sort({ _id: -1 }),
  ]);
  // A review doesn't know its campground, only the other way round
  const reviewed = await Campground.find({ reviews: { $in: reviews.map((r) => r._id) } }, 'title reviews');
  res.render('users/account', {
    camps: await search.byIds(own.map((c) => String(c._id)), req.user),
    written: reviews
      .map((review) => ({ review, camp: reviewed.find((c) => c.reviews.some((id) => id.equals(review._id))) }))
      .filter((r) => r.camp),
    minPassword: MIN_PASSWORD,
  });
};

module.exports.changePassword = async (req, res) => {
  const { password, newPassword } = req.body ?? {};
  if (!longEnough(newPassword)) {
    req.flash('error', req.t('error.newPassword', { n: MIN_PASSWORD }));
    return res.redirect('/account');
  }
  try {
    await req.user.changePassword(password, newPassword);
    req.flash('success', req.t('flash.passwordChanged'));
  } catch (e) {
    if (e.name !== 'IncorrectPasswordError' && e.name !== 'MissingPasswordError') throw e;
    req.flash('error', req.t('flash.passwordWrong'));
  }
  res.redirect('/account');
};
