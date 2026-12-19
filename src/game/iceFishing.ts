import { BAITS, ICE_GEAR_BY_ID } from './data/catalog';
import { FISH_BY_ID } from './data/fishCatalog';
import type {
  ActiveTipUp,
  BaitItem,
  FishSpecies,
  IceGearItem,
  PlayerSaveState,
  Season,
  WaterBody,
} from './types';

export interface IceGearBonuses {
  auger: IceGearItem | null;
  suit: IceGearItem | null;
  tent: IceGearItem | null;
  tipUp: IceGearItem | null;
  maxIceThicknessCm: number;
  drillSpeedMult: number;
  warmthProtection: number; // 0..0.88
  warmthRegenBonus: number;
  tipUpCapacity: number;
  tipUpBiteSpeedPct: number;
}

export function isIceFishingAvailable(water: WaterBody, season: Season): boolean {
  if (!water.iceFishing?.enabled) return false;
  if (water.iceFishing.alwaysFrozen) return true;
  return season === 'winter';
}

export function getIceThicknessCm(water: WaterBody, season: Season): number {
  if (!isIceFishingAvailable(water, season)) return 0;
  const base = water.iceFishing?.iceThicknessCm ?? 28;
  // Slightly thicker ice in winter even on always-frozen northern waters
  if (water.iceFishing?.alwaysFrozen && season === 'winter') {
    return Math.round(base * 1.12);
  }
  return base;
}

export function getIceGearBonuses(save: PlayerSaveState): IceGearBonuses {
  const eq = save.equippedIceGear ?? {};
  const owned = new Set(save.ownedIceGearIds ?? []);

  const pickOwned = (id: string | undefined): IceGearItem | null => {
    if (!id || !owned.has(id)) return null;
    return ICE_GEAR_BY_ID[id] ?? null;
  };

  const auger = pickOwned(eq.augerId);
  const suit = pickOwned(eq.suitId);
  const tent = pickOwned(eq.tentId);
  const tipUp = pickOwned(eq.tipUpId);

  const warmthProtection = Math.min(
    0.88,
    (suit?.warmthProtection ?? 0) + (tent?.warmthProtection ?? 0),
  );

  return {
    auger,
    suit,
    tent,
    tipUp,
    maxIceThicknessCm: auger?.maxIceThicknessCm ?? 0,
    drillSpeedMult: auger?.drillSpeedMult ?? 1.0,
    warmthProtection,
    warmthRegenBonus: tent?.warmthRegenBonus ?? 0,
    tipUpCapacity: tipUp?.tipUpCount ?? 0,
    tipUpBiteSpeedPct: tipUp?.tipUpBiteSpeedPct ?? 0,
  };
}

export function getOwnedTipUpCapacity(save: PlayerSaveState): number {
  const bonuses = getIceGearBonuses(save);
  if (bonuses.tipUpCapacity > 0) return bonuses.tipUpCapacity;
  // Fallback: pick best owned tip-up kit even if not yet explicitly equipped
  const owned = new Set(save.ownedIceGearIds ?? []);
  let best = 0;
  for (const id of owned) {
    const item = ICE_GEAR_BY_ID[id];
    if (item?.slot === 'tipup' && (item.tipUpCount ?? 0) > best) {
      best = item.tipUpCount ?? 0;
    }
  }
  return best;
}

export function getTipUpBiteSpeedBonus(save: PlayerSaveState): number {
  const bonuses = getIceGearBonuses(save);
  if (bonuses.tipUp) return bonuses.tipUpBiteSpeedPct;
  const owned = new Set(save.ownedIceGearIds ?? []);
  let best = 0;
  for (const id of owned) {
    const item = ICE_GEAR_BY_ID[id];
    if (item?.slot === 'tipup' && (item.tipUpBiteSpeedPct ?? 0) > best) {
      best = item.tipUpBiteSpeedPct ?? 0;
    }
  }
  return best;
}

export function getOwnedLiveBaits(save: PlayerSaveState): Array<{ item: BaitItem; count: number }> {
  const inv = save.baitInventory ?? {};
  return BAITS.filter((b) => b.isLiveBait && (inv[b.id] ?? 0) > 0).map((item) => ({
    item,
    count: inv[item.id] ?? 0,
  }));
}

