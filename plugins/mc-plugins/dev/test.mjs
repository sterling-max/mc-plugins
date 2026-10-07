import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import test from 'node:test';

const source = await readFile(new URL('../index.js', import.meta.url), 'utf8');
const manifest = JSON.parse(await readFile(new URL('../plugin.json', import.meta.url), 'utf8'));
const factory = new Function('API', 'config', 'id', 'fetch', 'self', 'crypto', 'Date', 'setTimeout', 'clearTimeout', source);
const ROOT = 'mc-plugins://';
const bytes = new Uint8Array([80, 75, 3, 4, 0, 0, 65, 66]);
const digest = async value => Array.from(new Uint8Array(await webcrypto.subtle.digest('SHA-256', value)), byte => byte.toString(16).padStart(2, '0')).join('');
const hash = await digest(bytes);
function entry(patch = {}) {
  return { id: 'jellyfin', product_id: 'max-commander', name: 'Jellyfin', version: '1.0.0', author: 'Sterling Lab',
    category: 'Media & Libraries', summary: 'Browse a media library.', description_markdown: '## Setup\n\nConnect your **Jellyfin** server.',
    changelog_markdown: '- Initial release.', min_app_version: '0.9.9', platforms: ['windows'],
    permissions: ['filesystem.read', 'network.http'], pro_only: true,
    package: { download_url: `https://sterling.ltd/api/v1/plugins/jellyfin/download?version=1.0.0&sha256=${hash}`, size_bytes: bytes.length, sha256: hash }, ...patch };
}
const payload = (entries = [entry()]) => ({ schema_version: 1, revision: 'catalog-1', plugins: entries });
const jsonResponse = value => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
const packageResponse = (value = bytes, headers = {}) => new Response(value, { headers: { 'Content-Type': 'application/octet-stream', ...headers } });

function runtime(options = {}) {
  const calls = [];
  const host = [];
  const bridgeCalls = [];
  let now = 0;
  let current = options.payload ?? payload();
  const api = { appAPI: Object.fromEntries(['navigate', 'refresh', 'showFileMetadata', 'openUrl'].map(method => [method, async (...args) => { host.push({ method, args }); return true; }])) };
  api.appAPI.networkFetch = async request => {
    bridgeCalls.push(request);
    if (options.bridge) return options.bridge(request);
    throw new Error('Native fetch is not mocked for this test.');
  };
  if (options.status) api.appAPI.getCatalogPluginStatus = async request => { host.push({ method: 'getCatalogPluginStatus', args: [request] }); return options.status(request); };
  if (options.install) api.appAPI.installCatalogPlugin = async request => { host.push({ method: 'installCatalogPlugin', args: [request] }); return options.install(request); };
  const fetcher = async (url, init) => {
    calls.push({ url, init });
    if (options.fetcher) return options.fetcher(url, init, calls.length);
    return url.includes('/download?') ? packageResponse() : jsonResponse(current);
  };
  const self = {};
  const provider = factory(api, options.config || {}, 'mc-plugins', fetcher, self, options.crypto ?? webcrypto,
    class extends Date { static now() { return now; } }, options.setTimeout || setTimeout, options.clearTimeout || clearTimeout);
  assert.equal(self.provider, provider);
  return { provider, calls, host, bridgeCalls, setPayload(value) { current = value; }, advance(ms) { now += ms; } };
}
async function packageFile(ctx) {
  const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  await ctx.provider.executeItemAction('mc-plugins.download', row);
  const location = ctx.host.find(call => call.method === 'navigate').args[0];
  const files = await ctx.provider.readDir(location);
  return { row, location, files, file: files.find(item => item.name.endsWith('.mcx')) };
}

