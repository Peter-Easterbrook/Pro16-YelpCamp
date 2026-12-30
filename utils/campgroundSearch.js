// Everything behind the campground list: reads the query string, finds the
// matching campgrounds and adds each one's average rating.
const Campground = require('../models/campground');
const { Types } = require('mongoose');
const { FACILITIES } = require('./campOptions');
const { visibleTo } = require('./visitors');
const { REGIONS, regionOf, distanceKm } = require('./geo');

const PAGE_SIZE = 24;
const RATINGS = [4, 4.5];
const SORTS = {
  rating: { ratingAvg: -1, ratingCount: -1, _id: -1 },
  price: { hasPrice: -1, price: 1, _id: -1 },
  name: { sortName: 1, _id: -1 },
  new: { _id: -1 },
};

// "Osterreich" should find "Österreich" and the other way round
const ACCENTS = ['aàáâãäåā', 'cçćč', 'eèéêëēě', 'iìíîïī', 'nñńň', 'oòóôõöøō', 'sśšș', 'uùúûüůū', 'yýÿ', 'zźżž'];
const looseRegex = (text) =>
  [...text.toLowerCase()]
    .map((c) => {
      const group = ACCENTS.find((letters) => letters.includes(c));
      return group ? `[${group}]` : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');

const fold = (text) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ø', 'o');

// Locations are stored in whatever language they were typed in, so a search for
// a country tries its German and English names
const countries = [];
const names = ['de', 'en'].map((l) => new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }));
for (let i = 0; i < 26 * 26; i++) {
  const code = String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26));
  const found = names.map((n) => n.of(code)).filter(Boolean);
  if (found.length && code !== 'ZZ') countries.push({ code, names: [...new Set(found)] });
}
const ALIASES = { usa: 'US', us: 'US', amerika: 'US', america: 'US', uk: 'GB', england: 'GB', grossbritannien: 'GB', holland: 'NL' };
// Older American listings say "Fresno, California" without a country
const US_STATES = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming';

const countryPatterns = (q) => {
  const wanted = fold(q).replaceAll('ß', 'ss');
  const code = ALIASES[wanted];
  const country = countries.find(
    (c) => c.code === code || c.names.some((n) => fold(n).replaceAll('ß', 'ss') === wanted)
  );
  if (!country) return [];
  const patterns = country.names.map((n) => `(^|[\\s,(])${looseRegex(n)}($|[\\s,)])`);
  if (country.code === 'US') patterns.push('(^|[\\s,(])USA?($|[\\s,)])', `, (${US_STATES})$`);
  if (country.code === 'GB') patterns.push('England|Scotland|Wales|Schottland');
  return patterns;
};

const textMatch = (q) => {
  const words = q.split(/[\s,]+/).filter(Boolean);
  const everyWord = words.map((word) => {
    const rx = { $regex: looseRegex(word), $options: 'i' };
    return { $or: [{ title: rx }, { location: rx }] };
  });
  const byCountry = countryPatterns(q).map((p) => ({ location: { $regex: p, $options: 'i' } }));
  return { $or: [...(everyWord.length ? [{ $and: everyWord }] : []), ...byCountry] };
};

// Anything unexpected in the address falls back to "no filter"
const readQuery = (query) => {
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const price = Number(text(query.price));
  const rating = Number(text(query.rating));
  const page = Number.parseInt(text(query.page), 10);
  return {
    q: text(query.q).slice(0, 100),
    price: price > 0 && Number.isFinite(price) ? price : null,
    rating: RATINGS.includes(rating) ? rating : null,
    region: REGIONS.includes(query.region) ? query.region : null,
    fac: FACILITIES.filter((f) => [query.fac].flat().includes(f)),
    sort: Object.hasOwn(SORTS, text(query.sort)) ? query.sort : 'rating',
    page: page > 0 ? page : 1,
  };
};

// The pipeline runs as one query, so ratings are always current and older
// campgrounds need no migration
const withRatings = (match, user, then = []) =>
  Campground.aggregate([
    { $match: { $and: [visibleTo(user), match] } },
    { $lookup: { from: 'reviews', localField: 'reviews', foreignField: '_id', as: 'found' } },
    // Other visitors' reviews don't count, see utils/visitors.js
    {
      $addFields: {
        found: {
          $filter: {
            input: '$found',
            as: 'review',
            cond: { $in: [{ $ifNull: ['$$review.onlyFor', null] }, [null, user?._id ?? null]] },
          },
        },
      },
    },
    {
      $project: {
        title: 1,
        location: 1,
        price: 1,
        facilities: 1,
        pitches: 1,
        seasonFrom: 1,
        seasonTo: 1,
        coordinates: '$geometry.coordinates',
        image: { $arrayElemAt: ['$images.url', 0] },
        ratingAvg: { $avg: '$found.rating' },
        ratingCount: { $size: '$found' },
        onlyFor: 1,
        sortName: { $toLower: '$title' },
        hasPrice: { $gte: ['$price', 0] },
      },
    },
    ...then,
  ]);

const find = async ({ q, price, rating, fac, sort, region }, user) => {
  const match = {};
  if (q) Object.assign(match, textMatch(q));
  if (price) match.price = { $lte: price };
  if (fac.length) match.facilities = { $all: fac };
  const camps = await withRatings(match, user, [
    ...(rating ? [{ $match: { ratingAvg: { $gte: rating } } }] : []),
    { $sort: SORTS[sort] },
  ]);
  return region ? camps.filter((c) => c.coordinates && regionOf(c.coordinates) === region) : camps;
};

// In the order of the list, leaving out campgrounds deleted in the meantime
const byIds = async (ids, user) => {
  if (!ids.length) return [];
  const camps = await withRatings({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) } }, user);
  return ids.map((id) => camps.find((c) => String(c._id) === id)).filter(Boolean);
};

const NEARBY_KM = 500;
const nearby = async ({ _id, geometry }, user, limit = 3) => {
  const camps = await withRatings({ _id: { $ne: _id } }, user);
  return camps
    .filter((c) => c.coordinates?.length === 2)
    .map((c) => ({ ...c, km: distanceKm(geometry.coordinates, c.coordinates) }))
    .filter((c) => c.km <= NEARBY_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
};

// How many campgrounds each part of the world has, for the start page
const countRegions = (camps) => {
  const found = camps.filter((c) => c.coordinates?.length === 2).map((c) => regionOf(c.coordinates));
  return REGIONS.map((name) => ({ name, count: found.filter((r) => r === name).length }))
    .filter((r) => r.count)
    .sort((a, b) => b.count - a.count);
};

// Only what the globe shows: this ends up in the page source
const toFeatures = (camps) =>
  camps
    .filter((c) => c.coordinates?.length === 2)
    .map((c) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: c.coordinates },
      properties: {
        id: String(c._id),
        title: c.title,
        location: c.location,
        price: c.price ?? null,
        rating: c.ratingAvg ?? null,
      },
    }));

const highestPrice = async (user) => {
  const [top] = await Campground.find({ ...visibleTo(user), price: { $gte: 0 } }).sort({ price: -1 }).limit(1).select('price');
  return Math.max(10, Math.ceil((top?.price ?? 0) / 5) * 5);
};

module.exports = { PAGE_SIZE, RATINGS, SORTS: Object.keys(SORTS), readQuery, find, byIds, nearby, countRegions, toFeatures, highestPrice };
