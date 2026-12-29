import fs from 'node:fs';
import path from 'node:path';

const dir = 'release-output';
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.apk'))
  .map((f) => ({
    name: f,
    edition: /-DEV-/i.test(f) ? 'dev' : 'player',
    sizeBytes: fs.statSync(path.join(dir, f)).size,
  }));

const manifest = {
  version: process.env.APP_VERSION ?? '',
  fullVersion: process.env.FULL_VERSION ?? '',
  buildNumber: Number(process.env.RUN_NUMBER ?? 0),
  tagName: process.env.TAG_NAME ?? '',
  builtAt: new Date().toISOString(),
  hasPersistentKeystore: process.env.PERSISTENT_KS === 'true',
  assets: files,
};

const outPath = path.join(dir, 'release-manifest.json');
fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(manifest, null, 2));