test('manifest exposes readonly catalog permissions without write, vault, or local access', () => {
  assert.equal(manifest.id, 'mc-plugins');
  assert.equal(manifest.scheme, manifest.id);
  assert.equal(manifest.capabilities.readonly, true);
  assert.deepEqual(manifest.permissions.toSorted(), ['app.navigate', 'commands.palette', 'files.execute', 'filesystem.read', 'network.fetch', 'network.http', 'plugin.catalog', 'shell.open', 'ui.dialog']);
});
test('release dates and versions use the RSS-style provider column and stat contract', async () => {
  const released = '2026-10-06T10:20:30.000Z';
  const ctx = runtime({payload: payload([entry({released_at: released})])});
  assert.equal(ctx.provider.customColumns.mc_plugins_version.type, 'string');
  assert.equal(ctx.provider.customColumns.mc_plugins_released.type, 'date');
  const {row, location, files} = await packageFile(ctx);
  for (const item of [row, ...files]) {
    assert.equal(item.modified, released);
    assert.equal(item.extra.mc_plugins_released, released);
    assert.equal(item.extra.mc_plugins_version, '1.0.0');
    assert.equal((await ctx.provider.getStat(item.path)).modified, released);
  }
  assert.equal((await ctx.provider.getStat(location)).modified, released);
  assert.match(await ctx.provider.readFile(row.path), /Released:\*\* 2026-10-06/);
});
test('missing and invalid dates never become 1970 or the refresh time', async () => {
  for (const released_at of [undefined, null, '', 'bad', 0, '2026-02-30T00:00:00Z']) {
    const ctx = runtime({payload: payload([entry({released_at})])});
    const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
    assert.equal(row.modified, '');
    assert.equal(row.extra.mc_plugins_released, '');
    assert.equal((await ctx.provider.getStat(row.path)).modified, '');
  }
});
test('catalog ordering returns known newest releases before unknown dates', async () => {
  const ctx = runtime({payload: payload([
    entry({id:'alpha', name:'Alpha', package:null}),
    entry({id:'beta', name:'Beta', package:null, released_at:'2026-10-01T00:00:00Z'}),
    entry({id:'gamma', name:'Gamma', package:null, released_at:'2026-10-06T00:00:00Z'})
  ])});
  assert.deepEqual((await ctx.provider.readDir(ROOT)).filter(item => !item.is_dir).map(item => item.extra.mc_plugins_id), ['gamma','beta','alpha']);
});

test('catalog rows preview Markdown with compatibility and permissions; legacy Pro flags do not gate free plugins', async () => {
  const ctx = runtime();
  const rows = await ctx.provider.readDir(ROOT);
  const row = rows.find(item => !item.is_dir);
  assert.equal(row.name, 'Jellyfin.md');
  assert.equal(row.path, `${ROOT}jellyfin.md`);
  assert.equal(row.extra.mc_plugins_category, 'Media & Libraries');
  const content = await ctx.provider.readFile(row.path);
  assert.match(content, /Connect your \*\*Jellyfin\*\* server/);
  assert.match(content, /Requires MC:\*\* 0\.9\.9/);
  assert.match(content, /- filesystem\.read/);
  assert.doesNotMatch(content, /Pro|pro_only/);
  assert.equal(row.size, new TextEncoder().encode(content).byteLength);
  assert.equal(ctx.calls.length, 1);
  assert.equal(ctx.host.length, 0);
});

test('stat and descriptions work without listing, and nullable minimum version is reported honestly', async () => {
  const ctx = runtime({ payload: payload([entry({ min_app_version: null })]) });
  const stat = await ctx.provider.getStat(`${ROOT}jellyfin.md`);
  assert.equal(stat.is_dir, false);
  assert.match(await ctx.provider.readFile(`${ROOT}jellyfin.md`), /Requires MC:\*\* Not specified/);
  await assert.rejects(ctx.provider.getStat(`${ROOT}missing.md`), /NOT_FOUND/);
});

test('categories preserve canonical entry identities and support encoded slash labels', async () => {
  const ctx = runtime({ payload: payload([entry({ category: 'Media / Libraries' })]) });
  const folders = await ctx.provider.readDir(`${ROOT}categories`);
  assert.equal(folders[0].path, `${ROOT}categories/Media%20%2F%20Libraries`);
  const rows = await ctx.provider.readDir(folders[0].path);
  assert.equal(rows[0].path, `${ROOT}jellyfin.md`);
  const crumbs = await ctx.provider.resolvePath(folders[0].path);
  assert.deepEqual(crumbs.map(value => value.path), [ROOT, `${ROOT}categories`, folders[0].path]);
  await assert.rejects(ctx.provider.readDir(`${ROOT}categories/Unknown`), /NOT_FOUND/);
});

