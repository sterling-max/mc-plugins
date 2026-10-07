// Jellyfin credentials stay in MC Secret Vault; virtual items never contain tokens.
const ROOT = 'jellyfin://';
const source = new URL(String(config.serverUrl || 'http://localhost:8096').replace(/\/*$/, '/') );
if (!['http:', 'https:'].includes(source.protocol) || source.username || source.password || source.search || source.hash) throw new Error('[CONFIG_INVALID] Use an HTTP(S) server URL without credentials.');
function pathParts(path) {
  const value = String(path || ROOT);
  if (!/^jellyfin:/i.test(value)) throw new Error('[NOT_FOUND] Unsupported Jellyfin path.');
  const parts = value.replace(/^jellyfin:[/\\]*/i, '').replace(/\\/g, '/').split('/').filter(Boolean);
  if (parts.some(part => !/^[a-zA-Z0-9-]{1,128}$/.test(part))) throw new Error('[NOT_FOUND] Invalid Jellyfin item ID.');
  return parts;
}
function urlFor(path) { return new URL(path.replace(/^\//, ''), source); }
async function credential() {
  // The host checks vault state and guides eligible direct actions to Security.
  const value = await API.appAPI.secureVault.load('api-key:' + source.origin + source.pathname);
  if (!value) throw new Error('[AUTH_REQUIRED] Use Jellyfin: Set API key to connect your server.');
  return value;
}
async function request(path, params = {}, limit = 2 * 1024 * 1024, image = false) {
  const token = await credential(), url = urlFor(path);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)));
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
  let reader;
  try {
    const authorization = `MediaBrowser Client="Max Commander", Device="MC Plugin", DeviceId="mc-plugin-jellyfin", Version="2.1.3", Token="${encodeURIComponent(token)}"`;
    const response = await fetch(url.href, { headers: { Authorization: authorization, Accept: image ? 'image/*' : 'application/json' }, signal: controller.signal, credentials: 'omit', redirect: 'error' });
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? '[AUTH_REQUIRED] Jellyfin rejected the API key.' : response.status === 404 ? '[NOT_FOUND] Jellyfin item no longer exists.' : '[REMOTE_ERROR] Jellyfin request failed (' + response.status + ').');
    const mime = (response.headers.get('Content-Type') || '').split(';')[0].toLowerCase();
    if (image ? !['image/png','image/jpeg','image/webp'].includes(mime) : mime !== 'application/json') throw new Error('[REMOTE_INVALID] Jellyfin returned an unsupported response.');
    if (Number(response.headers.get('Content-Length')) > limit || !response.body?.getReader) throw new Error('[TOO_LARGE] Jellyfin response cannot be read within the limit.');
    reader = response.body.getReader();
    let size = 0; const chunks = [];
    while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > limit) throw new Error('[TOO_LARGE] Jellyfin response exceeds the limit.'); chunks.push(chunk.value); }
    const bytes = new Uint8Array(size); let offset = 0;
    chunks.forEach(chunk => { bytes.set(chunk, offset); offset += chunk.length; });
    if (image) { let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte); return 'data:' + mime + ';base64,' + btoa(binary); }
    try { return JSON.parse(new TextDecoder().decode(bytes)); } catch (_) { throw new Error('[REMOTE_INVALID] Jellyfin returned invalid JSON.'); }
  } catch (error) {
    if (String(error?.message).startsWith('[')) throw error;
    throw new Error(controller.signal.aborted ? '[NETWORK_TIMEOUT] Jellyfin took too long to respond.' : '[NETWORK_OFFLINE] Jellyfin could not be reached. Check server URL, network, and CORS settings.');
  } finally { clearTimeout(timer); controller.abort(); if (reader) reader.releaseLock(); }
}
let userId;
async function user() {
  if (userId) return userId;
  const users = await request('Users');
  if (!Array.isArray(users) || !users.length) throw new Error('[AUTH_REQUIRED] No Jellyfin user is available.');
  const selected = String(config.userId || '').trim();
  const found = selected ? users.find(item => item.Id === selected || String(item.Name).toLowerCase() === selected.toLowerCase()) : users[0];
  if (!found || !/^[a-zA-Z0-9-]{1,128}$/.test(found.Id)) throw new Error('[CONFIG_INVALID] Configured Jellyfin user was not found.');
  return userId = found.Id;
}
function folder(item) { return Boolean(item.IsFolder || ['CollectionFolder','Folder','Series','Season','BoxSet','MusicAlbum','MusicArtist'].includes(item.Type)); }
function fileItem(item, parts) {
  if (!/^[a-zA-Z0-9-]{1,128}$/.test(item.Id)) throw new Error('[REMOTE_INVALID] Jellyfin returned an invalid item ID.');
  const date = Date.parse(item.DateCreated || item.PremiereDate || '');
  return { name: String(item.Name || item.Id), path: ROOT + [...parts, item.Id].join('/'), is_dir: folder(item),
    size: 0, modified: Number.isFinite(date) ? new Date(date).toISOString() : '1970-01-01T00:00:00.000Z',
    extra: { jellyfin_year: Number.isFinite(item.ProductionYear) ? item.ProductionYear : '', jellyfin_rating: Number.isFinite(item.CommunityRating) ? item.CommunityRating.toFixed(1) : '', jellyfin_mediaType: String(item.MediaType || item.Type || '') } };
}
async function detail(parts) { return request('Users/' + await user() + '/Items/' + parts.at(-1)); }
const provider = {
  id: 'jellyfin', name: 'Jellyfin', scheme: 'jellyfin', type: 'filesystem', pluginUiVersion: 2,
  capabilities: { readonly: true, no_stream: true, preferredViewMode: 'thumbnails' },
  customColumns: { jellyfin_year: { label: 'Year', width: 60, type: 'number' }, jellyfin_rating: { label: 'Rating', width: 65, type: 'string' }, jellyfin_mediaType: { label: 'Type', width: 95, type: 'string' } },
  getConfigSchema() { return [
    { id: 'serverUrl', type: 'string', label: 'Server URL', defaultValue: 'http://localhost:8096', required: true },
    { id: 'userId', type: 'string', label: 'User ID or username', description: 'Leave blank to use the first available user.' }
  ]; },
  async readDir(path) {
    const parts = pathParts(path), selected = await user();
    if (parts.length && !folder(await detail(parts))) throw new Error('[NOT_A_FOLDER] Select a Jellyfin folder.');
    const result = parts.length ? await request('Users/' + selected + '/Items', { ParentId: parts.at(-1), SortBy: 'SortName', SortOrder: 'Ascending', Limit: 500, Fields: 'ProductionYear,CommunityRating,MediaType' }) : await request('Users/' + selected + '/Views');
    if (!Array.isArray(result.Items)) throw new Error('[REMOTE_INVALID] Jellyfin returned an invalid library.');
    if (result.Items.length > 500 || result.TotalRecordCount > 500) throw new Error('[TOO_LARGE] This folder exceeds 500 items. Split the library into smaller folders.');
    return result.Items.map(item => fileItem(item, parts));
  },
  async getStat(path) { const parts = pathParts(path); return parts.length ? fileItem(await detail(parts), parts.slice(0, -1)) : { name: 'Jellyfin', path: ROOT, size: 0, is_dir: true, modified: '1970-01-01T00:00:00.000Z' }; },
  async getFolderSize() { return 0; },
  async readFile() { throw new Error('[UNSUPPORTED] Jellyfin media cannot be copied. Use Play video for supported videos.'); },
  async getThumbnail(path) { const parts = pathParts(path); if (!parts.length) return undefined; try { return await request('Items/' + parts.at(-1) + '/Images/Primary', { maxHeight: 300, maxWidth: 200, quality: 85 }, 512 * 1024, true); } catch (_) { return undefined; } },
  async getMetadata(path) { const parts = pathParts(path); if (!parts.length) return undefined; const item = await detail(parts); return { title: item.Name, overview: item.Overview, year: item.ProductionYear, mediaType: item.MediaType }; },
  async resolvePath(path) { const parts = pathParts(path), crumbs = [{ name: 'Jellyfin', path: ROOT }]; for (let i = 0; i < parts.length; i++) { const item = await detail(parts.slice(0, i + 1)); crumbs.push({ name: item.Name || parts[i], path: ROOT + parts.slice(0, i + 1).join('/') }); } return crumbs; },
  getCommands() { return [{ id: 'jellyfin.credentials', label: 'Jellyfin: Set API key', shortLabel: 'Set API key', icon: 'key', execute: async () => API.appAPI.showDialog(id) }]; },
  getItemActions(item) { return item?.extra?.jellyfin_mediaType === 'Video' ? [{ id: 'jellyfin.play', label: 'Play video', icon: 'video' }] : []; },
  async executeItem(item) { return this.executeItemAction('jellyfin.play', item); },
  async executeItemAction(actionId, item) {
    if (actionId !== 'jellyfin.play' || item?.is_dir || item?.extra?.jellyfin_mediaType !== 'Video') return false;
    const parts = pathParts(item.path), info = await detail(parts);
    if (info.MediaType !== 'Video' || !/^[a-zA-Z0-9]{1,12}$/.test(info.Container || 'mp4')) throw new Error('[UNSUPPORTED] This item has no supported direct video stream.');
    const url = urlFor('Videos/' + parts.at(-1) + '/stream.' + (info.Container || 'mp4'));
    url.searchParams.set('Static', 'true'); url.searchParams.set('ApiKey', await credential());
    // Credential-bearing URL is sent only to the player after a direct Play action.
    await API.appAPI.openVideoPlayer(url.href); return true;
  },
  async getUI() { return [
    { type: 'header', id: 'jellyfin-header', title: 'Jellyfin connection', subtitle: 'Store your server API key in Secret Vault' },
    { type: 'notice', id: 'jellyfin-help', tone: 'info', content: 'Configure server URL in plugin settings. Unlock Secret Vault before saving a key. Only direct video playback is supported; the player receives an authenticated stream URL when you choose Play.' },
    { type: 'form', id: 'jellyfin-key', actionId: 'jellyfin.save-key', submitLabel: 'Save API key', closeOnSubmit: true, fields: [{ id: 'apiKey', type: 'password', label: 'Jellyfin API key', required: true }], initialValues: {} }
  ]; },
  async handleUIAction(actionId, data) {
    if (actionId !== 'jellyfin.save-key') return false;
    const key = String(data?.apiKey || '').trim();
    if (!key || key.length > 4096 || /[\r\n\0]/.test(key)) throw new Error('[CONFIG_INVALID] Enter a valid Jellyfin API key.');
    await API.appAPI.secureVault.store('api-key:' + source.origin + source.pathname, key);
    // Remove legacy plaintext credentials only after the vault accepted the key.
    if (config.apiKey != null) await API.appAPI.updateConfig({ apiKey: null });
    userId = undefined; API.appAPI.refresh(); return true;
  }
};
self.provider = provider;
return provider;
