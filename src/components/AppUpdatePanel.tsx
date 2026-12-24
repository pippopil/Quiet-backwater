import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  APP_BUILD_NUMBER,
  APP_EDITION,
  APP_VERSION,
  countProgressItems,
  parseBackupJson,
  serializeBackupJson,
  writeLocalBackup,
} from '../game/appUpdate';
import type { UpdateCheckStatus } from '../game/useAppUpdater';
import { usePWAInstall } from '../game/useAppUpdater';
import type { PlayerSaveState } from '../game/types';

interface AppUpdatePanelProps {
  save: PlayerSaveState;
  status: UpdateCheckStatus;
  needRefresh: boolean;
  isApplying?: boolean;
  isNativeApp?: boolean;
  remoteVersion?: string | null;
  apkDownloadUrl?: string | null;
  hasPersistentKeystore?: boolean | null;
  errorMessage?: string | null;
  lastCheckLabel: string | null;
  onCheckUpdates: () => Promise<UpdateCheckStatus>;
  onApplyUpdate: () => Promise<void>;
  onForceRefresh?: () => Promise<void>;
  onRestoreSave: (restored: PlayerSaveState) => void;
}

export function AppUpdatePanel({
  save,
  status,
  needRefresh,
  isApplying = false,
  isNativeApp = false,
  remoteVersion = null,
  apkDownloadUrl = null,
  hasPersistentKeystore = null,
  errorMessage = null,
  lastCheckLabel,
  onCheckUpdates,
  onApplyUpdate,
  onForceRefresh,
  onRestoreSave,
}: AppUpdatePanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const stats = countProgressItems(save);
  const currentVersionLabel =
    APP_BUILD_NUMBER > 0 ? `${APP_VERSION}.${APP_BUILD_NUMBER}` : APP_VERSION;
  const editionTag = APP_EDITION === 'dev' ? 'DEV' : null;
  const versionChangeLabel =
    remoteVersion && remoteVersion !== currentVersionLabel
      ? `v${currentVersionLabel} → v${remoteVersion}`
      : remoteVersion
        ? `новая сборка v${remoteVersion}`
        : null;

  const handleDownloadBackup = () => {
    writeLocalBackup(save);
    const json = serializeBackupJson(save);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tikhaya-zavod-save-v${currentVersionLabel}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupMsg('Резервная копия сохранена в файл.');
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const parsed = parseBackupJson(text);
      if (!parsed.ok || !parsed.save) {
        setBackupMsg(parsed.error ?? 'Ошибка чтения копии.');
        return;
      }
      onRestoreSave(parsed.save);
      setBackupMsg('Прогресс и история успешно восстановлены!');
    };
    reader.readAsText(file);
  };

  return (
    <div
      data-testid="app-update-panel"
      className="space-y-3 mb-5 p-3.5 rounded-xl bg-[#0e1914]/90 border border-[#6ec494]/25"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8be0ad]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Обновление и сохранность данных</span>
        </div>
        <div className="flex items-center gap-1.5">
          {editionTag && (
            <span className="px-1.5 py-0.5 rounded bg-[#d49a38]/25 border border-[#d49a38]/50 text-[10px] font-bold text-[#f5c76e]">
              {editionTag}
            </span>
          )}
          <span className="font-mono-num text-[11px] font-bold text-[#c7d9cb]">
            v{currentVersionLabel}
          </span>
        </div>
      </div>

      <p className="text-[11px] text-[#a7bda9] leading-snug">
        {isNativeApp
          ? `Проверка идёт напрямую через GitHub Releases (${editionTag ? 'ветка DEV' : 'обычная версия'}). `
          : 'Обновление выполняется прямо внутри приложения без переустановки — '}
        деньги, уровень, дневник ({stats.diarySpecies} вид.), улов ({stats.totalFish} шт.), водоёмы ({stats.watersUnlocked}/10) и артефакты ({stats.artifactsFound}) сохраняются.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {needRefresh ? (
          <button
            type="button"
            data-testid="apply-app-update-btn"
            disabled={isApplying}
            onClick={() => void onApplyUpdate()}
            className="flex-1 py-2 px-3 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-60 text-[#111914] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {isNativeApp && apkDownloadUrl ? (
              <Download className="w-3.5 h-3.5" />
            ) : (
              <RefreshCw className={`w-3.5 h-3.5 ${isApplying ? 'animate-spin' : ''}`} />
            )}
            <span>
              {isApplying
                ? isNativeApp
                  ? 'Открываем загрузку...'
                  : 'Обновляем...'
                : isNativeApp && apkDownloadUrl
                  ? versionChangeLabel
                    ? `Скачать APK (${versionChangeLabel})`
                    : 'Скачать новый APK'
                  : versionChangeLabel
                    ? `Обновить (${versionChangeLabel})`
                    : 'Обновить сейчас без потери данных'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="check-app-update-btn"
            disabled={status === 'checking' || isApplying}
            onClick={() => void onCheckUpdates()}
            className="flex-1 py-2 px-3 rounded-lg bg-[#214f3b] hover:bg-[#2a654b] disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${status === 'checking' ? 'animate-spin' : ''}`} />
            <span>
              {status === 'checking' ? 'Проверяем...' : 'Проверить обновления'}
            </span>
          </button>
        )}

        <button
          type="button"
          data-testid="export-save-backup-btn"
          onClick={handleDownloadBackup}
          className="py-2 px-2.5 rounded-lg bg-[#162720] hover:bg-[#20382e] border border-white/10 text-[#d8e6da] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#d4a853]" />
          <span>Копия</span>
        </button>

        <button
          type="button"
          data-testid="import-save-backup-btn"
          onClick={() => fileRef.current?.click()}
          className="py-2 px-2.5 rounded-lg bg-[#162720] hover:bg-[#20382e] border border-white/10 text-[#d8e6da] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-[#87d1a5]" />
          <span>Восст.</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImportFile(f);
            e.target.value = '';
          }}
        />
      </div>

      {status === 'up_to_date' && !needRefresh && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8be0ad]">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              Установлена актуальная сборка v{currentVersionLabel}
              {lastCheckLabel ? ` (проверено в ${lastCheckLabel})` : ''}.
            </span>
          </div>
          {onForceRefresh && !isNativeApp && (
            <button
              type="button"
              data-testid="force-refresh-cache-btn"
              disabled={isApplying}
              onClick={() => void onForceRefresh()}
              className="text-[11px] font-semibold text-[#e8bc5c] hover:text-[#f7d27a] underline underline-offset-2 cursor-pointer"
            >
              Обновить кэш
            </button>
          )}
        </div>
      )}

      {status === 'error' && !needRefresh && (
        <div className="flex items-start gap-1.5 text-[11px] text-[#f2b364] leading-snug">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span>{errorMessage ?? 'Не удалось проверить наличие обновлений.'}</span>
            {onForceRefresh && !isNativeApp && (
              <button
                type="button"
                data-testid="force-refresh-cache-btn"
                disabled={isApplying}
                onClick={() => void onForceRefresh()}
                className="ml-2 font-semibold text-[#f7d27a] underline underline-offset-2 cursor-pointer"
              >
                Перезагрузить без кэша
              </button>
            )}
          </div>
        </div>
      )}

      {status === 'offline' && (
        <div className="text-[11px] text-[#f2c464]">
          Нет сети — работаем в офлайн-режиме из локального кэша.
        </div>
      )}

      {errorMessage && needRefresh && (
        <div className="flex items-start gap-1.5 text-[11px] text-[#9ee0b8] leading-snug bg-[#10221a] rounded-lg p-2 border border-[#6ec494]/30">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#78d69c]" />
          <span>{errorMessage}</span>
        </div>
      )}

      {isNativeApp && (
        <div className="text-[11px] text-[#b9c8bc] bg-[#101c17] rounded-lg p-2 border border-white/10 leading-snug space-y-1">
          <p>
            {editionTag
              ? 'Установлена версия для разработчика (DEV) — её можно держать на телефоне одновременно с обычной версией.'
              : 'Перед установкой нового APK сохраните прогресс кнопкой «Копия» и при необходимости верните его через «Восст.».'}
          </p>
          {hasPersistentKeystore === false ? (
            <p className="text-[#ff9c7a] font-semibold">
              ⚠️ Этот релиз собран с временным ключом подписи (не настроены GitHub Secrets). Android откажет в установке поверх старой версии — сохраните «Копию», удалите старую игру и установите новый APK.
            </p>
          ) : hasPersistentKeystore === true ? (
            <p className="text-[#8be0ad] font-semibold">
              ✓ Релиз подписан постоянным ключом — обновление должно установиться прямо поверх старой версии.
            </p>
          ) : (
            <p className="text-[#e6c47a]/90">
              Если телефон пишет «Приложение не установлено» при обновлении поверх, значит релиз собран без постоянного ключа подписи (GitHub Secrets) — нужна одноразовая переустановка с переносом копии.
            </p>
          )}
          {needRefresh && apkDownloadUrl && (
            <a
              href={apkDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block pt-0.5 text-[11px] font-semibold text-[#f0c774] underline underline-offset-2"
            >
              Открыть прямую ссылку APK в браузере
            </a>
          )}
        </div>
      )}

      {backupMsg && (
        <div className="text-[11px] text-[#a6e0be] font-medium">{backupMsg}</div>
      )}

      {!isInstalled && !isNativeApp && (isInstallable || isIOS) && (
        <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[#9eb4a5]">
            Установите как приложение — обновления будут приходить автоматически.
          </span>
          {isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="px-3 py-1.5 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Установить</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowIOSGuide((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-[#1a2f26] border border-white/15 text-[#dce8de] font-semibold text-[11px] cursor-pointer"
            >
              На экран «Домой» (iOS)
            </button>
          )}
        </div>
      )}
      {showIOSGuide && (
        <p className="text-[11px] text-[#bfd2c4] bg-[#101c17] rounded-lg p-2 border border-white/10">
          В Safari нажмите «Поделиться» → «На экран «Домой»». Все сохранения и будущие обновления сохраняются.
        </p>
      )}
    </div>
  );
}