test('only an actual empty catalog becomes an empty listing', async () => {
  assert.deepEqual(await runtime({ payload: payload([]) }).provider.readDir(ROOT), []);
  const ctx = runtime({ fetcher: async () => { throw new TypeError('Offline'); } });
  await assert.rejects(ctx.provider.readDir(ROOT), /NETWORK_OFFLINE/);
});

test('cache deduplicates concurrent readers, expires, and explicit refresh reloads metadata', async () => {
  const ctx = runtime();
  await Promise.all([ctx.provider.readDir(ROOT), ctx.provider.getStat(`${ROOT}jellyfin.md`), ctx.provider.readFile(`${ROOT}jellyfin.md`)]);
  assert.equal(ctx.calls.length, 1);
  ctx.advance(60001);
  await ctx.provider.readDir(ROOT);
  assert.equal(ctx.calls.length, 2);
  await ctx.provider.getCommands().find(command => command.id === 'mc-plugins.refresh').execute();
  assert.equal(ctx.calls.length, 3);
  assert.equal(ctx.host.at(-1).method, 'refresh');
});

test('refresh fences older in-flight listings instead of overwriting newer catalog data', async () => {
  let releaseOld;
  const old = new Promise(resolve => { releaseOld = resolve; });
  const ctx = runtime({ fetcher: async (_url, _init, number) => number === 1 ? old : jsonResponse(payload([entry({ name: 'Current name' })])) });
  const listing = ctx.provider.readDir(ROOT);
  await ctx.provider.getCommands().find(command => command.id === 'mc-plugins.refresh').execute();
  releaseOld(jsonResponse(payload([entry({ name: 'Old name' })])));
  const rows = await listing;
  assert.equal(rows.find(row => !row.is_dir).name, 'Current name.md');
  assert.equal(ctx.calls.length, 2);
});

test('download action navigates a pinned release; copy returns verified bytes without automatic installation', async () => {
  const ctx = runtime();
  const { location, files, file } = await packageFile(ctx);
  assert.match(location, new RegExp(`jellyfin%401\\.0\\.0%40${hash}$`));
  assert.deepEqual(files.map(item => item.name), ['DOWNLOAD.md', 'jellyfin.mcx']);
  assert.deepEqual(await ctx.provider.readFile(file.path), bytes);
  assert.deepEqual(await ctx.provider.readFile(file.path), bytes);
  assert.equal(ctx.calls.filter(call => call.url.includes('/download?')).length, 2, 'binary bodies are never cached');
  assert.equal(ctx.host.filter(call => call.method === 'openUrl').length, 0);
  const request = ctx.calls.at(-1).init;
  assert.equal(request.credentials, 'omit');
  assert.equal(request.redirect, 'error');
  assert.equal(request.referrerPolicy, 'no-referrer');
  assert.ok(request.signal);
  assert.equal((await ctx.provider.getStat(file.path)).size, bytes.length);
  assert.equal(await ctx.provider.getFolderSize(location), 0);
});

test('Enter on a package opens copy instructions instead of the local installer', async () => {
  const ctx = runtime();
  const { file } = await packageFile(ctx);
  assert.equal(await ctx.provider.executeItem(file), true);
  assert.equal(ctx.host.at(-1).method, 'showFileMetadata');
  assert.equal(ctx.host.at(-1).args[0].name, 'DOWNLOAD.md');
  assert.match(await ctx.provider.readFile(ctx.host.at(-1).args[0].path), /press \*\*F5\*\*/);
  assert.equal(ctx.calls.length, 1, 'Enter must not download binary bytes');
});

test('Enter on a description uses the host Markdown viewer', async () => {
  const ctx = runtime();
  const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  await ctx.provider.executeItem(row);
  assert.equal(ctx.host.at(-1).method, 'showFileMetadata');
  assert.equal(ctx.host.at(-1).args[0].path, row.path);
});

