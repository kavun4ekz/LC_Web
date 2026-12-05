(() => {
  'use strict';

  // This public, fixed-game feed also works from GitHub Pages and local files.
  const feedUrl = 'https://kavun4ekz-last-chance.dugagagalas.chatgpt.site/api/steam/screenshots';
  const refreshAfter = 15 * 60 * 1000;
  const retryAfter = 60 * 1000;
  const dialog = document.querySelector('.lightbox');
  const triggers = [...document.querySelectorAll('[data-lightbox]')];
  if (!dialog || !triggers.length) return;
  let display = dialog.querySelector('.lightbox-image');
  const count = dialog.querySelector('.lightbox-count');
  const previous = dialog.querySelector('[data-prev-shot]');
  const next = dialog.querySelector('[data-next-shot]');
  const close = dialog.querySelector('[data-close-lightbox]');
  const previews = triggers.map(button => ({
    button,
    image: button.querySelector('img'),
    caption: button.closest('figure')?.querySelector('figcaption')
  }));
  const fallback = previews.map(({ button, image }) => ({
    key: button.dataset.steamShot,
    full: button.dataset.lightbox,
    thumbnail: image.getAttribute('src'),
    altKey: image.dataset.i18nAlt,
    ariaKey: button.dataset.i18nAriaLabel,
    captionKey: button.dataset.i18nCaption
  }));
  const localByKey = new Map(fallback.map(shot => [shot.key, shot]));
  const failedImages = new Set();
  const imageCache = new Map();
  let viewRequest = 0;
  let shots = fallback;
  let current = 0;
  let returnFocus = null;
  let pending = null;
  let lastSync = 0;
  let lastAttempt = 0;

  function text(key, number) {
    const translations = window.LAST_CHANCE_TRANSLATIONS;
    const locale = document.documentElement.lang;
    return (translations?.[locale]?.[key] ?? translations?.ru?.[key] ?? '')
      .replace('{number}', String(number));
  }

  function sourceFor(shot, thumbnail = false) {
    const local = localByKey.get(shot.key);
    if (failedImages.has(shot.key) && local) return local.full;
    return thumbnail ? shot.thumbnail : shot.full;
  }

  function cornerMask(key) {
    let state = 2166136261;
    for (const char of key) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
    const inset = (min, max) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return min + state / 4294967296 * (max - min);
    };
    const x = () => inset(.6, 2.2);
    const y = () => inset(1, 3.5);
    // Reveal the black background at four independently inset corners.
    // This clips the edges only; the screenshot itself is never skewed.
    const points = [[x(), y()], [100 - x(), y()], [100 - x(), 100 - y()], [x(), 100 - y()]];
    return `polygon(${points.map(([left, top]) => `${left.toFixed(2)}% ${top.toFixed(2)}%`).join(',')})`;
  }

  function prepareImage(src, priority = 'auto') {
    const url = new URL(src, location.href).href;
    const existing = imageCache.get(url);
    if (existing) {
      if (priority === 'high') existing.image.fetchPriority = 'high';
      return existing;
    }
    const image = new Image();
    image.className = 'lightbox-image';
    image.loading = 'eager';
    image.decoding = 'async';
    image.fetchPriority = priority;
    const entry = { image, ready: false, failed: false, promise: null };
    imageCache.set(url, entry);
    entry.promise = new Promise((resolve, reject) => {
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Screenshot unavailable'));
      image.src = url;
    }).then(async () => {
      if (typeof image.decode === 'function') {
        try { await image.decode(); }
        catch (error) {
          if (!image.complete || !image.naturalWidth) throw error;
        }
      }
      image.onload = image.onerror = null;
      entry.ready = true;
      return image;
    }).catch(error => {
      image.onload = image.onerror = null;
      entry.failed = true;
      throw error;
    });
    // Warm every image independently: one failed download cannot block the rest.
    entry.promise.catch(() => {});
    return entry;
  }

  function preloadShots(items) {
    items.forEach(shot => prepareImage(sourceFor(shot)));
  }

  function retryFailedImages() {
    for (const [url, entry] of imageCache) {
      if (entry.failed) imageCache.delete(url);
    }
  }

  function updatePreviews() {
    // Keep the existing composition while these four shots remain on Steam.
    const selected = fallback.map(local => shots.find(shot => shot.key === local.key));
    const used = new Set(selected.filter(Boolean).map(shot => shot.key));
    previews.forEach((preview, index) => {
      const shot = selected[index] || shots.find(item => !used.has(item.key)) || shots[0];
      used.add(shot.key);
      preview.key = shot.key;
      preview.button.dataset.lightbox = shot.full;
      const position = shots.indexOf(shot) + 1;
      const local = localByKey.get(shot.key);
      const src = sourceFor(shot, !preview.button.classList.contains('feature-shot'));
      preview.image.loading = 'eager';
      if (preview.image.getAttribute('src') !== src) preview.image.src = src;
      preview.image.alt = text(local?.altKey || 'shot.generic.alt', position);
      preview.button.setAttribute('aria-label', text(local?.ariaKey || 'shot.generic.aria', position));
      if (preview.caption) {
        preview.caption.hidden = !local?.captionKey;
        preview.caption.textContent = local?.captionKey ? text(local.captionKey) : '';
      }
    });
  }

  function show(index) {
    current = (index + shots.length) % shots.length;
    const request = ++viewRequest;
    const position = current;
    const shot = shots[current];
    const src = sourceFor(shot);
    const prepared = prepareImage(src, 'high');
    previous.disabled = next.disabled = shots.length < 2;
    const commit = image => {
      if (request !== viewRequest) return;
      image.alt = text(localByKey.get(shot.key)?.altKey || 'shot.generic.alt', position + 1);
      image.style.setProperty('--screenshot-clip', cornerMask(shot.key));
      if (display !== image) {
        display.replaceWith(image);
        display = image;
      }
      count.textContent = `${position + 1} / ${shots.length}`;
      dialog.removeAttribute('aria-busy');
    };
    if (prepared.ready) {
      commit(prepared.image);
      return;
    }
    // Keep the previous frame and its counter until the requested one is decoded.
    dialog.setAttribute('aria-busy', 'true');
    prepared.promise.then(commit).catch(() => {
      if (request !== viewRequest) return;
      dialog.removeAttribute('aria-busy');
      const local = localByKey.get(shot.key);
      if (local && new URL(src, location.href).href !== new URL(local.full, location.href).href) {
        failedImages.add(shot.key);
        show(current);
      } else if (!local) useLocalShots();
    });
  }

  function useShots(items) {
    const selectedKey = shots[current]?.key;
    shots = items;
    preloadShots(shots);
    updatePreviews();
    const selected = shots.findIndex(shot => shot.key === selectedKey);
    current = selected >= 0 ? selected : Math.min(current, shots.length - 1);
    if (dialog.open) show(current);
  }

  function useLocalShots() {
    if (shots === fallback) return;
    lastSync = 0;
    useShots(fallback);
  }

  function steamImage(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value);
      const trusted = url.hostname.endsWith('.steamstatic.com') || url.hostname === 'steamcdn-a.akamaihd.net';
      return url.protocol === 'https:' && !url.username && !url.password && !url.port && trusted &&
        url.pathname.includes('/apps/4383640/') ? url.href : null;
    } catch { return null; }
  }

  function readFeed(feed) {
    if (feed?.appId !== 4383640 || !Array.isArray(feed.screenshots)) return [];
    const seen = new Set();
    return feed.screenshots.slice(0, 100).flatMap(item => {
      const full = steamImage(item?.full);
      const thumbnail = steamImage(item?.thumbnail) || full;
      if (!full) return [];
      const key = full.match(/ss_([a-f0-9]{40})/i)?.[1]?.toLowerCase() || new URL(full).pathname;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ key, full, thumbnail }];
    });
  }

  function refreshSteam() {
    const now = Date.now();
    if (pending || now - lastSync < refreshAfter || now - lastAttempt < retryAfter) return pending;
    lastAttempt = now;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    pending = fetch(feedUrl, { credentials: 'omit', signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Screenshot feed unavailable');
        return response.json();
      })
      .then(feed => {
        const fresh = readFeed(feed);
        if (!fresh.length) throw new Error('No valid Steam screenshots');
        lastSync = Date.now();
        failedImages.clear();
        retryFailedImages();
        useShots(fresh);
      })
      .catch(() => { /* Keep the last working list or the bundled local shots. */ })
      .finally(() => { clearTimeout(timeout); pending = null; });
    return pending;
  }

  previews.forEach(preview => {
    // These labels now follow the selected image, including after a locale change.
    preview.button.removeAttribute('data-i18n-aria-label');
    preview.button.removeAttribute('data-i18n-caption');
    preview.image.removeAttribute('data-i18n-alt');
    preview.caption?.removeAttribute('data-i18n');
    preview.image.addEventListener('error', () => {
      const local = localByKey.get(preview.key);
      if (local && preview.image.src !== new URL(local.full, location.href).href) {
        failedImages.add(preview.key);
        preview.image.src = local.full;
      } else if (!local) useLocalShots();
    });
    preview.button.addEventListener('click', () => {
      returnFocus = preview.button;
      const index = shots.findIndex(shot => shot.key === preview.key);
      show(index >= 0 ? index : 0);
      dialog.showModal();
      document.documentElement.classList.add('modal-open');
      document.dispatchEvent(new CustomEvent('site:galleryopen'));
      close.focus({ preventScroll: true });
      refreshSteam();
    });
  });
  close.addEventListener('click', () => dialog.close());
  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(current - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); show(current + 1); }
  });
  dialog.addEventListener('close', () => {
    ++viewRequest;
    dialog.removeAttribute('aria-busy');
    document.documentElement.classList.remove('modal-open');
    returnFocus?.focus({ preventScroll: true });
  });
  document.addEventListener('site:languagechange', () => {
    updatePreviews();
    if (dialog.open) show(current);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshSteam();
  });
  window.addEventListener('online', () => {
    lastSync = lastAttempt = 0;
    retryFailedImages();
    preloadShots(shots);
    refreshSteam();
  });
  preloadShots(fallback);
  updatePreviews();
  refreshSteam();
})();
