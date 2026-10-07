// Local cross-repository smoke: real Sterling handlers and real .mcx bytes,
// with D1/R2 adapters. No network, deployment, installation, or external writes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto';

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(process.argv[2] || path.join(here, '../../../../sterling-site'));
const manifest = JSON.parse(readFileSync(path.join(here, '../plugin.json'), 'utf8'));
const packagePath = path.resolve(here, `../../packed/${manifest.id}-${manifest.version}-store.mcx`);
const ts = createRequire(path.join(siteRoot, 'package.json'))('typescript');
const modules = new Map();
function loadHandler(relative) {
  const location = path.resolve(siteRoot, relative);
  if (modules.has(location)) return modules.get(location).exports;
  const source = readFileSync(location, 'utf8');
  const result = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  const module = { exports: {} };
  modules.set(location, module);
  const requireLocal = specifier => {
    assert.ok(specifier.startsWith('.'), `Unexpected handler dependency: ${specifier}`);
    return loadHandler(path.relative(siteRoot, path.resolve(path.dirname(location), `${specifier}.ts`)));
  };
  new Function('require', 'module', 'exports', 'crypto', result.outputText)(requireLocal, module, module.exports, webcrypto);
  return module.exports;
}

const packageBytes = new Uint8Array(readFileSync(packagePath));
const inspector = loadHandler('functions/api/_shared/pluginPackage.ts');
const verified = await inspector.verifyPluginPackage(packageBytes, manifest.id, manifest.version, true);
assert.equal(verified.size_bytes, packageBytes.length);
assert.equal(verified.manifest.author, manifest.author);
assert.deepEqual(verified.manifest.permissions, manifest.permissions);
assert.match(verified.readme, /Plugin installation and use are free/);
const storeInspector = loadHandler('functions/api/_shared/pluginStorePackage.ts');
const storeVerified = await storeInspector.verifyPluginStorePackage(packageBytes);
const sourceCatalog = JSON.parse(readFileSync(path.join(here, '../catalog.json'), 'utf8'));
assert.equal(storeVerified.metadata.editorial.summary, sourceCatalog.summary);
assert.equal(storeVerified.metadata.editorial.description_markdown, sourceCatalog.description_markdown);
assert.equal(storeVerified.images.length, 1, 'required icon is extracted from the single archive');
assert.equal(storeVerified.images[0].slot, 'icon');
assert.deepEqual(storeVerified.images[0].bytes, new Uint8Array(readFileSync(path.join(here, '../media/icon.png'))));

const row = {
  id: manifest.id, product_id: 'max-commander', name: manifest.name, version: manifest.version,
  min_app_version: manifest.minAppVersion, description: storeVerified.metadata.editorial.summary, permissions: JSON.stringify(manifest.permissions),
  pro_only: 1, enabled: 1, changelog: '- Initial catalog plugin.', download_url: `/api/plugins/download/${manifest.id}`,
  author: manifest.author, category: sourceCatalog.category, description_markdown: sourceCatalog.description_markdown,
  changelog_markdown: sourceCatalog.changelog_markdown, platforms: '["windows"]',
  release_size: verified.size_bytes, release_sha256: verified.sha256,
  release_created_at: Date.parse('2026-10-06T10:20:30.000Z'),
  manifest_metadata: JSON.stringify({ name: manifest.name, author: manifest.author, category: 'filesystem', permissions: manifest.permissions, min_app_version: manifest.minAppVersion, platforms: manifest.platforms })
};
const release = { artifact_key: `mc/plugins/${manifest.id}/${manifest.version}/${verified.sha256}.mcx`,
  size_bytes: verified.size_bytes, sha256: verified.sha256, manifest_metadata: row.manifest_metadata, created_at: row.release_created_at };
