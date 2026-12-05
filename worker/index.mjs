// scripts/build.mjs embeds the unchanged portable site's files here.
const STATIC_ASSETS = /* __STATIC_ASSETS__ */ Object.freeze({});

const APP_ID = 4383640;
const STEAM_SOURCE = 'https://store.steampowered.com/app/4383640/Last_Chance/';
const STEAM_API = 'https://store.steampowered.com/api/appdetails?appids=4383640&filters=screenshots';
const FRESH_MS = 15 * 60 * 1000;
const STALE_MS = 7 * 24 * 60 * 60 * 1000;
const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, OPTIONS',
  'access-control-expose-headers': 'X-Steam-Cache',
  'x-content-type-options': 'nosniff'
};

let memorySnapshot = null;
let refreshPromise = null;

function approvedImage(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const steamHost = url.hostname === 'steamstatic.com' || url.hostname.endsWith('.steamstatic.com') || url.hostname === 'steamcdn-a.akamaihd.net';
    if (url.protocol !== 'https:' || !steamHost || url.username || url.password || (url.port && url.port !== '443') || !url.pathname.includes(`/${APP_ID}/`)) return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

function cleanScreenshots(rows) {
  if (!Array.isArray(rows)) return [];
  const seen = new Set();
  const screenshots = [];
  for (const row of rows) {
    if (!row || (typeof row.id !== 'string' && typeof row.id !== 'number')) continue;
    const full = approvedImage(row.full ?? row.path_full);
    const thumbnail = approvedImage(row.thumbnail ?? row.path_thumbnail);
    if (!full || !thumbnail || seen.has(full)) continue;
    seen.add(full);
    screenshots.push({ id: String(row.id), thumbnail, full });
    if (screenshots.length === 100) break;
  }
  return screenshots;
}

function snapshotAge(snapshot) {
  return Date.now() - Date.parse(snapshot?.fetchedAt);
}

function validSnapshot(snapshot) {
  if (snapshot?.appId !== APP_ID || snapshot.source !== STEAM_SOURCE || typeof snapshot.fetchedAt !== 'string') return null;
  const age = snapshotAge(snapshot);
  if (!Number.isFinite(age) || age < -60000 || age > STALE_MS) return null;
  const screenshots = cleanScreenshots(snapshot.screenshots);
  if (!screenshots.length) return null;
  return { appId: APP_ID, source: STEAM_SOURCE, fetchedAt: snapshot.fetchedAt, screenshots };
}

async function fetchSteam() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(STEAM_API, {
      headers: { accept: 'application/json' },
      // Older Workers compatibility dates support manual, but not error.
      // Non-2xx responses below are rejected without following redirects.
      redirect: 'manual',
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`Steam returned ${response.status}`);
    const body = await response.json();
    const app = body?.[APP_ID];
    if (app?.success !== true) throw new Error('Steam did not return this game');
    const screenshots = cleanScreenshots(app.data?.screenshots);
    if (!screenshots.length) throw new Error('Steam returned no usable screenshots');
    return { appId: APP_ID, source: STEAM_SOURCE, fetchedAt: new Date().toISOString(), screenshots };
  } finally {
    clearTimeout(timer);
  }
}

function cacheContext(request) {
  const cache = globalThis.caches?.default;
  const url = new URL(request.url);
  url.pathname = '/__steam-gallery-cache/4383640';
  url.search = '';
  return { cache, key: new Request(url.href) };
}

async function cachedSnapshot(cache, key) {
  let snapshot = validSnapshot(memorySnapshot);
  if (snapshot && snapshotAge(snapshot) < FRESH_MS) return snapshot;
  if (cache) {
    try {
      const hit = await cache.match(key);
      const stored = hit ? validSnapshot(await hit.json()) : null;
      if (stored && (!snapshot || snapshotAge(stored) < snapshotAge(snapshot))) snapshot = stored;
    } catch { /* The gallery still works if edge caching is unavailable. */ }
  }
  memorySnapshot = snapshot;
  return snapshot;
}

async function refreshSnapshot(cache, key) {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const snapshot = await fetchSteam();
      memorySnapshot = snapshot;
      if (cache) {
        try {
          // Keep the last successful response longer than its freshness window.
          await cache.put(key, new Response(JSON.stringify(snapshot), {
            headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${STALE_MS / 1000}` }
          }));
        } catch { /* A successful upstream response must not depend on caching. */ }
      }
      return snapshot;
    })().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

function apiResponse(request, snapshot, state) {
  const seconds = state === 'stale' ? 60 : Math.max(0, Math.floor((FRESH_MS - Math.max(0, snapshotAge(snapshot))) / 1000));
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(snapshot), {
    headers: {
      ...CORS_HEADERS,
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${seconds}`,
      'x-steam-cache': state
    }
  });
}

async function screenshotResponse(request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...CORS_HEADERS, allow: 'GET, HEAD, OPTIONS', 'access-control-max-age': '86400' } });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { ...CORS_HEADERS, allow: 'GET, HEAD, OPTIONS', 'cache-control': 'no-store' } });
  }
  const { cache, key } = cacheContext(request);
  const previous = await cachedSnapshot(cache, key);
  if (previous && snapshotAge(previous) < FRESH_MS) return apiResponse(request, previous, 'hit');
  try {
    return apiResponse(request, await refreshSnapshot(cache, key), 'fresh');
  } catch (error) {
    console.warn('Steam gallery refresh failed:', error instanceof Error ? error.message : 'Unknown upstream error');
    if (previous && snapshotAge(previous) <= STALE_MS) return apiResponse(request, previous, 'stale');
    return new Response(request.method === 'HEAD' ? null : JSON.stringify({ error: 'Steam screenshots are temporarily unavailable.' }), {
      status: 503,
      headers: { ...CORS_HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60' }
    });
  }
}

function staticResponse(request, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD', 'x-content-type-options': 'nosniff' } });
  }
  let path;
  try { path = decodeURIComponent(pathname); } catch { return new Response(request.method === 'HEAD' ? null : 'Bad request', { status: 400 }); }
  const asset = STATIC_ASSETS[path === '/' ? '/index.html' : path];
  if (!asset) return new Response(request.method === 'HEAD' ? null : 'Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' } });
  const headers = {
    'content-type': asset.type,
    'cache-control': 'public, max-age=0, must-revalidate',
    etag: asset.etag,
    'x-content-type-options': 'nosniff'
  };
  const matches = request.headers.get('if-none-match')?.split(',').some(tag => tag.trim().replace(/^W\//, '') === asset.etag || tag.trim() === '*');
  if (matches) return new Response(null, { status: 304, headers });
  headers['content-length'] = String(asset.size);
  if (path === '/downloads/Last_Chance_Site.zip') headers['content-disposition'] = 'attachment; filename="Last_Chance_Site.zip"';
  if (request.method === 'HEAD') return new Response(null, { headers });
  const binary = atob(asset.body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Response(bytes, { headers });
}

export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/steam/screenshots') return screenshotResponse(request);
    return staticResponse(request, pathname);
  }
};
