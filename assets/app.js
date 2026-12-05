(() => {
  'use strict';
  const buttons = [...document.querySelectorAll('.cut-button')];
  const hash = value => { let n = 2166136261; for (const c of value) { n ^= c.charCodeAt(0); n = Math.imul(n, 16777619); } return n >>> 0; };
  // Each divider has four independent corners. Percent-based right edges keep
  // the original length at every viewport; a stable seed avoids shape changes.
  document.querySelectorAll('[data-divider]').forEach(divider => {
    let state = hash(`divider-${divider.dataset.dividerSeed}`);
    const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
    const x = () => (random() * 4).toFixed(2);
    const y = () => (random() * 2.5).toFixed(2);
    const corners = [
      `${x()}px ${y()}px`,
      `calc(100% - ${x()}px) ${y()}px`,
      `calc(100% - ${x()}px) calc(100% - ${y()}px)`,
      `${x()}px calc(100% - ${y()}px)`
    ];
    divider.style.setProperty('--divider-clip', `polygon(${corners.join(',')})`);
  });
  function outline(button, index) {
    const { width, height } = button.getBoundingClientRect();
    if (!width || !height) return;
    let state = hash(`button-${button.dataset.shapeSeed || index}`);
    const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
    const dx = Math.min(8, height * .13), dy = Math.min(7, height * .11);
    const jitter = limit => (random() < .5 ? -1 : 1) * (2 + random() * Math.max(0, limit - 2));
    const base = [[0, .02 * height], [width, 0], [width - .08 * height, height], [.1 * height, .91 * height]];
    const coords = base.map(([x, y]) => `${((x + jitter(dx) + 8) / (width + 16) * 100).toFixed(2)}% ${((y + jitter(dy) + 8) / (height + 16) * 100).toFixed(2)}%`);
    button.style.setProperty('--button-clip', `polygon(${coords.join(',')})`);
  }
  const redrawButtons = () => buttons.forEach(outline);
  redrawButtons();
  document.fonts.ready.then(redrawButtons);
  let resizeFrame = 0;
  const ro = new ResizeObserver(() => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(redrawButtons); });
  buttons.forEach(button => ro.observe(button));

  const triggers = [...document.querySelectorAll('[data-lightbox]')];
  const dialog = document.querySelector('.lightbox');
  const display = dialog.querySelector('.lightbox-image');
  const caption = dialog.querySelector('#lightbox-caption');
  const count = dialog.querySelector('.lightbox-count');
  let current = 0, returnFocus = null;
  function show(index) {
    current = (index + triggers.length) % triggers.length;
    const trigger = triggers[current];
    display.src = trigger.dataset.lightbox;
    display.alt = trigger.querySelector('img')?.alt || trigger.dataset.caption;
    caption.textContent = trigger.dataset.caption;
    count.textContent = `${current + 1} / ${triggers.length}`;
  }
  triggers.forEach((trigger, index) => trigger.addEventListener('click', () => {
    returnFocus = trigger;
    show(index);
    dialog.showModal();
    document.documentElement.classList.add('modal-open');
    requestAnimationFrame(redrawButtons);
    dialog.querySelector('[data-close-lightbox]').focus({ preventScroll: true });
  }));
  dialog.querySelector('[data-close-lightbox]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-prev-shot]').addEventListener('click', () => show(current - 1));
  dialog.querySelector('[data-next-shot]').addEventListener('click', () => show(current + 1));
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(current - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); show(current + 1); }
  });
  dialog.addEventListener('close', () => { document.documentElement.classList.remove('modal-open'); returnFocus?.focus({ preventScroll: true }); });
  document.addEventListener('site:languagechange', () => {
    redrawButtons();
    if (dialog.open) show(current);
  });
})();
