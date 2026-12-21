import { useEffect, useRef, useState } from 'react';
import { RotateCw, Snowflake, X } from 'lucide-react';
import { AUGER_DIAMETER_SPECS, getAugerDiameterSpec } from '../game/iceFishing';
import type { AugerDiameterMm } from '../game/types';

interface IceDrillModalProps {
  visible: boolean;
  augerName: string;
  progress: number; // 0..1
  depthCm: number;
  thicknessCm: number;
  isHolding: boolean;
  selectedDiameterMm?: AugerDiameterMm;
  onSelectDiameter?: (diameterMm: AugerDiameterMm) => void;
  onHoldChange: (holding: boolean) => void;
  onCrankDelta: (absRadians: number) => void;
  onClose: () => void;
}

export function IceDrillModal({
  visible,
  augerName,
  progress,
  depthCm,
  thicknessCm,
  isHolding,
  selectedDiameterMm = 130,
  onSelectDiameter,
  onHoldChange,
  onCrankDelta,
  onClose,
}: IceDrillModalProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const lastAngleRef = useRef<number | null>(null);
  const [wheelDeg, setWheelDeg] = useState(0);

  useEffect(() => {
    if (!visible) {
      onHoldChange(false);
      lastAngleRef.current = null;
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        onHoldChange(true);
      } else if (e.code === 'Escape') {
        onClose();
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        onHoldChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [visible, onHoldChange, onClose]);

  useEffect(() => {
    if (!isHolding || !visible) return;
    let raf = 0;
    let last = performance.now();
    const spin = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      setWheelDeg((d) => (d + dt * 360) % 360);
      raf = requestAnimationFrame(spin);
    };
    raf = requestAnimationFrame(spin);
    return () => cancelAnimationFrame(raf);
  }, [isHolding, visible]);

  if (!visible) return null;

  const pct = Math.min(100, Math.round(progress * 100));
  const diaSpec = getAugerDiameterSpec(selectedDiameterMm);

  const getPointerAngle = (clientX: number, clientY: number): number | null => {
    const el = wheelRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx);
  };

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    lastAngleRef.current = getPointerAngle(e.clientX, e.clientY);
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastAngleRef.current === null) return;
    const nextAngle = getPointerAngle(e.clientX, e.clientY);
    if (nextAngle === null) return;
    let diff = nextAngle - lastAngleRef.current;
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    lastAngleRef.current = nextAngle;
    const absRad = Math.abs(diff);
    if (absRad > 0.015 && absRad < 1.2) {
      setWheelDeg((d) => (d + (diff * 180) / Math.PI) % 360);
      onCrankDelta(absRad);
    }
  };

  const handleWheelUp = () => {
    lastAngleRef.current = null;
  };

  return (
    <div
      data-testid="ice-drill-modal"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,430px)] hud-panel-warm rounded-2xl p-3.5 sm:p-4 text-[#edf3ee] shadow-2xl border border-[#8fd1f0]/45"
    >
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#e6f5fd]">
            <Snowflake className="w-4 h-4 text-[#7fd2f5]" />
            <span>Бурение лунки</span>
          </div>
          <div className="text-[11px] text-[#9eb9c9]">{augerName}</div>
        </div>
        <button
          type="button"
          data-testid="ice-drill-close-btn"
          onClick={onClose}
          className="px-2.5 py-1 rounded-lg bg-[#16272e] hover:bg-[#1f3640] border border-white/10 text-[11px] font-semibold text-[#c5dce8] flex items-center gap-1 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>Отложить</span>
        </button>
      </div>

      {/* Auger diameter selector */}
      {onSelectDiameter && (
        <div className="mb-2.5">
          <div className="flex items-center justify-between text-[10.5px] mb-1">
            <span className="text-[#bad4e3]">Диаметр шнека</span>
            <span className="text-[#9be0ff] font-mono-num">
              До {diaSpec.maxFishWeightKg.toFixed(1)} кг · {diaSpec.hint}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {AUGER_DIAMETER_SPECS.map((spec) => {
              const active = spec.diameterMm === selectedDiameterMm;
              return (
                <button
                  key={spec.diameterMm}
                  type="button"
                  disabled={progress > 0.02}
                  data-testid={`auger-diameter-${spec.diameterMm}`}
                  onClick={() => onSelectDiameter(spec.diameterMm)}
                  className={`py-1 px-1 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-[#2277a0] border-[#9be0ff]/75 text-white'
                      : 'bg-[#0b1f29] border-white/10 text-[#a5c6d6] hover:bg-[#133140]'
                  }`}
                >
                  {spec.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Visual ice layer cross-section + depth readout */}
      <div className="mb-3">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-[#bad4e3]">Толщина льда</span>
          <span
            data-testid="ice-drill-depth-readout"
            className="font-mono-num font-bold text-[#9be0ff]"
          >
            {depthCm} / {thicknessCm} см · {pct}%
          </span>
        </div>
        <div className="relative h-8 rounded-lg border border-white/15 overflow-hidden bg-gradient-to-b from-[#e4f5fc] via-[#67b8dc] via-70% to-[#0b2a3b]">
          {/* Snow crust top sheen */}
          <div className="absolute inset-x-0 top-0 h-1.5 bg-white/75" />
          {/* Dark water underneath indicator */}
          <div className="absolute inset-x-0 bottom-0 h-2 bg-[#072030]/85 flex items-center justify-end pr-1.5">
            <span className="text-[7.5px] font-mono-num text-[#74bce0]/85 uppercase">вода</span>
          </div>
          {/* Drilled channel cutout */}
          <div
            className="absolute top-0 left-1/2 -translate-x-1/2 bg-[#091820]/90 border-x border-[#9be0ff]/55 transition-[height] duration-75"
            style={{
              width: `${Math.max(16, Math.round((selectedDiameterMm / 180) * 34))}px`,
              height: `${pct}%`,
            }}
          />
          <div
            className="absolute bottom-0 left-0 h-1 bg-gradient-to-r from-[#2c8cb8] via-[#7cd4f5] to-[#d9f5ff] transition-[width] duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Controls: Interactive Crank Wheel + Hold-to-Drill button */}
      <div className="flex items-center gap-3.5">
        <div
          ref={wheelRef}
          data-testid="ice-drill-wheel"
          onPointerDown={handleWheelDown}
          onPointerMove={handleWheelMove}
          onPointerUp={handleWheelUp}
          onPointerCancel={handleWheelUp}
          className="relative w-24 h-24 shrink-0 rounded-full bg-[#0b1f29] border-2 border-[#6cc4ec]/65 shadow-inner flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing"
          title="Вращайте рукоять ледобура по кругу"
        >
          <div
            className="w-full h-full relative rounded-full"
            style={{ transform: `rotate(${wheelDeg}deg)` }}
          >
            <div className="absolute top-1/2 left-3 right-3 h-2 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#286d91] via-[#8fd2f0] to-[#286d91]" />
            <div className="absolute top-1/2 left-1/2 w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1a3c4d] border-2 border-[#c2ebff]" />
            <div className="absolute top-1/2 right-2 w-6 h-6 -translate-y-1/2 rounded-full bg-[#e66824] border-2 border-[#ffd4bd] shadow-md" />
            <div className="absolute top-1/2 left-2 w-5 h-5 -translate-y-1/2 rounded-full bg-[#e66824]/90 border border-[#ffd4bd]" />
          </div>
          <RotateCw className="w-3.5 h-3.5 text-[#a9e1fa]/60 absolute top-1.5 left-1/2 -translate-x-1/2 pointer-events-none" />
        </div>

        <div className="flex-1 flex flex-col gap-2">
          <button
            type="button"
            data-testid="ice-drill-hold-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              onHoldChange(true);
            }}
            onPointerUp={() => onHoldChange(false)}
            onPointerLeave={() => onHoldChange(false)}
            onPointerCancel={() => onHoldChange(false)}
            className={`w-full py-3.5 px-3 rounded-xl font-bold text-sm select-none touch-none cursor-pointer transition-colors ${
              isHolding
                ? 'bg-[#5bbce6] text-[#08202c] shadow-lg'
                : 'bg-[#1f6a8f] hover:bg-[#2a81ad] text-white border border-[#8fd1f0]/40'
            }`}
          >
            {isHolding ? 'Бурим лёд...' : 'Удерживать: бурить'}
          </button>
          <p className="text-[10.5px] text-[#9bb8c7] leading-tight">
            Вращайте колесо слева, удерживайте кнопку или клавишу <span className="font-mono-num text-[#d8f0fc]">Пробел</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
