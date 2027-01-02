'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { apiReader, assertMain, releaseState, pagesReady } = require('../scripts/publication-state.cjs');
const sha = 'a'.repeat(40);
const ref = 'refs/heads/main';
const revision = { sha, ref };
const config = { ...revision, version: '1.2.6', changelog: '## 1.2.6 - 2027-01-02\n' };
const defaults = {
  '': { has_pages: true },
  '/git/ref/heads/main': { object: { type: 'commit', sha } },
  '/releases/latest': { tag_name: 'v1.2.5' },
  '/git/ref/tags/v1.2.6': 404,
  '/releases/tags/v1.2.6': 404,
  '/pages': { build_type: 'workflow' }
};
function mock(overrides = {}) {
  const replies = { ...defaults, ...overrides };
  return apiReader({
    api: 'https://api.example.test', repository: 'owner/repo', token: 'synthetic-token',
    async request(url) {
      const route = url.split('/repos/owner/repo')[1];
      assert.ok(Object.hasOwn(replies, route), 'Unexpected API request: ' + route);
      const reply = replies[route];
      if (reply instanceof Error) throw reply;
      return new Response(typeof reply === 'number' ? null : JSON.stringify(reply),
        { status: typeof reply === 'number' ? reply : 200 });
    }
  });
}
test('Pages is ready only with a successful compatible setting', async () => {
  assert.equal(await pagesReady(mock()), true);
  assert.equal(await pagesReady(mock({ '': { has_pages: false }, '/pages': 404 })), false);
  await assert.rejects(pagesReady(mock({ '/pages': 404 })), /could not be verified/);
  await assert.rejects(pagesReady(mock({ '/pages': { build_type: 'legacy' } })), /could not be verified/);
});
test('Pages authentication, outage and connection failures are not disabled', async () => {
  for (const status of [401, 403, 429, 500, 503]) {
    await assert.rejects(pagesReady(mock({ '/pages': status })), new RegExp('HTTP ' + status));
  }
  await assert.rejects(pagesReady(mock({ '/pages': new Error('offline') })), /offline/);
  await assert.rejects(pagesReady(mock({ '': 404 })), /HTTP 404/);
});
test('releases require current main and version is not downgraded', async () => {
  await assertMain(mock(), revision);
  assert.deepEqual(await releaseState(mock(), config),
    { tag: 'v1.2.6', version: '1.2.6', publish: true, createTag: true });
  await assert.rejects(releaseState(mock({ '/git/ref/heads/main': { object: { type: 'commit', sha: 'b'.repeat(40) } } }), config), /Main has advanced/);
  await assert.rejects(releaseState(mock(), { ...config, ref: 'refs/heads/not-main' }), /exact main/);
  await assert.rejects(releaseState(mock(), { ...config, version: '1.2.7' }), /CHANGELOG/);
  await assert.rejects(releaseState(mock({ '/releases/latest': { tag_name: 'v1.10.0' } }), config), /older version/);
});
test('same commit tag can be recovered and published release is reused unchanged', async () => {
  const tag = '/git/ref/tags/v1.2.6', release = '/releases/tags/v1.2.6';
  const matchingTag = { object: { type: 'commit', sha } };
  let result = await releaseState(mock({ [tag]: matchingTag }), config);
  assert.equal(result.createTag, false);
  assert.equal(result.publish, true);
  result = await releaseState(mock({ [tag]: matchingTag, [release]: { tag_name: 'v1.2.6', draft: false, prerelease: false } }), config);
  assert.equal(result.createTag, false);
  assert.equal(result.publish, false);
  await assert.rejects(releaseState(mock({ [tag]: { object: { type: 'commit', sha: 'b'.repeat(40) } } }), config), /Bump the version/);
  await assert.rejects(releaseState(mock({ [tag]: matchingTag, [release]: { tag_name: 'v1.2.6', draft: true } }), config), /not a verified/);
  await assert.rejects(releaseState(mock({ [release]: { tag_name: 'v1.2.6' } }), config), /not a verified/);
});
test('release API errors are not permission to publish', async () => {
  for (const route of ['/releases/latest', '/git/ref/tags/v1.2.6','/releases/tags/v1.2.6']) {
    await assert.rejects(releaseState(mock({ [route]: 403 }), config), /HTTP 403/);
    await assert.rejects(releaseState(mock({ [route]: 503 }), config), /HTTP 503/);
  }
});