const DB = {
  prepare(sql) {
    let parameters = [];
    return {
      bind(...values) { parameters = values; return this; },
      async all() { assert.ok(sql.includes('plugin_catalog')); return { results: [row] }; },
      async first() {
        if (sql.includes('plugin_package_releases')) return parameters[1] === manifest.version ? release : null;
        return parameters[0] === manifest.id ? { id: manifest.id } : null;
      }
    };
  }
};
const r2Object = () => ({ size: packageBytes.length, customMetadata: { sha256: verified.sha256 }, body: new Blob([packageBytes]).stream() });
const BUCKET = { async get(key) { assert.equal(key, release.artifact_key); return r2Object(); },
  async head(key) { assert.equal(key, release.artifact_key); const { body: _body, ...metadata } = r2Object(); return metadata; } };
const catalog = loadHandler('functions/api/v1/plugins.ts');
const download = loadHandler('functions/api/v1/plugins/[id]/download.ts');
const releaseHandler = loadHandler('functions/api/v1/plugins/[id]/release.ts');
const pinUrl = `https://sterling.ltd/api/v1/plugins/${manifest.id}/release?version=${manifest.version}&sha256=${verified.sha256}`;
const pinned = await releaseHandler.onRequestGet({ request: new Request(pinUrl), env: { DB }, params: { id: manifest.id } });
assert.equal(pinned.status, 200);
const frozen = await pinned.json();
assert.equal(frozen.release.min_app_version, manifest.minAppVersion);
assert.equal(frozen.release.released_at, '2026-10-06T10:20:30.000Z');
assert.deepEqual(frozen.release.permissions, manifest.permissions);
row.min_app_version = '99.0.0'; row.author = 'Changed editorial';
const reread = await releaseHandler.onRequestGet({ request: new Request(pinUrl), env: { DB }, params: { id: manifest.id } });
assert.deepEqual(await reread.json(), frozen, 'installer lookup remains frozen after mutable editorial changes');
const hostCalls = [];
const appAPI = Object.fromEntries(['navigate', 'refresh', 'showFileMetadata', 'openUrl'].map(method => [method, async (...args) => hostCalls.push({ method, args })]));
const fetchCalls = [];
const localFetch = async (url, options) => {
  fetchCalls.push(url);
  const request = new Request(url, options);
  const context = { request, env: { DB, BUCKET }, params: { id: manifest.id } };
  const response = new URL(url).pathname.endsWith('/download') ? await download.onRequestGet(context) : await catalog.onRequestGet(context);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  return response;
};
const source = readFileSync(path.join(here, '../index.js'), 'utf8');
const provider = new Function('API', 'config', 'id', 'fetch', 'self', 'crypto', source)(
  { appAPI }, {}, manifest.id, localFetch, {}, webcrypto);
const rows = await provider.readDir('mc-plugins://');
const item = rows.find(value => !value.is_dir);
assert.equal(item.extra.mc_plugins_package, 'Available');
assert.equal(item.modified, frozen.release.released_at);
assert.equal(item.extra.mc_plugins_released, frozen.release.released_at);
assert.equal(item.extra.mc_plugins_version, manifest.version);
assert.match(await provider.readFile(item.path), /Explore the official free plugin catalog/);
await provider.executeItemAction('mc-plugins.download', item);
const folder = hostCalls.find(call => call.method === 'navigate').args[0];
const files = await provider.readDir(folder);
const file = files.find(value => value.name.endsWith('.mcx'));
const copied = await provider.readFile(file.path);
assert.deepEqual(copied, packageBytes);
await inspector.verifyPluginPackage(copied, manifest.id, manifest.version);
assert.equal(fetchCalls.length, 2, 'one catalog request and one binary request');
const requestUrl = fetchCalls[1];
const wrongVersion = await download.onRequestGet({ request: new Request(requestUrl.replace(`version=${manifest.version}`, 'version=99.0.0')), env: { DB, BUCKET }, params: { id: manifest.id } });
assert.equal(wrongVersion.status, 409);
const wrongHash = await download.onRequestGet({ request: new Request(requestUrl.replace(verified.sha256, '0'.repeat(64))), env: { DB, BUCKET }, params: { id: manifest.id } });
assert.equal(wrongHash.status, 409);
console.log(`Local Sterling handler / MC provider / .mcx smoke passed (${packageBytes.length} bytes, SHA-256 ${verified.sha256}).`);
