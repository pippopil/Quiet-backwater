import { generateWeather } from './fishingEngine';
import { readLocalBackup, SAVE_KEY, SAVE_SCHEMA_VERSION, writeLocalBackup } from './appUpdate';
import type { GraphicsQuality, PlayerSaveState } from './types';

let lastBackupWriteMs = 0;

export function detectDefaultGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'balanced';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return coarse || mobileUa ? 'eco' : 'high';
}

export function createInitialSaveState(): PlayerSaveState {
  return {
    money: 1650,
    xp: 0,
    level: 1,
    currentWaterId: 'zarechye_pond',
    unlockedWaterIds: ['zarechye_pond'],
    ownedRodIds: ['rod_float_bamboo'],
    ownedReelIds: ['reel_classic'],
    ownedLineIds: ['line_mono_4'],
    ownedFloatIds: ['float_goose_quill'],
    ownedKeepnetIds: ['keepnet_starter'],
    ownedLandingNetIds: ['lnet_starter'],
    ownedVehicleIds: ['sedan'],
    selectedVehicleId: 'sedan',
    vehicleDamage: {},
    baitInventory: {
      bread: 25,
      worm: 18,
      maggot: 12,
    },
    ingredientInventory: {
      ing_breadcrumbs: 2,
      ing_garlic: 2,
      ing_corn_crushed: 2,
    },
    groundbaitBatches: [
      {
        id: 'gb_starter_garlic',
        name: 'Сухарная «Чеснок»',
        baseId: 'ing_breadcrumbs',
        aromaId: 'ing_garlic',
        additiveId: 'ing_corn_crushed',
        quality: 68,
        attractBonus: 0.34,
        marketValue: 110,
        portions: 3,
      },
      {
        id: 'gb_starter_vanilla',
        name: 'Пшённая «Ваниль»',
        baseId: 'ing_millet',
        aromaId: 'ing_vanilla',
        additiveId: 'ing_corn_crushed',
        quality: 74,
        attractBonus: 0.42,
        marketValue: 135,
        portions: 2,
      },
    ],
    activeGroundbait: null,
    equipped: {
      rodId: 'rod_float_bamboo',
      reelId: 'reel_classic',
      lineId: 'line_mono_4',
      baitId: 'worm',
      floatId: 'float_goose_quill',
      keepnetId: 'keepnet_starter',
      landingNetId: 'lnet_starter',
    },
    keepnet: [],
    artifacts: [],
    foundArtifactIds: [],
    diary: {},
    weather: generateWeather(1, 'summer', 'dawn', () => 0.35),
    totalFishCaught: 0,
    totalMoneyEarned: 0,
    shiftsCompleted: 0,
    cameraMode: 'first_person',
    hardcoreMode: false,
    touchSensitivity: 0.65,
    soundMuted: false,
    graphicsQuality: detectDefaultGraphicsQuality(),
    spearfishingGearOwned: false,
    ownedSpearfishingGearIds: [],
    equippedSpearfishingGear: {},
    ownedIceGearIds: [],
    equippedIceGear: {},
    rentedBoatWaterIds: [],
    boatRentalExpiresDay: {},
    questProgress: {},
    npcTips: {},
    npcBribedIds: [],
    ownedEchoSounderIds: [],
    equippedEchoSounderId: undefined,
    ownedCrayfishTrapIds: [],
    equippedCrayfishTrapId: undefined,
    crayfishBaitInventory: {},
    crayfishCatch: [],
    totalCrayfishCaught: 0,
    claimedAchievementIds: [],
    anglerVoiceEnabled: true,
    bobberAmpuleMode: 'auto',
    updateSchemaVersion: SAVE_SCHEMA_VERSION,
  };
}

