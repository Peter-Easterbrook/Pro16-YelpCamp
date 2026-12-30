// Shared by all maps. Mapbox needs a second or two for its first tiles, and
// until then it draws an empty shape. So the map stays hidden behind a calm
// placeholder and fades in once it has something to show.
window.campMap = {
  // `fail` is called when Mapbox refuses the map (a token or quota problem)
  prepare(map, container, fail) {
    map.on('style.load', () => {
      // Place names in the page's language. The tiles contain them, so
      // Mapbox's own `language` option isn't needed.
      const lang = document.documentElement.lang;
      for (const { id, type, layout } of map.getStyle().layers) {
        const text = JSON.stringify(layout?.['text-field'] ?? '');
        if (type !== 'symbol' || !text.includes('"name_en"')) continue;
        map.setLayoutProperty(id, 'text-field', JSON.parse(text.replaceAll('"name_en"', `"name_${lang}"`)));
      }
    });
    // Only without its style there is no map at all. A single missing tile or
    // icon is no reason to take away the rest.
    let hasStyle = false;
    map.once('style.load', () => (hasStyle = true));
    map.once('load', () => container.classList.add('is-ready'));
    map.on('error', ({ error }) => {
      if (!hasStyle && [401, 403, 429].includes(error?.status)) fail();
    });
  },
};
