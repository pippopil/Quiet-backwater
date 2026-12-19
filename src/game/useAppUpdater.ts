import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { PlayerSaveState } from './types';
import {
  APP_VERSION,
  recordUpdateApplied,
  writeLocalBackup,
} from './appUpdate';
import { saveGameState } from './storage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type UpdateCheckStatus = 'idle' | 'checking' | 'up_to_date' | 'update_ready' | 'offline';

export function useAppUpdater(save: PlayerSaveState) {
  const [status, setStatus] = useState<UpdateCheckStatus>('idle');
  const [needRefresh, setNeedRefresh] = useState(false);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [updateSWFn, setUpdateSWFn] = useState<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const [lastCheckLabel, setLastCheckLabel] = useState<string | null>(null);

  useEffect(() => {
    recordUpdateApplied(save, APP_VERSION);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setNeedRefresh(true);
          setStatus('update_ready');
        },
        onOfflineReady() {
          setStatus((prev) => (prev === 'idle' ? 'up_to_date' : prev));
        },
        onRegisteredSW(_url, reg) {
          if (reg) {
            setSwRegistration(reg);
          }
        },
      });
      setUpdateSWFn(() => updateSW);
    } catch {
      // Safe no-op in restricted sandboxes without SW support
    }
  }, []);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckStatus> => {
    setStatus('checking');
    const nowTime = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    setLastCheckLabel(nowTime);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
      return 'offline';
    }

    try {
      if (swRegistration) {
        await swRegistration.update();
        if (swRegistration.waiting) {
          setNeedRefresh(true);
          setStatus('update_ready');
          return 'update_ready';
        }
      } else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          setSwRegistration(reg);
          await reg.update();
          if (reg.waiting) {
            setNeedRefresh(true);
            setStatus('update_ready');
            return 'update_ready';
          }
        }
      }
      setStatus(needRefresh ? 'update_ready' : 'up_to_date');
      return needRefresh ? 'update_ready' : 'up_to_date';
    } catch {
      setStatus('up_to_date');
      return 'up_to_date';
    }
  }, [swRegistration, needRefresh]);

  const applyUpdatePreservingData = useCallback(async () => {
    // 1. Flush current progress and write a protected safety backup snapshot
    saveGameState(save);
    writeLocalBackup(save);
    recordUpdateApplied(save, APP_VERSION);

    // 2. Activate waiting Service Worker if available (keeps localStorage & history intact!)
    try {
      if (updateSWFn && needRefresh) {
        await updateSWFn(true);
        return;
      }
      if (swRegistration?.waiting) {
        swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      // 3. Refresh only app-shell caches, never touching localStorage user saves
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(
          keys
            .filter((k) => !k.includes('fonts'))
            .map((k) => window.caches.delete(k)),
        );
      }
    } catch {
      // Fall through to clean reload
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, [save, updateSWFn, needRefresh, swRegistration]);

  return {
    appVersion: APP_VERSION,
    status,
    needRefresh,
    lastCheckLabel,
    checkForUpdates,
    applyUpdatePreservingData,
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
