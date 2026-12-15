import { Home, Play, RotateCcw } from 'lucide-react';
import { SEASONS, SEASON_LABELS, TIMES_OF_DAY, TIME_LABELS } from '../game/fishingEngine';
import type { Season, TimeOfDay, WeatherState } from '../game/types';

interface PauseModalProps {
  weather: WeatherState;
  onResume: () => void;
  onChangeSeason: (season: Season) => void;
  onChangeTime: (time: TimeOfDay) => void;
  onReturnTitle: () => void;
  onResetSave: () => void;
}

export function PauseModal({
  weather,
  onResume,
  onChangeSeason,
  onChangeTime,
  onReturnTitle,
  onResetSave,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/65">
      <div className="hud-panel-warm rounded-2xl max-w-md w-full p-6 text-[#edf3ee]">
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