test('unverified packages keep descriptions readable and expose no download action', async () => {
  const ctx = runtime({ payload: payload([entry({ package: null })]) });
  const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  assert.match(await ctx.provider.readFile(row.path), /verified package has not been published/);
  assert.equal(ctx.provider.getItemActions(row).some(action => action.id === 'mc-plugins.download'), false);
  assert.deepEqual(await ctx.provider.readDir(`${ROOT}packages`), []);
  await assert.rejects(ctx.provider.executeItemAction('mc-plugins.download', row), /NOT_FOUND/);
});

test('stale displayed entry cannot silently download a different release', async () => {
  const ctx = runtime();
  const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  ctx.setPayload(payload([entry({ version: '1.1.0', package: { ...entry().package, download_url: entry().package.download_url.replace('1.0.0', '1.1.0') } })]));
  ctx.advance(60001);
  await assert.rejects(ctx.provider.executeItemAction('mc-plugins.download', row), /CATALOG_CHANGED/);
  assert.equal(ctx.host.length, 0);
});

test('already pinned releases survive metadata refresh without switching versions', async () => {
  const ctx = runtime();
  const { file } = await packageFile(ctx);
  ctx.setPayload(payload([]));
  await ctx.provider.getCommands().find(command => command.id === 'mc-plugins.refresh').execute();
  assert.deepEqual(await ctx.provider.readFile(file.path), bytes);
  const fresh = runtime({ payload: payload([]) });
  await assert.rejects(fresh.provider.readFile(file.path), /NOT_FOUND/);
});

test('pinned metadata is bounded, and a fresh runtime can resolve a currently published package directly', async () => {
  const entries = Array.from({ length: 130 }, (_, index) => {
    const id = `plugin-${index}`;
    return entry({ id, name: id, package: { ...entry().package, download_url: entry().package.download_url.replace('/jellyfin/', `/${id}/`) } });
  });
  const ctx = runtime({ payload: payload(entries) });
  const rows = await ctx.provider.readDir(`${ROOT}packages`);
  const firstPath = `${rows[0].path}/${entries.find(item => rows[0].name.startsWith(item.id + ' ')).id}.mcx`;
  const direct = runtime({ payload: payload(entries) });
  assert.equal((await direct.provider.getStat(firstPath)).size, bytes.length);
  ctx.setPayload(payload([]));
  await ctx.provider.getCommands().find(command => command.id === 'mc-plugins.refresh').execute();
  await assert.rejects(ctx.provider.getStat(firstPath), /NOT_FOUND/);
  const last = rows.at(-1);
  assert.equal((await ctx.provider.getStat(last.path)).is_dir, true);
});

test('byte size and SHA-256 mismatches fail before returning a package', async () => {
  for (const [body, expected] of [[bytes.slice(1), /INTEGRITY_FAILED/], [new Uint8Array(bytes.length), /INTEGRITY_FAILED/], [new Uint8Array(bytes.length + 1), /TOO_LARGE/]]) {
    const ctx = runtime({ fetcher: async url => url.includes('/download?') ? packageResponse(body) : jsonResponse(payload()) });
    const { file } = await packageFile(ctx);
    await assert.rejects(ctx.provider.readFile(file.path), expected);
  }
});

test('configured package limit rejects oversized packages before requesting binary content', async () => {
  const ctx = runtime({ config: { maxDownloadMiB: 1 }, payload: payload([entry({ package: { ...entry().package, size_bytes: 1024 * 1024 + 1 } })]) });
  const { file } = await packageFile(ctx);
  await assert.rejects(ctx.provider.readFile(file.path), /TOO_LARGE/);
  assert.equal(ctx.calls.length, 1);
});

test('missing crypto never returns an unverified package', async () => {
  const ctx = runtime({ crypto: {} });
  const { file } = await packageFile(ctx);
  await assert.rejects(ctx.provider.readFile(file.path), /UNSUPPORTED_RUNTIME/);
  assert.equal(ctx.calls.length, 1);
});

test('HTTP errors map to actionable messages without turning into empty folders', async () => {
  for (const [status, code] of [[404, 'NOT_FOUND'], [409, 'RELEASE_CHANGED'], [410, 'RELEASE_CHANGED'], [429, 'RATE_LIMITED'], [401, 'AUTH_REQUIRED'], [403, 'AUTH_REQUIRED'], [503, 'REMOTE_ERROR']]) {
    const ctx = runtime({ fetcher: async () => new Response('Failure', { status }), bridge: async () => ({ status, body: '' }) });
    await assert.rejects(ctx.provider.readDir(ROOT), new RegExp(code));
  }
});

