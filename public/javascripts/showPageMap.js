// The small map on a campground's page. Expects `mapToken` and `campground`.
function showFailure() {
  const message = document.createElement('p');
  message.className = 'cp-map-failed';
  message.textContent = campground.failed;
  document.getElementById('map').replaceChildren(message);
}

try {
  mapboxgl.accessToken = mapToken;
  const map = new mapboxgl.Map({
    container: 'map',
    style: 'mapbox://styles/mapbox/outdoors-v12',
    center: campground.coordinates, // [lng, lat]
    zoom: 10,
    locale: campground.controls,
    cooperativeGestures: true, // so the page can still be scrolled past the map
  });
  campMap.prepare(map, map.getContainer(), showFailure);
  map.addControl(new mapboxgl.NavigationControl());
  new mapboxgl.Marker({ color: '#1f242d' })
    .setLngLat(campground.coordinates)
    .setPopup(new mapboxgl.Popup({ offset: 25 }).setText(campground.title))
    .addTo(map);
} catch {
  showFailure();
}
