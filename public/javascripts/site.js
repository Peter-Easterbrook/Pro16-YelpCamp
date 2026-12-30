// On every page: the menu on small screens, messages, the photo gallery and the
// move from a card to its page.
(() => {
  const burger = document.querySelector('.cp-burger');
  const nav = document.getElementById('main-nav');
  const setMenu = (open) => {
    nav.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', open);
  };
  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', ({ key }) => {
    if (key !== 'Escape' || burger.getAttribute('aria-expanded') !== 'true') return;
    setMenu(false);
    burger.focus();
  });
  document.addEventListener('click', ({ target }) => {
    if (!target.closest('.cp-header')) setMenu(false);
  });

  // Good news leaves by itself, unless somebody is pointing at it or has
  // tabbed to it. Errors stay until they are closed.
  for (const message of document.querySelectorAll('.cp-flash')) {
    const leave = () => {
      message.classList.add('is-leaving');
      setTimeout(() => message.remove(), 300);
    };
    message.querySelector('button').addEventListener('click', leave);
    if (message.getAttribute('role') === 'alert') continue;
    const later = () => (message.matches(':hover, :focus-within') ? setTimeout(later, 2000) : leave());
    setTimeout(later, 8000);
  }

  // Photos are a row that scrolls sideways, so swiping needs no script
  const photos = document.getElementById('photos');
  const thumbs = [...(document.getElementById('photo-list')?.children ?? [])];
  if (thumbs.length) {
    let current = 0;
    const show = (i) => photos.scrollTo({ left: photos.offsetWidth * ((i + thumbs.length) % thumbs.length) });
    thumbs.forEach((thumb, i) => thumb.addEventListener('click', () => show(i)));
    for (const button of document.querySelectorAll('.cp-gallery__step')) {
      button.addEventListener('click', () => show(current + Number(button.dataset.step)));
    }
    photos.addEventListener('scroll', () => {
      const i = Math.round(photos.scrollLeft / photos.offsetWidth);
      if (i === current) return;
      thumbs[current].removeAttribute('aria-current');
      thumbs[i].setAttribute('aria-current', 'true');
      current = i;
    }, { passive: true });
  }

  // Before and after: the slider moves the edge between the two pictures
  for (const versus of document.querySelectorAll('[data-versus]')) {
    const slider = versus.querySelector('input');
    const show = () => versus.style.setProperty('--at', `${slider.value}%`);
    slider.addEventListener('input', show);
    show(); // browsers keep the position when a page is reloaded
  }

  // A card's photo grows into the photo of its page and shrinks back again.
  // Browsers without page transitions ignore the name.
  const nameCardPhoto = (address) => {
    for (const photo of document.querySelectorAll('.cp-card__photo')) photo.style.viewTransitionName = '';
    const id = address && /^\/campgrounds\/([0-9a-f]{24})$/.exec(new URL(address).pathname)?.[1];
    const photo = id && document.querySelector(`[data-camp="${id}"] .cp-card__photo`);
    // Never two photos with the same name: the nearby cards share their page
    // with the large photo
    const large = document.querySelector('.cp-gallery');
    if (!photo) return;
    if (large) large.style.viewTransitionName = 'none';
    photo.style.viewTransitionName = 'camp-photo';
  };
  window.addEventListener('pageswap', (e) => e.viewTransition && nameCardPhoto(e.activation?.entry?.url));
  window.addEventListener('pagereveal', (e) => {
    // Left over when a page comes back the way it was
    const large = document.querySelector('.cp-gallery');
    large?.style.removeProperty('view-transition-name');
    nameCardPhoto(null);
    if (!e.viewTransition || large) return;
    nameCardPhoto(navigation.activation?.from?.url);
    e.viewTransition.finished.finally(() => nameCardPhoto(null));
  });
})();
