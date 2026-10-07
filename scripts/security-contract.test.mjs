// Real canonical providers exercised against MC's current permission/network/i18n policies.
// Host-action bookkeeping is a test adapter; this is not a native app smoke test.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const hostRoot = resolve('../mc');
const hostRequire = createRequire(hostRoot + '/package.json');
const ts = hostRequire('typescript');
function hostModule(path, require = () => { throw new Error('Unexpected host import'); }) {
  const source = readFileSync(hostRoot + '/' + path, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(require, module, module.exports);
  return module.exports;
}
const policy = hostModule('src/core/plugins/pluginHostPolicy.ts');
const network = hostModule('src/core/plugins/pluginNetworkPolicy.ts');
const ids = readdirSync('plugins', { withFileTypes: true }).filter(entry => entry.isDirectory() && entry.name !== 'packed').map(entry => entry.name);
const manifest = id => JSON.parse(readFileSync('plugins/' + id + '/plugin.json', 'utf8'));
const source = id => readFileSync('plugins/' + id + '/index.js', 'utf8');
const directMethods = new Set(['updateConfig', 'openUrl', 'openPath', 'writeClipboard', 'readClipboardText', 'installCatalogPlugin', 'openVideoPlayer']);
const aliases = { status: 'secureVaultStatus', lock: 'secureVaultLock', list: 'secureVaultList', load: 'secureVaultLoad', store: 'secureVaultStore', delete: 'secureVaultDelete' };
const rssXml = '<rss><channel><title>Fixture</title><item><guid>a1</guid><title>Article</title><link>https://publisher.test/article</link><description>Body</description></item></channel></rss>';
function runtime(id, options = {}) {
  const m = manifest(id), permissions = new Set(options.permissions ?? m.permissions), calls = [];
  let active = false, clipboardUsed = false;
  const values = new Map(options.vault ?? []);
  const invoke = (method, args) => {
    policy.authorizePluginHostMethod(permissions, method);
    if (directMethods.has(method) && !active) throw new Error('Host direct action required');
    if (method === 'readClipboardText') { if (clipboardUsed) throw new Error('Clipboard already read'); clipboardUsed = true; }
    if (method === 'showDialog' && args[0] !== id) throw new Error('Dialog owner mismatch');
    calls.push({ method, args });
    if (options.handlers?.[method]) return options.handlers[method](...args);
    if (method === 'secureVaultStatus') return { isConfigured: true, isUnlocked: true };
    if (method === 'secureVaultLoad') return values.get(args[0]) ?? 'fixture-api-key';
    if (method === 'secureVaultStore') { values.set(...args); return; }
    if (method === 'secureVaultDelete') { values.delete(args[0]); return; }
    if (method === 'networkFetch') return { status: 200, body: rssXml, finalUrl: args[0].url };
    if (method === 'localHttpRequest') return { status: 200, body: '[]', headers: {} };
    if (method === 'readDirectory') return [];
    if (method === 'pathExists') return false;
    if (method === 'readTextFile') return '';
    if (method === 'readClipboardText') return 'https://publisher.test/feed';
    if (method === 'startBackgroundTask') return 'owned-task';
  };
  const appAPI = Object.fromEntries(Object.keys(policy.PLUGIN_HOST_PERMISSIONS).map(method => [method, (...args) => invoke(method, args)]));
  appAPI.secureVault = Object.fromEntries(Object.entries(aliases).map(([key, method]) => [key, async (...args) => invoke(method, args)]));
  const scope = { URL, Request, location: { origin: 'http://tauri.localhost' }, fetch: options.fetch ?? (async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })) };
  network.installPluginNetworkPolicy(scope, permissions);
  const self = {};
  const provider = new Function('API', 'config', 'id', 'self', 'fetch', source(id))({ log() {}, error() {}, appAPI }, options.config ?? {}, id, self, scope.fetch);
  const action = async fn => { active = true; clipboardUsed = false; try { return await fn(); } finally { active = false; } };
  return { provider, calls, appAPI, action, permissions, values, scope };
}
for (const id of ids) {
  test(id + ': exact host methods are declared, allowed and denied by actual host policy', () => {
    const { permissions } = runtime(id);
    const methods = [...source(id).matchAll(/API\.appAPI\.(secureVault\.(\w+)|(\w+))/g)].map(match => match[2] ? aliases[match[2]] : match[3]);
    for (const method of new Set(methods)) {
      policy.authorizePluginHostMethod(permissions, method);
      assert.throws(() => policy.authorizePluginHostMethod(new Set(), method), /permission denied/);
    }
    assert.throws(() => policy.authorizePluginHostMethod(permissions, 'emitEvent'), /Unknown/);
  });
  test(id + ': listing/commands/UI discovery has no direct-action mutations', async () => {
    const options = id === 'jellyfin' ? { config: { serverUrl: 'http://localhost:8096', userId: 'user1' }, fetch: async url => new Response(JSON.stringify((url instanceof Request ? url.url : String(url)).endsWith('/Users') ? [{ Id: 'user1', Name: 'Max' }] : { Items: [{ Id: 'library1', Name: 'Library', IsFolder: true }] }), { headers: { 'Content-Type': 'application/json' } }) } : id === 'steam-library' ? { config: { steamPath: 'C:\\Steam' }, handlers: { pathExists: () => true } } : {};
    const ctx = runtime(id, options), m = manifest(id);
    if (m.type === 'filesystem') {
      let rows;
      if (id === 'mc-plugins') rows = await ctx.provider.readDir(m.scheme + '://').catch(error => { assert.match(error.message, /REMOTE_INVALID/); return []; });
      else rows = await ctx.provider.readDir(m.scheme + '://');
      for (const row of rows) { policy.validatePluginItemPaths(row, m.scheme, ctx.permissions); assert.ok(row.path.startsWith(m.scheme + '://')); }
    }
    ctx.provider.getCommands?.();
    assert.ok(!ctx.calls.some(call => directMethods.has(call.method)));
  });
  if (manifest(id).type === 'filesystem') test(id + ': foreign/traversal provider reads reject', async () => {
    const ctx = runtime(id);
    for (const path of ['foreign://item', manifest(id).scheme + '://%2e%2e', manifest(id).scheme + '://..']) {
      await assert.rejects(Promise.resolve().then(() => ctx.provider.readDir(path)));
    }
  });
}
test('RSS previews never write config; Mark as Read is an awaited direct action', async () => {
  const ctx = runtime('rss-manager', { config: { feeds: [{ id: 'feed-a', name: 'Fixture', url: 'https://publisher.test/feed' }] } });
  const row = (await ctx.provider.readDir('rss://all'))[0];
  assert.match(await ctx.provider.readFile(row.path), /Article/);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(ctx.calls.filter(call => call.method === 'updateConfig').length, 0);
  await assert.rejects(ctx.provider.executeItemAction('mark-read', row), /direct action/);
  await ctx.action(() => ctx.provider.executeItemAction('mark-read', row));
  assert.deepEqual(ctx.calls.find(call => call.method === 'updateConfig').args[0].readArticleIds, [row.extra.articleId]);
  await ctx.action(() => ctx.provider.getCommands().find(command => command.id === 'rss.detectClipboard').execute());
  assert.equal(ctx.calls.filter(call => call.method === 'readClipboardText').length, 1);
  await ctx.action(async () => { ctx.appAPI.readClipboardText(); assert.throws(() => ctx.appAPI.readClipboardText(), /already read/); });
});
test('RSS publisher credentials and internal/loopback images are never exposed as thumbnail URLs', async () => {
  const ctx = runtime('rss-manager', { config: { feeds: [{ id: 'a', url: 'https://publisher.test/feed', thumbnailUrl: 'http://user:password@localhost/icon.png' }] } });
  const [row] = await ctx.provider.readDir('rss://feeds');
  policy.validatePluginThumbnail(row.extra.thumbnailUrl, ctx.permissions);
  assert.doesNotMatch(JSON.stringify(row), /user:password|localhost\/icon/);
});
test('Vault preview/metadata do not expose notes containing previous secrets', async () => {
  const record = { id: 's1', category: 'Login', title: 'Fixture', secret: 'current-secret', notes: 'Previous secret: old-secret', username: 'max' };
  const ctx = runtime('vault', { vault: [['index', JSON.stringify({ items: [record] })], ['item:s1', JSON.stringify(record)]] });
  const rows = await ctx.provider.readDir('vault://Login');
  const row = rows.find(item => item.name.endsWith('.secret'));
  const preview = await ctx.provider.readFile(row.path), metadata = await ctx.provider.getMetadata(row.path);
  assert.doesNotMatch(preview + JSON.stringify(metadata) + JSON.stringify(rows), /current-secret|old-secret/);
  await assert.rejects(ctx.provider.executeItemAction('copy-secret', row), /direct action/);
  await ctx.action(() => ctx.provider.executeItemAction('copy-secret', row));
  assert.equal(ctx.calls.find(call => call.method === 'writeClipboard').args[0], 'current-secret');
  assert.equal(JSON.parse(ctx.values.get('item:s1')).notes, record.notes);
});
test('GitHub redirects are never followed; only explicit asset actions hand off verified public download URLs', async () => {
  const ctx = runtime('github-releases', { config: { repositories: 'owner/repo' }, fetch: async () => new Response(JSON.stringify({ id: 456, browser_download_url: 'https://github.com/owner/repo/releases/download/v1/app.zip' }), { headers: { 'Content-Type': 'application/json' } }) });
  const row = { name: 'app.zip', path: 'github-releases://owner/repo/release/123/asset/456--app.zip' };
  await assert.rejects(ctx.provider.readFile(row.path), /UNSUPPORTED_DOWNLOAD/);
  await assert.rejects(ctx.provider.executeItemAction('github.download', row), /direct action/);
  await ctx.action(() => ctx.provider.executeItemAction('github.download', row));
  assert.equal(ctx.calls.find(call => call.method === 'openUrl').args[0], 'https://github.com/owner/repo/releases/download/v1/app.zip');
  const malicious = runtime('github-releases', { config: { repositories: 'owner/repo' }, fetch: async () => new Response(JSON.stringify({ browser_download_url: 'http://localhost/secret' })) });
  await assert.rejects(malicious.action(() => malicious.provider.executeItem(row)), /Unexpected/);
});
test('actual Worker network policy denies missing HTTP/localhost and forces no cookies or redirects', async () => {
  let sent;
  const ctx = runtime('yts', { fetch: async (request, options) => { sent = options; return new Response('{}'); } });
  await ctx.scope.fetch('https://publisher.test/data', { credentials: 'include', redirect: 'follow' });
  assert.deepEqual(sent, { credentials: 'omit', redirect: 'error' });
  assert.throws(() => runtime('yts', { permissions: [] }).scope.fetch('https://publisher.test'), /network.http/);
  assert.throws(() => runtime('jellyfin', { permissions: ['network.http'] }).scope.fetch('http://localhost:8096'), /network.localhost/);
  assert.throws(() => ctx.scope.fetch('http://tauri.localhost/path'), /denied/);
});
test('qBittorrent/YTS column translations survive isolated namespaces, lazy locale loading and replacement cleanup', async () => {
  const i18n = hostRequire('i18next').createInstance();
  const translations = hostModule('src/i18n/index.ts', name => {
    if (name === 'i18next') return { default: i18n };
    if (name === 'react-i18next') return { initReactI18next: { type: '3rdParty', init() {} } };
    if (name === './locales/en.json') return { default: { name: 'Core name' } };
    if (name === './languageResources') return { DEFAULT_LANGUAGE: 'en', LANGUAGES: [], resolveLanguageCode: language => language || 'en', localeResourceLoaders: { es: async () => ({ name: 'Nombre MC' }) } };
    throw new Error('Unexpected translation dependency: ' + name);
  });
  for (const id of ['qbittorrent', 'yts']) {
    const { provider } = runtime(id);
    const first = translations.registerPluginTranslationResources(id, provider.i18n);
    const column = Object.values(provider.customColumns)[0];
    assert.notEqual(translations.translatePluginLabel(id, column.label), column.label.slice(5));
    await i18n.changeLanguage('es');
    assert.equal(i18n.t('name'), 'Nombre MC');
    const replacement = translations.registerPluginTranslationResources(id, provider.i18n);
    translations.unregisterPluginTranslationResources(id, first);
    assert.notEqual(translations.translatePluginLabel(id, column.label), column.label.slice(5));
    translations.unregisterPluginTranslationResources(id, replacement);
    assert.equal(translations.translatePluginLabel(id, column.label), column.label.slice(5));
    const enabled = translations.registerPluginTranslationResources(id, provider.i18n);
    assert.notEqual(translations.translatePluginLabel(id, column.label), column.label.slice(5));
    translations.unregisterPluginTranslationResources(id, enabled);
  }
});


