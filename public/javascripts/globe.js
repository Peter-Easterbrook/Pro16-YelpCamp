// The globe on the start page and beside the campground list. Expects
// `mapToken`, `globeText` and the campgrounds as GeoJSON in #globe-data.
// campgroundList.js uses window.campGlobe to update it.
(() => {
  const container = document.getElementById('globe');
  let features = JSON.parse(document.getElementById('globe-data').textContent);
  let map;
  let popup;

  const money = (n) =>
    new Intl.NumberFormat(globeText.locale, {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    }).format(n);

  const collection = () => ({
    type: 'FeatureCollection',
    features: features.map((f) => ({
      ...f,
      properties: { ...f.properties, label: f.properties.price === null ? '?' : money(f.properties.price) },
    })),
  });

  const fail = () => {
    const message = document.createElement('p');
    message.className = 'cp-map-failed';
    message.textContent = globeText.failed;
    container.replaceChildren(message);
  };

  // Built from elements, never from an HTML string: titles come from visitors
  const popupContent = ({ id, title, location, price }) => {
    const box = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = title;
    const place = document.createElement('div');
    place.textContent = location;
    const cost = document.createElement('div');
    cost.textContent = typeof price === 'number' ? `${money(price)} ${globeText.night}` : globeText.noPrice;
    const link = document.createElement('a');
    link.href = `/campgrounds/${id}`;
    link.textContent = globeText.open;
    box.append(name, place, cost, link);
    return box;
  };

  const highlight = (id) => {
    for (const card of document.querySelectorAll('[data-camp]')) {
      card.classList.toggle('is-active', card.dataset.camp === id);
    }
  };

  const addCampgrounds = () => {
    map.addSource('campgrounds', {
      type: 'geojson',
      data: collection(),
      cluster: true,
      clusterMaxZoom: 14, // Max zoom to cluster points on
      clusterRadius: 50, // Radius of each cluster when clustering points (defaults to 50)
    });

    map.addLayer({
      id: 'clusters',
      type: 'circle',
      source: 'campgrounds',
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#1f242d',
        'circle-stroke-color': '#fffff0',
        'circle-stroke-width': 2,
        'circle-radius': ['step', ['get', 'point_count'], 17, 10, 21, 30, 26],
      },
    });

    map.addLayer({
      id: 'cluster-count',
      type: 'symbol',
      source: 'campgrounds',
      filter: ['has', 'point_count'],
      layout: {
        'text-field': '{point_count_abbreviated}',
        'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
        'text-size': 13,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#fffff0' },
    });

    map.addLayer({
      id: 'campground',
      type: 'circle',
      source: 'campgrounds',
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': '#1f242d',
        'circle-radius': 7,
        'circle-stroke-width': 2,
        'circle-stroke-color': '#fffff0',
      },
    });

    map.addLayer({
      id: 'campground-price',
      type: 'symbol',
      source: 'campgrounds',
      filter: ['!', ['has', 'point_count']],
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
        'text-size': 14,
        'text-anchor': 'bottom',
        'text-offset': [0, -0.7],
      },
      paint: { 'text-color': '#1f242d', 'text-halo-color': '#fffff0', 'text-halo-width': 2 },
    });

    map.on('click', 'clusters', (e) => {
      const [cluster] = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
      map
        .getSource('campgrounds')
        .getClusterExpansionZoom(cluster.properties.cluster_id, (err, zoom) => {
          if (err) return;
          map.easeTo({ center: cluster.geometry.coordinates, zoom });
        });
    });

    const openCampground = (e) => {
      const { geometry, properties } = e.features[0];
      const coordinates = geometry.coordinates.slice();
      // When zoomed out far enough to see several copies of the world, open
      // the popup over the copy that was clicked
      while (Math.abs(e.lngLat.lng - coordinates[0]) > 180) {
        coordinates[0] += e.lngLat.lng > coordinates[0] ? 360 : -360;
      }
      popup?.remove();
      popup = new mapboxgl.Popup({ offset: 12 })
        .setLngLat(coordinates)
        .setDOMContent(popupContent(properties))
        .addTo(map);
      popup.on('close', () => highlight(null));
      highlight(properties.id);
    };
    map.on('click', 'campground', openCampground);
    map.on('click', 'campground-price', (e) => {
      // The dot and its price can both be under the pointer: open only once
      if (!map.queryRenderedFeatures(e.point, { layers: ['campground'] }).length) openCampground(e);
    });

    for (const layer of ['clusters', 'campground', 'campground-price']) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
    }
  };

  // Started only once the globe can be seen, because on a phone it is hidden
  // behind the List/Globe switch and every map load counts towards the quota
  const start = () => {
    if (map) return map.resize();
    if (!container.offsetWidth) return;
    try {
      mapboxgl.accessToken = mapToken;
      map = new mapboxgl.Map({
        container,
        style: 'mapbox://styles/mapbox/light-v11',
        projection: 'globe',
        center: [12, 30],
        zoom: container.offsetWidth < 500 ? 0.6 : 1.5,
        cooperativeGestures: true, // so the page can still be scrolled past the globe
      });
    } catch {
      return fail();
    }
    map.addControl(new mapboxgl.NavigationControl());
    // Pale blue sky around the globe instead of the default dark starfield
    map.on('style.load', () => {
      map.setFog({ 'space-color': '#dcefff', 'star-intensity': 0 });
    });
    map.on('load', addCampgrounds);
  };

  window.campGlobe = {
    show: start,
    update: (list) => {
      features = list;
      popup?.remove();
      map?.getSource('campgrounds')?.setData(collection());
    },
  };
  start();
  window.addEventListener('resize', start);
})();
