// Live preview for the location field on the new/edit campground forms.
// Asks the server (/campgrounds/locate) where the text resolves to, using the
// same lookup a save would, and shows it on a small map. Expects `mapToken`.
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
    preview.hidden = false;
    text.textContent = message;
    text.classList.toggle('cp-error', isError);
  };

  const hide = () => {
    preview.hidden = true;
  };

  const showOnMap = (lng, lat, zoom) => {
    mapEl.hidden = false;
    if (!map) {
      mapboxgl.accessToken = mapToken;
      map = new mapboxgl.Map({
        container: mapEl,
        style: 'mapbox://styles/mapbox/outdoors-v12',
        center: [lng, lat],
        zoom,
        language: document.documentElement.lang,
        interactive: false,
      });
      marker = new mapboxgl.Marker({ color: '#1f242d' }).setLngLat([lng, lat]).addTo(map);
    } else {
      map.resize();
      map.jumpTo({ center: [lng, lat], zoom });
      marker.setLngLat([lng, lat]);
    }
  };

  const lookup = async () => {
    const q = input.value.trim();
    controller?.abort();
    if (q.length < 2) return hide();

    controller = new AbortController();
    show(preview.dataset.lookup);
    swapBtn.hidden = true;
    try {
      const res = await fetch(`/campgrounds/locate?q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (data.error) {
        mapEl.hidden = true;
        return show(data.error, true);
      }
      const where = data.coordinates
        ? `${data.place} (${data.coordinates})`
        : data.place;
      show(preview.dataset.pin.replace('{place}', () => where));
      swapBtn.hidden = !data.ambiguous;
      showOnMap(data.lng, data.lat, data.coordinates ? 12 : 9);
    } catch (err) {
      // A newer keystroke aborted this request, or the session expired
      // (the redirect to /login isn't JSON): leave the form usable either way
      if (err.name !== 'AbortError') hide();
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
})();
