import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { PlayerSaveState } from './types';
import {
  APP_BUILD_ID,
  APP_BUILD_NUMBER,
  APP_EDITION,
  APP_VERSION,
  GITHUB_RELEASE_REPO,
  type AppVersionManifest,
  type GitHubReleaseInfo,
  UPDATE_RELOAD_PARAM,
  buildCacheBustedReloadUrl,
  getNativeUpdaterBridge,
  isGitHubReleaseNewer,
  isNativeCapacitorApp,
  isRemoteUpdateAvailable,
  parseGitHubRelease,
  parseVersionManifest,
  readNativeInstalledVersion,
  recordUpdateApplied,
  writeLocalBackup,
} from './appUpdate';
import { saveGameState } from './storage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type UpdateCheckStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'update_ready'
  | 'offline'
  | 'error';

export type UpdateSource = 'none' | 'sw' | 'manifest' | 'github_release';

const AUTO_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const AUTO_CHECK_MIN_GAP_MS = 30 * 1000;

async function waitForServiceWorkerUpdate(
  reg: ServiceWorkerRegistration,
  timeoutMs: number = 6500,
): Promise<ServiceWorker | null> {
  if (reg.waiting) return reg.waiting;

  return new Promise((resolve) => {
    let settled = false;
    let observedSW: ServiceWorker | null = null;
    let timer: number | undefined;

    const finish = (sw: ServiceWorker | null) => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      reg.removeEventListener('updatefound', handleUpdateFound);
      if (observedSW) {
        observedSW.removeEventListener('statechange', handleStateChange);
      }
      resolve(sw);
    };

    const handleStateChange = () => {
      if (!observedSW) return;
      if (observedSW.state === 'installed') {
        if (navigator.serviceWorker.controller) {
          finish(observedSW);
        } else {
          finish(null);
        }
      } else if (observedSW.state === 'redundant') {
        finish(null);
      }
    };

    const watchWorker = (worker: ServiceWorker | null) => {
      if (!worker || observedSW === worker) return;
      if (observedSW) {
        observedSW.removeEventListener('statechange', handleStateChange);
      }
      observedSW = worker;
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        finish(worker);
        return;
      }
      worker.addEventListener('statechange', handleStateChange);
    };

    const handleUpdateFound = () => {
      watchWorker(reg.installing);
    };

    timer = window.setTimeout(() => {
      finish(reg.waiting ?? null);
    }, timeoutMs);

    reg.addEventListener('updatefound', handleUpdateFound);
    if (reg.installing) {
      watchWorker(reg.installing);
    }
  });
}

async function fetchRemoteVersionManifest(
  timeoutMs: number = 7000,
): Promise<{ ok: true; manifest: AppVersionManifest } | { ok: false; error: string }> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return { ok: false, error: 'Проверка версии недоступна в этом окружении.' };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `/version.json?t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Сервер вернул код ${res.status}.` };
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('json')) {
      return { ok: false, error: 'Файл версии не найден на сервере.' };
    }
    const raw: unknown = await res.json();
    const manifest = parseVersionManifest(raw);
    if (!manifest) {
      return { ok: false, error: 'Некорректный формат файла версии.' };
    }
    return { ok: true, manifest };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: 'Превышено время ожидания ответа сервера.' };
    }
    return { ok: false, error: 'Не удалось связаться с сервером обновлений.' };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchLatestGitHubRelease(
  repo: string,
  timeoutMs: number = 8000,
): Promise<{ ok: true; release: GitHubReleaseInfo } | { ok: false; error: string }> {
  const cleanRepo = repo.trim();
  if (!cleanRepo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleanRepo)) {
    return { ok: false, error: 'Репозиторий обновлений не задан для этой сборки.' };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://api.github.com/repos/${cleanRepo}/releases/latest`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.status === 404
            ? 'Релизы в GitHub ещё не опубликованы.'
            : `GitHub вернул код ${res.status}.`,
      };
    }
    const raw: unknown = await res.json();
    const release = parseGitHubRelease(raw, APP_EDITION);
    if (!release) {
      return { ok: false, error: 'Не удалось прочитать данные релиза GitHub.' };
    }
    if (release.manifestUrl) {
      try {
        const mfRes = await fetch(release.manifestUrl, { cache: 'no-store', signal: controller.signal });
        if (mfRes.ok) {
          const mf = (await mfRes.json()) as { hasPersistentKeystore?: unknown };
          if (typeof mf.hasPersistentKeystore === 'boolean') {
            release.hasPersistentKeystore = mf.hasPersistentKeystore;
          }
        }
      } catch {
        // Optional metadata; ignore CORS/network hiccups on asset redirect
      }
    }
    if (release.hasPersistentKeystore === null && release.notes) {
      if (/Постоянный ключ подписи:\s*\*\*НЕТ/i.test(release.notes)) {
        release.hasPersistentKeystore = false;
      } else if (/Постоянный ключ подписи:\s*\*\*ДА/i.test(release.notes)) {
        release.hasPersistentKeystore = true;
      }
    }
    return { ok: true, release };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: 'Таймаут проверки обновлений GitHub.' };
    }
    return { ok: false, error: 'Не удалось подключиться к GitHub Releases.' };
  } finally {
    window.clearTimeout(timer);
  }
}