test('Jellyfin localhost browse works; playback credentials remain direct-action only', async () => {
  const ctx = runtime('jellyfin', { config: { serverUrl: 'http://localhost:8096', userId: 'user1' }, fetch: async request => {
    const url = request instanceof Request ? request.url : String(request);
    const body = url.endsWith('/Users') ? [{ Id: 'user1', Name: 'Max' }] : url.endsWith('/Views') ? { Items: [{ Id: 'library1', Name: 'Library', IsFolder: true }] } : { Id: 'video1', Name: 'Video', MediaType: 'Video', Container: 'mp4' };
    return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  } });
  assert.equal((await ctx.provider.readDir('jellyfin://')).length, 1);
  const item = { path: 'jellyfin://library1/video1', is_dir: false, extra: { jellyfin_mediaType: 'Video' } };
  await assert.rejects(ctx.provider.executeItemAction('jellyfin.play', item), /direct action/);
  await ctx.action(() => ctx.provider.executeItemAction('jellyfin.play', item));
  assert.equal(new URL(ctx.calls.find(call => call.method === 'openVideoPlayer').args[0]).searchParams.get('ApiKey'), 'fixture-api-key');
  assert.ok(!JSON.stringify(await ctx.provider.getMetadata(item.path)).includes('fixture-api-key'));
});

