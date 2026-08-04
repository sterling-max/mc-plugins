const PLUGIN_ID = 'github-releases';
const SCHEME = 'github-releases';
const ROOT = `${SCHEME}://`;
const API_BASE = 'https://api.github.com';
const UNKNOWN_MODIFIED = '1970-01-01T00:00:00.000Z';
const DEFAULT_REPOSITORIES = 'sterling-max/max-commander';
const DEFAULT_PAGE_SIZE = 30;
const DEFAULT_MAX_DOWNLOAD_MIB = 25;
const DEFAULT_CACHE_TTL_SECONDS = 60;
const MAX_CACHE_ENTRIES = 100;

const responseCache = new Map();
let cacheSequence = 0;

function configNumber(key, fallback, minimum, maximum) {
  const value = Number(config[key] ?? fallback);
  if (!Number.isFinite(value)) return fallback;
  return Math.max(minimum, Math.min(maximum, value));
}

function pageSize() {
  return Math.floor(configNumber('pageSize', DEFAULT_PAGE_SIZE, 1, 100));
}

function maxDownloadBytes() {
  return Math.floor(configNumber('maxDownloadMiB', DEFAULT_MAX_DOWNLOAD_MIB, 1, 100) * 1024 * 1024);
}

function cacheTtlMs() {
  return Math.floor(configNumber('cacheTtlSeconds', DEFAULT_CACHE_TTL_SECONDS, 30, 120) * 1000);
}