test('timeouts include body consumption and clean up the deadline', async () => {
  let deadline;
  let cleared = 0;
  let signal;
  const ctx = runtime({
    setTimeout(callback) { deadline = callback; return 1; }, clearTimeout() { cleared++; },
    fetcher: async (_url, init) => {
      signal = init.signal;
      return new Response(new ReadableStream({ start(controller) {
        signal.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError')));
      } }), { headers: { 'Content-Type': 'application/json' } });
    }
  });
  const listing = ctx.provider.readDir(ROOT);
  await Promise.resolve();
  deadline();
  await assert.rejects(listing, /NETWORK_TIMEOUT/);
  assert.equal(signal.aborted, true);
  assert.equal(cleared, 1);
});

test('invalid UTF-8 and invalid JSON are rejected without hiding corruption behind legacy data', async () => {
  for (const response of [new Response('{invalid', { headers: { 'Content-Type': 'application/json' } }),
    new Response(new Uint8Array([255]), { headers: { 'Content-Type': 'application/json' } })]) {
    const ctx = runtime({ fetcher: async () => response });
    await assert.rejects(ctx.provider.readDir(ROOT), /REMOTE_INVALID/);
  }
});

function legacyPayload() {
  return { success: true, plugins: [{ id: 'jellyfin', product_id: 'max-commander', name: 'Jellyfin', version: '1.0.0',
    min_app_version: '0.8.10', description: 'Browse **plain text** libraries.', permissions: ['filesystem.read'],
    pro_only: true, enabled: true, changelog: 'Initial entry.', download_url: '/api/plugins/download/jellyfin' }] };
}

test('unpublished v1 HTML/404 falls back to actual public metadata using the CORS-safe bridge', async () => {
  for (const status of [200, 404]) {
    const ctx = runtime({ fetcher: async () => new Response('<html>Site</html>', { status, headers: { 'Content-Type': 'text/html' } }),
      bridge: async () => ({ status: 200, body: JSON.stringify(legacyPayload()), finalUrl: 'https://sterling.ltd/api/plugins?product_id=max-commander' }) });
    const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
    assert.equal(row.name, 'Jellyfin.md');
    assert.equal(row.extra.mc_plugins_package, 'Website only');
    assert.equal(row.extra.mc_plugins_author, '', 'missing author is not invented');
    assert.equal(ctx.provider.getItemActions(row).some(action => action.id === 'mc-plugins.download'), false);
    const content = await ctx.provider.readFile(row.path);
    assert.match(content, /verified catalog endpoint is not deployed/);
    assert.match(content, /\\\*\\\*plain text\\\*\\\*/);
    assert.doesNotMatch(content, /Pro|pro_only/);
    assert.equal(ctx.bridgeCalls.length, 1);
    assert.deepEqual(ctx.bridgeCalls[0], { url: 'https://sterling.ltd/api/plugins?product_id=max-commander', accept: 'application/json' });
    assert.deepEqual(await ctx.provider.readDir(`${ROOT}packages`), []);
  }
});

test('valid v1 catalogs never use the native bridge', async () => {
  const ctx = runtime();
  await ctx.provider.readDir(ROOT);
  assert.equal(ctx.bridgeCalls.length, 0);
});

test('legacy mode upgrades to the verified catalog after refresh and never pins an unverified URL', async () => {
  let live = false;
  const ctx = runtime({ fetcher: async () => live ? jsonResponse(payload()) : new Response('<html/>', { headers: { 'Content-Type': 'text/html' } }),
    bridge: async () => ({ status: 200, body: JSON.stringify(legacyPayload()) }) });
  const old = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  live = true;
  await ctx.provider.getCommands().find(command => command.id === 'mc-plugins.refresh').execute();
  const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  assert.equal(row.extra.mc_plugins_package, 'Available');
  await assert.rejects(ctx.provider.executeItemAction('mc-plugins.download', old), /CATALOG_CHANGED/);
});