export function canDrillIceHole(
  save: PlayerSaveState,
  water: WaterBody,
  season: Season,
): { allowed: boolean; thicknessCm: number; reason?: string } {
  if (!isIceFishingAvailable(water, season)) {
    return {
      allowed: false,
      thicknessCm: 0,
      reason: 'Сейчас на этом водоёме открытая вода — лёд ещё не встал.',
    };
  }
  const thicknessCm = getIceThicknessCm(water, season);
  const bonuses = getIceGearBonuses(save);
  if (!bonuses.auger) {
    return {
      allowed: false,
      thicknessCm,
      reason: 'Для бурения лунки купите ледобур в Магазине → «Зимняя ловля».',
    };
  }
  if (thicknessCm > bonuses.maxIceThicknessCm) {
    return {
      allowed: false,
      thicknessCm,
      reason: `Толщина льда ${thicknessCm} см! Ваш бур рассчитан до ${bonuses.maxIceThicknessCm} см — нужен бур мощнее.`,
    };
  }
  return { allowed: true, thicknessCm };
}

export function computeHoleDrillTimeSec(
  save: PlayerSaveState,
  water: WaterBody,
  season: Season,
): number {
  const thicknessCm = getIceThicknessCm(water, season);
  const bonuses = getIceGearBonuses(save);
  const raw = 2.6 + (thicknessCm / 32) * 2.2;
  return Math.max(1.4, Math.round((raw / Math.max(0.8, bonuses.drillSpeedMult)) * 10) / 10);
}

export interface ManualDrillStepResult {
  nextProgress: number; // 0..1
  depthCm: number;
  thicknessCm: number;
  completed: boolean;
  delta: number;
}

/**
 * Pure real-time manual ice-hole drilling step.
 * Progress NEVER advances unless the user is actively holding the drill button or turning the crank wheel.
 */
export function stepManualDrilling(
  currentProgress: number,
  dt: number,
  save: PlayerSaveState,
  water: WaterBody,
  season: Season,
  isHolding: boolean,
  crankRadiansDelta = 0,
): ManualDrillStepResult {
  const thicknessCm = Math.max(1, getIceThicknessCm(water, season));
  const clampedCur = Math.max(0, Math.min(1, currentProgress));
  if (clampedCur >= 1) {
    return { nextProgress: 1, depthCm: thicknessCm, thicknessCm, completed: true, delta: 0 };
  }

  const bonuses = getIceGearBonuses(save);
  const speedMult = Math.max(0.8, bonuses.drillSpeedMult);
  const holdTimeSec = Math.max(1.4, (2.6 + (thicknessCm / 32) * 2.2) / speedMult);

  let delta = 0;
  if (isHolding && dt > 0) {
    delta += Math.min(0.2, dt) / holdTimeSec;
  }
  if (crankRadiansDelta > 0) {
    // ~5 full hand rotations (31.4 rad) drills a standard 30 cm hole with basic auger
    const radPerFullHole = Math.max(10, (12 + thicknessCm * 0.65) / speedMult);
    delta += Math.min(2.5, crankRadiansDelta) / radPerFullHole;
  }

  const nextProgress = Math.min(1, clampedCur + delta);
  const depthCm = Math.min(thicknessCm, Math.round(nextProgress * thicknessCm));
  return {
    nextProgress,
    depthCm,
    thicknessCm,
    completed: nextProgress >= 1,
    delta: nextProgress - clampedCur,
  };
}

export function computeTipUpBiteTimeSec(
  liveBaitId: string,
  biteSpeedPct = 0,
  rng: () => number = Math.random,
): number {
  const baseMin =
    liveBaitId === 'live_gudgeon' ? 9 : liveBaitId === 'live_roach' ? 10 : liveBaitId === 'live_perch' ? 11 : 12;
  const baseSpan = 12;
  const raw = baseMin + rng() * baseSpan;
  const factor = 1 / (1 + Math.max(0, biteSpeedPct) / 100);
  return Math.max(5.5, Math.round(raw * factor * 10) / 10);
}

export interface TipUpHookedCatch {
  species: FishSpecies;
  weightKg: number;
  lengthCm: number;
  trophyRank: 'common' | 'large' | 'trophy' | 'legendary';
}

