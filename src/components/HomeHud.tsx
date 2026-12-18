import { useState } from 'react';
import {
  AlertTriangle,
  Car,
  Eye,
  Home,
  Map,
  Pause,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BAIT_BY_ID, ROD_BY_ID, VEHICLE_BY_ID } from '../game/data/catalog';
import {
  RIG_LABELS,
  SEASON_LABELS,
  TIME_LABELS,
  WEATHER_LABELS,
  canVehicleAccessWater,
  evaluateKeepnetCapacity,
  formatTimeHours,
} from '../game/fishingEngine';
import { calculateVehicleRepairCost } from '../game/engine3d/vehiclePhysics';
import type { CameraMode, PlayerSaveState, WaterBody } from '../game/types';
import { QuickTackleDrawer, type TackleConfirmPayload } from './FishingHud';
import { LookJoystick, MovementDpad } from './TouchControls';

interface HomeHudProps {
  save: PlayerSaveState;
  currentWater: WaterBody;
  nearCar: boolean;
  nearBench: boolean;
  statusMessage: string | null;
  cameraMode: CameraMode;
  muted: boolean;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onOpenPause: () => void;
  onOpenHub: (tab?: 'waters' | 'shop' | 'market' | 'craft' | 'work' | 'diary') => void;
  onDriveToCurrentWater: () => void;
  onConfirmTackle: (payload: TackleConfirmPayload) => void;
  onToggleHardcore: () => void;
  onChangeTouchSensitivity?: (val: number) => void;
  onAdvanceTime: () => void;
  onMoveInput: (x: number, y: number) => void;
  onLookInput: (lookX: number, lookY: number) => void;
}