export function normalizeSaveState(parsed: Partial<PlayerSaveState>): PlayerSaveState {
  const initial = createInitialSaveState();
  return {
    ...initial,
    ...parsed,
    hardcoreMode: Boolean(parsed.hardcoreMode),
    touchSensitivity:
      typeof parsed.touchSensitivity === 'number' && Number.isFinite(parsed.touchSensitivity)
        ? Math.min(1.6, Math.max(0.25, parsed.touchSensitivity))
        : initial.touchSensitivity,
    soundMuted: Boolean(parsed.soundMuted),
    graphicsQuality:
      parsed.graphicsQuality === 'eco' ||
      parsed.graphicsQuality === 'balanced' ||
      parsed.graphicsQuality === 'high'
        ? parsed.graphicsQuality
        : initial.graphicsQuality,
    bobberAmpuleMode:
      parsed.bobberAmpuleMode === 'off' ||
      parsed.bobberAmpuleMode === 'auto' ||
      parsed.bobberAmpuleMode === 'on'
        ? parsed.bobberAmpuleMode
        : initial.bobberAmpuleMode,
    spearfishingGearOwned: Boolean(parsed.spearfishingGearOwned),
    ownedSpearfishingGearIds: Array.isArray(parsed.ownedSpearfishingGearIds)
      ? parsed.ownedSpearfishingGearIds
      : [],
    equippedSpearfishingGear:
      parsed.equippedSpearfishingGear && typeof parsed.equippedSpearfishingGear === 'object'
        ? parsed.equippedSpearfishingGear
        : {},
    ownedIceGearIds: Array.isArray(parsed.ownedIceGearIds) ? parsed.ownedIceGearIds : [],
    equippedIceGear:
      parsed.equippedIceGear && typeof parsed.equippedIceGear === 'object'
        ? parsed.equippedIceGear
        : {},
    ownedCrayfishTrapIds: Array.isArray(parsed.ownedCrayfishTrapIds)
      ? parsed.ownedCrayfishTrapIds
      : [],
    equippedCrayfishTrapId:
      typeof parsed.equippedCrayfishTrapId === 'string'
        ? parsed.equippedCrayfishTrapId
        : undefined,
    crayfishBaitInventory:
      parsed.crayfishBaitInventory && typeof parsed.crayfishBaitInventory === 'object'
        ? parsed.crayfishBaitInventory
        : {},
    crayfishCatch: Array.isArray(parsed.crayfishCatch) ? parsed.crayfishCatch : [],
    totalCrayfishCaught:
      typeof parsed.totalCrayfishCaught === 'number' && Number.isFinite(parsed.totalCrayfishCaught)
        ? Math.max(0, Math.floor(parsed.totalCrayfishCaught))
        : Array.isArray(parsed.crayfishCatch)
          ? parsed.crayfishCatch.reduce((sum, c) => sum + (c.count ?? 1), 0)
          : 0,
    claimedAchievementIds: Array.isArray(parsed.claimedAchievementIds)
      ? parsed.claimedAchievementIds.filter((id): id is string => typeof id === 'string')
      : [],
    tournamentState:
      parsed.tournamentState &&
      typeof parsed.tournamentState === 'object' &&
      typeof parsed.tournamentState.weekKey === 'string'
        ? parsed.tournamentState
        : undefined,
    rentedBoatWaterIds: Array.isArray(parsed.rentedBoatWaterIds) ? parsed.rentedBoatWaterIds : [],
    boatRentalExpiresDay:
      parsed.boatRentalExpiresDay && typeof parsed.boatRentalExpiresDay === 'object'
        ? parsed.boatRentalExpiresDay
        : {},
    ownedEchoSounderIds: Array.isArray(parsed.ownedEchoSounderIds)
      ? parsed.ownedEchoSounderIds
      : [],
    equippedEchoSounderId:
      typeof parsed.equippedEchoSounderId === 'string'
        ? parsed.equippedEchoSounderId
        : undefined,
    anglerVoiceEnabled: parsed.anglerVoiceEnabled !== false,
    baitInventory: (() => {
      const merged: Record<string, number> = { ...initial.baitInventory, ...(parsed.baitInventory ?? {}) };
      for (const key of Object.keys(merged)) {
        const val = Number(merged[key]);
        merged[key] = Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
      }
      return merged;
    })(),
    ingredientInventory: { ...initial.ingredientInventory, ...(parsed.ingredientInventory ?? {}) },
    equipped: {
      ...initial.equipped,
      ...(parsed.equipped ?? {}),
      floatId:
        parsed.equipped && 'floatId' in parsed.equipped
          ? parsed.equipped.floatId
          : initial.equipped.floatId,
    },
    weather: { ...initial.weather, ...(parsed.weather ?? {}) },
    diary: parsed.diary ?? {},
    keepnet: Array.isArray(parsed.keepnet) ? parsed.keepnet : [],
    artifacts: Array.isArray(parsed.artifacts) ? parsed.artifacts : [],
    foundArtifactIds: Array.isArray(parsed.foundArtifactIds) ? parsed.foundArtifactIds : [],
    groundbaitBatches:
      Array.isArray(parsed.groundbaitBatches) &&
      (parsed.groundbaitBatches.length > 0 ||
        (parsed.totalFishCaught ?? 0) > 0 ||
        Boolean(parsed.activeGroundbait))
        ? parsed.groundbaitBatches
        : initial.groundbaitBatches,
    unlockedWaterIds:
      Array.isArray(parsed.unlockedWaterIds) && parsed.unlockedWaterIds.length > 0
        ? parsed.unlockedWaterIds
        : initial.unlockedWaterIds,
    ownedRodIds:
      Array.isArray(parsed.ownedRodIds) && parsed.ownedRodIds.length > 0
        ? parsed.ownedRodIds
        : initial.ownedRodIds,
    ownedReelIds:
      Array.isArray(parsed.ownedReelIds) && parsed.ownedReelIds.length > 0
        ? parsed.ownedReelIds
        : initial.ownedReelIds,
    ownedLineIds: Array.isArray(parsed.ownedLineIds)
      ? parsed.ownedLineIds.length > 0 || parsed.equipped?.lineId === ''
        ? parsed.ownedLineIds
        : initial.ownedLineIds
      : initial.ownedLineIds,
    ownedFloatIds: Array.isArray(parsed.ownedFloatIds)
      ? parsed.ownedFloatIds.length > 0 || parsed.equipped?.floatId === ''
        ? parsed.ownedFloatIds
        : initial.ownedFloatIds
      : initial.ownedFloatIds,
    ownedKeepnetIds:
      Array.isArray(parsed.ownedKeepnetIds) && parsed.ownedKeepnetIds.length > 0
        ? parsed.ownedKeepnetIds
        : initial.ownedKeepnetIds,
    ownedLandingNetIds:
      Array.isArray(parsed.ownedLandingNetIds) && parsed.ownedLandingNetIds.length > 0
        ? parsed.ownedLandingNetIds
        : initial.ownedLandingNetIds,
    ownedVehicleIds:
      Array.isArray(parsed.ownedVehicleIds) && parsed.ownedVehicleIds.length > 0
        ? parsed.ownedVehicleIds
        : initial.ownedVehicleIds,
    vehicleDamage: parsed.vehicleDamage && typeof parsed.vehicleDamage === 'object' ? parsed.vehicleDamage : {},
    questProgress:
      parsed.questProgress && typeof parsed.questProgress === 'object' ? parsed.questProgress : {},
    questRotationKeys:
      parsed.questRotationKeys &&
      typeof parsed.questRotationKeys === 'object' &&
      typeof parsed.questRotationKeys.daily === 'string' &&
      typeof parsed.questRotationKeys.weekly === 'string' &&
      typeof parsed.questRotationKeys.monthly === 'string'
        ? parsed.questRotationKeys
        : undefined,
    npcTips: parsed.npcTips && typeof parsed.npcTips === 'object' ? parsed.npcTips : {},
    npcBribedIds: Array.isArray(parsed.npcBribedIds) ? parsed.npcBribedIds : [],
    updateSchemaVersion: SAVE_SCHEMA_VERSION,
  };
}

export function loadSaveState(): PlayerSaveState {
  const initial = createInitialSaveState();
  if (typeof window === 'undefined') return initial;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) {
      const backup = readLocalBackup();
      if (backup?.save) {
        const recovered = normalizeSaveState(backup.save);
        saveGameState(recovered);
        return recovered;
      }
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<PlayerSaveState>;
    return normalizeSaveState(parsed);
  } catch {
    const backup = readLocalBackup();
    if (backup?.save) {
      const recovered = normalizeSaveState(backup.save);
      saveGameState(recovered);
      return recovered;
    }
    return initial;
  }
}

export function saveGameState(state: PlayerSaveState): void {
  if (typeof window === 'undefined') return;
  try {
    const withVersion: PlayerSaveState = { ...state, updateSchemaVersion: SAVE_SCHEMA_VERSION };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(withVersion));
    const now = Date.now();
    if (now - lastBackupWriteMs > 15000) {
      lastBackupWriteMs = now;
      writeLocalBackup(withVersion);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSaveState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

export function hasSavedGame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SAVE_KEY) !== null || readLocalBackup() !== null;
  } catch {
    return false;
  }
}