function parseRepositories() {
  const source = String(config.repositories ?? DEFAULT_REPOSITORIES).trim();
  if (!source) return [];

  const seen = new Set();
  return source
    .split(/[\r\n,;]+/)
    .map((entry) => entry.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, ''))
    .filter(Boolean)
    .map((entry) => {
      const parts = entry.split('/');
      if (parts.length !== 2 || !parts[0] || !parts[1]) {
        throw new Error(`[CONFIG_INVALID] Repository "${entry}" must use owner/repository format.`);
      }
      return { owner: parts[0], repo: parts[1] };
    })
    .filter(({ owner, repo }) => {
      const key = `${owner}/${repo}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function isConfiguredRepository(owner, repo) {
  const key = `${owner}/${repo}`.toLowerCase();
  return parseRepositories().some((item) => `${item.owner}/${item.repo}`.toLowerCase() === key);
}

function assertConfiguredRepository(owner, repo) {
  if (!isConfiguredRepository(owner, repo)) {
    throw new Error('[NOT_FOUND] Repository is not configured in this plugin.');
  }
}

function encodePart(value) {
  return encodeURIComponent(String(value));
}

function decodePart(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new Error('[INVALID_PATH] Virtual path contains invalid encoding.');
  }
}

function parsePath(path) {
  const input = String(path ?? '').replace(/\\/g, '/');
  if (!input || /^github-releases:\/*$/i.test(input)) return [];
  if (!input.toLowerCase().startsWith(`${SCHEME}:`)) {
    throw new Error('[INVALID_PATH] Path does not belong to GitHub Releases.');
  }

  const remainder = input.slice(input.indexOf(':') + 1).replace(/^\/+/, '').replace(/\/+$/, '');
  return remainder ? remainder.split('/').map(decodePart) : [];
}

function repositoryPath(owner, repo) {
  return `${ROOT}${encodePart(owner)}/${encodePart(repo)}`;
}

function releasesPagePath(owner, repo, page) {
  return `${repositoryPath(owner, repo)}/releases@${Math.max(1, Math.floor(Number(page) || 1))}`;
}

function releasePath(owner, repo, releaseId) {
  return `${repositoryPath(owner, repo)}/release/${encodePart(releaseId)}`;
}

function releaseNotesPath(owner, repo, releaseId) {
  return `${releasePath(owner, repo, releaseId)}/notes`;
}

function assetPath(owner, repo, releaseId, asset) {
  return `${releasePath(owner, repo, releaseId)}/asset/${encodePart(asset.id)}--${encodePart(asset.name)}`;
}

function parsePageSegment(segment) {
  const match = /^releases@(\d+)$/.exec(String(segment || ''));
  return match ? Math.max(1, Number(match[1])) : null;
}

function parseAssetSegment(segment) {
  const separator = String(segment || '').indexOf('--');
  if (separator <= 0) throw new Error('[INVALID_PATH] Release asset path is invalid.');
  return {
    assetId: String(segment).slice(0, separator),
    assetName: String(segment).slice(separator + 2)
  };
}

function routeFor(path) {
  const parts = parsePath(path);
  if (parts.length === 0) return { type: 'root' };
  if (parts.length < 2) throw new Error('[INVALID_PATH] Repository path must include owner and repository.');

  const owner = parts[0];
  const repo = parts[1];
  if (parts.length === 2) return { type: 'repository', owner, repo };

  const page = parsePageSegment(parts[2]);
  if (parts.length === 3 && page !== null) return { type: 'releases-page', owner, repo, page };

  if (parts[2] === 'release' && parts[3]) {
    const releaseId = parts[3];
    if (parts.length === 4) return { type: 'release', owner, repo, releaseId };
    if (parts.length === 5 && parts[4] === 'notes') {
      return { type: 'release-notes', owner, repo, releaseId };
    }
    if (parts.length === 6 && parts[4] === 'asset') {
      return { type: 'asset', owner, repo, releaseId, ...parseAssetSegment(parts[5]) };
    }
  }

  throw new Error('[INVALID_PATH] GitHub Releases path is not supported.');
}

function directoryItem(name, path, modified = UNKNOWN_MODIFIED, extra = {}) {
  return { name, path, is_dir: true, size: 0, modified, extra };
}

function fileItem(name, path, size, modified = UNKNOWN_MODIFIED, extra = {}) {
  return { name, path, is_dir: false, size: Number(size) || 0, modified, extra };
}

function cacheGet(key) {
  const entry = responseCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return undefined;
  }
  entry.sequence = ++cacheSequence;
  return entry.value;
}

function cacheSet(key, value) {
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + cacheTtlMs(),
    sequence: ++cacheSequence
  });

  if (responseCache.size <= MAX_CACHE_ENTRIES) return;
  const oldest = Array.from(responseCache.entries())
    .sort((left, right) => left[1].sequence - right[1].sequence)
    .slice(0, responseCache.size - MAX_CACHE_ENTRIES);
  for (const [oldKey] of oldest) responseCache.delete(oldKey);
}

function rateLimitReset(response) {
  const raw = Number(response.headers.get('X-RateLimit-Reset'));
  if (!Number.isFinite(raw) || raw <= 0) return '';
  return ` Retry after ${new Date(raw * 1000).toISOString().slice(11, 16)} UTC.`;
}

function httpError(response) {
  if (response.status === 404) {
    return new Error('[NOT_FOUND] GitHub resource no longer exists or is not public.');
  }
  if (response.status === 403 && response.headers.get('X-RateLimit-Remaining') === '0') {
    return new Error(`[RATE_LIMITED] GitHub rate limit reached.${rateLimitReset(response)}`);
  }
  if (response.status === 401 || response.status === 403) {
    return new Error('[AUTH_REQUIRED] This GitHub resource is not publicly accessible.');
  }
  return new Error(`[REMOTE_ERROR] GitHub request failed with status ${response.status}.`);
}

async function openResponse(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw httpError(response);
    return {
      response,
      controller,
      finish() {
        clearTimeout(timeout);
      }
    };
  } catch (error) {
    clearTimeout(timeout);
    if (String(error?.message || '').startsWith('[')) throw error;
    if (controller.signal.aborted) {
      throw new Error('[NETWORK_TIMEOUT] GitHub did not respond before the request timed out.');
    }
    throw new Error('[NETWORK_OFFLINE] GitHub could not be reached.');
  }
}

async function fetchJson(url) {
  const cached = cacheGet(url);
  if (cached !== undefined) return cached;

  const request = await openResponse(url, {
    headers: { Accept: 'application/vnd.github+json' }
  });

  let data;
  try {
    data = await request.response.json();
  } catch (error) {
    if (request.controller.signal.aborted) {
      throw new Error('[NETWORK_TIMEOUT] GitHub did not respond before the request timed out.');
    }
    throw new Error('[REMOTE_INVALID] GitHub returned an invalid JSON response.');
  } finally {
    request.finish();
  }

  const result = { data, link: request.response.headers.get('Link') || '' };
  cacheSet(url, result);
  return result;
}

function repositoryApiPath(owner, repo, suffix) {
  return `${API_BASE}/repos/${encodePart(owner)}/${encodePart(repo)}${suffix}`;
}

async function getRelease(owner, repo, releaseId) {
  const result = await fetchJson(repositoryApiPath(owner, repo, `/releases/${encodePart(releaseId)}`));
  if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) {
    throw new Error('[REMOTE_INVALID] GitHub returned an invalid release response.');
  }
  return result.data;
}

async function getAsset(owner, repo, assetId) {
  const result = await fetchJson(repositoryApiPath(owner, repo, `/releases/assets/${encodePart(assetId)}`));
  if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) {
    throw new Error('[REMOTE_INVALID] GitHub returned an invalid release asset response.');
  }
  return result.data;
}

function releaseDisplayName(release) {
  const tag = String(release.tag_name || `Release ${release.id}`);
  const name = String(release.name || '').trim();
  return name && name.toLowerCase() !== tag.toLowerCase() ? `${tag} — ${name}` : tag;
}

function releaseModified(release) {
  return release.published_at || release.created_at || UNKNOWN_MODIFIED;
}

function releaseExtra(release) {
  return {
    github_release_published: releaseModified(release),
    github_release_prerelease: release.prerelease ? 'Yes' : 'No',
    github_release_tag: String(release.tag_name || ''),
    github_release_id: Number(release.id) || 0
  };
}

function releaseNotes(release) {
  const lines = [
    `# ${release.name || release.tag_name || `Release ${release.id}`}`,
    '',
    `- Tag: ${release.tag_name || 'Unknown'}`,
    `- Published: ${release.published_at || 'Unknown'}`,
    `- Pre-release: ${release.prerelease ? 'Yes' : 'No'}`,
    `- GitHub: ${release.html_url || 'Unavailable'}`,
    '',
    release.body || '_No release notes were provided._',
    ''
  ];
  return lines.join('\n');
}