export function HomeHud({
  save,
  currentWater,
  nearCar,
  nearBench,
  statusMessage,
  cameraMode,
  muted,
  onToggleCamera,
  onToggleMute,
  onOpenPause,
  onOpenHub,
  onDriveToCurrentWater,
  onConfirmTackle,
  onToggleHardcore,
  onChangeTouchSensitivity,
  onAdvanceTime,
  onMoveInput,
  onLookInput,
}: HomeHudProps) {
  const [tackleOpen, setTackleOpen] = useState(false);

  const vehicle = VEHICLE_BY_ID[save.selectedVehicleId];
  const rod = ROD_BY_ID[save.equipped.rodId];
  const bait = BAIT_BY_ID[save.equipped.baitId];
  const keepnetCap = evaluateKeepnetCapacity(save);
  const vehicleFitsWater = canVehicleAccessWater(save.selectedVehicleId, currentWater);
  const activeDamage = save.vehicleDamage?.[save.selectedVehicleId];
  const repairCost = calculateVehicleRepairCost(activeDamage, save.selectedVehicleId);

  return (
    <div
      data-testid="home-hud"
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between gap-1.5 hud-safe-inset overflow-hidden"
    >
      {/* TOP ROW: Home Courtyard Status (Left) + Utility Icons (Right) */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="hud-panel hud-compact-topcard rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2.5 pointer-events-auto w-full sm:w-auto sm:max-w-[min(460px,52vw)] min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Home className="w-4 h-4 text-[#d4a853] shrink-0" />
              <span className="font-display text-sm sm:text-lg font-bold text-[#f3f7f2] tracking-wide truncate">
                Дом рыбака · Сборы на рыбалку
              </span>
            </div>
            <button
              type="button"
              onClick={onAdvanceTime}
              title="Перемотать время суток"
              className="text-[11px] sm:text-xs text-[#d4a853] hover:text-[#f0c774] cursor-pointer whitespace-nowrap shrink-0 font-mono-num"
            >
              {formatTimeHours(save.weather.timeHours, save.weather.timeOfDay)} · {TIME_LABELS[save.weather.timeOfDay]} ▸
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs text-[#bdd0c0] mt-1 font-mono-num">
            <span className="text-[#e6b95c] font-bold">{save.money.toLocaleString('ru-RU')} ₽</span>
            <span>Ур. {save.level}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Sun className="w-3.5 h-3.5 text-[#e6bc65]" />
              {SEASON_LABELS[save.weather.season]}, {WEATHER_LABELS[save.weather.condition]} {save.weather.temperatureC}°C
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1 pt-1 border-t border-white/10 text-[11px] sm:text-xs text-[#a9c0ae]">
            <span>
              Транспорт: <strong className="text-[#edf4ee]">{vehicle.name}</strong>
            </span>
            <span>·</span>
            <span>
              Цель: <strong className="text-[#e6be6c]">{currentWater.name}</strong>
            </span>
            {keepnetCap.currentCount > 0 && (
              <span className="text-[#87d1a5] font-mono-num">
                · В садке {keepnetCap.currentCount} шт.
              </span>
            )}
            {repairCost > 0 && (
              <button
                type="button"
                data-testid="home-repair-alert"
                onClick={() => onOpenHub('shop')}
                className="text-[#ff9c7a] hover:text-[#ffd2bd] font-mono-num font-semibold cursor-pointer"
              >
                · Ремонт авто: {repairCost.toLocaleString('ru-RU')} ₽
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={() => onOpenHub('waters')}
            className="hud-panel hud-compact-utility-btn hover:border-[#d4a853]/60 px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#f0f5f0] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Map className="w-4 h-4 text-[#d4a853] shrink-0" />
            <span>Водоёмы и Гараж</span>
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            className="hud-panel hud-compact-utility-btn hover:border-[#d4a853]/60 px-2 sm:px-2.5 h-9 sm:h-10 rounded-xl flex items-center gap-1 text-xs font-semibold text-[#edf4ee] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Eye className="w-4 h-4 text-[#d4a853] shrink-0" />
            <span>{cameraMode === 'first_person' ? '1-е' : '3-е'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className="hud-panel hud-compact-utility-icon w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenPause}
            aria-label="Пауза"
            className="hud-panel hud-compact-utility-icon w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CENTER: Status Toasts or Proximity Prompt */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1.5 pointer-events-none overflow-hidden">
        {statusMessage && (
          <div className="hud-panel-warm px-3.5 py-1.5 rounded-xl text-[11px] sm:text-sm font-semibold text-[#f8e7c4] text-center max-w-md shrink-0">
            {statusMessage}
          </div>
        )}
        {nearBench && !tackleOpen && (
          <div className="hud-panel px-3 py-1 rounded-xl text-[11px] sm:text-xs text-[#e6be6c] font-semibold shrink-0">
            Верстак со снастями — нажмите «Снасти» чтобы собрать удочку и прикормку
          </div>
        )}
        {nearCar && (
          <div className="hud-panel-warm px-3.5 py-1.5 rounded-xl text-xs sm:text-sm text-[#f5d58e] font-semibold shrink-0">
            Вы у машины ({vehicle.name}) — жмите «Поехать на водоём»!
          </div>
        )}
      </div>

      {/* BOTTOM ROW: Walk + Tackle Prep (Left) & Drive Out + Look Joystick (Right) */}
      <div className="flex items-end justify-between gap-2 sm:gap-3 shrink-0 relative">
        <div className="flex flex-col items-start gap-2 pointer-events-auto relative">
          {tackleOpen && (
            <QuickTackleDrawer
              save={save}
              phase="idle"
              tipText="Соберите снасти и прикормку дома перед выездом на водоём."
              onConfirm={onConfirmTackle}
              onClose={() => setTackleOpen(false)}
              onOpenCraft={() => onOpenHub('craft')}
              onToggleHardcore={onToggleHardcore}
              onChangeTouchSensitivity={onChangeTouchSensitivity}
            />
          )}

          <div className="flex flex-col sm:flex-row sm:items-end gap-1.5 sm:gap-2.5">
            <button
              type="button"
              data-testid="home-tackle-toggle"
              onClick={() => setTackleOpen((v) => !v)}
              className="sm:order-2 hud-panel hover:border-[#d4a853]/60 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-left cursor-pointer max-w-[144px] sm:max-w-[205px]"
            >
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#e6be6c] truncate">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Снасти: {RIG_LABELS[rod.rigType]}</span>
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#c8d8ca] mt-0.5 truncate">
                {bait?.name ?? '—'}
              </div>
              {save.activeGroundbait && (
                <div className="text-[10px] text-[#7fd19f] flex items-center gap-1 mt-0.5 truncate">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">{save.activeGroundbait.name}</span>
                </div>
              )}
            </button>

            <div className="sm:order-1">
              <MovementDpad onMoveChange={(x, y) => onMoveInput(x, y)} />
            </div>
          </div>
        </div>

        {/* Bottom-Right: Get in Vehicle & Drive to Water + Look Joystick */}
        <div className="flex flex-col items-end gap-1 sm:gap-2 pointer-events-auto min-w-0">
          {!vehicleFitsWater && (
            <div className="hud-compact-hide-label hud-panel-warm rounded-xl px-2.5 py-1 text-[10px] sm:text-[11px] text-[#ffbfa6] flex items-center gap-1.5 max-w-[230px]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#f27c54]" />
              <span className="truncate">
                {vehicle.name} может застрять!
              </span>
            </div>
          )}

          <div className="hud-compact-action-row flex flex-col items-end sm:flex-row sm:items-end gap-1.5 sm:gap-3">
            <div className="flex flex-col items-end gap-1.5">
              <button
                type="button"
                data-testid="home-drive-to-lake"
                onClick={onDriveToCurrentWater}
                className={`touch-none select-none hud-compact-action-btn max-w-[196px] sm:max-w-[270px] h-11 sm:h-14 px-3.5 sm:px-5 rounded-2xl font-display text-xs sm:text-lg font-bold tracking-wide shadow-2xl flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-transform active:scale-95 ${
                  nearCar
                    ? 'bg-[#e5aa46] hover:bg-[#f2ba58] text-[#111914] border-2 border-[#fff0c2]'
                    : 'bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] border border-[#ffdf9e]/60'
                }`}
              >
                <Car className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span className="truncate">В машину → {currentWater.name}</span>
              </button>
            </div>

            <LookJoystick onLookChange={(lx, ly) => onLookInput(lx, ly)} />
          </div>
        </div>
      </div>
    </div>
  );
}
