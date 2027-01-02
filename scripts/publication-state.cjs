'use strict';

// Read-only preflight. Never turn an authentication, network or service failure
// into "not found"; mutation happens only in the trusted main workflow.
const fs = require('node:fs');
const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const shaPattern = /^[0-9a-f]{40}$/;

function apiReader({ api, repository, token, request = fetch }) {
  const base = api.replace(/\/$/, '') + '/repos/' + repository;
  return async (path, allowMissing = false) => {
    const response = await request(base + path, {
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(15000)
    });
    if (allowMissing && response.status === 404) return null;
    if (response.status !== 200)
      throw new Error(`GitHub API returned HTTP ${response.status} for ${path || 'repository'}; check permissions or retry later.`);
    return response.json();
  };
}

async function assertMain(get, { sha, ref }) {
  if (ref !== 'refs/heads/main' || !shaPattern.test(sha))
    throw new Error('Publication requires an exact main-branch commit.');
  const head = await get('/git/ref/heads/main');
  if (head?.object?.type !== 'commit' || head.object.sha !== sha)
    throw new Error('Main has advanced or its revision could not be verified. Run publication for the current main commit instead.');
}

function compareVersions(left, right) {
  const a = left.split('.').map(BigInt), b = right.split('.').map(BigInt);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  return 0;
}

async function releaseState(get, { sha, ref, version, changelog }) {
  await assertMain(get, { sha, ref });
  if (typeof version !== 'string' || !stableVersion.test(version) || !changelog.split(/\r?\n/).some(line => line.startsWith(`## ${version} - `)))
    throw new Error('A stable version with a matching CHANGELOG.md section is required.');
  // Confirm repository API access before treating a missing tag/release as absent.
  await get('');
  const tag = 'v' + version;
  const latest = await get('/releases/latest', true);
  if (latest && (!/^v/.test(latest.tag_name) || !stableVersion.test(latest.tag_name.slice(1))))
    throw new Error('Latest release has an unexpected version format.');
  if (latest && compareVersions(version, latest.tag_name.slice(1)) < 0)
    throw new Error('Refusing to publish an older version as latest.');
  const currentTag = await get('/git/ref/tags/' + tag, true);
  if (currentTag && (currentTag.object?.type !== 'commit' || currentTag.object.sha !== sha))
    throw new Error(`${tag} does not point to this main commit. Bump the version; existing tags and releases will not be changed.`);
  const release = await get('/releases/tags/' + tag, true);
  if (!release && latest?.tag_name === tag)
    throw new Error(`${tag} is listed as latest but its release was not readable.`);
  if (release && (!currentTag || release.tag_name !== tag || release.draft !== false || release.prerelease !== false))
    throw new Error(`${tag} is not a verified stable published release. Do not replace its assets automatically.`);
  return { tag, version, publish: !release, createTag: !currentTag };
}

async function pagesReady(get) {
  const repo = await get('');
  const pages = await get('/pages', true);
  if (pages === null && repo.has_pages === false) return false;
  if (!pages || pages.build_type !== 'workflow')
    throw new Error('GitHub Pages settings could not be verified. Choose GitHub Actions as the Pages source and check permissions.');
  return true;
}

async function main() {
  const env = process.env;
  const get = apiReader({ api: env.GITHUB_API_URL, repository: env.GITHUB_REPOSITORY, token: env.GH_TOKEN });
  const revision = { sha: env.GITHUB_SHA, ref: env.GITHUB_REF };
  const mode = process.argv[2];
  let outputs;
  if (mode === 'release') {
    outputs = await releaseState(get, {
      ...revision, version: JSON.parse(fs.readFileSync('app.config.json', 'utf8')).version,
      changelog: fs.readFileSync('CHANGELOG.md', 'utf8')
    });
  } else if (mode === 'pages') {
    await assertMain(get, revision);
    outputs = { ready: await pagesReady(get) };
    if (!outputs.ready) fs.appendFileSync(env.GITHUB_STEP_SUMMARY,
      'GitHub Pages is disabled. To deploy, choose **Settings → Pages → Source → GitHub Actions**, then re-run publication.\n');
  } else if (mode === 'main') {
    await assertMain(get, revision);
    return;
  } else throw new Error('Expected release, pages or main.');
  fs.appendFileSync(env.GITHUB_OUTPUT,
    Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`).join(''));
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { apiReader, assertMain, releaseState, pagesReady };
