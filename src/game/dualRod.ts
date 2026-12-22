import { FISH_BY_ID } from './data/fishCatalog';
import { ROD_BY_ID } from './data/catalog';
import { evaluateDepthAtPoint } from './echoSounder';
import { selectHookedFish } from './fishingEngine';
import type {
  ActiveGroundbaitEffect,
  EquippedSetup,
  PlayerSaveState,
  WaterBody,
  WeatherState,
} from './types';

export interface SecondaryRodState {
  deployed: boolean;
  rodId: string;
  reelId: string;
  lineId: string;
  baitId: string;
  distanceM: number;
  depthM: number;
  castX: number;
  castZ: number;
  phase: 'idle' | 'waiting' | 'biting';
  biteCountdownSec: number;
  biteWindowSec: number;
  bellRingTimerSec: number;
  bellRingCount: number;
  hookedSpeciesId?: string;
  hookedWeightKg?: number;
  hookedLengthCm?: number;
  hookedTrophyRank?: 'common' | 'large' | 'trophy' | 'legendary';
}

export function createIdleSecondaryRod(): SecondaryRodState {
  return {
    deployed: false,
    rodId: 'rod_feeder_start',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'worm',
    distanceM: 18,
    depthM: 3.0,
    castX: 4.5,
    castZ: -18,
    phase: 'idle',
    biteCountdownSec: 0,
    biteWindowSec: 0,
    bellRingTimerSec: 0,
    bellRingCount: 0,
  };
}

export function pickSecondaryFeederRodId(save: PlayerSaveState): string {
  const owned = save.ownedRodIds ?? [];
  const feeders = owned
    .map((id) => ROD_BY_ID[id])
    .filter((r): r is NonNullable<typeof r> => Boolean(r && r.rigType === 'feeder'))
    .sort((a, b) => b.maxLoadKg - a.maxLoadKg);
  if (feeders.length > 0) return feeders[0].id;
  return save.equipped.rodId;
}

export function pickSecondaryBottomBaitId(save: PlayerSaveState): string {
  const preferredOrder = ['nightcrawler', 'worm', 'mussel', 'boilie', 'corn', 'bloodworm', 'maggot', 'bread', 'dough'];
  for (const id of preferredOrder) {
    if ((save.baitInventory[id] ?? 0) > 0) return id;
  }
  return save.equipped.baitId;
}

export function deploySecondaryFeeder(
  save: PlayerSaveState,
  water: WaterBody,
  rng: () => number = Math.random,
  distanceM = 19,
): SecondaryRodState {
  const rodId = pickSecondaryFeederRodId(save);
  const baitId = pickSecondaryBottomBaitId(save);
  const castX = 5.2 + (rng() - 0.5) * 3.0;
  const castZ = -Math.max(11, Math.min(28, distanceM));
  const baseDepth = Math.min(water.maxDepthM * 0.72, Math.max(1.8, Math.abs(castZ) * 0.22));
  const depthM = Math.max(1.2, evaluateDepthAtPoint(water, castX, castZ, baseDepth).depthM);
  const biteCountdownSec = 8 + rng() * 8;

  return {
    deployed: true,
    rodId,
    reelId: save.equipped.reelId,
    lineId: save.equipped.lineId,
    baitId,
    distanceM: Math.round(Math.hypot(castX, castZ) * 10) / 10,
    depthM: Math.round(depthM * 10) / 10,
    castX,
    castZ,
    phase: 'waiting',
    biteCountdownSec,
    biteWindowSec: 0,
    bellRingTimerSec: 0,
    bellRingCount: 0,
  };
}

