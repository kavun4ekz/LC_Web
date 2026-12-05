(() => {
  'use strict';

  const translations = window.LAST_CHANCE_TRANSLATIONS;
  const switcher = document.querySelector('[data-language-switcher]');
  if (!translations || !switcher) return;

  const toggle = switcher.querySelector('[data-language-toggle]');
  const menu = switcher.querySelector('.language-menu');
  const code = switcher.querySelector('[data-language-code]');
  const options = [...switcher.querySelectorAll('[data-locale]')];
  const status = document.querySelector('[data-language-status]');
  const storageKey = 'last-chance-language';
  const names = {
    en: 'English', ru: 'Русский', fr: 'Français', de: 'Deutsch',
    'pt-PT': 'Português (Portugal)', tr: 'Türkçe', uk: 'Українська'
  };
  const codes = { en: 'EN', ru: 'RU', fr: 'FR', de: 'DE', 'pt-PT': 'PT', tr: 'TR', uk: 'UK' };
  let current = 'ru';
  let isOpen = false;

  function normalize(value) {
    if (typeof value !== 'string') return null;
    const lower = value.toLowerCase();
    if (lower === 'pt' || lower === 'pt-pt') return 'pt-PT';
    return Object.keys(translations).find(locale => locale.toLowerCase() === lower) || null;
  }

  function textFor(key, locale = current) {
    return translations[locale]?.[key] ?? translations.ru[key] ?? '';
  }

  function setOpen(open, focusOption = false) {
    isOpen = open;
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open && focusOption) {
      (options.find(option => option.dataset.locale === current) || options[0]).focus({ preventScroll: true });
    }
  }

  // Give every language its own four-corner silhouette. Text changes never
  // change a button's identity or animate its geometry.
  options.forEach(option => {
    let seed = [...option.dataset.locale].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 91) >>> 0;
    const jitter = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (1 + seed / 4294967296 * 3).toFixed(2);
    };
    option.style.setProperty('--option-clip', `polygon(${jitter()}px ${jitter()}px,calc(100% - ${jitter()}px) ${jitter()}px,calc(100% - ${jitter()}px) calc(100% - ${jitter()}px),${jitter()}px calc(100% - ${jitter()}px))`);
  });

  function notifyLayout() {
    document.dispatchEvent(new CustomEvent('site:languagechange', { detail: { locale: current } }));
  }

  function applyLanguage(locale, { remember = false, announce = false } = {}) {
    if (!translations[locale]) return;
    current = locale;
    document.documentElement.lang = locale;
    document.documentElement.dataset.locale = locale;

    document.querySelectorAll('[data-i18n]').forEach(element => {
      element.textContent = textFor(element.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-html]').forEach(element => {
      // Only authored, locally bundled translation strings reach innerHTML.
      element.innerHTML = textFor(element.dataset.i18nHtml);
    });
    const attributes = {
      'data-i18n-aria-label': 'aria-label',
      'data-i18n-alt': 'alt',
      'data-i18n-caption': 'data-caption',
      'data-i18n-content': 'content',
      'data-i18n-title': 'title'
    };
    Object.entries(attributes).forEach(([key, attribute]) => {
      document.querySelectorAll(`[${key}]`).forEach(element => {
        element.setAttribute(attribute, textFor(element.getAttribute(key)));
      });
    });

    code.textContent = codes[locale];
    toggle.setAttribute('aria-label', textFor('language.current').replace('{language}', names[locale]));
    options.forEach(option => option.setAttribute('aria-pressed', String(option.dataset.locale === locale)));

    if (remember) {
      try { localStorage.setItem(storageKey, locale); } catch { /* Still works without browser storage. */ }
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('lang', locale);
        history.replaceState(history.state, '', url.href);
      } catch { /* Local file previews may disallow history changes. */ }
    }
    if (announce && status) status.textContent = textFor('language.changed').replace('{language}', names[locale]);

    notifyLayout();
    requestAnimationFrame(notifyLayout);
    document.fonts?.ready.then(notifyLayout);
  }

  toggle.addEventListener('click', () => setOpen(!isOpen, !isOpen));
  toggle.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true, true);
    }
  });
  options.forEach(option => option.addEventListener('click', () => {
    applyLanguage(option.dataset.locale, { remember: true, announce: true });
    setOpen(false);
    toggle.focus({ preventScroll: true });
  }));
  menu.addEventListener('keydown', event => {
    const index = options.indexOf(document.activeElement);
    let next = null;
    if (event.key === 'ArrowDown') next = (index + 1) % options.length;
    if (event.key === 'ArrowUp') next = (index + options.length - 1) % options.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = options.length - 1;
    if (next !== null) {
      event.preventDefault();
      options[next].focus({ preventScroll: true });
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      setOpen(false);
      toggle.focus({ preventScroll: true });
    }
  });
  document.addEventListener('pointerdown', event => {
    if (isOpen && !switcher.contains(event.target)) setOpen(false);
  });
  document.addEventListener('focusin', event => {
    if (isOpen && !switcher.contains(event.target)) setOpen(false);
  });
  window.addEventListener('popstate', () => {
    const locale = normalize(new URL(window.location.href).searchParams.get('lang'));
    if (locale) applyLanguage(locale);
  });
  document.fonts?.addEventListener('loadingdone', notifyLayout);

  let saved = null;
  try { saved = normalize(localStorage.getItem(storageKey)); } catch { /* Optional preference. */ }
  const explicit = normalize(new URL(window.location.href).searchParams.get('lang'));
  applyLanguage(explicit || saved || 'ru');
})();
