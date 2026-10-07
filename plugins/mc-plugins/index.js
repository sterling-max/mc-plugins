// Self-contained MC worker provider. Remote content is data, never executable code.
const PLUGIN_ID = 'mc-plugins';
const ROOT = 'mc-plugins://';
const SITE = 'https://sterling.ltd';
const CATALOG_URL = `${SITE}/api/v1/plugins?product_id=max-commander`;
const LEGACY_CATALOG_URL = `${SITE}/api/plugins?product_id=max-commander`;
const WEBSITE_URL = `${SITE}/products/max-commander/plugins`;
const UNKNOWN_DATE = '';
const MAX_CATALOG_BYTES = 1024 * 1024;
const MAX_PLUGINS = 500;
const MAX_PINNED_RELEASES = 128;
const encoder = new TextEncoder();
const pinnedReleases = new Map();
const statusCache = new Map();
let catalogCache = null;
let pendingCatalog = null;
let generation = 0;

function fail(code, message) { return new Error(`[${code}] ${message}`); }
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function setting(key, fallback, minimum, maximum) {
  const value = Number(config[key] ?? fallback);
  return Number.isFinite(value) ? Math.min(maximum, Math.max(minimum, value)) : fallback;
}
function maxDownloadBytes() { return Math.floor(setting('maxDownloadMiB', 25, 1, 25) * 1024 * 1024); }
function utf8Size(text) { return encoder.encode(text).byteLength; }
function markdownText(value) { return String(value).replace(/([\\`*_{}\[\]<>#+!|])/g, '\\$1').replace(/[\r\n]+/g, ' '); }
function text(value, field, limit, required = false) {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim()) || /\u0000/.test(value)) {
    throw fail('REMOTE_INVALID', `Catalog field ${field} is invalid.`);
  }
  return value.trim();
}
function stringList(value, field, maximum = 64) {
  if (!Array.isArray(value) || value.length > maximum) throw fail('REMOTE_INVALID', `Catalog field ${field} is invalid.`);
  return value.map(entry => text(entry, field, 128, true));
}
function releaseDate(value) {
  if (value == null || value === '') return UNKNOWN_DATE;
  // Optional additive catalog field; malformed dates remain unknown, never epoch.
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return UNKNOWN_DATE;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return UNKNOWN_DATE;
  const canonical = new Date(parsed).toISOString();
  return canonical.slice(0, 19) === value.slice(0, 19) ? canonical : UNKNOWN_DATE;
}
function safeUrl(value) {
  let url;
  try { url = new URL(value); } catch (_) { throw fail('REMOTE_INVALID', 'Catalog package URL is invalid.'); }
  // Official packages must stay on the public Sterling gateway. No redirect handoff.
  if (url.origin !== SITE || url.username || url.password || url.hash) {
    throw fail('REMOTE_INVALID', 'Catalog package URL must use the official Sterling gateway.');
  }
  return url;
}
function normalizeCatalog(payload) {
  if (!object(payload) || payload.schema_version !== 1 || !Array.isArray(payload.plugins) || payload.plugins.length > MAX_PLUGINS) {
    throw fail('REMOTE_INVALID', 'Sterling returned an unsupported plugin catalog.');
  }
  const revision = text(payload.revision, 'revision', 160, true);
  const ids = new Set();
  const plugins = payload.plugins.map(raw => {
    if (!object(raw)) throw fail('REMOTE_INVALID', 'Catalog plugin entry is invalid.');
    const id = text(raw.id, 'id', 100, true);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id)) throw fail('REMOTE_INVALID', 'Catalog contains an invalid or duplicate plugin ID.');
    ids.add(id);
    if (raw.product_id !== 'max-commander') throw fail('REMOTE_INVALID', 'Catalog contains another product.');
    const version = text(raw.version, 'version', 100, true);
    const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
    if (!versionPattern.test(version)) throw fail('REMOTE_INVALID', 'Catalog plugin version is invalid.');
    const minAppVersion = raw.min_app_version == null ? null : text(raw.min_app_version, 'min_app_version', 100, true);
    if (minAppVersion !== null && !versionPattern.test(minAppVersion)) throw fail('REMOTE_INVALID', 'Catalog minimum app version is invalid.');
    const entry = {
      id, version, min_app_version: minAppVersion, released_at: releaseDate(raw.released_at),
      name: text(raw.name, 'name', 200, true),
      author: text(raw.author, 'author', 200),
      category: text(raw.category, 'category', 100) || 'Other',
      summary: text(raw.summary, 'summary', 1200),
      description_markdown: text(raw.description_markdown, 'description_markdown', 65536),
      changelog_markdown: text(raw.changelog_markdown, 'changelog_markdown', 65536),
      platforms: stringList(raw.platforms, 'platforms', 16),
      permissions: stringList(raw.permissions, 'permissions'),
      package: null,
      icon_url: mediaUrl(raw.icon_url, id),
      screenshots: mediaScreenshots(raw.screenshots, id)
    };
    if (entry.category === '.' || entry.category === '..' || /[\x00-\x1f\\]/.test(entry.category)) throw fail('REMOTE_INVALID', 'Catalog category is invalid.');
    if (raw.package != null) {
      const pkg = raw.package;
      if (!object(pkg) || !Number.isSafeInteger(pkg.size_bytes) || pkg.size_bytes <= 0 || !/^[a-f0-9]{64}$/.test(pkg.sha256)) {
        throw fail('REMOTE_INVALID', 'Catalog package size or SHA-256 is invalid.');
      }
      const url = safeUrl(text(pkg.download_url, 'download_url', 2048, true));
      if (url.pathname !== `/api/v1/plugins/${id}/download` || url.searchParams.getAll('version').length !== 1 || url.searchParams.getAll('sha256').length !== 1 || url.searchParams.get('version') !== version || url.searchParams.get('sha256') !== pkg.sha256) {
        throw fail('REMOTE_INVALID', 'Catalog package URL does not identify the advertised release.');
      }
      entry.package = { download_url: url.href, size_bytes: pkg.size_bytes, sha256: pkg.sha256 };
    }
    return entry;
  });
  return { revision, plugins: plugins.sort((a, b) => (Date.parse(b.released_at) || 0) - (Date.parse(a.released_at) || 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) };
}

function mediaUrl(value, id) {
  if (value == null) return null;
  const url = safeUrl(text(value, 'media URL', 2048, true));
  if (!new RegExp('^/api/v1/plugins/' + id + '/images/[a-f0-9]{64}$').test(url.pathname) || url.search) throw fail('REMOTE_INVALID', 'Catalog image must use the official media gateway for this plugin.');
  return url.href;
}
function mediaScreenshots(value, id) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 8) throw fail('REMOTE_INVALID', 'Catalog screenshots are invalid.');
  return value.map(item => {
    if (!object(item)) throw fail('REMOTE_INVALID', 'Catalog screenshot is invalid.');
    return { url: mediaUrl(text(item.url, 'screenshot URL', 2048, true), id), caption: text(item.caption || '', 'screenshot caption', 500) };
  });
}
function releaseRequest(entry) { return { id: entry.id, version: entry.version, sha256: entry.package.sha256 }; }
async function statusFor(entry) {
  if (!entry.package || typeof API.appAPI.getCatalogPluginStatus !== 'function') return null;
  const key = `${entry.id}@${entry.version}@${entry.package.sha256}`;
  const cached = statusCache.get(key);
  if (cached && Date.now() - cached.time < 5000) return cached.value;
  try {
    const value = await API.appAPI.getCatalogPluginStatus(releaseRequest(entry));
    if (!object(value) || value.id !== entry.id || value.version !== entry.version || !['not-installed','installed','update-available','newer-installed'].includes(value.state) || typeof value.compatible !== 'boolean' || typeof value.available !== 'boolean') throw fail('REMOTE_INVALID', 'MC returned invalid installation status.');
    if (statusCache.size >= MAX_PLUGINS) statusCache.clear();
    statusCache.set(key, { time: Date.now(), value }); return value;
  } catch (_) { return { state: 'unknown', compatible: false, available: false, reason: 'MC could not check this release. Refresh or update MC.' }; }
}
async function catalogItems(entries) {
  const rows = [];
  for (let offset = 0; offset < entries.length; offset += 6) {
    rows.push(...await Promise.all(entries.slice(offset, offset + 6).map(async entry => descriptionItem(entry, await statusFor(entry)))));
  }
  return rows;
}

function httpError(status) {
  if (status === 404) return fail('NOT_FOUND', 'This catalog or package is not published.');
  if (status === 409 || status === 410) return fail('RELEASE_CHANGED', 'This release is no longer available. Refresh the catalog.');
  if (status === 429) return fail('RATE_LIMITED', 'Sterling is busy. Try again shortly.');
  if (status === 401 || status === 403) return fail('AUTH_REQUIRED', 'Sterling did not allow access to this public resource.');
  return fail('REMOTE_ERROR', `Sterling request failed (${status}).`);
}

async function fetchBytes(url, limit, accept, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let reader;
  let completed = false;
  try {
    const response = await fetch(url, {
      headers: { Accept: accept }, credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', signal: controller.signal, cache: 'no-store'
    });
    if (!response.ok) throw httpError(response.status);
    const mime = String(response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (accept === 'application/json' && mime === 'text/html') throw fail('CATALOG_UNAVAILABLE', 'The verified catalog endpoint is not published yet.');
    if (accept === 'application/json' && mime !== 'application/json') throw fail('REMOTE_INVALID', 'Sterling did not return a JSON catalog.');
    if (accept !== 'application/json' && !['application/octet-stream', 'application/zip', 'application/x-zip-compressed'].includes(mime)) {
      throw fail('REMOTE_INVALID', 'Sterling did not return a plugin package.');
    }
    const advertisedLength = response.headers.get('Content-Length');
    if (advertisedLength !== null && Number(advertisedLength) > limit) throw fail('TOO_LARGE', 'Response exceeds the permitted download size.');
    if (!response.body || typeof response.body.getReader !== 'function') throw fail('UNSUPPORTED_RUNTIME', 'This MC runtime cannot read bounded downloads.');
    reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) throw fail('TOO_LARGE', 'Response exceeds the permitted download size.');
      chunks.push(chunk.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    completed = true;
    return bytes;
  } catch (error) {
    if (String(error?.message || '').startsWith('[')) throw error;
    if (controller.signal.aborted) throw fail('NETWORK_TIMEOUT', 'Sterling did not finish the request in time.');
    throw fail('NETWORK_OFFLINE', 'Sterling could not be reached. Check your connection and try again.');
  } finally {
    clearTimeout(timeout);
    if (!completed) controller.abort();
    if (reader) { try { reader.releaseLock(); } catch (_) { /* Aborted reader may already be released. */ } }
  }
}

async function legacyCatalog() {
  let response;
  try { response = await API.appAPI.networkFetch({ url: LEGACY_CATALOG_URL, accept: 'application/json' }); }
  catch (_) { throw fail('NETWORK_OFFLINE', 'The public plugin catalog could not be reached. Check the network.fetch permission and your connection.'); }
  const status = Number(response?.status);
  if (!Number.isInteger(status)) throw fail('REMOTE_INVALID', 'The public catalog returned an invalid response.');
  if (status < 200 || status >= 300) throw httpError(status);
  if (typeof response.body !== 'string' || utf8Size(response.body) > MAX_CATALOG_BYTES) throw fail('REMOTE_INVALID', 'The public catalog exceeds its response limit or is invalid.');
  if (response.finalUrl) {
    let final;
    try { final = new URL(response.finalUrl); } catch (_) { throw fail('REMOTE_INVALID', 'The public catalog returned an invalid URL.'); }
    if (final.origin !== SITE || final.pathname !== '/api/plugins' || final.username || final.password) throw fail('REMOTE_INVALID', 'The public catalog redirected outside its official endpoint.');
  }
  let payload;
  try { payload = JSON.parse(response.body); } catch (_) { throw fail('REMOTE_INVALID', 'The public catalog did not return valid JSON.'); }
  if (!object(payload) || payload.success !== true || !Array.isArray(payload.plugins) || payload.plugins.length > MAX_PLUGINS) {
    throw fail('REMOTE_INVALID', 'The public catalog returned an invalid plugin list.');
  }
  const plugins = payload.plugins.map(raw => {
    if (!object(raw) || (raw.enabled !== true && raw.enabled !== 1)) throw fail('REMOTE_INVALID', 'The public catalog returned an unpublished plugin.');
    const summary = text(raw.description, 'description', 1200);
    const changelog = raw.changelog == null ? '' : text(raw.changelog, 'changelog', 65536);
    return { id: raw.id, product_id: raw.product_id, name: raw.name, version: raw.version,
      min_app_version: raw.min_app_version, permissions: raw.permissions, platforms: [], author: '', category: 'Other',
      summary, description_markdown: markdownText(summary), changelog_markdown: markdownText(changelog), package: null };
  });
  const catalog = normalizeCatalog({ schema_version: 1, revision: 'legacy-public-catalog', plugins });
  for (const entry of catalog.plugins) entry.legacy_catalog = true;
  return catalog;
}

async function fetchCatalog() {
  let bytes;
  try { bytes = await fetchBytes(CATALOG_URL, MAX_CATALOG_BYTES, 'application/json', 15000); }
  catch (error) {
    // Real published metadata only. Never substitute sample rows or unverified packages.
    if (/^\[(CATALOG_UNAVAILABLE|NOT_FOUND)\]/.test(String(error?.message || ''))) return legacyCatalog();
    throw error;
  }
  let payload;
  try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch (_) { throw fail('REMOTE_INVALID', 'Sterling returned an invalid JSON catalog.'); }
  return normalizeCatalog(payload);
}

async function loadCatalog() {
  if (catalogCache && catalogCache.expires > Date.now()) return catalogCache.value;
  if (pendingCatalog && pendingCatalog.generation === generation) return pendingCatalog.promise;
  const requestGeneration = generation;
  const promise = (async () => {
    const value = await fetchCatalog();
    if (generation !== requestGeneration) return loadCatalog();
    catalogCache = { value, expires: Date.now() + setting('cacheTtlSeconds', 60, 30, 120) * 1000 };
    return value;
  })();
  pendingCatalog = { generation: requestGeneration, promise };
  try { return await promise; }
  finally { if (pendingCatalog?.promise === promise) pendingCatalog = null; }
}
function invalidateCatalog() { generation++; catalogCache = null; pendingCatalog = null; statusCache.clear(); }

function pathFor(...parts) { return ROOT + parts.map(part => encodeURIComponent(part)).join('/'); }
function routeFor(path) {
  const value = String(path ?? '');
  if (/^mc-plugins:\/*$/i.test(value)) return { type: 'root' };
  if (!value.startsWith(ROOT) || value.includes('\\') || /[?#]/.test(value)) throw fail('INVALID_PATH', 'This path does not belong to MC Plugins.');
  let parts;
  try { parts = value.slice(ROOT.length).replace(/\/$/, '').split('/').map(decodeURIComponent); }
  catch (_) { throw fail('INVALID_PATH', 'Plugin path contains invalid encoding.'); }
  if (parts.some(part => !part || part === '.' || part === '..' || /[\x00-\x1f\\]/.test(part))) throw fail('INVALID_PATH', 'Plugin path contains an invalid segment.');
  if (parts.length === 1 && parts[0] === 'categories') return { type: 'categories' };
  if (parts.length === 2 && parts[0] === 'categories') return { type: 'category', category: parts[1] };
  if (parts.some(part => part.includes('/'))) throw fail('INVALID_PATH', 'Plugin path contains an invalid segment.');
  if (parts.length === 1 && parts[0] === 'packages') return { type: 'packages' };
  if ((parts.length === 2 || parts.length === 3) && parts[0] === 'packages') {
    const match = /^([a-z0-9]+(?:-[a-z0-9]+)*)@([^@]+)@([a-f0-9]{64})$/.exec(parts[1]);
    if (!match || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(match[2])) throw fail('INVALID_PATH', 'Package release path is invalid.');
    if (parts.length === 3 && ![`${match[1]}.mcx`, 'DOWNLOAD.md'].includes(parts[2])) throw fail('INVALID_PATH', 'Package file path is invalid.');
    return { type: parts.length === 2 ? 'release' : parts[2] === 'DOWNLOAD.md' ? 'instructions' : 'package', id: match[1], version: match[2], sha256: match[3] };
  }
  if (parts.length === 1 && /^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(parts[0])) return { type: 'description', id: parts[0].slice(0, -3) };
  throw fail('INVALID_PATH', 'MC Plugins path is not supported.');
}
function releasePath(entry) { return pathFor('packages', `${entry.id}@${entry.version}@${entry.package.sha256}`); }
function filePath(entry) { return `${releasePath(entry)}/${entry.id}.mcx`; }
function remember(entry) {
  const key = releasePath(entry);
  pinnedReleases.delete(key);
  pinnedReleases.set(key, entry);
  while (pinnedReleases.size > MAX_PINNED_RELEASES) pinnedReleases.delete(pinnedReleases.keys().next().value);
  return entry;
}
async function entryFor(route) {
  if (route.sha256) {
    const key = pathFor('packages', `${route.id}@${route.version}@${route.sha256}`);
    const pinned = pinnedReleases.get(key);
    if (pinned) return pinned;
  }
  const catalog = await loadCatalog();
  const entry = catalog.plugins.find(item => item.id === route.id);
  if (!entry) throw fail('NOT_FOUND', 'This plugin is no longer in the published catalog.');
  if (route.sha256 && (!entry.package || entry.version !== route.version || entry.package.sha256 !== route.sha256)) {
    throw fail('RELEASE_CHANGED', 'This release is no longer in the catalog. Refresh and select the current package.');
  }
  return route.sha256 ? remember(entry) : entry;
}

function description(entry) {
  return [
    `# ${markdownText(entry.name)}`, '', markdownText(entry.summary), '',
    `**Version:** ${markdownText(entry.version)}  `,
    `**Released:** ${entry.released_at || 'Not specified'}  `,
    `**Author:** ${markdownText(entry.author || 'Not specified')}  `,
    `**Category:** ${markdownText(entry.category)}  `,
    `**Requires MC:** ${entry.min_app_version ? `${markdownText(entry.min_app_version)} or later` : 'Not specified'}  `,
    `**Platforms:** ${entry.platforms.map(markdownText).join(', ') || 'Not specified'}`, '',
    entry.description_markdown || '_No detailed description has been published._', '',
    ...(entry.screenshots?.length ? ['## Screenshots', '', ...entry.screenshots.map(image => `![${markdownText(image.caption || entry.name)}](${image.url})`), ''] : []),
    '## Permissions', '', ...(entry.permissions.length ? entry.permissions.map(permission => `- ${markdownText(permission)}`) : ['No permissions listed.']), '',
    '## Changelog', '', entry.changelog_markdown || '_No changelog has been published._', '',
    '## Download and install', '',
    entry.package
      ? `Choose **Install…** or **Update…** from the item actions. MC downloads and verifies the release, then asks you to review permissions. You can also use **Download package…** to copy a verified archive locally with F5.\n\nPackage: **${entry.package.size_bytes.toLocaleString('en-US')} bytes**. SHA-256: \`${entry.package.sha256}\`.`
      : entry.legacy_catalog
        ? 'These entries come from the live public catalog. The verified catalog endpoint is not deployed yet. Use **Open official catalog** to download on the website; this plugin cannot verify those browser downloads.'
        : 'A verified package has not been published yet. You can still read the description.', '',
    `[Official plugin catalog](${WEBSITE_URL})`, ''
  ].join('\n');
}
function instructions(entry) {
  return [
    `# Download ${markdownText(entry.name)} ${markdownText(entry.version)}`, '',
    `1. Open a local destination folder in the other panel.`,
    `2. Select **${entry.id}.mcx** here and press **F5** to copy it.`,
    '3. MC Plugins checks the byte size and SHA-256 before returning the package.',
    '4. Open the copied local .mcx file to inspect its permissions and install it.', '',
    'Preview DOWNLOAD.md for help. Copy the .mcx file without opening a binary preview.', '',
    'The package stays in memory while copying. MC Plugins does not install or enable plugins automatically.', '',
    `**Size:** ${entry.package.size_bytes.toLocaleString('en-US')} bytes  `,
    `**SHA-256:** \`${entry.package.sha256}\``, '',
    entry.package.size_bytes > maxDownloadBytes() ? '**This package exceeds the configured in-memory limit.** Use the official website for larger packages; that browser download is not verified by this plugin.' : '', ''
  ].join('\n');
}
function extraFor(entry, status = null) {
  return {
    mc_plugins_id: entry.id, mc_plugins_version: entry.version,
    mc_plugins_released: entry.released_at,
    mc_plugins_author: entry.author, mc_plugins_category: entry.category,
    mc_plugins_requires: entry.min_app_version || 'Not specified',
    mc_plugins_package: entry.package ? 'Available' : entry.legacy_catalog ? 'Website only' : 'Not published',
    mc_plugins_sha256: entry.package?.sha256 || '',
    mc_plugins_status: status ? !status.available ? 'Unavailable' : !status.compatible ? 'Incompatible' : ({ 'not-installed':'Not installed', installed:'Installed', 'update-available':'Update available', 'newer-installed':'Newer installed' }[status.state] || 'Unknown') : entry.package ? 'Requires MC store support' : 'Not published',
    mc_plugins_can_install: Boolean(status?.available && status?.compatible && ['not-installed','update-available'].includes(status.state)),
    mc_plugins_update: status?.state === 'update-available',
    mc_plugins_status_reason: status?.reason || '',
    ...(entry.icon_url ? { thumbnailUrl: entry.icon_url } : {})
  };
}
function folder(name, path) { return { name, path, is_dir: true, size: 0, modified: UNKNOWN_DATE }; }
function descriptionItem(entry, status = null) {
  return { name: `${entry.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')}.md`, path: pathFor(`${entry.id}.md`), is_dir: false,
    size: utf8Size(description(entry)), modified: entry.released_at, extra: extraFor(entry, status) };
}
function packageItem(entry) {
  return { name: `${entry.id}.mcx`, path: filePath(entry), is_dir: false,
    size: entry.package.size_bytes, modified: entry.released_at, extra: extraFor(entry) };
}
function instructionsItem(entry) {
  return { name: 'DOWNLOAD.md', path: `${releasePath(entry)}/DOWNLOAD.md`, is_dir: false,
    size: utf8Size(instructions(entry)), modified: entry.released_at, extra: extraFor(entry) };
}
function categories(catalog) { return [...new Set(catalog.plugins.map(entry => entry.category))].sort((a, b) => a.localeCompare(b)); }
async function categoryExists(category) {
  const catalog = await loadCatalog();
  if (!categories(catalog).includes(category)) throw fail('NOT_FOUND', 'This category is no longer in the catalog.');
  return catalog;
}
async function verifiedPackage(entry) {
  if (entry.package.size_bytes > maxDownloadBytes()) throw fail('TOO_LARGE', 'This package exceeds the in-memory limit. Use the official website for a larger download.');
  if (typeof crypto === 'undefined' || !crypto.subtle) throw fail('UNSUPPORTED_RUNTIME', 'SHA-256 verification is unavailable in this MC runtime.');
  const bytes = await fetchBytes(entry.package.download_url, Math.min(maxDownloadBytes(), entry.package.size_bytes), 'application/octet-stream', 30000);
  if (bytes.byteLength !== entry.package.size_bytes) throw fail('INTEGRITY_FAILED', 'Downloaded package size does not match the catalog. No package was returned.');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (actual !== entry.package.sha256) throw fail('INTEGRITY_FAILED', 'Downloaded package SHA-256 does not match the catalog. No package was returned.');
  return bytes;
}

const provider = {
  id: PLUGIN_ID, name: 'MC Plugins', scheme: 'mc-plugins', type: 'filesystem', pluginUiVersion: 2,
  capabilities: { readonly: true, no_stream: true, preferredViewMode: 'normal' },
  customColumns: {
    mc_plugins_version: { label: 'Version', width: 92, type: 'string' },
    mc_plugins_released: { label: 'Released', width: 154, type: 'date' },
    mc_plugins_category: { label: 'Category', width: 130, type: 'string' },
    mc_plugins_author: { label: 'Author', width: 145, type: 'string' },
    mc_plugins_requires: { label: 'Requires MC', width: 100, type: 'string' },
    mc_plugins_package: { label: 'Package', width: 110, type: 'string' },
    mc_plugins_status: { label: 'Status', width: 150, type: 'string' }
  },
  getConfigSchema() {
    return [
      { id: 'cacheTtlSeconds', type: 'number', label: 'Catalog cache (seconds)', description: 'Metadata cache, limited to 30–120 seconds.', defaultValue: 60 },
      { id: 'maxDownloadMiB', type: 'number', label: 'Maximum package size (MiB)', description: 'Full packages pass through memory. Limited to 1–25 MiB.', defaultValue: 25 }
    ];
  },
  async readDir(path) {
    const route = routeFor(path);
    if (route.type === 'root') {
      const catalog = await loadCatalog();
      return catalog.plugins.length ? [folder('Categories', pathFor('categories')), ...await catalogItems(catalog.plugins)] : [];
    }
    if (route.type === 'categories') return categories(await loadCatalog()).map(category => folder(category, pathFor('categories', category)));
    if (route.type === 'category') return catalogItems((await categoryExists(route.category)).plugins.filter(entry => entry.category === route.category));
    if (route.type === 'packages') return (await loadCatalog()).plugins.filter(entry => entry.package).map(entry => ({ ...folder(`${entry.name} ${entry.version}`, releasePath(remember(entry))), modified: entry.released_at, extra: extraFor(entry) }));
    if (route.type === 'release') { const entry = await entryFor(route); return [instructionsItem(entry), packageItem(entry)]; }
    throw fail('NOT_DIRECTORY', 'This MC Plugins item is a file.');
  },
  async getStat(path) {
    const route = routeFor(path);
    if (['root', 'categories', 'packages'].includes(route.type)) return { size: 0, is_dir: true, modified: UNKNOWN_DATE };
    if (route.type === 'category') { await categoryExists(route.category); return { size: 0, is_dir: true, modified: UNKNOWN_DATE }; }
    const entry = await entryFor(route);
    return { size: route.type === 'release' ? 0 : route.type === 'package' ? entry.package.size_bytes : utf8Size(route.type === 'instructions' ? instructions(entry) : description(entry)),
      is_dir: route.type === 'release', modified: entry.released_at };
  },
  async readFile(path) {
    const route = routeFor(path);
    if (!['description', 'instructions', 'package'].includes(route.type)) throw fail('NOT_FILE', 'This MC Plugins location is a folder.');
    const entry = await entryFor(route);
    return route.type === 'package' ? verifiedPackage(entry) : route.type === 'instructions' ? instructions(entry) : description(entry);
  },
  async getFolderSize(path) {
    const stat = await this.getStat(path);
    if (!stat.is_dir) throw fail('NOT_DIRECTORY', 'This MC Plugins item is a file.');
    return 0;
  },
  async resolvePath(path) {
    const route = routeFor(path);
    const crumbs = [{ name: 'MC Plugins', path: ROOT }];
    if (route.type === 'categories' || route.type === 'category') {
      crumbs.push({ name: 'Categories', path: pathFor('categories') });
      if (route.type === 'category') { await categoryExists(route.category); crumbs.push({ name: route.category, path: pathFor('categories', route.category) }); }
    } else if (route.type === 'description') {
      const entry = await entryFor(route); crumbs.push({ name: entry.name, path: pathFor(`${entry.id}.md`) });
    } else if (['packages', 'release', 'package', 'instructions'].includes(route.type)) {
      crumbs.push({ name: 'Packages', path: pathFor('packages') });
      if (route.type !== 'packages') {
        const entry = await entryFor(route);
        crumbs.push({ name: `${entry.name} ${entry.version}`, path: releasePath(entry) });
        if (route.type === 'package') crumbs.push({ name: `${entry.id}.mcx`, path: filePath(entry) });
        if (route.type === 'instructions') crumbs.push({ name: 'DOWNLOAD.md', path: instructionsItem(entry).path });
      }
    }
    return crumbs;
  },
  async getMetadata(path) {
    const route = routeFor(path);
    if (!['description', 'release', 'instructions', 'package'].includes(route.type)) return {};
    const entry = await entryFor(route);
    return { Name: entry.name, Version: entry.version, Released: entry.released_at || 'Not specified', Author: entry.author, Category: entry.category,
      'Minimum MC': entry.min_app_version || 'Not specified', Platforms: entry.platforms.join(', '), Permissions: entry.permissions.join(', '),
      'Package bytes': entry.package ? String(entry.package.size_bytes) : 'Not published', 'SHA-256': entry.package?.sha256 || 'Not published' };
  },
  getItemActions(item) {
    let route;
    try { route = routeFor(item?.path); } catch (_) { return []; }
    if (!['description', 'package', 'instructions', 'release'].includes(route.type)) return [];
    const actions = [{ id: 'mc-plugins.open-website', label: 'Open official catalog', icon: 'external' }];
    if (route.type === 'description' && item.extra?.mc_plugins_can_install) actions.unshift({ id: 'mc-plugins.install', label: item.extra.mc_plugins_update ? 'Update…' : 'Install…', icon: 'download', primary: true });
    if (route.type === 'description' && item.extra?.mc_plugins_sha256) actions.unshift({ id: 'mc-plugins.download', label: 'Download package…', icon: 'download' });
    if (route.type === 'package') actions.unshift({ id: 'mc-plugins.download-help', label: 'How to download and install', icon: 'info' });
    actions.push({ id: 'mc-plugins.refresh', label: 'Refresh catalog', icon: 'refresh' });
    return actions;
  },
  async executeItem(item) {
    const route = routeFor(item?.path);
    if (!['description', 'instructions', 'package'].includes(route.type)) return false;
    const entry = await entryFor(route);
    // Virtual .mcx paths cannot be installed locally: Enter explains the copy flow.
    await API.appAPI.showFileMetadata(route.type === 'package' ? instructionsItem(entry) : route.type === 'description' ? descriptionItem(entry) : instructionsItem(entry));
    return true;
  },
  async executeItemAction(actionId, item) {
    const route = routeFor(item?.path);
    if (!['description', 'package', 'instructions', 'release'].includes(route.type)) return false;
    if (actionId === 'mc-plugins.refresh') { invalidateCatalog(); await loadCatalog(); await API.appAPI.refresh(); return true; }
    if (actionId === 'mc-plugins.open-website') { await API.appAPI.openUrl(WEBSITE_URL); return true; }
    if (!['mc-plugins.install', 'mc-plugins.download', 'mc-plugins.download-help'].includes(actionId)) return false;
    const entry = await entryFor(route);
    if (!entry.package) throw fail('NOT_FOUND', 'A verified package has not been published for this plugin.');
    if (route.type === 'description' && (item.extra?.mc_plugins_version !== entry.version || item.extra?.mc_plugins_sha256 !== entry.package.sha256)) {
      throw fail('CATALOG_CHANGED', 'This entry changed. Refresh the catalog before choosing a package.');
    }
    remember(entry);
    if (actionId === 'mc-plugins.install') {
      if (typeof API.appAPI.installCatalogPlugin !== 'function') throw fail('UNSUPPORTED_RUNTIME', 'Update Max Commander to install directly from the catalog.');
      const result = await API.appAPI.installCatalogPlugin(releaseRequest(entry));
      if (!object(result) || !['installed','cancelled'].includes(result.status) || result.id !== entry.id || result.version !== entry.version) throw fail('REMOTE_INVALID', 'MC returned an invalid installation result.');
      statusCache.clear(); await API.appAPI.refresh(); return true;
    }
    if (actionId === 'mc-plugins.download-help') await API.appAPI.showFileMetadata(instructionsItem(entry));
    else await API.appAPI.navigate(releasePath(entry));
    return true;
  },
  getCommands() {
    return [
      { id: 'mc-plugins.open', label: 'MC Plugins: Browse catalog', shortLabel: 'Browse catalog', showInCommandBar: false, icon: 'package', execute: async () => API.appAPI.navigate(ROOT) },
      { id: 'mc-plugins.refresh', label: 'MC Plugins: Refresh catalog', shortLabel: 'Refresh catalog', icon: 'refresh', execute: async () => { invalidateCatalog(); await loadCatalog(); await API.appAPI.refresh(); } }
    ];
  }
};

self.provider = provider;
return provider;