function pickFallbackBottomFish(
  water: WaterBody,
  rng: () => number,
): {
  speciesId: string;
  weightKg: number;
  lengthCm: number;
  trophyRank: 'common' | 'large' | 'trophy';
} | null {
  const candidates = water.speciesIds
    .map((id) => FISH_BY_ID[id])
    .filter((s): s is NonNullable<typeof s> => Boolean(s && !s.isRareSpecial))
    .sort((a, b) => (b.feedingLayer === 'bottom' ? 1 : 0) - (a.feedingLayer === 'bottom' ? 1 : 0));
  if (candidates.length === 0) return null;
  const bottomPool = candidates.filter((s) => s.feedingLayer === 'bottom');
  const pool = bottomPool.length > 0 ? bottomPool : candidates;
  const sp = pool[Math.floor(rng() * pool.length)] ?? pool[0];
  const frac = rng();
  const weightKg =
    Math.round((sp.minWeightKg + (sp.avgWeightKg - sp.minWeightKg) * (0.35 + frac * 1.15)) * 100) / 100;
  const clampedW = Math.min(sp.maxWeightKg, Math.max(sp.minWeightKg, weightKg));
  const lengthCm = Math.round(22 + Math.pow(clampedW, 0.36) * 28);
  const trophyRank: 'common' | 'large' | 'trophy' =
    clampedW >= sp.trophyWeightKg ? 'trophy' : clampedW >= sp.avgWeightKg * 1.35 ? 'large' : 'common';
  return { speciesId: sp.id, weightKg: clampedW, lengthCm, trophyRank };
}

export function stepSecondaryRod(
  rod: SecondaryRodState,
  dt: number,
  water: WaterBody,
  weather: WeatherState,
  activeGroundbait: ActiveGroundbaitEffect | null,
  rng: () => number = Math.random,
): {
  next: SecondaryRodState;
  ringBell: boolean;
  biteStarted: boolean;
  missed: boolean;
} {
  if (!rod.deployed || rod.phase === 'idle') {
    return { next: rod, ringBell: false, biteStarted: false, missed: false };
  }

  const next: SecondaryRodState = { ...rod };
  let ringBell = false;
  let biteStarted = false;
  let missed = false;

  if (next.phase === 'waiting') {
    next.biteCountdownSec -= dt;
    if (next.biteCountdownSec <= 0) {
      const setup: EquippedSetup = {
        rodId: next.rodId,
        reelId: next.reelId,
        lineId: next.lineId,
        baitId: next.baitId,
      };
      const picked = selectHookedFish(
        water,
        weather,
        setup,
        activeGroundbait,
        next.depthM,
        rng,
        'steady',
        next.depthM,
        1.25,
        water.currentStrength,
      );
      if (picked) {
        next.phase = 'biting';
        next.biteWindowSec = 14.0;
        next.bellRingTimerSec = 1.35;
        next.bellRingCount = 1;
        next.hookedSpeciesId = picked.species.id;
        next.hookedWeightKg = picked.weightKg;
        next.hookedLengthCm = picked.lengthCm;
        next.hookedTrophyRank = picked.trophyRank;
        ringBell = true;
        biteStarted = true;
      } else {
        const fb = pickFallbackBottomFish(water, rng);
        if (fb) {
          next.phase = 'biting';
          next.biteWindowSec = 14.0;
          next.bellRingTimerSec = 1.35;
          next.bellRingCount = 1;
          next.hookedSpeciesId = fb.speciesId;
          next.hookedWeightKg = fb.weightKg;
          next.hookedLengthCm = fb.lengthCm;
          next.hookedTrophyRank = fb.trophyRank;
          ringBell = true;
          biteStarted = true;
        } else {
          next.biteCountdownSec = 6 + rng() * 6;
        }
      }
    }
  } else if (next.phase === 'biting') {
    next.biteWindowSec -= dt;
    next.bellRingTimerSec -= dt;
    if (next.bellRingTimerSec <= 0) {
      next.bellRingTimerSec = 1.35;
      next.bellRingCount += 1;
      ringBell = true;
    }
    if (next.biteWindowSec <= 0) {
      next.phase = 'waiting';
      next.biteCountdownSec = 9 + rng() * 9;
      next.hookedSpeciesId = undefined;
      next.hookedWeightKg = undefined;
      next.hookedLengthCm = undefined;
      next.hookedTrophyRank = undefined;
      missed = true;
    }
  }

  return { next, ringBell, biteStarted, missed };
}

export function describeSecondaryBite(rod: SecondaryRodState): string {
  if (!rod.hookedSpeciesId) return 'Поклёвка на донке!';
  const sp = FISH_BY_ID[rod.hookedSpeciesId];
  return sp ? `Колокольчик! (${sp.name})` : 'Колокольчик звенит!';
}
