import { useEffect, useState } from 'react';
import {
  Anchor,
  Bell,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Eye,
  Fish,
  Flag,
  Flame,
  Flashlight,
  Gauge,
  Home,
  LayoutGrid,
  Map,
  MessageCircle,
  Pause,
  Radar,
  ScrollText,
  Ship,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Tent,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react';
import { MovementDpad } from './TouchControls';
import { EchoSounderWidget } from './EchoSounderWidget';
import type { SonarProfile } from '../game/echoSounder';
import type { EchoSounderItem } from '../game/types';
import {
  BAITS,
  BAIT_BY_ID,
  BOAT_RENTAL_COST,
  FLOAT_BY_ID,
  LINE_BY_ID,
  REEL_BY_ID,
  ROD_BY_ID,
  SPEARFISHING_UNLOCK_LEVEL,
} from '../game/data/catalog';
import { canAccessSpearfishing } from '../game/spearfishing';
import {
  RIG_LABELS,
  SEASON_LABELS,
  TIME_LABELS,
  WEATHER_LABELS,
  evaluateBiteForecast,
  evaluateKeepnetCapacity,
  formatTimeHours,
  getLureDepthProfile,
} from '../game/fishingEngine';
import {
  WIND_DIRECTION_ARROWS,
  WIND_DIRECTION_LABELS,
  computeHourlyBiteCurve,
  describePressureJump,
  formatPressureDelta,
  getWindDirectionEffectLabel,
} from '../game/weatherDynamics';
import type { SpotActivityEvaluation, WaterZoneEvaluation } from '../game/fishMigration';
import type {
  ActiveFightState,
  ActiveNodderRod,
  BobberAmpuleMode,
  CameraMode,
  FishingPhase,
  PlayerSaveState,
  SpinningRetrieveStyle,
  WaterBody,
} from '../game/types';

export interface TackleConfirmPayload {
  rodId: string;
  reelId: string;
  lineId: string;
  baitId: string;
  floatId?: string;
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
}

export function QuickTackleDrawer({
  save,
  phase,
  tipText,
  onConfirm,
  onClose,
  onOpenCraft,
}: QuickTackleDrawerProps) {
  const [draftRodId, setDraftRodId] = useState(save.equipped.rodId);
  const [draftReelId, setDraftReelId] = useState(save.equipped.reelId);
  const [draftLineId, setDraftLineId] = useState(save.equipped.lineId);
  const [draftFloatId, setDraftFloatId] = useState(save.equipped.floatId ?? '');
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

  useEffect(() => {
    setDraftRodId(save.equipped.rodId);
    setDraftReelId(save.equipped.reelId);
    setDraftLineId(save.equipped.lineId);
    setDraftFloatId(save.equipped.floatId ?? '');
    setDraftBaitId(save.equipped.baitId);
  }, [
    save.equipped.rodId,
    save.equipped.reelId,
    save.equipped.lineId,
    save.equipped.floatId,
    save.equipped.baitId,
  ]);

  const draftRod = ROD_BY_ID[draftRodId] ?? ROD_BY_ID[save.equipped.rodId];
  const compatibleBaits = BAITS.filter((b) => {
    const qty = Number(save.baitInventory[b.id] ?? 0);
    return Number.isFinite(qty) && qty > 0 && b.rigTypes.includes(draftRod.rigType);
  });

  // Never leave draftBaitId pointing at a 0-count or incompatible bait while dropdown visually displays another item
  useEffect(() => {
    if (compatibleBaits.length === 0) return;
    if (!compatibleBaits.some((b) => b.id === draftBaitId)) {
      setDraftBaitId(compatibleBaits[0].id);
    }
  }, [compatibleBaits, draftBaitId]);

  useEffect(() => {
    if (save.ownedLineIds.length > 0 && !save.ownedLineIds.includes(draftLineId)) {
      setDraftLineId(save.ownedLineIds[0]);
    }
  }, [save.ownedLineIds, draftLineId]);

  const ownedFloatIds = save.ownedFloatIds ?? [];
  useEffect(() => {
    if (ownedFloatIds.length > 0 && !ownedFloatIds.includes(draftFloatId)) {
      setDraftFloatId(ownedFloatIds[0]);
    }
  }, [ownedFloatIds, draftFloatId]);

  const handleRodChange = (newRodId: string) => {
    setDraftRodId(newRodId);
    const nextRod = ROD_BY_ID[newRodId];
    if (!nextRod) return;
    const currentBait = BAIT_BY_ID[draftBaitId];
    const currentQty = Number(save.baitInventory[draftBaitId] ?? 0);
    if (!currentBait || currentQty <= 0 || !currentBait.rigTypes.includes(nextRod.rigType)) {
      const firstCompat = BAITS.find((b) => {
        const qty = Number(save.baitInventory[b.id] ?? 0);
        return Number.isFinite(qty) && qty > 0 && b.rigTypes.includes(nextRod.rigType);
      });
      if (firstCompat) {
        setDraftBaitId(firstCompat.id);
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

    const safeBaitId = compatibleBaits.some((b) => b.id === draftBaitId)
      ? draftBaitId
      : compatibleBaits[0]?.id ?? draftBaitId;

    onConfirm({
      rodId: draftRodId,
      reelId: draftReelId,
      lineId: draftLineId,
      baitId: safeBaitId,
      floatId: draftFloatId || undefined,
      groundbaitAction,
      groundbaitBatchId,
    });
    onClose();
  };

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
              disabled={!canEditRig || save.ownedLineIds.length === 0}
              className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee] disabled:opacity-55"
            >
              {save.ownedLineIds.length === 0 ? (
                <option value="">Нет лески — купите в Магазине</option>
              ) : (
                save.ownedLineIds.map((id) => (
                  <option key={id} value={id}>
                    {LINE_BY_ID[id]?.name ?? id}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {draftRod.rigType === 'float' && (
          <div>
            <label htmlFor="quick-float" className="block text-[#a9baa9] mb-1">
              Поплавок
            </label>
            <select
              id="quick-float"
              value={draftFloatId}
              onChange={(e) => setDraftFloatId(e.target.value)}
              disabled={!canEditRig || ownedFloatIds.length === 0}
              className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee] disabled:opacity-55"
            >
              {ownedFloatIds.length === 0 ? (
                <option value="">Нет поплавка — купите в Магазине</option>
              ) : (
                ownedFloatIds.map((id) => (
                  <option key={id} value={id}>
                    {FLOAT_BY_ID[id]?.name ?? id}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="quick-bait" className="block text-[#a9baa9] mb-1">
            Наживка / Приманка ({RIG_LABELS[draftRod.rigType]})
          </label>
          <select
            id="quick-bait"
            data-testid="quick-bait-select"
            value={compatibleBaits.some((b) => b.id === draftBaitId) ? draftBaitId : compatibleBaits[0]?.id ?? ''}
            onChange={(e) => setDraftBaitId(e.target.value)}
            disabled={!canEditRig}
            className="w-full bg-[#101a15] border border-white/15 rounded-lg px-2.5 py-2 text-[#edf3ee] disabled:opacity-55"
          >
            {compatibleBaits.length === 0 ? (
              <option value="">Нет подходящей наживки — зайдите в магазин</option>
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

        <div className="pt-2 border-t border-white/10 text-[10px] text-[#9eb4a3] leading-snug">
          {tipText} Настройки звука, режима «Хардкор», чувствительности и графики перенесены в меню «Пауза».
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
  castDistanceM: number;
  lureDistanceM: number;
  castDepthM: number;
  floatDepthM: number;
  lureDepthM: number;
  spinningStyle: SpinningRetrieveStyle;
  fight: ActiveFightState | null;
  spotActivity: SpotActivityEvaluation;
  waterZone?: WaterZoneEvaluation;
  statusMessage: string | null;
  cameraMode: CameraMode;
  rodEquipped: boolean;
  boatRented: boolean;
  inBoat: boolean;
  boatAnchored: boolean;
  iceAvailable: boolean;
  iceThicknessCm: number;
  iceHoleDrilled: boolean;
  drillingProgress: number;
  warmthPct: number;
  hasIceTent: boolean;
  insideTent: boolean;
  hasAuger: boolean;
  iceHoleCount?: number;
  tipUpCount?: number;
  tipUpCapacity?: number;
  flaggedTipUpCount?: number;
  liveBaits?: Array<{ id: string; name: string; count: number }>;
  crayfishTrapCount?: number;
  crayfishTrapCapacity?: number;
  readyCrayfishTrapCount?: number;
  crayfishBaits?: Array<{ id: string; name: string; count: number }>;
  crayfishTrapsSummary?: Array<{ id: string; status: 'soaking' | 'ready'; remainingSec: number }>;
  currentZoneLabel?: string;
  currentSpeed?: number;
  headlampMode?: 'off' | 'flood' | 'beam';
  headlampPower?: number;
  onSetHeadlamp?: (mode: 'off' | 'flood' | 'beam', power: number) => void;
  secondaryRod?: {
    deployed: boolean;
    phase: 'idle' | 'waiting' | 'biting';
    distanceM: number;
    hookedLabel?: string;
  };
  onDeploySecondaryRod?: () => void;
  onRetrieveSecondaryRod?: () => void;
  onHookSecondaryRod?: () => void;
  onToggleCamera: () => void;
  onToggleRodEquipped: () => void;
  onOpenPhotoMode: () => void;
  onOpenPause: () => void;
  claimableQuestCount?: number;
  nearbyNpcName?: string | null;
  onTalkToNpc?: () => void;
  equippedEchoSounder?: EchoSounderItem | null;
  sonarProfile?: SonarProfile | null;
  onGoHome: () => void;
  onOpenHub: (tab?: 'waters' | 'quests' | 'achievements' | 'tournaments' | 'shop' | 'market' | 'craft' | 'work') => void;
  onOpenDiary: () => void;
  onRentOrBoardBoat: () => void;
  onToggleBoatAnchor: () => void;
  onExitBoat: () => void;
  onEnterSpearfishing: () => void;
  onDrillIceHole: () => void;
  onToggleIceTent: () => void;
  onIceJig: () => void;
  onPlaceTipUp?: (liveBaitId: string) => void;
  nodderRod?: ActiveNodderRod | null;
  onToggleNodderRod?: () => void;
  onHookNodderRod?: () => void;
  onCheckFlaggedTipUp?: () => void;
  onPlaceCrayfishTrap?: (baitId: string) => void;
  onCheckReadyCrayfishTrap?: () => void;
  onMoveInput: (x: number, y: number) => void;
  onPrimaryActionDown: () => void;
  onPrimaryActionUp: () => void;
  onUseLandingNet: () => void;
  onRetrieveLine: () => void;
  onChangeDrag: (drag: number) => void;
  onChangeFloatDepth: (depthM: number) => void;
  onChangeSpinningStyle: (style: SpinningRetrieveStyle) => void;
  onConfirmTackle: (payload: TackleConfirmPayload) => void;
  onAdvanceTime: () => void;
  onChangeBobberAmpuleMode?: (mode: BobberAmpuleMode) => void;
}

export function FishingHud({
  save,
  water,
  phase,
  castPower,
  castDistanceM,
  lureDistanceM,
  castDepthM,
  floatDepthM,
  lureDepthM,
  spinningStyle,
  fight,
  spotActivity,
  waterZone,
  statusMessage,
  cameraMode,
  rodEquipped,
  boatRented,
  inBoat,
  boatAnchored,
  iceAvailable,
  iceThicknessCm,
  iceHoleDrilled,
  drillingProgress,
  warmthPct,
  hasIceTent,
  insideTent,
  hasAuger,
  iceHoleCount = 0,
  tipUpCount = 0,
  tipUpCapacity = 0,
  flaggedTipUpCount = 0,
  liveBaits = [],
  crayfishTrapCount = 0,
  crayfishTrapCapacity = 0,
  readyCrayfishTrapCount = 0,
  crayfishBaits = [],
  crayfishTrapsSummary = [],
  currentZoneLabel = '',
  currentSpeed = 0,
  headlampMode = 'off',
  headlampPower = 0.85,
  onSetHeadlamp,
  secondaryRod,
  onDeploySecondaryRod,
  onRetrieveSecondaryRod,
  onHookSecondaryRod,
  nodderRod,
  onToggleNodderRod,
  onHookNodderRod,
  onToggleCamera,
  onToggleRodEquipped,
  onOpenPhotoMode,
  onOpenPause,
  claimableQuestCount = 0,
  nearbyNpcName = null,
  onTalkToNpc,
  equippedEchoSounder = null,
  sonarProfile = null,
  onGoHome,
  onOpenHub,
  onOpenDiary,
  onRentOrBoardBoat,
  onToggleBoatAnchor,
  onExitBoat,
  onEnterSpearfishing,
  onDrillIceHole,
  onToggleIceTent,
  onIceJig,
  onPlaceTipUp,
  onCheckFlaggedTipUp,
  onPlaceCrayfishTrap,
  onCheckReadyCrayfishTrap,
  onMoveInput,
  onPrimaryActionDown,
  onPrimaryActionUp,
  onUseLandingNet,
  onRetrieveLine,
  onChangeDrag,
  onChangeFloatDepth,
  onChangeSpinningStyle,
  onConfirmTackle,
  onAdvanceTime,
  onChangeBobberAmpuleMode,
}: FishingHudProps) {
  const [tackleOpen, setTackleOpen] = useState(false);
  const [tipUpPickerOpen, setTipUpPickerOpen] = useState(false);
  const [crayfishPickerOpen, setCrayfishPickerOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [instrumentsOpen, setInstrumentsOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 && window.innerHeight >= 460 : false,
  );
  const [instrumentTab, setInstrumentTab] = useState<'sonar' | 'depth'>('sonar');

  // Close popovers when rotating between landscape & portrait so depth/sonar never covers HUD buttons
  useEffect(() => {
    const handleViewportChange = () => {
      setInstrumentsOpen(false);
      setMoreMenuOpen(false);
      setWeatherOpen(false);
      setActionsOpen(false);
      setTackleOpen(false);
    };
    window.addEventListener('orientationchange', handleViewportChange);
    let lastPortrait = typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false;
    const onResize = () => {
      const isPortrait = window.innerHeight > window.innerWidth;
      if (isPortrait !== lastPortrait) {
        lastPortrait = isPortrait;
        handleViewportChange();
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('orientationchange', handleViewportChange);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const rod = ROD_BY_ID[save.equipped.rodId] ?? ROD_BY_ID['rod_float_bamboo'];
  const line = save.equipped.lineId ? LINE_BY_ID[save.equipped.lineId] ?? null : null;
  const bait = BAIT_BY_ID[save.equipped.baitId];
  const baitCount = bait?.isLure ? '∞' : String(save.baitInventory[save.equipped.baitId] ?? 0);
  const keepnetCap = evaluateKeepnetCapacity(save);
  const lureProfile = getLureDepthProfile(save.equipped.baitId);
  const activeBaitDepthM =
    rod.rigType === 'float' || rod.rigType === 'ice'
      ? Math.min(castDepthM, floatDepthM)
      : rod.rigType === 'feeder'
        ? castDepthM
        : phase === 'idle' || phase === 'charging'
          ? Math.min(Math.max(0.3, castDepthM - 0.1), lureProfile.cruiseDepthM)
          : Math.min(castDepthM, lureDepthM);

  const depthFraction = activeBaitDepthM / Math.max(0.5, castDepthM);
  const distFromBottomM = Math.max(0, castDepthM - activeBaitDepthM);
  const feedingLayerLabel =
    depthFraction <= 0.34 || activeBaitDepthM <= 0.7
      ? 'Поверхность'
      : distFromBottomM <= 0.65 || depthFraction >= 0.72
        ? 'У дна'
        : 'Толща воды';
  const depthMarkerPct = Math.round(Math.max(7, Math.min(93, depthFraction * 100)));

  const forecast = evaluateBiteForecast(
    water,
    save.weather,
    save.equipped,
    save.activeGroundbait,
    castDepthM,
    spotActivity.multiplier,
    spotActivity.label,
    spinningStyle,
    activeBaitDepthM,
  );

  const pressureArrow =
    save.weather.pressureTrend === 'rising'
      ? '↑'
      : save.weather.pressureTrend === 'falling'
        ? '↓'
        : '→';

  const isHardcore = Boolean(save.hardcoreMode);
  const spearAccess = canAccessSpearfishing(save);

  const primaryLabel =
    phase === 'idle'
      ? rod.rigType === 'ice' && iceAvailable
        ? iceHoleDrilled
          ? 'В лунку'
          : 'Бурить'
        : 'Забросить'
      : phase === 'charging'
        ? `Сила ${Math.round(castPower * 100)}%`
        : phase === 'casting'
          ? 'Летит...'
          : phase === 'biting'
            ? rod.rigType === 'spinning'
              ? 'ПРОВОДКА!'
              : 'ПОДМОТАТЬ!'
            : phase === 'waiting'
              ? rod.rigType === 'spinning'
                ? 'Проводка'
                : 'Подмотать'
              : 'МОТАТЬ';

  const primaryButtonClass =
    phase === 'biting'
      ? 'bg-[#e0522b] hover:bg-[#ef6139] text-white border-2 border-[#ffd494] shadow-2xl animate-pulse'
      : phase === 'fighting'
        ? 'bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] border-2 border-[#fff0c2]'
        : rod.rigType === 'spinning'
          ? 'bg-[#1f6a75] hover:bg-[#28818f] text-[#f2fafb] border border-[#82d9e4]/50'
          : rod.rigType === 'ice'
            ? 'bg-[#1c5978] hover:bg-[#257196] text-[#eef9ff] border border-[#8cd6f5]/55'
            : rod.rigType === 'feeder'
              ? 'bg-[#6b4d2a] hover:bg-[#825e35] text-[#faf5ec] border border-[#dfb885]/45'
              : 'bg-[#2a6b4e] hover:bg-[#347f5d] text-[#f4f7f2] border border-[#72b895]/45';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between gap-1.5 hud-safe-inset overflow-hidden">
      {/* TOP ROW: Compact 2-Line Status Bar (Left) + Grouped Utility Strip (Right) */}
      <div className="relative z-30 flex items-start justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        {/* Top-Left Compact World Readout (weather expands on click) */}
        <div className="relative pointer-events-auto min-w-0 max-w-[min(430px,60vw)] sm:max-w-[min(480px,56vw)]">
          <div className="hud-panel hud-compact-topcard rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="truncate font-display text-[13px] sm:text-base font-semibold text-[#f3f7f2] tracking-wide">
                  {water.name}
                </div>
                {iceAvailable && (
                  <span
                    data-testid="ice-mode-badge"
                    className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#9ee0fc]"
                  >
                    <Snowflake className="w-3 h-3 shrink-0" />
                    <span className="hidden sm:inline">Лёд {iceThicknessCm}см</span>
                  </span>
                )}
                {isHardcore && (
                  <span
                    data-testid="hardcore-badge"
                    className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#ffa78a]"
                    title="Режим «Хардкор»"
                  >
                    <Flame className="w-3 h-3 text-[#f27c54]" />
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onAdvanceTime}
                  title="Перемотать время суток"
                  className="text-[11px] sm:text-xs text-[#e0b65c] hover:text-[#f5d07a] cursor-pointer whitespace-nowrap font-mono-num"
                >
                  {formatTimeHours(save.weather.timeHours, save.weather.timeOfDay)}
                </button>
                <button
                  type="button"
                  data-testid="hud-weather-toggle"
                  aria-expanded={weatherOpen}
                  aria-label="Погода и условия клёва"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setWeatherOpen((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-0.5 text-[11px] text-[#bdd0c0] hover:text-white cursor-pointer whitespace-nowrap font-mono-num"
                >
                  {save.weather.condition === 'rain' || save.weather.condition === 'storm' ? (
                    <CloudRain className="w-3.5 h-3.5 text-[#8cc4e8]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#e6bc65]" />
                  )}
                  <span className="hidden sm:inline">{save.weather.temperatureC}°C</span>
                  {weatherOpen ? (
                    <ChevronUp className="w-3 h-3 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3 h-3 shrink-0" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5 text-[10px] sm:text-[11px] font-mono-num overflow-hidden">
              <span className="text-[#ebc267] font-bold whitespace-nowrap">
                {save.money.toLocaleString('ru-RU')} ₽
              </span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="text-[#b2ccb9] whitespace-nowrap">Ур. {save.level}</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span
                data-testid="hud-keepnet-status"
                title={`${keepnetCap.keepnet.name}: ${keepnetCap.currentWeightKg.toFixed(1)} / ${keepnetCap.maxWeightKg} кг`}
                className={`whitespace-nowrap truncate ${
                  keepnetCap.isFull
                    ? 'text-[#f26649] font-bold'
                    : keepnetCap.weightRatio >= 0.78
                      ? 'text-[#e8b654] font-semibold'
                      : 'text-[#9cc2ae]'
                }`}
              >
                {keepnetCap.currentWeightKg.toFixed(1)}/{keepnetCap.maxWeightKg} кг
              </span>
              <span aria-hidden="true" className="text-white/25 hidden sm:inline">·</span>
              <span
                className="hidden sm:inline text-[#d2e4d3] whitespace-nowrap"
                title={waterZone ? `${waterZone.name} — ${waterZone.tip}` : spotActivity.label}
              >
                Клёв {forecast.percent}%
                {spotActivity.status === 'hotspot' && (
                  <span className="ml-1 text-[#7fd19f] font-bold">Стая</span>
                )}
                {spotActivity.status === 'depleted' && (
                  <span className="ml-1 text-[#f08b65] font-bold">Выбито</span>
                )}
              </span>
              {water.currentStrength > 0.08 && currentZoneLabel && (
                <>
                  <span aria-hidden="true" className="text-white/25 hidden md:inline">·</span>
                  <span
                    data-testid="hud-current-badge"
                    className="hidden md:inline text-[#7cd6ed] whitespace-nowrap truncate"
                  >
                    {currentZoneLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          {weatherOpen && (
            <div
              data-testid="hud-weather-popover"
              className="mt-1.5 hud-panel rounded-xl px-3 py-2.5 text-[11px] text-[#cfe0d2] space-y-1.5 w-[min(270px,82vw)] shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 font-semibold text-white">
                <span>
                  {SEASON_LABELS[save.weather.season]} · {TIME_LABELS[save.weather.timeOfDay]}
                </span>
                <span className="font-mono-num text-[#e6bc65]">{save.weather.temperatureC}°C</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#b8ccbc] font-mono-num">
                <span>{WEATHER_LABELS[save.weather.condition]}</span>
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3 h-3" />
                  {save.weather.windSpeedMs} м/с
                  {save.weather.windDirection && (
                    <span className="text-[#8ad8ec] font-semibold ml-0.5">
                      {WIND_DIRECTION_LABELS[save.weather.windDirection]} {WIND_DIRECTION_ARROWS[save.weather.windDirection]}
                    </span>
                  )}
                </span>
              </div>
              {save.weather.windDirection && (
                <div className="text-[10px] text-[#9eb9c4] flex items-center justify-between gap-2">
                  <span>Ветер: {getWindDirectionEffectLabel(save.weather.windDirection)}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-[#b8ccbc] font-mono-num">
                <span className="inline-flex items-center gap-1">
                  <Gauge className="w-3 h-3" /> {save.weather.pressureMmHg} мм {pressureArrow}
                </span>
                <span className="text-[#8be0ad] font-semibold">Клёв: {forecast.percent}%</span>
              </div>
              {(() => {
                const jump = describePressureJump(save.weather.pressureDeltaMmHg);
                const jumpColor =
                  jump.tone === 'warn'
                    ? 'text-[#ff9c7a]'
                    : jump.tone === 'good'
                      ? 'text-[#8be0ad]'
                      : 'text-[#e8c673]';
                const curve = computeHourlyBiteCurve(save.weather, water);
                return (
                  <div className="pt-1 border-t border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono-num">
                      <span className="text-[#a8bfb0]">Скачок: {formatPressureDelta(save.weather.pressureDeltaMmHg)}</span>
                      <span className={`font-semibold ${jumpColor}`}>{jump.label}</span>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[9.5px] text-[#95b0a2] mb-0.5">
                        <span>Активность клёва по часам</span>
                        <span className="font-mono-num text-[#d8e8dc]">00 · 12 · 23</span>
                      </div>
                      <div
                        data-testid="hud-hourly-bite-chart"
                        className="flex items-end gap-[2px] h-8 px-1 pt-1 rounded-md bg-black/30 border border-white/10"
                      >
                        {curve.map((pt) => {
                          const barColor = pt.isCurrent
                            ? '#ffd466'
                            : pt.activity >= 70
                              ? '#65d696'
                              : pt.activity >= 48
                                ? '#6fb6c9'
                                : '#5e6f78';
                          return (
                            <div
                              key={pt.hour}
                              title={`${pt.label}: ${pt.activity}%`}
                              className="flex-1 rounded-t-[1px]"
                              style={{
                                height: `${Math.max(16, pt.activity)}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}
              {waterZone && (
                <div className="pt-1.5 border-t border-white/10 text-[10px] leading-snug">
                  <span data-testid="hud-water-zone" className="font-semibold text-[#8ed8e6]">
                    {waterZone.name}
                  </span>
                  <span className="text-[#a9bfb0]"> — {waterZone.tip}</span>
                </div>
              )}
              {spotActivity.status !== 'normal' && (
                <div className="text-[10px] font-semibold text-[#e6c473]">
                  Точка: {spotActivity.label}
                </div>
              )}
              {water.currentStrength > 0.08 && (
                <div className="text-[10px] font-mono-num text-[#8ad8ec] flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <span>{currentZoneLabel || 'Течение реки'}</span>
                  <span>{currentSpeed.toFixed(1)} м/с</span>
                </div>
              )}
              {onChangeBobberAmpuleMode && (
                <div className="pt-1.5 border-t border-white/10 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-[#bfd2c3]">
                    <span>Ампула на поплавке</span>
                    <span className="font-semibold text-[#9ef27a]">
                      {(save.bobberAmpuleMode ?? 'auto') === 'off'
                        ? 'Выкл'
                        : (save.bobberAmpuleMode ?? 'auto') === 'on'
                          ? 'Вкл'
                          : 'Ночь'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'off', label: 'Выкл' },
                        { id: 'auto', label: 'Ночь' },
                        { id: 'on', label: 'Вкл' },
                      ] as const
                    ).map((opt) => {
                      const active = (save.bobberAmpuleMode ?? 'auto') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`hud-ampule-${opt.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeBobberAmpuleMode(opt.id);
                          }}
                          className={`py-1 px-1.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                            active
                              ? opt.id === 'off'
                                ? 'bg-[#3b4a42] text-white'
                                : 'bg-[#5ec243] text-[#0c1a0a]'
                              : 'bg-black/30 text-[#b7cbbd] hover:bg-white/10'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Controls (4 buttons instead of 7) */}
        <div className="relative flex items-center justify-end gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-open-hub"
            onClick={(e) => {
              e.currentTarget.blur();
              setMoreMenuOpen(false);
              onOpenHub('waters');
            }}
            aria-label="Карта, магазины и работа"
            className="hud-panel hud-compact-utility-btn hover:border-[#d4a853]/60 px-2 sm:px-3 h-9 sm:h-10 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#f0f5f0] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Map className="w-4 h-4 text-[#d4a853] shrink-0" />
            <span className="hidden sm:inline">База</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-open-quests"
            onClick={(e) => {
              e.currentTarget.blur();
              setMoreMenuOpen(false);
              onOpenHub('quests');
            }}
            aria-label="Квесты и задания"
            title="Ежедневные, недельные и месячные квесты"
            className="hud-panel hud-compact-utility-btn hover:border-[#d4a853]/60 relative px-2 sm:px-2.5 md:px-3 h-9 sm:h-10 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-[#f0f5f0] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ScrollText className="w-4 h-4 text-[#e8bc5c] shrink-0" />
            <span className="hidden md:inline">Квесты</span>
            {claimableQuestCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#e0522b] text-[10px] font-bold text-white flex items-center justify-center">
                {claimableQuestCount}
              </span>
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-more-menu-btn"
              aria-expanded={moreMenuOpen}
              aria-label="Ещё меню"
              title="Домой, справочник, камера, фото"
              onClick={(e) => {
              e.currentTarget.blur();
              setMoreMenuOpen((v) => !v);
              setWeatherOpen(false);
              setActionsOpen(false);
              setTackleOpen(false);
            }}
              className={`hud-panel hud-compact-utility-icon hover:border-[#d4a853]/60 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0 ${
                moreMenuOpen ? 'border-[#d4a853]/75 text-white' : ''
              }`}
            >
              <LayoutGrid className="w-4 h-4 text-[#a9ccb5]" />
            </button>

            {moreMenuOpen && (
              <div
                data-testid="hud-more-menu"
                className="absolute right-0 top-full mt-1.5 z-40 hud-panel rounded-xl p-1.5 w-44 shadow-2xl space-y-1 text-xs"
              >
                <button
                  type="button"
                  data-testid="hud-go-home"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onGoHome();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-white/10 text-left font-semibold text-[#f0f5f0] flex items-center gap-2 cursor-pointer"
                >
                  <Home className="w-4 h-4 text-[#d4a853] shrink-0" />
                  <span>Домой к гаражу</span>
                </button>
                <button
                  type="button"
                  data-testid="hud-open-diary"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onOpenDiary();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-white/10 text-left font-semibold text-[#f0f5f0] flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#87c7a3] shrink-0" />
                  <span>Справочник рыб</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onToggleCamera();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-white/10 text-left font-semibold text-[#f0f5f0] flex items-center gap-2 cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-[#d4a853] shrink-0" />
                  <span>Вид: {cameraMode === 'first_person' ? '1-е лицо' : '3-е лицо'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onOpenPhotoMode();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-white/10 text-left font-semibold text-[#f0f5f0] flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#d4a853] shrink-0" />
                  <span>Фоторежим</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-pause-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              setMoreMenuOpen(false);
              onOpenPause();
            }}
            aria-label="Пауза и настройки"
            className="hud-panel hud-compact-utility-icon hover:border-[#d4a853]/60 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#dce6dd] cursor-pointer shrink-0"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CENTER PLAYFIELD: Clear 3D lake view + contextual prompts + Unified Collapsible Instruments Dock */}
      <div className="flex-1 min-h-0 relative flex flex-col items-center justify-center gap-1.5 pointer-events-none overflow-hidden">
        {/* Contextual NPC Angler Prompt — appears ONLY when standing close to an angler */}
        {phase === 'idle' && nearbyNpcName && onTalkToNpc && (
          <button
            type="button"
            data-testid="hud-talk-npc-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onTalkToNpc();
            }}
            className="pointer-events-auto absolute left-0 top-1 sm:top-2 z-10 hud-panel rounded-xl px-3 py-1.5 sm:py-2 flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer border-[#e8bc5c]/75 text-[#fff2cd] bg-[#2a2312]/90 shadow-lg"
          >
            <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#f3c862]" />
            <span>Поговорить: {nearbyNpcName} [E]</span>
          </button>
        )}

        {statusMessage && (
          <div className="absolute top-12 sm:top-2 left-1/2 -translate-x-1/2 hud-panel-warm px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold text-[#f8e7c4] text-center max-w-[min(280px,84vw)] sm:max-w-md shrink-0 pointer-events-none z-20">
            {statusMessage}
          </div>
        )}

        {phase === 'biting' && !isHardcore && (
          <div
            data-testid="bite-alert-banner"
            className="bg-[#c93e1d] border-2 border-[#ffd894] px-4 py-1.5 sm:px-5 sm:py-2 rounded-xl font-display text-lg sm:text-2xl font-bold tracking-wider text-white shadow-2xl shrink-0"
          >
            КЛЮЁТ! ЖМИТЕ ПОДМОТАТЬ!
          </div>
        )}

        {phase === 'fighting' && fight && (
          <div
            data-testid="fight-status-panel"
            className="hud-panel-warm hud-compact-fight absolute left-0 top-1 sm:top-2 rounded-xl px-2.5 py-2 sm:px-3 sm:py-2.5 w-[min(208px,54vw)] sm:w-[228px] pointer-events-auto shrink-0 z-10"
          >
            <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold mb-0.5">
              <span className="text-[#f5d58e] truncate">Вываживание</span>
              <span className="font-mono-num text-[#d5e3d7] shrink-0 ml-1.5">
                {fight.distanceM.toFixed(1)} м
              </span>
            </div>
            {fight.behaviorHint && (
              <div
                data-testid="fight-behavior-hint"
                className={`text-[10px] font-semibold mb-1 truncate ${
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
            {fight.overloadWarning && (
              <div
                data-testid="fight-overload-warning"
                className={`text-[9px] sm:text-[10px] font-bold mb-1 truncate ${
                  fight.overloadWarning === 'overloaded' ? 'text-[#ff8569]' : 'text-[#f2c464]'
                }`}
              >
                {fight.overloadWarning === 'overloaded'
                  ? `Перегруз (${fight.weakestGearLabel ?? 'Снасть'})!`
                  : `На пределе (${fight.weakestGearLabel ?? 'Снасть'})`}
              </div>
            )}

            {/* Compact Line Tension Bar */}
            <div className="mb-1">
              <div className="flex justify-between text-[9px] sm:text-[10px] text-[#c7d6c9] mb-0.5">
                <span>Натяжение</span>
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
              <div className="h-1.5 bg-black/55 rounded-full overflow-hidden border border-white/15">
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

            {/* Compact Fish Stamina Bar */}
            <div className="mb-1">
              <div className="flex justify-between text-[9px] sm:text-[10px] text-[#c7d6c9] mb-0.5">
                <span>Силы</span>
                <span className="font-mono-num">
                  {Math.round((fight.fishStamina / Math.max(1, fight.maxStamina)) * 100)}%
                </span>
              </div>
              <div className="h-1 bg-black/50 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#68a8d8]"
                  style={{
                    width: `${Math.round((fight.fishStamina / Math.max(1, fight.maxStamina)) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Compact Reel Drag Control */}
            <div className="flex items-center gap-1.5 text-[10px] text-[#d6e0d7]">
              <label htmlFor="drag-slider" className="whitespace-nowrap font-mono-num">
                Фрикц. {Math.round(fight.dragSetting * 100)}%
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
            />
          )}

          <div className="flex flex-col sm:flex-row sm:items-end gap-1.5 sm:gap-2.5">
            <button
              type="button"
              data-testid="quick-tackle-toggle"
              onClick={() => {
                setTackleOpen((v) => !v);
                setActionsOpen(false);
              }}
              aria-expanded={tackleOpen}
              className="sm:order-2 hud-panel hover:border-[#d4a853]/60 rounded-xl px-2 py-1.5 sm:px-3 sm:py-2 text-left cursor-pointer max-w-[126px] sm:max-w-[195px]"
            >
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#e6be6c] truncate">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Снасть: {RIG_LABELS[rod.rigType]}</span>
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#c8d8ca] mt-0.5 truncate">
                {bait?.name ?? '—'} ({baitCount}) · {line ? `${line.strengthKg}кг` : 'нет лески!'}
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

          {iceAvailable && flaggedTipUpCount > 0 && onCheckFlaggedTipUp && phase !== 'fighting' && (
            <button
              type="button"
              data-testid="tipup-flag-alert-btn"
              onClick={onCheckFlaggedTipUp}
              className="rounded-xl px-3 py-1.5 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer bg-[#d12f24] hover:bg-[#e63c30] text-white border border-[#ffb3ad] shadow-lg animate-pulse"
            >
              <Flag className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>ФЛАЖОК ({flaggedTipUpCount})! Проверить</span>
            </button>
          )}

          {readyCrayfishTrapCount > 0 && onCheckReadyCrayfishTrap && phase !== 'fighting' ? (
            <button
              type="button"
              data-testid="crayfish-ready-alert-btn"
              onClick={onCheckReadyCrayfishTrap}
              className="rounded-xl px-3 py-1.5 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer bg-[#c96c24] hover:bg-[#e07d2f] text-white border border-[#ffd8ad] shadow-lg animate-pulse"
            >
              <Anchor className="w-3.5 h-3.5 shrink-0" />
              <span>РАКОЛОВКА ({readyCrayfishTrapCount}) ГОТОВА! Вынуть</span>
            </button>
          ) : (
            crayfishTrapsSummary.length > 0 &&
            phase !== 'fighting' &&
            (() => {
              const minSec = Math.max(
                1,
                Math.min(...crayfishTrapsSummary.map((t) => t.remainingSec || 1)),
              );
              const pct = Math.max(8, Math.min(95, Math.round(((30 - minSec) / 30) * 100)));
              return (
                <div
                  data-testid="crayfish-soaking-pill"
                  className="hud-panel rounded-xl px-2.5 py-1.5 text-[11px] text-[#ffd8a8] border border-[#e39b56]/45 flex items-center gap-2"
                >
                  <Anchor className="w-3.5 h-3.5 shrink-0 text-[#f2a359]" />
                  <div className="min-w-[104px]">
                    <div className="flex items-center justify-between gap-2 font-mono-num leading-none mb-1">
                      <span className="font-semibold">Раколовка ({crayfishTrapsSummary.length})</span>
                      <span className="text-[#f5c76e]">~{minSec} сек</span>
                    </div>
                    <div className="h-1 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#e39b56] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })()
          )}

          {secondaryRod?.deployed && secondaryRod.phase === 'biting' && onHookSecondaryRod && phase !== 'fighting' ? (
            <button
              type="button"
              data-testid="secondary-rod-bite-btn"
              onClick={onHookSecondaryRod}
              className="rounded-xl px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer bg-[#e66a1c] hover:bg-[#ff7a24] text-white border-2 border-[#fff0b8] shadow-2xl animate-pulse"
            >
              <Bell className="w-4 h-4 shrink-0 animate-bounce" />
              <span>ДОНКА #2: ПОКЛЁВКА! Подсечь</span>
            </button>
          ) : (
            secondaryRod?.deployed &&
            phase !== 'fighting' && (
              <div
                data-testid="secondary-rod-waiting-pill"
                className="hud-panel rounded-xl px-2.5 py-1 text-[11px] text-[#c7d9cb] border border-white/15 flex items-center gap-1.5"
              >
                <Bell className="w-3.5 h-3.5 shrink-0 text-[#86e0a5]" />
                <span>Донка #2 ждёт ({secondaryRod.distanceM} м)</span>
              </div>
            )
          )}

          {nodderRod && iceAvailable && onHookNodderRod && phase !== 'fighting' && (() => {
            const isBite = nodderRod.status === 'bite_lift' || nodderRod.status === 'bite_dip';
            const isNibble = nodderRod.status === 'nibble';
            const tipY = 14 - nodderRod.deflection * 10;
            return (
              <button
                type="button"
                data-testid="nodder-rod-widget"
                onClick={isBite ? onHookNodderRod : onToggleNodderRod}
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-2 cursor-pointer border shadow-lg transition-colors ${
                  isBite
                    ? 'bg-[#2a86b3] hover:bg-[#359ed1] text-white border-[#c8f0ff] animate-pulse'
                    : isNibble
                      ? 'bg-[#173342]/95 text-[#ffe1a6] border-[#f0b958]/70'
                      : 'bg-[#0e202b]/90 text-[#b4d9eb] border-[#7fd2f5]/35 hover:border-[#7fd2f5]/65'
                }`}
                title={isBite ? 'Подсечь на кивок!' : 'Убрать зимнюю удочку с кивком'}
              >
                <svg width="34" height="28" viewBox="0 0 34 28" aria-hidden="true" className="shrink-0">
                  <line x1="2" y1="14" x2="14" y2="14" stroke="#8fb8cc" strokeWidth="2.5" strokeLinecap="round" />
                  <path
                    d={`M 14 14 Q 23 ${14 - nodderRod.deflection * 4} 31 ${tipY}`}
                    fill="none"
                    stroke={isBite ? '#ff7043' : isNibble ? '#ffd466' : '#a8e6ff'}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="31" cy={tipY} r="2.6" fill={isBite ? '#ff5722' : '#ffd466'} />
                  <line x1="31" y1={tipY} x2="31" y2="27" stroke="rgba(220,245,255,0.55)" strokeWidth="1" />
                </svg>
                <span>
                  {isBite
                    ? nodderRod.status === 'bite_lift'
                      ? 'КИВОК ВВЕРХ! Подсечь'
                      : 'КИВОК ВНИЗ! Подсечь'
                    : isNibble
                      ? 'Шевелит кивок...'
                      : 'Кивок в лунке'}
                </span>
              </button>
            );
          })()}

          {phase === 'idle' && (
            <div className="relative z-40 flex items-center gap-1.5">
              <button
                type="button"
                data-testid="hud-actions-toggle"
                aria-expanded={actionsOpen}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActionsOpen((v) => !v);
                  setTackleOpen(false);
                }}
                className={`hud-panel rounded-xl px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  actionsOpen ? 'border-[#d4a853]/75 text-white' : 'text-[#dbe8dd] hover:border-[#d4a853]/60'
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-[#d4a853] shrink-0" />
                <span>Действия</span>
                {iceAvailable && (
                  <span
                    data-testid="ice-warmth-meter"
                    className={`font-mono-num ml-0.5 ${warmthPct < 30 ? 'text-[#ffb4a2] font-bold' : 'text-[#9ee0fc]'}`}
                  >
                    · {Math.round(warmthPct)}%
                  </span>
                )}
              </button>

              {actionsOpen && (
                <div
                  data-testid="hud-actions-popover"
                  className="absolute bottom-full left-0 mb-2 z-50 bg-[#0e1914] border border-[#d4a853]/45 rounded-xl p-2 w-52 shadow-2xl space-y-1.5"
                >
                  {iceAvailable ? (
                    <>
                      <button
                        type="button"
                        data-testid="ice-drill-btn"
                        onClick={() => {
                          setActionsOpen(false);
                          onDrillIceHole();
                        }}
                        className={`w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10 ${
                          iceHoleDrilled ? 'text-[#a8e5ff]' : hasAuger ? 'text-[#f3dfb0]' : 'text-[#d6967a]'
                        }`}
                      >
                        <Snowflake className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {drillingProgress > 0 && drillingProgress < 1
                            ? `Бурим... ${Math.round(drillingProgress * 100)}%`
                            : iceHoleDrilled
                              ? 'Новая лунка'
                              : 'Бурить лунку'}
                        </span>
                      </button>

                      {hasIceTent && iceHoleDrilled && (
                        <button
                          type="button"
                          data-testid="ice-tent-btn"
                          onClick={() => {
                            setActionsOpen(false);
                            onToggleIceTent();
                          }}
                          className={`w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10 ${
                            insideTent ? 'text-[#ffcca0]' : 'text-[#cfe6f2]'
                          }`}
                        >
                          <Tent className="w-3.5 h-3.5 shrink-0" />
                          <span>{insideTent ? 'Убрать палатку' : 'Поставить палатку'}</span>
                        </button>
                      )}

                      {iceHoleDrilled && onToggleNodderRod && (
                        <button
                          type="button"
                          data-testid="ice-nodder-btn"
                          onClick={() => {
                            setActionsOpen(false);
                            onToggleNodderRod();
                          }}
                          className={`w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10 ${
                            nodderRod ? 'text-[#ffd466]' : 'text-[#a8e5ff]'
                          }`}
                        >
                          <Snowflake className="w-3.5 h-3.5 shrink-0" />
                          <span>{nodderRod ? 'Убрать удочку с кивком' : 'Удочка с кивком'}</span>
                        </button>
                      )}

                      {onPlaceTipUp && (
                        <div className="relative">
                          <button
                            type="button"
                            data-testid="ice-place-tipup-btn"
                            onClick={() => {
                              if (liveBaits.length === 1 && tipUpCapacity > tipUpCount && iceHoleDrilled) {
                                onPlaceTipUp(liveBaits[0].id);
                                setActionsOpen(false);
                              } else {
                                setTipUpPickerOpen((v) => !v);
                              }
                            }}
                            className={`w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10 ${
                              tipUpCapacity > 0 && tipUpCount < tipUpCapacity ? 'text-[#ffd2a6]' : 'text-[#b7c4be]'
                            }`}
                          >
                            <Flag className="w-3.5 h-3.5 shrink-0 text-[#f26b5e]" />
                            <span>
                              Жерлицы {tipUpCount}/{tipUpCapacity}
                            </span>
                          </button>

                          {tipUpPickerOpen && (
                            <div
                              data-testid="tipup-bait-picker"
                              className="mt-1.5 hud-panel-warm rounded-xl p-2 border border-[#e67e22]/55 space-y-1.5"
                            >
                              <div className="text-[11px] font-bold text-[#ffd2a6]">
                                Поставить жерлицу (лунок: {iceHoleCount})
                              </div>
                              {tipUpCapacity <= 0 ? (
                                <p className="text-[11px] text-[#c4b5a6]">
                                  Купите набор жерлиц в Магазине → «Зимняя ловля».
                                </p>
                              ) : !iceHoleDrilled ? (
                                <p className="text-[11px] text-[#c4b5a6]">
                                  Сначала пробурите лунку ледобуром!
                                </p>
                              ) : tipUpCount >= tipUpCapacity ? (
                                <p className="text-[11px] text-[#c4b5a6]">
                                  Все {tipUpCapacity} жерлицы уже стоят на льду.
                                </p>
                              ) : liveBaits.length === 0 ? (
                                <p className="text-[11px] text-[#c4b5a6]">
                                  Нет живца! Купите в Магазине → «Зимняя ловля».
                                </p>
                              ) : (
                                liveBaits.map((lb) => (
                                  <button
                                    key={lb.id}
                                    type="button"
                                    data-testid={`place-tipup-with-${lb.id}`}
                                    onClick={() => {
                                      onPlaceTipUp(lb.id);
                                      setTipUpPickerOpen(false);
                                      setActionsOpen(false);
                                    }}
                                    className="w-full px-2 py-1.5 rounded-lg bg-[#1c2620] hover:bg-[#2a3b30] border border-white/10 text-left text-[11px] font-semibold text-[#edf3ee] flex items-center justify-between cursor-pointer"
                                  >
                                    <span className="truncate">{lb.name}</span>
                                    <span className="font-mono-num text-[#e8bc5c] ml-1.5">{lb.count}</span>
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="px-2.5 py-1 text-[10px] font-mono-num text-[#b7d8e6] flex items-center gap-1.5">
                        <Thermometer className="w-3.5 h-3.5 shrink-0" />
                        <span>Тепло рыбака: {Math.round(warmthPct)}%</span>
                      </div>
                    </>
                  ) : !inBoat ? (
                    <button
                      type="button"
                      data-testid="boat-action-btn"
                      onClick={() => {
                        setActionsOpen(false);
                        onRentOrBoardBoat();
                      }}
                      className="w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold text-[#f3dfb0] flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10"
                    >
                      <Ship className="w-3.5 h-3.5 text-[#d4a853] shrink-0" />
                      <span>{boatRented ? 'Сесть в лодку' : `Лодка (${BOAT_RENTAL_COST} ₽)`}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        data-testid="boat-anchor-btn"
                        onClick={() => {
                          setActionsOpen(false);
                          onToggleBoatAnchor();
                        }}
                        className={`w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10 ${
                          boatAnchored ? 'text-[#8ef0b2]' : 'text-[#e8d9b4]'
                        }`}
                      >
                        <Anchor className="w-3.5 h-3.5 shrink-0" />
                        <span>{boatAnchored ? 'С якоря (плыть)' : 'На якорь (ловить)'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="boat-exit-btn"
                        onClick={() => {
                          setActionsOpen(false);
                          onExitBoat();
                        }}
                        className="w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold text-[#d2dfd4] text-left cursor-pointer bg-white/5 hover:bg-white/10"
                      >
                        Выйти на пирс
                      </button>
                    </>
                  )}

                  {!iceAvailable && (
                    <>
                      {onPlaceCrayfishTrap && (
                        <div className="relative">
                          <button
                            type="button"
                            data-testid="place-crayfish-trap-btn"
                            onClick={() => {
                              if (
                                crayfishBaits.length === 1 &&
                                crayfishTrapCapacity > crayfishTrapCount &&
                                crayfishTrapCount === 0
                              ) {
                                onPlaceCrayfishTrap(crayfishBaits[0].id);
                                setActionsOpen(false);
                              } else {
                                setCrayfishPickerOpen((v) => !v);
                              }
                            }}
                            className={`w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10 ${
                              readyCrayfishTrapCount > 0
                                ? 'text-[#a6f0b9]'
                                : crayfishTrapCapacity > 0 && crayfishTrapCount < crayfishTrapCapacity
                                  ? 'text-[#ffd0a1]'
                                  : 'text-[#b7c4be]'
                            }`}
                          >
                            <Anchor className="w-3.5 h-3.5 shrink-0 text-[#f2a359]" />
                            <span className="truncate">
                              {crayfishTrapCapacity <= 0
                                ? 'Раколовки (купить в Магазине)'
                                : `Раколовки ${crayfishTrapCount}/${crayfishTrapCapacity}`}
                            </span>
                          </button>

                          {crayfishPickerOpen && (
                            <div
                              data-testid="crayfish-bait-picker"
                              className="mt-1.5 hud-panel-warm rounded-xl p-2 border border-[#e39b56]/55 space-y-1.5"
                            >
                              <div className="text-[11px] font-bold text-[#ffd2a6]">
                                Как работают раколовки
                              </div>
                              <p className="text-[10.5px] leading-snug text-[#d9c7b4]">
                                1. Купите раколовку и приманку. 2. Поставьте здесь. 3. Ловите рыбу — через 15–30 сек появится кнопка «РАКОЛОВКА! Вынуть».
                              </p>

                              {crayfishTrapsSummary.length > 0 && (
                                <div className="space-y-1 pt-1 border-t border-white/10">
                                  {crayfishTrapsSummary.map((tr, idx) => {
                                    const pct =
                                      tr.status === 'ready'
                                        ? 100
                                        : Math.max(6, Math.min(96, Math.round(((30 - tr.remainingSec) / 30) * 100)));
                                    return (
                                      <div
                                        key={tr.id}
                                        className="rounded-lg bg-black/25 border border-white/10 px-2 py-1.5 space-y-1"
                                      >
                                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                                          <span className="font-semibold text-[#edf3ee]">
                                            Раколовка #{idx + 1}
                                          </span>
                                          {tr.status === 'ready' ? (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                onCheckReadyCrayfishTrap?.();
                                                setCrayfishPickerOpen(false);
                                                setActionsOpen(false);
                                              }}
                                              className="px-1.5 py-0.5 rounded bg-[#4c9a63] hover:bg-[#5eb376] text-[#0f1c13] font-bold cursor-pointer"
                                            >
                                              ГОТОВА! Вынуть
                                            </button>
                                          ) : (
                                            <span className="font-mono-num text-[#f2c464]">
                                              ~{Math.max(1, tr.remainingSec)} сек
                                            </span>
                                          )}
                                        </div>
                                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                                          <div
                                            className={`h-full rounded-full transition-all duration-300 ${
                                              tr.status === 'ready' ? 'bg-[#7ce098]' : 'bg-[#e39b56]'
                                            }`}
                                            style={{ width: `${pct}%` }}
                                          />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {crayfishTrapCapacity <= 0 ? (
                                <p className="text-[11px] text-[#c4b5a6] pt-0.5">
                                  Снасти ещё нет — откройте Магазин → «Раколовки».
                                </p>
                              ) : crayfishTrapCount >= crayfishTrapCapacity ? (
                                <p className="text-[11px] text-[#c4b5a6] pt-0.5">
                                  Все {crayfishTrapCapacity} раколовки уже стоят в воде.
                                </p>
                              ) : crayfishBaits.length === 0 ? (
                                <p className="text-[11px] text-[#c4b5a6] pt-0.5">
                                  Нет приманки! Купите в Магазине → «Раколовки».
                                </p>
                              ) : (
                                <div className="space-y-1 pt-0.5">
                                  <div className="text-[10.5px] font-semibold text-[#ffd2a6]">
                                    Выберите приманку для установки:
                                  </div>
                                  {crayfishBaits.map((cb) => (
                                    <button
                                      key={cb.id}
                                      type="button"
                                      data-testid={`place-crayfish-with-${cb.id}`}
                                      onClick={() => {
                                        onPlaceCrayfishTrap(cb.id);
                                        setCrayfishPickerOpen(false);
                                        setActionsOpen(false);
                                      }}
                                      className="w-full px-2 py-1.5 rounded-lg bg-[#1c2620] hover:bg-[#2a3b30] border border-white/10 text-left text-[11px] font-semibold text-[#edf3ee] flex items-center justify-between cursor-pointer"
                                    >
                                      <span className="truncate">{cb.name}</span>
                                      <span className="font-mono-num text-[#e8bc5c] ml-1.5">{cb.count}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        data-testid="spearfishing-entry-btn"
                        onClick={() => {
                          setActionsOpen(false);
                          onEnterSpearfishing();
                        }}
                        className={`w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10 ${
                          spearAccess.allowed ? 'text-[#9ee8f2]' : 'text-[#9eb4a5]'
                        }`}
                      >
                        <Waves className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {save.level < SPEARFISHING_UNLOCK_LEVEL
                            ? `ПО (Ур. ${SPEARFISHING_UNLOCK_LEVEL})`
                            : spearAccess.allowed
                              ? 'Нырок (подвод. охота)'
                              : 'ПО (нужно снаряж.)'}
                        </span>
                      </button>
                    </>
                  )}

                  {onSetHeadlamp && (
                    <div className="rounded-lg bg-white/5 px-2.5 py-2 space-y-1.5 border border-white/8">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#f3dfb0]">
                        <span className="flex items-center gap-1.5">
                          <Flashlight className="w-3.5 h-3.5 text-[#f0c766] shrink-0" />
                          Фонарик
                        </span>
                        <span className="text-[10px] font-mono-num text-[#9eb4a5]">
                          {headlampMode === 'off' ? 'Выкл' : `${Math.round(headlampPower * 100)}%`}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {([
                          { id: 'off', label: 'Выкл' },
                          { id: 'flood', label: 'Широкий' },
                          { id: 'beam', label: 'Дальний' },
                        ] as const).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            data-testid={`headlamp-${m.id}`}
                            onClick={() => onSetHeadlamp(m.id, headlampPower)}
                            className={`px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer ${
                              headlampMode === m.id
                                ? 'bg-[#d49a38] text-[#111914]'
                                : 'bg-white/8 text-[#c9d9cd] hover:bg-white/14'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                      {headlampMode !== 'off' && (
                        <input
                          type="range"
                          min={0.35}
                          max={1.4}
                          step={0.05}
                          value={headlampPower}
                          aria-label="Яркость фонарика"
                          onChange={(e) => onSetHeadlamp(headlampMode, Number(e.target.value))}
                          className="w-full accent-[#e8bc5c] cursor-pointer"
                        />
                      )}
                    </div>
                  )}

                  {!iceAvailable && onDeploySecondaryRod && onRetrieveSecondaryRod && (
                    <button
                      type="button"
                      data-testid="secondary-rod-toggle-btn"
                      onClick={() => {
                        if (secondaryRod?.deployed) {
                          onRetrieveSecondaryRod();
                        } else {
                          onDeploySecondaryRod();
                        }
                        setActionsOpen(false);
                      }}
                      className={`w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold flex items-center justify-between gap-2 cursor-pointer bg-white/5 hover:bg-white/10 ${
                        secondaryRod?.deployed ? 'text-[#8ef0b2]' : 'text-[#e8d9b4]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Bell className="w-3.5 h-3.5 shrink-0 text-[#e8bc5c]" />
                        <span>
                          {secondaryRod?.deployed
                            ? `Вынуть донку #2 (${secondaryRod.distanceM} м)`
                            : 'Поставить 2-ю донку'}
                        </span>
                      </span>
                    </button>
                  )}

                  {nearbyNpcName && onTalkToNpc && (
                    <button
                      type="button"
                      data-testid="hud-talk-npc-menu-btn"
                      onClick={() => {
                        setActionsOpen(false);
                        onTalkToNpc();
                      }}
                      className="w-full rounded-lg px-2.5 py-2 text-[11px] font-semibold text-[#e6cf93] flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#f0c766] shrink-0" />
                      <span>Поговорить: {nearbyNpcName}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Right: Minimal Rig Telemetry + Cast/Hook/Reel Actions + 360° Joystick */}
        <div className="flex flex-col items-end gap-1 sm:gap-1.5 pointer-events-auto">
          {phase !== 'fighting' && (
            <>
              {rod.rigType === 'float' && (
                <div
                  data-testid="rig-hud-float"
                  className="hud-panel hud-compact-rig-strip rounded-xl px-2.5 py-1 border-[#d4a853]/35 flex items-center gap-1.5 text-[10px] sm:text-xs font-mono-num"
                >
                  <span className="font-semibold text-[#f0cb78] whitespace-nowrap">
                    Поплавок ·{' '}
                    {phase === 'biting'
                      ? 'Клюёт!'
                      : phase === 'waiting'
                        ? 'На волне'
                        : `${floatDepthM.toFixed(1)} м`}
                  </span>
                </div>
              )}

              {rod.rigType === 'spinning' && (
                <div
                  data-testid="rig-hud-spinning"
                  className="hud-panel hud-compact-rig-strip rounded-xl px-2 py-1 sm:px-3 sm:py-1.5 border-[#6ec2cf]/45 flex flex-col items-end gap-1 text-[10px] sm:text-xs"
                >
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'steady', label: 'Равномерная' },
                        { id: 'jig', label: 'Ступенька' },
                        { id: 'twitch', label: 'Твичинг' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        data-testid={`spin-style-${st.id}`}
                        onClick={() => onChangeSpinningStyle(st.id)}
                        className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                          spinningStyle === st.id
                            ? 'bg-[#21727e] text-white'
                            : 'bg-[#101c18] text-[#9ebcc2] hover:text-white'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                  {(phase === 'waiting' || phase === 'biting') && (
                    <div className="w-full flex items-center gap-2 font-mono-num text-[10px]">
                      <span className="text-[#8ad3de] whitespace-nowrap">
                        Дист: {lureDistanceM.toFixed(1)}/{castDistanceM.toFixed(0)} м
                      </span>
                      <div className="flex-1 h-1.5 bg-black/55 rounded-full overflow-hidden min-w-[60px]">
                        <div
                          className="h-full bg-[#5ec5d4]"
                          style={{
                            width: `${Math.min(100, Math.max(4, Math.round((lureDistanceM / Math.max(1, castDistanceM)) * 100)))}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {rod.rigType === 'feeder' && (
                <div
                  data-testid="rig-hud-feeder"
                  className="hud-panel hud-compact-rig-strip rounded-xl px-2.5 py-1 sm:px-3 sm:py-1.5 border-[#cfa06c]/40 flex items-center gap-2 text-[10px] sm:text-xs font-mono-num"
                >
                  <span className="font-semibold text-[#e6be8c]">
                    Квивертип ·{' '}
                    {phase === 'biting'
                      ? 'Дрожит!'
                      : phase === 'waiting'
                        ? 'Кормушка на дне'
                        : 'Фидер готов'}
                  </span>
                  <span className="text-[#bfd0c2]">Дно {castDepthM.toFixed(1)}м</span>
                </div>
              )}

              {rod.rigType === 'ice' && (
                <div
                  data-testid="rig-hud-ice"
                  className="hud-panel hud-compact-rig-strip rounded-xl px-2.5 py-1 sm:px-3 sm:py-1.5 border-[#78c9eb]/55 flex items-center gap-2 text-[10px] sm:text-xs"
                >
                  <span className="font-semibold text-[#a8e5ff] flex items-center gap-1 whitespace-nowrap">
                    <Snowflake className="w-3 h-3 shrink-0" />
                    <span>
                      Кивок ·{' '}
                      {phase === 'biting'
                        ? 'Поклёвка!'
                        : phase === 'waiting'
                          ? 'Игра в лунке'
                          : iceHoleDrilled
                            ? 'Лунка готова'
                            : 'Нужна лунка'}
                    </span>
                  </span>
                  {phase === 'waiting' && (
                    <button
                      type="button"
                      data-testid="ice-jig-btn"
                      onClick={onIceJig}
                      className="px-2 py-0.5 rounded-md bg-[#1f6e94] hover:bg-[#2a86b3] text-white font-bold cursor-pointer whitespace-nowrap"
                    >
                      Игра
                    </button>
                  )}
                </div>
              )}
            </>
          )}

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

          <div className="hud-compact-action-row flex flex-col items-end sm:flex-row sm:items-end gap-1.5 sm:gap-2.5">
            <div className="hud-compact-action-cluster flex flex-col items-end sm:flex-row sm:items-center gap-1.5 sm:gap-2">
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
                  className={`touch-none select-none hud-compact-action-btn min-w-[112px] sm:min-w-[168px] h-11 sm:h-14 px-3.5 sm:px-6 rounded-2xl font-display text-sm sm:text-xl font-bold tracking-wide shadow-2xl flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-transform active:scale-95 ${primaryButtonClass}`}
                >
                  <Anchor className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>{primaryLabel}</span>
                </button>
              </div>
            </div>

            {/* Relocated Unified Instruments Dock (occupies freed bottom-right slot) */}
            <div
              data-testid="hud-instruments-dock"
              className="relative flex flex-col items-end shrink-0"
            >
              {instrumentsOpen && (
                <div className="hud-compact-instruments-popover absolute bottom-full right-0 mb-2 z-30 hud-panel rounded-xl border-[#6ec2cf]/40 p-2 space-y-2 w-[min(214px,calc(100vw-24px))] max-h-[min(42dvh,280px)] overflow-y-auto shadow-2xl custom-scroll">
                  {equippedEchoSounder && sonarProfile && (
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/35 text-[10px] font-semibold">
                      <button
                        type="button"
                        data-testid="instrument-tab-sonar"
                        onClick={() => setInstrumentTab('sonar')}
                        className={`flex-1 py-1 rounded-md cursor-pointer transition-colors ${
                          instrumentTab === 'sonar'
                            ? 'bg-[#194a42] text-[#a7f2d0]'
                            : 'text-[#9eb5af] hover:text-white'
                        }`}
                      >
                        Эхолот
                      </button>
                      <button
                        type="button"
                        data-testid="instrument-tab-depth"
                        onClick={() => setInstrumentTab('depth')}
                        className={`flex-1 py-1 rounded-md cursor-pointer transition-colors ${
                          instrumentTab === 'depth'
                            ? 'bg-[#1c4b59] text-[#a9ebf7]'
                            : 'text-[#9eb5af] hover:text-white'
                        }`}
                      >
                        Глубина
                      </button>
                    </div>
                  )}

                  {equippedEchoSounder && sonarProfile && instrumentTab === 'sonar' ? (
                    <EchoSounderWidget
                      sonar={equippedEchoSounder}
                      profile={sonarProfile}
                      castDepthM={castDepthM}
                      embedded
                    />
                  ) : (
                    <div data-testid="bait-depth-window" className="flex items-stretch gap-2">
                      <div
                        className="relative w-3 rounded-full overflow-hidden border border-white/20 shrink-0"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(64,174,196,0.9) 0%, rgba(28,96,118,0.92) 62%, rgba(72,56,36,0.96) 100%)',
                        }}
                        aria-hidden="true"
                      >
                        <div className="absolute inset-x-0 top-1/3 border-t border-dashed border-white/25" />
                        <div className="absolute inset-x-0 top-2/3 border-t border-dashed border-white/25" />
                        <div
                          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#ffd678] border border-[#14201a] shadow"
                          style={{ top: `${depthMarkerPct}%` }}
                        />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-1">
                        <div className="leading-tight">
                          <div className="text-[10px] text-[#a9c1b1]">
                            {rod.rigType === 'spinning'
                              ? 'Блесна'
                              : rod.rigType === 'feeder'
                                ? 'Кормушка'
                                : rod.rigType === 'ice'
                                  ? 'Мормышка'
                                  : 'Наживка'}
                          </div>
                          <div
                            data-testid="bait-depth-value"
                            className="font-mono-num text-sm font-bold text-[#f7e2aa]"
                          >
                            {activeBaitDepthM.toFixed(1)} м
                          </div>
                          <div
                            data-testid="bait-depth-layer"
                            className="text-[10px] font-semibold text-[#84d8e2] truncate"
                          >
                            {feedingLayerLabel}
                          </div>
                        </div>

                        {rod.rigType === 'float' || rod.rigType === 'ice' ? (
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/10 font-mono-num">
                            <button
                              type="button"
                              data-testid="depth-window-minus"
                              disabled={phase !== 'idle' || floatDepthM <= 0.45}
                              onClick={() =>
                                onChangeFloatDepth(Math.max(0.4, Math.round((floatDepthM - 0.2) * 10) / 10))
                              }
                              title="Уменьшить глубину спуска"
                              className="w-6 h-5 rounded bg-[#182821] hover:bg-[#243b31] disabled:opacity-40 text-[#edf4ee] font-bold flex items-center justify-center cursor-pointer text-xs"
                            >
                              −
                            </button>
                            <span className="text-[10px] text-[#c3d5c6]">
                              {rod.rigType === 'ice' ? 'Глубина' : 'Спуск'}
                            </span>
                            <button
                              type="button"
                              data-testid="depth-window-plus"
                              disabled={phase !== 'idle' || floatDepthM >= 4.45}
                              onClick={() =>
                                onChangeFloatDepth(Math.min(4.5, Math.round((floatDepthM + 0.2) * 10) / 10))
                              }
                              title="Увеличить глубину спуска"
                              className="w-6 h-5 rounded bg-[#182821] hover:bg-[#243b31] disabled:opacity-40 text-[#edf4ee] font-bold flex items-center justify-center cursor-pointer text-xs"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <div className="text-[9px] text-[#9eb4a5] pt-0.5 border-t border-white/10 leading-tight">
                            {rod.rigType === 'feeder'
                              ? 'Строго со дна'
                              : phase === 'idle'
                                ? `Горизонт: ~${lureProfile.cruiseDepthM.toFixed(1)} м`
                                : lureProfile.isTopwater
                                  ? 'Поверхностная'
                                  : 'Пауза — тонет'}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                data-testid="instruments-toggle"
                aria-expanded={instrumentsOpen}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setInstrumentsOpen((v) => !v);
                  setMoreMenuOpen(false);
                  setWeatherOpen(false);
                }}
                className="hud-panel hud-compact-instruments-btn hover:border-[#6ec2cf]/70 rounded-2xl border-[#6ec2cf]/40 h-11 sm:h-14 px-2.5 sm:px-3.5 flex items-center justify-between gap-1.5 text-[11px] sm:text-xs font-semibold text-[#e6f3f2] cursor-pointer shadow-xl whitespace-nowrap"
              >
                <span className="flex items-center gap-1.5 min-w-0 font-mono-num">
                  {equippedEchoSounder ? (
                    <Radar className="w-4 h-4 text-[#6be0b2] shrink-0" />
                  ) : (
                    <Gauge className="w-4 h-4 text-[#7fd2de] shrink-0" />
                  )}
                  <span className="flex flex-col items-start leading-tight">
                    <span className="hud-compact-hide-label text-[9px] uppercase tracking-wider text-[#8fc4c0]">
                      {equippedEchoSounder ? 'Приборы' : 'Глубина'}
                    </span>
                    <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap">
                      {activeBaitDepthM.toFixed(1)}/{castDepthM.toFixed(1)}м
                      {sonarProfile?.hasCatfishSignal && (
                        <span className="ml-1 text-[9px] font-bold text-[#ffb84d]">СОМ</span>
                      )}
                    </span>
                  </span>
                </span>
                {instrumentsOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#9fbab4] shrink-0" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-[#9fbab4] shrink-0" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
