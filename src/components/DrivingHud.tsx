import {
  AlertTriangle,
  Compass,
  Eye,
  Flag,
  Gauge,
  Home,
  Navigation,
  Package,
  Pause,
} from 'lucide-react';
import { VEHICLE_BY_ID } from '../game/data/catalog';
import type { DrivingTelemetry } from '../game/engine3d/FishingWorld3D';
import type {
  CameraMode,
  DeliveryJobState,
  DrivingDestination,
  TerrainType,
  VehicleClass,
} from '../game/types';

interface DrivingHudProps {
  destination: DrivingDestination;
  vehicleClass: VehicleClass;
  telemetry: DrivingTelemetry;
  cameraMode: CameraMode;
  deliveryJob?: DeliveryJobState | null;
  onToggleCamera: () => void;
  onOpenPause: () => void;
  onDriveInput: (patch: { steer?: number; throttle?: number; brake?: number }) => void;
  onInstantArrive: () => void;
  onRescueToHome: () => void;
  onCancelTrip: () => void;
}

const TERRAIN_NAMES: Record<TerrainType, string> = {
  asphalt: 'Асфальт и просёлок',
  dirt: 'Лесная грунтовка (лужи и колея)',
  mud: 'Разбитая лесная грязь (рвы, глубокие лужи)',
  swamp: 'Таёжное болото и топь',
  ice_water: 'Водные раскаты / лёд',
};

