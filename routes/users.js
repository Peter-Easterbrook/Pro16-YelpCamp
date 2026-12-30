const express = require('express');
const router = express.Router();
const passport = require('passport');
const catchAsync = require('../utils/catchAsync');
const users = require('../controllers/users');
const { storeReturnTo, isLoggedIn } = require('../middleware');

router
  .route('/register')
  .get(users.renderRegister)
  .post(catchAsync(users.register));

router
  .route('/login')
  .get(users.renderLogin)
  .post(
    storeReturnTo,
    (req, res, next) =>
      passport.authenticate('local', {
        failureFlash: req.t('flash.loginFailed'),
        failureRedirect: '/login',
      })(req, res, next),
    users.login
  );

router.get('/account', isLoggedIn, catchAsync(users.account));
router.post('/account/password', isLoggedIn, catchAsync(users.changePassword));

router.post('/demo', storeReturnTo, catchAsync(users.startDemo));
router.get('/logout', users.logout);

module.exports = router;
