import { Home, Play, RotateCcw, Settings, Volume2, VolumeX, Wrench } from 'lucide-react';
import { SEASONS, SEASON_LABELS, TIMES_OF_DAY, TIME_LABELS } from '../game/fishingEngine';
import { AppUpdatePanel } from './AppUpdatePanel';
import type { UpdateCheckStatus } from '../game/useAppUpdater';
import type {
  BobberAmpuleMode,
  GraphicsQuality,
  PlayerSaveState,
  Season,
  TimeOfDay,
  WeatherState,
} from '../game/types';

interface PauseModalProps {
  weather: WeatherState;
  hardcoreMode: boolean;
  touchSensitivity: number;
  muted: boolean;
  anglerVoiceEnabled?: boolean;
  graphicsQuality: GraphicsQuality;
  onChangeTouchSensitivity: (val: number) => void;
  onToggleHardcore: () => void;
  onToggleMute: () => void;
  onToggleAnglerVoice?: () => void;
  onChangeGraphicsQuality: (q: GraphicsQuality) => void;
  onResume: () => void;
  onChangeSeason: (season: Season) => void;
  onChangeTime: (time: TimeOfDay) => void;
  bobberAmpuleMode?: BobberAmpuleMode;
  onChangeBobberAmpuleMode?: (mode: BobberAmpuleMode) => void;
  onReturnTitle: () => void;
  onResetSave: () => void;
  save?: PlayerSaveState;
  updateStatus?: UpdateCheckStatus;
  updateNeedRefresh?: boolean;
  updateIsApplying?: boolean;
  updateIsNativeApp?: boolean;
  updateRemoteVersion?: string | null;
  updateApkDownloadUrl?: string | null;
  updateHasPersistentKeystore?: boolean | null;
  updateErrorMessage?: string | null;
  updateLastCheckLabel?: string | null;
  onCheckUpdates?: () => Promise<UpdateCheckStatus>;
  onApplyUpdate?: () => Promise<void>;
  onForceRefresh?: () => Promise<void>;
  onRestoreSave?: (restored: PlayerSaveState) => void;
  isDevEdition?: boolean;
  devNotesOpenCount?: number;
  onOpenDevNotes?: () => void;
}

