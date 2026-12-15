import { useCallback, useEffect, useRef, useState } from 'react';
import { ArtifactModal } from './components/ArtifactModal';
import { CatchModal } from './components/CatchModal';
import { DrivingHud } from './components/DrivingHud';
import { FishingHud } from './components/FishingHud';
import { PauseModal } from './components/PauseModal';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { TitleScreen } from './components/TitleScreen';
import { WorldHubModal, type HubTab } from './components/WorldHubModal';
import { ARTIFACT_BY_ID } from './game/data/artifacts';
import {
  BAIT_BY_ID,
  INGREDIENT_BY_ID,
  LINE_BY_ID,
  REEL_BY_ID,
  ROD_BY_ID,
  VEHICLE_BY_ID,
  WORK_JOBS,
} from './game/data/catalog';
import { WATER_BY_ID } from './game/data/waters';
import {
  FishingWorld3D,
  timeOfDayToDefaultHour,
  type DrivingTelemetry,
} from './game/engine3d/FishingWorld3D';
import {
  advanceTimeOfDay,
  applyGroundbaitBatchInSave,
  applyHardcoreRewardMultiplier,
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
  generateWeather,
  recordArtifactInSave,
  recordCatchInSave,
  rollArtifactCatch,
  selectHookedFish,
  stepFightPhysics,
} from './game/fishingEngine';
import { haptics } from './game/haptics';
import { soundEngine } from './game/soundEngine';
import {
  clearSaveState,
  createInitialSaveState,
  hasSavedGame,
  loadSaveState,
  saveGameState,
} from './game/storage';
import type {
  ActiveFightState,
  AppShellState,
  CaughtArtifact,
  CaughtFish,
  DrivingDestination,
  FishingPhase,
  PlayerSaveState,
  SceneMode,
  Season,
  TimeOfDay,
  VehicleClass,
} from './game/types';

