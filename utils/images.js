// Cloudinary builds a resized copy when the size is part of the URL. Local
// sample pictures (/images/samples/*.svg) have no "/upload/" and stay as is.
const resize = (url, size) => url.replace('/upload/', `/upload/${size}/`);

module.exports = {
  PLACEHOLDER: '/images/samples/seewiese.svg',
  thumbnail: (url) => resize(url, 'w_200'),
  card: (url) => resize(url, 'c_fill,g_auto,w_600,h_450,f_auto,q_auto'),
  large: (url) => resize(url, 'c_fill,g_auto,w_1200,h_800,f_auto,q_auto'),
};