export function PauseModal({
  weather,
  hardcoreMode,
  touchSensitivity,
  muted,
  anglerVoiceEnabled = true,
  graphicsQuality,
  onChangeTouchSensitivity,
  onToggleHardcore,
  onToggleMute,
  onToggleAnglerVoice,
  onChangeGraphicsQuality,
  onResume,
  onChangeSeason,
  onChangeTime,
  bobberAmpuleMode = 'auto',
  onChangeBobberAmpuleMode,
  onReturnTitle,
  onResetSave,
  save,
  updateStatus = 'idle',
  updateNeedRefresh = false,
  updateIsApplying = false,
  updateIsNativeApp = false,
  updateRemoteVersion = null,
  updateApkDownloadUrl = null,
  updateHasPersistentKeystore = null,
  updateErrorMessage = null,
  updateLastCheckLabel = null,
  onCheckUpdates,
  onApplyUpdate,
  onForceRefresh,
  onRestoreSave,
  isDevEdition = false,
  devNotesOpenCount = 0,
  onOpenDevNotes,
}: PauseModalProps) {
  const sensPct = Math.round(touchSensitivity * 100);
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-black/65">
      <div className="hud-panel-warm rounded-2xl max-w-md w-full max-h-[calc(100dvh-24px)] overflow-y-auto custom-scroll p-5 sm:p-6 text-[#edf3ee]">
        <h2 className="font-display text-2xl font-bold tracking-wide text-[#f7faf7] mb-1">
          Пауза и настройки
        </h2>
        <p className="text-xs text-[#a5b9a8] mb-4">
          День {weather.dayNumber} · Давление {weather.pressureMmHg} мм рт. ст.
        </p>

        {/* Dedicated Settings Section */}
        <div
          data-testid="pause-settings-section"
          className="space-y-4 mb-5 p-3.5 rounded-xl bg-[#0e1914]/90 border border-white/10"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#e8bc5c]">
            <Settings className="w-3.5 h-3.5" />
            <span>Настройки</span>
          </div>

          {/* Sound Toggle */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#c5d6c8]">Звук и эффекты</span>
            <button
              type="button"
              data-testid="pause-sound-toggle"
              onClick={onToggleMute}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                !muted
                  ? 'bg-[#2a6b4e] text-white'
                  : 'bg-[#2b1e1c] text-[#f0a595] border border-[#f0a595]/30'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? 'Выключен' : 'Включён'}</span>
            </button>
          </div>

          {onToggleAnglerVoice && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#c5d6c8]">Голос и фразы рыбака</span>
              <button
                type="button"
                data-testid="pause-voice-toggle"
                onClick={onToggleAnglerVoice}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  anglerVoiceEnabled
                    ? 'bg-[#2a6b4e] text-white'
                    : 'bg-[#121e19] text-[#a5b9a8] border border-white/10'
                }`}
              >
                {anglerVoiceEnabled ? 'Включены' : 'Без фраз'}
              </button>
            </div>
          )}

          {/* Fishing Mode */}
          <div>
            <div className="text-xs font-semibold text-[#c5d6c8] mb-1.5">Режим ловли</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="pause-mode-normal"
                onClick={() => {
                  if (hardcoreMode) onToggleHardcore();
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  !hardcoreMode
                    ? 'bg-[#2a6b4e] text-white'
                    : 'bg-[#121e19] text-[#bfd1c2] hover:bg-[#1b2c25]'
                }`}
              >
                Обычный
              </button>
              <button
                type="button"
                data-testid="pause-mode-hardcore"
                onClick={() => {
                  if (!hardcoreMode) onToggleHardcore();
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  hardcoreMode
                    ? 'bg-[#b53e22] text-white'
                    : 'bg-[#121e19] text-[#bfd1c2] hover:bg-[#1b2c25]'
                }`}
              >
                Хардкор (+25% XP)
              </button>
            </div>
            <p className="text-[11px] text-[#9bb1a0] mt-1.5 leading-snug">
              {hardcoreMode
                ? 'Кнопка «Подсечь» скрыта. Следите за поплавком или вибрацией при подмотке (+25% XP, +15% цена).'
                : 'Стандартный режим с кнопкой «Подсечь» и колокольчиком при поклёвке.'}
            </p>
          </div>

          {/* Touch Sensitivity */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[#c5d6c8] mb-1">
              <label htmlFor="pause-sens-slider">Чувствительность сенсора</label>
              <span className="font-mono-num text-[#e8bc5c]">{sensPct}%</span>
            </div>
            <input
              id="pause-sens-slider"
              data-testid="pause-sensitivity-slider"
              type="range"
              min={25}
              max={160}
              step={5}
              value={sensPct}
              onChange={(e) => onChangeTouchSensitivity(Number(e.target.value) / 100)}
              className="w-full accent-[#d49a38] cursor-pointer"
            />
            <div className="grid grid-cols-3 gap-1.5 mt-1.5">
              {[
                { label: 'Плавно 45%', val: 0.45 },
                { label: 'Норма 65%', val: 0.65 },
                { label: 'Быстро 100%', val: 1.0 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => onChangeTouchSensitivity(preset.val)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    Math.abs(touchSensitivity - preset.val) < 0.04
                      ? 'bg-[#2a6b4e] text-white'
                      : 'bg-[#121e19] text-[#bfd1c2] hover:bg-[#1b2c25]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics / Thermal Eco Mode */}
          <div>
            <div className="text-xs font-semibold text-[#c5d6c8] mb-1.5">
              Графика и охлаждение телефона
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'eco', label: 'Эко' },
                  { id: 'balanced', label: 'Средняя' },
                  { id: 'high', label: 'Высокая' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`pause-graphics-${opt.id}`}
                  onClick={() => onChangeGraphicsQuality(opt.id)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    graphicsQuality === opt.id
                      ? 'bg-[#d49a38] text-[#111914]'
                      : 'bg-[#121e19] text-[#bfd1c2] hover:bg-[#1b2c25]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#9bb1a0] mt-1 leading-snug">
              {graphicsQuality === 'eco'
                ? 'Щадящий режим 30 FPS без тяжёлой постобработки — телефон почти не греется и дольше держит заряд.'
                : graphicsQuality === 'balanced'
                  ? 'Баланс чёткости и нагрузки на батарею (45 FPS, тени 1024px).'
                  : 'Максимальное качество сглаживания, свечения и теней (60 FPS).'}
            </p>
          </div>
        </div>

        {save && onCheckUpdates && onApplyUpdate && onRestoreSave && (
          <AppUpdatePanel
            save={save}
            status={updateStatus}
            needRefresh={updateNeedRefresh}
            isApplying={updateIsApplying}
            isNativeApp={updateIsNativeApp}
            remoteVersion={updateRemoteVersion}
            apkDownloadUrl={updateApkDownloadUrl}
            hasPersistentKeystore={updateHasPersistentKeystore}
            errorMessage={updateErrorMessage}
            lastCheckLabel={updateLastCheckLabel}
            onCheckUpdates={onCheckUpdates}
            onApplyUpdate={onApplyUpdate}
            onForceRefresh={onForceRefresh}
            onRestoreSave={onRestoreSave}
          />
        )}

        {isDevEdition && onOpenDevNotes && (
          <button
            type="button"
            data-testid="pause-dev-notes-btn"
            onClick={onOpenDevNotes}
            className="w-full mb-4 py-2.5 px-3.5 rounded-xl bg-[#2a2210] hover:bg-[#382d14] border border-[#e8bc5c]/45 text-[#f7d88a] text-xs font-bold flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Wrench className="w-3.5 h-3.5 text-[#f2b33d]" />
              <span>Заметки разработчика (DEV)</span>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#e8bc5c]/20 text-[#ffe29e] font-mono-num text-[11px]">
              {devNotesOpenCount}
            </span>
          </button>
        )}

        {/* Season, Weather & Time of Day Settings */}
        <div
          data-testid="pause-weather-time-section"
          className="space-y-3 mb-5 p-3.5 rounded-xl bg-[#0e1914]/90 border border-white/10"
        >
          <div className="text-xs font-bold uppercase tracking-wider text-[#e8bc5c]">
            Погода и время суток
          </div>

          <div>
            <div className="text-xs font-semibold text-[#c5d6c8] mb-1.5">Время года</div>
            <div className="grid grid-cols-4 gap-1.5">
              {SEASONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeSeason(s)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    weather.season === s
                      ? 'bg-[#d49a38] text-[#111914]'
                      : 'bg-[#121e19] text-[#bfd1c2] hover:bg-[#1b2c25]'
                  }`}
                >
                  {SEASON_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#c5d6c8] mb-1.5">Время суток</div>
            <div className="grid grid-cols-4 gap-1.5">
              {TIMES_OF_DAY.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onChangeTime(t)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    weather.timeOfDay === t
                      ? 'bg-[#d49a38] text-[#111914]'
                      : 'bg-[#121e19] text-[#bfd1c2] hover:bg-[#1b2c25]'
                  }`}
                >
                  {TIME_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          {onChangeBobberAmpuleMode && (
            <div className="pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-[#c5d6c8] mb-1.5">
                Светящиеся ампулы на поплавках
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'off', label: 'Выкл' },
                    { id: 'auto', label: 'Авто (ночь)' },
                    { id: 'on', label: 'Вкл' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`pause-ampule-${opt.id}`}
                    onClick={() => onChangeBobberAmpuleMode(opt.id)}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      bobberAmpuleMode === opt.id
                        ? opt.id === 'off'
                          ? 'bg-[#3b4a42] text-white'
                          : 'bg-[#5ec243] text-[#0c1a0a]'
                        : 'bg-[#121e19] text-[#bfd1c2] hover:bg-[#1b2c25]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#9bb1a0] mt-1.5 leading-snug">
                {bobberAmpuleMode === 'off'
                  ? 'Светлячок погашен — поплавок виден только по силуэту и бликам.'
                  : bobberAmpuleMode === 'on'
                    ? 'Светящаяся ампула горит всегда (удобно ночью, в туман и в дождь).'
                    : 'Ампула автоматически загорается в сумерках и ночью, при поклёвке мигает оранжевым.'}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Продолжить</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2.5 rounded-xl bg-[#182620] hover:bg-[#21342c] border border-white/10 text-[#dce6dd] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>На главный экран</span>
          </button>

          <button
            type="button"
            onClick={onResetSave}
            className="w-full py-2.5 rounded-xl bg-transparent hover:bg-[#3a1f1b] text-[#e09386] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Сбросить прогресс</span>
          </button>
        </div>
      </div>
    </div>
  );
}
