const express = require('express');
const router = express.Router();
const campgrounds = require('../controllers/campgrounds');
const catchAsync = require('../utils/catchAsync');
const { isLoggedIn, isAuthor, validateCampground, rejectForm } = require('../middleware');
const multer = require('multer');
const { storage } = require('../cloudinary');
const { MAX_PHOTOS } = require('../utils/visitors');
const receive = multer({ storage, limits: { files: MAX_PHOTOS, fileSize: 10 * 1024 * 1024 } }).array('image');

// Too many or too large photos show the form again. Multer has already removed
// the ones that got through.
const uploadPhotos = (req, res, next) =>
  receive(req, res, (err) => {
    if (!(err instanceof multer.MulterError)) return next(err);
    req.files = [];
    rejectForm(req, res, { photos: 'error.photos' }).catch(next);
  });

router
  .route('/')
  .get(catchAsync(campgrounds.index))
  .post(
    isLoggedIn,
    catchAsync(campgrounds.hasRoom),
    uploadPhotos,
    validateCampground,
    catchAsync(campgrounds.createCampground)
  );

router.get('/new', isLoggedIn, catchAsync(campgrounds.hasRoom), campgrounds.renderNewForm);

// Must come before '/:id', or 'locate' would be read as a campground id
router.get('/locate', isLoggedIn, catchAsync(campgrounds.locate));

router
  .route('/:id')
  .get(catchAsync(campgrounds.showCampground))
  .put(
    isLoggedIn,
    isAuthor,
    uploadPhotos,
    validateCampground,
    catchAsync(campgrounds.updateCampground)
  )
  .delete(isLoggedIn, isAuthor, catchAsync(campgrounds.deleteCampground));

router.get(
  '/:id/edit',
  isLoggedIn,
  isAuthor,
  catchAsync(campgrounds.renderEditForm)
);

router.post('/:id/enquiry', catchAsync(campgrounds.enquire));

module.exports = router;
