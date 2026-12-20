import { CRAYFISH_BAITS, CRAYFISH_BAIT_BY_ID, CRAYFISH_TRAPS, CRAYFISH_TRAP_BY_ID } from './data/catalog';
import type {
  ActiveCrayfishTrap,
  CaughtCrayfish,
  CrayfishBaitItem,
  CrayfishTrapItem,
  PlayerSaveState,
  WaterBody,
} from './types';

export interface CrayfishSpeciesSpec {
  variant: CaughtCrayfish['variant'];
  name: string;
  minWeightG: number;
  maxWeightG: number;
  minLenCm: number;
  maxLenCm: number;
  pricePerKg: number;
  weight: number;
  trophyOnly?: boolean;
}

export const CRAYFISH_SPECIES: CrayfishSpeciesSpec[] = [
  {
    variant: 'narrow',
    name: 'Речной узкопалый рак',
    minWeightG: 70,
    maxWeightG: 210,
    minLenCm: 10,
    maxLenCm: 16,
    pricePerKg: 1450,
    weight: 60,
  },
  {
    variant: 'broad',
    name: 'Озёрный широкопалый рак',
    minWeightG: 120,
    maxWeightG: 320,
    minLenCm: 12,
    maxLenCm: 19,
    pricePerKg: 2100,
    weight: 28,
  },
  {
    variant: 'trophy_volga',
    name: 'Трофейный волжский рак',
    minWeightG: 220,
    maxWeightG: 480,
    minLenCm: 16,
    maxLenCm: 24,
    pricePerKg: 2850,
    weight: 9,
    trophyOnly: true,
  },
  {
    variant: 'blue_pearl',
    name: 'Голубой жемчужный рак',
    minWeightG: 160,
    maxWeightG: 390,
    minLenCm: 14,
    maxLenCm: 21,
    pricePerKg: 5400,
    weight: 3,
    trophyOnly: true,
  },
];

export function getBestOwnedCrayfishTrap(save: PlayerSaveState): CrayfishTrapItem | null {
  const owned = new Set(save.ownedCrayfishTrapIds ?? []);
  if (owned.size === 0) return null;

  if (save.equippedCrayfishTrapId && owned.has(save.equippedCrayfishTrapId)) {
    const eq = CRAYFISH_TRAP_BY_ID[save.equippedCrayfishTrapId];
    if (eq) return eq;
  }

  let best: CrayfishTrapItem | null = null;
  for (const id of owned) {
    const item = CRAYFISH_TRAP_BY_ID[id];
    if (!item) continue;
    if (!best || item.maxTraps > best.maxTraps || item.speedMult > best.speedMult) {
      best = item;
    }
  }
  return best;
}

export function getOwnedCrayfishTrapCapacity(save: PlayerSaveState): number {
  return getBestOwnedCrayfishTrap(save)?.maxTraps ?? 0;
}

export function getOwnedCrayfishBaits(
  save: PlayerSaveState,
): Array<{ item: CrayfishBaitItem; count: number }> {
  const inv = save.crayfishBaitInventory ?? {};
  return CRAYFISH_BAITS.filter((b) => (inv[b.id] ?? 0) > 0).map((item) => ({
    item,
    count: inv[item.id] ?? 0,
  }));
}

export function computeCrayfishTrapWaitSec(
  trap: CrayfishTrapItem,
  bait: CrayfishBaitItem,
  rng: () => number = Math.random,
): number {
  const base = 18 + rng() * 14;
  const eff = base / (Math.max(0.7, trap.speedMult) * Math.max(0.7, bait.attractMult));
  return Math.max(8, Math.round(eff * 10) / 10);
}

export function rollCrayfishCatch(
  trapId: string,
  baitId: string,
  water: WaterBody,
  dayNumber: number,
  rng: () => number = Math.random,
): CaughtCrayfish {
  const trap = CRAYFISH_TRAP_BY_ID[trapId] ?? CRAYFISH_TRAPS[0];
  const bait = CRAYFISH_BAIT_BY_ID[baitId] ?? CRAYFISH_BAITS[0];

  const trophyBoost =
    trap.trophyChanceBonus +
    bait.trophyBonus +
    (water.currentStrength >= 0.25 && water.currentStrength <= 0.7 ? 0.08 : 0) +
    (water.id === 'volga_ilmen' || water.id === 'caspian_delta' ? 0.14 : 0);

  const weights = CRAYFISH_SPECIES.map((s) =>
    s.trophyOnly ? s.weight * (1 + trophyBoost * 2.2) : s.weight,
  );
  const sum = weights.reduce((a, b) => a + b, 0);
  let pick = rng() * sum;
  let chosen = CRAYFISH_SPECIES[0];
  for (let i = 0; i < CRAYFISH_SPECIES.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      chosen = CRAYFISH_SPECIES[i];
      break;
    }
  }

  // Catch 1–3 crayfish per trap lift (more with higher-tier traps & baits)
  const countRoll = rng() * bait.attractMult;
  const count = Math.min(4, Math.max(1, Math.round(1 + countRoll * (trap.maxTraps >= 3 ? 1.1 : 0.65))));

  let totalWeightG = 0;
  let maxLenCm = chosen.minLenCm;
  for (let i = 0; i < count; i++) {
    const t = Math.pow(rng(), 0.9 - Math.min(0.35, trap.weightBonus));
    const wg = Math.round(
      (chosen.minWeightG + t * (chosen.maxWeightG - chosen.minWeightG)) * (1 + trap.weightBonus * 0.45),
    );
    totalWeightG += wg;
    const len = Math.round(chosen.minLenCm + t * (chosen.maxLenCm - chosen.minLenCm));
    if (len > maxLenCm) maxLenCm = len;
  }

  const weightKg = Math.round((totalWeightG / 1000) * 1000) / 1000;
  const marketPrice = Math.max(85, Math.round((weightKg * chosen.pricePerKg) / 5) * 5);

  return {
    uid: `cf_${Date.now()}_${Math.floor(rng() * 99999)}`,
    speciesName: chosen.name,
    variant: chosen.variant,
    weightKg,
    lengthCm: maxLenCm,
    count,
    waterId: water.id,
    waterName: water.name,
    caughtAt: `День ${dayNumber}`,
    marketPrice,
  };
}

export function stepCrayfishTraps(
  traps: ActiveCrayfishTrap[],
  dt: number,
): { nextTraps: ActiveCrayfishTrap[]; readyIds: string[] } {
  const clampedDt = Math.min(0.5, Math.max(0, dt));
  const readyIds: string[] = [];
  const nextTraps = traps.map((tr) => {
    if (tr.status !== 'soaking') return tr;
    const nextTimer = tr.timerSec - clampedDt;
    if (nextTimer <= 0) {
      readyIds.push(tr.id);
      return { ...tr, status: 'ready' as const, timerSec: 0 };
    }
    return { ...tr, timerSec: nextTimer };
  });
  return { nextTraps, readyIds };
}
