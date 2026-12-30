// Forms with data-check: shows each field's message (the element named in
// aria-describedby whose id ends in -error) instead of the browser's own
// bubbles. Forms with data-confirm ask before sending.
(() => {
  const errorFor = (field) => {
    const id = field.getAttribute('aria-describedby')?.split(' ').find((i) => i.endsWith('-error'));
    return id && document.getElementById(id);
  };

  // The server refuses < and >, so say so before anything is sent
  const hasTags = (field) => Boolean(field.dataset.tags) && /[<>]/.test(field.value);
  const isValid = (field) => {
    const blank = field.required && typeof field.value === 'string' && !field.value.trim();
    return field.validity.valid && !blank && !hasTags(field);
  };

  const check = (field) => {
    const message = errorFor(field);
    if (!message) return true;
    message.dataset.usual ??= field.dataset.usual ?? message.textContent;
    const valid = isValid(field);
    message.textContent = hasTags(field) ? field.dataset.tags : message.dataset.usual;
    message.hidden = valid;
    if (valid) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
    return valid;
  };

  // Both or neither end of the season
  const checkSeason = (form) => {
    const [from, to] = [form.querySelector('#seasonFrom'), form.querySelector('#seasonTo')];
    if (!from) return true;
    const valid = Boolean(from.value) === Boolean(to.value);
    errorFor(from).hidden = valid;
    for (const field of [from, to]) field.toggleAttribute('aria-invalid', false);
    if (!valid) (from.value ? to : from).setAttribute('aria-invalid', 'true');
    return valid;
  };

  for (const form of document.querySelectorAll('form[data-check]')) {
    form.noValidate = true;
    const fields = [...form.elements].filter((f) => f.name && !f.id.startsWith('season') && errorFor(f));
    form.addEventListener('submit', (event) => {
      const bad = fields.filter((field) => !check(field));
      const seasonOk = checkSeason(form);
      if (!bad.length && seasonOk) return;
      event.preventDefault();
      (bad[0] ?? form.querySelector('select[aria-invalid]')).focus();
    });
    // Once a message is showing, take it away as soon as the field is right
    form.addEventListener('input', ({ target }) => {
      const message = errorFor(target);
      if (!message || message.hidden) return;
      if (target.id.startsWith('season')) checkSeason(form);
      else check(target);
    });
  }

  for (const button of document.querySelectorAll('.cp-password button')) {
    button.addEventListener('click', () => {
      const input = button.parentElement.querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', show);
    });
  }

  // Photos to upload: small previews, each can be taken out again
  const files = document.getElementById('image');
  if (files) {
    const zone = files.parentElement;
    const chosen = document.getElementById('image-chosen');
    const previews = document.getElementById('image-previews');
    const keep = (test) => {
      const list = new DataTransfer();
      for (const file of files.files) if (test(file)) list.items.add(file);
      files.files = list.files;
    };
    const render = () => {
      for (const img of previews.querySelectorAll('img')) URL.revokeObjectURL(img.src);
      chosen.textContent = files.files.length ? chosen.dataset.text.replace('{n}', files.files.length) : '';
      previews.replaceChildren(
        ...[...files.files].map((file) => {
          const box = document.createElement('div');
          box.className = 'cp-preview';
          const img = new Image();
          img.src = URL.createObjectURL(file);
          img.alt = '';
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'cp-close';
          remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>';
          remove.setAttribute('aria-label', previews.dataset.remove.replace('{name}', () => file.name));
          remove.addEventListener('click', () => {
            keep((f) => f !== file);
            render();
            files.focus();
          });
          box.append(img, remove);
          return box;
        })
      );
    };
    files.addEventListener('change', () => {
      // Dropped files are not checked against `accept` by the browser
      keep((file) => ['image/jpeg', 'image/png'].includes(file.type));
      render();
    });
    for (const [name, over] of [['dragenter', true], ['dragleave', false], ['drop', false]]) {
      zone.addEventListener(name, () => zone.classList.toggle('is-over', over));
    }
  }

  const dialog = document.getElementById('confirm');
  for (const form of document.querySelectorAll('form[data-confirm]')) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      dialog.querySelector('p').textContent = form.dataset.confirm;
      dialog.returnValue = '';
      dialog.addEventListener(
        'close',
        // submit() skips this listener, so the question comes only once
        () => dialog.returnValue === 'yes' && form.submit(),
        { once: true }
      );
      dialog.showModal();
    });
  }
})();
