import { Eye, Flag, Gauge, Navigation, Volume2, VolumeX } from 'lucide-react';
import { VEHICLE_BY_ID } from '../game/data/catalog';
import type { DrivingTelemetry } from '../game/engine3d/FishingWorld3D';
import type { CameraMode, DrivingDestination, TerrainType, VehicleClass } from '../game/types';

interface DrivingHudProps {
  destination: DrivingDestination;
  vehicleClass: VehicleClass;
  telemetry: DrivingTelemetry;
  cameraMode: CameraMode;
  muted: boolean;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onDriveInput: (patch: { steer?: number; throttle?: number; brake?: number }) => void;
  onInstantArrive: () => void;
  onCancelTrip: () => void;
}

const TERRAIN_NAMES: Record<TerrainType, string> = {
  asphalt: 'Асфальт и просёлок',
  dirt: 'Лесная грунтовка',
  mud: 'Разбитая грязевая колея',
  swamp: 'Таёжное болото и топь',
  ice_water: 'Водные раскаты / лёд',
};

export function DrivingHud({
  destination,
  vehicleClass,
  telemetry,
  cameraMode,
  muted,
  onToggleCamera,
  onToggleMute,
  onDriveInput,
  onInstantArrive,
  onCancelTrip,
}: DrivingHudProps) {
  const vehicle = VEHICLE_BY_ID[vehicleClass];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-5">
      {/* Top Driving Telemetry Bar */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="hud-panel rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 pointer-events-auto w-full sm:max-w-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-[#d4a853] font-semibold truncate">
              <Navigation className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{destination.title}</span>
            </div>
            <span className="text-[11px] font-mono-num text-[#e6be6c] shrink-0">
              {telemetry.distanceRemainingM} м
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#c7d6c9] mt-0.5 truncate">
            <span className="truncate">{vehicle.name}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate text-[#9eb4a2]">{TERRAIN_NAMES[destination.terrain]}</span>
          </div>
          <div className="mt-1.5 h-1.5 bg-black/50 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#d49a38]"
              style={{ width: `${Math.round(telemetry.progress * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={onInstantArrive}
            className="hud-panel-warm hover:border-[#e6be6c] px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#f5d58e] cursor-pointer whitespace-nowrap"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Прибыть</span>
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            aria-label="Сменить вид камеры в транспорте"
            className="hud-panel hover:border-[#d4a853]/60 px-2.5 h-9 sm:h-10 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#edf4ee] cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-[#d4a853]" />
            <span>{cameraMode === 'first_person' ? 'Кабина' : 'Сзади'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className="hud-panel w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onCancelTrip}
            className="hud-panel hover:border-white/40 px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl text-xs font-semibold text-[#cfdcd1] cursor-pointer whitespace-nowrap"
          >
            Назад
          </button>
        </div>
      </div>

      {/* Bottom Driving Controls (Mobile Touch + Keyboard WASD/Arrows) */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        {/* Left / Right Steering Pads */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 pointer-events-auto shrink-0">
          <button
            type="button"
            aria-label="Повернуть налево"
            onPointerDown={() => onDriveInput({ steer: -1 })}
            onPointerUp={() => onDriveInput({ steer: 0 })}
            onPointerLeave={() => onDriveInput({ steer: 0 })}
            className="hud-panel active:bg-[#d49a38] active:text-[#111914] w-13 h-13 sm:w-16 sm:h-16 rounded-2xl text-xl sm:text-2xl font-bold flex items-center justify-center cursor-pointer"
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Повернуть направо"
            onPointerDown={() => onDriveInput({ steer: 1 })}
            onPointerUp={() => onDriveInput({ steer: 0 })}
            onPointerLeave={() => onDriveInput({ steer: 0 })}
            className="hud-panel active:bg-[#d49a38] active:text-[#111914] w-13 h-13 sm:w-16 sm:h-16 rounded-2xl text-xl sm:text-2xl font-bold flex items-center justify-center cursor-pointer"
          >
            ▶
          </button>
        </div>

        {/* Center-Bottom Hint */}
        <div className="hidden lg:block text-xs text-[#d6e2d8] hud-text-shadow pb-2">
          W / ↑ — Газ · S / ↓ — Тормоз · A / D — Руль · V — Вид из кабины / 3-е лицо
        </div>

        {/* Speedometer + Pedals */}
        <div className="flex items-end gap-1.5 sm:gap-3 pointer-events-auto shrink-0">
          <div className="hud-panel rounded-2xl px-2.5 py-2 sm:px-4 sm:py-2.5 text-center min-w-[64px] sm:min-w-[88px]">
            <div className="flex items-center justify-center gap-1 text-[9px] sm:text-[10px] uppercase tracking-wider text-[#9db4a1]">
              <Gauge className="w-3 h-3 text-[#d4a853]" />
              <span>КМ/Ч</span>
            </div>
            <div className="font-mono-num text-xl sm:text-3xl font-bold text-[#f4f7f2] leading-tight">
              {telemetry.speedKmh}
            </div>
          </div>

          <button
            type="button"
            aria-label="Тормоз и задний ход"
            onPointerDown={() => onDriveInput({ brake: 1 })}
            onPointerUp={() => onDriveInput({ brake: 0 })}
            onPointerLeave={() => onDriveInput({ brake: 0 })}
            className="bg-[#6b2a22] active:bg-[#993629] border border-[#e37d6b]/40 text-white w-13 h-13 sm:w-16 sm:h-16 rounded-2xl font-display text-xs sm:text-sm font-bold flex flex-col items-center justify-center cursor-pointer"
          >
            <span>ТОРМ.</span>
          </button>

          <button
            type="button"
            aria-label="Газ"
            onPointerDown={() => onDriveInput({ throttle: 1 })}
            onPointerUp={() => onDriveInput({ throttle: 0 })}
            onPointerLeave={() => onDriveInput({ throttle: 0 })}
            className="bg-[#2c704c] active:bg-[#3a9163] border border-[#8ce0b3]/45 text-white w-14 h-16 sm:w-20 sm:h-20 rounded-2xl font-display text-sm sm:text-base font-bold flex flex-col items-center justify-center cursor-pointer shadow-xl"
          >
            <span>ГАЗ</span>
          </button>
        </div>
      </div>
    </div>
  );
}
