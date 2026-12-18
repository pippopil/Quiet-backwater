import { Home, Play, RotateCcw } from 'lucide-react';
import { SEASONS, SEASON_LABELS, TIMES_OF_DAY, TIME_LABELS } from '../game/fishingEngine';
import type { Season, TimeOfDay, WeatherState } from '../game/types';

interface PauseModalProps {
  weather: WeatherState;
  hardcoreMode: boolean;
  touchSensitivity: number;
  onChangeTouchSensitivity: (val: number) => void;
  onToggleHardcore: () => void;
  onResume: () => void;
  onChangeSeason: (season: Season) => void;
  onChangeTime: (time: TimeOfDay) => void;
  onReturnTitle: () => void;
  onResetSave: () => void;
}

export function PauseModal({
  weather,
  hardcoreMode,
  touchSensitivity,
  onChangeTouchSensitivity,
  onToggleHardcore,
  onResume,
  onChangeSeason,
  onChangeTime,
  onReturnTitle,
  onResetSave,
}: PauseModalProps) {
  const sensPct = Math.round(touchSensitivity * 100);
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-black/65">
      <div className="hud-panel-warm rounded-2xl max-w-md w-full max-h-[calc(100dvh-24px)] overflow-y-auto custom-scroll p-5 sm:p-6 text-[#edf3ee]">
        <h2 className="font-display text-2xl font-bold tracking-wide text-[#f7faf7] mb-1">
          Пауза
        </h2>
        <p className="text-xs text-[#a5b9a8] mb-5">
          День {weather.dayNumber} · Давление {weather.pressureMmHg} мм рт. ст.
        </p>

        {/* Season & Time of Day Selector */}
        <div className="space-y-4 mb-6">
          <div>
            <div className="text-xs font-semibold text-[#c5d6c8] mb-2">Время года</div>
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
            <div className="text-xs font-semibold text-[#c5d6c8] mb-2">Время суток</div>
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

          <div>
            <div className="text-xs font-semibold text-[#c5d6c8] mb-2">Режим ловли</div>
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
                ? 'Кнопка «Подсечь» и подсказки отключены. Следите за движениями поплавка, а на спиннинге реагируйте на вибрацию при подмотке (подсечка: касание экрана или повторная подмотка). +25% XP и +15% к цене улова.'
                : 'Стандартный режим с отдельной кнопкой «Подсечь» и звуковым колокольчиком при поклёвке.'}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[#c5d6c8] mb-1.5">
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
                { label: 'Комфорт 65%', val: 0.65 },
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