interface UpdateBannerProps {
  visible: boolean;
  remoteVersion?: string | null;
  isApplying?: boolean;
  isNativeApp?: boolean;
  onApply: () => void;
  onDismiss: () => void;
}

export function AppUpdateBanner({
  visible,
  remoteVersion = null,
  isApplying = false,
  isNativeApp = false,
  onApply,
  onDismiss,
}: UpdateBannerProps) {
  if (!visible) return null;
  return (
    <div
      data-testid="app-update-banner"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 hud-panel-warm rounded-xl px-4 py-2.5 flex items-center gap-3 shadow-2xl border border-[#d4a853]/70 max-w-[92vw]"
    >
      {isNativeApp ? (
        <Download className="w-4 h-4 text-[#e8bc5c] shrink-0" />
      ) : (
        <RefreshCw className={`w-4 h-4 text-[#e8bc5c] shrink-0 ${isApplying ? 'animate-spin' : ''}`} />
      )}
      <div className="text-xs text-[#f2f6f2] leading-tight">
        <div className="font-bold">
          {remoteVersion ? `Доступно обновление v${remoteVersion}!` : 'Доступно обновление!'}
        </div>
        <div className="text-[11px] text-[#b8cab9]">
          {isNativeApp ? 'Скачается свежий APK вашей версии.' : 'Весь прогресс и история сохранятся.'}
        </div>
      </div>
      <button
        type="button"
        disabled={isApplying}
        onClick={onApply}
        className="px-3 py-1.5 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-60 text-[#111914] font-bold text-xs whitespace-nowrap cursor-pointer"
      >
        {isApplying ? 'Загрузка...' : isNativeApp ? 'Скачать' : 'Обновить'}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className="text-xs text-[#a5b9a8] hover:text-white cursor-pointer"
      >
        Позже
      </button>
    </div>
  );
}
