import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const name of ['index.html', 'assets', 'licenses']) {
  const source = resolve(root, name);
  if (!existsSync(source)) throw new Error(`Missing site file: ${name}`);
  cpSync(source, resolve(dist, name), { recursive: true });
}
const download = resolve(root, 'release/Last_Chance_Site.zip');
if (existsSync(download)) {
  mkdirSync(resolve(dist, 'downloads'), { recursive: true });
  cpSync(download, resolve(dist, 'downloads/Last_Chance_Site.zip'));
}
console.log('Static site built in dist/');
