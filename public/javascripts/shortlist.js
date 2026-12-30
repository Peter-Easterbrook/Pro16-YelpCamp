// Favourites (hearts) and the comparison bar, on every page.
// Favourites: the `favs` cookie, so the server can list them on /favourites.
// Comparison: up to three, kept until the browser tab is closed.
(() => {
  const MAX_FAVOURITES = 30; // the same limits as in utils/shortlist.js
  const MAX_COMPARE = 3;
  const YEAR = 60 * 60 * 24 * 365;

  const favourites = () => {
    const text = /(?:^|;\s*)favs=([^;]*)/.exec(document.cookie)?.[1] ?? '';
    return text.split('.').filter(Boolean);
  };
  const saveFavourites = (ids) => {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `favs=${ids.slice(-MAX_FAVOURITES).join('.')}; Path=/; Max-Age=${ids.length ? YEAR : 0}; SameSite=Lax${secure}`;
  };

  const compared = () => {
    try {
      return JSON.parse(sessionStorage.getItem('compare')) ?? [];
    } catch {
      return []; // storage switched off: comparing simply starts empty
    }
  };
  const saveCompared = (list) => {
    try {
      sessionStorage.setItem('compare', JSON.stringify(list));
    } catch {
      /* see above */
    }
  };

  const bar = document.getElementById('compare-bar');

  // Brings every heart, tick box and counter on the page up to date
  const sync = () => {
    const favs = favourites();
    for (const heart of document.querySelectorAll('[data-fav]')) {
      heart.setAttribute('aria-pressed', favs.includes(heart.dataset.fav));
    }
    for (const count of document.querySelectorAll('[data-fav-count]')) {
      count.textContent = favs.length ? `(${favs.length})` : '';
    }

    const list = compared();
    for (const box of document.querySelectorAll('[data-compare]')) {
      box.checked = list.some((c) => c.id === box.dataset.compare);
      box.disabled = !box.checked && list.length >= MAX_COMPARE;
    }
    bar.hidden = !list.length || location.pathname === '/compare';
    bar.querySelector('[data-text]').textContent = bar.dataset.count.replace('{n}', list.length);
    bar.querySelector('[data-names]').textContent = list.map((c) => c.name).join(', ');
    bar.querySelector('a').href = `/compare?ids=${list.map((c) => c.id).join(',')}`;
  };

  document.addEventListener('click', ({ target }) => {
    const heart = target.closest('[data-fav]');
    if (!heart) return;
    const id = heart.dataset.fav;
    const favs = favourites();
    saveFavourites(favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id]);
    sync();
  });

  document.addEventListener('change', ({ target }) => {
    const id = target.dataset?.compare;
    if (!id) return;
    const others = compared().filter((c) => c.id !== id);
    saveCompared(target.checked ? [...others, { id, name: target.dataset.name }].slice(0, MAX_COMPARE) : others);
    sync();
  });
  bar.querySelector('button').addEventListener('click', () => {
    saveCompared([]);
    sync();
  });

  const share = document.getElementById('share');
  share?.addEventListener('click', async () => {
    const url = new URL(share.dataset.url, location.origin).href;
    const status = document.getElementById('share-status');
    // Phones get their own share menu, computers a copied link
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      return navigator.share({ title: share.dataset.title, url }).catch(() => {});
    }
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = share.dataset.copied;
    } catch {
      status.textContent = share.dataset.failed.replace('{url}', () => url);
    }
  });

  // On the campground page: mark the small picture of the photo being shown
  document.getElementById('photos')?.addEventListener('slide.bs.carousel', ({ to }) => {
    [...document.getElementById('photo-list').children].forEach((button, i) => {
      if (i === to) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  });

  window.campShortlist = { sync };
  sync();
  // Also after going back, when the browser shows a page as it was left
  window.addEventListener('pageshow', sync);
})();