test('Steam native scanning requires local.fs.read and shell actions remain explicit', async () => {
  const denied = runtime('steam-library', { config: { steamPath: 'C:\\Steam' }, permissions: manifest('steam-library').permissions.filter(permission => permission !== 'local.fs.read') });
  assert.throws(() => denied.appAPI.pathExists('C:\\Steam'), /permission denied/);
  await assert.rejects(denied.provider.readDir('steam://'), /NOT_FOUND/);
  assert.equal(denied.calls.length, 0);
  const ctx = runtime('steam-library');
  ctx.provider._scan = async () => ({ apps: [], workshop: [], libraries: [{ path: 'C:\\Steam', name: 'Steam', appCount: 0, size: 0 }] });
  const [row] = await ctx.provider.readDir('steam://libraries');
  await assert.rejects(ctx.provider.executeItem(row), /direct action/);
  await ctx.action(() => ctx.provider.executeItem(row));
  assert.equal(ctx.calls.find(call => call.method === 'openPath').args[0], 'C:\\Steam');
});

test('qBittorrent migrates only from a direct action, verifies vault before clearing legacy config', async () => {
  const config = { qbittorrentUsername: 'fixture-user', qbittorrentPassword: ' fixture-password ' };
  const ctx = runtime('qbittorrent', { config });
  await assert.rejects(ctx.provider._login(), /migrate/);
  assert.equal(ctx.calls.length, 0);
  assert.ok(!JSON.stringify(await ctx.provider.getUI()).includes('fixture-password'));
  assert.ok(!ctx.provider.getConfigSchema().some(field => /Username|Password/.test(field.id)));
  await ctx.action(() => ctx.provider.handleUIAction('qbittorrent.migrate-credentials', {}));
  const calls = ctx.calls.map(call => call.method);
  assert.deepEqual(calls.slice(0, 3), ['secureVaultStore', 'secureVaultLoad', 'updateConfig']);
  const stored = JSON.parse(ctx.values.get('webui-credentials:http://localhost:8080'));
  assert.deepEqual(stored, { username: config.qbittorrentUsername, password: config.qbittorrentPassword });
  assert.deepEqual(ctx.calls.find(call => call.method === 'updateConfig').args[0], { useVaultCredentials: true, qbittorrentUsername: null, qbittorrentPassword: null });
  assert.equal(config.qbittorrentPassword, ' fixture-password ');
});

