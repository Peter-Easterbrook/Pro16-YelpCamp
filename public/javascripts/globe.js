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

  const intro = container.classList.contains('cp-globe--home');
  // The whole globe, as large as its frame allows. At zoom 0.6 and this
  // latitude it is 288 pixels wide, and each zoom step doubles that.
  const startView = () => ({
    center: [12, 30],
    zoom: 0.6 + Math.log2((0.96 * Math.min(container.offsetWidth, container.offsetHeight)) / 288),
  });

  // Turns to the campgrounds found. Results from all over the world don't fit
  // on one side of the globe, so those get the usual view.
  const showAll = () => {
    const points = features.map((f) => f.geometry.coordinates);
    if (!points.length) return;
    const lngs = points.map(([lng]) => lng);
    if (Math.max(...lngs) - Math.min(...lngs) > 100) return map.easeTo(startView());
    const bounds = points.reduce((box, point) => box.extend(point), new mapboxgl.LngLatBounds());
    map.fitBounds(bounds, { padding: 70, maxZoom: 6 });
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
        'text-font': ['DIN Offc Pro Regular', 'Arial Unicode MS Regular'],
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
        'text-font': ['DIN Offc Pro Regular', 'Arial Unicode MS Regular'],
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
        ...startView(),
        ...(intro && { center: [-75, 15] }),
        locale: globeText.controls,
        cooperativeGestures: true, // so the page can still be scrolled past the globe
      });
    } catch {
      return fail();
    }
    campMap.prepare(map, container, fail);
    map.addControl(new mapboxgl.NavigationControl());
    // No sky, so the page shows through around the globe, and the site's own
    // blue and a warm grey instead of Mapbox's white and pale grey
    map.on('style.load', () => {
      map.setFog(null);
      map.setPaintProperty('water', 'fill-color', '#b8d1f8');
      map.setPaintProperty('land', 'background-color', '#f4f2de');
    });
    map.on('load', () => {
      addCampgrounds();
      // One short turn as a welcome. Touching the globe ends it, and Mapbox
      // skips it for visitors who prefer reduced motion.
      if (intro) map.easeTo({ ...startView(), duration: 4500 });
      else if (globeText.filtered) showAll();
    });
  };

  window.campGlobe = {
    show: start,
    update: (list) => {
      features = list;
      popup?.remove();
      const source = map?.getSource('campgrounds');
      if (!source) return;
      source.setData(collection());
      showAll();
    },
  };
  start();
  window.addEventListener('resize', start);
})();
