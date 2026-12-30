// Fills the LOCAL database with sample campgrounds and reviews. Wipes the
// campgrounds collection first, and the reviews that belonged to it.
//   node seeds/index.js
const mongoose = require('mongoose');
const Campground = require('../models/campground');
const Review = require('../models/review');
const User = require('../models/user');
const { campgrounds, reviews, image } = require('./samples');

// Test accounts for the local database only
const USERS = ['demo-betreiber', 'demo-camper'];
const PASSWORD = 'lokal-testen';

const findOrCreate = async (username) =>
  (await User.findOne({ username })) ??
  User.register(new User({ username, email: `${username}@example.com` }), PASSWORD);

const seedDB = async () => {
  const [owner, camper] = [await findOrCreate(USERS[0]), await findOrCreate(USERS[1])];
  const old = await Campground.find({}, 'reviews');
  await Review.deleteMany({ _id: { $in: old.flatMap((c) => c.reviews) } });
  await Campground.deleteMany({});

  for (const [i, sample] of campgrounds.entries()) {
    const [title, location, coordinates, price, facilities, pitches, season, addedBy, picture, description] = sample;
    // One to five reviews each; the last sample has none
    const count = i === campgrounds.length - 1 ? 0 : 1 + ((i * 3) % 5);
    const written = await Review.insertMany(
      Array.from({ length: count }, (_, n) => {
        const [rating, body] = reviews[(i + n) % reviews.length];
        return { rating, body, author: n % 2 ? owner._id : camper._id };
      })
    );
    await Campground.create({
      title,
      location,
      price,
      description,
      facilities,
      pitches,
      seasonFrom: season?.[0],
      seasonTo: season?.[1],
      addedBy,
      geometry: { type: 'Point', coordinates },
      images: [image(picture)],
      author: addedBy === 'owner' ? owner._id : camper._id,
      reviews: written.map((r) => r._id),
    });
  }
  console.log(`Added ${campgrounds.length} sample campgrounds`);
};

mongoose
  .connect('mongodb://localhost:27017/yelp-camp')
  .then(seedDB)
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
