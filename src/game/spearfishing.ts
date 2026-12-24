import { FISH_BY_ID } from './data/fishCatalog';
import { SPEARFISHING_GEAR_BY_ID, SPEARFISHING_UNLOCK_LEVEL } from './data/catalog';
import { calculateFishMarketPrice, classifyTrophyRank, computeFishLengthCm } from './fishingEngine';
import type { CaughtFish, FishSpecies, PlayerSaveState, SpearfishingGearItem, WaterBody } from './types';

export interface SpearfishingTargetSpec {
  id: string;
  speciesId: string;
  name: string;
  weightKg: number;
  lengthCm: number;
  color: number;
  bellyColor: number;
  finColor?: number;
  bodyShape?: FishSpecies['bodyShape'];
  pattern?: FishSpecies['pattern'];
  hasBarbels?: boolean;
  hasAdiposeFin?: boolean;
  predator?: boolean;
  sizeScale: number;
  speed: number;
  depthM: number;
}

export interface SpearfishingGearBonuses {
  gun: SpearfishingGearItem | null;
  wetsuit: SpearfishingGearItem | null;
  maskFins: SpearfishingGearItem | null;
  flashlight: SpearfishingGearItem | null;
  hasAnyGunOrBundle: boolean;
  oxygenBonusPct: number;
  swimSpeedMult: number;
  visibilityBoost: number;
  harpoonSpeedMult: number;
  harpoonHitRadiusBonus: number;
}

export function getSpearfishingGearBonuses(save: PlayerSaveState): SpearfishingGearBonuses {
  const eq = save.equippedSpearfishingGear ?? {};
  const owned = new Set(save.ownedSpearfishingGearIds ?? []);

  const pickOwned = (id: string | undefined): SpearfishingGearItem | null => {
    if (!id || !owned.has(id)) return null;
    return SPEARFISHING_GEAR_BY_ID[id] ?? null;
  };

  const gun = pickOwned(eq.gunId);
  const wetsuit = pickOwned(eq.wetsuitId);
  const maskFins = pickOwned(eq.maskFinsId);
  const flashlight = pickOwned(eq.flashlightId);

  const hasAnyGunOrBundle =
    Boolean(save.spearfishingGearOwned) ||
    Boolean(gun) ||
    (save.ownedSpearfishingGearIds ?? []).some((id) => SPEARFISHING_GEAR_BY_ID[id]?.slot === 'gun');

  return {
    gun,
    wetsuit,
    maskFins,
    flashlight,
    hasAnyGunOrBundle,
    oxygenBonusPct: wetsuit?.oxygenBonusPct ?? 0,
    swimSpeedMult: 1.0 + (maskFins?.swimSpeedMult ?? 0),
    visibilityBoost: (maskFins?.visibilityBoost ?? 0) + (flashlight?.visibilityBoost ?? 0),
    harpoonSpeedMult: gun?.harpoonSpeedMult ?? 1.0,
    harpoonHitRadiusBonus: gun?.harpoonHitRadius ?? 0,
  };
}

export function canAccessSpearfishing(save: PlayerSaveState): {
  allowed: boolean;
  reason?: string;
} {
  if (save.level < SPEARFISHING_UNLOCK_LEVEL) {
    return {
      allowed: false,
      reason: `Подводная охота открывается с ${SPEARFISHING_UNLOCK_LEVEL}-го уровня (сейчас ${save.level}).`,
    };
  }
  const bonuses = getSpearfishingGearBonuses(save);
  if (!bonuses.hasAnyGunOrBundle) {
    return {
      allowed: false,
      reason: 'Купите комплект или подводное ружьё в Магазине → «Подводная охота».',
    };
  }
  return { allowed: true };
}

export function stepOxygenLevel(
  currentOxygen: number,
  dt: number,
  isSubmerged: boolean,
  swimmingFast: boolean,
  oxygenBonusPct = 0,
): number {
  const clampedDt = Math.min(0.25, Math.max(0.001, dt));
  if (!isSubmerged) {
    return Math.min(100, currentOxygen + clampedDt * 24);
  }
  const capacityMult = 1 + Math.max(0, oxygenBonusPct) / 100;
  const drainRate = (swimmingFast ? 5.6 : 3.2) / capacityMult;
  return Math.max(0, currentOxygen - clampedDt * drainRate);
}

export function pickSpearfishingTargets(
  water: WaterBody,
  count = 10,
  rng: () => number = Math.random,
): SpearfishingTargetSpec[] {
  const eligibleSpecies: FishSpecies[] = water.speciesIds
    .map((id) => FISH_BY_ID[id])
    .filter((s): s is FishSpecies => Boolean(s) && s.maxWeightKg >= 0.9);
  const pool = eligibleSpecies.length > 0 ? eligibleSpecies : [FISH_BY_ID['pike'], FISH_BY_ID['perch']].filter(Boolean);

  const targets: SpearfishingTargetSpec[] = [];
  for (let i = 0; i < count; i++) {
    const sp = pool[Math.floor(rng() * pool.length)];
    const w = Math.round((sp.minWeightKg + (sp.avgWeightKg * 1.45 - sp.minWeightKg) * (0.25 + rng() * 0.85)) * 100) / 100;
    const clampedW = Math.min(sp.maxWeightKg, Math.max(sp.minWeightKg, w));
    const len = computeFishLengthCm(sp, clampedW);
    const backHex = parseInt(sp.backColor.replace('#', ''), 16) || 0x456b58;
    const bellyHex = parseInt(sp.bellyColor.replace('#', ''), 16) || 0xd4d9d2;
    const finHex = parseInt(sp.finColor.replace('#', ''), 16) || 0x6f7c6e;
    const sizeScale = Math.max(0.55, Math.min(2.1, 0.55 + Math.pow(clampedW, 0.35) * 0.42));

    targets.push({
      id: `sf_${i}_${sp.id}`,
      speciesId: sp.id,
      name: sp.name,
      weightKg: clampedW,
      lengthCm: len,
      color: backHex,
      bellyColor: bellyHex,
      finColor: finHex,
      bodyShape: sp.bodyShape,
      pattern: sp.pattern,
      hasBarbels: sp.hasBarbels,
      hasAdiposeFin: sp.hasAdiposeFin,
      predator: sp.predator,
      sizeScale,
      speed: 1.4 + rng() * 2.1,
      depthM: 1.2 + rng() * Math.min(6.0, Math.max(2.2, water.maxDepthM * 0.7)),
    });
  }
  return targets;
}

export function createSpearfishingCatch(
  target: SpearfishingTargetSpec,
  water: WaterBody,
  dayNumber: number,
  previousRecordKg: number,
): CaughtFish {
  const sp = FISH_BY_ID[target.speciesId];
  const rank = sp ? classifyTrophyRank(sp, target.weightKg) : 'common';
  const basePrice = sp ? calculateFishMarketPrice(sp, target.weightKg) : Math.round(target.weightKg * 180);
  const xpEarned = sp ? Math.round(sp.baseXp * (0.85 + Math.min(1.8, target.weightKg / Math.max(0.5, sp.avgWeightKg)) * 0.4)) : 45;

  return {
    uid: `sf_catch_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    speciesId: target.speciesId,
    speciesName: target.name,
    weightKg: target.weightKg,
    lengthCm: target.lengthCm,
    waterId: water.id,
    waterName: water.name,
    caughtAt: `День ${dayNumber} (ПО)`,
    trophyRank: rank,
    marketPrice: Math.round(basePrice * 0.92),
    xpEarned,
    isNewRecord: target.weightKg > previousRecordKg,
  };
}