export default function App() {
  const [save, setSave] = useState<PlayerSaveState>(() => loadSaveState());
  const [existingSaveFlag, setExistingSaveFlag] = useState<boolean>(() => hasSavedGame());
  const [shellState, setShellState] = useState<AppShellState>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'playing';
    }
    return 'title';
  });
  const [sceneMode, setSceneMode] = useState<SceneMode>('fishing');
  const [hubTab, setHubTab] = useState<HubTab | null>(null);
  const [muted, setMuted] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [photoFocusM, setPhotoFocusM] = useState(12);
  const [photoBlur, setPhotoBlur] = useState(35);

  // Live fishing state
  const [phase, setPhase] = useState<FishingPhase>('idle');
  const [castPower, setCastPower] = useState(0);
  const [castDistanceM, setCastDistanceM] = useState(14);
  const [castDepthM, setCastDepthM] = useState(2.2);
  const [fight, setFight] = useState<ActiveFightState | null>(null);
  const [pendingCatch, setPendingCatch] = useState<CaughtFish | null>(null);
  const [pendingArtifact, setPendingArtifact] = useState<CaughtArtifact | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Driving state
  const [drivingDest, setDrivingDest] = useState<DrivingDestination | null>(null);
  const [drivingTelemetry, setDrivingTelemetry] = useState<DrivingTelemetry>({
    speedKmh: 0,
    distanceRemainingM: 0,
    progress: 0,
    arrived: false,
  });

  // Refs for stable WebGL & 60Hz fishing loop without remounting Three.js canvas
  const mountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<FishingWorld3D | null>(null);
  const saveRef = useRef(save);
  const shellStateRef = useRef(shellState);
  const sceneModeRef = useRef(sceneMode);
  const phaseRef = useRef(phase);
  const fightRef = useRef(fight);
  const castPowerRef = useRef(castPower);
  const castDistanceRef = useRef(castDistanceM);
  const castDepthRef = useRef(castDepthM);
  const hubOpenRef = useRef(false);
  const photoModeRef = useRef(false);
  const pendingCatchRef = useRef<CaughtFish | null>(null);
  const pendingArtifactRef = useRef<CaughtArtifact | null>(null);
  const pendingArtifactPriceRef = useRef<number>(0);
  const drivingDestRef = useRef<DrivingDestination | null>(null);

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
  castDepthRef.current = castDepthM;
  hubOpenRef.current = hubTab !== null;
  photoModeRef.current = photoMode;
  pendingCatchRef.current = pendingCatch;
  pendingArtifactRef.current = pendingArtifact;
  drivingDestRef.current = drivingDest;

  const currentWater = WATER_BY_ID[save.currentWaterId] ?? WATER_BY_ID['zarechye_pond'];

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
  }, [currentWater]);

  useEffect(() => {
    worldRef.current?.setWeather(save.weather);
  }, [save.weather]);

  useEffect(() => {
    worldRef.current?.setCameraMode(save.cameraMode);
  }, [save.cameraMode]);

  useEffect(() => {
    worldRef.current?.setVehicleClass(save.selectedVehicleId);
  }, [save.selectedVehicleId]);

  useEffect(() => {
    const aperture = (photoBlur / 100) * 0.0042;
    worldRef.current?.setPhotoMode(photoMode, photoFocusM, aperture);
  }, [photoMode, photoFocusM, photoBlur]);

  const handleArrival = useCallback(
    (dest: DrivingDestination) => {
      soundEngine.stopEngine();
      setSceneMode('fishing');
      worldRef.current?.setSceneMode('fishing');
      setDrivingDest(null);

      if (dest.type === 'water') {
        setSave((prev) => ({
          ...prev,
          currentWaterId: dest.id,
          selectedVehicleId: dest.requiredVehicle,
        }));
        showToast(`Вы прибыли на водоём «${dest.title}». Ни хвоста, ни чешуи!`);
      } else if (dest.type === 'work' && dest.jobId) {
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
          showToast(`Рейс завершён! Получено ${job.payRubles.toLocaleString('ru-RU')} ₽ и +${job.xpReward} XP.`);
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
          );
        },
        onDrivingArrived: () => {
          const dest = drivingDestRef.current;
          if (dest) handleArrival(dest);
        },
        onAnglerPositionChange: (depthM) => {
          setCastDepthM(depthM);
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
    worldRef.current = world;

    return () => {
      soundEngine.stopEngine();
      world.dispose();
      worldRef.current = null;
    };
  }, [handleArrival]);

  // Sync visual fishing state into Three.js
  useEffect(() => {
    const rod = ROD_BY_ID[save.equipped.rodId];
    worldRef.current?.setFishingVisualState({
      phase,
      rigType: rod?.rigType ?? 'float',
      castPower,
      castDistanceM,
      biteIntensity: phase === 'biting' ? 1 : 0,
      fight,
    });
  }, [phase, castPower, castDistanceM, fight, save.equipped.rodId]);

  const startGame = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    keysPressedRef.current.clear();
    primaryHeldRef.current = false;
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

    const power = Math.max(0.28, castPowerRef.current);
    const distM = Math.round((6 + power * (rod.castRangeM - 6)) * 10) / 10;
    setCastDistanceM(distM);
    setPhase('casting');
    soundEngine.playCast();

    // Consume 1 bait (if not lure) and tick down active groundbait
    setSave((prev) => {
      const nextBaitInv = { ...prev.baitInventory };
      if (!bait.isLure) {
        nextBaitInv[bait.id] = Math.max(0, (nextBaitInv[bait.id] ?? 1) - 1);
      }
      let nextGb = prev.activeGroundbait;
      if (nextGb) {
        const rem = nextGb.remainingCasts - 1;
        nextGb = rem > 0 ? { ...nextGb, remainingCasts: rem } : null;
      }
      return {
        ...prev,
        baitInventory: nextBaitInv,
        activeGroundbait: nextGb,
      };
    });

    // After cast flight (~0.55s), land in water and schedule realistic bite timer
    window.setTimeout(() => {
      if (phaseRef.current !== 'casting') return;
      const pan = worldRef.current?.getLureStereoPan() ?? 0;
      soundEngine.playPlop(pan);
      haptics.pulseCastPlop();
      const forecast = evaluateBiteForecast(
        water,
        saveRef.current.weather,
        saveRef.current.equipped,
        saveRef.current.activeGroundbait,
        castDepthRef.current,
      );
      const equippedRod = ROD_BY_ID[saveRef.current.equipped.rodId];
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

    const picked = selectHookedFish(
      water,
      st.weather,
      st.equipped,
      st.activeGroundbait,
      castDepthRef.current,
    );
    if (!picked) {
      setPhase('idle');
      showToast('Рыба сорвалась при подсечке.');
      return;
    }

    soundEngine.playSplash(pan);
    haptics.pulseHookSet();
    const newFight = createActiveFight(
      picked.species,
      picked.weightKg,
      picked.lengthCm,
      picked.trophyRank,
      castDistanceRef.current,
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
    if (hubOpenRef.current || photoModeRef.current || pendingCatchRef.current || pendingArtifactRef.current) return;

    const p = phaseRef.current;
    primaryHeldRef.current = true;
    worldRef.current?.setInputState({ reeling: p === 'waiting' || p === 'fighting' });

    if (p === 'idle') {
      setCastPower(0.25);
      setPhase('charging');
    } else if (p === 'biting') {
      attemptHookSet();
    }
  }, [attemptHookSet]);

  const handlePrimaryActionUp = useCallback(() => {
    primaryHeldRef.current = false;
    worldRef.current?.setInputState({ reeling: false });

    if (phaseRef.current === 'charging') {
      releaseCast();
    }
  }, [releaseCast]);

  const handleHookSet = useCallback(() => {
    if (shellStateRef.current !== 'playing' || sceneModeRef.current !== 'fishing') return;
    if (hubOpenRef.current || photoModeRef.current || pendingCatchRef.current || pendingArtifactRef.current) return;

    const p = phaseRef.current;
    if (p === 'biting') {
      attemptHookSet();
    } else if (p === 'waiting') {
      worldRef.current?.triggerFalseStrike();
      soundEngine.playCast();
      showToast('Поклёвки ещё нет — дождитесь рывка!', 1600);
    }
  }, [attemptHookSet, showToast]);

  const handleRetrieveLine = useCallback(() => {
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
        photoModeRef.current ||
        pendingCatchRef.current ||
        pendingArtifactRef.current
      ) {
        return;
      }

      const p = phaseRef.current;
      if (p === 'charging' && primaryHeldRef.current) {
        setCastPower((prev) => {
          const next = prev + dt * 0.95;
          return next >= 1 ? 0.25 : next;
        });
      } else if (p === 'waiting') {
        // Spinning retrieve accelerates strike realistically
        const rod = ROD_BY_ID[saveRef.current.equipped.rodId];
        const rigType = rod?.rigType ?? 'float';
        const isHardcore = Boolean(saveRef.current.hardcoreMode);
        const mult = rigType === 'spinning' && primaryHeldRef.current ? 1.65 : 1.0;
        if (rigType === 'spinning' && primaryHeldRef.current) {
          soundEngine.playReelTick(18);
        }
        biteCountdownRef.current -= dt * mult;
        if (biteCountdownRef.current <= 0) {
          if (!canTriggerBiteNow(rigType, isHardcore, primaryHeldRef.current)) {
            // In Hardcore spinning, hold strike ready until the angler actively reels the lure
            biteCountdownRef.current = 0.12;
          } else {
            const curWater = WATER_BY_ID[saveRef.current.currentWaterId];
            const curForecast = evaluateBiteForecast(
              curWater,
              saveRef.current.weather,
              saveRef.current.equipped,
              saveRef.current.activeGroundbait,
              castDepthRef.current,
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
          setPhase('waiting');
          const curWater = WATER_BY_ID[saveRef.current.currentWaterId];
          const curForecast = evaluateBiteForecast(
            curWater,
            saveRef.current.weather,
            saveRef.current.equipped,
            saveRef.current.activeGroundbait,
            castDepthRef.current,
          );
          biteCountdownRef.current = computeBiteTiming(curForecast.percent, rod?.sensitivity ?? 1.0).retryWaitSec;
          showToast(
            saveRef.current.hardcoreMode
              ? 'Поклёвка упущена — следите внимательнее!'
              : 'Рыба бросила наживку — подсекайте вовремя!',
            2000,
          );
        }
      } else if (p === 'fighting' && fightRef.current) {
        const reeling = primaryHeldRef.current;
        if (reeling) {
          soundEngine.playReelTick(fightRef.current.lineTension);
        }
        const nextFight = stepFightPhysics(
          fightRef.current,
          saveRef.current.equipped,
          reeling,
          reeling && fightRef.current.lineTension < 75,
          dt,
        );
        haptics.pulseHighTension(nextFight.lineTension);

        if (nextFight.status === 'landed') {
          primaryHeldRef.current = false;
          worldRef.current?.setInputState({ reeling: false });
          const water = WATER_BY_ID[saveRef.current.currentWaterId];

          // Sunken artifact retrieved!
          if (nextFight.artifactId) {
            const spec = ARTIFACT_BY_ID[nextFight.artifactId];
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

          const prevRec = saveRef.current.diary[nextFight.speciesId];
          const isNewRecord = !prevRec || nextFight.weightKg > prevRec.maxWeightKg;

          import('./game/data/fishCatalog').then(({ FISH_BY_ID }) => {
            const sp = FISH_BY_ID[nextFight.speciesId];
            if (!sp) return;
            const basePrice = calculateFishMarketPrice(sp, nextFight.weightKg);
            const xpMult =
              nextFight.trophyRank === 'legendary'
                ? 2.6
                : nextFight.trophyRank === 'trophy'
                  ? 1.9
                  : nextFight.trophyRank === 'large'
                    ? 1.35
                    : 1.0;
            const baseXp = Math.round(sp.baseXp * xpMult);
            const { marketPrice, xpEarned } = applyHardcoreRewardMultiplier(
              basePrice,
              baseXp,
              Boolean(saveRef.current.hardcoreMode),
            );
            const caught: CaughtFish = {
              uid: `fish_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
              speciesId: sp.id,
              speciesName: sp.name,
              weightKg: nextFight.weightKg,
              lengthCm: nextFight.lengthCm,
              waterId: water.id,
              waterName: water.name,
              caughtAt: `День ${saveRef.current.weather.dayNumber}`,
              trophyRank: nextFight.trophyRank,
              marketPrice,
              xpEarned,
              isNewRecord,
            };
            const isSpecialCatch =
              Boolean(sp.isRareSpecial) ||
              caught.trophyRank === 'trophy' ||
              caught.trophyRank === 'legendary';
            soundEngine.playCatchFanfare(isSpecialCatch);
            haptics.pulseCatch(isSpecialCatch);
            setFight(null);
            setPhase('idle');
            setPendingCatch(caught);
          });
        } else if (nextFight.status === 'snapped') {
          primaryHeldRef.current = false;
          worldRef.current?.setInputState({ reeling: false });
          const pan = worldRef.current?.getLureStereoPan() ?? 0;
          soundEngine.playSplash(pan);
          haptics.pulseSnap();
          setFight(null);
          setPhase('idle');
          showToast('Обрыв лески! Слишком сильное натяжение — ослабляйте фрикцион или поставьте шнур прочнее.', 3600);
        } else if (nextFight.status === 'escaped') {
          primaryHeldRef.current = false;
          worldRef.current?.setInputState({ reeling: false });
          setFight(null);
          setPhase('idle');
          showToast('Слабина лески — рыба сошла с крючка!', 2800);
        } else {
          setFight(nextFight);
        }
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, [showToast]);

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
      if (e.code === 'KeyM' && !e.repeat && sceneModeRef.current === 'fishing') {
        setHubTab((prev) => (prev === 'waters' ? null : 'waters'));
        return;
      }
      if (e.code === 'KeyJ' && !e.repeat && sceneModeRef.current === 'fishing') {
        setHubTab((prev) => (prev === 'diary' ? null : 'diary'));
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
  }, [startGame, handleToggleCamera, handlePrimaryActionDown, handlePrimaryActionUp]);

  // Catch handling (Keep vs Release)
  const handleFinalizeCatch = (keep: boolean) => {
    if (!pendingCatch) return;
    setSave((prev) => recordCatchInSave(prev, pendingCatch, keep));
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

  // Live Tackle Switcher
  const handleEquipTackle = (field: 'rodId' | 'reelId' | 'lineId' | 'baitId', id: string) => {
    setSave((prev) => {
      const nextEq = { ...prev.equipped, [field]: id };
      // If user switches rod type, automatically pick a compatible owned bait so fishing works seamlessly
      if (field === 'rodId') {
        const newRod = ROD_BY_ID[id];
        const currBait = BAIT_BY_ID[nextEq.baitId];
        if (newRod && (!currBait || !currBait.rigTypes.includes(newRod.rigType))) {
          const match = Object.entries(prev.baitInventory).find(
            ([bId, qty]) => qty > 0 && BAIT_BY_ID[bId]?.rigTypes.includes(newRod.rigType),
          );
          if (match) nextEq.baitId = match[0];
        }
      }
      return { ...prev, equipped: nextEq };
    });
    showToast('Снасть обновлена.', 1400);
  };

  const handleThrowGroundbait = (batchId: string) => {
    const batch = save.groundbaitBatches.find((b) => b.id === batchId);
    if (!batch) return;
    const wasActive = Boolean(save.activeGroundbait);
    const pan = worldRef.current?.getLureStereoPan() ?? 0;
    soundEngine.playPlop(pan);
    worldRef.current?.triggerWaterSplash(0.8);
    setSave((prev) => applyGroundbaitBatchInSave(prev, batchId));
    showToast(
      wasActive
        ? `Прикормка сменена на «${batch.name}» (+${Math.round(batch.attractBonus * 100)}% на 5 забр.)!`
        : `Точка закормлена: «${batch.name}» (+${Math.round(batch.attractBonus * 100)}% на 5 забр.)!`,
    );
  };

  const handleClearGroundbait = () => {
    if (!save.activeGroundbait) return;
    setSave((prev) => clearGroundbaitInSave(prev));
    showToast('Прикормка убрана с точки.', 1600);
  };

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
    setPhase('idle');
    setFight(null);
    if (instant) {
      handleArrival(dest);
      return;
    }
    setDrivingDest(dest);
    setDrivingTelemetry({
      speedKmh: 0,
      distanceRemainingM: Math.round(dest.distanceM * 0.42),
      progress: 0,
      arrived: false,
    });
    setSceneMode('driving');
    worldRef.current?.startDrivingRoute(dest.distanceM, dest.terrain, dest.requiredVehicle);
  };

  const handleBuyRod = (rodId: string) => {
    const rod = ROD_BY_ID[rodId];
    if (!rod || save.money < rod.price || save.ownedRodIds.includes(rodId)) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - rod.price,
      ownedRodIds: [...prev.ownedRodIds, rodId],
      equipped: { ...prev.equipped, rodId },
    }));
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

  const handleBuyBait = (baitId: string) => {
    const bait = BAIT_BY_ID[baitId];
    if (!bait || save.money < bait.price) return;
    soundEngine.playCoin();
    setSave((prev) => ({
      ...prev,
      money: prev.money - bait.price,
      baitInventory: {
        ...prev.baitInventory,
        [baitId]: (prev.baitInventory[baitId] ?? 0) + bait.packSize,
      },
    }));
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

  const handleCompleteQuickJob = (jobId: string) => {
    const job = WORK_JOBS.find((j) => j.id === jobId);
    if (!job) return;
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
    showToast(`Смена выполнена: +${job.payRubles.toLocaleString('ru-RU')} ₽ и +${job.xpReward} XP!`);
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
    setSceneMode('fishing');
    worldRef.current?.setSceneMode('fishing');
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

      {/* Playing: Fishing HUD (hidden during Photo Mode for clean composition) */}
      {shellState === 'playing' && sceneMode === 'fishing' && !hubTab && !photoMode && (
        <FishingHud
          save={save}
          water={currentWater}
          phase={phase}
          castPower={castPower}
          castDepthM={castDepthM}
          fight={fight}
          statusMessage={statusMessage}
          cameraMode={save.cameraMode}
          muted={muted}
          onToggleCamera={handleToggleCamera}
          onToggleMute={handleToggleMute}
          onOpenPhotoMode={() => setPhotoMode(true)}
          onOpenPause={() => setShellState('paused')}
          onOpenHub={(t) => setHubTab(t ?? 'waters')}
          onMoveInput={(x, y) => worldRef.current?.setInputState({ moveX: x, moveY: y })}
          onLookInput={(lookX, lookY) => worldRef.current?.setInputState({ lookX, lookY })}
          onPrimaryActionDown={handlePrimaryActionDown}
          onPrimaryActionUp={handlePrimaryActionUp}
          onHookSet={handleHookSet}
          onRetrieveLine={handleRetrieveLine}
          onChangeDrag={(drag) => setFight((prev) => (prev ? { ...prev, dragSetting: drag } : null))}
          onEquipTackle={handleEquipTackle}
          onThrowGroundbait={handleThrowGroundbait}
          onClearGroundbait={handleClearGroundbait}
          onToggleHardcore={handleToggleHardcore}
          onAdvanceTime={() =>
            setSave((prev) => ({ ...prev, weather: advanceTimeOfDay(prev.weather) }))
          }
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
          muted={muted}
          onToggleCamera={handleToggleCamera}
          onToggleMute={handleToggleMute}
          onDriveInput={(patch) => worldRef.current?.setInputState(patch)}
          onInstantArrive={() => handleArrival(drivingDest)}
          onCancelTrip={() => {
            soundEngine.stopEngine();
            setDrivingDest(null);
            setSceneMode('fishing');
            worldRef.current?.setSceneMode('fishing');
          }}
        />
      )}

      {/* Catch Reveal Modal */}
      {pendingCatch && (
        <CatchModal
          caught={pendingCatch}
          onKeep={() => handleFinalizeCatch(true)}
          onRelease={() => handleFinalizeCatch(false)}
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

      {/* Base / Map / Shops / Market / Craft / Work / Diary Modal */}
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
          onBuyBait={handleBuyBait}
          onBuyIngredient={handleBuyIngredient}
          onBuyVehicle={handleBuyVehicle}
          onSelectVehicle={(vehicleId) => setSave((prev) => ({ ...prev, selectedVehicleId: vehicleId }))}
          onSellFish={handleSellFish}
          onSellAllFish={handleSellAllFish}
          onSellArtifact={handleSellArtifact}
          onSellAllArtifacts={handleSellAllArtifacts}
          onCraftGroundbait={handleCraftGroundbait}
          onThrowGroundbait={handleThrowGroundbait}
          onSellGroundbait={handleSellGroundbait}
          onCompleteQuickJob={handleCompleteQuickJob}
        />
      )}

      {/* Pause Modal */}
      {shellState === 'paused' && (
        <PauseModal
          weather={save.weather}
          hardcoreMode={Boolean(save.hardcoreMode)}
          onToggleHardcore={handleToggleHardcore}
          onResume={() => setShellState('playing')}
          onChangeSeason={handleChangeSeason}
          onChangeTime={handleChangeTime}
          onReturnTitle={() => {
            soundEngine.stopEngine();
            setHubTab(null);
            setSceneMode('fishing');
            worldRef.current?.setSceneMode('fishing');
            setShellState('title');
          }}
          onResetSave={handleResetSave}
        />
      )}
    </div>
  );
}
