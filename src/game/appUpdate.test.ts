import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_VERSION,
  UPDATE_RELOAD_PARAM,
  buildCacheBustedReloadUrl,
  compareSemver,
  isRemoteUpdateAvailable,
  parseVersionManifest,
} from './appUpdate';

test('compareSemver orders numeric segments and strips v prefix', () => {
  assert.equal(compareSemver('2.5.0', '2.4.0'), 1);
  assert.equal(compareSemver('2.10.0', '2.9.9'), 1);
  assert.equal(compareSemver('v2.5.0', '2.5.0'), 0);
  assert.equal(compareSemver('2.4.9', '2.5.0'), -1);
  assert.equal(compareSemver('3.0', '2.99.99'), 1);
});

test('parseVersionManifest validates payloads and rejects malformed inputs', () => {
  assert.equal(parseVersionManifest(null), null);
  assert.equal(parseVersionManifest('2.5.0'), null);
  assert.equal(parseVersionManifest({ buildId: 'abc' }), null);

  const parsed = parseVersionManifest({
    version: ' 2.5.1 ',
    buildId: ' 2.5.1-xyz ',
    builtAt: '2026-12-21T12:00:00.000Z',
  });
  assert.deepEqual(parsed, {
    version: '2.5.1',
    buildId: '2.5.1-xyz',
    builtAt: '2026-12-21T12:00:00.000Z',
  });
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