test('invalid legacy metadata and failed bridge calls remain errors rather than fake or empty listings', async () => {
  const responses = [
    { status: 200, body: '<html>Site</html>' },
    { status: 200, body: JSON.stringify({ success: false, plugins: [] }) },
    { status: 200, body: JSON.stringify({ ...legacyPayload(), plugins: [{ ...legacyPayload().plugins[0], enabled: false }] }) },
    { status: 200, body: JSON.stringify(legacyPayload()), finalUrl: 'https://evil.example/api/plugins' },
    { status: 200, body: 'x'.repeat(1024 * 1024 + 1) },
  ];
  for (const response of responses) {
    const ctx = runtime({ fetcher: async () => new Response('', { status: 404 }), bridge: async () => response });
    await assert.rejects(ctx.provider.readDir(ROOT), /REMOTE_INVALID/);
  }
  await assert.rejects(runtime({ fetcher: async () => new Response('', { status: 404 }) }).provider.readDir(ROOT), /NETWORK_OFFLINE/);
});

test('navigation is palette-only and refresh has the requested compact label', () => {
  const commands = runtime().provider.getCommands();
  const browse = commands.find(command => command.id === 'mc-plugins.open');
  assert.equal(browse.showInCommandBar, false);
  const refresh = commands.find(command => command.id === 'mc-plugins.refresh');
  assert.equal(refresh.shortLabel, 'Refresh catalog');
  assert.notEqual(refresh.showInCommandBar, false);
});

test('metadata readers enforce the streamed size limit even when Content-Length is missing', async () => {
  const ctx = runtime({ fetcher: async () => new Response(new Uint8Array(1024 * 1024 + 1), { headers: { 'Content-Type': 'application/json' } }) });
  await assert.rejects(ctx.provider.readDir(ROOT), /TOO_LARGE/);
});

test('catalog validates schema, IDs, duplicate entries, product, fields, and pinned package URLs', async () => {
  const bad = [
    { ...payload(), schema_version: 2 }, { ...payload(), revision: '' }, payload([entry(), entry()]),
    payload([entry({ id: '../escape' })]), payload([entry({ product_id: 'other' })]),
    payload([entry({ version: 'latest' })]), payload([entry({ permissions: ['valid', {}] })]),
    payload([entry({ category: '..' })]), payload([entry({ description_markdown: 'x'.repeat(65537) })]),
    payload([entry({ package: { ...entry().package, size_bytes: -1 } })]),
    payload([entry({ package: { ...entry().package, sha256: 'not-a-hash' } })]),
    payload([entry({ package: { ...entry().package, download_url: entry().package.download_url.replace('https://sterling.ltd', 'https://evil.example') } })]),
    payload([entry({ package: { ...entry().package, download_url: entry().package.download_url.replace('https://', 'https://user:secret@') } })]),
    payload([entry({ package: { ...entry().package, download_url: entry().package.download_url.replace('version=1.0.0', 'version=2.0.0') } })]),
    payload([entry({ package: { ...entry().package, download_url: `${entry().package.download_url}&version=1.0.0` } })]),
    payload([entry({ package: { ...entry().package, download_url: entry().package.download_url.replace('/jellyfin/', '/another-plugin/') } })])
  ];
  for (const value of bad) await assert.rejects(runtime({ payload: value }).provider.readDir(ROOT), /REMOTE_INVALID/);
});

test('unknown paths, traversal, encoded separators and invalid encoding are rejected without network calls', async () => {
  const ctx = runtime();
  for (const path of ['file:///secret', `${ROOT}../secret`, `${ROOT}%2e%2e`, `${ROOT}%2fsecret.md`, `${ROOT}foo%5cbar.md`, `${ROOT}%00.md`, `${ROOT}%`, `${ROOT}unknown`, `${ROOT}jellyfin.md?token=secret`, `${ROOT}packages//file`, `${ROOT}packages/bad-token`]) {
    await assert.rejects(ctx.provider.getStat(path), /INVALID_PATH/);
  }
  assert.equal(ctx.calls.length, 0);
  for (const root of ['mc-plugins:', 'mc-plugins:/', ROOT]) assert.equal((await ctx.provider.getStat(root)).is_dir, true);
  await assert.rejects(ctx.provider.readFile(ROOT), /NOT_FILE/);
  await assert.rejects(ctx.provider.readDir(`${ROOT}jellyfin.md`), /NOT_DIRECTORY/);
});

