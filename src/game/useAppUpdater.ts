import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { PlayerSaveState } from './types';
import {
  APP_BUILD_ID,
  APP_VERSION,
  type AppVersionManifest,
  UPDATE_RELOAD_PARAM,
  buildCacheBustedReloadUrl,
  isNativeCapacitorApp,
  isRemoteUpdateAvailable,
  parseVersionManifest,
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

export type UpdateSource = 'none' | 'sw' | 'manifest';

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
          // First install; not an update over an existing controller
          finish(null);
        }
      } else if (observedSW.state === 'redundant') {
        finish(null);
      }
    };

    const watchWorker = (worker: ServiceWorker | null) => {
      if (!worker) return;
      if (observedSW === worker) return;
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

  // Clean up cache-busting query param after a reload without touching history state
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
      // Ignore malformed URLs in restricted sandboxes
    }
  }, []);

  useEffect(() => {
    recordUpdateApplied(latestSaveRef.current, APP_VERSION);
  }, []);

  useEffect(() => {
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

          // Catch already-waiting worker after a background fetch
          if (reg.waiting && navigator.serviceWorker.controller) {
            setNeedRefresh(true);
            setUpdateSource('sw');
            setStatus('update_ready');
          }

          // Listen for future background updates automatically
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
  }, []);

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

      // Check Service Worker update AND fresh /version.json manifest in parallel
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

      // Update manifest metadata if we got a valid response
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
  }, []);

  // Automatically check on startup (short delay), on foreground return, on reconnect, and periodically
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isNativeApp) return;

    const initialTimer = window.setTimeout(() => {
      void checkForUpdates();
    }, 4000);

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
      const targetVersion = remoteManifest?.version ?? APP_VERSION;

      // 1. Always flush current progress & safety backup BEFORE touching caches or reloading
      saveGameState(currentSave);
      writeLocalBackup(currentSave);
      recordUpdateApplied(currentSave, targetVersion);

      const reloadFresh = () => {
        if (typeof window === 'undefined') return;
        window.location.replace(buildCacheBustedReloadUrl(window.location.href));
      };

      try {
        const hasSW = typeof window !== 'undefined' && 'serviceWorker' in navigator;
        const reg = hasSW
          ? swRegRef.current ?? (await navigator.serviceWorker.getRegistration()) ?? null
          : null;

        // 2. If a waiting Service Worker is ready and we are not force-resetting, activate it cleanly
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

        // 3. Manifest update or manual cache refresh: clear app-shell caches & unregister stale SW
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
    [remoteManifest, updateSWFn, updateSource],
  );

  const forceRefreshCache = useCallback(async () => {
    await applyUpdatePreservingData({ forceResetSW: true });
  }, [applyUpdatePreservingData]);

  return {
    appVersion: APP_VERSION,
    buildId: APP_BUILD_ID,
    remoteVersion: remoteManifest?.version ?? null,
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
