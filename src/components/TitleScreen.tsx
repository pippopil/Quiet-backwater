import { Compass, Play, RotateCcw } from 'lucide-react';
import { SEASON_LABELS } from '../game/fishingEngine';
import type { PlayerSaveState } from '../game/types';

interface TitleScreenProps {
  save: PlayerSaveState;
  hasExistingSave: boolean;
  onStart: () => void;
  onResetSave: () => void;
}

const APP_ICON_URL = '/src/assets/images/app_icon_1796843962816.jpg';

export function TitleScreen({ save, hasExistingSave, onStart, onResetSave }: TitleScreenProps) {
  const caughtSpeciesCount = Object.keys(save.diary).length;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between gap-4 hud-safe-inset p-4 sm:p-8 overflow-y-auto pointer-events-none">
      {/* Subtle left-side scrim over 3D world so typography is razor-sharp while keeping the lake vista clear */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(105deg, rgba(9, 16, 13, 0.84) 0%, rgba(9, 16, 13, 0.48) 44%, rgba(9, 16, 13, 0.08) 78%, rgba(9, 16, 13, 0.25) 100%)',
        }}
      />

      {/* Top Left Brand Emblem + Title Lockup */}
      <div className="relative z-10 max-w-xl mt-1 sm:mt-6 pointer-events-auto">
        <div className="flex items-center gap-3.5 sm:gap-4 mb-3 sm:mb-5">
          <img
            src={APP_ICON_URL}
            alt="Иконка игры Тихая Заводь 3D"
            referrerPolicy="no-referrer"
            className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#d4a853]/60 shadow-2xl shrink-0"
          />
          <div>
            <div className="text-[11px] sm:text-sm tracking-[0.2em] text-[#d4a853] font-semibold uppercase">
              Симулятор рыбака 3D
            </div>
            <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#f4f7f2] leading-none mt-1 hud-text-shadow">
              ТИХАЯ ЗАВОДЬ
            </h1>
          </div>
        </div>

        {/* Custom inline SVG divider ornament (fishing hook + wave motif) */}
        <svg viewBox="0 0 320 18" className="w-56 sm:w-80 h-3.5 sm:h-4 mb-3 sm:mb-4 opacity-80" aria-hidden="true">
          <path
            d="M 2 9 Q 36 3 70 9 T 138 9"
            stroke="#d4a853"
            strokeWidth="1.5"
            fill="none"
          />
          <circle cx="156" cy="9" r="3" fill="#d4a853" />
          <path
            d="M 174 9 Q 208 15 242 9 T 316 9"
            stroke="#d4a853"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>

        <p className="text-xs sm:text-base text-[#d5dfd6] leading-relaxed max-w-md mb-4 sm:mb-6 hud-text-shadow">
          Десять живых водоёмов от деревенского пруда до заполярного фьорда. Зарабатывайте,
          мешайте прикормку, пересаживайтесь на внедорожник, болотоход и СВП, и ставьте рекорды в дневнике.
        </p>

        {/* Saved career summary line (clean unboxed metadata) */}
        {hasExistingSave && save.totalFishCaught > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#c7d6c9] mb-4 sm:mb-6 font-mono-num">
            <span>Уровень {save.level}</span>
            <span aria-hidden="true">·</span>
            <span>{save.money.toLocaleString('ru-RU')} ₽</span>
            <span aria-hidden="true">·</span>
            <span>Видов в дневнике: {caughtSpeciesCount}/20</span>
            <span aria-hidden="true">·</span>
            <span>{SEASON_LABELS[save.weather.season]}</span>
          </div>
        )}

        {/* Primary Action CTAs */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="flex items-center gap-2.5 sm:gap-3 px-6 sm:px-7 py-3 sm:py-3.5 rounded-xl bg-[#d49a38] hover:bg-[#e3aa47] active:scale-[0.98] text-[#111914] font-bold text-sm sm:text-lg shadow-xl transition-transform cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
            <span>{hasExistingSave && save.totalFishCaught > 0 ? 'Продолжить рыбалку' : 'Начать рыбалку'}</span>
          </button>

          {hasExistingSave && (
            <button
              type="button"
              onClick={onResetSave}
              className="flex items-center gap-2 px-4 py-3 sm:py-3.5 rounded-xl hud-panel text-[#cfdcd1] hover:text-white hover:border-[#d49a38]/50 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Новая игра</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Safe-Margin Control Hint Line */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 text-[11px] sm:text-xs text-[#b8c7ba] hud-text-shadow shrink-0">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#d4a853] shrink-0" />
          <span>Крестик / WASD — движение · Джойстик / Стрелки — обзор 360° · Пробел — заброс · V — 1-е / 3-е лицо</span>
        </div>
        <div className="hidden lg:block text-[#9db0a0]">
          Enter или Пробел для старта
        </div>
      </div>
    </div>
  );
}