function utf8Size(value) {
  return new TextEncoder().encode(String(value)).byteLength;
}

function hasNextPage(linkHeader, itemCount, perPage) {
  return /<[^>]+>;\s*rel="next"/i.test(linkHeader) || itemCount === perPage;
}

async function listReleasePage(owner, repo, page) {
  const perPage = pageSize();
  const url = repositoryApiPath(owner, repo, `/releases?per_page=${perPage}&page=${page}`);
  const result = await fetchJson(url);
  if (!Array.isArray(result.data)) {
    throw new Error('[REMOTE_INVALID] GitHub returned an invalid release list.');
  }

  const items = result.data.map((release) => directoryItem(
    releaseDisplayName(release),
    releasePath(owner, repo, release.id),
    releaseModified(release),
    releaseExtra(release)
  ));

  if (page > 1) {
    items.push(directoryItem('Previous page', releasesPagePath(owner, repo, page - 1), UNKNOWN_MODIFIED, {
      sortPriority: 1000
    }));
  }
  if (hasNextPage(result.link, result.data.length, perPage)) {
    items.push(directoryItem('Next page', releasesPagePath(owner, repo, page + 1), UNKNOWN_MODIFIED, {
      sortPriority: 1001
    }));
  }
  return items;
}

async function listRelease(owner, repo, releaseId) {
  const release = await getRelease(owner, repo, releaseId);
  const notes = releaseNotes(release);
  const items = [fileItem(
    'RELEASE_NOTES.md',
    releaseNotesPath(owner, repo, releaseId),
    utf8Size(notes),
    releaseModified(release),
    { ...releaseExtra(release), sortPriority: -1000 }
  )];

  for (const asset of Array.isArray(release.assets) ? release.assets : []) {
    items.push(fileItem(
      asset.name || `asset-${asset.id}`,
      assetPath(owner, repo, releaseId, asset),
      asset.size,
      asset.updated_at || asset.created_at || releaseModified(release),
      {
        github_asset_downloads: Number(asset.download_count) || 0,
        github_content_type: String(asset.content_type || ''),
        github_asset_id: Number(asset.id) || 0
      }
    ));
  }
  return items;
}

