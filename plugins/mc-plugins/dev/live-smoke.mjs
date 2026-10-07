// Read-only public-endpoint check. Native bridge semantics are emulated in Node;
// this is not an installed MC/WebView2 smoke test.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';

const source = await readFile(new URL('../index.js', import.meta.url), 'utf8');
const bridgeCalls = [];
const API = { appAPI: {
  async networkFetch(request) {
    assert.equal(request.url, 'https://sterling.ltd/api/plugins?product_id=max-commander');
    bridgeCalls.push(request.url);
    const response = await fetch(request.url, { headers: { Accept: request.accept }, credentials: 'omit', signal: AbortSignal.timeout(15000) });
    return { status: response.status, body: await response.text(), finalUrl: response.url, headers: Object.fromEntries(response.headers) };
  },
  async refresh() {}
} };
const provider = new Function('API', 'config', 'id', 'fetch', 'self', 'crypto', source)(API, {}, 'mc-plugins', fetch, {}, webcrypto);
const rows = await provider.readDir('mc-plugins://');
const plugins = rows.filter(row => !row.is_dir);
assert.ok(plugins.length > 0, 'Published public catalog should contain real entries.');
for (const item of plugins) {
  const content = await provider.readFile(item.path);
  assert.match(content, /# /);
  if (bridgeCalls.length) {
    assert.equal(item.extra.mc_plugins_package, 'Website only');
    assert.equal(provider.getItemActions(item).some(action => action.id === 'mc-plugins.download'), false);
  }
}
await provider.getCommands().find(command => command.id === 'mc-plugins.refresh').execute();
assert.equal((await provider.readDir('mc-plugins://')).filter(row => !row.is_dir).length, plugins.length);
console.log(`Public catalog listing, descriptions and refresh passed: ${plugins.map(item => item.name).join(', ')}. Mode: ${bridgeCalls.length ? 'live legacy metadata' : 'v1'}. Native host remains unverified.`);
