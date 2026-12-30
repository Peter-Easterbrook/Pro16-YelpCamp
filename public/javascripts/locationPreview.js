// Live preview for the location field on the new/edit campground forms.
// Asks the server (/campgrounds/locate) where the text resolves to, using the
// same lookup a save would, and shows it on a small map, which starts with the
// saved place or the whole world. The pin can be dragged to the exact spot.
// Expects `mapToken` and `mapText`.
(() => {
  const input = document.querySelector('#location');
  const preview = document.querySelector('#location-preview');
  if (!input || !preview) return;

  const mapEl = preview.querySelector('.cp-preview-map');
  const text = preview.querySelector('[data-text]');
  const swapBtn = preview.querySelector('button');

  let map;
  let marker;
  let timer;
  let controller;

  const show = (message, isError = false) => {
    text.textContent = message;
    text.classList.toggle('cp-error', isError);
  };

  // No place known: the pin goes, the map stays where it is
  const clear = (message = '', isError = false) => {
    show(message, isError);
    swapBtn.hidden = true;
    marker?.remove();
  };

  const showOnMap = ({ lng, lat, bounds, coordinates }) => {
    if (!map) return;
    marker.setLngLat([lng, lat]).addTo(map);
    // A country needs another distance than a village: Mapbox sends the edges
    if (bounds) map.fitBounds(bounds, { padding: 24, maxZoom: 12, animate: false });
    else map.jumpTo({ center: [lng, lat], zoom: coordinates ? 13 : 11 });
  };

  const start = () => {
    const saved = preview.dataset.lng && [Number(preview.dataset.lng), Number(preview.dataset.lat)];
    try {
      mapboxgl.accessToken = mapToken;
      map = new mapboxgl.Map({
        container: mapEl,
        style: 'mapbox://styles/mapbox/outdoors-v12',
        projection: 'mercator',
        center: saved || [12, 30],
        zoom: saved ? 11 : 0.6,
        locale: mapText.controls,
        cooperativeGestures: true,
      });
    } catch {
      mapEl.hidden = true; // the form works without its map
      return;
    }
    campMap.prepare(map, mapEl, () => (mapEl.hidden = true));
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
    marker = new mapboxgl.Marker({ color: '#1f242d', draggable: true });
    if (saved) marker.setLngLat(saved).addTo(map);
    marker.on('dragend', () => {
      const { lng, lat } = marker.getLngLat().wrap();
      input.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      lookup();
    });
  };

  const lookup = async () => {
    const q = input.value.trim();
    controller?.abort();
    if (q.length < 2) return clear();

    controller = new AbortController();
    show(preview.dataset.lookup);
    swapBtn.hidden = true;
    try {
      const res = await fetch(`/campgrounds/locate?q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (data.error) return clear(data.error, true);
      const where = data.coordinates
        ? `${data.place} (${data.coordinates})`
        : data.place;
      show(preview.dataset.pin.replace('{place}', () => where));
      swapBtn.hidden = !data.ambiguous;
      showOnMap(data);
    } catch (err) {
      // A newer keystroke aborted this request, or the session expired
      // (the redirect to /login isn't JSON): leave the form usable either way
      if (err.name !== 'AbortError') clear();
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(lookup, 600);
  });

  swapBtn.addEventListener('click', () => {
    const m = input.value.match(/^\s*(\S+?)\s*[,;\s]\s*(\S+)\s*$/);
    if (!m) return;
    input.value = `${m[2]}, ${m[1]}`;
    lookup();
  });

  start();
  if (input.value.trim() && !preview.dataset.lng) lookup();
})();
