import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
const load = async (name, options = {}) => {
  const source = await readFile(new URL('../plugins/' + name + '/index.js', import.meta.url), 'utf8');
  const self = {}, calls = [];
  const api = { log() {}, error() {}, appAPI: {
    showDialog: async (...args) => calls.push(['dialog', ...args]),
    showProgress: (...args) => calls.push(['progress', ...args]),
    refresh: () => calls.push(['refresh']),
    openVideoPlayer: async url => calls.push(['play', url]),
    openPath: async path => calls.push(['openPath', path]),
    updateConfig: async patch => calls.push(['config', patch]),
    secureVault: { status: async () => ({ isUnlocked: true }), load: async () => 'test-key', store: async (...args) => calls.push(['vault', ...args]) },
    ...options.api
  } };
  const provider = new Function('API', 'config', 'id', 'self', 'fetch', source)(api, options.config || {}, name, self, options.fetch || (() => { throw new Error('Unexpected network'); }));
  assert.equal(provider,self.provider);
  return { provider,calls };
};
test('published provider UI hooks declare the host-required dashboard permission', async () => {
  for (const name of ['jellyfin', 'steam-library', 'sample-fs', 'sample-tool', 'mc-plugins']) {
    const source = await readFile(new URL('../plugins/' + name + '/index.js', import.meta.url), 'utf8');
    const manifest = JSON.parse(await readFile(new URL('../plugins/' + name + '/plugin.json', import.meta.url), 'utf8'));
    if (source.includes('getUI') || source.includes('handleUIAction')) {
      assert.ok(manifest.permissions.includes('ui.dashboard'), name + ' must declare ui.dashboard for host UI hooks');
    }
  }
});
test('offline filesystem stat and byte size agree without prior listing',async () => {
  const {provider} = await load('sample-fs');
  const root = await provider.readDir('sample://');
  assert.equal(root.length,3);
  for (const folder of root.filter(row => row.is_dir)) {
    for (const row of await provider.readDir(folder.path)) {
      const data = await provider.readFile(row.path);
      assert.equal((await provider.getStat(row.path)).size, typeof data === 'string' ? new TextEncoder().encode(data).length : data.length);
      assert.ok(row.path.startsWith('sample://'));
    }
  }
  assert.equal((await provider.resolvePath('sample://docs/README.md'))[0].path,'sample://');
});
test('offline filesystem totals are exact and errors never impersonate empty folders', async () => {
  const {provider} = await load('sample-fs');
  const rows = await provider.readDir('sample://');
  const total = rows.find(row=>!row.is_dir).size + await provider.getFolderSize('sample://docs') + await provider.getFolderSize('sample://media');
  assert.equal(await provider.getFolderSize('sample://'),total);
  for(const method of ['readDir','getStat','readFile','getFolderSize']) await assert.rejects(provider[method]('sample://missing'),/NOT_FOUND/);
  await assert.rejects(provider.readFile('sample://docs'),/NOT_A_FILE/);
  await assert.rejects(provider.readDir('sample://../docs'),/NOT_FOUND/);
});
test('tool truthfully labels its simulated actions and routes direct commands',async () => {
  const {provider,calls} = await load('sample-tool');
  assert.match(JSON.stringify(await provider.getUI()),/does not measure CPU/);
  await provider.getCommands()[0].execute();
  assert.deepEqual(calls[0],['dialog','sample-tool']);
  assert.equal(await provider.handleUIAction('unknown'),false);
  assert.equal(await provider.handleUIAction('sample-tool.run'),true);
  assert.deepEqual(calls.at(-1),['progress','Sample complete',100]);
});
const jellyFetch = (events, fail = null) => async (url,init) => {
  events.push({url,init});
  if(fail) return new Response('{}',{status:fail,headers:{'Content-Type':'application/json'}});
  const path = new URL(url).pathname;
  const body = path.endsWith('/Users') ? [{Id:'user1',Name:'Max'}] :
    path.endsWith('/Views') ? {Items:[{Id:'library1',Name:'Movies',IsFolder:true}]} :
    path.endsWith('/Items/library1') ? {Id:'library1',Name:'Movies',IsFolder:true} :
    path.endsWith('/Items/video1') ? {Id:'video1',Name:'Video',MediaType:'Video',Container:'mp4',Overview:'Description'} :
    {Items:[{Id:'video1',Name:'Video',MediaType:'Video',Container:'mp4'}],TotalRecordCount:1};
  return new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
};
test('Jellyfin uses injected settings and vault headers without token-bearing items',async () => {
  const events = [];
  const {provider} = await load('jellyfin',{config:{serverUrl:'https://media.test/base/',userId:'Max',apiKey:'ignored-old-key'},fetch:jellyFetch(events)});
  const libraries = await provider.readDir('jellyfin://');
  assert.equal(libraries[0].path,'jellyfin://library1');
  const rows = await provider.readDir(libraries[0].path);
  assert.equal(rows[0].path,'jellyfin://library1/video1');
  assert.equal(rows[0].size,0);
  assert.equal((await provider.getStat(rows[0].path)).is_dir,false);
  assert.ok(!JSON.stringify(rows).includes('test-key'));
  assert.ok(!JSON.stringify(await provider.getMetadata(rows[0].path)).includes('test-key'));
  assert.ok(events.every(({url,init})=>url.startsWith('https://media.test/base/') && !url.includes('ApiKey') && init.headers.Authorization.includes('Token="test-key"') && init.headers.Authorization.startsWith('MediaBrowser ') && init.redirect==='error'));
});
test('Jellyfin auth and missing configured user fail explicitly',async () => {
  const denied = await load('jellyfin',{fetch:jellyFetch([],401)});
  await assert.rejects(denied.provider.readDir('jellyfin://'),/AUTH_REQUIRED/);
  const missing = await load('jellyfin',{config:{userId:'nobody'},fetch:jellyFetch([])});
  await assert.rejects(missing.provider.readDir('jellyfin://'),/CONFIG_INVALID/);
  const locked = await load('jellyfin',{api:{secureVault:{load:async()=>{throw new Error('[VAULT_LOCKED] Unlock built-in Secret Vault.');}}}});
  await assert.rejects(locked.provider.readDir('jellyfin://'),/VAULT_LOCKED/);
});
test('Jellyfin credentials form never prefills secrets; saving is vault-only',async () => {
  const {provider,calls} = await load('jellyfin');
  const ui = await provider.getUI();
  assert.deepEqual(ui.find(block=>block.type==='form').initialValues,{});
  await provider.handleUIAction('jellyfin.save-key',{apiKey:'new-test-key'});
  assert.equal(calls[0][0],'vault');
  assert.equal(calls[0][2],'new-test-key');
  assert.equal(provider.getConfigSchema().some(field=>field.id==='apiKey'),false);
});
test('Jellyfin clears legacy plaintext settings only after a successful vault write',async () => {
  const {provider,calls} = await load('jellyfin',{config:{apiKey:'legacy-key'}});
  await provider.handleUIAction('jellyfin.save-key',{apiKey:'new-key'});
  assert.equal(calls[0][0],'vault');
  assert.deepEqual(calls[1],['config',{apiKey:null}]);
  const denied = await load('jellyfin',{config:{apiKey:'legacy-key'},api:{secureVault:{status:async()=>({isUnlocked:true}),store:async()=>{throw new Error('vault failed');}}}});
  await assert.rejects(denied.provider.handleUIAction('jellyfin.save-key',{apiKey:'new-key'}),/vault failed/);
  assert.equal(denied.calls.length,0);
});
test('Jellyfin only sends stream credentials on direct video play and rejects traversal',async () => {
  const {provider,calls} = await load('jellyfin',{fetch:jellyFetch([])});
  await provider.executeItemAction('jellyfin.play',{path:'jellyfin://library1/video1',is_dir:false,extra:{jellyfin_mediaType:'Video'}});
  assert.equal(calls[0][0],'play');
  assert.equal(new URL(calls[0][1]).searchParams.get('ApiKey'),'test-key');
  await assert.rejects(provider.readDir('jellyfin://../video1'),/NOT_FOUND/);
  await assert.rejects(provider.readFile('jellyfin://library1/video1'),/UNSUPPORTED/);
});
test('Steam virtual local shortcuts are canonical and resolve only scanned locations',async () => {
  const {provider,calls} = await load('steam-library');
  provider._scan = async()=>({apps:[],workshop:[{appid:'42',name:'Game Workshop',path:'D:\\Steam\\workshop',size:0}],libraries:[{path:'D:\\Steam',name:'D:\\Steam',size:0,appCount:0}]});
  const rows = await provider.readDir('steam://libraries');
  assert.ok(rows[0].path.startsWith('steam://libraries/'));
  await provider.executeItem(rows[0]);
  assert.equal(calls[0][1],'D:\\Steam');
  await assert.rejects(provider.executeItem({path:'steam://libraries/unknown'}),/NOT_FOUND/);
  await assert.rejects(provider.readDir('steam://unknown'),/NOT_FOUND/);
});
test('Steam metadata copying reports actual byte size and missing apps fail',async () => {
  const {provider} = await load('steam-library');
  provider._scan=async()=>({apps:[{appid:'42',name:'Game',size:9999,kind:'game'}]});
  const row = (await provider.readDir('steam://installed'))[0];
  assert.equal(row.size,new TextEncoder().encode(await provider.readFile(row.path)).length);
  await assert.rejects(provider.getStat('steam://app/404'),/NOT_FOUND/);
  await assert.rejects(provider.readFile('steam://app/404'),/NOT_FOUND/);
});