async function clearNonFontAppCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  const keys = await window.caches.keys();
  await Promise.all(
    keys
      .filter((k) => !k.includes('fonts'))
      .map((k) => window.caches.delete(k)),
  );
}

export function useAppUpdater(save: PlayerSaveState) {
  const [status, setStatus] = useState<UpdateCheckStatus>('idle');
  const [needRefresh, setNeedRefresh] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [updateSource, setUpdateSource] = useState<UpdateSource>('none');
  const [remoteManifest, setRemoteManifest] = useState<AppVersionManifest | null>(null);
  const [githubRelease, setGithubRelease] = useState<GitHubReleaseInfo | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [updateSWFn, setUpdateSWFn] = useState<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const [lastCheckLabel, setLastCheckLabel] = useState<string | null>(null);
  const [isNativeApp] = useState<boolean>(() => isNativeCapacitorApp());

  const latestSaveRef = useRef<PlayerSaveState>(save);
  latestSaveRef.current = save;
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  swRegRef.current = swRegistration;
  const needRefreshRef = useRef(needRefresh);
  needRefreshRef.current = needRefresh;
  const checkingRef = useRef(false);
  const applyingRef = useRef(false);
  const lastAutoCheckMsRef = useRef(0);

  const nativeVersion = isNativeApp ? readNativeInstalledVersion() : null;
  const effectiveBuildNumber =
    nativeVersion && nativeVersion.versionCode > 0 ? nativeVersion.versionCode : APP_BUILD_NUMBER;
  const displayVersion = nativeVersion?.versionName
    ? nativeVersion.versionName
    : effectiveBuildNumber > 0
      ? `${APP_VERSION}.${effectiveBuildNumber}`
      : APP_VERSION;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has(UPDATE_RELOAD_PARAM)) {
        url.searchParams.delete(UPDATE_RELOAD_PARAM);
        window.history.replaceState(
          window.history.state,
          '',
          `${url.pathname}${url.search}${url.hash}`,
        );
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    recordUpdateApplied(latestSaveRef.current, displayVersion);
  }, [displayVersion]);

  useEffect(() => {
    if (isNativeApp) return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setNeedRefresh(true);
          setUpdateSource('sw');
          setErrorMessage(null);
          setStatus('update_ready');
        },
        onOfflineReady() {
          setStatus((prev) => (prev === 'idle' ? 'up_to_date' : prev));
        },
        onRegisteredSW(_url, reg) {
          if (!reg) return;
          setSwRegistration(reg);
          swRegRef.current = reg;

          if (reg.waiting && navigator.serviceWorker.controller) {
            setNeedRefresh(true);
            setUpdateSource('sw');
            setStatus('update_ready');
          }

          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setNeedRefresh(true);
                setUpdateSource('sw');
                setErrorMessage(null);
                setStatus('update_ready');
              }
            });
          });
        },
      });
      setUpdateSWFn(() => updateSW);
    } catch {
      // Safe no-op in restricted sandboxes without SW support
    }
  }, [isNativeApp]);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckStatus> => {
    if (checkingRef.current) {
      return needRefreshRef.current ? 'update_ready' : 'checking';
    }
    checkingRef.current = true;
    lastAutoCheckMsRef.current = Date.now();
    setStatus('checking');
    setErrorMessage(null);
    const nowTime = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    setLastCheckLabel(nowTime);

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatus('offline');
        return 'offline';
      }

      // Native Android APK path: check real GitHub Releases API instead of local localhost/version.json!
      if (isNativeApp) {
        if (!GITHUB_RELEASE_REPO) {
          setErrorMessage(
            'Эта сборка APK не привязана к GitHub-репозиторию — проверьте новый релиз вручную.',
          );
          setStatus('error');
          return 'error';
        }
        const gh = await fetchLatestGitHubRelease(GITHUB_RELEASE_REPO, 8500);
        if (!gh.ok) {
          setErrorMessage(gh.error);
          setStatus('error');
          return 'error';
        }
        setGithubRelease(gh.release);
        if (isGitHubReleaseNewer(gh.release, APP_VERSION, effectiveBuildNumber)) {
          setNeedRefresh(true);
          setUpdateSource('github_release');
          setStatus('update_ready');
          return 'update_ready';
        }
        setStatus('up_to_date');
        return 'up_to_date';
      }

      // Web / PWA path: check Service Worker + no-store /version.json in parallel
      const swPromise = (async (): Promise<ServiceWorker | null> => {
        if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
        try {
          const reg = swRegRef.current ?? (await navigator.serviceWorker.getRegistration()) ?? null;
          if (!reg) return null;
          setSwRegistration(reg);
          swRegRef.current = reg;
          if (reg.waiting && navigator.serviceWorker.controller) {
            return reg.waiting;
          }
          await reg.update();
          return await waitForServiceWorkerUpdate(reg, 6500);
        } catch {
          return null;
        }
      })();

      const manifestPromise = fetchRemoteVersionManifest(7000);
      const [waitingSW, manifestResult] = await Promise.all([swPromise, manifestPromise]);

      if (manifestResult.ok) {
        setRemoteManifest(manifestResult.manifest);
        const manifestHasUpdate = isRemoteUpdateAvailable(
          manifestResult.manifest,
          APP_VERSION,
          APP_BUILD_ID,
        );
        if (manifestHasUpdate) {
          setNeedRefresh(true);
          setUpdateSource(waitingSW ? 'sw' : 'manifest');
          setStatus('update_ready');
          return 'update_ready';
        }
      }

      if (waitingSW) {
        setNeedRefresh(true);
        setUpdateSource('sw');
        setStatus('update_ready');
        return 'update_ready';
      }

      if (needRefreshRef.current) {
        setStatus('update_ready');
        return 'update_ready';
      }

      if (!manifestResult.ok) {
        setErrorMessage(manifestResult.error);
        setStatus('error');
        return 'error';
      }

      setStatus('up_to_date');
      return 'up_to_date';
    } finally {
      checkingRef.current = false;
    }
  }, [isNativeApp]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const initialTimer = window.setTimeout(() => {
      void checkForUpdates();
    }, isNativeApp ? 5000 : 4000);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    }, AUTO_CHECK_INTERVAL_MS);

    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastAutoCheckMsRef.current > AUTO_CHECK_MIN_GAP_MS
      ) {
        void checkForUpdates();
      }
    };

    const handleOnline = () => {
      void checkForUpdates();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkForUpdates, isNativeApp]);

  const applyUpdatePreservingData = useCallback(
    async (options?: { forceResetSW?: boolean }) => {
      if (applyingRef.current) return;
      applyingRef.current = true;
      setIsApplying(true);

      const currentSave = latestSaveRef.current;
      const targetVersion =
        updateSource === 'github_release'
          ? githubRelease?.version ?? displayVersion
          : remoteManifest?.version ?? displayVersion;

      // Always flush current progress & safety backup BEFORE updating
      saveGameState(currentSave);
      writeLocalBackup(currentSave);
      recordUpdateApplied(currentSave, targetVersion);

      // Native APK path: use native DownloadManager + Package Installer bridge when available
      if (isNativeApp && !options?.forceResetSW && githubRelease) {
        const dlUrl = githubRelease.apkUrl ?? githubRelease.releaseUrl;
        const fileName = githubRelease.apkName ?? `Tikhaya-Zavod-3D-v${githubRelease.version}.apk`;
        const bridge = getNativeUpdaterBridge();
        let handled = false;
        if (bridge && dlUrl) {
          try {
            if (githubRelease.apkUrl && bridge.canInstallPackages && !bridge.canInstallPackages()) {
              setErrorMessage(
                'Разрешите установку из неизвестных источников для «Тихая Заводь 3D» и нажмите «Скачать APK» ещё раз.',
              );
              bridge.openInstallPermissionSettings?.();
              handled = true;
            } else if (githubRelease.apkUrl && bridge.downloadAndInstallApk) {
              handled = Boolean(bridge.downloadAndInstallApk(dlUrl, fileName));
              if (handled) {
                setErrorMessage(
                  `Загрузка ${fileName} запущена в системном менеджере загрузок. После скачивания откроется установка Android.`,
                );
              }
            }
            if (!handled && bridge.openExternalUrl) {
              handled = Boolean(bridge.openExternalUrl(dlUrl));
            }
          } catch {
            handled = false;
          }
        }
        if (!handled && dlUrl && typeof window !== 'undefined') {
          window.location.href = dlUrl;
        }
        window.setTimeout(() => {
          applyingRef.current = false;
          setIsApplying(false);
        }, 1200);
        return;
      }

      const reloadFresh = () => {
        if (typeof window === 'undefined') return;
        window.location.replace(buildCacheBustedReloadUrl(window.location.href));
      };

      try {
        const hasSW = typeof window !== 'undefined' && 'serviceWorker' in navigator;
        const reg = hasSW
          ? swRegRef.current ?? (await navigator.serviceWorker.getRegistration()) ?? null
          : null;

        if (!options?.forceResetSW && reg?.waiting) {
          let reloaded = false;
          const finishReload = () => {
            if (reloaded) return;
            reloaded = true;
            reloadFresh();
          };

          const onControllerChange = () => finishReload();
          navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, {
            once: true,
          });
          const fallbackTimer = window.setTimeout(() => {
            navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
            finishReload();
          }, 3000);

          try {
            if (updateSWFn && updateSource === 'sw') {
              await updateSWFn(false);
            }
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          } catch {
            window.clearTimeout(fallbackTimer);
            navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
            finishReload();
          }
          return;
        }

        await clearNonFontAppCaches();
        if (hasSW && (options?.forceResetSW || updateSource === 'manifest')) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch {
        // Fall through to cache-busted reload
      }

      reloadFresh();
    },
    [displayVersion, githubRelease, isNativeApp, remoteManifest, updateSWFn, updateSource],
  );

  const forceRefreshCache = useCallback(async () => {
    await applyUpdatePreservingData({ forceResetSW: true });
  }, [applyUpdatePreservingData]);

  return {
    appVersion: displayVersion,
    buildId: APP_BUILD_ID,
    edition: APP_EDITION,
    remoteVersion:
      updateSource === 'github_release'
        ? githubRelease?.version ?? null
        : remoteManifest?.version ?? null,
    apkDownloadUrl: githubRelease?.apkUrl ?? githubRelease?.releaseUrl ?? null,
    apkAssetName: githubRelease?.apkName ?? null,
    hasPersistentKeystore: githubRelease?.hasPersistentKeystore ?? null,
    status,
    needRefresh,
    isApplying,
    isNativeApp,
    errorMessage,
    lastCheckLabel,
    checkForUpdates,
    applyUpdatePreservingData,
    forceRefreshCache,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}
