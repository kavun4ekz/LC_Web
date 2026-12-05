(() => {
  'use strict';
  const nav = document.querySelector('.site-nav');
  if (!nav) return;
  const indicator = nav.querySelector('.nav-indicator');
  const items = [...nav.querySelectorAll('.nav-item')];
  if (!indicator || !items.length) return;
  const sections = items.map(item => ({
    item,
    element: document.getElementById(item.dataset.section)
  })).filter(entry => entry.element);

  let selected = sections[0]?.item || items[0];
  let hovered = null;
  let focused = null;
  let keyboardMode = false;
  let scrollLockUntil = 0;
  let renderFrame = 0;
  let scrollFrame = 0;
  let unlockTimer = 0;

  function render() {
    cancelAnimationFrame(renderFrame);
    renderFrame = requestAnimationFrame(() => {
      const target = focused || hovered || selected;
      const r = target.getBoundingClientRect();
      const n = nav.getBoundingClientRect();
      const inset = Math.min(5, r.width * .05);
      indicator.style.setProperty('--indicator-x', `${r.left - n.left + inset}px`);
      indicator.style.width = `${Math.max(1, r.width - inset * 2)}px`;
    });
  }

  function select(item) {
    selected = item;
    items.forEach(link => {
      if (link === item) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    nav.dataset.active = item.dataset.section;
    render();
  }

  function syncToScroll() {
    scrollFrame = 0;
    if (performance.now() < scrollLockUntil || !sections.length) return;
    const header = nav.closest('.site-header');
    const readingLine = (header?.getBoundingClientRect().bottom || 0) + 60;
    let active = sections[0].item;
    for (const section of sections) {
      if (section.element.getBoundingClientRect().top <= readingLine) active = section.item;
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) {
      active = sections[sections.length - 1].item;
    }
    if (active !== selected) select(active);
  }

  items.forEach(item => {
    item.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      keyboardMode = false;
      focused = null;
      hovered = item;
      render();
    });
    item.addEventListener('focus', () => {
      if (keyboardMode || item.matches(':focus-visible')) {
        focused = item;
        hovered = null;
        render();
      }
    });
    item.addEventListener('click', () => {
      if (!sections.some(section => section.item === item)) {
        // Steam is an external destination; keep the current in-page selection.
        hovered = item;
        render();
        return;
      }
      select(item);
      scrollLockUntil = performance.now() + 1200;
      clearTimeout(unlockTimer);
      unlockTimer = setTimeout(syncToScroll, 1250);
    });
  });

  nav.addEventListener('pointerleave', () => { hovered = null; render(); });
  nav.addEventListener('pointerdown', () => { keyboardMode = false; focused = null; });
  nav.addEventListener('focusout', event => {
    if (!nav.contains(event.relatedTarget)) { focused = null; render(); }
  });
  nav.addEventListener('keydown', event => {
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    let next = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % items.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + items.length - 1) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    if (next !== null) {
      event.preventDefault();
      keyboardMode = true;
      hovered = null;
      focused = items[next];
      items[next].focus({ preventScroll: true });
      render();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') keyboardMode = true;
  }, { capture: true });
  window.addEventListener('scroll', () => {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(syncToScroll);
  }, { passive: true });
  window.addEventListener('hashchange', () => {
    const item = sections.find(entry => `#${entry.element.id}` === window.location.hash)?.item;
    if (item) select(item);
  });
  const resize = new ResizeObserver(() => { render(); syncToScroll(); });
  resize.observe(nav);
  items.forEach(item => resize.observe(item));
  document.addEventListener('site:languagechange', () => { render(); syncToScroll(); });
  document.fonts?.ready.then(() => { render(); syncToScroll(); });

  select(selected);
  syncToScroll();
  requestAnimationFrame(() => requestAnimationFrame(() => { nav.dataset.ready = 'true'; }));
})();
