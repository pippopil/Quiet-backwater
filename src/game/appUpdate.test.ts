import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_VERSION,
  UPDATE_RELOAD_PARAM,
  buildCacheBustedReloadUrl,
  compareSemver,
  isGitHubReleaseNewer,
  isRemoteUpdateAvailable,
  parseGitHubRelease,
  parseVersionManifest,
} from './appUpdate';

test('compareSemver orders numeric segments and strips v prefix', () => {
  assert.equal(compareSemver('2.5.0', '2.4.0'), 1);
  assert.equal(compareSemver('2.10.0', '2.9.9'), 1);
  assert.equal(compareSemver('v2.5.0', '2.5.0'), 0);
  assert.equal(compareSemver('2.4.9', '2.5.0'), -1);
  assert.equal(compareSemver('3.0', '2.99.99'), 1);
  assert.equal(compareSemver('2.6.0.12', '2.6.0.9'), 1);
  assert.equal(compareSemver('v2.6.0.12', '2.6.0.12'), 0);
});

test('parseVersionManifest validates payloads and rejects malformed inputs', () => {
  assert.equal(parseVersionManifest(null), null);
  assert.equal(parseVersionManifest('2.5.0'), null);
  assert.equal(parseVersionManifest({ buildId: 'abc' }), null);

  const parsed = parseVersionManifest({
    version: ' 2.6.0 ',
    buildId: ' 2.6.0-b42-dev ',
    builtAt: '2026-12-21T12:00:00.000Z',
    buildNumber: 42,
    edition: 'dev',
    githubRepo: 'owner/repo',
  });
  assert.deepEqual(parsed, {
    version: '2.6.0',
    buildId: '2.6.0-b42-dev',
    builtAt: '2026-12-21T12:00:00.000Z',
    buildNumber: 42,
    edition: 'dev',
    githubRepo: 'owner/repo',
  });
});

test('parseGitHubRelease picks player or dev APK asset accurately', () => {
  const payload = {
    tag_name: 'v2.6.0.18',
    html_url: 'https://github.com/owner/repo/releases/tag/v2.6.0.18',
    published_at: '2026-12-21T13:00:00Z',
    body: 'Two editions release',
    assets: [
      {
        name: 'Tikhaya-Zavod-3D-v2.6.0.18.apk',
        browser_download_url: 'https://github.com/owner/repo/releases/download/v2.6.0.18/Tikhaya-Zavod-3D-v2.6.0.18.apk',
        size: 38000000,
      },
      {
        name: 'Tikhaya-Zavod-3D-DEV-v2.6.0.18.apk',
        browser_download_url: 'https://github.com/owner/repo/releases/download/v2.6.0.18/Tikhaya-Zavod-3D-DEV-v2.6.0.18.apk',
        size: 38100000,
      },
      {
        name: 'release-manifest.json',
        browser_download_url: 'https://github.com/owner/repo/releases/download/v2.6.0.18/release-manifest.json',
      },
    ],
  };

  const playerRel = parseGitHubRelease(payload, 'player');
  assert.ok(playerRel);
  assert.equal(playerRel.version, '2.6.0.18');
  assert.equal(playerRel.buildNumber, 18);
  assert.equal(playerRel.apkName, 'Tikhaya-Zavod-3D-v2.6.0.18.apk');

  const devRel = parseGitHubRelease(payload, 'dev');
  assert.ok(devRel);
  assert.equal(devRel.apkName, 'Tikhaya-Zavod-3D-DEV-v2.6.0.18.apk');

  // Legacy 1.0.<run> tag fallback parsing
  const legacy = parseGitHubRelease({ tag_name: 'v1.0.7', assets: [] }, 'player');
  assert.ok(legacy);
  assert.equal(legacy.buildNumber, 7);
});

test('isGitHubReleaseNewer compares build numbers and full semver tags', () => {
  const rel18 = parseGitHubRelease({ tag_name: 'v2.6.0.18', assets: [] }, 'player')!;
  assert.equal(isGitHubReleaseNewer(rel18, '2.6.0', 17), true);
  assert.equal(isGitHubReleaseNewer(rel18, '2.6.0', 18), false);
  assert.equal(isGitHubReleaseNewer(rel18, '2.6.0', 19), false);
  assert.equal(isGitHubReleaseNewer(rel18, '2.5.0', 0), true);
  assert.equal(isGitHubReleaseNewer(rel18, '2.6.0', 0), true);
  assert.equal(isGitHubReleaseNewer(rel18, '2.7.0', 0), false);
});

test('isRemoteUpdateAvailable detects both semver bumps and same-version rebuilds', () => {
  // Higher version triggers update
  assert.equal(
    isRemoteUpdateAvailable(
      { version: '2.6.0', buildId: '2.6.0-new', builtAt: '' },
      '2.5.0',
      '2.5.0-old',
    ),
    true,
  );

  // Same version with different buildId triggers update (e.g. hotfix rebuild)
  assert.equal(
    isRemoteUpdateAvailable(
      { version: '2.5.0', buildId: '2.5.0-build2', builtAt: '' },
      '2.5.0',
      '2.5.0-build1',
    ),
    true,
  );

  // Same version and same buildId is up to date
  assert.equal(
    isRemoteUpdateAvailable(
      { version: '2.5.0', buildId: '2.5.0-build1', builtAt: '' },
      '2.5.0',
      '2.5.0-build1',
    ),
    false,
  );

  // Older remote version does not trigger downgrade
  assert.equal(
    isRemoteUpdateAvailable(
      { version: '2.4.0', buildId: '2.4.0-stale', builtAt: '' },
      APP_VERSION,
      `${APP_VERSION}-curr`,
    ),
    false,
  );

  // Missing buildId on same version does not false-positive
  assert.equal(
    isRemoteUpdateAvailable(
      { version: '2.5.0', buildId: '', builtAt: '' },
      '2.5.0',
      '2.5.0-curr',
    ),
    false,
  );
});

test('buildCacheBustedReloadUrl appends update parameter safely while preserving route and hash', () => {
  const url = buildCacheBustedReloadUrl('https://example.com/?tab=shop#dock', 12345);
  assert.ok(url.includes(`tab=shop`));
  assert.ok(url.includes(`${UPDATE_RELOAD_PARAM}=12345`));
  assert.ok(url.endsWith('#dock'));

  const replaced = buildCacheBustedReloadUrl(url, 67890);
  assert.ok(replaced.includes(`${UPDATE_RELOAD_PARAM}=67890`));
  assert.equal(replaced.includes('12345'), false);
});
