import { useCallback, useEffect, useRef, useState } from 'react';
import { computeDpadVector, computeJoystickVector } from '../game/engine3d/characterControls';

interface MovementDpadProps {
  disabled?: boolean;
  onMoveChange: (moveX: number, moveY: number) => void;
}

type DirectionKey = 'up' | 'down' | 'left' | 'right';

/**
 * Tactile sculpted cross (крестик) for pure character movement (forward, back, strafe left/right).
 * Supports multi-touch pointer capture, finger-slide across arms, and accessible buttons.
 */
export function MovementDpad({ disabled = false, onMoveChange }: MovementDpadProps) {
  const [activeDir, setActiveDir] = useState<Record<DirectionKey, boolean>>({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const onMoveRef = useRef(onMoveChange);
  onMoveRef.current = onMoveChange;

  const emitDirs = useCallback((next: Record<DirectionKey, boolean>) => {
    setActiveDir(next);
    const vec = computeDpadVector(next.up, next.down, next.left, next.right);
    onMoveRef.current(vec.moveX, vec.moveY);
  }, []);

  const clearDirs = useCallback(() => {
    activePointerRef.current = null;
    emitDirs({ up: false, down: false, left: false, right: false });
  }, [emitDirs]);

  // Clear stuck movement if disabled changes or window loses focus
  useEffect(() => {
    if (disabled) clearDirs();
  }, [disabled, clearDirs]);

  useEffect(() => {
    const onBlur = () => clearDirs();
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [clearDirs]);

  const resolveFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dead = rect.width * 0.12;
      if (Math.hypot(dx, dy) < dead) {
        emitDirs({ up: false, down: false, left: false, right: false });
        return;
      }
      // Allow crisp cardinal & smooth diagonal movement when thumb slides across cross
      const nx = dx / (rect.width * 0.5);
      const ny = dy / (rect.height * 0.5);
      const up = ny < -0.28;
      const down = ny > 0.28;
      const left = nx < -0.28;
      const right = nx > 0.28;
      emitDirs({ up, down, left, right });
    },
    [emitDirs],
  );

  const handleArmDown = (dir: DirectionKey) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    activePointerRef.current = e.pointerId;
    try {
      containerRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active capture
    }
    emitDirs({
      up: dir === 'up',
      down: dir === 'down',
      left: dir === 'left',
      right: dir === 'right',
    });
  };

  const handleContainerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || activePointerRef.current !== e.pointerId) return;
    e.preventDefault();
    resolveFromPoint(e.clientX, e.clientY);
  };

  const handleContainerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    try {
      containerRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
    clearDirs();
  };

  const armBase =
    'flex items-center justify-center transition-colors select-none touch-none cursor-pointer border border-[#c8dac9]/22 shadow-md';
  const armIdle = 'bg-[#101c16]/90 text-[#e4efe6] hover:bg-[#192b22]/95';
  const armActive = 'bg-[#d49a38] text-[#111914] border-[#ffe3a6] shadow-[0_0_14px_rgba(212,154,56,0.45)]';

  return (
    <div className="flex flex-col items-center gap-0.5 sm:gap-1 select-none touch-none">
      <div
        aria-hidden="true"
        className="hud-compact-hide-label pointer-events-none text-[10px] font-semibold tracking-wider uppercase text-[#d5e3d6] hud-text-shadow whitespace-nowrap"
      >
        Ход
      </div>

      <div
        ref={containerRef}
        data-testid="movement-dpad"
        role="group"
        aria-label="Крестик движения персонажа"
        onPointerMove={handleContainerPointerMove}
        onPointerUp={handleContainerPointerUp}
        onPointerCancel={handleContainerPointerUp}
        className={`hud-compact-dpad relative w-[104px] h-[104px] sm:w-[134px] sm:h-[134px] select-none touch-none ${
          disabled ? 'opacity-45 pointer-events-none' : ''
        }`}
      >
        {/* Subtle circular shadow halo grounding the cross */}
        <div
          aria-hidden="true"
          className="absolute inset-1 rounded-full bg-[#09120e]/55 border border-white/10 pointer-events-none"
        />

        {/* Sculpted 3x3 Cross Silhouette (Крестик) */}
        <div className="relative z-10 grid grid-cols-3 grid-rows-3 w-full h-full">
          {/* Top Row: Forward */}
          <div />
          <button
            type="button"
            tabIndex={-1}
            aria-label="Идти вперёд"
            onPointerDown={handleArmDown('up')}
            onPointerUp={clearDirs}
            onPointerCancel={clearDirs}
            className={`${armBase} rounded-t-xl border-b-0 ${activeDir.up ? armActive : armIdle}`}
          >
            <svg viewBox="0 0 16 16" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M8 3.2L13 10.6H3L8 3.2Z" />
            </svg>
          </button>
          <div />

          {/* Middle Row: Strafe Left + Center Pivot + Strafe Right */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Идти влево"
            onPointerDown={handleArmDown('left')}
            onPointerUp={clearDirs}
            onPointerCancel={clearDirs}
            className={`${armBase} rounded-l-xl border-r-0 ${activeDir.left ? armActive : armIdle}`}
          >
            <svg viewBox="0 0 16 16" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M3.2 8L10.6 3V13L3.2 8Z" />
            </svg>
          </button>

          {/* Center Pivot Hub */}
          <div
            aria-hidden="true"
            className="bg-[#0e1914]/95 border border-[#c8dac9]/15 flex items-center justify-center"
          >
            <div className="w-3.5 h-3.5 rounded-full bg-[#1d2e25] border border-[#d4a853]/35 shadow-inner" />
          </div>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Идти вправо"
            onPointerDown={handleArmDown('right')}
            onPointerUp={clearDirs}
            onPointerCancel={clearDirs}
            className={`${armBase} rounded-r-xl border-l-0 ${activeDir.right ? armActive : armIdle}`}
          >
            <svg viewBox="0 0 16 16" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M12.8 8L5.4 3V13L12.8 8Z" />
            </svg>
          </button>

          {/* Bottom Row: Backward */}
          <div />
          <button
            type="button"
            tabIndex={-1}
            aria-label="Идти назад"
            onPointerDown={handleArmDown('down')}
            onPointerUp={clearDirs}
            onPointerCancel={clearDirs}
            className={`${armBase} rounded-b-xl border-t-0 ${activeDir.down ? armActive : armIdle}`}
          >
            <svg viewBox="0 0 16 16" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M8 12.8L3 5.4H13L8 12.8Z" />
            </svg>
          </button>
          <div />
        </div>
      </div>
    </div>
  );
}