export function DrivingHud({
  destination,
  vehicleClass,
  telemetry,
  cameraMode,
  deliveryJob,
  onToggleCamera,
  onOpenPause,
  onDriveInput,
  onInstantArrive,
  onRescueToHome,
  onCancelTrip,
}: DrivingHudProps) {
  const vehicle = VEHICLE_BY_ID[vehicleClass];
  const vehicleSuitable = vehicle.allowedTerrains.includes(destination.terrain);
  const canFastArrive = vehicleSuitable && !telemetry.isStuck && !deliveryJob;
  const bearingDeg = Math.round((telemetry.compassBearingRad * 180) / Math.PI);
  const visiblePointers = telemetry.openWorld ? telemetry.navTargets.slice(0, 4) : [];

  return (
    <div
      data-testid="driving-hud"
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between gap-1.5 hud-safe-inset overflow-hidden"
    >
      {/* Top Driving Telemetry Bar */}
      <div className="flex flex-col gap-1.5 shrink-0 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="hud-panel hud-compact-topcard rounded-xl px-3 py-1.5 sm:px-4 sm:py-2.5 pointer-events-auto w-full sm:w-auto sm:max-w-[min(450px,54vw)] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-[#d4a853] font-semibold truncate">
                <Navigation className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {telemetry.openWorld ? `Открытый мир → ${destination.title}` : destination.title}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  title="Компас к выбранному водоёму"
                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white/10 text-[#e6be6c]"
                  style={{ transform: `rotate(${bearingDeg}deg)` }}
                >
                  <Compass className="w-3.5 h-3.5" />
                </span>
                <span className="text-[11px] font-mono-num text-[#e6be6c]">
                  {telemetry.distanceRemainingM} м
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-[#c7d6c9] mt-0.5">
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="truncate">{vehicle.name}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate text-[#9eb4a2]">
                  {telemetry.openWorld && telemetry.currentTerrainLabel
                    ? `Под колёсами: ${telemetry.currentTerrainLabel}`
                    : TERRAIN_NAMES[destination.terrain]}
                </span>
              </div>
              <span
                data-testid="driving-body-integrity"
                className={`font-mono-num font-bold shrink-0 ${
                  telemetry.bodyIntegrity < 55
                    ? 'text-[#ff7559]'
                    : telemetry.bodyIntegrity < 85
                      ? 'text-[#f2a950]'
                      : 'text-[#87d1a5]'
                }`}
              >
                Кузов: {telemetry.bodyIntegrity}%
              </span>
            </div>

            <div className="mt-1 h-1.5 bg-black/50 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#d49a38]"
                style={{ width: `${Math.round(telemetry.progress * 100)}%` }}
              />
            </div>

            {deliveryJob && (
              <div
                data-testid="driving-delivery-status"
                className="mt-1.5 pt-1.5 border-t border-white/10 space-y-1 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#f5d58e] truncate">
                    <Package className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {deliveryJob.stage === 'to_pickup' && `Едьте на погрузку (${deliveryJob.cargoName})`}
                      {deliveryJob.stage === 'loading' && 'Идёт погрузка груза...'}
                      {deliveryJob.stage === 'to_dropoff' && `Везите груз на выгрузку (${deliveryJob.cargoWeightKg} кг)`}
                      {deliveryJob.stage === 'unloading' && 'Идёт выгрузка груза...'}
                      {deliveryJob.stage === 'completed' && 'Рейс выполнен!'}
                    </span>
                  </span>
                  <span className="font-mono-num text-[#9fd8b5] shrink-0">
                    +{deliveryJob.payRubles} ₽
                  </span>
                </div>
                {(deliveryJob.stage === 'loading' || deliveryJob.stage === 'unloading') && (
                  <div className="h-1.5 bg-black/55 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#5ec98f] transition-all duration-100"
                      style={{ width: `${Math.round(deliveryJob.progress * 100)}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Live Road Condition / Mud Bogging Meter */}
            {(telemetry.activeHazardLabel || telemetry.bogLevel > 0.14) && (
              <div className="mt-1.5 pt-1 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]">
                <span
                  data-testid="driving-hazard-label"
                  className={`font-semibold flex items-center gap-1 ${
                    telemetry.isStuck
                      ? 'text-[#ff7559]'
                      : telemetry.bogLevel > 0.45
                        ? 'text-[#f2a950]'
                        : 'text-[#e6be6c]'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{telemetry.activeHazardLabel ?? 'Глубокая грязь'}</span>
                </span>
                {telemetry.bogLevel > 0.12 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] text-[#b4c4b6]">Пробуксовка</span>
                    <div className="w-16 h-1.5 bg-black/55 rounded-full overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.round(telemetry.bogLevel * 100)}%`,
                          backgroundColor: telemetry.bogLevel > 0.72 ? '#e6492d' : '#e6a83c',
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
            {canFastArrive && (
              <button
                type="button"
                data-testid="driving-instant-arrive"
                onClick={onInstantArrive}
                className="hud-panel-warm hud-compact-utility-btn hover:border-[#e6be6c] px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#f5d58e] cursor-pointer whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5 shrink-0" />
                <span>Прибыть</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleCamera}
              aria-label="Сменить вид камеры в транспорте"
              className="hud-panel hud-compact-utility-btn hover:border-[#d4a853]/60 px-2 sm:px-2.5 h-9 sm:h-10 rounded-xl flex items-center gap-1 text-xs font-semibold text-[#edf4ee] cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4 text-[#d4a853] shrink-0" />
              <span>{cameraMode === 'first_person' ? 'Кабина' : 'Сзади'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenPause}
              aria-label="Пауза и настройки"
              className="hud-panel hud-compact-utility-icon w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0"
            >
              <Pause className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onCancelTrip}
              className="hud-panel hud-compact-utility-btn hover:border-white/40 px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl text-xs font-semibold text-[#cfdcd1] cursor-pointer whitespace-nowrap"
            >
              Домой
            </button>
          </div>
        </div>

        {/* Dynamic Open-World Directional Pointers toward Waters */}
        {visiblePointers.length > 0 && (
          <div
            data-testid="open-world-nav-strip"
            className="flex items-center gap-1.5 overflow-x-auto pointer-events-auto pb-0.5"
          >
            {visiblePointers.map((ptr) => {
              const arrowDeg = Math.round((-ptr.relativeBearingRad * 180) / Math.PI);
              const badgeColor =
                ptr.passability === 'easy'
                  ? 'text-[#7fd19f] border-[#4f9f71]/45'
                  : ptr.passability === 'hard'
                    ? 'text-[#f2be64] border-[#c48d36]/45'
                    : 'text-[#ff8f75] border-[#c44e39]/50';
              return (
                <div
                  key={ptr.waterId}
                  className={`hud-panel hud-compact-navstrip shrink-0 rounded-lg px-2 py-1 flex items-center gap-1.5 text-[10px] sm:text-[11px] border ${
                    ptr.isPrimaryTarget ? 'border-[#e6be6c]/75 bg-[#1b2920]/95' : 'border-white/15'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-white/10 text-[#f5d58e] font-bold"
                    style={{ transform: `rotate(${arrowDeg}deg)` }}
                  >
                    ↑
                  </span>
                  <span className="font-semibold text-[#edf4ee] whitespace-nowrap">{ptr.shortName}</span>
                  <span className="font-mono-num text-[#c7d6c9]">{ptr.distanceM}м</span>
                  <span className={`px-1 rounded border text-[9px] font-semibold whitespace-nowrap ${badgeColor}`}>
                    {ptr.passability === 'easy'
                      ? 'Проедет'
                      : ptr.passability === 'hard'
                        ? 'Сложно'
                        : 'Опасно'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CENTER: Non-blocking Vehicle Stuck Banner («МАШИНА ЗАСТРЯЛА!») — keeps bottom ◀ ▶ ТОРМ. ГАЗ interactive! */}
      {telemetry.isStuck && (
        <div className="flex-1 min-h-0 flex items-start sm:items-center justify-center pointer-events-none pt-1">
          <div
            data-testid="driving-stuck-card"
            className="pointer-events-auto hud-panel-warm border-2 border-[#e0522b]/80 rounded-2xl px-3.5 py-2.5 sm:p-4 max-w-md w-full text-center shadow-2xl space-y-2"
          >
            <div className="flex items-center justify-center gap-2 text-[#ff7b5c] font-display text-base sm:text-xl font-bold tracking-wide">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>МАШИНА ЗАСТРЯЛА!</span>
            </div>
            <p className="text-[11px] sm:text-xs text-[#e6eee7] leading-snug">
              {telemetry.stuckReason ??
                'Техника увязла в грязи. Попробуйте выбраться самостоятельно или вызовите эвакуатор.'}
            </p>
            {telemetry.canRockFree && (
              <div className="text-[11px] text-[#e6be6c] font-semibold leading-snug">
                Жмите «ТОРМ.» (S) и «◀ ▶» для раскачки, чтобы выехать из грязи!
              </div>
            )}
            <button
              type="button"
              data-testid="driving-rescue-home"
              onClick={onRescueToHome}
              className="w-full py-2 px-3 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-display text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Home className="w-4 h-4" />
              <span>Эвакуатор домой</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom Driving Controls (Mobile Touch + Keyboard WASD/Arrows) */}
      <div className="flex items-end justify-between gap-2 sm:gap-4 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2.5 pointer-events-auto shrink-0">
          <button
            type="button"
            aria-label="Повернуть налево"
            onPointerDown={() => onDriveInput({ steer: -1 })}
            onPointerUp={() => onDriveInput({ steer: 0 })}
            onPointerLeave={() => onDriveInput({ steer: 0 })}
            className="hud-panel hud-compact-drive-btn active:bg-[#d49a38] active:text-[#111914] w-13 h-13 sm:w-16 sm:h-16 rounded-2xl text-xl sm:text-2xl font-bold flex items-center justify-center cursor-pointer"
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Повернуть направо"
            onPointerDown={() => onDriveInput({ steer: 1 })}
            onPointerUp={() => onDriveInput({ steer: 0 })}
            onPointerLeave={() => onDriveInput({ steer: 0 })}
            className="hud-panel hud-compact-drive-btn active:bg-[#d49a38] active:text-[#111914] w-13 h-13 sm:w-16 sm:h-16 rounded-2xl text-xl sm:text-2xl font-bold flex items-center justify-center cursor-pointer"
          >
            ▶
          </button>
        </div>

        <div className="hidden lg:block text-xs text-[#d6e2d8] hud-text-shadow pb-2">
          W / ↑ — Газ · S / ↓ — Тормоз / Задний ход · A / D — Объезжать лужи и рвы · V — Кабина / 3-е лицо
        </div>

        <div className="flex items-end gap-1.5 sm:gap-3 pointer-events-auto shrink-0">
          <div className="hud-panel hud-compact-speedo rounded-2xl px-2.5 py-2 sm:px-4 sm:py-2.5 text-center min-w-[64px] sm:min-w-[88px]">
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
            className="hud-compact-drive-btn bg-[#6b2a22] active:bg-[#993629] border border-[#e37d6b]/40 text-white w-13 h-13 sm:w-16 sm:h-16 rounded-2xl font-display text-xs sm:text-sm font-bold flex flex-col items-center justify-center cursor-pointer"
          >
            <span>ТОРМ.</span>
          </button>

          <button
            type="button"
            aria-label="Газ"
            onPointerDown={() => onDriveInput({ throttle: 1 })}
            onPointerUp={() => onDriveInput({ throttle: 0 })}
            onPointerLeave={() => onDriveInput({ throttle: 0 })}
            className="hud-compact-drive-gas bg-[#2c704c] active:bg-[#3a9163] border border-[#8ce0b3]/45 text-white w-14 h-16 sm:w-20 sm:h-20 rounded-2xl font-display text-sm sm:text-base font-bold flex flex-col items-center justify-center cursor-pointer shadow-xl"
          >
            <span>ГАЗ</span>
          </button>
        </div>
      </div>
    </div>
  );
}
