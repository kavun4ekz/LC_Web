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

  const lightbox = document.querySelector('.lightbox');
  let frameCorners = null;
  function outlineLightbox() {
    if (!lightbox?.open || !frameCorners) return;
    const { width, height } = lightbox.getBoundingClientRect();
    if (!width || !height) return;
    const styles = getComputedStyle(lightbox);
    // Reserve room for the buttons' 8px decorative overhang, stroke and gap.
    const maxX = Math.max(3, Math.min(parseFloat(styles.paddingLeft), parseFloat(styles.paddingRight)) - 10);
    const maxY = Math.max(3, Math.min(parseFloat(styles.paddingTop), parseFloat(styles.paddingBottom)) - 10);
    const inset = (factor, limit) => 3 + factor * (limit - 3);
    const coords = frameCorners.map((factor, index) => inset(factor, index % 2 ? maxY : maxX));
    const points = [[coords[0], coords[1]], [width - coords[2], coords[3]], [width - coords[4], height - coords[5]], [coords[6], height - coords[7]]];
    const polygon = points.map(point => point.map(value => value.toFixed(2)).join(',')).join(' ');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><polygon points="${polygon}" fill="#000" stroke="#fff" stroke-width="3" stroke-linejoin="miter" vector-effect="non-scaling-stroke"/></svg>`;
    lightbox.style.setProperty('--lightbox-shell', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  }
  if (lightbox) new ResizeObserver(outlineLightbox).observe(lightbox);
  document.addEventListener('site:galleryopen', () => {
    const flip = Math.random() < .5;
    // Separate ranges make the skew clear; each coordinate still varies independently.
    frameCorners = [true, true, false, false, true, false, false, true].map(high =>
      (high !== flip ? .75 : 0) + Math.random() * .25);
    outlineLightbox();
    requestAnimationFrame(redrawButtons);
  });
  document.addEventListener('site:languagechange', redrawButtons);
})();
