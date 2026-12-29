import { useCallback, useEffect, useRef, useState } from 'react';
import { Wrench } from 'lucide-react';
import { AppUpdateBanner } from './components/AppUpdatePanel';
import { ArtifactAuctionModal } from './components/ArtifactAuctionModal';
import { ArtifactModal } from './components/ArtifactModal';
import { CatchModal } from './components/CatchModal';
import { DevNotesModal } from './components/DevNotesModal';
import { DevPerfOverlay } from './components/DevPerfOverlay';
import { DrivingHud } from './components/DrivingHud';
import { FishDiaryModal } from './components/FishDiaryModal';
import { FishingHud, type TackleConfirmPayload } from './components/FishingHud';
import { HomeHud } from './components/HomeHud';
import { IceDrillModal } from './components/IceDrillModal';
import { NpcDialogueModal } from './components/NpcDialogueModal';
import { PauseModal } from './components/PauseModal';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { SpearfishingHud } from './components/SpearfishingHud';
import { TitleScreen } from './components/TitleScreen';
import { WaterTransitionOverlay } from './components/WaterTransitionOverlay';
import { WorldHubModal, type HubTab } from './components/WorldHubModal';
import { getNpcsForWater } from './game/npcDialogue';
import {
  advanceQuestsOnCatch,
  claimQuestReward,
  countClaimableQuests,
  syncPeriodicQuests,
} from './game/quests';
import { claimAchievementReward } from './game/achievements';
import {
  advanceTournamentOnCatch,
  claimTournamentPrize,
} from './game/tournaments';
import {
  createIdleSecondaryRod,
  deploySecondaryFeeder,
  stepSecondaryRod,
  type SecondaryRodState,
} from './game/dualRod';
import { IS_DEV_EDITION, writeLocalBackup } from './game/appUpdate';
import {
  formatDevHourLabel,
  loadDevNotes,
  saveDevNotes,
  type DevNote,
} from './game/devNotes';
import { useAppUpdater } from './game/useAppUpdater';
import { ARTIFACT_BY_ID } from './game/data/artifacts';
import { FISH_BY_ID } from './game/data/fishCatalog';
import {
  BAIT_BY_ID,
  BOAT_RENTAL_COST,
  CRAYFISH_BAIT_BY_ID,
  CRAYFISH_TRAP_BY_ID,
  ECHO_SOUNDER_BY_ID,
  FLOAT_BY_ID,
  ICE_GEAR_BY_ID,
  INGREDIENT_BY_ID,
  KEEPNET_BY_ID,
  LANDING_NET_BY_ID,
  LINE_BY_ID,
  REEL_BY_ID,
  ROD_BY_ID,
  SPEARFISHING_GEAR_BY_ID,
  SPEARFISHING_GEAR_PRICE,
  VEHICLE_BY_ID,
  WORK_JOBS,
} from './game/data/catalog';
import {
  computeCrayfishTrapWaitSec,
  getBestOwnedCrayfishTrap,
  getOwnedCrayfishBaits,
  getOwnedCrayfishTrapCapacity,
  rollCrayfishCatch,
  stepCrayfishTraps,
} from './game/crayfish';
import { WATER_BY_ID } from './game/data/waters';
import {
  buildSonarProfile,
  evaluateDepthAtPoint,
  type SonarProfile,
} from './game/echoSounder';
import { createDeliveryJobState } from './game/deliveryJobs';
import {
  FishingWorld3D,
  timeOfDayToDefaultHour,
  type DrivingTelemetry,
} from './game/engine3d/FishingWorld3D';
import {
  calculateVehicleRepairCost,
  createHealthyVehicleDamage,
} from './game/engine3d/vehiclePhysics';
import {
  advanceTimeOfDay,
  applyGroundbaitBatchInSave,
  applyHardcoreRewardMultiplier,
  attemptLandingNetCapture,
  calculateFishMarketPrice,
  calculateLevelFromXp,
  canTriggerBiteNow,
  checkWaterUnlockStatus,
  clearGroundbaitInSave,
  computeBiteTiming,
  createActiveFight,
  createArtifactFight,
  createGroundbaitBatch,
  evaluateBiteForecast,
  evaluateKeepnetCapacity,
  generateWeather,
  getLureDepthProfile,
  recordArtifactInSave,
  recordCatchInSave,
  rollArtifactCatch,
  selectHookedFish,
  stepFightPhysics,
  stepSpinningLureDepth,
} from './game/fishingEngine';
import {
  createLakeMigrationState,
  evaluateCastSpotActivity,
  evaluateWaterZoneBite,
  registerCatchPressure,
  stepLakeMigration,
  type LakeMigrationState,
  type SpotActivityEvaluation,
  type WaterZoneEvaluation,
} from './game/fishMigration';
import { haptics } from './game/haptics';
import { soundEngine } from './game/soundEngine';
import {
  canDrillIceHole,
  computeTipUpBiteTimeSec,
  createNodderRod,
  getIceGearBonuses,
  getIceJigHint,
  getIceThicknessCm,
  getOwnedLiveBaits,
  getOwnedTipUpCapacity,
  getTipUpBiteSpeedBonus,
  isIceFishingAvailable,
  stepManualDrilling,
  stepNodderRod,
  stepTipUps,
  stepWarmthLevel,
} from './game/iceFishing';
import type { ActiveNodderRod, AugerDiameterMm, BobberAmpuleMode } from './game/types';
import {
  canAccessSpearfishing,
  createSpearfishingCatch,
  getSpearfishingGearBonuses,
  stepOxygenLevel,
  type SpearfishingTargetSpec,
} from './game/spearfishing';
import {
  clearSaveState,
  createInitialSaveState,
  hasSavedGame,
  loadSaveState,
  saveGameState,
} from './game/storage';
import type {
  ActiveCrayfishTrap,
  ActiveFightState,
  ActiveTipUp,
  AppShellState,
  CaughtArtifact,
  CaughtFish,
  DeliveryJobState,
  DrivingDestination,
  FishingPhase,
  GraphicsQuality,
  IceHoleState,
  PlayerSaveState,
  SceneMode,
  Season,
  SpinningRetrieveStyle,
  TimeOfDay,
  VehicleClass,
} from './game/types';