export function pickPredatorForTipUp(
  water: WaterBody,
  liveBaitId: string,
  rng: () => number = Math.random,
): TipUpHookedCatch {
  const candidates = water.speciesIds
    .map((id) => FISH_BY_ID[id])
    .filter((f): f is FishSpecies => Boolean(f && f.predator));

  const preferred = candidates.filter((f) => f.preferredBaits.includes(liveBaitId));
  const pool =
    preferred.length > 0
      ? preferred
      : candidates.length > 0
        ? candidates
        : [FISH_BY_ID.pike ?? FISH_BY_ID.perch];

  // Slight weighting favoring classic tip-up predators (pike, zander, burbot)
  const weights = pool.map((sp) => {
    let w = sp.isRareSpecial ? 0.12 : 1.0;
    if (sp.id === 'pike') w *= 1.8;
    if (sp.id === 'zander' || sp.id === 'burbot') w *= 1.35;
    if (sp.preferredBaits.includes(liveBaitId)) w *= 1.45;
    return w;
  });

  const totalW = weights.reduce((a, b) => a + b, 0);
  let pick = rng() * totalW;
  let species = pool[0];
  for (let i = 0; i < pool.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      species = pool[i];
      break;
    }
  }

  // Tip-ups with live bait tend to catch solid-to-trophy predators
  const roll = Math.pow(rng(), 0.72);
  const weightKg = Math.max(
    species.minWeightKg,
    Math.round((species.avgWeightKg + roll * (species.maxWeightKg * 0.86 - species.avgWeightKg)) * 100) / 100,
  );
  const lengthCm = Math.round(species.lengthCoeff * Math.pow(weightKg, species.lengthExp));
  const trophyRank: TipUpHookedCatch['trophyRank'] =
    weightKg >= species.maxWeightKg * 0.84
      ? 'legendary'
      : weightKg >= species.trophyWeightKg
        ? 'trophy'
        : weightKg >= species.avgWeightKg * 1.45
          ? 'large'
          : 'common';

  return { species, weightKg, lengthCm, trophyRank };
}

export function stepTipUps(
  tipUps: ActiveTipUp[],
  dt: number,
  water: WaterBody,
  rng: () => number = Math.random,
): { nextTipUps: ActiveTipUp[]; triggeredIds: string[] } {
  const clampedDt = Math.min(0.5, Math.max(0, dt));
  const triggeredIds: string[] = [];
  const nextTipUps = tipUps.map((tu) => {
    if (tu.status !== 'armed') return tu;
    const nextTimer = tu.biteTimerSec - clampedDt;
    if (nextTimer <= 0) {
      const catchInfo = pickPredatorForTipUp(water, tu.liveBaitId, rng);
      triggeredIds.push(tu.id);
      return {
        ...tu,
        status: 'flag_up' as const,
        biteTimerSec: 0,
        hookedSpeciesId: catchInfo.species.id,
        hookedWeightKg: catchInfo.weightKg,
        hookedLengthCm: catchInfo.lengthCm,
        hookedTrophyRank: catchInfo.trophyRank,
      };
    }
    return { ...tu, biteTimerSec: nextTimer };
  });
  return { nextTipUps, triggeredIds };
}

export function stepWarmthLevel(
  currentWarmth: number,
  dt: number,
  save: PlayerSaveState,
  isOnIce: boolean,
  insideTent: boolean,
): number {
  const clampedDt = Math.min(0.25, Math.max(0.001, dt));
  const bonuses = getIceGearBonuses(save);

  if (!isOnIce) {
    return Math.min(100, currentWarmth + clampedDt * 18);
  }
  if (insideTent && bonuses.warmthRegenBonus > 0) {
    return Math.min(100, currentWarmth + clampedDt * bonuses.warmthRegenBonus);
  }

  // Base cold drain outdoors on ice (~1.15/sec without suit, much slower with thermal gear)
  const baseDrain = 1.15;
  const effectiveDrain = baseDrain * (1 - bonuses.warmthProtection);
  return Math.max(0, currentWarmth - clampedDt * effectiveDrain);
}

export function getIceJigHint(baitId: string): string {
  if (baitId === 'ice_mormyshka' || baitId === 'bloodworm' || baitId === 'ice_gammarus') {
    return 'Плавная игра мормышкой у дна привлекает плотву, окуня и леща.';
  }
  if (baitId === 'ice_balancer' || baitId === 'ice_spoon' || baitId === 'rattlin') {
    return 'Резкие взмахи и паузы провоцируют атаку щуки, судака и гольца.';
  }
  if (baitId.startsWith('live_')) {
    return 'Живца лучше ставить на жерлицы — ждите срабатывания красного флажка!';
  }
  return 'Пошевеливайте приманку в лунке, чтобы привлечь рыбу.';
}
