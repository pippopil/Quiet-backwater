import { useEffect, useState } from 'react';
import {
  Anchor,
  BookOpen,
  Camera,
  Check,
  CloudRain,
  Eye,
  Fish,
  Flame,
  Gauge,
  Home,
  Map,
  Pause,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { LookJoystick, MovementDpad } from './TouchControls';
import { BAIT_BY_ID, LINE_BY_ID, REEL_BY_ID, ROD_BY_ID } from '../game/data/catalog';
import {
  RIG_LABELS,
  SEASON_LABELS,
  TIME_LABELS,
  WEATHER_LABELS,
  evaluateBiteForecast,
  evaluateKeepnetCapacity,
  formatTimeHours,
} from '../game/fishingEngine';
import type { SpotActivityEvaluation } from '../game/fishMigration';
import type {
  ActiveFightState,
  CameraMode,
  FishingPhase,
  PlayerSaveState,
  WaterBody,
} from '../game/types';

export interface TackleConfirmPayload {
  rodId: string;
  reelId: string;
  lineId: string;
  baitId: string;
  groundbaitAction: 'keep' | 'clear' | 'apply';
  groundbaitBatchId?: string;
}

interface QuickTackleDrawerProps {
  save: PlayerSaveState;
  phase: FishingPhase;
  tipText: string;
  onConfirm: (payload: TackleConfirmPayload) => void;
  onClose: () => void;
  onOpenCraft: () => void;
  onToggleHardcore: () => void;
}

export function QuickTackleDrawer({
  save,
  phase,
  tipText,
  onConfirm,
  onClose,
  onOpenCraft,
  onToggleHardcore,
}: QuickTackleDrawerProps) {
  const [draftRodId, setDraftRodId] = useState(save.equipped.rodId);
  const [draftReelId, setDraftReelId] = useState(save.equipped.reelId);
  const [draftLineId, setDraftLineId] = useState(save.equipped.lineId);
  const [draftBaitId, setDraftBaitId] = useState(save.equipped.baitId);
  // '__keep__' | '__clear__' | groundbait batch id
  const [draftGroundbait, setDraftGroundbait] = useState<string>(() => {
    if (save.activeGroundbait) return '__keep__';
    return save.groundbaitBatches[0]?.id ? '__keep__' : '__keep__';
  });

  // Keep draft synced if batches change externally (e.g., crafted new batch)
  useEffect(() => {
    if (
      draftGroundbait !== '__keep__' &&
      draftGroundbait !== '__clear__' &&
      !save.groundbaitBatches.some((b) => b.id === draftGroundbait)
    ) {
      setDraftGroundbait('__keep__');
    }
  }, [save.groundbaitBatches, draftGroundbait]);

  const draftRod = ROD_BY_ID[draftRodId] ?? ROD_BY_ID[save.equipped.rodId];
  const compatibleBaits = Object.entries(save.baitInventory)
    .filter(([id, count]) => {
      const b = BAIT_BY_ID[id];
      return b && count > 0 && b.rigTypes.includes(draftRod.rigType);
    })
    .map(([id]) => BAIT_BY_ID[id]);

  const handleRodChange = (newRodId: string) => {
    setDraftRodId(newRodId);
    const nextRod = ROD_BY_ID[newRodId];
    if (!nextRod) return;
    const currentBait = BAIT_BY_ID[draftBaitId];
    if (!currentBait || !currentBait.rigTypes.includes(nextRod.rigType)) {
      const firstCompat = Object.entries(save.baitInventory).find(([id, count]) => {
        const b = BAIT_BY_ID[id];
        return b && count > 0 && b.rigTypes.includes(nextRod.rigType);
      });
      if (firstCompat) {
        setDraftBaitId(firstCompat[0]);
      }
    }
  };

  const handleConfirmClick = () => {
    let groundbaitAction: TackleConfirmPayload['groundbaitAction'] = 'keep';
    let groundbaitBatchId: string | undefined;
    if (draftGroundbait === '__clear__') {
      groundbaitAction = 'clear';
    } else if (draftGroundbait !== '__keep__') {
      groundbaitAction = 'apply';
      groundbaitBatchId = draftGroundbait;
    }

    onConfirm({
      rodId: draftRodId,
      reelId: draftReelId,
      lineId: draftLineId,
      baitId: draftBaitId,
      groundbaitAction,
      groundbaitBatchId,
    });
    onClose();
  };

  const isHardcore = Boolean(save.hardcoreMode);
  const canEditRig = phase === 'idle';

  return (
    <div
      data-testid="quick-tackle-drawer"
      className="hud-panel-warm absolute bottom-full left-0 mb-2 z-30 rounded-2xl w-[min(352px,88vw)] max-h-[min(66dvh,calc(100dvh-155px))] flex flex-col overflow-hidden shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 shrink-0">
        <span className="font-display text-sm uppercase tracking-wider text-[#e6be6c]">
          Снасти и прикормка
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-[#b7c7b9] hover:text-white cursor-pointer"
        >
          Отмена
        </button>
      </div>

      {/* Scrollable Selection Fields */}
      <div className="overflow-y-auto custom-scroll p-3.5 space-y-2.5 text-xs">
        <div>
          <label htmlFor="quick-rod" className="block text-[#a9baa9] mb-1">
            Удилище ({RIG_LABELS[draftRod.rigType]}, до {draftRod.maxLoadKg} кг)
          </label>
          <select
            id="quick-rod"
            data-testid="quick-rod-select"
            value={draftRodId}
            onChange={(e) => handleRodChange(e.target.value)}
            disabled={!canEditRig}
            className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee] disabled:opacity-55"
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
              value={draftReelId}
              onChange={(e) => setDraftReelId(e.target.value)}
              disabled={!canEditRig}
              className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee] disabled:opacity-55"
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
              value={draftLineId}
              onChange={(e) => setDraftLineId(e.target.value)}
              disabled={!canEditRig}
              className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee] disabled:opacity-55"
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
            Наживка / Приманка ({RIG_LABELS[draftRod.rigType]})
          </label>
          <select
            id="quick-bait"
            data-testid="quick-bait-select"
            value={draftBaitId}
            onChange={(e) => setDraftBaitId(e.target.value)}
            disabled={!canEditRig}
            className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee] disabled:opacity-55"
          >
            {compatibleBaits.length === 0 ? (
              <option value={draftBaitId}>Нет подходящей наживки — зайдите в магазин</option>
            ) : (
              compatibleBaits.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.isLure ? 'приманка' : `${save.baitInventory[b.id] ?? 0} шт`})
                </option>
              ))
            )}
          </select>
        </div>

        {/* Groundbait Selection — applied atomically on «Подтвердить» */}
        <div className="pt-2 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="quick-groundbait" className="text-[#a9baa9] font-semibold">
              Прикормка точки
            </label>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCraft();
              }}
              className="text-[11px] text-[#d4a853] hover:text-[#f0c774] cursor-pointer"
            >
              Замешать ещё ▸
            </button>
          </div>

          {save.activeGroundbait && (
            <div
              data-testid="active-groundbait-status"
              className="rounded-lg bg-[#162b21] border border-[#62b587]/35 px-2.5 py-1.5 text-[11px] text-[#8be0ad] flex items-center justify-between gap-2"
            >
              <span className="truncate font-semibold">Сейчас: {save.activeGroundbait.name}</span>
              <span className="font-mono-num shrink-0">
                +{Math.round(save.activeGroundbait.bonus * 100)}% · {save.activeGroundbait.remainingCasts} забр.
              </span>
            </div>
          )}

          <select
            id="quick-groundbait"
            data-testid="quick-groundbait-select"
            value={draftGroundbait}
            onChange={(e) => setDraftGroundbait(e.target.value)}
            className="w-full bg-[#101a15] border border-[#d4a853]/35 rounded-lg px-2.5 py-2 text-[#edf3ee]"
          >
            <option value="__keep__">
              {save.activeGroundbait
                ? `Оставить текущую (${save.activeGroundbait.name})`
                : 'Без прикормки (не менять)'}
            </option>
            {save.groundbaitBatches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                Применить: {batch.name} (+{Math.round(batch.attractBonus * 100)}% · {batch.portions} порц.)
              </option>
            ))}
            {save.activeGroundbait && (
              <option value="__clear__">Убрать активную прикормку</option>
            )}
          </select>
          {save.groundbaitBatches.length === 0 && (
            <div className="text-[11px] text-[#9eb4a3]">
              В рюкзаке нет готовых смесей — нажмите «Замешать ещё» для крафта.
            </div>
          )}
        </div>

        {/* Hardcore Mode Quick Toggle */}
        <div className="pt-2 border-t border-white/10 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#a9baa9]">Режим подсечки</span>
            <div className="flex items-center gap-1 bg-[#101a15] p-0.5 rounded-lg border border-white/10">
              <button
                type="button"
                data-testid="quick-mode-normal"
                onClick={() => {
                  if (isHardcore) onToggleHardcore();
                }}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  !isHardcore
                    ? 'bg-[#2a6b4e] text-white'
                    : 'text-[#9ab09f] hover:text-white'
                }`}
              >
                Обычный
              </button>
              <button
                type="button"
                data-testid="quick-mode-hardcore"
                onClick={() => {
                  if (!isHardcore) onToggleHardcore();
                }}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  isHardcore
                    ? 'bg-[#b53e22] text-white'
                    : 'text-[#9ab09f] hover:text-white'
                }`}
              >
                Хардкор
              </button>
            </div>
          </div>
          <div className="text-[10px] text-[#9eb4a3] leading-snug">
            {isHardcore
              ? 'Без кнопки подсечки: следите за поплавком или ловите вибрацию при проводке спиннинга (+25% XP, +15% ₽).'
              : tipText}
          </div>
        </div>
      </div>

      {/* Sticky Confirm Footer */}
      <div className="p-3 border-t border-white/12 bg-[#141f19] flex items-center gap-2 shrink-0">
        <button
          type="button"
          data-testid="quick-tackle-confirm"
          onClick={handleConfirmClick}
          className="flex-1 py-2.5 px-4 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-display text-sm font-bold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
        >
          <Check className="w-4 h-4" />
          <span>Подтвердить</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="py-2.5 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-[#cfdcd1] text-xs font-semibold cursor-pointer"
        >
          Отмена
        </button>
      </div>
    </div>
  );
}

