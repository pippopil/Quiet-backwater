import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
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
  lastCheckLabel: string | null;
  onCheckUpdates: () => Promise<UpdateCheckStatus>;
  onApplyUpdate: () => Promise<void>;
  onRestoreSave: (restored: PlayerSaveState) => void;
}

export function AppUpdatePanel({
  save,
  status,
  needRefresh,
  lastCheckLabel,
  onCheckUpdates,
  onApplyUpdate,
  onRestoreSave,
}: AppUpdatePanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const stats = countProgressItems(save);

  const handleDownloadBackup = () => {
    writeLocalBackup(save);
    const json = serializeBackupJson(save);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tikhaya-zavod-save-v${APP_VERSION}.json`;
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
        <span className="font-mono-num text-[11px] font-bold text-[#c7d9cb]">
          v{APP_VERSION}
        </span>
      </div>

      <p className="text-[11px] text-[#a7bda9] leading-snug">
        Обновление выполняется прямо внутри приложения без переустановки — деньги, уровень, дневник ({stats.diarySpecies} вид.), улов ({stats.totalFish} шт.), водоёмы ({stats.watersUnlocked}/10) и артефакты ({stats.artifactsFound}) сохраняются.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {needRefresh ? (
          <button
            type="button"
            data-testid="apply-app-update-btn"
            onClick={() => void onApplyUpdate()}
            className="flex-1 py-2 px-3 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Обновить сейчас без потери данных</span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="check-app-update-btn"
            disabled={status === 'checking'}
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

      {status === 'up_to_date' && (
        <div className="flex items-center gap-1.5 text-[11px] text-[#8be0ad]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            Установлена актуальная версия v{APP_VERSION}
            {lastCheckLabel ? ` (проверено в ${lastCheckLabel})` : ''}.
          </span>
        </div>
      )}
      {status === 'offline' && (
        <div className="text-[11px] text-[#f2c464]">
          Нет сети — работаем в офлайн-режиме из локального кэша.
        </div>
      )}
      {backupMsg && (
        <div className="text-[11px] text-[#a6e0be] font-medium">{backupMsg}</div>
      )}

      {!isInstalled && (isInstallable || isIOS) && (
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
  onApply: () => void;
  onDismiss: () => void;
}

export function AppUpdateBanner({ visible, onApply, onDismiss }: UpdateBannerProps) {
  if (!visible) return null;
  return (
    <div
      data-testid="app-update-banner"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 hud-panel-warm rounded-xl px-4 py-2.5 flex items-center gap-3 shadow-2xl border border-[#d4a853]/70 max-w-[92vw]"
    >
      <RefreshCw className="w-4 h-4 text-[#e8bc5c] shrink-0" />
      <div className="text-xs text-[#f2f6f2] leading-tight">
        <div className="font-bold">Доступно обновление!</div>
        <div className="text-[11px] text-[#b8cab9]">Весь прогресс и история сохранятся.</div>
      </div>
      <button
        type="button"
        onClick={onApply}
        className="px-3 py-1.5 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-xs whitespace-nowrap cursor-pointer"
      >
        Обновить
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