export default function App() {
  const [save, setSave] = useState<PlayerSaveState>(() => syncPeriodicQuests(loadSaveState()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSave((prev) => syncPeriodicQuests(prev));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Unlock speech/WebAudio voice synthesis on first user interaction in WebView/Android
  useEffect(() => {
    const unlock = () => {
      soundEngine.unlockVoice();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const [existingSaveFlag, setExistingSaveFlag] = useState<boolean>(() => hasSavedGame());
  const [shellState, setShellState] = useState<AppShellState>('playing');
  const [sceneMode, setSceneMode] = useState<SceneMode>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === 'lake') return 'fishing';
    }
    return 'home';
  });
  const [hubTab, setHubTab] = useState<HubTab | null>(null);
  useEffect(() => {
    if (hubTab === 'quests') {
      setSave((prev) => syncPeriodicQuests(prev));
    }
  }, [hubTab]);
  const [diaryOpen, setDiaryOpen] = useState(false);
  const [auctionArtifact, setAuctionArtifact] = useState<CaughtArtifact | null>(null);
  const [muted, setMuted] = useState(() => Boolean(save.soundMuted));
  const [photoMode, setPhotoMode] = useState(false);
  const [photoFocusM, setPhotoFocusM] = useState(12);
  const [photoBlur, setPhotoBlur] = useState(35);
  const [homeNearCar, setHomeNearCar] = useState(false);
  const [homeNearBench, setHomeNearBench] = useState(false);
  const [rodEquipped, setRodEquipped] = useState(true);
  const [inBoat, setInBoat] = useState(false);
  const [boatAnchored, setBoatAnchored] = useState(false);

  // Live spearfishing state
  const [spearOxygen, setSpearOxygen] = useState(100);
  const [spearDepthM, setSpearDepthM] = useState(1.8);
  const [spearTargetName, setSpearTargetName] = useState<string | null>(null);
  const [spearMsg, setSpearMsg] = useState<string | null>(null);
  const [spearCaughtCount, setSpearCaughtCount] = useState(0);

  // Live winter ice fishing state
  const [iceHoleDrilled, setIceHoleDrilled] = useState(false);
  const [drillingProgress, setDrillingProgress] = useState(0);
  const [drillModalOpen, setDrillModalOpen] = useState(false);
  const [drillHolding, setDrillHolding] = useState(false);
  const [drillDepthCm, setDrillDepthCm] = useState(0);
  const [iceHoles, setIceHoles] = useState<IceHoleState[]>([]);
  const [activeTipUps, setActiveTipUps] = useState<ActiveTipUp[]>([]);
  const [selectedAugerDiameterMm, setSelectedAugerDiameterMm] = useState<AugerDiameterMm>(130);
  const [nodderRod, setNodderRod] = useState<ActiveNodderRod | null>(null);
  const [activeCrayfishTraps, setActiveCrayfishTraps] = useState<ActiveCrayfishTrap[]>([]);
  const [currentZoneLabel, setCurrentZoneLabel] = useState('');
  const [currentSpeed, setCurrentSpeed] = useState(0);
  const [warmthPct, setWarmthPct] = useState(100);
  const [insideTent, setInsideTent] = useState(false);

  // In-app update manager (preserves all user data & history across updates)
  const appUpdater = useAppUpdater(save);
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);

  // Developer-only in-game notes (never rendered or saved in player edition)
  const [devNotes, setDevNotes] = useState<DevNote[]>(() =>
    IS_DEV_EDITION ? loadDevNotes() : [],
  );
  const [devNotesOpen, setDevNotesOpen] = useState(false);
  const [devPerfOverlay, setDevPerfOverlay] = useState<boolean>(() => {
    if (!IS_DEV_EDITION) return false;
    try {
      return window.localStorage.getItem('tz_dev_perf_overlay') === '1';
    } catch {
      return false;
    }
  });
  const handleToggleDevPerfOverlay = useCallback(() => {
    setDevPerfOverlay((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('tz_dev_perf_overlay', next ? '1' : '0');
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);
  const getPerfStats = useCallback(() => worldRef.current?.getPerfStats() ?? null, []);
  const openDevNotesCount = devNotes.filter((n) => !n.done).length;
  useEffect(() => {
    if (!IS_DEV_EDITION) return;
    saveDevNotes(devNotes);
  }, [devNotes]);

  // Smooth minimal boot & water-body loading curtain state (prevents visible 3D pop-in / frozen UI)
  const [waterTransition, setWaterTransition] = useState<{
    visible: boolean;
    fadingOut: boolean;
    title: string;
    subtitle: string;
    progress: number;
    eyebrow?: string;
    statusLabel?: string;
  }>({
    visible: true,
    fadingOut: false,
    title: 'Тихая Заводь 3D',
    subtitle: 'Подготовка двора и снастей',
    progress: 28,
    eyebrow: 'Загрузка игры',
    statusLabel: 'Инициализация 3D-сцены',
  });
  const transitionTimersRef = useRef<number[]>([]);
  const transitionRafRef = useRef<number | null>(null);
  const transitionActiveRef = useRef(false);

  // Live fishing state
  const [phase, setPhase] = useState<FishingPhase>('idle');
  const [castPower, setCastPower] = useState(0);
  const [castDistanceM, setCastDistanceM] = useState(14);
  const [lureDistanceM, setLureDistanceM] = useState(14);
  const [castDepthM, setCastDepthM] = useState(2.2);
  const [floatDepthM, setFloatDepthM] = useState(1.6);
  const [lureDepthM, setLureDepthM] = useState(1.1);
  const [spinningStyle, setSpinningStyle] = useState<SpinningRetrieveStyle>('steady');
  const [fight, setFight] = useState<ActiveFightState | null>(null);
  const [pendingCatch, setPendingCatch] = useState<CaughtFish | null>(null);
  const [pendingArtifact, setPendingArtifact] = useState<CaughtArtifact | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [headlampMode, setHeadlampMode] = useState<'off' | 'flood' | 'beam'>('off');
  const [headlampPower, setHeadlampPower] = useState(0.85);
  const [secondaryRod, setSecondaryRod] = useState<SecondaryRodState>(() => createIdleSecondaryRod());
  const [nearbyNpcSlot, setNearbyNpcSlot] = useState<number | null>(null);
  const [talkingNpcSlot, setTalkingNpcSlot] = useState<number | null>(null);
  const [sonarProfile, setSonarProfile] = useState<SonarProfile | null>(null);
  const [waterZone, setWaterZone] = useState<WaterZoneEvaluation>(() =>
    evaluateWaterZoneBite(0, -14),
  );
  const [spotActivity, setSpotActivity] = useState<SpotActivityEvaluation>({
    multiplier: 1.0,
    status: 'normal',
    label: 'Рыба перемещается по водоёму',
    nearestSchoolDistM: 12,
  });

  // 2-step cargo delivery job state
  const [deliveryJob, setDeliveryJob] = useState<DeliveryJobState | null>(null);

  // Driving state
  const [drivingDest, setDrivingDest] = useState<DrivingDestination | null>(null);
  const [drivingTelemetry, setDrivingTelemetry] = useState<DrivingTelemetry>({
    speedKmh: 0,
    distanceRemainingM: 0,
    progress: 0,
    arrived: false,
    isStuck: false,
    canRockFree: true,
    stuckReason: null,
    bogLevel: 0,
    activeHazardLabel: null,
    offRoad: false,
    compassBearingRad: 0,
    openWorld: false,
    currentTerrainLabel: '',
    navTargets: [],
    bodyIntegrity: 100,
  });

  // Refs for stable WebGL & 60Hz fishing loop without remounting Three.js canvas
  const mountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<FishingWorld3D | null>(null);
  const nearbyNpcSlotRef = useRef<number | null>(null);
  const talkingNpcSlotRef = useRef<number | null>(null);
  const saveRef = useRef(save);
  const shellStateRef = useRef(shellState);
  const sceneModeRef = useRef(sceneMode);
  const phaseRef = useRef(phase);
  const fightRef = useRef(fight);
  const castPowerRef = useRef(castPower);
  const castDistanceRef = useRef(castDistanceM);
  const lureDistanceRef = useRef(lureDistanceM);
  const castDepthRef = useRef(castDepthM);
  const floatDepthRef = useRef(floatDepthM);
  const lureDepthRef = useRef(lureDepthM);
  const spinningStyleRef = useRef(spinningStyle);
  const hubOpenRef = useRef(false);
  const diaryOpenRef = useRef(false);
  const auctionOpenRef = useRef(false);
  const photoModeRef = useRef(false);
  const pendingCatchRef = useRef<CaughtFish | null>(null);
  const pendingArtifactRef = useRef<CaughtArtifact | null>(null);
  const pendingArtifactPriceRef = useRef<number>(0);
  const drivingDestRef = useRef<DrivingDestination | null>(null);
  const deliveryJobRef = useRef<DeliveryJobState | null>(null);
  const spotActivityRef = useRef<SpotActivityEvaluation>(spotActivity);
  const waterZoneRef = useRef<WaterZoneEvaluation | undefined>(waterZone);
  const migrationRef = useRef<LakeMigrationState>(
    createLakeMigrationState(WATER_BY_ID[save.currentWaterId] ?? WATER_BY_ID['zarechye_pond']),
  );
  const activeGroundbaitPosRef = useRef<{ x: number; z: number } | null>(null);
  const lastSpotEvalMsRef = useRef(0);
  const nettingInProgressRef = useRef(false);
  const nettingTimerRef = useRef<number | null>(null);
  const rodEquippedRef = useRef(rodEquipped);
  const inBoatRef = useRef(inBoat);
  const boatAnchoredRef = useRef(boatAnchored);
  const spearLastTickMsRef = useRef(0);
  const spearMsgTimerRef = useRef<number | null>(null);
  const spearOxygenRef = useRef(100);
  const iceHoleDrilledRef = useRef(false);
  const warmthRef = useRef(100);
  const insideTentRef = useRef(false);
  const drillActiveRef = useRef(false);
  const drillHoldingRef = useRef(false);
  const drillProgressRef = useRef(0);
  const drillTargetRef = useRef<{ x: number; z: number } | null>(null);
  const iceHolesRef = useRef<IceHoleState[]>([]);
  const activeTipUpsRef = useRef<ActiveTipUp[]>([]);
  const selectedAugerDiameterRef = useRef<AugerDiameterMm>(130);
  const nodderRodRef = useRef<ActiveNodderRod | null>(null);
  const activeCrayfishTrapsRef = useRef<ActiveCrayfishTrap[]>([]);
  const lastCrayfishUiMsRef = useRef(0);
  const secondaryRodRef = useRef<SecondaryRodState>(createIdleSecondaryRod());
  const currentZoneLabelRef = useRef('');
  const currentSpeedRef = useRef(0);
  const iceWarnedRef = useRef(false);

  // Input flags
  const primaryHeldRef = useRef(false);
  const keysPressedRef = useRef<Set<string>>(new Set());
  const biteCountdownRef = useRef(0);
  const biteWindowRef = useRef(0);
  const lastSpinTugMsRef = useRef(0);
  const canvasTapRef = useRef<{ x: number; y: number; downAt: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  saveRef.current = save;
  shellStateRef.current = shellState;
  sceneModeRef.current = sceneMode;
  phaseRef.current = phase;
  fightRef.current = fight;
  castPowerRef.current = castPower;
  castDistanceRef.current = castDistanceM;
  lureDistanceRef.current = lureDistanceM;
  castDepthRef.current = castDepthM;
  floatDepthRef.current = floatDepthM;
  lureDepthRef.current = lureDepthM;
  spinningStyleRef.current = spinningStyle;
  hubOpenRef.current = hubTab !== null;
  diaryOpenRef.current = diaryOpen;
  auctionOpenRef.current = auctionArtifact !== null;
  photoModeRef.current = photoMode;
  pendingCatchRef.current = pendingCatch;
  pendingArtifactRef.current = pendingArtifact;
  drivingDestRef.current = drivingDest;
  deliveryJobRef.current = deliveryJob;
  spotActivityRef.current = spotActivity;
  waterZoneRef.current = waterZone;
  rodEquippedRef.current = rodEquipped;
  iceHoleDrilledRef.current = iceHoleDrilled;
  warmthRef.current = warmthPct;
  insideTentRef.current = insideTent;
  drillHoldingRef.current = drillHolding;
  drillProgressRef.current = drillingProgress;
  iceHolesRef.current = iceHoles;
  activeTipUpsRef.current = activeTipUps;
  selectedAugerDiameterRef.current = selectedAugerDiameterMm;
  nodderRodRef.current = nodderRod;
  activeCrayfishTrapsRef.current = activeCrayfishTraps;
  secondaryRodRef.current = secondaryRod;
  inBoatRef.current = inBoat;
  boatAnchoredRef.current = boatAnchored;
  spearOxygenRef.current = spearOxygen;

  const currentWater = WATER_BY_ID[save.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
  const boatRented =
    (save.boatRentalExpiresDay?.[currentWater.id] ?? -1) === save.weather.dayNumber ||
    (save.rentedBoatWaterIds ?? []).includes(currentWater.id) &&
      (save.boatRentalExpiresDay?.[currentWater.id] ?? -1) >= save.weather.dayNumber;
  const graphicsQuality: GraphicsQuality = save.graphicsQuality ?? 'balanced';

  const showToast = useCallback((msg: string, durationMs = 2800) => {
    setStatusMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
    }, durationMs);
  }, []);

  // Persist save changes to localStorage
  useEffect(() => {
    saveGameState(save);
  }, [save]);

  // Mirror shellState to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = shellState;
    worldRef.current?.setShellState(shellState);
  }, [shellState]);

  // Sync water, weather, vehicle, and camera mode to 3D world
  useEffect(() => {
    worldRef.current?.setWaterBody(currentWater);
    migrationRef.current = createLakeMigrationState(currentWater);
    activeGroundbaitPosRef.current = null;
    setInBoat(false);
    setBoatAnchored(false);
    worldRef.current?.setBoatState(false, false);
    setIceHoleDrilled(false);
    setDrillingProgress(0);
    setDrillModalOpen(false);
    setDrillHolding(false);
    setDrillDepthCm(0);
    setIceHoles([]);
    setActiveTipUps([]);
    setNodderRod(null);
    setActiveCrayfishTraps([]);
    iceHolesRef.current = [];
    activeTipUpsRef.current = [];
    nodderRodRef.current = null;
    activeCrayfishTrapsRef.current = [];
    const idleSec = createIdleSecondaryRod();
    setSecondaryRod(idleSec);
    secondaryRodRef.current = idleSec;
    worldRef.current?.syncSecondaryFeederRod(idleSec);
    drillProgressRef.current = 0;
    drillTargetRef.current = null;
    worldRef.current?.setAugerDrillingState(false, 0, false);
    worldRef.current?.syncIceHoles([]);
    worldRef.current?.syncTipUps([]);
    worldRef.current?.syncCrayfishTraps([]);
    setInsideTent(false);
    setWarmthPct(100);
    warmthRef.current = 100;
    drillActiveRef.current = false;
    iceWarnedRef.current = false;
    setSpotActivity({
      multiplier: 1.0,
      status: 'normal',
      label: 'Рыба перемещается по водоёму',
      nearestSchoolDistM: 12,
    });
  }, [currentWater]);

  // Keep 3D winter ice sheet & underwater spearfishing gear bonuses synced
  useEffect(() => {
    const iceActive = isIceFishingAvailable(currentWater, save.weather.season);
    const iceBonuses = getIceGearBonuses(save);
    worldRef.current?.setIceFishingMode(iceActive, Boolean(iceBonuses.tent));
    if (!iceBonuses.tent) {
      setInsideTent(false);
    }
  }, [currentWater, save.weather.season, save.equippedIceGear, save.ownedIceGearIds]);

  useEffect(() => {
    worldRef.current?.setSpearfishingGearStats(getSpearfishingGearBonuses(save));
  }, [save.equippedSpearfishingGear, save.ownedSpearfishingGearIds]);

  useEffect(() => {
    worldRef.current?.setWeather(save.weather);
  }, [save.weather]);

  useEffect(() => {
    worldRef.current?.setCameraMode(save.cameraMode);
  }, [save.cameraMode]);

  useEffect(() => {
    worldRef.current?.setVehicleClass(save.selectedVehicleId);
    worldRef.current?.setVehicleDamage(
      save.vehicleDamage?.[save.selectedVehicleId] ?? createHealthyVehicleDamage(),
    );
  }, [save.selectedVehicleId, save.vehicleDamage]);

  useEffect(() => {
    const aperture = (photoBlur / 100) * 0.0042;
    worldRef.current?.setPhotoMode(photoMode, photoFocusM, aperture);
  }, [photoMode, photoFocusM, photoBlur]);

  useEffect(() => {
    worldRef.current?.setRodEquipped(rodEquipped);
  }, [rodEquipped]);

  useEffect(() => {
    worldRef.current?.setTouchSensitivity(save.touchSensitivity ?? 0.65);
  }, [save.touchSensitivity]);

  useEffect(() => {
    const shouldMute = Boolean(save.soundMuted);
    soundEngine.setMuted(shouldMute);
    setMuted(shouldMute);
  }, [save.soundMuted]);

  useEffect(() => {
    soundEngine.setVoiceEnabled(save.anglerVoiceEnabled !== false);
  }, [save.anglerVoiceEnabled]);

  useEffect(() => {
    worldRef.current?.setBobberAmpuleMode(save.bobberAmpuleMode ?? 'auto');
  }, [save.bobberAmpuleMode]);

  // Continuous seasonal & time-of-day nature soundscape + live echo sounder scan updates
  useEffect(() => {
    const timer = window.setInterval(() => {
      const playing = shellStateRef.current === 'playing';
      const outdoor = sceneModeRef.current === 'fishing' || sceneModeRef.current === 'home';
      const w = saveRef.current.weather;
      soundEngine.updateAmbience(
        playing && outdoor,
        w.season,
        w.timeOfDay,
        w.condition,
        w.windSpeedMs ?? 3.0,
        sceneModeRef.current === 'fishing',
      );

      const eqSonarId = saveRef.current.equippedEchoSounderId;
      const sonar = eqSonarId ? ECHO_SOUNDER_BY_ID[eqSonarId] : null;
      if (playing && sceneModeRef.current === 'fishing' && sonar && worldRef.current) {
        const curWater = WATER_BY_ID[saveRef.current.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
        const target =
          phaseRef.current === 'idle'
            ? worldRef.current.getAimedCastPosition(18)
            : worldRef.current.getLureWorldPosition();
        setSonarProfile(
          buildSonarProfile(
            curWater,
            sonar,
            target.x,
            target.z,
            castDepthRef.current,
            w.waterTempC,
            performance.now() / 1000,
            castDistanceRef.current,
            false,
          ),
        );
      } else if (!sonar) {
        setSonarProfile(null);
      }
    }, 850);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    worldRef.current?.setGraphicsQuality(graphicsQuality);
  }, [graphicsQuality]);

  useEffect(() => {
    const hasBlockingModal = Boolean(
      hubTab ||
        diaryOpen ||
        auctionArtifact ||
        pendingCatch ||
        pendingArtifact ||
        shellState === 'paused',
    );
    worldRef.current?.setRenderPaused(hasBlockingModal);
  }, [hubTab, diaryOpen, auctionArtifact, pendingCatch, pendingArtifact, shellState]);

  useEffect(() => {
    if (sceneMode === 'fishing') {
      worldRef.current?.setBoatState(inBoat, boatAnchored);
    }
  }, [sceneMode, inBoat, boatAnchored]);

  const handleChangeTouchSensitivity = useCallback((val: number) => {
    const clamped = Math.round(Math.max(0.25, Math.min(1.6, val)) * 100) / 100;
    setSave((prev) => ({ ...prev, touchSensitivity: clamped }));
  }, []);

  const handleChangeGraphicsQuality = useCallback(
    (q: GraphicsQuality) => {
      setSave((prev) => ({ ...prev, graphicsQuality: q }));
      worldRef.current?.setGraphicsQuality(q);
      const label =
        q === 'eco'
          ? 'Эко (30 FPS, меньше нагрев)'
          : q === 'balanced'
            ? 'Баланс (оптимально)'
            : 'Высокое (максимум графики)';
      showToast(`Качество графики: ${label}.`, 2000);
    },
    [showToast],
  );

  const handleToggleRodEquipped = useCallback(() => {
    if (phaseRef.current !== 'idle') return;
    setRodEquipped((prev) => {
      const next = !prev;
      worldRef.current?.setRodEquipped(next);
      showToast(next ? 'Удочка в руках — можно забрасывать.' : 'Удочка убрана (нажмите R или «Удочка»).', 1600);
      return next;
    });
  }, [showToast]);

  useEffect(() => {
    return () => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      transitionTimersRef.current = [];
      if (transitionRafRef.current !== null) {
        window.cancelAnimationFrame(transitionRafRef.current);
        transitionRafRef.current = null;
      }
    };
  }, []);

  const runWaterTransition = useCallback(
    (water: { id: string; name: string; region: string }, applySwap: () => void, afterRevealMsg?: string) => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      transitionTimersRef.current = [];
      if (transitionRafRef.current !== null) {
        window.cancelAnimationFrame(transitionRafRef.current);
        transitionRafRef.current = null;
      }

      transitionActiveRef.current = true;
      setWaterTransition({
        visible: true,
        fadingOut: false,
        title: water.name,
        subtitle: water.region,
        progress: 18,
      });

      const schedule = (fn: () => void, ms: number) => {
        const id = window.setTimeout(fn, ms);
        transitionTimersRef.current.push(id);
      };

      // Step 1: Wait until curtain fully covers viewport before rebuilding 3D lake & forest
      schedule(() => {
        setWaterTransition((prev) => ({ ...prev, progress: 52 }));
        const targetWater = WATER_BY_ID[water.id];
        if (targetWater) {
          worldRef.current?.setWaterBody(targetWater);
        }
        applySwap();
        worldRef.current?.setSceneMode('fishing');
        worldRef.current?.snapFishingCamera();

        // Step 2: Let Three.js draw 2 complete warm-up frames behind the curtain
        transitionRafRef.current = window.requestAnimationFrame(() => {
          setWaterTransition((prev) => ({ ...prev, progress: 84 }));
          transitionRafRef.current = window.requestAnimationFrame(() => {
            transitionRafRef.current = null;
            schedule(() => {
              setWaterTransition((prev) => ({ ...prev, progress: 100 }));
              schedule(() => {
                setWaterTransition((prev) => ({ ...prev, fadingOut: true }));
                if (afterRevealMsg) {
                  showToast(afterRevealMsg);
                }
                schedule(() => {
                  transitionActiveRef.current = false;
                  setWaterTransition((prev) => ({ ...prev, visible: false, fadingOut: false }));
                }, 440);
              }, 140);
            }, 180);
          });
        });
      }, 210);
    },
    [showToast],
  );

  const handleArrival = useCallback(
    (dest: DrivingDestination, reachedWaterId?: string) => {
      soundEngine.stopEngine();
      worldRef.current?.setDeliveryJob(false);
      setDeliveryJob(null);
      setDrivingDest(null);

      if (dest.type === 'water') {
        const arrivedWater = (reachedWaterId && WATER_BY_ID[reachedWaterId]) || WATER_BY_ID[dest.id];
        const arrivedId = arrivedWater ? arrivedWater.id : dest.id;
        const arrivedTitle = arrivedWater ? arrivedWater.name : dest.title;
        const arrivedRegion = arrivedWater ? arrivedWater.region : dest.subtitle;
        runWaterTransition(
          { id: arrivedId, name: arrivedTitle, region: arrivedRegion },
          () => {
            setSceneMode('fishing');
            setSave((prev) => ({
              ...prev,
              currentWaterId: arrivedId,
              unlockedWaterIds: prev.unlockedWaterIds.includes(arrivedId)
                ? prev.unlockedWaterIds
                : [...prev.unlockedWaterIds, arrivedId],
              selectedVehicleId: dest.requiredVehicle,
            }));
          },
          `Вы прибыли на водоём «${arrivedTitle}». Ни хвоста, ни чешуи!`,
        );
        return;
      }

      setSceneMode('fishing');
      worldRef.current?.setSceneMode('fishing');

      if (dest.type === 'work' && dest.jobId) {
        const job = WORK_JOBS.find((j) => j.id === dest.jobId);
        if (job) {
          soundEngine.playCoin();
          setSave((prev) => {
            const nextXp = prev.xp + job.xpReward;
            const { level } = calculateLevelFromXp(nextXp);
            return {
              ...prev,
              money: prev.money + job.payRubles,
              xp: nextXp,
              level,
              totalMoneyEarned: prev.totalMoneyEarned + job.payRubles,
              shiftsCompleted: prev.shiftsCompleted + 1,
              weather: advanceTimeOfDay(prev.weather),
            };
          });
          showToast(`Груз доставлен и разгружен! Получено ${job.payRubles.toLocaleString('ru-RU')} ₽ и +${job.xpReward} XP.`);
        }
      } else if (dest.type === 'shop') {
        setHubTab('shop');
        showToast('Вы приехали в рыболовный магазин.');
      } else if (dest.type === 'market') {
        setHubTab('market');
      } else if (dest.type === 'craft') {
        setHubTab('craft');
      }
    },
    [showToast],
  );

  // Mount Three.js 3D Engine ONCE
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const initial = saveRef.current;
    const world = new FishingWorld3D(
      el,
      WATER_BY_ID[initial.currentWaterId] ?? WATER_BY_ID['zarechye_pond'],
      initial.weather,
      initial.selectedVehicleId,
      {
        onDrivingUpdate: (tel) => {
          setDrivingTelemetry(tel);
          const spec = VEHICLE_BY_ID[saveRef.current.selectedVehicleId];
          soundEngine.updateEngine(
            sceneModeRef.current === 'driving' && shellStateRef.current === 'playing',
            tel.speedKmh / Math.max(1, spec.maxSpeedKmh),
            saveRef.current.selectedVehicleId,
            {
              terrain: tel.currentTerrain,
              bogLevel: tel.bogLevel,
              isStuck: tel.isStuck,
              isWinter: saveRef.current.weather.season === 'winter',
              throttle: tel.throttle,
            },
          );
        },
        onDrivingArrived: (reachedWaterId) => {
          const dest = drivingDestRef.current;
          if (dest) handleArrival(dest, reachedWaterId);
        },
        onVehicleDamageImpact: (impactStrength, kind) => {
          soundEngine.playImpact(impactStrength);
          haptics.pulseHookSet();
          const vId = saveRef.current.selectedVehicleId;
          const curDmg = saveRef.current.vehicleDamage?.[vId] ?? createHealthyVehicleDamage();
          const loss = Math.round(7 + impactStrength * 16);
          const nextIntegrity = Math.max(15, curDmg.bodyIntegrity - loss);
          const nextFlats: [boolean, boolean, boolean, boolean] = [...curDmg.flatTires];
          let nextHood = curDmg.hoodDented;
          let nextBumper = curDmg.detachedBumper;
          let nextMirror = curDmg.detachedMirror;
          let eventLabel = 'Удар о препятствие — помята обшивка кузова!';

          if (kind === 'rock' || kind === 'ditch' || (impactStrength > 0.65 && Math.random() < 0.45)) {
            const healthyIdx = nextFlats.findIndex((f) => !f);
            if (healthyIdx >= 0) {
              nextFlats[healthyIdx] = true;
              eventLabel = 'Пробито колесо! Машину уводит в сторону.';
            } else {
              nextBumper = true;
              eventLabel = 'Сильный удар — повреждён передний бампер!';
            }
          } else if (kind === 'barrier' || kind === 'log') {
            if (!nextBumper) {
              nextBumper = true;
              eventLabel = 'Оторван передний бампер!';
            } else if (!nextHood) {
              nextHood = true;
              eventLabel = 'Помят капот!';
            }
          } else {
            if (!nextMirror && Math.random() < 0.6) {
              nextMirror = true;
              eventLabel = 'Снесено боковое зеркало!';
            } else if (!nextHood) {
              nextHood = true;
              eventLabel = 'Вмятина на капоте от столкновения!';
            } else if (!nextBumper) {
              nextBumper = true;
              eventLabel = 'Повреждён передний бампер!';
            }
          }

          setSave((prev) => ({
            ...prev,
            vehicleDamage: {
              ...(prev.vehicleDamage ?? {}),
              [vId]: {
                bodyIntegrity: nextIntegrity,
                flatTires: nextFlats,
                detachedBumper: nextBumper,
                detachedMirror: nextMirror,
                hoodDented: nextHood,
              },
            },
          }));
          showToast(`${eventLabel} Кузов: ${nextIntegrity}%`, 2600);
        },
        onAnglerPositionChange: (depthM) => {
          setCastDepthM(depthM);
        },
        onWaterZoneChange: (zone) => {
          setWaterZone(zone);
        },
        onDeliveryProgress: (stage, progress) => {
          setDeliveryJob((prev) => {
            if (!prev) return prev;
            if (stage === 'to_dropoff' && prev.stage !== 'to_dropoff') {
              showToast(`Груз загружен (${prev.cargoWeightKg} кг)! Везите к зелёной арке разгрузки.`, 2800);
            }
            return { ...prev, stage, progress };
          });
        },
        onSpearfishingTelemetry: (depthM, targetName, swimmingFast) => {
          const now = performance.now();
          const dt = spearLastTickMsRef.current > 0 ? Math.min(0.25, (now - spearLastTickMsRef.current) / 1000) : 0.14;
          spearLastTickMsRef.current = now;
          setSpearDepthM(depthM);
          setSpearTargetName(targetName);
          const spearBonus = getSpearfishingGearBonuses(saveRef.current);
          const nextO2 = stepOxygenLevel(
            spearOxygenRef.current,
            dt,
            depthM > 0.35,
            swimmingFast,
            spearBonus.oxygenBonusPct,
          );
          spearOxygenRef.current = nextO2;
          setSpearOxygen(nextO2);
          if (nextO2 <= 0 && sceneModeRef.current === 'spearfishing') {
            setSceneMode('fishing');
            worldRef.current?.setSceneMode('fishing');
            showToast('Закончился воздух — вы экстренно всплыли на берег!', 3200);
          }
        },
        onSpearfishingHit: (target: SpearfishingTargetSpec) => {
          const water = WATER_BY_ID[saveRef.current.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
          const prevRec = saveRef.current.diary[target.speciesId]?.maxWeightKg ?? 0;
          const caught = {
            ...createSpearfishingCatch(
              target,
              water,
              saveRef.current.weather.dayNumber,
              prevRec,
            ),
            spotLabel: 'Подводная охота',
            depthM: Math.round(spearDepthM * 10) / 10,
            caughtDateIso: new Date().toISOString(),
          };
          const cap = evaluateKeepnetCapacity(saveRef.current, caught.weightKg);
          if (cap.canFitIncoming) {
            setSave((prev) => {
              const afterCatch = recordCatchInSave(prev, caught, true);
              const withTour = advanceTournamentOnCatch(afterCatch, caught);
              const { nextProgress, newlyCompleted } = advanceQuestsOnCatch(withTour, caught);
              if (newlyCompleted.length > 0) {
                window.setTimeout(
                  () => showToast(`Квест выполнен: «${newlyCompleted[0].title}»! Заберите награду в «Квестах».`, 3600),
                  400,
                );
              }
              return { ...withTour, questProgress: nextProgress };
            });
            setSpearCaughtCount((c) => c + 1);
            soundEngine.playCatchFanfare(caught.trophyRank === 'trophy' || caught.trophyRank === 'legendary');
            soundEngine.playAnglerCue(
              caught.trophyRank === 'trophy' || caught.trophyRank === 'legendary' ? 'trophy' : 'catch',
              { speciesName: caught.speciesName, weightKg: caught.weightKg },
            );
            haptics.pulseCatch(false);
            setSpearMsg(`Точный выстрел! ${caught.speciesName} ${caught.weightKg.toFixed(2)} кг в садке.`);
          } else {
            soundEngine.playPlop(0);
            setSpearMsg(`Попали в ${caught.speciesName} (${caught.weightKg.toFixed(2)} кг), но садок полон!`);
          }
          if (spearMsgTimerRef.current) window.clearTimeout(spearMsgTimerRef.current);
          spearMsgTimerRef.current = window.setTimeout(() => setSpearMsg(null), 2800);
        },
        onNearbyNpcChange: (slot) => {
          nearbyNpcSlotRef.current = slot;
          setNearbyNpcSlot(slot);
        },
        onFootstep: (surface, speedNorm) => {
          if (shellStateRef.current === 'playing' && sceneModeRef.current === 'fishing') {
            soundEngine.playFootstep(surface, speedNorm);
          }
        },
        onCampfireCrackle: (intensity, pan) => {
          if (shellStateRef.current === 'playing' && sceneModeRef.current === 'fishing') {
            soundEngine.playCampfireCrackle(intensity, pan);
          }
        },
        onHomeProximityChange: (nearCar, nearBench) => {
          setHomeNearCar(nearCar);
          setHomeNearBench(nearBench);
        },
        onTimeUpdate: (timeHours, timeOfDay) => {
          setSave((prev) => {
            const wrappedDay =
              (prev.weather.timeHours ?? 6) > 22 && timeHours < 2
                ? prev.weather.dayNumber + 1
                : prev.weather.dayNumber;
            return {
              ...prev,
              weather: {
                ...prev.weather,
                timeHours,
                timeOfDay,
                dayNumber: wrappedDay,
              },
            };
          });
        },
      },
    );

    world.setShellState(shellStateRef.current);
    world.setCameraMode(initial.cameraMode);
    world.setGraphicsQuality(initial.graphicsQuality ?? 'balanced');
    world.setSceneMode(sceneModeRef.current);
    world.setTouchSensitivity(initial.touchSensitivity ?? 0.65);
    world.setBobberAmpuleMode(initial.bobberAmpuleMode ?? 'auto');
    world.setVehicleDamage(
      initial.vehicleDamage?.[initial.selectedVehicleId] ?? createHealthyVehicleDamage(),
    );
    const initWater = WATER_BY_ID[initial.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
    world.setIceFishingMode(
      isIceFishingAvailable(initWater, initial.weather.season),
      Boolean(getIceGearBonuses(initial).tent),
    );
    world.setSpearfishingGearStats(getSpearfishingGearBonuses(initial));
    worldRef.current = world;
    document.body.dataset.state = shellStateRef.current;

    // Fade out initial boot loading curtain only after WebGL frames have actually rendered
    let bootFadeTimer: number | null = null;
    let bootHideTimer: number | null = null;
    let bootRaf1: number | null = null;
    let bootRaf2: number | null = null;

    setWaterTransition((prev) =>
      prev.visible && prev.eyebrow === 'Загрузка игры' ? { ...prev, progress: 72 } : prev,
    );

    bootRaf1 = window.requestAnimationFrame(() => {
      bootRaf2 = window.requestAnimationFrame(() => {
        setWaterTransition((prev) =>
          prev.visible && prev.eyebrow === 'Загрузка игры'
            ? { ...prev, progress: 100, statusLabel: 'Готово' }
            : prev,
        );
        bootFadeTimer = window.setTimeout(() => {
          setWaterTransition((prev) =>
            prev.visible && prev.eyebrow === 'Загрузка игры' ? { ...prev, fadingOut: true } : prev,
          );
          bootHideTimer = window.setTimeout(() => {
            setWaterTransition((prev) =>
              prev.eyebrow === 'Загрузка игры'
                ? { ...prev, visible: false, fadingOut: false, progress: 0 }
                : prev,
            );
          }, 420);
        }, 120);
      });
    });

    return () => {
      if (bootRaf1 !== null) window.cancelAnimationFrame(bootRaf1);
      if (bootRaf2 !== null) window.cancelAnimationFrame(bootRaf2);
      if (bootFadeTimer !== null) window.clearTimeout(bootFadeTimer);
      if (bootHideTimer !== null) window.clearTimeout(bootHideTimer);
      if (nettingTimerRef.current) window.clearTimeout(nettingTimerRef.current);
      if (spearMsgTimerRef.current) window.clearTimeout(spearMsgTimerRef.current);
      soundEngine.stopEngine();
      world.dispose();
      worldRef.current = null;
    };
  }, [handleArrival, showToast]);

  // Sync visual fishing state into Three.js
  useEffect(() => {
    const rod = ROD_BY_ID[save.equipped.rodId];
    worldRef.current?.setFishingVisualState({
      phase,
      rigType: rod?.rigType ?? 'float',
      castPower,
      castDistanceM,
      lureDistanceM,
      floatDepthM,
      spinningStyle,
      biteIntensity: phase === 'biting' ? 1 : 0,
      fight,
    });
  }, [phase, castPower, castDistanceM, lureDistanceM, floatDepthM, spinningStyle, fight, save.equipped.rodId]);

  const startGame = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    keysPressedRef.current.clear();
    primaryHeldRef.current = false;
    soundEngine.unlockVoice();
    setShellState('playing');
    setExistingSaveFlag(true);
    document.body.dataset.state = 'playing';
  }, []);

  const handleToggleCamera = useCallback(() => {
    setSave((prev) => ({
      ...prev,
      cameraMode: prev.cameraMode === 'first_person' ? 'third_person' : 'first_person',
    }));
  }, []);

  const handleToggleMute = useCallback(() => {
    const nowMuted = soundEngine.toggleMute();
    setMuted(nowMuted);
    setSave((prev) => ({ ...prev, soundMuted: nowMuted }));
  }, []);

  const handleToggleHardcore = useCallback(() => {
    setSave((prev) => {
      const next = !prev.hardcoreMode;
      showToast(
        next
          ? 'Режим ХАРДКОР включён: без кнопки подсечки — следите за поплавком и вибрацией на спиннинге (+25% XP, +15% ₽).'
          : 'Обычный режим включён: кнопка «Подсечь» и звуковая сигнализация активны.',
        3400,
      );
      return { ...prev, hardcoreMode: next };
    });
  }, [showToast]);

  // Launch Cast after holding cast button
  const releaseCast = useCallback(() => {
    const st = saveRef.current;
    const rod = ROD_BY_ID[st.equipped.rodId];
    const bait = BAIT_BY_ID[st.equipped.baitId];
    const water = WATER_BY_ID[st.currentWaterId];
    if (!rod || !bait || !water) {
      setPhase('idle');
      return;
    }

    if (!st.equipped.lineId || !LINE_BY_ID[st.equipped.lineId]) {
      showToast('Нет лески! После обрыва купите новую леску в Магазине → «Лески и поплавки».', 3000);
      setPhase('idle');
      return;
    }

    if (rod.rigType === 'float' && (!st.equipped.floatId || !FLOAT_BY_ID[st.equipped.floatId])) {
      showToast('Нет поплавка! После обрыва купите новый поплавок в Магазине → «Лески и поплавки».', 3000);
      setPhase('idle');
      return;
    }

    if (!bait.rigTypes.includes(rod.rigType)) {
      showToast(`Наживка «${bait.name}» не подходит для этой снасти — смените наживку внизу слева.`);
      setPhase('idle');
      return;
    }

    if (!bait.isLure && (st.baitInventory[bait.id] ?? 0) <= 0) {
      showToast('Закончилась наживка! Смените её или купите в магазине.');
      setPhase('idle');
      return;
    }

    const iceActiveNow = isIceFishingAvailable(water, st.weather.season);
    if (iceActiveNow && !iceHoleDrilledRef.current) {
      showToast('Водоём подо льдом! Сначала пробурите лунку ледобуром.', 2400);
      setPhase('idle');
      return;
    }
    if (rod.rigType === 'ice' && !iceActiveNow) {
      showToast('Зимняя удочка работает только на замёрзшем водоёме (выберите зимнюю локацию или сезон «Зима»).', 2800);
      setPhase('idle');
      return;
    }

    const power = Math.max(0.28, castPowerRef.current);
    const distM = Math.round((6 + power * (rod.castRangeM - 6)) * 10) / 10;
    setCastDistanceM(distM);
    setLureDistanceM(distM);
    lureDistanceRef.current = distM;
    setPhase('casting');
    soundEngine.playCast();

    // Tick down active groundbait on cast (do NOT consume bait simply for casting/retrieving!)
    setSave((prev) => {
      let nextGb = prev.activeGroundbait;
      if (nextGb) {
        const rem = nextGb.remainingCasts - 1;
        nextGb = rem > 0 ? { ...nextGb, remainingCasts: rem } : null;
      }
      if (nextGb === prev.activeGroundbait) return prev;
      return {
        ...prev,
        activeGroundbait: nextGb,
      };
    });

    // After cast flight (~0.55s), land in water and schedule realistic bite timer
    window.setTimeout(() => {
      if (phaseRef.current !== 'casting') return;
      const pan = worldRef.current?.getLureStereoPan() ?? 0;
      soundEngine.playPlop(pan);
      haptics.pulseCastPlop();
      const equippedRod = ROD_BY_ID[saveRef.current.equipped.rodId];
      const lurePos = worldRef.current?.getLureWorldPosition() ?? { x: 0, z: -18 };
      const spot = evaluateCastSpotActivity(
        migrationRef.current,
        lurePos.x,
        lurePos.z,
        equippedRod?.rigType === 'spinning',
      );
      spotActivityRef.current = spot;
      setSpotActivity(spot);
      const initialBaitDepth =
        equippedRod?.rigType === 'float'
          ? Math.min(castDepthRef.current, floatDepthRef.current)
          : equippedRod?.rigType === 'feeder'
            ? castDepthRef.current
            : Math.min(
                Math.max(0.25, castDepthRef.current - 0.1),
                Math.max(0.25, getLureDepthProfile(saveRef.current.equipped.baitId).cruiseDepthM * 0.35),
              );
      lureDepthRef.current = initialBaitDepth;
      setLureDepthM(Math.round(initialBaitDepth * 10) / 10);

      const zoneMult = waterZoneRef.current?.biteMultiplier ?? 1.0;
      const castCurr = worldRef.current?.getCurrentSampleAtLure();
      const forecast = evaluateBiteForecast(
        water,
        saveRef.current.weather,
        saveRef.current.equipped,
        saveRef.current.activeGroundbait,
        castDepthRef.current,
        spot.multiplier * zoneMult,
        waterZoneRef.current ? `${waterZoneRef.current.name} · ${spot.label}` : spot.label,
        spinningStyleRef.current,
        initialBaitDepth,
        castCurr?.speed,
      );
      const timing = computeBiteTiming(forecast.percent, equippedRod?.sensitivity ?? 1.0);
      biteCountdownRef.current = timing.waitSec;
      setPhase('waiting');
    }, 520);
  }, [showToast]);

  // Hook the biting fish (or snag a rare sunken artifact from the bottom!)
  const attemptHookSet = useCallback(() => {
    const st = saveRef.current;
    const water = WATER_BY_ID[st.currentWaterId];
    const pan = worldRef.current?.getLureStereoPan() ?? 0;

    // Check if the hook snagged a sunken antique/artifact instead of a fish
    const artRoll = rollArtifactCatch(water, st.equipped, castDepthRef.current);
    if (artRoll) {
      soundEngine.playSplash(pan);
      haptics.pulseHookSet();
      pendingArtifactPriceRef.current = artRoll.marketPrice;
      const snagFight = createArtifactFight(artRoll.artifact, castDistanceRef.current);
      setFight(snagFight);
      setPhase('fighting');
      showToast('Зацеп на дне! Что-то тяжёлое — выматывайте аккуратно!', 2600);
      return;
    }

    const equippedRod = ROD_BY_ID[st.equipped.rodId];
    const lurePos = worldRef.current?.getLureWorldPosition() ?? { x: 0, z: -20 };
    const pitEval = evaluateDepthAtPoint(water, lurePos.x, lurePos.z, castDepthRef.current);
    const effectiveDepthM = pitEval.depthM;
    const activeBaitDepth =
      equippedRod?.rigType === 'float'
        ? Math.min(effectiveDepthM, floatDepthRef.current)
        : equippedRod?.rigType === 'feeder'
          ? effectiveDepthM
          : lureDepthRef.current;
    const hookCurr = worldRef.current?.getCurrentSampleAtLure();
    const picked = selectHookedFish(
      water,
      st.weather,
      st.equipped,
      st.activeGroundbait,
      effectiveDepthM,
      Math.random,
      spinningStyleRef.current,
      activeBaitDepth,
      pitEval.catfishPitBonus,
      hookCurr?.speed,
    );
    if (!picked) {
      // Missed strike consumes 1 non-lure bait
      setSave((prev) => {
        const curBait = BAIT_BY_ID[prev.equipped.baitId];
        if (!curBait || curBait.isLure) return prev;
        return {
          ...prev,
          baitInventory: {
            ...prev.baitInventory,
            [curBait.id]: Math.max(0, (prev.baitInventory[curBait.id] ?? 0) - 1),
          },
        };
      });
      soundEngine.playAnglerCue('missed');
      setPhase('idle');
      showToast('Рыба сорвалась при подсечке и сбила наживку.');
      return;
    }

    soundEngine.playSplash(pan);
    haptics.pulseHookSet();
    if (picked.weightKg >= 6.5 || picked.species.id === 'catfish') {
      soundEngine.playAnglerCue('exert', {
        speciesName: picked.species.name,
        weightKg: picked.weightKg,
      });
    }
    const activeStartDist =
      equippedRod?.rigType === 'spinning' ? lureDistanceRef.current : castDistanceRef.current;
    const newFight = createActiveFight(
      picked.species,
      picked.weightKg,
      picked.lengthCm,
      picked.trophyRank,
      activeStartDist,
    );
    setFight(newFight);
    setPhase('fighting');
    showToast(
      picked.species.isRareSpecial
        ? 'Ого! На крючке что-то особенное — берегите леску!'
        : 'Есть подсечка! Удерживайте кнопку катушки и следите за натяжением!',
      2800,
    );
  }, [showToast]);

  const handlePrimaryActionDown = useCallback(() => {
    if (shellStateRef.current !== 'playing' || sceneModeRef.current !== 'fishing') return;
    if (
      hubOpenRef.current ||
      diaryOpenRef.current ||
      auctionOpenRef.current ||
      photoModeRef.current ||
      pendingCatchRef.current ||
      pendingArtifactRef.current
    ) {
      return;
    }

    if (inBoatRef.current && !boatAnchoredRef.current) {
      showToast('Встаньте на якорь, чтобы забрасывать удочку.', 2000);
      return;
    }

    const p = phaseRef.current;
    primaryHeldRef.current = true;
    worldRef.current?.setInputState({ reeling: p === 'waiting' || p === 'fighting' });

    if (p === 'idle') {
      if (!rodEquippedRef.current) {
        setRodEquipped(true);
        worldRef.current?.setRodEquipped(true);
      }
      const curWaterNow = WATER_BY_ID[saveRef.current.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
      const curRodNow = ROD_BY_ID[saveRef.current.equipped.rodId];
      const iceActiveNow = isIceFishingAvailable(curWaterNow, saveRef.current.weather.season);
      if (iceActiveNow && curRodNow?.rigType === 'ice') {
        if (!iceHoleDrilledRef.current) {
          handleDrillIceHole();
          return;
        }
        releaseCast();
        return;
      }
      setCastPower(0.25);
      setPhase('charging');
    } else if (p === 'biting') {
      attemptHookSet();
    }
  }, [attemptHookSet, showToast]);

  const handlePrimaryActionUp = useCallback(() => {
    primaryHeldRef.current = false;
    worldRef.current?.setInputState({ reeling: false });

    if (phaseRef.current === 'charging') {
      releaseCast();
    }
  }, [releaseCast]);

  // Shared completion helper for both standard landing and big-fish landing net capture
  const finalizeLandedFight = useCallback((landedFight: ActiveFightState) => {
    primaryHeldRef.current = false;
    nettingInProgressRef.current = false;
    worldRef.current?.setInputState({ reeling: false });
    const water = WATER_BY_ID[saveRef.current.currentWaterId];

    // Record local catch pressure so repeated catches on one exact point spook nearby fish
    const lurePos = worldRef.current?.getLureWorldPosition() ?? { x: 0, z: -18 };
    migrationRef.current = registerCatchPressure(
      migrationRef.current,
      lurePos.x,
      lurePos.z,
      landedFight.weightKg,
    );

    // Sunken artifact retrieved!
    if (landedFight.artifactId) {
      const spec = ARTIFACT_BY_ID[landedFight.artifactId];
      if (spec) {
        const marketPrice = pendingArtifactPriceRef.current || spec.baseValue;
        const isFirstDiscovery = !saveRef.current.foundArtifactIds.includes(spec.id);
        const caughtArt: CaughtArtifact = {
          uid: `art_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
          artifactId: spec.id,
          name: spec.name,
          era: spec.era,
          rarity: spec.rarity,
          weightKg: spec.weightKg,
          marketPrice,
          xpEarned: spec.xpReward,
          waterId: water.id,
          waterName: water.name,
          foundAt: `День ${saveRef.current.weather.dayNumber}`,
          isFirstDiscovery,
        };
        const isSpecialArt = spec.rarity === 'rare' || spec.rarity === 'relic';
        soundEngine.playCatchFanfare(isSpecialArt);
        haptics.pulseCatch(isSpecialArt);
        setFight(null);
        setPhase('idle');
        setPendingArtifact(caughtArt);
        return;
      }
    }

    const prevRec = saveRef.current.diary[landedFight.speciesId];
    const isNewRecord = !prevRec || landedFight.weightKg > prevRec.maxWeightKg;

    import('./game/data/fishCatalog').then(({ FISH_BY_ID }) => {
      const sp = FISH_BY_ID[landedFight.speciesId];
      if (!sp) return;
      const basePrice = calculateFishMarketPrice(sp, landedFight.weightKg);
      const xpMult =
        landedFight.trophyRank === 'legendary'
          ? 2.6
          : landedFight.trophyRank === 'trophy'
            ? 1.9
            : landedFight.trophyRank === 'large'
              ? 1.35
              : 1.0;
      const baseXp = Math.round(sp.baseXp * xpMult);
      const { marketPrice, xpEarned } = applyHardcoreRewardMultiplier(
        basePrice,
        baseXp,
        Boolean(saveRef.current.hardcoreMode),
      );
      const spotName =
        waterZoneRef.current?.name ||
        currentZoneLabelRef.current ||
        (inBoatRef.current ? 'С лодки' : isIceFishingAvailable(water, saveRef.current.weather.season) ? 'Со льда (лунка)' : 'С берега / пирса');
      const depthVal = Math.round(castDepthRef.current * 10) / 10;
      const caught: CaughtFish = {
        uid: `fish_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
        speciesId: sp.id,
        speciesName: sp.name,
        weightKg: landedFight.weightKg,
        lengthCm: landedFight.lengthCm,
        waterId: water.id,
        waterName: water.name,
        spotLabel: spotName,
        depthM: depthVal,
        caughtAt: `День ${saveRef.current.weather.dayNumber}`,
        caughtDateIso: new Date().toISOString(),
        trophyRank: landedFight.trophyRank,
        marketPrice,
        xpEarned,
        isNewRecord,
      };
      const isSpecialCatch =
        Boolean(sp.isRareSpecial) ||
        caught.trophyRank === 'trophy' ||
        caught.trophyRank === 'legendary';
      soundEngine.playCatchFanfare(isSpecialCatch);
      soundEngine.playAnglerCue(isSpecialCatch ? 'trophy' : 'catch', {
        speciesName: sp.name,
        weightKg: landedFight.weightKg,
        isNewRecord,
        isSpecial: isSpecialCatch,
      });
      haptics.pulseCatch(isSpecialCatch);
      setFight(null);
      setPhase('idle');
      setPendingCatch(caught);
    });
  }, []);

  const handleUseLandingNet = useCallback(() => {
    if (shellStateRef.current !== 'playing' || sceneModeRef.current !== 'fishing') return;
    if (phaseRef.current !== 'fighting' || !fightRef.current || nettingInProgressRef.current) return;
    if (!fightRef.current.needsLandingNetNow) return;

    const captured = attemptLandingNetCapture(fightRef.current, saveRef.current.equipped);
    if (captured.status !== 'landed') return;

    nettingInProgressRef.current = true;
    primaryHeldRef.current = false;
    worldRef.current?.setInputState({ reeling: false });
    worldRef.current?.triggerLandingNetScoop();
    const pan = worldRef.current?.getLureStereoPan() ?? 0;
    soundEngine.playSplash(pan);
    haptics.pulseHookSet();
    showToast('Подводим крупную рыбу в подсак!', 1400);

    if (nettingTimerRef.current) window.clearTimeout(nettingTimerRef.current);
    nettingTimerRef.current = window.setTimeout(() => {
      nettingTimerRef.current = null;
      finalizeLandedFight(captured);
    }, 360);
  }, [finalizeLandedFight, showToast]);

  const handleRetrieveLine = useCallback(() => {
    if (nettingTimerRef.current) {
      window.clearTimeout(nettingTimerRef.current);
      nettingTimerRef.current = null;
    }
    nettingInProgressRef.current = false;
    primaryHeldRef.current = false;
    worldRef.current?.setInputState({ reeling: false });
    setFight(null);
    setPhase('idle');
    showToast('Снасть вымотана.', 1400);
  }, [showToast]);

  // Quick tap anywhere on the 3D water viewport triggers hook-set in Hardcore Mode
  // (crucial when holding «Проводка» on spinning with one thumb and tapping water with the other!)
  const handleViewportPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    canvasTapRef.current = { x: e.clientX, y: e.clientY, downAt: performance.now() };
  }, []);

  const handleViewportPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const start = canvasTapRef.current;
      canvasTapRef.current = null;
      if (!start) return;
      if (shellStateRef.current !== 'playing' || sceneModeRef.current !== 'fishing') return;
      if (hubOpenRef.current || photoModeRef.current || pendingCatchRef.current || pendingArtifactRef.current) return;

      const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      const dur = performance.now() - start.downAt;
      if (dist > 14 || dur > 340) return;

      if (phaseRef.current === 'biting') {
        attemptHookSet();
      } else if (phaseRef.current === 'waiting' && saveRef.current.hardcoreMode) {
        worldRef.current?.triggerFalseStrike();
        soundEngine.playCast();
      }
    },
    [attemptHookSet],
  );

  // Core 20Hz gameplay logic loop for charging cast, bite timer, and fish fight physics
  useEffect(() => {
    let lastMs = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastMs) / 1000);
      lastMs = now;

      if (
        shellStateRef.current !== 'playing' ||
        sceneModeRef.current !== 'fishing' ||
        hubOpenRef.current ||
        diaryOpenRef.current ||
        auctionOpenRef.current ||
        photoModeRef.current ||
        pendingCatchRef.current ||
        pendingArtifactRef.current
      ) {
        return;
      }

      // Step real-time manual ice-hole drilling (only advances while user holds or cranks!)
      const curLoopWater = WATER_BY_ID[saveRef.current.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
      const curLoopIce = isIceFishingAvailable(curLoopWater, saveRef.current.weather.season);
      if (curLoopIce) {
        if (drillActiveRef.current && drillHoldingRef.current) {
          const stepRes = stepManualDrilling(
            drillProgressRef.current,
            dt,
            saveRef.current,
            curLoopWater,
            saveRef.current.weather.season,
            true,
            0,
            selectedAugerDiameterRef.current,
          );
          drillProgressRef.current = stepRes.nextProgress;
          setDrillingProgress(stepRes.nextProgress);
          setDrillDepthCm(stepRes.depthCm);
          const tgt = drillTargetRef.current;
          worldRef.current?.setAugerDrillingState(
            true,
            stepRes.nextProgress,
            true,
            tgt?.x,
            tgt?.z,
          );
          soundEngine.playIceDrillCrunch(0.75);
          if (stepRes.completed) {
            drillActiveRef.current = false;
            drillHoldingRef.current = false;
            setDrillHolding(false);
            setDrillModalOpen(false);
            worldRef.current?.setAugerDrillingState(false, 1, false);
            const holePos = worldRef.current?.drillIceHoleAtPlayer(tgt?.x, tgt?.z) ?? tgt ?? { x: 0, z: -14 };
            const newHole: IceHoleState = {
              id: `hole_${Date.now()}_${Math.floor(Math.random() * 999)}`,
              x: holePos.x,
              z: holePos.z,
              depthCm: stepRes.thicknessCm,
              maxDepthCm: stepRes.thicknessCm,
              completed: true,
            };
            const nextHoles = [...iceHolesRef.current, newHole];
            iceHolesRef.current = nextHoles;
            setIceHoles(nextHoles);
            setIceHoleDrilled(true);
            iceHoleDrilledRef.current = true;
            worldRef.current?.syncIceHoles(nextHoles);
            drillTargetRef.current = null;
            drillProgressRef.current = 0;
            setDrillingProgress(0);
            setDrillDepthCm(0);
            soundEngine.playSplash(0);
            haptics.pulseHookSet();
            showToast(
              `Лунка №${nextHoles.length} пробурена (${stepRes.thicknessCm} см)! Ловите или ставьте жерлицу.`,
              2600,
            );
          }
        } else if (drillActiveRef.current && !drillHoldingRef.current) {
          worldRef.current?.setAugerDrillingState(
            true,
            drillProgressRef.current,
            false,
            drillTargetRef.current?.x,
            drillTargetRef.current?.z,
          );
        }

        // Step armed winter tip-ups («жерлицы») waiting for predator strikes
        if (activeTipUpsRef.current.length > 0) {
          const tuStep = stepTipUps(activeTipUpsRef.current, dt, curLoopWater);
          if (tuStep.triggeredIds.length > 0) {
            activeTipUpsRef.current = tuStep.nextTipUps;
            setActiveTipUps(tuStep.nextTipUps);
            worldRef.current?.syncTipUps(tuStep.nextTipUps);
            soundEngine.playFlagSnap(0);
            haptics.pulseBite();
            showToast('ФЛАЖОК СРАБОТАЛ! Скорее проверяйте жерлицу!', 3800);
          } else {
            activeTipUpsRef.current = tuStep.nextTipUps;
          }
        }

        // Step deployed winter nodding rod («зимняя удочка с кивком»)
        if (nodderRodRef.current) {
          const nRes = stepNodderRod(
            nodderRodRef.current,
            dt,
            curLoopWater,
            selectedAugerDiameterRef.current,
            now * 0.001,
          );
          nodderRodRef.current = nRes.next;
          setNodderRod(nRes.next);
          if (nRes.justBit) {
            soundEngine.playFeederBell(0);
            haptics.pulseBite();
            showToast(
              nRes.next.status === 'bite_lift'
                ? 'КИВОК ВВЕРХ! Подсекайте зимнюю удочку!'
                : 'КИВОК ВНИЗ! Подсекайте зимнюю удочку!',
              3000,
            );
          } else if (nRes.justMissed) {
            showToast('Поклёвка на кивок ушла — ждите следующую.', 2200);
          }
        }

        const nextWarmth = stepWarmthLevel(
          warmthRef.current,
          dt,
          saveRef.current,
          true,
          insideTentRef.current,
        );
        warmthRef.current = nextWarmth;
        if (Math.abs(nextWarmth - warmthPct) >= 0.4 || nextWarmth <= 0 || nextWarmth >= 100) {
          setWarmthPct(nextWarmth);
        }
        if (nextWarmth < 25 && !iceWarnedRef.current) {
          iceWarnedRef.current = true;
          showToast('Холодно! Наденьте зимний костюм или зайдите в палатку.', 2800);
        } else if (nextWarmth > 45) {
          iceWarnedRef.current = false;
        }
      }

      // Step active crayfish traps («раколовки») waiting for crayfish
      if (activeCrayfishTrapsRef.current.length > 0) {
        const cfStep = stepCrayfishTraps(activeCrayfishTrapsRef.current, dt);
        activeCrayfishTrapsRef.current = cfStep.nextTraps;
        if (cfStep.readyIds.length > 0) {
          lastCrayfishUiMsRef.current = now;
          setActiveCrayfishTraps(cfStep.nextTraps);
          worldRef.current?.syncCrayfishTraps(cfStep.nextTraps);
          soundEngine.playPlop(0);
          haptics.pulseBite();
          showToast('РАКОЛОВКА ГОТОВА! Пора доставать улов!', 3600);
        } else if (now - lastCrayfishUiMsRef.current >= 950) {
          lastCrayfishUiMsRef.current = now;
          setActiveCrayfishTraps(cfStep.nextTraps);
        }
      }

      // Step secondary bottom/feeder rod with clip-on brass bell chimes
      if (secondaryRodRef.current.deployed && !isIceFishingAvailable(curLoopWater, saveRef.current.weather.season)) {
        const srStep = stepSecondaryRod(
          secondaryRodRef.current,
          dt,
          curLoopWater,
          saveRef.current.weather,
          saveRef.current.activeGroundbait,
        );
        secondaryRodRef.current = srStep.next;
        if (srStep.biteStarted || srStep.missed) {
          setSecondaryRod(srStep.next);
          worldRef.current?.syncSecondaryFeederRod(srStep.next);
        }
        if (srStep.ringBell) {
          soundEngine.playFeederBell(0.55);
          haptics.pulseBite();
          if (srStep.biteStarted) {
            soundEngine.playAnglerCue('bite');
            showToast('Колокольчик на донке #2 звенит! Жмите «ДОНКА #2! Подсечь»!', 3600);
          }
        }
        if (srStep.missed) {
          showToast('На донке #2 поклёвка стихла — ждём следующую.', 2200);
        }
      }

      // Sample river current at lure for HUD telemetry
      const liveCurr = worldRef.current?.getCurrentSampleAtLure();
      if (liveCurr) {
        const nextLabel = liveCurr.zoneLabel;
        const nextSpeed = Math.round(liveCurr.speed * 10) / 10;
        if (nextLabel !== currentZoneLabelRef.current) {
          currentZoneLabelRef.current = nextLabel;
          setCurrentZoneLabel(nextLabel);
        }
        if (Math.abs(nextSpeed - currentSpeedRef.current) >= 0.1) {
          currentSpeedRef.current = nextSpeed;
          setCurrentSpeed(nextSpeed);
        }
      }

      // Advance migrating fish schools, emit ambient surface rings & predator hunting splashes
      const migStep = stepLakeMigration(
        migrationRef.current,
        dt,
        activeGroundbaitPosRef.current,
      );
      migrationRef.current = migStep.nextState;
      for (const ev of migStep.events) {
        worldRef.current?.spawnSurfaceActivity(ev.kind, ev.x, ev.z, ev.intensity);
        if (ev.kind === 'predator_splash') {
          const evPan = worldRef.current?.getPanForWorldPoint(ev.x, ev.z) ?? 0;
          soundEngine.playPlop(evPan);
        }
      }

      // Periodically evaluate local spot richness / depletion for HUD & bite probability
      if (now - lastSpotEvalMsRef.current >= 550) {
        lastSpotEvalMsRef.current = now;
        const eqRod = ROD_BY_ID[saveRef.current.equipped.rodId];
        const spotPos =
          phaseRef.current === 'waiting' || phaseRef.current === 'biting' || phaseRef.current === 'fighting'
            ? (worldRef.current?.getLureWorldPosition() ?? { x: 0, z: -18 })
            : (worldRef.current?.getAimedCastPosition(14) ?? { x: 0, z: -18 });
        const nextSpot = evaluateCastSpotActivity(
          migrationRef.current,
          spotPos.x,
          spotPos.z,
          eqRod?.rigType === 'spinning',
        );
        const prevSpot = spotActivityRef.current;
        if (
          prevSpot.status !== nextSpot.status ||
          Math.abs(prevSpot.multiplier - nextSpot.multiplier) >= 0.05
        ) {
          spotActivityRef.current = nextSpot;
          setSpotActivity(nextSpot);
        }
      }

      const p = phaseRef.current;
      if (p === 'charging' && primaryHeldRef.current) {
        setCastPower((prev) => Math.min(1, prev + dt * 0.95));
      } else if (p === 'waiting') {
        // Spinning retrieve pulls lure toward shore and accelerates strike realistically
        const rod = ROD_BY_ID[saveRef.current.equipped.rodId];
        const reel = REEL_BY_ID[saveRef.current.equipped.reelId];
        const rigType = rod?.rigType ?? 'float';
        const isHardcore = Boolean(saveRef.current.hardcoreMode);
        const mult = rigType === 'spinning' && primaryHeldRef.current ? 1.65 : 1.0;
        if (rigType === 'spinning') {
          const nextLureDepth = stepSpinningLureDepth(
            lureDepthRef.current,
            castDepthRef.current,
            saveRef.current.equipped.baitId,
            spinningStyleRef.current,
            primaryHeldRef.current,
            dt,
          );
          if (Math.abs(nextLureDepth - lureDepthRef.current) >= 0.01) {
            lureDepthRef.current = nextLureDepth;
            const roundedDepth = Math.round(nextLureDepth * 10) / 10;
            setLureDepthM((prev) => (prev === roundedDepth ? prev : roundedDepth));
          }
        }
        if (rigType === 'spinning' && primaryHeldRef.current) {
          soundEngine.playReelTick(18, false, saveRef.current.equipped.reelId);
          const styleRate =
            spinningStyleRef.current === 'steady'
              ? 1.8
              : spinningStyleRef.current === 'jig'
                ? 1.35
                : 1.5;
          const nextLureDist = Math.max(
            0,
            lureDistanceRef.current - styleRate * (reel?.retrieveSpeed ?? 1.0) * dt,
          );
          lureDistanceRef.current = nextLureDist;
          setLureDistanceM(Math.round(nextLureDist * 10) / 10);
          if (nextLureDist <= 2.5) {
            primaryHeldRef.current = false;
            worldRef.current?.setInputState({ reeling: false });
            setPhase('idle');
            showToast('Приманка доведена до берега — забросьте снова.', 1800);
            return;
          }
        }
        const activeWaitBaitDepth =
          rigType === 'float'
            ? Math.min(castDepthRef.current, floatDepthRef.current)
            : rigType === 'feeder'
              ? castDepthRef.current
              : lureDepthRef.current;
        biteCountdownRef.current -= dt * mult;
        if (biteCountdownRef.current <= 0) {
          if (!canTriggerBiteNow(rigType, isHardcore, primaryHeldRef.current)) {
            // In Hardcore spinning, hold strike ready until the angler actively reels the lure
            biteCountdownRef.current = 0.12;
          } else {
            const curWater = WATER_BY_ID[saveRef.current.currentWaterId];
            const curSample = worldRef.current?.getCurrentSampleAtLure();
            const curForecast = evaluateBiteForecast(
              curWater,
              saveRef.current.weather,
              saveRef.current.equipped,
              saveRef.current.activeGroundbait,
              castDepthRef.current,
              spotActivityRef.current.multiplier * (waterZoneRef.current?.biteMultiplier ?? 1.0),
              spotActivityRef.current.label,
              spinningStyleRef.current,
              activeWaitBaitDepth,
              curSample?.speed,
            );
            const timing = computeBiteTiming(curForecast.percent, rod?.sensitivity ?? 1.0);
            biteWindowRef.current = timing.hookWindowSec + (isHardcore ? 0.35 : 0);
            const pan = worldRef.current?.getLureStereoPan() ?? 0;

            if (isHardcore) {
              // Authentic Hardcore cues: NO bell, NO banner — watch float/tip or feel spinning strike vibration
              soundEngine.playPlop(pan);
              if (rigType === 'spinning') {
                haptics.pulseSpinningStrike();
                worldRef.current?.triggerStrikeImpulse(true);
                lastSpinTugMsRef.current = now;
              } else {
                worldRef.current?.triggerStrikeImpulse(false);
              }
            } else {
              soundEngine.playBiteBell(pan);
              soundEngine.playAnglerCue('bite');
              haptics.pulseBite();
              worldRef.current?.triggerStrikeImpulse(rigType === 'spinning');
            }
            setPhase('biting');
          }
        }
      } else if (p === 'biting') {
        const rod = ROD_BY_ID[saveRef.current.equipped.rodId];
        if (
          saveRef.current.hardcoreMode &&
          rod?.rigType === 'spinning' &&
          now - lastSpinTugMsRef.current >= 550
        ) {
          lastSpinTugMsRef.current = now;
          haptics.pulseSpinningTug();
          worldRef.current?.triggerStrikeImpulse(true);
        }
        biteWindowRef.current -= dt;
        if (biteWindowRef.current <= 0) {
          // Missed bite: fish steals non-lure bait and angler must recast
          const missedBait = BAIT_BY_ID[saveRef.current.equipped.baitId];
          const lostBait = Boolean(missedBait && !missedBait.isLure);
          if (lostBait) {
            setSave((prev) => {
              const curBait = BAIT_BY_ID[prev.equipped.baitId];
              if (!curBait || curBait.isLure) return prev;
              return {
                ...prev,
                baitInventory: {
                  ...prev.baitInventory,
                  [curBait.id]: Math.max(0, (prev.baitInventory[curBait.id] ?? 0) - 1),
                },
              };
            });
          }
          primaryHeldRef.current = false;
          worldRef.current?.setInputState({ reeling: false });
          setPhase('idle');
          showToast(
            lostBait
              ? saveRef.current.hardcoreMode
                ? 'Поклёвка упущена — наживка сбита, перебросьте снасть!'
                : 'Рыба сбила наживку — перебросьте снасть!'
              : saveRef.current.hardcoreMode
                ? 'Поклёвка упущена — следите внимательнее!'
                : 'Рыба бросила приманку — подсекайте вовремя!',
            2400,
          );
        }
      } else if (p === 'fighting' && fightRef.current && !nettingInProgressRef.current) {
        const reeling = primaryHeldRef.current;
        const equippedReelId = saveRef.current.equipped.reelId;
        if (reeling) {
          soundEngine.playReelTick(fightRef.current.lineTension, true, equippedReelId);
        }
        const prevNeededNet = Boolean(fightRef.current.needsLandingNetNow);
        const fightCurr = worldRef.current?.getCurrentSampleAtLure();
        const nextFight = stepFightPhysics(
          fightRef.current,
          saveRef.current.equipped,
          reeling,
          reeling && fightRef.current.lineTension < 75,
          dt,
          Math.random,
          fightCurr?.speed ?? 0,
        );
        soundEngine.playDragScream(
          nextFight.lineTension,
          nextFight.weightKg,
          nextFight.fishRunning,
          equippedReelId,
          nextFight.dragSetting,
        );
        haptics.pulseHighTension(nextFight.lineTension);

        if (nextFight.status === 'landed') {
          finalizeLandedFight(nextFight);
        } else if (nextFight.status === 'snapped') {
          const snappedSpecies = FISH_BY_ID[fightRef.current.speciesId]?.name;
          primaryHeldRef.current = false;
          worldRef.current?.setInputState({ reeling: false });
          let lostSummary: string[] = [];
          const snapPrev = saveRef.current;
          const snapRod = ROD_BY_ID[snapPrev.equipped.rodId];
          const lostLineId = snapPrev.equipped.lineId;
          const lostLineName = lostLineId ? LINE_BY_ID[lostLineId]?.name : null;
          if (lostLineName) lostSummary.push('леска');
          const lostFloatId = snapRod?.rigType === 'float' ? snapPrev.equipped.floatId : undefined;
          const lostFloatName = lostFloatId ? FLOAT_BY_ID[lostFloatId]?.name : null;
          if (lostFloatName) lostSummary.push('поплавок');
          const curSnapBait = BAIT_BY_ID[snapPrev.equipped.baitId];
          if (curSnapBait) lostSummary.push(curSnapBait.isLure ? 'приманка' : 'наживка');

          setSave((prev) => {
            const curBait = BAIT_BY_ID[prev.equipped.baitId];
            const nextBaitInventory = curBait
              ? {
                  ...prev.baitInventory,
                  [curBait.id]: Math.max(0, (prev.baitInventory[curBait.id] ?? 0) - 1),
                }
              : prev.baitInventory;

            const remainingLines = prev.ownedLineIds.filter((id) => id !== prev.equipped.lineId);
            const nextLineId = remainingLines[0] ?? '';

            const isFloatRig = ROD_BY_ID[prev.equipped.rodId]?.rigType === 'float';
            const prevFloats = prev.ownedFloatIds ?? [];
            const remainingFloats =
              isFloatRig && prev.equipped.floatId
                ? prevFloats.filter((id) => id !== prev.equipped.floatId)
                : prevFloats;
            const nextFloatId = isFloatRig
              ? (remainingFloats[0] ?? '')
              : prev.equipped.floatId;

            return {
              ...prev,
              ownedLineIds: remainingLines,
              ownedFloatIds: remainingFloats,
              baitInventory: nextBaitInventory,
              equipped: {
                ...prev.equipped,
                lineId: nextLineId,
                floatId: nextFloatId,
              },
            };
          });
          const pan = worldRef.current?.getLureStereoPan() ?? 0;
          soundEngine.playSplash(pan);
          soundEngine.playAnglerCue('snap', { speciesName: snappedSpecies });
          haptics.pulseSnap();
          setFight(null);
          setPhase('idle');
          const lostTxt = lostSummary.length > 0 ? ` Потеряно: ${lostSummary.join(', ')} — купите заново в Магазине.` : '';
          showToast(`Обрыв снасти!${lostTxt}`, 4400);
        } else if (nextFight.status === 'escaped') {
          const escapedSpecies = FISH_BY_ID[fightRef.current.speciesId]?.name;
          primaryHeldRef.current = false;
          worldRef.current?.setInputState({ reeling: false });
          setSave((prev) => {
            const curBait = BAIT_BY_ID[prev.equipped.baitId];
            if (!curBait || curBait.isLure) return prev;
            return {
              ...prev,
              baitInventory: {
                ...prev.baitInventory,
                [curBait.id]: Math.max(0, (prev.baitInventory[curBait.id] ?? 0) - 1),
              },
            };
          });
          soundEngine.playAnglerCue('escaped', { speciesName: escapedSpecies });
          setFight(null);
          setPhase('idle');
          showToast(
            prevNeededNet
              ? 'Рыба сорвалась у берега! Крупный улов нужно брать кнопкой «Взять в подсак» (клавиша G).'
              : 'Слабина лески — рыба сошла с крючка!',
            3200,
          );
        } else {
          setFight(nextFight);
        }
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, [finalizeLandedFight, showToast]);

  // Unified Window Keyboard Listeners (WASD/Arrows, Space, V, M, J, Escape/P) + blur safety
  useEffect(() => {
    const syncKeysToWorld = () => {
      const k = keysPressedRef.current;

      if (sceneModeRef.current === 'driving') {
        const steer =
          (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
          (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
        worldRef.current?.setInputState({
          steer,
          throttle: k.has('KeyW') || k.has('ArrowUp') ? 1 : 0,
          brake: k.has('KeyS') || k.has('ArrowDown') ? 1 : 0,
        });
      } else {
        // Pure movement on WASD (matching left cross) + 3D spatial rotation on Arrow keys / Q & E (matching right joystick)
        const moveX = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
        const moveY = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
        const lookX =
          (k.has('ArrowRight') || k.has('KeyE') ? 1 : 0) -
          (k.has('ArrowLeft') || k.has('KeyQ') ? 1 : 0);
        const lookY = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0);
        worldRef.current?.setInputState({
          moveX,
          moveY,
          lookX,
          lookY,
          steer: 0,
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (shellStateRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (photoModeRef.current) {
          setPhotoMode(false);
        } else if (auctionOpenRef.current) {
          setAuctionArtifact(null);
        } else if (diaryOpenRef.current) {
          setDiaryOpen(false);
        } else if (talkingNpcSlotRef.current !== null) {
          setTalkingNpcSlot(null);
          worldRef.current?.setTalkingNpcSlot(null);
        } else if (hubOpenRef.current) {
          setHubTab(null);
        } else {
          setShellState((s) => (s === 'paused' ? 'playing' : 'paused'));
        }
        return;
      }

      if (shellStateRef.current !== 'playing') return;

      if (e.code === 'KeyV' && !e.repeat) {
        handleToggleCamera();
        return;
      }
      if (
        e.code === 'KeyM' &&
        !e.repeat &&
        (sceneModeRef.current === 'fishing' || sceneModeRef.current === 'home')
      ) {
        setHubTab((prev) => (prev === 'waters' ? null : 'waters'));
        return;
      }
      if (
        e.code === 'KeyJ' &&
        !e.repeat &&
        (sceneModeRef.current === 'fishing' || sceneModeRef.current === 'home')
      ) {
        setDiaryOpen((prev) => !prev);
        return;
      }
      if (e.code === 'KeyG' && !e.repeat && sceneModeRef.current === 'fishing') {
        handleUseLandingNet();
        return;
      }
      if (e.code === 'KeyR' && !e.repeat && sceneModeRef.current === 'fishing') {
        handleToggleRodEquipped();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat && sceneModeRef.current === 'fishing' && phaseRef.current === 'idle') {
        const slot = nearbyNpcSlotRef.current;
        if (slot === null) {
          showToast('Подойдите ближе к рыбаку на берегу, чтобы заговорить.', 1800);
          return;
        }
        setTalkingNpcSlot(slot);
        worldRef.current?.setTalkingNpcSlot(slot);
        return;
      }
      if (e.code === 'Space' && !e.repeat && sceneModeRef.current === 'spearfishing') {
        e.preventDefault();
        worldRef.current?.shootSpeargun();
        return;
      }
      if (e.code === 'Space' && !e.repeat && sceneModeRef.current === 'fishing') {
        e.preventDefault();
        handlePrimaryActionDown();
        return;
      }

      keysPressedRef.current.add(e.code);
      syncKeysToWorld();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && sceneModeRef.current === 'fishing') {
        handlePrimaryActionUp();
      }
      keysPressedRef.current.delete(e.code);
      syncKeysToWorld();
    };

    const onBlur = () => {
      keysPressedRef.current.clear();
      primaryHeldRef.current = false;
      worldRef.current?.setInputState({
        moveX: 0,
        moveY: 0,
        lookX: 0,
        lookY: 0,
        steer: 0,
        throttle: 0,
        brake: 0,
        reeling: false,
      });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [startGame, handleToggleCamera, handlePrimaryActionDown, handlePrimaryActionUp, handleUseLandingNet, handleToggleRodEquipped]);

  // Catch handling (Keep vs Release, with keepnet capacity check)
  const handleFinalizeCatch = (keep: boolean) => {
    if (!pendingCatch) return;
    if (keep) {
      const cap = evaluateKeepnetCapacity(save, pendingCatch.weightKg);
      if (!cap.canFitIncoming) {
        showToast(cap.overflowReason ?? 'Садок переполнен! Продайте рыбу или купите садок больше.', 3400);
        return;
      }
    }
    setSave((prev) => {
      const curBait = BAIT_BY_ID[prev.equipped.baitId];
      const nextBaitInv =
        curBait && !curBait.isLure
          ? {
              ...prev.baitInventory,
              [curBait.id]: Math.max(0, (prev.baitInventory[curBait.id] ?? 0) - 1),
            }
          : prev.baitInventory;
      const withBait = { ...prev, baitInventory: nextBaitInv };
      const afterCatch = recordCatchInSave(withBait, pendingCatch, keep);
      const withTour = advanceTournamentOnCatch(afterCatch, pendingCatch);
      const { nextProgress, newlyCompleted } = advanceQuestsOnCatch(withTour, pendingCatch);
      if (newlyCompleted.length > 0) {
        window.setTimeout(
          () => showToast(`Квест выполнен: «${newlyCompleted[0].title}»! Заберите награду в «Квестах».`, 3800),
          350,
        );
      }
      return { ...withTour, questProgress: nextProgress };
    });
    showToast(
      keep
        ? `${pendingCatch.speciesName} (${pendingCatch.weightKg.toFixed(2)} кг) отправлена в садок.`
        : `${pendingCatch.speciesName} отпущена! Бонус опыта +${Math.round(pendingCatch.xpEarned * 1.35)} XP.`,
    );
    setPendingCatch(null);
  };

  const handleFinalizeArtifact = (sellNow: boolean) => {
    if (!pendingArtifact) return;
    if (sellNow) soundEngine.playCoin();
    setSave((prev) => recordArtifactInSave(prev, pendingArtifact, sellNow));
    showToast(
      sellNow
        ? `Находка «${pendingArtifact.name}» продана антиквару за ${pendingArtifact.marketPrice.toLocaleString('ru-RU')} ₽!`
        : `Находка «${pendingArtifact.name}» убрана в рюкзак — продайте её на рынке.`,
    );
    setPendingArtifact(null);
  };

  // Atomic Tackle + Groundbait Confirm Handler (used by FishingHud & HomeHud «Подтвердить» button)
  const handleConfirmTackle = (payload: TackleConfirmPayload) => {
    const chosenBatch =
      payload.groundbaitAction === 'apply' && payload.groundbaitBatchId
        ? save.groundbaitBatches.find((b) => b.id === payload.groundbaitBatchId)
        : null;
    const hadActiveGb = Boolean(save.activeGroundbait);

    setSave((prev) => {
      const nextEq = {
        ...prev.equipped,
        rodId: payload.rodId,
        reelId: payload.reelId,
        lineId: payload.lineId,
        baitId: payload.baitId,
        floatId:
          payload.floatId !== undefined ? payload.floatId : prev.equipped.floatId,
      };
      const newRod = ROD_BY_ID[nextEq.rodId];
      const currBait = BAIT_BY_ID[nextEq.baitId];
      const currBaitQty = Number(prev.baitInventory[nextEq.baitId] ?? 0);
      if (
        newRod &&
        (!currBait ||
          !currBait.rigTypes.includes(newRod.rigType) ||
          (!currBait.isLure && currBaitQty <= 0))
      ) {
        const match = Object.entries(prev.baitInventory).find(
          ([bId, qty]) => qty > 0 && BAIT_BY_ID[bId]?.rigTypes.includes(newRod.rigType),
        );
        if (match) nextEq.baitId = match[0];
      }

      let nextState: PlayerSaveState = { ...prev, equipped: nextEq };
      if (payload.groundbaitAction === 'clear') {
        nextState = clearGroundbaitInSave(nextState);
      } else if (payload.groundbaitAction === 'apply' && payload.groundbaitBatchId) {
        nextState = applyGroundbaitBatchInSave(nextState, payload.groundbaitBatchId);
      }
      return nextState;
    });

    if (payload.groundbaitAction === 'clear') {
      activeGroundbaitPosRef.current = null;
      showToast('Снасти подтверждены · прикормка убрана.', 2200);
    } else if (chosenBatch) {
      if (sceneModeRef.current === 'fishing') {
        const pan = worldRef.current?.getLureStereoPan() ?? 0;
        soundEngine.playPlop(pan);
        worldRef.current?.triggerWaterSplash(0.8);
        activeGroundbaitPosRef.current = worldRef.current?.getAimedCastPosition(13) ?? { x: 0, z: -18 };
      }
      showToast(
        hadActiveGb
          ? `Снасти подтверждены · прикормка сменена на «${chosenBatch.name}» (+${Math.round(chosenBatch.attractBonus * 100)}%)!`
          : `Снасти подтверждены · прикормка «${chosenBatch.name}» активирована (+${Math.round(chosenBatch.attractBonus * 100)}%)!`,
        2800,
      );
    } else {
      showToast('Снасти подтверждены и собраны.', 1800);
    }
  };

  const handleThrowGroundbait = (batchId: string) => {
    const batch = save.groundbaitBatches.find((b) => b.id === batchId);
    if (!batch) return;
    const wasActive = Boolean(save.activeGroundbait);
    if (sceneModeRef.current === 'fishing') {
      const pan = worldRef.current?.getLureStereoPan() ?? 0;
      soundEngine.playPlop(pan);
      worldRef.current?.triggerWaterSplash(0.8);
      activeGroundbaitPosRef.current = worldRef.current?.getAimedCastPosition(13) ?? { x: 0, z: -18 };
    }
    setSave((prev) => applyGroundbaitBatchInSave(prev, batchId));
    showToast(
      wasActive
        ? `Прикормка сменена на «${batch.name}» (+${Math.round(batch.attractBonus * 100)}% на 5 забр.)!`
        : `Прикормка «${batch.name}» готова (+${Math.round(batch.attractBonus * 100)}% на 5 забр.)!`,
    );
  };

  const handleGoHome = useCallback(() => {
    if (nettingTimerRef.current) {
      window.clearTimeout(nettingTimerRef.current);
      nettingTimerRef.current = null;
    }
    nettingInProgressRef.current = false;
    primaryHeldRef.current = false;
    worldRef.current?.setInputState({ reeling: false, throttle: 0, brake: 0, steer: 0 });
    soundEngine.stopEngine();
    setDrivingDest(null);
    setDeliveryJob(null);
    worldRef.current?.setDeliveryJob(false);
    setInBoat(false);
    setBoatAnchored(false);
    worldRef.current?.setBoatState(false, false);
    setFight(null);
    setPhase('idle');
    setHubTab(null);
    setDiaryOpen(false);
    setPhotoMode(false);
    setSceneMode('home');
    worldRef.current?.setSceneMode('home');
    showToast('Вы вернулись домой к гаражу.', 2200);
  }, [showToast]);

  const handleRescueToHome = useCallback(() => {
    soundEngine.stopEngine();
    worldRef.current?.setInputState({ throttle: 0, brake: 0, steer: 0 });
    worldRef.current?.setDeliveryJob(false);
    setDeliveryJob(null);
    setDrivingDest(null);
    setSceneMode('home');
    worldRef.current?.setSceneMode('home');
    showToast(
      'Эвакуатор вернул машину домой. Для этой дороги купите или выберите внедорожник в Магазине → Техника!',
      4200,
    );
  }, [showToast]);

  // Economy & Hub handlers
  const handleUnlockWater = (waterId: string) => {
    const status = checkWaterUnlockStatus(save, waterId);
    const water = WATER_BY_ID[waterId];
    if (!status.canUnlockNow || !water) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - water.unlockCost,
      unlockedWaterIds: [...prev.unlockedWaterIds, waterId],
    }));
    showToast(`Водоём «${water.name}» открыт!`);
  };

  const handleTravelToDestination = (dest: DrivingDestination, instant: boolean) => {
    setHubTab(null);
    setDiaryOpen(false);
    setPhase('idle');
    setFight(null);
    setInBoat(false);
    setBoatAnchored(false);
    worldRef.current?.setBoatState(false, false);

    if (instant && dest.type !== 'work') {
      worldRef.current?.setDeliveryJob(false);
      setDeliveryJob(null);
      handleArrival(dest);
      return;
    }

    const isWorkJob = dest.type === 'work' && Boolean(dest.jobId);
    const jobState = isWorkJob && dest.jobId ? createDeliveryJobState(dest.jobId) : null;
    setDeliveryJob(jobState);
    if (jobState) {
      // Must be set BEFORE startDrivingRoute so pickupZoneArch spawns along the route
      worldRef.current?.setDeliveryJob(true, jobState.cargoWeightKg);
      showToast(`Рейс принят: сначала погрузка у янтарной арки (${jobState.cargoWeightKg} кг).`, 3200);
    } else {
      worldRef.current?.setDeliveryJob(false);
    }

    setDrivingDest(dest);
    const isWaterTrip = dest.type === 'water';
    setDrivingTelemetry({
      speedKmh: 0,
      distanceRemainingM: Math.max(120, Math.min(720, Math.round(dest.distanceM * 0.36))),
      progress: 0,
      arrived: false,
      isStuck: false,
      canRockFree: true,
      stuckReason: null,
      bogLevel: 0,
      activeHazardLabel: null,
      offRoad: false,
      compassBearingRad: 0,
      openWorld: isWaterTrip,
      currentTerrainLabel: isWaterTrip ? 'Асфальт' : '',
      navTargets: [],
      bodyIntegrity: Math.round(
        save.vehicleDamage?.[dest.requiredVehicle]?.bodyIntegrity ?? 100,
      ),
    });
    setSceneMode('driving');
    worldRef.current?.startDrivingRoute(
      dest.distanceM,
      dest.terrain,
      dest.requiredVehicle,
      isWaterTrip,
      dest.id,
      save.unlockedWaterIds,
    );
  };

  const handleDriveFromHomeToCurrentWater = () => {
    handleTravelToDestination(
      {
        type: 'water',
        id: currentWater.id,
        title: currentWater.name,
        subtitle: currentWater.region,
        distanceM: currentWater.travelDistanceM,
        terrain: currentWater.roadTerrain,
        requiredVehicle: save.selectedVehicleId,
      },
      false,
    );
  };

  const handleBuyRod = (rodId: string) => {
    const rod = ROD_BY_ID[rodId];
    if (!rod || rod.questOnly || save.money < rod.price || save.ownedRodIds.includes(rodId)) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - rod.price,
      ownedRodIds: [...prev.ownedRodIds, rodId],
      equipped: { ...prev.equipped, rodId },
    }));
  };

  const handleClaimQuest = (questId: string) => {
    setSave((prev) => {
      const { nextState, claimed, rewardLabel } = claimQuestReward(prev, questId);
      if (claimed) {
        soundEngine.playCatchFanfare(true);
        haptics.pulseCatch(true);
        window.setTimeout(() => showToast(`Награда получена: ${rewardLabel}`, 3800), 60);
      }
      return nextState;
    });
  };

  const handleClaimAchievement = (achievementId: string) => {
    setSave((prev) => {
      const { nextState, claimed, rewardLabel } = claimAchievementReward(prev, achievementId);
      if (claimed) {
        soundEngine.playCatchFanfare(true);
        soundEngine.playCoin();
        haptics.pulseCatch(true);
        window.setTimeout(() => showToast(`Достижение! ${rewardLabel}`, 4000), 60);
      }
      return nextState;
    });
  };

  const handleClaimTournamentPrize = () => {
    setSave((prev) => {
      const { nextState, claimed, rewardLabel } = claimTournamentPrize(prev);
      if (claimed) {
        soundEngine.playCatchFanfare(true);
        soundEngine.playCoin();
        haptics.pulseCatch(true);
        window.setTimeout(() => showToast(`Турнирный приз! ${rewardLabel}`, 4200), 60);
      }
      return nextState;
    });
  };

  const handleSetHeadlamp = useCallback((mode: 'off' | 'flood' | 'beam', power: number) => {
    setHeadlampMode(mode);
    setHeadlampPower(power);
    worldRef.current?.setHeadlampState(mode, power);
  }, []);

  const handleDeploySecondaryRod = useCallback(() => {
    const curW = WATER_BY_ID[saveRef.current.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
    const deployed = deploySecondaryFeeder(saveRef.current, curW);
    secondaryRodRef.current = deployed;
    setSecondaryRod(deployed);
    worldRef.current?.syncSecondaryFeederRod(deployed);
    soundEngine.playCast();
    window.setTimeout(() => soundEngine.playPlop(0.5), 420);
    showToast(`Донка #2 заброшена (${deployed.distanceM} м, гл. ${deployed.depthM} м). Ждите колокольчик!`, 2800);
  }, [showToast]);

  const handleRetrieveSecondaryRod = useCallback(() => {
    const idle = createIdleSecondaryRod();
    secondaryRodRef.current = idle;
    setSecondaryRod(idle);
    worldRef.current?.syncSecondaryFeederRod(idle);
    showToast('Донка #2 убрана с подставки.', 1800);
  }, [showToast]);

  const handleHookSecondaryRod = useCallback(() => {
    const sr = secondaryRodRef.current;
    if (!sr.deployed || sr.phase !== 'biting' || !sr.hookedSpeciesId) return;
    const sp = FISH_BY_ID[sr.hookedSpeciesId];
    if (!sp) return;
    const fightState = createActiveFight(
      sp,
      sr.hookedWeightKg ?? sp.avgWeightKg,
      sr.hookedLengthCm ?? 40,
      sr.hookedTrophyRank ?? 'common',
      sr.distanceM,
    );
    const resetRod: SecondaryRodState = {
      ...sr,
      phase: 'waiting',
      biteCountdownSec: 12 + Math.random() * 14,
      bellRingCount: 0,
      hookedSpeciesId: undefined,
      hookedWeightKg: undefined,
      hookedLengthCm: undefined,
      hookedTrophyRank: undefined,
    };
    secondaryRodRef.current = resetRod;
    setSecondaryRod(resetRod);
    worldRef.current?.syncSecondaryFeederRod(resetRod);
    setRodEquipped(true);
    setFight(fightState);
    setPhase('fighting');
    soundEngine.playSplash(0.5);
    haptics.pulseHookSet();
    soundEngine.playAnglerCue('bite', { speciesName: sp.name });
    showToast(`Подсечка на донке #2! Вываживаем: ${sp.name}!`, 2600);
  }, [showToast]);

  useEffect(() => {
    talkingNpcSlotRef.current = talkingNpcSlot;
  }, [talkingNpcSlot]);

  useEffect(() => {
    if (sceneMode !== 'fishing') {
      setTalkingNpcSlot(null);
      worldRef.current?.setTalkingNpcSlot(null);
    }
  }, [sceneMode, save.currentWaterId]);

  const handleOpenNpcDialogue = (slotOverride?: number) => {
    const slot = slotOverride ?? nearbyNpcSlot;
    if (slot === null) {
      showToast('Подойдите ближе к рыбаку на берегу, чтобы заговорить.', 1800);
      return;
    }
    setTalkingNpcSlot(slot);
    worldRef.current?.setTalkingNpcSlot(slot);
  };

  const handleCloseNpcDialogue = () => {
    setTalkingNpcSlot(null);
    worldRef.current?.setTalkingNpcSlot(null);
  };

  const handleBribeNpc = (npc: { id: string; bribeCostRubles: number }, tip: import('./game/types').NpcSecretTip) => {
    setSave((prev) => {
      if (prev.npcBribedIds?.includes(npc.id) || prev.money < npc.bribeCostRubles) return prev;
      soundEngine.playCoin();
      return {
        ...prev,
        money: prev.money - npc.bribeCostRubles,
        npcBribedIds: [...(prev.npcBribedIds ?? []), npc.id],
        npcTips: {
          ...(prev.npcTips ?? {}),
          [tip.id]: tip,
        },
      };
    });
    showToast(`Получен секрет: ${tip.speciesName} на «${tip.waterName}»!`, 3600);
  };

  const handleBuyReel = (reelId: string) => {
    const reel = REEL_BY_ID[reelId];
    if (!reel || save.money < reel.price || save.ownedReelIds.includes(reelId)) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - reel.price,
      ownedReelIds: [...prev.ownedReelIds, reelId],
      equipped: { ...prev.equipped, reelId },
    }));
  };

  const handleBuyLine = (lineId: string) => {
    const line = LINE_BY_ID[lineId];
    if (!line || save.money < line.price || save.ownedLineIds.includes(lineId)) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - line.price,
      ownedLineIds: [...prev.ownedLineIds, lineId],
      equipped: { ...prev.equipped, lineId },
    }));
  };

  const handleBuyFloat = (floatId: string) => {
    const flt = FLOAT_BY_ID[floatId];
    const owned = save.ownedFloatIds ?? [];
    if (!flt || save.money < flt.price || owned.includes(floatId)) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - flt.price,
      ownedFloatIds: [...(prev.ownedFloatIds ?? []), floatId],
      equipped: { ...prev.equipped, floatId },
    }));
    showToast(`Куплен и установлен: ${flt.name}!`, 2200);
  };

  const handleEquipFloat = (floatId: string) => {
    const flt = FLOAT_BY_ID[floatId];
    if (!flt) return;
    setSave((prev) => ({
      ...prev,
      equipped: { ...prev.equipped, floatId },
    }));
    showToast(`Установлен поплавок: ${flt.name}.`, 1600);
  };

  const handleBuyBait = (baitId: string) => {
    const bait = BAIT_BY_ID[baitId];
    if (!bait || save.money < bait.price) return;
    soundEngine.playCoin();
    setSave((prev) => {
      const nextCount = (prev.baitInventory[baitId] ?? 0) + bait.packSize;
      const curRod = ROD_BY_ID[prev.equipped.rodId];
      const curBait = BAIT_BY_ID[prev.equipped.baitId];
      const curEmpty = !curBait || (!curBait.isLure && (prev.baitInventory[curBait.id] ?? 0) <= 0);
      const canAutoEquip = curEmpty && curRod && bait.rigTypes.includes(curRod.rigType);
      return {
        ...prev,
        money: prev.money - bait.price,
        baitInventory: {
          ...prev.baitInventory,
          [baitId]: nextCount,
        },
        equipped: canAutoEquip ? { ...prev.equipped, baitId } : prev.equipped,
      };
    });
  };

  const handleBuyKeepnet = (keepnetId: string) => {
    const kn = KEEPNET_BY_ID[keepnetId];
    const owned = save.ownedKeepnetIds ?? ['keepnet_starter'];
    if (!kn || save.money < kn.price || owned.includes(keepnetId)) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - kn.price,
      ownedKeepnetIds: [...(prev.ownedKeepnetIds ?? ['keepnet_starter']), keepnetId],
      equipped: { ...prev.equipped, keepnetId },
    }));
    showToast(`Куплен и экипирован: ${kn.name} (до ${kn.maxWeightKg} кг)!`);
  };

  const handleEquipKeepnet = (keepnetId: string) => {
    const kn = KEEPNET_BY_ID[keepnetId];
    if (!kn) return;
    setSave((prev) => ({
      ...prev,
      equipped: { ...prev.equipped, keepnetId },
    }));
    showToast(`Экипирован садок: ${kn.name}.`, 1600);
  };

  const handleBuyLandingNet = (landingNetId: string) => {
    const ln = LANDING_NET_BY_ID[landingNetId];
    const owned = save.ownedLandingNetIds ?? ['lnet_starter'];
    if (!ln || save.money < ln.price || owned.includes(landingNetId)) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - ln.price,
      ownedLandingNetIds: [...(prev.ownedLandingNetIds ?? ['lnet_starter']), landingNetId],
      equipped: { ...prev.equipped, landingNetId },
    }));
    showToast(`Куплен и экипирован: ${ln.name} (охват ${ln.reachM.toFixed(1)} м)!`);
  };

  const handleEquipLandingNet = (landingNetId: string) => {
    const ln = LANDING_NET_BY_ID[landingNetId];
    if (!ln) return;
    setSave((prev) => ({
      ...prev,
      equipped: { ...prev.equipped, landingNetId },
    }));
    showToast(`Экипирован подсак: ${ln.name}.`, 1600);
  };

  const handleBuyIngredient = (ingId: string) => {
    const ing = INGREDIENT_BY_ID[ingId];
    if (!ing || save.money < ing.cost) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - ing.cost,
      ingredientInventory: {
        ...prev.ingredientInventory,
        [ingId]: (prev.ingredientInventory[ingId] ?? 0) + 1,
      },
    }));
  };

  const handleBuyVehicle = (vehicleId: VehicleClass) => {
    const veh = VEHICLE_BY_ID[vehicleId];
    if (!veh || save.money < veh.price || save.ownedVehicleIds.includes(vehicleId)) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - veh.price,
      ownedVehicleIds: [...prev.ownedVehicleIds, vehicleId],
      selectedVehicleId: vehicleId,
    }));
    showToast(`Куплена новая техника: ${veh.name}!`);
  };

  const handleRepairVehicle = (vehicleId: VehicleClass) => {
    const veh = VEHICLE_BY_ID[vehicleId];
    const dmg = save.vehicleDamage?.[vehicleId];
    const cost = calculateVehicleRepairCost(dmg, vehicleId);
    if (!veh || cost <= 0 || save.money < cost) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - cost,
      vehicleDamage: {
        ...(prev.vehicleDamage ?? {}),
        [vehicleId]: createHealthyVehicleDamage(),
      },
    }));
    showToast(`Транспорт «${veh.name}» полностью отремонтирован за ${cost.toLocaleString('ru-RU')} ₽!`);
  };

  const handleSellFish = (uid: string) => {
    const target = save.keepnet.find((f) => f.uid === uid);
    if (!target) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money + target.marketPrice,
      totalMoneyEarned: prev.totalMoneyEarned + target.marketPrice,
      keepnet: prev.keepnet.filter((f) => f.uid !== uid),
    }));
  };

  const handleSellAllFish = () => {
    if (save.keepnet.length === 0) return;
    const total = save.keepnet.reduce((acc, f) => acc + f.marketPrice, 0);
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money + total,
      totalMoneyEarned: prev.totalMoneyEarned + total,
      keepnet: [],
    }));
    showToast(`Вся рыба продана за ${total.toLocaleString('ru-RU')} ₽!`);
  };

  const handleSellArtifact = (uid: string) => {
    const target = save.artifacts.find((a) => a.uid === uid);
    if (!target) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money + target.marketPrice,
      totalMoneyEarned: prev.totalMoneyEarned + target.marketPrice,
      artifacts: prev.artifacts.filter((a) => a.uid !== uid),
    }));
    showToast(`Артефакт «${target.name}» продан за ${target.marketPrice.toLocaleString('ru-RU')} ₽!`);
  };

  const handleSellAllArtifacts = () => {
    if (save.artifacts.length === 0) return;
    const total = save.artifacts.reduce((acc, a) => acc + a.marketPrice, 0);
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money + total,
      totalMoneyEarned: prev.totalMoneyEarned + total,
      artifacts: [],
    }));
    showToast(`Все находки проданы антиквару за ${total.toLocaleString('ru-RU')} ₽!`);
  };

  const handleSellCrayfish = (uid: string) => {
    const list = save.crayfishCatch ?? [];
    const target = list.find((c) => c.uid === uid);
    if (!target) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money + target.marketPrice,
      totalMoneyEarned: prev.totalMoneyEarned + target.marketPrice,
      crayfishCatch: (prev.crayfishCatch ?? []).filter((c) => c.uid !== uid),
    }));
    showToast(`Продано: ${target.speciesName} (${target.count} шт.) — ${target.marketPrice.toLocaleString('ru-RU')} ₽!`);
  };

  const handleSellAllCrayfish = () => {
    const list = save.crayfishCatch ?? [];
    if (list.length === 0) return;
    const total = list.reduce((acc, c) => acc + c.marketPrice, 0);
    const qty = list.reduce((acc, c) => acc + c.count, 0);
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money + total,
      totalMoneyEarned: prev.totalMoneyEarned + total,
      crayfishCatch: [],
    }));
    showToast(`Проданы все раки (${qty} шт.) за ${total.toLocaleString('ru-RU')} ₽!`);
  };

  const handleCraftGroundbait = (
    baseId: string,
    aromaId: string,
    additiveId: string,
    sellImmediately: boolean,
  ) => {
    if (
      (save.ingredientInventory[baseId] ?? 0) < 1 ||
      (save.ingredientInventory[aromaId] ?? 0) < 1 ||
      (save.ingredientInventory[additiveId] ?? 0) < 1
    ) {
      return;
    }
    const batch = createGroundbaitBatch(baseId, aromaId, additiveId);
    if (!batch) return;

    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: sellImmediately ? prev.money + batch.marketValue : prev.money,
      totalMoneyEarned: sellImmediately
        ? prev.totalMoneyEarned + batch.marketValue
        : prev.totalMoneyEarned,
      ingredientInventory: {
        ...prev.ingredientInventory,
        [baseId]: prev.ingredientInventory[baseId] - 1,
        [aromaId]: prev.ingredientInventory[aromaId] - 1,
        [additiveId]: prev.ingredientInventory[additiveId] - 1,
      },
      groundbaitBatches: sellImmediately
        ? prev.groundbaitBatches
        : [batch, ...prev.groundbaitBatches],
    }));

    showToast(
      sellImmediately
        ? `Прикормка «${batch.name}» продана на рынке за ${batch.marketValue} ₽!`
        : `Прикормка «${batch.name}» готова (${batch.portions} порц.)!`,
    );
  };

  const handleSellGroundbait = (batchId: string) => {
    const batch = save.groundbaitBatches.find((b) => b.id === batchId);
    if (!batch) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money + batch.marketValue,
      totalMoneyEarned: prev.totalMoneyEarned + batch.marketValue,
      groundbaitBatches: prev.groundbaitBatches.filter((b) => b.id !== batchId),
    }));
  };

  const handleBuySpearfishingGear = () => {
    if (save.spearfishingGearOwned || save.money < SPEARFISHING_GEAR_PRICE) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - SPEARFISHING_GEAR_PRICE,
      spearfishingGearOwned: true,
    }));
    showToast('Комплект для подводной охоты куплен! Нажмите «Нырок (ПО)» у воды.', 3000);
  };

  const handleBuySpearfishingGearItem = (itemId: string) => {
    const item = SPEARFISHING_GEAR_BY_ID[itemId];
    if (!item) return;
    const owned = save.ownedSpearfishingGearIds ?? [];
    if (owned.includes(itemId) || save.money < item.price) return;
    soundEngine.playCoin();
    setSave((prev) => {
      const nextOwned = [...(prev.ownedSpearfishingGearIds ?? []), itemId];
      const prevEq = prev.equippedSpearfishingGear ?? {};
      const nextEq = { ...prevEq };
      if (item.slot === 'gun') nextEq.gunId = itemId;
      if (item.slot === 'mask_fins') nextEq.maskFinsId = itemId;
      if (item.slot === 'wetsuit') nextEq.wetsuitId = itemId;
      if (item.slot === 'flashlight') nextEq.flashlightId = itemId;
      return {
        ...prev,
        money: prev.money - item.price,
        ownedSpearfishingGearIds: nextOwned,
        equippedSpearfishingGear: nextEq,
        spearfishingGearOwned: item.slot === 'gun' ? true : prev.spearfishingGearOwned,
      };
    });
    showToast(`Куплено и экипировано: ${item.name}.`, 2400);
  };

  const handleEquipSpearfishingGearItem = (itemId: string) => {
    const item = SPEARFISHING_GEAR_BY_ID[itemId];
    if (!item || !(save.ownedSpearfishingGearIds ?? []).includes(itemId)) return;
    setSave((prev) => {
      const nextEq = { ...(prev.equippedSpearfishingGear ?? {}) };
      if (item.slot === 'gun') nextEq.gunId = itemId;
      if (item.slot === 'mask_fins') nextEq.maskFinsId = itemId;
      if (item.slot === 'wetsuit') nextEq.wetsuitId = itemId;
      if (item.slot === 'flashlight') nextEq.flashlightId = itemId;
      return { ...prev, equippedSpearfishingGear: nextEq };
    });
    showToast(`Экипировано: ${item.name}.`, 1600);
  };

  const handleBuyIceGear = (itemId: string) => {
    const item = ICE_GEAR_BY_ID[itemId];
    if (!item) return;
    const owned = save.ownedIceGearIds ?? [];
    if (owned.includes(itemId) || save.money < item.price) return;
    soundEngine.playCoin();
    setSave((prev) => {
      const nextOwned = [...(prev.ownedIceGearIds ?? []), itemId];
      const nextEq = { ...(prev.equippedIceGear ?? {}) };
      if (item.slot === 'auger') nextEq.augerId = itemId;
      if (item.slot === 'suit') nextEq.suitId = itemId;
      if (item.slot === 'tent') nextEq.tentId = itemId;
      return {
        ...prev,
        money: prev.money - item.price,
        ownedIceGearIds: nextOwned,
        equippedIceGear: nextEq,
      };
    });
    showToast(`Куплено и взято с собой: ${item.name}.`, 2400);
  };

  const handleEquipIceGear = (itemId: string) => {
    const item = ICE_GEAR_BY_ID[itemId];
    if (!item || !(save.ownedIceGearIds ?? []).includes(itemId)) return;
    setSave((prev) => {
      const nextEq = { ...(prev.equippedIceGear ?? {}) };
      if (item.slot === 'auger') nextEq.augerId = itemId;
      if (item.slot === 'suit') nextEq.suitId = itemId;
      if (item.slot === 'tent') nextEq.tentId = itemId;
      if (item.slot === 'tipup') nextEq.tipUpId = itemId;
      return { ...prev, equippedIceGear: nextEq };
    });
    showToast(`Выбрано: ${item.name}.`, 1600);
  };

  const handleBuyCrayfishTrap = (trapId: string) => {
    const trap = CRAYFISH_TRAP_BY_ID[trapId];
    if (!trap) return;
    const owned = save.ownedCrayfishTrapIds ?? [];
    if (owned.includes(trapId) || save.money < trap.price) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - trap.price,
      ownedCrayfishTrapIds: [...(prev.ownedCrayfishTrapIds ?? []), trapId],
      equippedCrayfishTrapId: trapId,
    }));
    showToast(`Куплена и выбрана раколовка: ${trap.name}!`, 2400);
  };

  const handleEquipCrayfishTrap = (trapId: string) => {
    if (!(save.ownedCrayfishTrapIds ?? []).includes(trapId)) return;
    setSave((prev) => ({ ...prev, equippedCrayfishTrapId: trapId }));
    const trap = CRAYFISH_TRAP_BY_ID[trapId];
    if (trap) showToast(`Выбрано: ${trap.name}.`, 1600);
  };

  const handleBuyCrayfishBait = (baitId: string) => {
    const bait = CRAYFISH_BAIT_BY_ID[baitId];
    if (!bait || save.money < bait.price) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - bait.price,
      crayfishBaitInventory: {
        ...(prev.crayfishBaitInventory ?? {}),
        [baitId]: (prev.crayfishBaitInventory?.[baitId] ?? 0) + bait.packSize,
      },
    }));
    showToast(`Куплено: ${bait.name} (+${bait.packSize} шт.)`, 1800);
  };

  const handleBuyEchoSounder = (sonarId: string) => {
    const sonar = ECHO_SOUNDER_BY_ID[sonarId];
    if (!sonar) return;
    const owned = save.ownedEchoSounderIds ?? [];
    if (owned.includes(sonarId) || save.money < sonar.price) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - sonar.price,
      ownedEchoSounderIds: [...(prev.ownedEchoSounderIds ?? []), sonarId],
      equippedEchoSounderId: sonarId,
    }));
    showToast(`Куплен и включён эхолот: ${sonar.name}!`, 2600);
  };

  const handleEquipEchoSounder = (sonarId: string) => {
    if (!(save.ownedEchoSounderIds ?? []).includes(sonarId)) return;
    setSave((prev) => ({ ...prev, equippedEchoSounderId: sonarId }));
    const sonar = ECHO_SOUNDER_BY_ID[sonarId];
    if (sonar) showToast(`Активен эхолот: ${sonar.name}.`, 1800);
  };

  const handleToggleAnglerVoice = () => {
    setSave((prev) => {
      const next = prev.anglerVoiceEnabled === false;
      soundEngine.setVoiceEnabled(next);
      return { ...prev, anglerVoiceEnabled: next };
    });
  };

  const handleRestoreSave = useCallback(
    (restored: PlayerSaveState) => {
      saveGameState(restored);
      writeLocalBackup(restored);
      setSave(restored);
      setExistingSaveFlag(true);
      showToast('Данные и история прохождения успешно восстановлены!', 3200);
    },
    [showToast],
  );

  const handleDrillIceHole = () => {
    const curW = WATER_BY_ID[saveRef.current.currentWaterId] ?? currentWater;
    const curSeason = saveRef.current.weather.season;
    const check = canDrillIceHole(saveRef.current, curW, curSeason);
    if (!check.allowed) {
      showToast(check.reason ?? 'Нужен ледобур подходящего размера (Магазин → Зимняя ловля).', 3000);
      return;
    }
    if (!drillTargetRef.current) {
      drillTargetRef.current = worldRef.current?.getNewIceHoleTarget() ?? { x: 0, z: -14 };
    }
    drillActiveRef.current = true;
    setDrillModalOpen(true);
    setInsideTent(false);
    worldRef.current?.setIceTentVisible(false);
    worldRef.current?.setAugerDrillingState(
      true,
      drillProgressRef.current,
      false,
      drillTargetRef.current.x,
      drillTargetRef.current.z,
    );
  };

  const handleDrillCrankDelta = useCallback(
    (absRadians: number) => {
      if (!drillActiveRef.current) return;
      const curW = WATER_BY_ID[saveRef.current.currentWaterId] ?? currentWater;
      const curSeason = saveRef.current.weather.season;
      const stepRes = stepManualDrilling(
        drillProgressRef.current,
        0,
        saveRef.current,
        curW,
        curSeason,
        false,
        absRadians,
        selectedAugerDiameterRef.current,
      );
      if (stepRes.delta <= 0) return;
      drillProgressRef.current = stepRes.nextProgress;
      setDrillingProgress(stepRes.nextProgress);
      setDrillDepthCm(stepRes.depthCm);
      const tgt = drillTargetRef.current;
      worldRef.current?.setAugerDrillingState(
        true,
        stepRes.nextProgress,
        true,
        tgt?.x,
        tgt?.z,
      );
      soundEngine.playIceDrillCrunch(0.85);
      if (stepRes.completed) {
        drillActiveRef.current = false;
        drillHoldingRef.current = false;
        setDrillHolding(false);
        setDrillModalOpen(false);
        worldRef.current?.setAugerDrillingState(false, 1, false);
        const holePos = worldRef.current?.drillIceHoleAtPlayer(tgt?.x, tgt?.z) ?? tgt ?? { x: 0, z: -14 };
        const newHole: IceHoleState = {
          id: `hole_${Date.now()}_${Math.floor(Math.random() * 999)}`,
          x: holePos.x,
          z: holePos.z,
          depthCm: stepRes.thicknessCm,
          maxDepthCm: stepRes.thicknessCm,
          completed: true,
        };
        const nextHoles = [...iceHolesRef.current, newHole];
        iceHolesRef.current = nextHoles;
        setIceHoles(nextHoles);
        setIceHoleDrilled(true);
        iceHoleDrilledRef.current = true;
        worldRef.current?.syncIceHoles(nextHoles);
        drillTargetRef.current = null;
        drillProgressRef.current = 0;
        setDrillingProgress(0);
        setDrillDepthCm(0);
        soundEngine.playSplash(0);
        haptics.pulseHookSet();
        showToast(
          `Лунка №${nextHoles.length} пробурена (${stepRes.thicknessCm} см)! Ловите или ставьте жерлицу.`,
          2600,
        );
      }
    },
    [currentWater, showToast],
  );

  const handleCloseDrillModal = useCallback(() => {
    drillHoldingRef.current = false;
    setDrillHolding(false);
    setDrillModalOpen(false);
    drillActiveRef.current = false;
    worldRef.current?.setAugerDrillingState(false, drillProgressRef.current, false);
  }, []);

  const handlePlaceTipUp = useCallback(
    (liveBaitId: string) => {
      const cap = getOwnedTipUpCapacity(saveRef.current);
      if (cap <= 0) {
        showToast('Купите набор жерлиц в Магазине → «Зимняя ловля».', 2600);
        return;
      }
      if (activeTipUpsRef.current.length >= cap) {
        showToast(`Все ${cap} жерлицы уже выставлены на льду!`, 2400);
        return;
      }
      const baitCount = saveRef.current.baitInventory[liveBaitId] ?? 0;
      if (baitCount <= 0) {
        showToast('Закончился живец — купите в Магазине → «Зимняя ловля».', 2600);
        return;
      }
      if (iceHolesRef.current.length === 0) {
        showToast('Сначала пробурите лунку ледобуром!', 2400);
        return;
      }

      const usedHoleIds = new Set(activeTipUpsRef.current.map((t) => t.holeId));
      // Pick first unoccupied drilled hole (preferring extra holes so the main fishing hole stays open if available)
      const openHoles = iceHolesRef.current.filter((h) => !usedHoleIds.has(h.id));
      const targetHole = openHoles.length > 1 ? openHoles[openHoles.length - 1] : openHoles[0];
      if (!targetHole) {
        showToast('Все лунки заняты жерлицами — пробурите ещё одну лунку!', 2800);
        return;
      }

      const speedBonus = getTipUpBiteSpeedBonus(saveRef.current);
      const newTipUp: ActiveTipUp = {
        id: `tu_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        holeId: targetHole.id,
        x: targetHole.x,
        z: targetHole.z,
        liveBaitId,
        status: 'armed',
        biteTimerSec: computeTipUpBiteTimeSec(liveBaitId, speedBonus),
      };

      setSave((prev) => ({
        ...prev,
        baitInventory: {
          ...prev.baitInventory,
          [liveBaitId]: Math.max(0, (prev.baitInventory[liveBaitId] ?? 0) - 1),
        },
      }));
      const nextTipUps = [...activeTipUpsRef.current, newTipUp];
      activeTipUpsRef.current = nextTipUps;
      setActiveTipUps(nextTipUps);
      worldRef.current?.syncTipUps(nextTipUps);
      soundEngine.playPlop(0);
      const baitName = BAIT_BY_ID[liveBaitId]?.name ?? 'живец';
      showToast(
        `Жерлица установлена (${baitName}). Ждите срабатывания красного флажка!`,
        2600,
      );
    },
    [showToast],
  );

  const handleCheckFlaggedTipUp = useCallback(() => {
    const flagged = activeTipUpsRef.current.find((t) => t.status === 'flag_up');
    if (!flagged) return;

    const remaining = activeTipUpsRef.current.filter((t) => t.id !== flagged.id);
    activeTipUpsRef.current = remaining;
    setActiveTipUps(remaining);
    worldRef.current?.syncTipUps(remaining);

    const species = FISH_BY_ID[flagged.hookedSpeciesId ?? 'pike'] ?? FISH_BY_ID.pike;
    const weightKg = flagged.hookedWeightKg ?? species.avgWeightKg;
    const lengthCm = flagged.hookedLengthCm ?? Math.round(species.lengthCoeff * Math.pow(weightKg, species.lengthExp));
    const trophyRank = flagged.hookedTrophyRank ?? 'common';

    soundEngine.playSplash(0);
    haptics.pulseHookSet();
    const newFight = createActiveFight(species, weightKg, lengthCm, trophyRank, 8.5);
    setFight(newFight);
    setPhase('fighting');
    showToast(`Жерлица сработала! На крючке ${species.name} (${weightKg} кг) — тяните!`, 3200);
  }, [showToast]);

  const handleToggleNodderRod = useCallback(() => {
    if (nodderRodRef.current) {
      nodderRodRef.current = null;
      setNodderRod(null);
      showToast('Зимняя удочка с кивком убрана.', 1800);
      return;
    }
    if (!iceHoleDrilledRef.current || iceHolesRef.current.length === 0) {
      showToast('Сначала пробурите лунку ледобуром!', 2200);
      return;
    }
    const targetHole = iceHolesRef.current[0];
    const nextNodder = createNodderRod(targetHole.id);
    nodderRodRef.current = nextNodder;
    setNodderRod(nextNodder);
    soundEngine.playPlop(0);
    showToast('Удочка с кивком установлена в лунке. Следите за пружинкой!', 2600);
  }, [showToast]);

  const handleHookNodderRod = useCallback(() => {
    const cur = nodderRodRef.current;
    if (!cur || (cur.status !== 'bite_lift' && cur.status !== 'bite_dip')) return;
    const species = FISH_BY_ID[cur.hookedSpeciesId ?? 'perch'] ?? FISH_BY_ID.perch;
    const weightKg = cur.hookedWeightKg ?? species.avgWeightKg;
    const lengthCm = cur.hookedLengthCm ?? Math.round(species.lengthCoeff * Math.pow(weightKg, species.lengthExp));
    const trophyRank = cur.hookedTrophyRank ?? 'common';

    nodderRodRef.current = null;
    setNodderRod(null);
    soundEngine.playSplash(0);
    haptics.pulseHookSet();
    const newFight = createActiveFight(species, weightKg, lengthCm, trophyRank, 6.0);
    setFight(newFight);
    setPhase('fighting');
    showToast(`Кивок! Подсекли ${species.name} (${weightKg} кг) — вываживайте!`, 3000);
  }, [showToast]);

  const handlePlaceCrayfishTrap = useCallback(
    (baitId: string) => {
      const trap = getBestOwnedCrayfishTrap(saveRef.current);
      if (!trap) {
        showToast('Купите раколовку в Магазине → «Раколовки».', 2600);
        return;
      }
      if (activeCrayfishTrapsRef.current.length >= trap.maxTraps) {
        showToast(`Все ${trap.maxTraps} раколовки уже стоят в воде!`, 2400);
        return;
      }
      const bait = CRAYFISH_BAIT_BY_ID[baitId];
      const count = saveRef.current.crayfishBaitInventory?.[baitId] ?? 0;
      if (!bait || count <= 0) {
        showToast('Нет приманки! Купите в Магазине → «Раколовки».', 2400);
        return;
      }

      const lurePos = worldRef.current?.getLureWorldPosition() ?? { x: 0, z: -14 };
      const offsetIdx = activeCrayfishTrapsRef.current.length;
      const spreadX = lurePos.x + (offsetIdx % 2 === 0 ? -1 : 1) * (1.8 + Math.floor(offsetIdx / 2) * 1.6);
      const spreadZ = Math.min(-5.5, lurePos.z + (offsetIdx - 1) * 1.2);
      const curW = WATER_BY_ID[saveRef.current.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
      const waitSec = computeCrayfishTrapWaitSec(trap, bait);
      const newTrap: ActiveCrayfishTrap = {
        id: `cf_trap_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        trapItemId: trap.id,
        baitId,
        waterId: curW.id,
        x: spreadX,
        z: spreadZ,
        status: 'soaking',
        timerSec: waitSec,
        totalSec: waitSec,
      };

      setSave((prev) => ({
        ...prev,
        crayfishBaitInventory: {
          ...(prev.crayfishBaitInventory ?? {}),
          [baitId]: Math.max(0, (prev.crayfishBaitInventory?.[baitId] ?? 0) - 1),
        },
      }));
      const nextTraps = [...activeCrayfishTrapsRef.current, newTrap];
      activeCrayfishTrapsRef.current = nextTraps;
      setActiveCrayfishTraps(nextTraps);
      worldRef.current?.syncCrayfishTraps(nextTraps);
      soundEngine.playSplash(0);
      showToast(`Раколовка поставлена (${bait.name}). Ждите поплавок-буёк!`, 2600);
    },
    [showToast],
  );

  const handleCheckReadyCrayfishTrap = useCallback(() => {
    const ready = activeCrayfishTrapsRef.current.find((t) => t.status === 'ready');
    if (!ready) return;

    const remaining = activeCrayfishTrapsRef.current.filter((t) => t.id !== ready.id);
    activeCrayfishTrapsRef.current = remaining;
    setActiveCrayfishTraps(remaining);
    worldRef.current?.syncCrayfishTraps(remaining);

    const curW = WATER_BY_ID[saveRef.current.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];
    const caught = rollCrayfishCatch(ready.trapItemId, ready.baitId, curW, saveRef.current.weather.dayNumber);
    setSave((prev) => ({
      ...prev,
      crayfishCatch: [...(prev.crayfishCatch ?? []), caught],
      totalCrayfishCaught: (prev.totalCrayfishCaught ?? 0) + caught.count,
      xp: prev.xp + 25 * caught.count,
    }));
    soundEngine.playCoin();
    soundEngine.playAnglerCue('crayfish', {
      speciesName: caught.speciesName,
      count: caught.count,
      weightKg: caught.weightKg,
    });
    haptics.pulseHookSet();
    showToast(
      `Вынута раколовка: ${caught.speciesName} — ${caught.count} шт. (${caught.weightKg.toFixed(2)} кг, ~${caught.marketPrice} ₽)!`,
      3600,
    );
  }, [showToast]);

  const handleToggleIceTent = () => {
    if (!iceHoleDrilledRef.current) {
      showToast('Сначала пробурите лунку, чтобы поставить над ней палатку.', 2000);
      return;
    }
    setInsideTent((prev) => {
      const next = !prev;
      worldRef.current?.setIceTentVisible(next);
      showToast(next ? 'Палатка установлена — вы в тепле!' : 'Палатка убрана.', 1800);
      return next;
    });
  };

  const handleIceJig = () => {
    if (phaseRef.current !== 'waiting') return;
    biteCountdownRef.current = Math.max(0.35, biteCountdownRef.current - 1.45);
    worldRef.current?.triggerStrikeImpulse(true);
    haptics.pulseSpinningTug();
    showToast(getIceJigHint(saveRef.current.equipped.baitId), 1500);
  };

  const handleStartArtifactAuction = (artifact: CaughtArtifact) => {
    setHubTab(null);
    setAuctionArtifact(artifact);
  };

  const handleAcceptAuctionSale = (artifactUid: string, finalPrice: number, buyerName: string) => {
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money + finalPrice,
      totalMoneyEarned: prev.totalMoneyEarned + finalPrice,
      artifacts: prev.artifacts.filter((a) => a.uid !== artifactUid),
    }));
    setAuctionArtifact(null);
    setHubTab('market');
    showToast(`Продано на аукционе! Покупатель ${buyerName}: +${finalPrice.toLocaleString('ru-RU')} ₽.`, 3400);
  };

  const handleRentOrBoardBoat = () => {
    if (phaseRef.current !== 'idle') {
      showToast('Сначала вымотайте снасть, чтобы сесть в лодку.', 2000);
      return;
    }
    if (!boatRented) {
      if (save.money < BOAT_RENTAL_COST) {
        showToast(`Нужно ${BOAT_RENTAL_COST} ₽ для аренды лодки на день.`, 2400);
        return;
      }
      soundEngine.playCoin();
      setSave((prev) => {
        const prevMap = prev.boatRentalExpiresDay ?? {};
        const prevList = prev.rentedBoatWaterIds ?? [];
        return {
          ...prev,
          money: prev.money - BOAT_RENTAL_COST,
          boatRentalExpiresDay: {
            ...prevMap,
            [currentWater.id]: prev.weather.dayNumber,
          },
          rentedBoatWaterIds: prevList.includes(currentWater.id)
            ? prevList
            : [...prevList, currentWater.id],
        };
      });
      showToast('Лодка арендована на день! WASD — гребля, «Якорь» — ловля с точки.', 3200);
    }
    setInBoat(true);
    setBoatAnchored(false);
    worldRef.current?.setBoatState(true, false);
  };

  const handleToggleBoatAnchor = () => {
    setBoatAnchored((prev) => {
      const next = !prev;
      worldRef.current?.setBoatState(true, next);
      showToast(next ? 'Якорь брошен — можно забрасывать удочку.' : 'Якорь поднят — можно грести.', 1800);
      return next;
    });
  };

  const handleExitBoat = () => {
    if (phaseRef.current !== 'idle') {
      showToast('Сначала вымотайте снасть перед возвращением на пирс.', 2000);
      return;
    }
    setInBoat(false);
    setBoatAnchored(false);
    worldRef.current?.setBoatState(false, false);
    showToast('Вы вернулись на пирс.', 1600);
  };

  const handleEnterSpearfishing = () => {
    const check = canAccessSpearfishing(save);
    if (!check.allowed) {
      showToast(check.reason ?? 'Подводная охота пока недоступна.', 3200);
      return;
    }
    if (phaseRef.current !== 'idle') {
      showToast('Сначала вымотайте удочку перед погружением.', 2000);
      return;
    }
    setInBoat(false);
    setBoatAnchored(false);
    worldRef.current?.setBoatState(false, false);
    setSpearOxygen(100);
    spearOxygenRef.current = 100;
    setSpearDepthM(1.8);
    setSpearTargetName(null);
    setSpearCaughtCount(0);
    setSpearMsg(null);
    spearLastTickMsRef.current = performance.now();
    worldRef.current?.buildSpearfishingScene(currentWater);
    setSceneMode('spearfishing');
    worldRef.current?.setSceneMode('spearfishing');
    showToast('Погружение! Следите за кислородом и наводите прицел на рыбу.', 2800);
  };

  const handleExitSpearfishing = () => {
    runWaterTransition(
      { id: currentWater.id, name: currentWater.name, region: 'Выход на берег' },
      () => {
        setSceneMode('fishing');
      },
      'Вы всплыли на берег.',
    );
  };

  const handleShootSpeargun = () => {
    const fired = worldRef.current?.shootSpeargun();
    if (fired) {
      soundEngine.playPlop(0);
      haptics.pulseHookSet();
    }
  };

  const handleResetSave = () => {
    clearSaveState();
    const fresh = createInitialSaveState();
    setSave(fresh);
    setExistingSaveFlag(false);
    setPhase('idle');
    setFight(null);
    setPendingCatch(null);
    setHubTab(null);
    setSceneMode('home');
    worldRef.current?.setSceneMode('home');
    setShellState('title');
  };

  const handleChangeSeason = (season: Season) => {
    setSave((prev) => ({
      ...prev,
      weather: generateWeather(prev.weather.dayNumber, season, prev.weather.timeOfDay),
    }));
  };

  const handleChangeTime = (timeOfDay: TimeOfDay) => {
    const targetHour = timeOfDayToDefaultHour(timeOfDay);
    worldRef.current?.setTimeHours(targetHour);
    setSave((prev) => ({
      ...prev,
      weather: { ...prev.weather, timeOfDay, timeHours: targetHour },
    }));
  };

  const handleChangeBobberAmpuleMode = (mode: BobberAmpuleMode) => {
    worldRef.current?.setBobberAmpuleMode(mode);
    setSave((prev) => ({ ...prev, bobberAmpuleMode: mode }));
    const label =
      mode === 'off'
        ? 'Светящиеся ампулы на поплавках выключены.'
        : mode === 'on'
          ? 'Светящиеся ампулы на поплавках включены постоянно.'
          : 'Ампулы на поплавках: авторежим для сумерек и ночи.';
    showToast(label, 2000);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0d1512]">
      {/* Isolated Full-Viewport 3D WebGL Canvas Mount */}
      <div
        ref={mountRef}
        data-testid="three-viewport"
        onPointerDown={handleViewportPointerDown}
        onPointerUp={handleViewportPointerUp}
        className="fixed inset-0 w-full h-full"
      />

      {/* Title Screen */}
      {shellState === 'title' && (
        <TitleScreen
          save={save}
          hasExistingSave={existingSaveFlag}
          onStart={startGame}
          onResetSave={handleResetSave}
        />
      )}

      {/* Playing: Home Courtyard HUD (Adventure starts right from Home!) */}
      {shellState === 'playing' && sceneMode === 'home' && !hubTab && !diaryOpen && !auctionArtifact && !photoMode && (
        <HomeHud
          save={save}
          currentWater={currentWater}
          nearCar={homeNearCar}
          nearBench={homeNearBench}
          statusMessage={statusMessage}
          cameraMode={save.cameraMode}
          onToggleCamera={handleToggleCamera}
          onOpenPause={() => setShellState('paused')}
          onOpenHub={(t) => setHubTab(t ?? 'waters')}
          onDriveToCurrentWater={handleDriveFromHomeToCurrentWater}
          onConfirmTackle={handleConfirmTackle}
          onAdvanceTime={() =>
            setSave((prev) => ({ ...prev, weather: advanceTimeOfDay(prev.weather) }))
          }
          onMoveInput={(x, y) => worldRef.current?.setInputState({ moveX: x, moveY: y })}
        />
      )}

      {/* Playing: Fishing HUD (hidden during Photo Mode for clean composition) */}
      {shellState === 'playing' && sceneMode === 'fishing' && !hubTab && !diaryOpen && !auctionArtifact && !photoMode && (
        <FishingHud
          save={save}
          water={currentWater}
          phase={phase}
          castPower={castPower}
          castDistanceM={castDistanceM}
          lureDistanceM={lureDistanceM}
          castDepthM={castDepthM}
          floatDepthM={floatDepthM}
          lureDepthM={lureDepthM}
          spinningStyle={spinningStyle}
          fight={fight}
          spotActivity={spotActivity}
          waterZone={waterZone}
          statusMessage={statusMessage}
          cameraMode={save.cameraMode}
          rodEquipped={rodEquipped}
          boatRented={boatRented}
          inBoat={inBoat}
          boatAnchored={boatAnchored}
          iceAvailable={isIceFishingAvailable(currentWater, save.weather.season)}
          iceThicknessCm={getIceThicknessCm(currentWater, save.weather.season)}
          iceHoleDrilled={iceHoleDrilled}
          drillingProgress={drillingProgress}
          warmthPct={warmthPct}
          hasIceTent={Boolean(getIceGearBonuses(save).tent)}
          insideTent={insideTent}
          hasAuger={getIceGearBonuses(save).maxIceThicknessCm > 0}
          iceHoleCount={iceHoles.length}
          tipUpCount={activeTipUps.length}
          tipUpCapacity={getOwnedTipUpCapacity(save)}
          flaggedTipUpCount={activeTipUps.filter((t) => t.status === 'flag_up').length}
          liveBaits={getOwnedLiveBaits(save).map((entry) => ({
            id: entry.item.id,
            name: entry.item.name,
            count: entry.count,
          }))}
          crayfishTrapCount={activeCrayfishTraps.length}
          crayfishTrapCapacity={getOwnedCrayfishTrapCapacity(save)}
          readyCrayfishTrapCount={activeCrayfishTraps.filter((t) => t.status === 'ready').length}
          crayfishBaits={getOwnedCrayfishBaits(save).map((entry) => ({
            id: entry.item.id,
            name: entry.item.name,
            count: entry.count,
          }))}
          crayfishTrapsSummary={activeCrayfishTraps.map((t) => ({
            id: t.id,
            status: t.status,
            remainingSec: Math.ceil(Math.max(0, t.timerSec)),
          }))}
          currentZoneLabel={currentZoneLabel}
          currentSpeed={currentSpeed}
          headlampMode={headlampMode}
          headlampPower={headlampPower}
          onSetHeadlamp={handleSetHeadlamp}
          secondaryRod={{
            deployed: secondaryRod.deployed,
            phase: secondaryRod.phase,
            distanceM: secondaryRod.distanceM,
          }}
          onDeploySecondaryRod={handleDeploySecondaryRod}
          onRetrieveSecondaryRod={handleRetrieveSecondaryRod}
          onHookSecondaryRod={handleHookSecondaryRod}
          nodderRod={nodderRod}
          onToggleNodderRod={handleToggleNodderRod}
          onHookNodderRod={handleHookNodderRod}
          claimableQuestCount={countClaimableQuests(save)}
          nearbyNpcName={
            nearbyNpcSlot !== null
              ? getNpcsForWater(currentWater.id)[nearbyNpcSlot]?.name ?? null
              : null
          }
          onTalkToNpc={() => handleOpenNpcDialogue()}
          equippedEchoSounder={
            save.equippedEchoSounderId ? ECHO_SOUNDER_BY_ID[save.equippedEchoSounderId] ?? null : null
          }
          sonarProfile={sonarProfile}
          onToggleCamera={handleToggleCamera}
          onToggleRodEquipped={handleToggleRodEquipped}
          onOpenPhotoMode={() => setPhotoMode(true)}
          onOpenPause={() => setShellState('paused')}
          onOpenHub={(t) => setHubTab(t ?? 'waters')}
          onOpenDiary={() => setDiaryOpen(true)}
          onRentOrBoardBoat={handleRentOrBoardBoat}
          onToggleBoatAnchor={handleToggleBoatAnchor}
          onExitBoat={handleExitBoat}
          onEnterSpearfishing={handleEnterSpearfishing}
          onDrillIceHole={handleDrillIceHole}
          onToggleIceTent={handleToggleIceTent}
          onIceJig={handleIceJig}
          onPlaceTipUp={handlePlaceTipUp}
          onCheckFlaggedTipUp={handleCheckFlaggedTipUp}
          onPlaceCrayfishTrap={handlePlaceCrayfishTrap}
          onCheckReadyCrayfishTrap={handleCheckReadyCrayfishTrap}
          onChangeBobberAmpuleMode={handleChangeBobberAmpuleMode}
          onGoHome={handleGoHome}
          onMoveInput={(x, y) => worldRef.current?.setInputState({ moveX: x, moveY: y })}
          onPrimaryActionDown={handlePrimaryActionDown}
          onPrimaryActionUp={handlePrimaryActionUp}
          onUseLandingNet={handleUseLandingNet}
          onRetrieveLine={handleRetrieveLine}
          onChangeDrag={(drag) => {
            soundEngine.playDragAdjustClick(saveRef.current.equipped.reelId, drag);
            setFight((prev) => (prev ? { ...prev, dragSetting: drag } : null));
          }}
          onChangeFloatDepth={setFloatDepthM}
          onChangeSpinningStyle={setSpinningStyle}
          onConfirmTackle={handleConfirmTackle}
          onAdvanceTime={() =>
            setSave((prev) => ({ ...prev, weather: advanceTimeOfDay(prev.weather) }))
          }
        />
      )}

      {/* Playing: 3D Spearfishing Underwater Mode */}
      {shellState === 'playing' && sceneMode === 'spearfishing' && !hubTab && !diaryOpen && (
        <SpearfishingHud
          waterName={currentWater.name}
          oxygenPct={spearOxygen}
          depthM={spearDepthM}
          targetName={spearTargetName}
          lastMessage={spearMsg}
          caughtCount={spearCaughtCount}
          onShoot={handleShootSpeargun}
          onSurface={handleExitSpearfishing}
          onMoveInput={(x, y) => worldRef.current?.setInputState({ moveX: x, moveY: y })}
        />
      )}

      {/* Photo Mode Overlay (Hide HUD + Bokeh Depth-of-Field + PNG Snapshot Export) */}
      {shellState === 'playing' && sceneMode === 'fishing' && !hubTab && photoMode && (
        <PhotoModeOverlay
          waterName={currentWater.name}
          cameraMode={save.cameraMode}
          focusM={photoFocusM}
          blurStrength={photoBlur}
          onChangeFocus={setPhotoFocusM}
          onChangeBlur={setPhotoBlur}
          onToggleCamera={handleToggleCamera}
          onCapture={() => {
            const dataUrl = worldRef.current?.capturePhotoDataUrl();
            if (!dataUrl) return;
            const link = document.createElement('a');
            link.href = dataUrl;
            link.download = `tihaya-zavod-${currentWater.id}-${Date.now()}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }}
          onExit={() => setPhotoMode(false)}
        />
      )}

      {/* Playing: 3D Driving HUD */}
      {shellState === 'playing' && sceneMode === 'driving' && drivingDest && (
        <DrivingHud
          destination={drivingDest}
          vehicleClass={drivingDest.requiredVehicle}
          telemetry={drivingTelemetry}
          cameraMode={save.cameraMode}
          deliveryJob={deliveryJob}
          onToggleCamera={handleToggleCamera}
          onOpenPause={() => setShellState('paused')}
          onDriveInput={(patch) => worldRef.current?.setInputState(patch)}
          onInstantArrive={() => handleArrival(drivingDest)}
          onRescueToHome={handleRescueToHome}
          onCancelTrip={handleGoHome}
        />
      )}

      {/* Catch Reveal Modal */}
      {pendingCatch && (
        <CatchModal
          caught={pendingCatch}
          keepnetStatus={evaluateKeepnetCapacity(save, pendingCatch.weightKg)}
          keepnetFish={save.keepnet}
          onKeep={() => handleFinalizeCatch(true)}
          onRelease={() => handleFinalizeCatch(false)}
          onReleaseFromKeepnet={(uid) => {
            setSave((prev) => ({
              ...prev,
              keepnet: prev.keepnet.filter((f) => f.uid !== uid),
            }));
            showToast('Рыба отпущена — место в садке освобождено.', 2000);
          }}
        />
      )}

      {/* Sunken Artifact Discovery Modal */}
      {pendingArtifact && (
        <ArtifactModal
          artifact={pendingArtifact}
          onKeep={() => handleFinalizeArtifact(false)}
          onSellNow={() => handleFinalizeArtifact(true)}
        />
      )}

      {/* Standalone Fish Encyclopedia / Diary Modal */}
      {shellState === 'playing' && diaryOpen && (
        <FishDiaryModal save={save} onClose={() => setDiaryOpen(false)} />
      )}

      {/* Live Artifact Auction Modal */}
      {shellState === 'playing' && auctionArtifact && (
        <ArtifactAuctionModal
          artifact={auctionArtifact}
          onAcceptSale={handleAcceptAuctionSale}
          onCancel={() => {
            setAuctionArtifact(null);
            setHubTab('market');
          }}
        />
      )}

      {/* Base / Map / Shops / Market / Craft / Work Modal */}
      {shellState === 'playing' && hubTab && (
        <WorldHubModal
          initialTab={hubTab}
          save={save}
          onClose={() => setHubTab(null)}
          onUnlockWater={handleUnlockWater}
          onTravelToDestination={handleTravelToDestination}
          onBuyRod={handleBuyRod}
          onBuyReel={handleBuyReel}
          onBuyLine={handleBuyLine}
          onBuyFloat={handleBuyFloat}
          onEquipFloat={handleEquipFloat}
          onBuyBait={handleBuyBait}
          onBuyKeepnet={handleBuyKeepnet}
          onEquipKeepnet={handleEquipKeepnet}
          onBuyLandingNet={handleBuyLandingNet}
          onEquipLandingNet={handleEquipLandingNet}
          onBuySpearfishingGear={handleBuySpearfishingGear}
          onBuySpearfishingGearItem={handleBuySpearfishingGearItem}
          onEquipSpearfishingGearItem={handleEquipSpearfishingGearItem}
          onBuyIceGear={handleBuyIceGear}
          onEquipIceGear={handleEquipIceGear}
          onBuyCrayfishTrap={handleBuyCrayfishTrap}
          onEquipCrayfishTrap={handleEquipCrayfishTrap}
          onBuyCrayfishBait={handleBuyCrayfishBait}
          onBuyEchoSounder={handleBuyEchoSounder}
          onEquipEchoSounder={handleEquipEchoSounder}
          onBuyIngredient={handleBuyIngredient}
          onBuyVehicle={handleBuyVehicle}
          onSelectVehicle={(vehicleId) => setSave((prev) => ({ ...prev, selectedVehicleId: vehicleId }))}
          onRepairVehicle={handleRepairVehicle}
          onSellFish={handleSellFish}
          onSellAllFish={handleSellAllFish}
          onSellCrayfish={handleSellCrayfish}
          onSellAllCrayfish={handleSellAllCrayfish}
          onSellArtifact={handleSellArtifact}
          onSellAllArtifacts={handleSellAllArtifacts}
          onStartArtifactAuction={handleStartArtifactAuction}
          onCraftGroundbait={handleCraftGroundbait}
          onThrowGroundbait={handleThrowGroundbait}
          onSellGroundbait={handleSellGroundbait}
          onClaimQuest={handleClaimQuest}
          onClaimAchievement={handleClaimAchievement}
          onClaimTournamentPrize={handleClaimTournamentPrize}
        />
      )}

      {/* Shoreline NPC Conversation Modal */}
      {shellState === 'playing' && sceneMode === 'fishing' && talkingNpcSlot !== null && !hubTab && !diaryOpen && (
        <NpcDialogueModal
          npc={getNpcsForWater(currentWater.id)[talkingNpcSlot] ?? getNpcsForWater(currentWater.id)[0]}
          allNpcs={getNpcsForWater(currentWater.id)}
          water={currentWater}
          save={save}
          onSelectNpc={(next) => {
            setTalkingNpcSlot(next.slotIndex);
            worldRef.current?.setTalkingNpcSlot(next.slotIndex);
          }}
          onBribeNpc={handleBribeNpc}
          onClose={handleCloseNpcDialogue}
        />
      )}

      {/* Pause & Settings Modal */}
      {shellState === 'paused' && (
        <PauseModal
          weather={save.weather}
          hardcoreMode={Boolean(save.hardcoreMode)}
          touchSensitivity={save.touchSensitivity ?? 0.65}
          muted={muted}
          anglerVoiceEnabled={save.anglerVoiceEnabled !== false}
          graphicsQuality={graphicsQuality}
          onChangeTouchSensitivity={handleChangeTouchSensitivity}
          onToggleHardcore={handleToggleHardcore}
          onToggleMute={handleToggleMute}
          onToggleAnglerVoice={handleToggleAnglerVoice}
          onChangeGraphicsQuality={handleChangeGraphicsQuality}
          onResume={() => setShellState('playing')}
          onChangeSeason={handleChangeSeason}
          onChangeTime={handleChangeTime}
          bobberAmpuleMode={save.bobberAmpuleMode ?? 'auto'}
          onChangeBobberAmpuleMode={handleChangeBobberAmpuleMode}
          onReturnTitle={() => {
            soundEngine.stopEngine();
            setHubTab(null);
            setDiaryOpen(false);
            setAuctionArtifact(null);
            setSceneMode('fishing');
            worldRef.current?.setSceneMode('fishing');
            setShellState('title');
          }}
          onResetSave={handleResetSave}
          save={save}
          updateStatus={appUpdater.status}
          updateNeedRefresh={appUpdater.needRefresh}
          updateIsApplying={appUpdater.isApplying}
          updateIsNativeApp={appUpdater.isNativeApp}
          updateRemoteVersion={appUpdater.remoteVersion}
          updateApkDownloadUrl={appUpdater.apkDownloadUrl}
          updateHasPersistentKeystore={appUpdater.hasPersistentKeystore}
          updateErrorMessage={appUpdater.errorMessage}
          updateLastCheckLabel={appUpdater.lastCheckLabel}
          onCheckUpdates={appUpdater.checkForUpdates}
          onApplyUpdate={() => appUpdater.applyUpdatePreservingData()}
          onForceRefresh={appUpdater.forceRefreshCache}
          onRestoreSave={handleRestoreSave}
          isDevEdition={IS_DEV_EDITION}
          devNotesOpenCount={openDevNotesCount}
          onOpenDevNotes={() => setDevNotesOpen(true)}
        />
      )}

      {/* Real-time Interactive Ice-Hole Drilling Panel (hold button / Space OR crank wheel) */}
      {shellState === 'playing' && sceneMode === 'fishing' && !hubTab && !diaryOpen && !photoMode && (
        <IceDrillModal
          visible={drillModalOpen}
          augerName={getIceGearBonuses(save).auger?.name ?? 'Ледобур'}
          progress={drillingProgress}
          depthCm={drillDepthCm}
          thicknessCm={getIceThicknessCm(currentWater, save.weather.season)}
          isHolding={drillHolding}
          selectedDiameterMm={selectedAugerDiameterMm}
          onSelectDiameter={setSelectedAugerDiameterMm}
          onHoldChange={setDrillHolding}
          onCrankDelta={handleDrillCrankDelta}
          onClose={handleCloseDrillModal}
        />
      )}

      {/* Floating In-App Update Ready Banner */}
      <AppUpdateBanner
        visible={appUpdater.needRefresh && !dismissedUpdateBanner}
        remoteVersion={appUpdater.remoteVersion}
        isApplying={appUpdater.isApplying}
        isNativeApp={appUpdater.isNativeApp}
        onApply={() => void appUpdater.applyUpdatePreservingData()}
        onDismiss={() => setDismissedUpdateBanner(true)}
      />

      {/* Developer Edition: Floating Quick-Note Button & Notes Modal */}
      {IS_DEV_EDITION && !devNotesOpen && (
        <button
          type="button"
          data-testid="dev-notes-fab"
          onClick={() => setDevNotesOpen(true)}
          title="Заметки разработчика"
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[45] px-2.5 py-1 rounded-full bg-[#241b09]/90 hover:bg-[#33270d] border border-[#e8bc5c]/65 text-[#ffe196] text-[11px] font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
        >
          <Wrench className="w-3 h-3 text-[#f2b33d]" />
          <span>DEV</span>
          {openDevNotesCount > 0 && (
            <span className="px-1.5 rounded-full bg-[#e8bc5c] text-[#111914] font-mono-num text-[10px] leading-tight">
              {openDevNotesCount}
            </span>
          )}
        </button>
      )}
      {IS_DEV_EDITION && (
        <DevPerfOverlay visible={devPerfOverlay} getStats={getPerfStats} />
      )}
      {IS_DEV_EDITION && (
        <DevNotesModal
          visible={devNotesOpen}
          notes={devNotes}
          perfOverlayEnabled={devPerfOverlay}
          onTogglePerfOverlay={handleToggleDevPerfOverlay}
          currentContext={{
            sceneMode,
            waterId: currentWater.id,
            waterName: currentWater.name,
            season: save.weather.season,
            timeLabel: formatDevHourLabel(save.weather.timeHours),
            rigType: (ROD_BY_ID[save.equipped.rodId]?.rigType ?? 'float'),
            inBoat,
            cameraMode: save.cameraMode,
          }}
          onChangeNotes={setDevNotes}
          onClose={() => setDevNotesOpen(false)}
        />
      )}

      {/* Minimal Boot & Water-Body Transition Loading Curtain */}
      <WaterTransitionOverlay
        visible={waterTransition.visible}
        fadingOut={waterTransition.fadingOut}
        title={waterTransition.title}
        subtitle={waterTransition.subtitle}
        progress={waterTransition.progress}
        eyebrow={waterTransition.eyebrow}
        statusLabel={waterTransition.statusLabel}
      />
    </div>
  );
}
