const mongoose = require('mongoose');
const Review = require('./review');
const images = require('../utils/images');
const { FACILITIES, PITCHES, ADDED_BY } = require('../utils/campOptions');
const Schema = mongoose.Schema;

const ImageSchema = new Schema({
  url: String,
  filename: String,
});

for (const size of ['thumbnail', 'card', 'large']) {
  ImageSchema.virtual(size).get(function () {
    return images[size](this.url);
  });
}

const CampgroundSchema = new Schema({
  title: String,
  images: [ImageSchema],
  geometry: {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
    },
    coordinates: {
      type: [Number],
      required: true,
    },
  },
  price: Number, // euros per night
  description: String,
  location: String,
  // Optional details. Campgrounds saved before these existed simply don't have
  // them, and the pages say "not stated".
  facilities: [{ type: String, enum: FACILITIES }],
  pitches: [{ type: String, enum: PITCHES }],
  seasonFrom: { type: Number, min: 1, max: 12 }, // months
  seasonTo: { type: Number, min: 1, max: 12 },
  addedBy: { type: String, enum: ADDED_BY },
  website: String,
  author: {
    type: Schema.Types.ObjectId,
    ref: 'User',
  },
  // Set for visitors' entries: only this person sees them (utils/visitors.js)
  onlyFor: {
    type: Schema.Types.ObjectId,
    ref: 'User',
  },
  reviews: [
    {
      type: Schema.Types.ObjectId,
      ref: 'Review',
    },
  ],
});

CampgroundSchema.post('findOneAndDelete', async function (doc) {
  if (doc) {
    await Review.deleteMany({
      _id: {
        $in: doc.reviews,
      },
    });
  }
});

module.exports = mongoose.model('Campground', CampgroundSchema);
