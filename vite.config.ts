import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

import {VitePWA} from 'vite-plugin-pwa';

function readAppVersion(): string {
  try {
    const appUpdatePath = path.resolve(__dirname, 'src/game/appUpdate.ts');
    const src = fs.readFileSync(appUpdatePath, 'utf-8');
    const match = src.match(/export\s+const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
    if (match?.[1]) return match[1];
  } catch {
    // Fallback below
  }
  return '2.5.0';
}

export default defineConfig(({ command }) => {
  const appVersion = readAppVersion();
  const builtAt = new Date().toISOString();
  const stamp = Date.now().toString(36);
  const edition = process.env.VITE_APP_EDITION === 'dev' ? 'dev' : 'player';
  const buildNumber = Number.parseInt(process.env.GITHUB_RUN_NUMBER ?? '0', 10) || 0;
  const githubRepo = (process.env.GITHUB_REPOSITORY ?? process.env.VITE_GITHUB_REPO ?? '').trim();
  const buildId =
    command === 'build'
      ? `${appVersion}${buildNumber > 0 ? `.${buildNumber}` : ''}-${edition}-${stamp}`
      : `dev-${appVersion}-${stamp}`;
  const versionManifestJson = JSON.stringify(
    {
      version: appVersion,
      buildId,
      buildNumber,
      edition,
      builtAt,
      githubRepo,
    },
    null,
    2,
  );

  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_BUILT_AT__: JSON.stringify(builtAt),
      __APP_EDITION__: JSON.stringify(edition),
      __APP_BUILD_NUMBER__: JSON.stringify(buildNumber),
      __GITHUB_REPO__: JSON.stringify(githubRepo),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'app-version-manifest',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const reqPath = (req.url ?? '').split('?')[0];
            if (reqPath === '/version.json') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
              res.setHeader('Pragma', 'no-cache');
              res.setHeader('Expires', '0');
              res.end(versionManifestJson);
              return;
            }
            next();
          });
        },
        apply: () => true,
        closeBundle(error?: Error): void {
          if (error || command !== 'build') {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.resolve(distDir, 'version.json'), versionManifestJson, 'utf-8');
          }
        },
      },
      VitePWA({
        registerType: 'prompt',
        injectRegister: null,
        includeAssets: ['apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'Тихая Заводь 3D — Симулятор рыбака',
          short_name: 'Тихая Заводь',
          description: '3D симулятор рыбалки: 10 водоёмов, зимняя ловля, жерлицы, подводная охота, техника и дневник рекордов.',
          theme_color: '#101815',
          background_color: '#0d1512',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,webp}'],
          globIgnores: ['**/version.json'],
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: /\/version\.json(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'app-shell-html',
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 5, maxAgeSeconds: 60 * 60 * 24 * 7 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
