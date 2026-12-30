// Filters the campground list without reloading the page: fetches the same
// address the form would open and swaps in the new results. Without JavaScript
// the form works as a normal search form.
(() => {
  const form = document.getElementById('filters');
  const price = document.getElementById('price');
  const priceText = document.getElementById('price-text');
  const results = document.getElementById('results');
  const split = document.getElementById('split');
  let timer;
  let controller;

  // Leaves out everything that is still on its default, for short addresses
  const address = () => {
    const params = new URLSearchParams(new FormData(form));
    if (price.value === price.max) params.delete('price');
    if (params.get('sort') === 'rating') params.delete('sort');
    for (const key of ['q', 'region', 'rating']) if (!params.get(key).trim()) params.delete(key);
    return `/campgrounds${params.size ? `?${params}` : ''}`;
  };

  const load = async (url, { remember = true } = {}) => {
    clearTimeout(timer);
    controller?.abort();
    controller = new AbortController();
    results.classList.add('is-loading');
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(res.status);
      const page = new DOMParser().parseFromString(await res.text(), 'text/html');
      for (const id of ['results', 'list-count', 'list-heading', 'filter-count']) {
        document.getElementById(id).replaceChildren(...page.getElementById(id).childNodes);
      }
      // The language links lead back to this page, so they need the new filters
      page.querySelectorAll('.cp-header .cp-switch a').forEach((link, i) => {
        document.querySelectorAll('.cp-header .cp-switch a')[i].href = link.href;
      });
      document.title = page.title;
      window.campShortlist?.sync();
      window.campGlobe?.update(JSON.parse(page.getElementById('globe-data').textContent));
      if (remember) history.pushState(null, '', url);
      results.classList.remove('is-loading');
    } catch (err) {
      // Anything but a newer search: let the browser open the page instead
      if (err.name !== 'AbortError') window.location.href = url;
    }
  };

  const money = (n) =>
    new Intl.NumberFormat(form.dataset.locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 }).format(n);
  const showPrice = () => {
    priceText.textContent =
      price.value === price.max ? form.dataset.anyPrice : form.dataset.upTo.replace('{p}', () => money(price.value));
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    load(address());
  });
  form.addEventListener('input', ({ target }) => {
    if (target === price) showPrice();
    clearTimeout(timer);
    timer = setTimeout(() => load(address()), target.type === 'checkbox' || target.tagName === 'SELECT' ? 0 : 400);
  });
  // Back and forward: the form has to match again too, so load the page itself
  window.addEventListener('popstate', () => window.location.reload());

  const toggle = document.getElementById('filter-toggle');
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const open = form.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', open);
  });

  const viewSwitch = document.getElementById('view-switch');
  viewSwitch.hidden = false;
  viewSwitch.addEventListener('click', ({ target }) => {
    const { view } = target.dataset;
    if (!view) return;
    split.dataset.view = view;
    for (const button of viewSwitch.children) button.setAttribute('aria-pressed', button.dataset.view === view);
    if (view === 'globe') window.campGlobe?.show();
  });
})();