interface FishingHudProps {
  save: PlayerSaveState;
  water: WaterBody;
  phase: FishingPhase;
  castPower: number;
  castDepthM: number;
  fight: ActiveFightState | null;
  spotActivity: SpotActivityEvaluation;
  statusMessage: string | null;
  cameraMode: CameraMode;
  muted: boolean;
  rodEquipped: boolean;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onToggleRodEquipped: () => void;
  onOpenPhotoMode: () => void;
  onOpenPause: () => void;
  onGoHome: () => void;
  onOpenHub: (tab?: 'waters' | 'shop' | 'market' | 'craft' | 'work' | 'diary') => void;
  onMoveInput: (x: number, y: number) => void;
  onLookInput: (lookX: number, lookY: number) => void;
  onPrimaryActionDown: () => void;
  onPrimaryActionUp: () => void;
  onHookSet: () => void;
  onUseLandingNet: () => void;
  onRetrieveLine: () => void;
  onChangeDrag: (drag: number) => void;
  onConfirmTackle: (payload: TackleConfirmPayload) => void;
  onToggleHardcore: () => void;
  onAdvanceTime: () => void;
}

export function FishingHud({
  save,
  water,
  phase,
  castPower,
  castDepthM,
  fight,
  spotActivity,
  statusMessage,
  cameraMode,
  muted,
  rodEquipped,
  onToggleCamera,
  onToggleMute,
  onToggleRodEquipped,
  onOpenPhotoMode,
  onOpenPause,
  onGoHome,
  onOpenHub,
  onMoveInput,
  onLookInput,
  onPrimaryActionDown,
  onPrimaryActionUp,
  onHookSet,
  onUseLandingNet,
  onRetrieveLine,
  onChangeDrag,
  onConfirmTackle,
  onToggleHardcore,
  onAdvanceTime,
}: FishingHudProps) {
  const [tackleOpen, setTackleOpen] = useState(false);

  const rod = ROD_BY_ID[save.equipped.rodId];
  const line = LINE_BY_ID[save.equipped.lineId];
  const bait = BAIT_BY_ID[save.equipped.baitId];
  const baitCount = bait?.isLure ? '∞' : String(save.baitInventory[save.equipped.baitId] ?? 0);
  const keepnetCap = evaluateKeepnetCapacity(save);

  const forecast = evaluateBiteForecast(
    water,
    save.weather,
    save.equipped,
    save.activeGroundbait,
    castDepthM,
    spotActivity.multiplier,
    spotActivity.label,
  );

  const pressureArrow =
    save.weather.pressureTrend === 'rising'
      ? '↑'
      : save.weather.pressureTrend === 'falling'
        ? '↓'
        : '→';

  const isHardcore = Boolean(save.hardcoreMode);
  const showHookSetButton = !isHardcore && (phase === 'waiting' || phase === 'biting');

  const primaryLabel =
    phase === 'idle'
      ? 'Забросить'
      : phase === 'charging'
        ? `Сила ${Math.round(castPower * 100)}%`
        : phase === 'casting'
          ? 'Летит...'
          : phase === 'waiting' || (phase === 'biting' && isHardcore)
            ? rod.rigType === 'spinning'
              ? 'Проводка'
              : 'Подмотать'
            : phase === 'biting'
              ? rod.rigType === 'spinning'
                ? 'Проводка'
                : 'Подмотать'
              : 'МОТАТЬ';

  const primaryButtonClass =
    phase === 'fighting'
      ? 'bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] border-2 border-[#fff0c2]'
      : 'bg-[#2a6b4e] hover:bg-[#347f5d] text-[#f4f7f2] border border-[#72b895]/45';

  const hookSetButtonClass =
    phase === 'biting'
      ? 'bg-[#e0522b] hover:bg-[#ef6139] text-white border-2 border-[#ffd494] shadow-2xl'
      : 'bg-[#2c3329] hover:bg-[#3b4536] text-[#f3dfb0] border border-[#d4a853]/65 shadow-xl';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between gap-1.5 hud-safe-inset overflow-hidden">
      {/* TOP ROW: Compact Location/Weather Cluster (Left) + Utility Icons (Right) */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        {/* Top-Left World Readout */}
        <div className="hud-panel hud-compact-topcard rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 pointer-events-auto w-full sm:w-auto sm:max-w-[min(460px,54vw)] min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="truncate font-display text-sm sm:text-base lg:text-lg font-semibold text-[#f3f7f2] tracking-wide">
                {water.name}
              </div>
              {isHardcore && (
                <span
                  data-testid="hardcore-badge"
                  className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#4a1c15] border border-[#e07048]/60 text-[10px] font-bold tracking-wider uppercase text-[#ffbfa6]"
                >
                  <Flame className="w-3 h-3 text-[#f27c54]" />
                  Хардкор
                </span>
              )}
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
          <div className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2.5 gap-y-0.5 text-[10px] sm:text-xs text-[#bdd0c0] mt-0.5 font-mono-num">
            <span>{SEASON_LABELS[save.weather.season]}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              {save.weather.condition === 'rain' || save.weather.condition === 'storm' ? (
                <CloudRain className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#8cc4e8]" />
              ) : (
                <Sun className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#e6bc65]" />
              )}
              {WEATHER_LABELS[save.weather.condition]} {save.weather.temperatureC}°C
            </span>
            <span aria-hidden="true" className="hud-compact-hide-label">·</span>
            <span className="hud-compact-hide-label inline-flex items-center gap-1" title="Атмосферное давление">
              <Gauge className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#9eb9a8]" />
              {save.weather.pressureMmHg} мм {pressureArrow}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Wind className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#9eb9a8]" />
              {save.weather.windSpeedMs} м/с
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5 mt-1 pt-1 border-t border-white/10 text-[10px] sm:text-xs font-mono-num">
            <span className="text-[#e6b95c] font-bold whitespace-nowrap">{save.money.toLocaleString('ru-RU')} ₽</span>
            <span className="text-[#a8c4b0] whitespace-nowrap">Ур. {save.level}</span>
            <span
              data-testid="hud-keepnet-status"
              title={`${keepnetCap.keepnet.name}: ${keepnetCap.currentCount}/${keepnetCap.maxFishCount} рыб`}
              className={`whitespace-nowrap ${
                keepnetCap.isFull
                  ? 'text-[#f26649] font-bold'
                  : keepnetCap.weightRatio >= 0.78 || keepnetCap.countRatio >= 0.8
                    ? 'text-[#e8b654] font-semibold'
                    : 'text-[#8fb5a1]'
              }`}
            >
              Садок: {keepnetCap.currentWeightKg.toFixed(1)}/{keepnetCap.maxWeightKg} кг
            </span>
            <span className="hidden md:inline text-[#8fb5a1] whitespace-nowrap">Глуб: {castDepthM.toFixed(1)}м</span>
            <span
              className="text-[#c9dbc9] ml-auto flex items-center gap-1 whitespace-nowrap"
              title={spotActivity.label}
            >
              <span>Клёв: {forecast.percent}%</span>
              {spotActivity.status === 'hotspot' && (
                <span className="text-[10px] font-bold text-[#7fd19f] uppercase tracking-wide">
                  Стая
                </span>
              )}
              {spotActivity.status === 'depleted' && (
                <span className="text-[10px] font-bold text-[#f08b65] uppercase tracking-wide">
                  Выбито
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Top-Right Compact Utility Controls */}
        <div className="flex items-center justify-end gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-go-home"
            onClick={(e) => {
              e.currentTarget.blur();
              onGoHome();
            }}
            aria-label="Вернуться домой"
            title="Вернуться домой к гаражу"
            className="hud-panel hud-compact-utility-icon hover:border-[#d4a853]/60 w-9 lg:w-auto lg:px-2.5 h-9 sm:h-10 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-[#f0f5f0] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4 text-[#d4a853] shrink-0" />
            <span className="hidden lg:inline">Домой</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHub('waters');
            }}
            aria-label="Карта, магазины и работа"
            className="hud-panel hud-compact-utility-btn hover:border-[#d4a853]/60 px-2 sm:px-3 h-9 sm:h-10 rounded-xl flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#f0f5f0] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Map className="w-4 h-4 text-[#d4a853] shrink-0" />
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
            className="hud-panel hud-compact-utility-icon hover:border-[#d4a853]/60 w-9 lg:w-auto lg:px-3 h-9 sm:h-10 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-[#f0f5f0] cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4 text-[#87c7a3] shrink-0" />
            <span className="hidden lg:inline">Дневник</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            aria-label={cameraMode === 'first_person' ? 'Переключить на 3-е лицо' : 'Переключить на 1-е лицо'}
            className="hud-panel hud-compact-utility-btn hover:border-[#d4a853]/60 px-2 sm:px-2.5 h-9 sm:h-10 rounded-xl flex items-center gap-1 text-xs font-semibold text-[#edf4ee] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Eye className="w-4 h-4 text-[#d4a853] shrink-0" />
            <span>{cameraMode === 'first_person' ? '1-е' : '3-е'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPhotoMode();
            }}
            aria-label="Фоторежим"
            title="Фоторежим"
            className="hud-panel hud-compact-utility-icon hover:border-[#d4a853]/60 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4 text-[#d4a853]" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className="hud-panel hud-compact-utility-icon hover:border-[#d4a853]/60 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0"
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
            className="hud-panel hud-compact-utility-icon hover:border-[#d4a853]/60 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CENTER-TOP SUBTLE TOAST OR FIGHT TELEMETRY (flex-1 min-h-0 guarantees top & bottom bars never slide off screen!) */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1.5 pointer-events-none overflow-hidden">
        {statusMessage && (
          <div className="hud-panel-warm px-3.5 py-1.5 rounded-xl text-[11px] sm:text-sm font-semibold text-[#f8e7c4] text-center max-w-md shrink-0">
            {statusMessage}
          </div>
        )}

        {phase === 'biting' && !isHardcore && (
          <div
            data-testid="bite-alert-banner"
            className="bg-[#c93e1d] border-2 border-[#ffd894] px-4 py-1.5 sm:px-5 sm:py-2 rounded-xl font-display text-lg sm:text-2xl font-bold tracking-wider text-white shadow-2xl shrink-0"
          >
            КЛЮЁТ! ЖМИТЕ ПОДСЕЧКУ!
          </div>
        )}

        {phase === 'fighting' && fight && (
          <div className="hud-panel-warm hud-compact-fight rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3 w-[min(350px,88vw)] pointer-events-auto shrink-0">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold mb-0.5 sm:mb-1">
              <span className="text-[#f5d58e]">Вываживание</span>
              <span className="font-mono-num text-[#d5e3d7]">
                {fight.distanceM.toFixed(1)} м
              </span>
            </div>
            {fight.behaviorHint && (
              <div
                data-testid="fight-behavior-hint"
                className={`text-[11px] sm:text-xs font-semibold mb-1.5 truncate ${
                  fight.needsLandingNetNow
                    ? 'text-[#7ff0ad]'
                    : fight.isJumping
                      ? 'text-[#ffbe6b]'
                      : 'text-[#bdd0c0]'
                }`}
              >
                {fight.behaviorHint}
              </div>
            )}

            {/* Line Tension Bar */}
            <div className="mb-1.5">
              <div className="flex justify-between text-[10px] sm:text-[11px] text-[#c7d6c9] mb-0.5">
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
              <div className="h-2 bg-black/55 rounded-full overflow-hidden border border-white/15">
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
            <div className="mb-1.5">
              <div className="flex justify-between text-[10px] sm:text-[11px] text-[#c7d6c9] mb-0.5">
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
            <div className="flex items-center gap-2 text-[11px] sm:text-xs text-[#d6e0d7]">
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
      <div className="flex items-end justify-between gap-2 sm:gap-3 shrink-0 relative">
        <div className="flex flex-col items-start gap-2 pointer-events-auto relative">
          {tackleOpen && (
            <QuickTackleDrawer
              save={save}
              phase={phase}
              tipText={forecast.tip}
              onConfirm={onConfirmTackle}
              onClose={() => setTackleOpen(false)}
              onOpenCraft={() => onOpenHub('craft')}
              onToggleHardcore={onToggleHardcore}
            />
          )}

          <div className="flex flex-col sm:flex-row sm:items-end gap-1.5 sm:gap-2.5">
            <button
              type="button"
              data-testid="quick-tackle-toggle"
              onClick={() => setTackleOpen((v) => !v)}
              aria-expanded={tackleOpen}
              className="sm:order-2 hud-panel hover:border-[#d4a853]/60 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-left cursor-pointer max-w-[144px] sm:max-w-[195px]"
            >
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#e6be6c] truncate">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Снасть: {RIG_LABELS[rod.rigType]}</span>
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#c8d8ca] mt-0.5 truncate">
                {bait?.name ?? '—'} ({baitCount}) · {line.strengthKg}кг
              </div>
              {save.activeGroundbait && (
                <div className="text-[10px] text-[#7fd19f] flex items-center gap-1 mt-0.5 truncate">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {save.activeGroundbait.name} ({save.activeGroundbait.remainingCasts})
                  </span>
                </div>
              )}
            </button>

            <div className="sm:order-1">
              <MovementDpad
                disabled={phase !== 'idle'}
                onMoveChange={(x, y) => onMoveInput(x, y)}
              />
            </div>
          </div>
        </div>

        {/* Bottom-Right: Cast/Hook/Reel Actions + 360° Spatial Rotation Joystick */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2 pointer-events-auto">
          {phase === 'charging' && (
            <div className="hud-panel rounded-xl px-3 py-1.5 sm:py-2 w-36 sm:w-40">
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

          <div className="hud-compact-action-row flex flex-col items-end sm:flex-row sm:items-end gap-1.5 sm:gap-3">
            <div className="hud-compact-action-cluster flex flex-col items-end sm:flex-row sm:items-center gap-1.5 sm:gap-2">
              {showHookSetButton && (
                <button
                  type="button"
                  data-testid="fishing-hookset-btn"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onHookSet();
                  }}
                  className={`touch-none select-none hud-compact-action-btn min-w-[138px] sm:min-w-[150px] h-11 sm:h-14 px-3.5 sm:px-5 rounded-2xl font-display text-sm sm:text-xl font-bold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 ${hookSetButtonClass}`}
                >
                  <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>{phase === 'biting' ? 'ПОДСЕЧЬ!' : 'Подсечь'}</span>
                </button>
              )}

              {phase === 'fighting' && fight?.needsLandingNetNow && (
                <button
                  type="button"
                  data-testid="fishing-landing-net-btn"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onUseLandingNet();
                  }}
                  className="touch-none select-none hud-compact-action-btn min-w-[144px] sm:min-w-[178px] h-11 sm:h-14 px-3.5 sm:px-5 rounded-2xl font-display text-sm sm:text-lg font-bold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 bg-[#1f8a58] hover:bg-[#28a66b] text-white border-2 border-[#b8ffd7] shadow-2xl"
                >
                  <Fish className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>Взять в подсак</span>
                </button>
              )}

              <div className="flex items-center gap-1.5 sm:gap-2">
                {phase === 'idle' && (
                  <button
                    type="button"
                    data-testid="toggle-rod-btn"
                    title="Убрать или достать удочку (клавиша R)"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleRodEquipped();
                    }}
                    className={`touch-none select-none hud-panel hud-compact-utility-btn px-2.5 sm:px-3 h-11 sm:h-12 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      rodEquipped
                        ? 'text-[#e8d9b4] hover:border-[#d4a853]/60'
                        : 'text-[#84dfa9] border-[#5cc486]/60 bg-[#15291d]/92'
                    }`}
                  >
                    {rodEquipped ? 'Убрать' : 'Удочка'}
                  </button>
                )}

                {(phase === 'waiting' || phase === 'biting') && (
                  <button
                    type="button"
                    onClick={onRetrieveLine}
                    className="touch-none select-none hud-panel hud-compact-utility-btn hover:border-white/35 px-2.5 sm:px-3.5 h-11 sm:h-12 rounded-xl text-xs font-semibold text-[#d2dfd4] cursor-pointer whitespace-nowrap"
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
                  onPointerCancel={() => {
                    onPrimaryActionUp();
                  }}
                  onPointerLeave={() => {
                    if (phase === 'fighting' || phase === 'waiting') {
                      onPrimaryActionUp();
                    }
                  }}
                  className={`touch-none select-none hud-compact-action-btn min-w-[112px] sm:min-w-[158px] h-11 sm:h-14 px-3.5 sm:px-6 rounded-2xl font-display text-sm sm:text-xl font-bold tracking-wide shadow-2xl flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-transform active:scale-95 ${primaryButtonClass}`}
                >
                  <Anchor className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>{primaryLabel}</span>
                </button>
              </div>
            </div>

            <LookJoystick onLookChange={(lx, ly) => onLookInput(lx, ly)} />
          </div>
        </div>
      </div>
    </div>
  );
}
