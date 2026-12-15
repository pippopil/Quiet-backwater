import { useState } from 'react';
import {
  Anchor,
  BookOpen,
  CloudRain,
  Eye,
  Gauge,
  Map,
  Pause,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { LookJoystick, MovementDpad } from './TouchControls';
import { BAIT_BY_ID, LINE_BY_ID, REEL_BY_ID, ROD_BY_ID } from '../game/data/catalog';
import {
  RIG_LABELS,
  SEASON_LABELS,
  TIME_LABELS,
  WEATHER_LABELS,
  evaluateBiteForecast,
  formatTimeHours,
} from '../game/fishingEngine';
import type {
  ActiveFightState,
  CameraMode,
  FishingPhase,
  PlayerSaveState,
  WaterBody,
} from '../game/types';

interface FishingHudProps {
  save: PlayerSaveState;
  water: WaterBody;
  phase: FishingPhase;
  castPower: number;
  castDepthM: number;
  fight: ActiveFightState | null;
  statusMessage: string | null;
  cameraMode: CameraMode;
  muted: boolean;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onOpenPause: () => void;
  onOpenHub: (tab?: 'waters' | 'shop' | 'market' | 'craft' | 'work' | 'diary') => void;
  onMoveInput: (x: number, y: number) => void;
  onLookInput: (lookX: number, lookY: number) => void;
  onPrimaryActionDown: () => void;
  onPrimaryActionUp: () => void;
  onRetrieveLine: () => void;
  onChangeDrag: (drag: number) => void;
  onEquipTackle: (field: 'rodId' | 'reelId' | 'lineId' | 'baitId', id: string) => void;
  onThrowGroundbait: (batchId: string) => void;
  onAdvanceTime: () => void;
}

export function FishingHud({
  save,
  water,
  phase,
  castPower,
  castDepthM,
  fight,
  statusMessage,
  cameraMode,
  muted,
  onToggleCamera,
  onToggleMute,
  onOpenPause,
  onOpenHub,
  onMoveInput,
  onLookInput,
  onPrimaryActionDown,
  onPrimaryActionUp,
  onRetrieveLine,
  onChangeDrag,
  onEquipTackle,
  onThrowGroundbait,
  onAdvanceTime,
}: FishingHudProps) {
  const [tackleOpen, setTackleOpen] = useState(false);

  const rod = ROD_BY_ID[save.equipped.rodId];
  const reel = REEL_BY_ID[save.equipped.reelId];
  const line = LINE_BY_ID[save.equipped.lineId];
  const bait = BAIT_BY_ID[save.equipped.baitId];
  const baitCount = bait?.isLure ? '∞' : String(save.baitInventory[save.equipped.baitId] ?? 0);

  const forecast = evaluateBiteForecast(
    water,
    save.weather,
    save.equipped,
    save.activeGroundbait,
    castDepthM,
  );

  const compatibleBaits = Object.entries(save.baitInventory)
    .filter(([id, count]) => {
      const b = BAIT_BY_ID[id];
      return b && (b.isLure ? count > 0 : count > 0) && b.rigTypes.includes(rod.rigType);
    })
    .map(([id]) => BAIT_BY_ID[id]);

  const pressureArrow =
    save.weather.pressureTrend === 'rising'
      ? '↑'
      : save.weather.pressureTrend === 'falling'
        ? '↓'
        : '→';

  const primaryLabel =
    phase === 'idle'
      ? 'Забросить'
      : phase === 'charging'
        ? `Сила ${Math.round(castPower * 100)}%`
        : phase === 'casting'
          ? 'Летит...'
          : phase === 'waiting'
            ? rod.rigType === 'spinning'
              ? 'Проводка'
              : 'Подмотать'
            : phase === 'biting'
              ? 'ПОДСЕЧЬ!'
              : 'МОТАТЬ';

  const primaryButtonClass =
    phase === 'biting'
      ? 'bg-[#e0522b] hover:bg-[#ef6139] text-white border-2 border-[#ffd494]'
      : phase === 'fighting'
        ? 'bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] border-2 border-[#fff0c2]'
        : 'bg-[#2a6b4e] hover:bg-[#347f5d] text-[#f4f7f2] border border-[#72b895]/45';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP ROW: Compact Location/Weather Cluster (Left) + Utility Icons (Right) */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        {/* Top-Left World Readout */}
        <div className="hud-panel rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 pointer-events-auto w-full sm:w-auto sm:max-w-xl">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="truncate font-display text-sm sm:text-lg font-semibold text-[#f3f7f2] tracking-wide">
              {water.name}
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
          <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs text-[#bdd0c0] mt-0.5 sm:mt-1 font-mono-num">
            <span>{SEASON_LABELS[save.weather.season]}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              {save.weather.condition === 'rain' || save.weather.condition === 'storm' ? (
                <CloudRain className="w-3.5 h-3.5 text-[#8cc4e8]" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-[#e6bc65]" />
              )}
              {WEATHER_LABELS[save.weather.condition]} {save.weather.temperatureC}°C
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1" title="Атмосферное давление">
              <Gauge className="w-3.5 h-3.5 text-[#9eb9a8]" />
              {save.weather.pressureMmHg} мм {pressureArrow}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Wind className="w-3.5 h-3.5 text-[#9eb9a8]" />
              {save.weather.windSpeedMs} м/с
            </span>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3 mt-1 sm:mt-1.5 pt-1 sm:pt-1.5 border-t border-white/10 text-[11px] sm:text-xs font-mono-num">
            <span className="text-[#e6b95c] font-bold">{save.money.toLocaleString('ru-RU')} ₽</span>
            <span className="text-[#a8c4b0]">Ур. {save.level}</span>
            <span className="text-[#8fb5a1]">Садок: {save.keepnet.length}</span>
            <span className="hidden sm:inline text-[#8fb5a1]">Глубина: {castDepthM.toFixed(1)}м</span>
            <span className="text-[#c9dbc9] ml-auto">Клёв: {forecast.percent}%</span>
          </div>
        </div>

        {/* Top-Right Compact Utility Controls */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHub('waters');
            }}
            aria-label="Карта, магазины и работа"
            className="hud-panel hover:border-[#d4a853]/60 px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#f0f5f0] cursor-pointer whitespace-nowrap"
          >
            <Map className="w-4 h-4 text-[#d4a853]" />
            <span>База</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHub('diary');
            }}
            aria-label="Дневник рыб и рекорды"
            className="hud-panel hover:border-[#d4a853]/60 px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#f0f5f0] cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#87c7a3]" />
            <span className="hidden sm:inline">Дневник</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            aria-label={cameraMode === 'first_person' ? 'Переключить на 3-е лицо' : 'Переключить на 1-е лицо'}
            className="hud-panel hover:border-[#d4a853]/60 px-2.5 h-9 sm:h-10 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#edf4ee] cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-[#d4a853]" />
            <span>{cameraMode === 'first_person' ? '1-е' : '3-е'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className="hud-panel hover:border-[#d4a853]/60 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPause();
            }}
            aria-label="Пауза"
            className="hud-panel hover:border-[#d4a853]/60 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CENTER-TOP SUBTLE TOAST OR FIGHT TELEMETRY (Never blocks central lake sightline) */}
      <div className="flex flex-col items-center gap-2 pointer-events-none my-auto">
        {statusMessage && (
          <div className="hud-panel-warm px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#f8e7c4] text-center max-w-md">
            {statusMessage}
          </div>
        )}

        {phase === 'biting' && (
          <div className="bg-[#c93e1d] border-2 border-[#ffd894] px-5 py-2 rounded-xl font-display text-xl sm:text-2xl font-bold tracking-wider text-white shadow-2xl">
            КЛЮЁТ! ЖМИТЕ ПОДСЕЧКУ!
          </div>
        )}

        {phase === 'fighting' && fight && (
          <div className="hud-panel-warm rounded-xl px-4 py-3 w-[min(360px,90vw)] pointer-events-auto mt-auto">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold mb-1.5">
              <span className="text-[#f5d58e]">Вываживание</span>
              <span className="font-mono-num text-[#d5e3d7]">
                Дистанция: {fight.distanceM.toFixed(1)} м
              </span>
            </div>

            {/* Line Tension Bar */}
            <div className="mb-2">
              <div className="flex justify-between text-[11px] text-[#c7d6c9] mb-1">
                <span>Натяжение лески</span>
                <span
                  className={`font-mono-num font-bold ${
                    fight.lineTension > 82
                      ? 'text-[#f26649]'
                      : fight.lineTension > 55
                        ? 'text-[#e8b654]'
                        : 'text-[#7fd19f]'
                  }`}
                >
                  {Math.round(fight.lineTension)}%
                </span>
              </div>
              <div className="h-2.5 bg-black/55 rounded-full overflow-hidden border border-white/15">
                <div
                  className="h-full transition-transform origin-left"
                  style={{
                    width: `${Math.min(100, fight.lineTension)}%`,
                    backgroundColor:
                      fight.lineTension > 82
                        ? '#e6492d'
                        : fight.lineTension > 55
                          ? '#d9a43b'
                          : '#4fb87a',
                  }}
                />
              </div>
            </div>

            {/* Fish Stamina Bar */}
            <div className="mb-2.5">
              <div className="flex justify-between text-[11px] text-[#c7d6c9] mb-1">
                <span>Силы рыбы</span>
                <span className="font-mono-num">
                  {Math.round((fight.fishStamina / Math.max(1, fight.maxStamina)) * 100)}%
                </span>
              </div>
              <div className="h-1.5 bg-black/50 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#68a8d8]"
                  style={{
                    width: `${Math.round((fight.fishStamina / Math.max(1, fight.maxStamina)) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Reel Drag Control */}
            <div className="flex items-center gap-2 text-xs text-[#d6e0d7]">
              <label htmlFor="drag-slider" className="whitespace-nowrap">
                Фрикцион: {Math.round(fight.dragSetting * 100)}%
              </label>
              <input
                id="drag-slider"
                type="range"
                min={20}
                max={100}
                step={5}
                value={Math.round(fight.dragSetting * 100)}
                onChange={(e) => onChangeDrag(Number(e.target.value) / 100)}
                className="w-full accent-[#d49a38] cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM ROW: Shore Walk + In-Game Tackle Switcher (Left) & Cast/Hook/Reel Actions (Right) */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-Left: Touch Walk Pad + Live Tackle Switcher */}
        <div className="flex flex-col items-start gap-2 pointer-events-auto">
          {tackleOpen && (
            <div className="hud-panel-warm rounded-2xl p-3.5 w-[min(340px,88vw)] max-h-[48vh] overflow-y-auto custom-scroll">
              <div className="flex items-center justify-between mb-2.5">
                <span className="font-display text-sm uppercase tracking-wider text-[#e6be6c]">
                  Быстрая смена снастей
                </span>
                <button
                  type="button"
                  onClick={() => setTackleOpen(false)}
                  className="text-xs text-[#b7c7b9] hover:text-white cursor-pointer"
                >
                  Скрыть
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <label htmlFor="quick-rod" className="block text-[#a9baa9] mb-1">
                    Удилище ({RIG_LABELS[rod.rigType]}, до {rod.maxLoadKg} кг)
                  </label>
                  <select
                    id="quick-rod"
                    value={save.equipped.rodId}
                    onChange={(e) => onEquipTackle('rodId', e.target.value)}
                    disabled={phase !== 'idle'}
                    className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee]"
                  >
                    {save.ownedRodIds.map((id) => {
                      const r = ROD_BY_ID[id];
                      return (
                        <option key={id} value={id}>
                          {r.name} ({RIG_LABELS[r.rigType]})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="quick-reel" className="block text-[#a9baa9] mb-1">
                      Катушка
                    </label>
                    <select
                      id="quick-reel"
                      value={save.equipped.reelId}
                      onChange={(e) => onEquipTackle('reelId', e.target.value)}
                      disabled={phase !== 'idle'}
                      className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2 py-2 text-[#edf3ee]"
                    >
                      {save.ownedReelIds.map((id) => (
                        <option key={id} value={id}>
                          {REEL_BY_ID[id].name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="quick-line" className="block text-[#a9baa9] mb-1">
                      Леска
                    </label>
                    <select
                      id="quick-line"
                      value={save.equipped.lineId}
                      onChange={(e) => onEquipTackle('lineId', e.target.value)}
                      disabled={phase !== 'idle'}
                      className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2 py-2 text-[#edf3ee]"
                    >
                      {save.ownedLineIds.map((id) => (
                        <option key={id} value={id}>
                          {LINE_BY_ID[id].name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="quick-bait" className="block text-[#a9baa9] mb-1">
                    Наживка / Приманка ({RIG_LABELS[rod.rigType]})
                  </label>
                  <select
                    id="quick-bait"
                    value={save.equipped.baitId}
                    onChange={(e) => onEquipTackle('baitId', e.target.value)}
                    disabled={phase !== 'idle'}
                    className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee]"
                  >
                    {compatibleBaits.length === 0 ? (
                      <option value={save.equipped.baitId}>Нет подходящей наживки — зайдите в магазин</option>
                    ) : (
                      compatibleBaits.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.isLure ? 'приманка' : `${save.baitInventory[b.id] ?? 0} шт`})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* Throw Crafted Groundbait into the spot */}
                <div className="pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[#a9baa9]">Прикормить точку</span>
                    {save.activeGroundbait && (
                      <span className="text-[#7fd19f] font-mono-num">
                        +{Math.round(save.activeGroundbait.bonus * 100)}% ({save.activeGroundbait.remainingCasts} забр.)
                      </span>
                    )}
                  </div>
                  {save.groundbaitBatches.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTackleOpen(false);
                        onOpenHub('craft');
                      }}
                      className="w-full py-1.5 rounded-lg bg-[#1c2b23] hover:bg-[#253a2f] text-[#cfe2d3] cursor-pointer"
                    >
                      Замешать прикормку на базе
                    </button>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {save.groundbaitBatches.slice(0, 3).map((batch) => (
                        <button
                          key={batch.id}
                          type="button"
                          onClick={() => onThrowGroundbait(batch.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#274b39] hover:bg-[#316049] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Забросить «{batch.name}» ({batch.portions})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-[#9eb4a3] pt-1">
                  {forecast.tip}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-end gap-2 sm:gap-3">
            {/* Quick Tackle Toggle Chip (above Cross on mobile, beside Cross on desktop) */}
            <button
              type="button"
              onClick={() => setTackleOpen((v) => !v)}
              aria-expanded={tackleOpen}
              className="sm:order-2 hud-panel hover:border-[#d4a853]/60 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 text-left cursor-pointer max-w-[168px] sm:max-w-[210px]"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#e6be6c] truncate">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Снасть: {RIG_LABELS[rod.rigType]}</span>
              </div>
              <div className="text-[11px] text-[#c8d8ca] mt-0.5 truncate">
                {bait?.name ?? '—'} ({baitCount}) · {line.strengthKg}кг
              </div>
              {save.activeGroundbait && (
                <div className="text-[10px] text-[#7fd19f] flex items-center gap-1 mt-0.5">
                  <Sparkles className="w-3 h-3" />
                  Прикормка ({save.activeGroundbait.remainingCasts})
                </div>
              )}
            </button>

            {/* Bottom-Left Sculpted Movement Cross (Крестик движения) */}
            <div className="sm:order-1">
              <MovementDpad
                disabled={phase !== 'idle'}
                onMoveChange={(x, y) => onMoveInput(x, y)}
              />
            </div>
          </div>
        </div>

        {/* Bottom-Right: Cast/Hook/Reel Actions + 360° Spatial Rotation Joystick */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto">
          {phase === 'charging' && (
            <div className="hud-panel rounded-xl px-3 py-2 w-40">
              <div className="flex justify-between text-[11px] text-[#d9e5da] mb-1">
                <span>Сила заброса</span>
                <span className="font-mono-num">{Math.round(castPower * 100)}%</span>
              </div>
              <div className="h-2 bg-black/50 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#e6b34c]"
                  style={{ width: `${Math.round(castPower * 100)}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col items-end sm:flex-row sm:items-end gap-2 sm:gap-3.5">
            {/* Fishing Action Controls (above Joystick on mobile, beside Joystick on desktop) */}
            <div className="flex items-center gap-2">
              {(phase === 'waiting' || phase === 'biting') && (
                <button
                  type="button"
                  onClick={onRetrieveLine}
                  className="hud-panel hover:border-white/35 px-3 py-2.5 sm:px-3.5 sm:py-3 rounded-xl text-xs font-semibold text-[#d2dfd4] cursor-pointer whitespace-nowrap"
                >
                  Вынуть
                </button>
              )}

              <button
                type="button"
                data-testid="fishing-primary-action"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onPrimaryActionDown();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  onPrimaryActionUp();
                }}
                onPointerLeave={() => {
                  if (phase === 'fighting' || phase === 'waiting') {
                    onPrimaryActionUp();
                  }
                }}
                className={`min-w-[132px] sm:min-w-[164px] h-12 sm:h-15 px-4 sm:px-6 rounded-2xl font-display text-base sm:text-xl font-bold tracking-wide shadow-2xl flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-95 ${primaryButtonClass}`}
              >
                <Anchor className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>{primaryLabel}</span>
              </button>
            </div>

            {/* Bottom-Right 3D Spatial Character Rotation Joystick (Джойстик вращения) */}
            <LookJoystick onLookChange={(lx, ly) => onLookInput(lx, ly)} />
          </div>
        </div>
      </div>
    </div>
  );
}