const provider = {
  id: PLUGIN_ID,
  name: 'GitHub Releases',
  scheme: SCHEME,
  type: 'filesystem',
  pluginUiVersion: 2,
  capabilities: {
    readonly: true,
    no_stream: true,
    preferredViewMode: 'normal'
  },

  customColumns: {
    github_release_published: { label: 'Published', width: 150, type: 'date' },
    github_release_prerelease: { label: 'Pre-release', width: 92, type: 'string' },
    github_release_tag: { label: 'Tag', width: 130, type: 'string' },
    github_asset_downloads: { label: 'Downloads', width: 92, type: 'number' },
    github_content_type: { label: 'Content type', width: 150, type: 'string' }
  },

  getConfigSchema() {
    return [
      {
        id: 'repositories',
        type: 'string',
        label: 'Public repositories',
        description: 'Comma-separated owner/repository entries shown at the filesystem root.',
        defaultValue: DEFAULT_REPOSITORIES
      },
      {
        id: 'pageSize',
        type: 'number',
        label: 'Releases per page',
        description: 'Number of releases requested per page, from 1 to 100.',
        defaultValue: DEFAULT_PAGE_SIZE
      },
      {
        id: 'maxDownloadMiB',
        type: 'number',
        label: 'Maximum in-memory asset size (MiB)',
        description: 'Assets above this size are rejected because Max Commander reads virtual files into memory.',
        defaultValue: DEFAULT_MAX_DOWNLOAD_MIB
      },
      {
        id: 'cacheTtlSeconds',
        type: 'number',
        label: 'API cache duration (seconds)',
        description: 'Short-lived metadata cache, constrained to 30-120 seconds.',
        defaultValue: DEFAULT_CACHE_TTL_SECONDS
      }
    ];
  },

  async readDir(path) {
    const route = routeFor(path);
    if (route.type === 'root') {
      return parseRepositories().map(({ owner, repo }) => directoryItem(
        `${owner}/${repo}`,
        repositoryPath(owner, repo),
        UNKNOWN_MODIFIED,
        { github_repository: `${owner}/${repo}` }
      ));
    }

    assertConfiguredRepository(route.owner, route.repo);
    if (route.type === 'repository') {
      return [directoryItem('Releases', releasesPagePath(route.owner, route.repo, 1))];
    }
    if (route.type === 'releases-page') {
      return listReleasePage(route.owner, route.repo, route.page);
    }
    if (route.type === 'release') {
      return listRelease(route.owner, route.repo, route.releaseId);
    }
    throw new Error('[NOT_DIRECTORY] This GitHub Releases path is not a directory.');
  },

  async getStat(path) {
    const route = routeFor(path);
    if (route.type === 'root') {
      return { size: 0, is_dir: true, modified: UNKNOWN_MODIFIED };
    }

    assertConfiguredRepository(route.owner, route.repo);
    if (route.type === 'repository' || route.type === 'releases-page') {
      return { size: 0, is_dir: true, modified: UNKNOWN_MODIFIED };
    }
    if (route.type === 'release') {
      const release = await getRelease(route.owner, route.repo, route.releaseId);
      return { size: 0, is_dir: true, modified: releaseModified(release) };
    }
    if (route.type === 'release-notes') {
      const release = await getRelease(route.owner, route.repo, route.releaseId);
      return { size: utf8Size(releaseNotes(release)), is_dir: false, modified: releaseModified(release) };
    }
    if (route.type === 'asset') {
      const asset = await getAsset(route.owner, route.repo, route.assetId);
      return {
        size: Number(asset.size) || 0,
        is_dir: false,
        modified: asset.updated_at || asset.created_at || UNKNOWN_MODIFIED
      };
    }
    throw new Error('[INVALID_PATH] GitHub Releases path is not supported.');
  },

  async readFile(path) {
    const route = routeFor(path);
    if (route.type === 'root') throw new Error('[NOT_FILE] The GitHub Releases root is a directory.');
    assertConfiguredRepository(route.owner, route.repo);

    if (route.type === 'release-notes') {
      return releaseNotes(await getRelease(route.owner, route.repo, route.releaseId));
    }
    if (route.type !== 'asset') {
      throw new Error('[NOT_FILE] This GitHub Releases path is a directory.');
    }

    const asset = await getAsset(route.owner, route.repo, route.assetId);
    const limit = maxDownloadBytes();
    if (Number(asset.size) > limit) {
      throw new Error(`[FILE_TOO_LARGE] Asset is larger than the configured ${Math.floor(limit / 1024 / 1024)} MiB in-memory limit.`);
    }

    const request = await openResponse(
      repositoryApiPath(route.owner, route.repo, `/releases/assets/${encodePart(route.assetId)}`),
      { headers: { Accept: 'application/octet-stream' } },
      60000
    );
    try {
      const announcedSize = Number(request.response.headers.get('Content-Length'));
      if (Number.isFinite(announcedSize) && announcedSize > limit) {
        throw new Error(`[FILE_TOO_LARGE] Asset is larger than the configured ${Math.floor(limit / 1024 / 1024)} MiB in-memory limit.`);
      }

      const bytes = new Uint8Array(await request.response.arrayBuffer());
      if (bytes.byteLength > limit) {
        throw new Error(`[FILE_TOO_LARGE] Asset exceeded the configured ${Math.floor(limit / 1024 / 1024)} MiB in-memory limit.`);
      }
      return bytes;
    } catch (error) {
      if (String(error?.message || '').startsWith('[')) throw error;
      if (request.controller.signal.aborted) {
        throw new Error('[NETWORK_TIMEOUT] GitHub asset download timed out.');
      }
      throw new Error('[NETWORK_OFFLINE] GitHub asset download was interrupted.');
    } finally {
      request.finish();
    }
  },

  async getFolderSize(path) {
    const route = routeFor(path);
    if (route.type === 'root') return 0;
    assertConfiguredRepository(route.owner, route.repo);
    if (route.type !== 'release') return 0;

    const release = await getRelease(route.owner, route.repo, route.releaseId);
    const assetBytes = (Array.isArray(release.assets) ? release.assets : [])
      .reduce((total, asset) => total + (Number(asset.size) || 0), 0);
    return assetBytes + utf8Size(releaseNotes(release));
  },

  async resolvePath(path) {
    const route = routeFor(path);
    const breadcrumbs = [{ name: 'GitHub Releases', path: ROOT }];
    if (route.type === 'root') return breadcrumbs;

    assertConfiguredRepository(route.owner, route.repo);
    breadcrumbs.push({
      name: `${route.owner}/${route.repo}`,
      path: repositoryPath(route.owner, route.repo)
    });

    if (route.type === 'repository') return breadcrumbs;
    if (route.type === 'releases-page') {
      breadcrumbs.push({ name: `Releases — Page ${route.page}`, path: releasesPagePath(route.owner, route.repo, route.page) });
      return breadcrumbs;
    }

    const release = await getRelease(route.owner, route.repo, route.releaseId);
    breadcrumbs.push({
      name: releaseDisplayName(release),
      path: releasePath(route.owner, route.repo, route.releaseId)
    });
    if (route.type === 'release') return breadcrumbs;
    if (route.type === 'release-notes') {
      breadcrumbs.push({ name: 'RELEASE_NOTES.md', path: releaseNotesPath(route.owner, route.repo, route.releaseId) });
      return breadcrumbs;
    }
    if (route.type === 'asset') {
      breadcrumbs.push({
        name: route.assetName,
        path: `${releasePath(route.owner, route.repo, route.releaseId)}/asset/${encodePart(route.assetId)}--${encodePart(route.assetName)}`
      });
      return breadcrumbs;
    }
    return breadcrumbs;
  },

  _test: {
    parsePath,
    routeFor,
    repositoryPath,
    releasesPagePath,
    releasePath,
    assetPath,
    hasNextPage,
    httpError,
    cacheGet,
    cacheSet
  }
};

self.provider = provider;
return provider;