test('website opening and commands run only through direct actions', async () => {
  const ctx = runtime();
  const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  await ctx.provider.executeItemAction('mc-plugins.open-website', row);
  assert.equal(ctx.host.at(-1).args[0], 'https://sterling.ltd/products/max-commander/plugins');
  await ctx.provider.getCommands().find(command => command.id === 'mc-plugins.open').execute();
  assert.equal(ctx.host.at(-1).args[0], ROOT);
  assert.equal(await ctx.provider.executeItemAction('unknown', row), false);
  assert.deepEqual(ctx.provider.getItemActions({ path: 'local-path' }), []);
});

test('host status controls Install and Update actions and receives only immutable identity', async () => {
  for (const state of ['not-installed','update-available','installed','newer-installed']) {
    const ctx = runtime({ status: request => ({ ...request, state, compatible: true, available: true, reason: null }) });
    const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
    const action = ctx.provider.getItemActions(row).find(action => action.id === 'mc-plugins.install');
    if (state === 'not-installed' || state === 'update-available') { assert.equal(action.label, state === 'not-installed' ? 'Install…' : 'Update…'); assert.equal(action.primary,true); }
    else assert.equal(action, undefined);
    assert.deepEqual(ctx.host[0].args[0], { id: 'jellyfin', version: '1.0.0', sha256: hash });
  }
});
test('incompatible or unavailable releases have no install action and retain descriptions', async () => {
  for (const patch of [{compatible:false,available:true},{compatible:true,available:false}]) {
    const ctx = runtime({ status: request => ({ ...request, state:'not-installed', reason:'Unavailable', ...patch }) });
    const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
    assert.equal(ctx.provider.getItemActions(row).some(action => action.id === 'mc-plugins.install'), false);
    assert.match(await ctx.provider.readFile(row.path), /Browse a media library/);
  }
});
test('installation and cancellation use the host review flow and invalidate installed status', async () => {
  for (const outcome of ['installed','cancelled']) {
    const ctx = runtime({ status: request => ({ ...request, state:'not-installed',compatible:true,available:true }), install: request => ({ ...request,status:outcome }) });
    const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
    await ctx.provider.executeItemAction('mc-plugins.install', row);
    assert.deepEqual(ctx.host.find(call => call.method === 'installCatalogPlugin').args[0], { id:'jellyfin',version:'1.0.0',sha256:hash });
    assert.equal(ctx.calls.some(call => call.url.includes('/download?')), false);
    assert.equal(ctx.host.at(-1).method,'refresh');
    await ctx.provider.readDir(ROOT);
    assert.equal(ctx.host.filter(call => call.method === 'getCatalogPluginStatus').length,2);
  }
});
test('install rejects stale row identity before calling the installer', async () => {
  const ctx = runtime({ install: () => { throw new Error('must not run'); } });
  const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  row.extra.mc_plugins_version = '0.0.1';
  await assert.rejects(ctx.provider.executeItemAction('mc-plugins.install',row), /CATALOG_CHANGED/);
});
test('media is constrained to same-plugin immutable HTTPS image gateway', async () => {
  const url = 'https://sterling.ltd/api/v1/plugins/jellyfin/images/' + hash;
  const ctx = runtime({ payload:payload([entry({icon_url:url,screenshots:[{url,caption:'Library'}]})]) });
  const row = (await ctx.provider.readDir(ROOT)).find(item => !item.is_dir);
  assert.equal(row.extra.thumbnailUrl,url);
  assert.match(await ctx.provider.readFile(row.path), /!\[Library\]/);
  for (const invalid of [url+'?token=x',url.replace('/jellyfin/','/other/'),url.replace('https:','http:'),'https://example.test/image.png']) {
    const bad = runtime({payload:payload([entry({icon_url:invalid})])});
    await assert.rejects(bad.provider.readDir(ROOT), /REMOTE_INVALID/);
  }
});