interface LookJoystickProps {
  onLookChange: (lookX: number, lookY: number) => void;
}

/**
 * Analog 360° + Pitch Virtual Joystick for rotating the character and camera in 3D space.
 * Supports simultaneous multi-touch alongside the left movement cross.
 */
export function LookJoystick({ onLookChange }: LookJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onLookRef = useRef(onLookChange);
  onLookRef.current = onLookChange;

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [engaged, setEngaged] = useState(false);

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    setEngaged(false);
    setKnobOffset({ x: 0, y: 0 });
    onLookRef.current(0, 0);
  }, []);

  useEffect(() => {
    const onBlur = () => resetStick();
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [resetStick]);

  const updateFromPointer = useCallback((clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.34;
    const out = computeJoystickVector(clientX - cx, clientY - cy, maxRadius, 0.12);
    setKnobOffset({ x: out.knobX, y: out.knobY });
    onLookRef.current(out.x, out.y);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    setEngaged(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events
    }
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
    resetStick();
  };

  return (
    <div className="flex flex-col items-center gap-0.5 sm:gap-1 select-none touch-none">
      <div
        aria-hidden="true"
        className="hud-compact-hide-label pointer-events-none text-[10px] font-semibold tracking-wider uppercase text-[#d5e3d6] hud-text-shadow whitespace-nowrap"
      >
        Обзор 360°
      </div>

      <div
        ref={baseRef}
        data-testid="look-joystick"
        role="slider"
        aria-label="Джойстик вращения персонажа в пространстве"
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={Math.round(knobOffset.x)}
        tabIndex={-1}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`hud-compact-joystick relative w-[104px] h-[104px] sm:w-[134px] sm:h-[134px] rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none transition-colors ${
          engaged
            ? 'bg-[#122019]/92 border-2 border-[#d4a853]/75 shadow-[0_0_24px_rgba(212,168,83,0.28)]'
            : 'bg-[#0e1914]/86 border border-[#c8dac9]/25 shadow-[0_8px_22px_rgba(0,0,0,0.48)]'
        }`}
      >
        {/* Inner orbital guide ring & cardinal 3D rotation tick marks */}
        <svg
          viewBox="0 0 120 120"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx="60"
            cy="60"
            r="42"
            fill="none"
            stroke="rgba(212, 168, 83, 0.24)"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />
          <circle
            cx="60"
            cy="60"
            r="16"
            fill="none"
            stroke="rgba(200, 218, 201, 0.16)"
            strokeWidth="1"
          />
          {/* Subtle 4-way orbital arrows */}
          <path d="M60 11L63.5 17H56.5L60 11Z" fill="rgba(212, 168, 83, 0.65)" />
          <path d="M60 109L56.5 103H63.5L60 109Z" fill="rgba(212, 168, 83, 0.65)" />
          <path d="M11 60L17 56.5V63.5L11 60Z" fill="rgba(212, 168, 83, 0.65)" />
          <path d="M109 60L103 63.5V56.5L109 60Z" fill="rgba(212, 168, 83, 0.65)" />
        </svg>

        {/* Draggable Thumbstick Knob */}
        <div
          data-testid="look-joystick-knob"
          style={{
            transform: `translate3d(${knobOffset.x.toFixed(1)}px, ${knobOffset.y.toFixed(1)}px, 0)`,
          }}
          className={`hud-compact-knob w-10 h-10 sm:w-14 sm:h-14 rounded-full pointer-events-none flex items-center justify-center transition-shadow ${
            engaged
              ? 'bg-[#d49a38] border-2 border-[#fff0c4] text-[#111914] shadow-[0_4px_16px_rgba(212,154,56,0.55)]'
              : 'bg-[#1f3429] border-2 border-[#d4a853]/65 text-[#f0d38c] shadow-[0_4px_14px_rgba(0,0,0,0.55)]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
