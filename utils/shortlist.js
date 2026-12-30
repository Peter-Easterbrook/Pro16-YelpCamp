// Favourites and comparisons are lists of campground ids. Favourites live in
// the `favs` cookie, written by public/javascripts/shortlist.js, so they work
// without an account; both can also be passed in the address as ?ids=a,b,c.
const MAX_FAVOURITES = 30;
const MAX_COMPARE = 3;

const parseIds = (text, max) => {
  if (typeof text !== 'string') return [];
  const ids = text.split(/[,.]/).filter((id) => /^[0-9a-f]{24}$/.test(id));
  return [...new Set(ids)].slice(0, max);
};

const cookieFavourites = (req) =>
  parseIds(/(?:^|;\s*)favs=([^;]*)/.exec(req.headers.cookie || '')?.[1], MAX_FAVOURITES);

module.exports = { MAX_FAVOURITES, MAX_COMPARE, parseIds, cookieFavourites };
