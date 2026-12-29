import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function usageAndExit() {
  console.error(
    'Usage:\n' +
      '  node scripts/android/patch-android-project.mjs capacitor <origConfig> <appId> <appName>\n' +
      '  node scripts/android/patch-android-project.mjs android <appId> <versionCode> <versionName>',
  );
  process.exit(1);
}

const [, , mode, arg1, arg2, arg3] = process.argv;

if (mode === 'capacitor') {
  if (!arg1 || !arg2 || !arg3) usageAndExit();
  const cfg = JSON.parse(fs.readFileSync(arg1, 'utf8'));
  cfg.appId = arg2;
  cfg.appName = arg3;
  fs.writeFileSync('capacitor.config.json', `${JSON.stringify(cfg, null, 2)}\n`, 'utf8');
  console.log(`Updated capacitor.config.json: appId=${arg2}, appName=${arg3}`);
} else if (mode === 'android') {
  const appId = arg1;
  const versionCode = Number(arg2);
  const versionName = arg3;
  if (!appId || !Number.isFinite(versionCode) || versionCode < 1 || !versionName) usageAndExit();

  // 1. Patch build.gradle
  const gradlePath = 'android/app/build.gradle';
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  if (!/versionCode\s+\d+/.test(gradle)) {
    throw new Error(`Could not find versionCode in ${gradlePath}`);
  }
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  if (!/versionName\s+['"][^'"]+['"]/.test(gradle)) {
    throw new Error(`Could not find versionName in ${gradlePath}`);
  }
  gradle = gradle.replace(/versionName\s+['"][^'"]+['"]/, `versionName "${versionName}"`);
  gradle = gradle.replace(/minifyEnabled\s+true/g, 'minifyEnabled false');
  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log(`Patched ${gradlePath}: versionCode=${versionCode}, versionName=${versionName}`);

  // 2. Ensure required Android permissions for in-app GitHub Releases APK updater
  const manifestPath = 'android/app/src/main/AndroidManifest.xml';
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  for (const perm of [
    'android.permission.INTERNET',
    'android.permission.REQUEST_INSTALL_PACKAGES',
  ]) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace(
        '<application',
        `    <uses-permission android:name="${perm}" />\n\n    <application`,
      );
      console.log(`Added ${perm} to ${manifestPath}`);
    }
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');

  // 3. Inject native MainActivity bridges from standalone Java template
  const javaDir = path.join('android/app/src/main/java', ...appId.split('.'));
  const mainActivityPath = path.join(javaDir, 'MainActivity.java');
  if (!fs.existsSync(mainActivityPath)) {
    console.log(`MainActivity.java not found at ${mainActivityPath}, skipping native bridges.`);
  } else {
    const tplPath = path.join(__dirname, 'MainActivity.java.tpl');
    const code = fs.readFileSync(tplPath, 'utf8').replaceAll('__APP_ID__', appId);
    fs.writeFileSync(mainActivityPath, code, 'utf8');
    console.log(`Injected AndroidNativeTTS + AndroidAppUpdater bridges into ${mainActivityPath}`);
  }
} else {
  usageAndExit();
}
