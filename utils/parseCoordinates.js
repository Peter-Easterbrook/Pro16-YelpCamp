// Recognises a coordinate pair typed into the location field, in either order.
//
//   "46.8027, 9.8235"        -> lat, lng (Google Maps order, the default)
//   "9.8235, 46.8027"        -> still lat, lng, since both fit as a latitude
//   "-120.5, 38.2"           -> lng, lat, because 120.5 can only be a longitude
//   "9.8235E 46.8027N"       -> letters decide: lng, lat
//   "46.8027° S, 9.8235° W"  -> S/W make the values negative
//
// Returns { lat, lng, ambiguous } for a valid pair, null when the text isn't a coordinate
// pair at all (so it should be geocoded as a place name), or { error } when it
// looks like coordinates but can't be valid ones.

const NUM = String.raw`([NSEW])?\s*(-?\d+(?:\.\d+)?)\s*°?\s*([NSEW])?`;
const PAIR = new RegExp(String.raw`^\s*${NUM}\s*[,;\s]\s*${NUM}\s*$`, 'i');

const parseCoordinates = (text) => {
  const m = PAIR.exec(text);
  if (!m) return null;

  const parts = [
    { value: Number(m[2]), dir: (m[1] || m[3] || '').toUpperCase() },
    { value: Number(m[5]), dir: (m[4] || m[6] || '').toUpperCase() },
  ];
  if (parts.some((p) => p.dir && p.value < 0)) {
    return { error: 'Use either a minus sign or N/S/E/W, not both.' };
  }
  for (const p of parts) {
    if (p.dir === 'S' || p.dir === 'W') p.value = -p.value;
  }

  const isLat = (p) => p.dir === 'N' || p.dir === 'S';
  const isLng = (p) => p.dir === 'E' || p.dir === 'W';
  let lat;
  let lng;
  if (isLat(parts[0]) || isLng(parts[1])) [lat, lng] = parts;
  else if (isLng(parts[0]) || isLat(parts[1])) [lng, lat] = parts;
  else if (Math.abs(parts[0].value) > 90) [lng, lat] = parts;
  else [lat, lng] = parts;

  if (isLat(lat) && isLat(lng)) return { error: 'Give one latitude (N/S) and one longitude (E/W).' };
  if (isLng(lat) && isLng(lng)) return { error: 'Give one latitude (N/S) and one longitude (E/W).' };
  if (Math.abs(lat.value) > 90 || Math.abs(lng.value) > 180) {
    return { error: 'Those coordinates are out of range.' };
  }
  // Without letters, two values that both fit as a latitude could be either way round
  const ambiguous =
    !parts[0].dir &&
    !parts[1].dir &&
    parts.every((p) => Math.abs(p.value) <= 90) &&
    parts[0].value !== parts[1].value;
  return { lat: lat.value, lng: lng.value, ambiguous };
};

module.exports = parseCoordinates;
