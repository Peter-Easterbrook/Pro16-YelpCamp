const User = require('../models/user');

module.exports.renderRegister = (req, res) => {
  res.render('users/register');
};

module.exports.register = async (req, res, next) => {
  try {
    const { email, username, password } = req.body;
    const user = new User({ email, username });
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

module.exports.renderLogin = (req, res) => {
  res.render('users/login');
};

module.exports.login = (req, res) => {
  req.flash('success', req.t('flash.welcomeBack'));
  const redirectUrl = res.locals.returnTo || '/campgrounds';
  res.redirect(redirectUrl);
};
