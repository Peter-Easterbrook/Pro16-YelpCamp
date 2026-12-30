// Shared by all maps. Mapbox needs a second or two for its first tiles, and
// until then it draws an empty shape. So the map stays hidden behind a calm
// placeholder and fades in once it has something to show.
window.campMap = {
  // `fail` is called when Mapbox refuses the map (a token or quota problem)
  prepare(map, container, fail) {
    map.on('style.load', () => {
      // Place names in the page's language. The tiles contain them; Mapbox's
      // own `language` option is refused for the live site's token.
      const lang = document.documentElement.lang;
      for (const { id, type, layout } of map.getStyle().layers) {
        const text = JSON.stringify(layout?.['text-field'] ?? '');
        if (type !== 'symbol' || !text.includes('"name_en"')) continue;
        map.setLayoutProperty(id, 'text-field', JSON.parse(text.replaceAll('"name_en"', `"name_${lang}"`)));
      }
    });
    map.once('load', () => container.classList.add('is-ready'));
    map.on('error', ({ error }) => {
      if ([401, 403, 429].includes(error?.status) && !container.classList.contains('is-ready')) fail();
    });
  },
};
