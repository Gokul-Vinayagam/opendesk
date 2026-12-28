import assert from 'node:assert/strict';
import { log } from 'node:console';
import { readFile, stat } from 'node:fs/promises';

const prefix = '/opendesk/';
const html = await readFile('dist/index.html', 'utf8');
assert.equal(await readFile('dist/404.html', 'utf8'), html, 'SPA fallback must match index.html');
for (const route of [
  'collections',
  'settings',
  'starred',
  'file',
  'pdf',
  'ocr',
  'writer',
  'convert',
  'sheets',
  'slides',
]) {
  assert.equal(
    await readFile(`dist/${route}/index.html`, 'utf8'),
    html,
    `Missing static ${route} entry`,
  );
}
const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
assert(
  assets.some((asset) => asset.endsWith('.js')),
  'Missing JavaScript bundle',
);
assert(
  assets.some((asset) => asset.endsWith('.css')),
  'Missing stylesheet',
);
for (const asset of assets) {
  assert(asset.startsWith(prefix), `Incorrect Pages asset path: ${asset}`);
  assert((await stat(`dist/${asset.slice(prefix.length)}`)).isFile(), `Missing asset: ${asset}`);
}
const manifest = JSON.parse(await readFile('dist/manifest.webmanifest', 'utf8'));
assert.equal(manifest.scope, prefix, 'PWA scope must match the deployment base');
log(`Verified ${assets.length} Pages assets, PWA scope and SPA fallback at ${prefix}`);