test('qBittorrent vault write/readback failures preserve plaintext settings and never clear config', async () => {
  for (const handlers of [{ secureVaultStore: () => { throw new Error('locked'); } }, { secureVaultLoad: () => 'wrong-record' }]) {
    const config = { qbittorrentUsername: 'user', qbittorrentPassword: 'password' };
    const ctx = runtime('qbittorrent', { config, handlers });
    await assert.rejects(ctx.action(() => ctx.provider.handleUIAction('qbittorrent.migrate-credentials', {})), /locked|VAULT_ERROR/);
    assert.ok(!ctx.calls.some(call => call.method === 'updateConfig'));
    assert.equal(config.qbittorrentPassword, 'password');
  }
});

test('qBittorrent vault login preserves exact password, bounds target and keeps unauthenticated mode vault-free', async () => {
  const credentials = { username: 'user', password: ' password ' };
  const ctx = runtime('qbittorrent', { config: { useVaultCredentials: true }, vault: [['webui-credentials:http://localhost:8080', JSON.stringify(credentials)]], handlers: { localHttpRequest: request => ({ ok: true, status: 200, body: 'Ok.', headers: { 'set-cookie': 'SID=fixture; HttpOnly' } }) } });
  await ctx.provider._login();
  const request = ctx.calls.find(call => call.method === 'localHttpRequest').args[0];
  assert.equal(new URLSearchParams(request.body).get('password'), credentials.password);
  assert.equal(ctx.provider._cookie, 'SID=fixture');
  const noAuth = runtime('qbittorrent'); await noAuth.provider._login(); assert.equal(noAuth.calls.length, 0);
  for (const url of ['https://remote.test', 'http://user:password@localhost:8080', 'http://localhost:8080?token=secret']) {
    assert.throws(() => runtime('qbittorrent', { config: { qbittorrentUrl: url } }).provider._base(), /CONFIG_INVALID/);
  }
});

test('qBittorrent config failure retains verified vault copy and passive save cannot clear settings', async () => {
  const config = { qbittorrentUsername: 'user', qbittorrentPassword: 'password' };
  const ctx = runtime('qbittorrent', { config, handlers: { updateConfig: () => { throw new Error('config failure'); } } });
  await assert.rejects(ctx.action(() => ctx.provider.handleUIAction('qbittorrent.migrate-credentials', {})), /config failure/);
  assert.ok(ctx.values.has('webui-credentials:http://localhost:8080'));
  assert.equal(config.qbittorrentPassword, 'password');
  const passive = runtime('qbittorrent', { config });
  await assert.rejects(passive.provider.handleUIAction('qbittorrent.migrate-credentials', {}), /direct action/);
  assert.ok(!passive.calls.some(call => call.method === 'updateConfig'));
});
