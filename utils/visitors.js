// This is a demo that anybody may try out, so what visitors add must not spoil
// the samples. Everything from a visitor's account carries `onlyFor` and is
// shown to that person alone. Accounts from before this rule are not marked as
// visitors: what they add is public, as before.
//
// Guests are visitors without a registration. Their account, and everything
// they added, is removed when they log out or after a day.
const { randomBytes } = require('crypto');
const User = require('../models/user');
const Campground = require('../models/campground');
const Review = require('../models/review');
const { deleteUploads } = require('../cloudinary');

const GUEST_HOURS = 24;
const MAX_GUESTS = 100; // at the same time; the oldest makes room for the next
const MAX_CAMPS = 5; // per visitor
const MAX_PHOTOS = 10; // per campground

// Database filter for what a person may see: everything public and their own
const visibleTo = (user) => ({ onlyFor: user ? { $in: [null, user._id] } : null });
// What a new campground or review of this person carries
const ownerMark = (user) => (user.visitor ? { onlyFor: user._id } : {});

// A campground of their own, so guests can try the owner's side straight away
const firstCampground = (t) => ({
  title: t('demo.campTitle'),
  location: 'Faaker See, Österreich',
  geometry: { type: 'Point', coordinates: [13.93, 46.575] },
  price: 32,
  description: t('demo.campText'),
  facilities: ['swim', 'power', 'kids'],
  pitches: ['tent', 'caravan', 'motorhome'],
  seasonFrom: 5,
  seasonTo: 9,
  addedBy: 'owner',
  images: [{ url: '/images/samples/pinienbucht.svg' }],
});

const removeGuest = async (user) => {
  if (!user.expiresAt) return; // never a registered account
  const own = { author: user._id, onlyFor: user._id };
  const [camps, reviews] = await Promise.all([Campground.find(own), Review.find(own, '_id')]);
  // Samples in the database point to pictures on this site, not to uploads
  await deleteUploads(camps.flatMap((c) => c.images).filter((img) => img.filename));
  await Campground.deleteMany(own);
  const ids = reviews.map((r) => r._id);
  if (ids.length) await Campground.updateMany({ reviews: { $in: ids } }, { $pull: { reviews: { $in: ids } } });
  await Review.deleteMany(own);
  await User.deleteOne({ _id: user._id });
};

// Runs whenever somebody starts a demo; there is no timer, because the server
// sleeps when nobody visits
const removeOldGuests = async () => {
  const guests = await User.find({ expiresAt: { $type: 'date' } }).sort({ expiresAt: 1 });
  const surplus = guests.length - (MAX_GUESTS - 1);
  const old = guests.filter((g, i) => i < surplus || g.expiresAt <= new Date());
  for (const guest of old) await removeGuest(guest);
};

// The account has no password, so nobody can log in to it from outside
const createGuest = async (t) => {
  await removeOldGuests();
  const username = `demo-${randomBytes(4).toString('hex')}`;
  const guest = await User.create({
    username,
    email: `${username}@example.invalid`,
    visitor: true,
    expiresAt: new Date(Date.now() + GUEST_HOURS * 60 * 60 * 1000),
  });
  await Campground.create({ ...firstCampground(t), author: guest._id, onlyFor: guest._id });
  return guest;
};

module.exports = { MAX_CAMPS, MAX_PHOTOS, visibleTo, ownerMark, createGuest, removeGuest };
