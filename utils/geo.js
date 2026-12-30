// Rough boxes are enough for "where in the world" links: campgrounds are
// points, and nobody needs an exact border here. The first match counts.
const REGIONS = {
  'north-america': ([lng, lat]) => lng < -32 && (lat >= 13 || (lat >= 7 && lng < -77.5)),
  oceania: ([lng, lat]) => (lng >= 110 || lng < -120) && lat < -10,
  'south-america': ([lng]) => lng < -32,
  // Without north-west Africa, Turkey and the Middle East, but with Cyprus
  europe: ([lng, lat]) =>
    (lat > 34 &&
      lng < 45 &&
      !(lat < 37.6 && lng > -1.5 && lng < 11.5) &&
      !(lat < 35.95 && lng < 11.5) &&
      !(lat < 41 && lng > 27)) ||
    (lat > 34.4 && lat < 35.8 && lng > 32 && lng < 34.7),
  africa: ([lng, lat]) => lng < 58 && lat < 37.7 && !(lng > 34.2 && lat > 12.7) && !(lng > 25 && lat > 32),
  asia: () => true,
};

const regionOf = (coordinates) =>
  Object.keys(REGIONS).find((name) => REGIONS[name](coordinates));

const rad = (deg) => (deg * Math.PI) / 180;
const distanceKm = ([lng1, lat1], [lng2, lat2]) => {
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};

module.exports = { REGIONS: Object.keys(REGIONS), regionOf, distanceKm };
