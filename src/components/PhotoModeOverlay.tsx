import { useState } from 'react';
import { Camera, Check, Eye, X } from 'lucide-react';
import type { CameraMode } from '../game/types';

interface PhotoModeOverlayProps {
  waterName: string;
  cameraMode: CameraMode;
  focusM: number;
  blurStrength: number; // 0..100
  onChangeFocus: (focusM: number) => void;
  onChangeBlur: (blurStrength: number) => void;
  onToggleCamera: () => void;
  onCapture: () => void;
  onExit: () => void;
}

export function PhotoModeOverlay({
  waterName,
  cameraMode,
  focusM,
  blurStrength,
  onChangeFocus,
  onChangeBlur,
  onToggleCamera,
  onCapture,
  onExit,
}: PhotoModeOverlayProps) {
  const [savedFlash, setSavedFlash] = useState(false);

  const handleSnap = () => {
    onCapture();
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1800);
  };

  return (
    <div
      data-testid="photo-mode-overlay"
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between hud-safe-inset overflow-hidden"
    >
      {/* Subtle Top Corner Label + Exit Button (Unobstructed Center Viewport) */}
      <div className="flex items-start justify-between gap-2">
        <div className="hud-panel rounded-xl px-3 py-1.5 text-xs text-[#e6efe7] pointer-events-auto">
          <span className="font-display font-semibold text-[#e8be66] mr-2">ФОТОРЕЖИМ</span>
          <span className="text-[#c5d6c7]">{waterName}</span>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onToggleCamera}
            aria-label={cameraMode === 'first_person' ? 'Переключить на 3-е лицо' : 'Переключить на 1-е лицо'}
            className="hud-panel hover:border-[#d4a853]/60 px-2.5 h-9 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#edf4ee] cursor-pointer"
          >
            <Eye className="w-4 h-4 text-[#d4a853]" />
            <span>{cameraMode === 'first_person' ? '1-е' : '3-е'}</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            aria-label="Выйти из фоторежима"
            className="hud-panel hover:border-[#e6694a]/70 px-3 h-9 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#f3f7f2] cursor-pointer"
          >
            <X className="w-4 h-4 text-[#f08b6f]" />
            <span>Выйти</span>
          </button>
        </div>
      </div>

      {/* Compact Unified Bottom Photo Dock */}
      <div className="flex justify-center">
        <div className="hud-panel-warm pointer-events-auto rounded-2xl px-4 py-3 w-[min(640px,95vw)] flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 grid grid-cols-2 gap-3 text-xs text-[#d6e2d7]">
            <div>
              <label htmlFor="photo-focus" className="flex justify-between mb-1">
                <span>Фокус</span>
                <span className="font-mono-num text-[#e6be6c]">{focusM.toFixed(0)} м</span>
              </label>
              <input
                id="photo-focus"
                type="range"
                min={2}
                max={42}
                step={1}
                value={focusM}
                onChange={(e) => onChangeFocus(Number(e.target.value))}
                className="w-full accent-[#d4a853] cursor-pointer"
              />
            </div>

            <div>
              <label htmlFor="photo-blur" className="flex justify-between mb-1">
                <span>Размытие (Боке)</span>
                <span className="font-mono-num text-[#e6be6c]">{blurStrength}%</span>
              </label>
              <input
                id="photo-blur"
                type="range"
                min={0}
                max={100}
                step={5}
                value={blurStrength}
                onChange={(e) => onChangeBlur(Number(e.target.value))}
                className="w-full accent-[#d4a853] cursor-pointer"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSnap}
            aria-label="Сделать снимок"
            className="bg-[#d4a03a] hover:bg-[#e5b048] text-[#111914] font-display font-bold text-sm px-4 h-11 rounded-xl flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-transform active:scale-95"
          >
            {savedFlash ? (
              <>
                <Check className="w-4 h-4" />
                <span>Сохранено!</span>
              </>
            ) : (
              <>
                <Camera className="w-4 h-4" />
                <span>Сделать снимок</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
