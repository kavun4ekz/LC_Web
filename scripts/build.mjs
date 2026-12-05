import { cpSync, mkdirSync, rmSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, extname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const args = process.argv.slice(2);
if (args.some(arg => arg !== '--worker')) throw new Error('Usage: node scripts/build.mjs [--worker]');
const workerMode = args.includes('--worker');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8'
};
const assets = Object.create(null);
function embed(file, path = '/' + relative(root, file).split(sep).join('/')) {
  const bytes = readFileSync(file);
  assets[path] = {
    type: types[extname(file).toLowerCase()] || 'application/octet-stream',
    etag: `"${createHash('sha256').update(bytes).digest('hex')}"`,
    size: bytes.length,
    body: bytes.toString('base64')
  };
}
function embedDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const file = resolve(directory, entry.name);
    if (entry.isDirectory()) embedDirectory(file);
    else if (entry.isFile()) embed(file);
    else throw new Error(`Unsupported site file: ${file}`);
  }
}
const required = ['index.html', 'assets', 'licenses'];
if (workerMode) required.push('release/Last_Chance_Site.zip', 'worker/index.mjs', '.openai/hosting.json');
for (const name of required) {
  if (!existsSync(resolve(root, name))) throw new Error(`Missing site file: ${name}`);
}
if (workerMode) {
  embed(resolve(root, 'index.html'));
  embedDirectory(resolve(root, 'assets'));
  embedDirectory(resolve(root, 'licenses'));
  embed(resolve(root, 'release/Last_Chance_Site.zip'), '/downloads/Last_Chance_Site.zip');

  const worker = readFileSync(resolve(root, 'worker/index.mjs'), 'utf8');
  const marker = '/* __STATIC_ASSETS__ */ Object.freeze({})';
  if (worker.split(marker).length !== 2) throw new Error('Worker must contain exactly one asset-map marker');
  const output = worker.replace(marker, () => `Object.freeze(${JSON.stringify(assets)})`);

  // Build the complete Worker before replacing the old static output.
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(resolve(dist, 'server'), { recursive: true });
  mkdirSync(resolve(dist, '.openai'), { recursive: true });
  writeFileSync(resolve(dist, 'server/index.js'), output);
  cpSync(resolve(root, '.openai/hosting.json'), resolve(dist, '.openai/hosting.json'));
  console.log(`Worker built in dist/server/index.js with ${Object.keys(assets).length} embedded files (${Buffer.byteLength(output)} bytes)`);
} else {
  // The ZIP/GitHub Pages build needs neither hosting metadata nor server code.
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  for (const name of ['index.html', 'assets', 'licenses']) {
    cpSync(resolve(root, name), resolve(dist, name), { recursive: true });
  }
  const download = resolve(root, 'release/Last_Chance_Site.zip');
  if (existsSync(download)) {
    mkdirSync(resolve(dist, 'downloads'), { recursive: true });
    cpSync(download, resolve(dist, 'downloads/Last_Chance_Site.zip'));
  }
  console.log('Static site built in dist/');
}
