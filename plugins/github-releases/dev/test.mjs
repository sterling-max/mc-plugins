import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sourceUrl = new URL('../index.js', import.meta.url);
const source = await readFile(sourceUrl, 'utf8');
const previousSelf = globalThis.self;
globalThis.self = {};

try {
  const factory = new Function('API', 'config', 'id', source);
  const provider = factory(
    { log() {}, error() {}, appAPI: {} },
    { repositories: 'owner/repo, another/project', cacheTtlSeconds: 30 },
    'github-releases'
  );
  const test = provider._test;

  assert.equal(provider.id, 'github-releases');
  assert.deepEqual(test.parsePath('github-releases:'), []);
  assert.deepEqual(test.parsePath('github-releases://owner/repo'), ['owner', 'repo']);
  assert.deepEqual(test.routeFor('github-releases://owner/repo/releases@2'), {
    type: 'releases-page', owner: 'owner', repo: 'repo', page: 2
  });
  assert.equal(test.repositoryPath('owner', 'repo'), 'github-releases://owner/repo');
  assert.equal(test.releasesPagePath('owner', 'repo', 3), 'github-releases://owner/repo/releases@3');
  assert.equal(test.releasePath('owner', 'repo', 123), 'github-releases://owner/repo/release/123');
  assert.equal(
    test.assetPath('owner', 'repo', 123, { id: 456, name: 'Setup x64.exe' }),
    'github-releases://owner/repo/release/123/asset/456--Setup%20x64.exe'
  );
  assert.equal(test.hasNextPage('', 29, 30), false);
  assert.equal(test.hasNextPage('', 30, 30), true);
  assert.equal(test.hasNextPage('<https://api.github.com/example?page=2>; rel="next"', 1, 30), true);

  const root = await provider.readDir('github-releases://');
  assert.equal(root.length, 2);
  assert.equal(root[0].name, 'owner/repo');
  assert.equal(root[0].path, 'github-releases://owner/repo');

  const repo = await provider.readDir('github-releases://owner/repo');
  assert.equal(repo[0].path, 'github-releases://owner/repo/releases@1');

  const headerMap = new Map();
  const response = { status: 404, headers: { get: (key) => headerMap.get(key) ?? null } };
  assert.match(test.httpError(response).message, /^\[NOT_FOUND\]/);
  response.status = 403;
  headerMap.set('X-RateLimit-Remaining', '0');
  assert.match(test.httpError(response).message, /^\[RATE_LIMITED\]/);

  test.cacheSet('test-key', { ok: true });
  assert.deepEqual(test.cacheGet('test-key'), { ok: true });

  console.log('github-releases provider tests passed');
} finally {
  globalThis.self = previousSelf;
}

