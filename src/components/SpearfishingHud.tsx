import { ArrowUpCircle, Crosshair, Wind } from 'lucide-react';
import { LookJoystick, MovementDpad } from './TouchControls';

interface SpearfishingHudProps {
  waterName: string;
  oxygenPct: number;
  depthM: number;
  targetName: string | null;
  lastMessage: string | null;
  caughtCount: number;
  onShoot: () => void;
  onSurface: () => void;
  onMoveInput: (x: number, y: number) => void;
  onLookInput: (lx: number, ly: number) => void;
}

export function SpearfishingHud({
  waterName,
  oxygenPct,
  depthM,
  targetName,
  lastMessage,
  caughtCount,
  onShoot,
  onSurface,
  onMoveInput,
  onLookInput,
}: SpearfishingHudProps) {
  const lowO2 = oxygenPct < 28;

  return (
    <div
      data-testid="spearfishing-hud"
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between hud-safe-inset overflow-hidden"
    >
      {/* Top Status */}
      <div className="flex items-start justify-between gap-2">
        <div className="hud-panel rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 pointer-events-auto max-w-sm w-full">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-display text-sm sm:text-base font-bold text-[#e6f7f5] truncate">
              Подводная охота · {waterName}
            </span>
            <span className="font-mono-num text-xs font-bold text-[#7ad9e8] shrink-0">
              {depthM.toFixed(1)} м
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Wind className={`w-4 h-4 shrink-0 ${lowO2 ? 'text-[#ff7654] animate-pulse' : 'text-[#6bd7ea]'}`} />
            <div className="flex-1 h-2 bg-black/55 rounded-full overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${Math.max(0, Math.min(100, oxygenPct))}%`,
                  backgroundColor: lowO2 ? '#ef5236' : oxygenPct < 55 ? '#e6b84c' : '#43c9e0',
                }}
              />
            </div>
            <span className="font-mono-num text-[11px] font-bold text-[#d2f0f5] w-10 text-right">
              {Math.round(oxygenPct)}%
            </span>
          </div>
          <div className="text-[11px] text-[#9ec8d1] mt-1 font-mono-num">
            Добыто за нырок: {caughtCount}
          </div>
        </div>

        <button
          type="button"
          data-testid="spearfishing-exit"
          onClick={onSurface}
          className="hud-panel pointer-events-auto hover:border-[#6bd7ea]/70 px-3 py-2 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#e6f7f5] cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowUpCircle className="w-4 h-4 text-[#6bd7ea]" />
          <span>Всплыть</span>
        </button>
      </div>

      {/* Center Reticle */}
      <div className="flex-1 flex flex-col items-center justify-center relative">
        <div
          className={`w-12 h-12 rounded-full border-2 flex items-center justify-center transition-colors ${
            targetName ? 'border-[#ffcf54] bg-[#ffcf54]/10' : 'border-[#7ad9e8]/70'
          }`}
        >
          <Crosshair className={`w-5 h-5 ${targetName ? 'text-[#ffcf54]' : 'text-[#b5eef7]'}`} />
        </div>
        {targetName && (
          <div className="mt-2 px-3 py-1 rounded-lg bg-black/65 border border-[#ffcf54]/55 text-xs font-bold text-[#ffe08a]">
            В прицеле: {targetName}
          </div>
        )}
        {lastMessage && (
          <div className="mt-2 px-3.5 py-1.5 rounded-xl hud-panel-warm text-xs sm:text-sm font-semibold text-[#f8e7c4]">
            {lastMessage}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="flex items-end justify-between gap-2">
        <div className="pointer-events-auto">
          <MovementDpad onMoveChange={onMoveInput} />
        </div>

        <div className="flex items-end gap-2 sm:gap-3 pointer-events-auto">
          <button
            type="button"
            data-testid="spearfishing-shoot"
            onClick={onShoot}
            className="touch-none select-none h-12 sm:h-14 px-5 sm:px-6 rounded-2xl bg-[#d49a38] hover:bg-[#e5aa46] active:scale-95 text-[#111914] font-display text-sm sm:text-lg font-bold shadow-2xl border border-[#ffe29e]/70 cursor-pointer flex items-center gap-2"
          >
            <Crosshair className="w-5 h-5" />
            <span>Выстрел!</span>
          </button>
          <LookJoystick onLookChange={onLookInput} />
        </div>
      </div>
    </div>
  );
}
