// Offline reference provider: all displayed bytes are generated locally.
const ROOT = 'sample://', DATE = '2026-10-06T00:00:00.000Z';
const IMAGE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADAQH/4vS7iAAAAABJRU5ErkJggg==';
const contents = {
  'docs/README.md': '# Sample Filesystem\n\nOffline examples of canonical paths, columns, thumbnails, and byte-accurate copying.\n',
  'config.json': JSON.stringify({ example: true, serviceConnected: false }, null, 2),
  'media/photo.png': Uint8Array.from(atob(IMAGE), character => character.charCodeAt(0))
};
const directories = new Set(['', 'docs', 'media']);
function relative(path) {
  const value = String(path || ROOT);
  if (!/^sample:(?:[/\\]*)/i.test(value)) throw new Error('[NOT_FOUND] Unsupported sample path.');
  const key = value.replace(/^sample:[/\\]*/i, '').replace(/\\/g, '/').replace(/\/+$/, '');
  if (key.split('/').some(part => part === '.' || part === '..')) throw new Error('[NOT_FOUND] Invalid sample path.');
  return key;
}
function entry(key) {
  const folder = directories.has(key);
  if (!folder && !Object.prototype.hasOwnProperty.call(contents, key)) throw new Error('[NOT_FOUND] Sample item does not exist.');
  const data = contents[key];
  return { name: key.split('/').pop() || 'Sample Filesystem', path: ROOT + key, is_dir: folder,
    size: folder ? 0 : typeof data === 'string' ? new TextEncoder().encode(data).length : data.length,
    modified: DATE, extra: folder ? {} : { sample_rating: key.endsWith('.png') ? 5 : 4 } };
}
const provider = {
  id: 'sample-fs', name: 'Sample Filesystem', scheme: 'sample', type: 'filesystem', pluginUiVersion: 2,
  capabilities: { readonly: true, no_stream: true, preferredViewMode: 'thumbnails' },
  customColumns: { sample_rating: { label: 'Rating', width: 90, type: 'number' } },
  async readDir(path) {
    const key = relative(path);
    if (!directories.has(key)) throw new Error('[NOT_FOUND] Sample folder does not exist.');
    const prefix = key ? key + '/' : '';
    return [...directories, ...Object.keys(contents)].filter(candidate => candidate !== key && candidate.startsWith(prefix) && !candidate.slice(prefix.length).includes('/')).map(entry);
  },
  async getStat(path) { return entry(relative(path)); },
  async readFile(path) {
    const key = relative(path); entry(key);
    if (directories.has(key)) throw new Error('[NOT_A_FILE] Select a sample file.');
    const data = contents[key]; return typeof data === 'string' ? data : data.slice();
  },
  async getFolderSize(path) {
    const key = relative(path);
    if (!directories.has(key)) throw new Error('[NOT_FOUND] Sample folder does not exist.');
    const prefix = key ? key + '/' : '';
    return Object.keys(contents).filter(candidate => candidate.startsWith(prefix)).reduce((total, candidate) => total + entry(candidate).size, 0);
  },
  async getThumbnail(path) { const key = relative(path); entry(key); return key === 'media/photo.png' ? 'data:image/png;base64,' + IMAGE : undefined; },
  async resolvePath(path) {
    const key = relative(path); entry(key);
    const result = [{ name: 'Sample Filesystem', path: ROOT }];
    const parts = key.split('/').filter(Boolean);
    parts.forEach((part, index) => result.push({ name: part, path: ROOT + parts.slice(0, index + 1).join('/') }));
    return result;
  },
  async getUI() { return [
    { type: 'header', id: 'sample-header', title: 'Sample Filesystem', subtitle: 'Offline developer example' },
    { type: 'notice', id: 'sample-notice', tone: 'info', content: 'Folders, documents, and a tiny image are generated locally. No account or server is used.' }
  ]; }
};
self.provider = provider;
return provider;
