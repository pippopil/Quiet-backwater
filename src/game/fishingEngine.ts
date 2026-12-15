import { ARTIFACT_BY_ID, ARTIFACT_CATALOG } from './data/artifacts';
import {
  BAIT_BY_ID,
  INGREDIENT_BY_ID,
  LINE_BY_ID,
  REEL_BY_ID,
  ROD_BY_ID,
  VEHICLE_BY_ID,
} from './data/catalog';
import { FISH_BY_ID } from './data/fishCatalog';
import { WATER_BY_ID } from './data/waters';
import type {
  ActiveFightState,
  ActiveGroundbaitEffect,
  ArtifactSpec,
  CaughtArtifact,
  CaughtFish,
  EquippedSetup,
  FishSpecies,
  GroundbaitBatch,
  PlayerSaveState,
  RigType,
  Season,
  TimeOfDay,
  VehicleClass,
  WaterBody,
  WeatherCondition,
  WeatherState,
} from './types';

export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const TIMES_OF_DAY: TimeOfDay[] = ['dawn', 'day', 'dusk', 'night'];

export const SEASON_LABELS: Record<Season, string> = {
  spring: 'Весна',
  summer: 'Лето',
  autumn: 'Осень',
  winter: 'Зима',
};

export const WEATHER_LABELS: Record<WeatherCondition, string> = {
  clear: 'Ясно',
  partly_cloudy: 'Облачно с проясн.',
  overcast: 'Пасмурно',
  rain: 'Дождь',
  storm: 'Гроза',
  fog: 'Туман',
};

export const TIME_LABELS: Record<TimeOfDay, string> = {
  dawn: 'Рассвет',
  day: 'День',
  dusk: 'Закат',
  night: 'Ночь',
};

export const RIG_LABELS = {
  float: 'Поплавок',
  feeder: 'Фидер / Донка',
  spinning: 'Спиннинг',
} as const;

export const VEHICLE_RANK: Record<VehicleClass, number> = {
  sedan: 1,
  offroad: 2,
  swamp_buggy: 3,
  hovercraft: 4,
};

export function canVehicleAccessWater(vehicle: VehicleClass, water: WaterBody): boolean {
  const spec = VEHICLE_BY_ID[vehicle];
  if (!spec) return false;
  return spec.allowedTerrains.includes(water.roadTerrain) || VEHICLE_RANK[vehicle] >= VEHICLE_RANK[water.requiredVehicle];
}

export function calculateLevelFromXp(xp: number): { level: number; currentXp: number; nextLevelXp: number } {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  let needed = 220;
  while (remaining >= needed && level < 50) {
    remaining -= needed;
    level += 1;
    needed = Math.round(220 * Math.pow(1.42, level - 1));
  }
  return { level, currentXp: remaining, nextLevelXp: needed };
}

export function generateWeather(
  dayNumber: number,
  season: Season,
  timeOfDay: TimeOfDay = 'dawn',
  rng: () => number = Math.random,
): WeatherState {
  const seasonConditions: Record<Season, WeatherCondition[]> = {
    spring: ['partly_cloudy', 'clear', 'rain', 'overcast', 'fog'],
    summer: ['clear', 'partly_cloudy', 'storm', 'fog', 'rain'],
    autumn: ['overcast', 'rain', 'partly_cloudy', 'fog', 'storm'],
    winter: ['overcast', 'clear', 'partly_cloudy', 'fog'],
  };
  const choices = seasonConditions[season];
  const condition = choices[Math.floor(rng() * choices.length) % choices.length];

  const baseTempBySeason: Record<Season, [number, number]> = {
    spring: [7, 16],
    summer: [18, 29],
    autumn: [4, 13],
    winter: [-11, -1],
  };
  const [minT, maxT] = baseTempBySeason[season];
  const timeTempOffset: Record<TimeOfDay, number> = {
    dawn: -3,
    day: 3,
    dusk: 0,
    night: -5,
  };
  const temperatureC = Math.round(minT + rng() * (maxT - minT) + timeTempOffset[timeOfDay]);
  const waterTempC = Math.max(1, Math.round(temperatureC * 0.65 + (season === 'summer' ? 6 : season === 'winter' ? 2 : 4)));

  // Pressure correlates with weather realistically (low pressure in storm/rain, high in clear)
  let pressureBase = 755;
  let pressureTrend: WeatherState['pressureTrend'] = 'steady';
  if (condition === 'storm') {
    pressureBase = 738 + Math.round(rng() * 8);
    pressureTrend = 'falling';
  } else if (condition === 'rain') {
    pressureBase = 742 + Math.round(rng() * 9);
    pressureTrend = rng() < 0.65 ? 'falling' : 'steady';
  } else if (condition === 'clear') {
    pressureBase = 758 + Math.round(rng() * 14);
    pressureTrend = rng() < 0.5 ? 'rising' : 'steady';
  } else if (condition === 'fog') {
    pressureBase = 752 + Math.round(rng() * 8);
    pressureTrend = 'steady';
  } else {
    pressureBase = 748 + Math.round(rng() * 14);
    pressureTrend = rng() < 0.33 ? 'rising' : rng() < 0.66 ? 'steady' : 'falling';
  }

  const windSpeedMs =
    condition === 'storm'
      ? Math.round((8 + rng() * 6) * 10) / 10
      : condition === 'fog'
        ? Math.round((0.5 + rng() * 1.5) * 10) / 10
        : Math.round((1.5 + rng() * 5.5) * 10) / 10;

  const defaultHours: Record<TimeOfDay, number> = {
    dawn: 7.55,
    day: 13.0,
    dusk: 19.35,
    night: 23.0,
  };

  return {
    season,
    condition,
    timeOfDay,
    timeHours: defaultHours[timeOfDay],
    temperatureC,
    waterTempC,
    pressureMmHg: pressureBase,
    pressureTrend,
    windSpeedMs,
    dayNumber,
  };
}

export function formatTimeHours(hours?: number, fallbackTimeOfDay: TimeOfDay = 'dawn'): string {
  const defaultHours: Record<TimeOfDay, number> = {
    dawn: 7.55,
    day: 13.0,
    dusk: 19.35,
    night: 23.0,
  };
  const raw = typeof hours === 'number' && Number.isFinite(hours) ? hours : defaultHours[fallbackTimeOfDay];
  const norm = ((raw % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.floor((norm - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function advanceTimeOfDay(weather: WeatherState, rng: () => number = Math.random): WeatherState {
  const idx = TIMES_OF_DAY.indexOf(weather.timeOfDay);
  const nextIdx = (idx + 1) % TIMES_OF_DAY.length;
  const nextTime = TIMES_OF_DAY[nextIdx];
  const defaultHours: Record<TimeOfDay, number> = {
    dawn: 7.55,
    day: 13.0,
    dusk: 19.35,
    night: 23.0,
  };
  if (nextIdx === 0) {
    const nextDay = weather.dayNumber + 1;
    // Season cycles every 5 days automatically (can also be switched manually in menu)
    const seasonIdx = Math.floor(((nextDay - 1) / 5) % SEASONS.length);
    return generateWeather(nextDay, SEASONS[seasonIdx], nextTime, rng);
  }
  return {
    ...weather,
    timeOfDay: nextTime,
    timeHours: defaultHours[nextTime],
    temperatureC:
      weather.temperatureC + (nextTime === 'day' ? 4 : nextTime === 'night' ? -4 : -1),
  };
}

/**
 * Computes realistic ichthyological bite affinity score for a given species under
 * current water temperature, current flow, wind/oxygenation, barometric pressure,
 * light/time of day, depth, feeding layer, line stealth vs species wariness, and groundbait.
 * Returns 0 if the tackle/bait is completely incompatible (e.g. bread on spinning).
 */
export function calculateBiteScore(
  species: FishSpecies,
  water: WaterBody,
  weather: WeatherState,
  setup: EquippedSetup,
  activeGroundbait: ActiveGroundbaitEffect | null,
  castDepthM: number,
): number {
  const rod = ROD_BY_ID[setup.rodId];
  const line = LINE_BY_ID[setup.lineId];
  const bait = BAIT_BY_ID[setup.baitId];
  if (!rod || !line || !bait) return 0;

  // Rig and bait compatibility check
  if (!bait.rigTypes.includes(rod.rigType)) return 0;

  let score = 1.0;

  // 1. Bait preference (strongest real-world biological selector)
  const baitIdx = species.preferredBaits.indexOf(bait.id);
  if (baitIdx === 0) score *= 2.35;
  else if (baitIdx === 1) score *= 1.9;
  else if (baitIdx >= 2) score *= 1.55;
  else if (species.predator && bait.isLure) score *= 0.92;
  else if (!species.predator && !bait.isLure) score *= 0.58;
  else return 0.05; // rare accidental strike

  // 2. Rig & feeding-layer presentation match + rod sensitivity
  if (species.preferredRigs.includes(rod.rigType)) {
    score *= 1.38;
  } else {
    score *= 0.72;
  }
  if (rod.rigType === 'feeder' && species.feedingLayer === 'bottom') {
    score *= 1.18;
  } else if (rod.rigType === 'float' && species.feedingLayer !== 'bottom' && castDepthM <= 4.8) {
    score *= 1.14;
  } else if (rod.rigType === 'float' && castDepthM > 6.5) {
    score *= 0.78;
  } else if (rod.rigType === 'spinning' && species.predator) {
    score *= 1.12;
  }
  score *= 0.94 + (rod.sensitivity - 0.8) * 0.16;

  // 3. Water temperature metabolism (key cold-blooded biological driver)
  const wt = weather.waterTempC;
  if (wt >= species.optimalWaterTempMin && wt <= species.optimalWaterTempMax) {
    score *= 1.34;
  } else {
    const tempDiff =
      wt < species.optimalWaterTempMin
        ? species.optimalWaterTempMin - wt
        : wt - species.optimalWaterTempMax;
    score *= Math.max(0.28, 1.0 - tempDiff * 0.055);
  }

  // 4. Season preference (spawning / autumn feeding / winter dormancy)
  if (species.preferredSeasons.includes(weather.season)) {
    score *= 1.24;
  } else {
    score *= weather.season === 'winter' && !species.preferredSeasons.includes('winter') ? 0.36 : 0.74;
  }

  // 5. Barometric pressure & trend
  const p = weather.pressureMmHg;
  if (p >= species.optimalPressureMin && p <= species.optimalPressureMax) {
    score *= 1.28;
  } else {
    const dist =
      p < species.optimalPressureMin
        ? species.optimalPressureMin - p
        : p - species.optimalPressureMax;
    score *= Math.max(0.42, 1.0 - dist * 0.03);
  }

  if (species.predator && weather.pressureTrend === 'falling') {
    score *= 1.22;
  } else if (!species.predator && weather.pressureTrend === 'steady') {
    score *= 1.16;
  } else if (weather.pressureTrend === 'rising') {
    score *= 0.94;
  }

  // 6. Weather condition & wind oxygenation / ripple cover
  if (species.preferredWeather.includes(weather.condition)) {
    score *= 1.24;
  } else if (weather.condition === 'storm' && !species.predator) {
    score *= 0.62;
  }

  const wind = weather.windSpeedMs;
  if (wind >= 1.8 && wind <= 6.8) {
    // Gentle chop oxygenates water and breaks up silhouette glare
    score *= 1.14;
  } else if (wind > 9.0) {
    score *= species.feedingLayer === 'bottom' || species.predator ? 1.08 : 0.76;
  }

  // 7. Time of day & light sensitivity (e.g. zander/catfish/burbot nocturnal peak)
  if (species.preferredTime.includes(weather.timeOfDay)) {
    score *= 1.28;
  } else {
    const isLightShy = species.id === 'zander' || species.id === 'burbot' || species.id === 'catfish';
    score *= isLightShy && weather.timeOfDay === 'day' && weather.condition === 'clear' ? 0.56 : 0.78;
  }

  // 8. Depth & river current matching
  if (castDepthM >= species.minDepthM && castDepthM <= species.maxDepthM) {
    score *= 1.26;
  } else {
    const depthDiff =
      castDepthM < species.minDepthM
        ? species.minDepthM - castDepthM
        : castDepthM - species.maxDepthM;
    score *= Math.max(0.4, 1.0 - depthDiff * 0.11);
  }

  const curr = water.currentStrength;
  const currentMatches =
    (species.preferredCurrent === 'still' && curr <= 0.22) ||
    (species.preferredCurrent === 'moderate' && curr >= 0.12 && curr <= 0.6) ||
    (species.preferredCurrent === 'fast' && curr >= 0.35);
  score *= currentMatches ? 1.16 : 0.86;

  // 9. Line stealth vs species wariness (amplified in crystal-clear sunny calm water)
  const clearWaterFactor =
    water.id === 'karelian_skalistaya' || water.id === 'siberian_taiga_river'
      ? 1.15
      : water.id === 'svetlaya_river'
        ? 0.85
        : 0.55;
  const calmGlareMult = weather.condition === 'clear' && wind < 2.0 ? 1.25 : 1.0;
  const stealthPenalty = 1 - line.visibility * species.wariness * clearWaterFactor * calmGlareMult;
  score *= Math.max(0.55, stealthPenalty);

  // 10. Groundbait schooling attraction (driven by species-specific groundbaitAffinity)
  if (activeGroundbait && activeGroundbait.remainingCasts > 0) {
    score *= 1 + activeGroundbait.bonus * species.groundbaitAffinity;
  }

  // 11. Water-body unique feature bonuses
  if (water.featureRigBonus && water.featureRigBonus === rod.rigType) {
    score *= 1.22;
  }
  if (water.featurePredatorBoost && species.predator) {
    score *= 1 + water.featurePredatorBoost;
  }
  if (
    water.featureMorningBoost &&
    (weather.timeOfDay === 'dawn' || weather.timeOfDay === 'dusk')
  ) {
    score *= 1 + water.featureMorningBoost;
  }

  // 12. Ultra-rare exclusive water jewel attenuation (keeps rare fish genuinely scarce & thrilling)
  if (species.isRareSpecial) {
    score *= species.rarityWeight ?? 0.055;
  }

  return Math.max(0.005, score);
}

/**
 * Summarizes overall bite probability forecast (0..100%) for current setup & conditions,
 * boosted for lively real-time gameplay while honoring ichthyological handbook factors.
 */
export function evaluateBiteForecast(
  water: WaterBody,
  weather: WeatherState,
  setup: EquippedSetup,
  activeGroundbait: ActiveGroundbaitEffect | null,
  castDepthM: number,
): { percent: number; label: string; tip: string } {
  const rod = ROD_BY_ID[setup.rodId];
  const bait = BAIT_BY_ID[setup.baitId];
  const line = LINE_BY_ID[setup.lineId];
  if (!rod || !bait || !bait.rigTypes.includes(rod.rigType)) {
    return {
      percent: 0,
      label: 'Снасть несовместима',
      tip: 'Подберите наживку или приманку под выбранный тип удилища.',
    };
  }

  let bestScore = 0;
  let totalScore = 0;
  let topSpecies: FishSpecies | null = null;
  for (const id of water.speciesIds) {
    const sp = FISH_BY_ID[id];
    if (!sp || sp.isRareSpecial) continue;
    const s = calculateBiteScore(sp, water, weather, setup, activeGroundbait, castDepthM);
    totalScore += s;
    if (s > bestScore) {
      bestScore = s;
      topSpecies = sp;
    }
  }

  // Smooth saturating probability curve (8..96%): starter rigs sit around 45-65%,
  // while handbook mastery (weather, temp, fluorocarbon, groundbait) lifts it toward 80-95%.
  const effectiveSignal = bestScore * 0.72 + totalScore * 0.12;
  const rawPercent = 10 + 86 * (effectiveSignal / (effectiveSignal + 5.8));
  const normalized = Math.min(96, Math.max(8, Math.round(rawPercent)));

  let label = 'Умеренный клёв';
  if (normalized >= 78) label = 'Активный жор';
  else if (normalized >= 58) label = 'Хороший клёв';
  else if (normalized < 38) label = 'Осторожный клёв';

  let tip = water.featureTitle;
  if (activeGroundbait && activeGroundbait.remainingCasts > 0) {
    tip = `Прикормка «${activeGroundbait.name}» удерживает стаю (${activeGroundbait.remainingCasts} забр.).`;
  } else if (topSpecies && weather.waterTempC < topSpecies.optimalWaterTempMin - 2) {
    tip = `Вода прохладная (${weather.waterTempC}°C) — лучше клюёт холодолюбивая рыба и хищник.`;
  } else if (topSpecies && weather.waterTempC > topSpecies.optimalWaterTempMax + 2) {
    tip = `Тёплая вода (${weather.waterTempC}°C) — активны карповые и сом, налим ушёл в ямы.`;
  } else if (weather.pressureMmHg < 744) {
    tip = 'Низкое давление — активнее хищник (щука, судак, сом) и донная рыба.';
  } else if (line && line.visibility > 0.25 && topSpecies && topSpecies.wariness >= 0.75) {
    tip = `${topSpecies.name} осторожен — флюорокарбон заметно увеличит поклёвки.`;
  } else if (weather.windSpeedMs >= 2 && weather.windSpeedMs <= 6.5) {
    tip = `Лёгкая рябь (${weather.windSpeedMs} м/с) обогащает воду кислородом — клёв усилен!`;
  }

  return { percent: normalized, label, tip };
}

/**
 * Pure helper computing realistic wait duration until bite and hookset window
 * from the evaluated bite probability and rod sensitivity.
 * Ensures fish never bite instantaneously upon casting and rewards good tackle/groundbait.
 */
export function computeBiteTiming(
  forecastPercent: number,
  rodSensitivity: number,
  rng: () => number = Math.random,
): { waitSec: number; hookWindowSec: number; retryWaitSec: number } {
  const pct = Math.max(0.05, Math.min(1, forecastPercent / 100));
  // Authentic fishing anticipation: ~8-16s in peak feeding, ~15-28s in good conditions, ~22-43s in poor conditions
  const baseMinSec = 6.5 + (1 - pct) * 20.0;
  const randomSpanSec = 6.0 + (1 - pct) * 18.0;
  const spread = (rng() + rng()) * 0.5;
  const waitSec = Math.round((baseMinSec + spread * randomSpanSec) * 100) / 100;
  const hookWindowSec = Math.round((3.4 + Math.max(0.5, rodSensitivity) * 0.65) * 100) / 100;
  const retryWaitSec = Math.round((5.5 + (1 - pct) * 14.0 + rng() * 6.5) * 100) / 100;
  return { waitSec, hookWindowSec, retryWaitSec };
}

export function computeFishLengthCm(species: FishSpecies, weightKg: number): number {
  const raw = species.lengthCoeff * Math.pow(Math.max(0.03, weightKg), species.lengthExp);
  return Math.max(8, Math.round(raw));
}

export function classifyTrophyRank(
  species: FishSpecies,
  weightKg: number,
): 'common' | 'large' | 'trophy' | 'legendary' {
  if (weightKg >= species.maxWeightKg * 0.88) return 'legendary';
  if (weightKg >= species.trophyWeightKg) return 'trophy';
  if (weightKg >= species.avgWeightKg * 1.45) return 'large';
  return 'common';
}

export function calculateFishMarketPrice(species: FishSpecies, weightKg: number): number {
  const rank = classifyTrophyRank(species, weightKg);
  const rankMult =
    rank === 'legendary' ? 2.1 : rank === 'trophy' ? 1.55 : rank === 'large' ? 1.2 : 1.0;
  return Math.max(25, Math.round(species.basePricePerKg * weightKg * rankMult));
}

export function selectHookedFish(
  water: WaterBody,
  weather: WeatherState,
  setup: EquippedSetup,
  activeGroundbait: ActiveGroundbaitEffect | null,
  castDepthM: number,
  rng: () => number = Math.random,
): {
  species: FishSpecies;
  weightKg: number;
  lengthCm: number;
  trophyRank: 'common' | 'large' | 'trophy' | 'legendary';
} | null {
  const weighted: Array<{ species: FishSpecies; score: number }> = [];
  let sum = 0;

  for (const id of water.speciesIds) {
    const sp = FISH_BY_ID[id];
    if (!sp) continue;
    const score = calculateBiteScore(sp, water, weather, setup, activeGroundbait, castDepthM);
    if (score > 0.004) {
      weighted.push({ species: sp, score });
      sum += score;
    }
  }

  if (weighted.length === 0 || sum <= 0) return null;

  let pick = rng() * sum;
  let chosen = weighted[0].species;
  for (const item of weighted) {
    pick -= item.score;
    if (pick <= 0) {
      chosen = item.species;
      break;
    }
  }

  // Generate realistic skewed weight distribution (most near avg, rare trophies/records)
  const trophyBoost =
    (water.featureTrophyBoost ?? 0) +
    (activeGroundbait && activeGroundbait.remainingCasts > 0 ? activeGroundbait.bonus * 0.25 : 0);
  const u1 = Math.max(0.0001, rng());
  const u2 = rng();
  // Skewed curve favoring avgWeightKg with tail towards maxWeightKg
  let roll = Math.pow(u1, 1.35 - Math.min(0.45, trophyBoost * 0.5));
  if (u2 < 0.09 + trophyBoost * 0.08) {
    // Trophy chance roll
    roll = 0.65 + rng() * 0.35;
  }

  let weightKg: number;
  if (roll < 0.55) {
    const t = roll / 0.55;
    weightKg = chosen.minWeightKg + (chosen.avgWeightKg - chosen.minWeightKg) * t;
  } else if (roll < 0.88) {
    const t = (roll - 0.55) / 0.33;
    weightKg = chosen.avgWeightKg + (chosen.trophyWeightKg - chosen.avgWeightKg) * t;
  } else {
    const t = (roll - 0.88) / 0.12;
    weightKg = chosen.trophyWeightKg + (chosen.maxWeightKg - chosen.trophyWeightKg) * t;
  }

  weightKg = Math.round(Math.min(chosen.maxWeightKg, Math.max(chosen.minWeightKg, weightKg)) * 100) / 100;
  const lengthCm = computeFishLengthCm(chosen, weightKg);
  const trophyRank = classifyTrophyRank(chosen, weightKg);

  return { species: chosen, weightKg, lengthCm, trophyRank };
}

/**
 * Evaluates whether a hookset snags a sellable sunken artifact from the bottom.
 * Bottom/feeder rigs and deeper remote waters yield slightly higher discovery odds.
 */
export function rollArtifactCatch(
  water: WaterBody,
  setup: EquippedSetup,
  castDepthM: number,
  rng: () => number = Math.random,
): { artifact: ArtifactSpec; marketPrice: number } | null {
  const rod = ROD_BY_ID[setup.rodId];
  const baseChance =
    rod?.rigType === 'feeder' ? 0.095 : rod?.rigType === 'float' ? 0.065 : 0.06;
  const depthBonus = Math.min(0.03, Math.max(0, castDepthM) * 0.0025);
  const remoteBonus = water.order >= 5 ? 0.015 : 0;
  const totalChance = baseChance + depthBonus + remoteBonus;

  if (rng() > totalChance) return null;

  const eligible = ARTIFACT_CATALOG.filter(
    (a) => !a.waterIds || a.waterIds.includes(water.id),
  );
  if (eligible.length === 0) return null;

  const waterTierBoost = (water.order - 1) * 0.14;
  const weights = eligible.map((a) => {
    if (a.rarity === 'common') return 46;
    if (a.rarity === 'uncommon') return 30;
    if (a.rarity === 'rare') return 14 * (1 + waterTierBoost * 0.55);
    return 5 * (1 + waterTierBoost * 0.85);
  });
  const totalW = weights.reduce((acc, w) => acc + w, 0);
  let pick = rng() * totalW;
  let chosen = eligible[0];
  for (let i = 0; i < eligible.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      chosen = eligible[i];
      break;
    }
  }

  // Natural antique condition appraisal variance (90%..118%)
  const conditionMult = 0.9 + rng() * 0.28;
  const marketPrice = Math.max(100, Math.round((chosen.baseValue * conditionMult) / 10) * 10);
  return { artifact: chosen, marketPrice };
}

export function createArtifactFight(
  artifact: ArtifactSpec,
  castDistanceM: number,
): ActiveFightState {
  const dragWeight = Math.max(0.8, Math.min(4.2, artifact.weightKg + 0.6));
  return {
    speciesId: artifact.id,
    speciesName: 'Находка со дна',
    artifactId: artifact.id,
    weightKg: dragWeight,
    lengthCm: 0,
    trophyRank: artifact.rarity === 'relic' ? 'legendary' : artifact.rarity === 'rare' ? 'trophy' : 'common',
    distanceM: Math.max(6, Math.min(18, castDistanceM * 0.72)),
    initialDistanceM: Math.max(6, Math.min(18, castDistanceM * 0.72)),
    fishStamina: 35,
    maxStamina: 35,
    lineTension: 32,
    dragSetting: 0.7,
    fishRunTimer: 99,
    fishRunning: false,
    fishDirection: 0,
    slackTimer: 0,
    overTensionTimer: 0,
    status: 'active',
  };
}

export function createActiveFight(
  species: FishSpecies,
  weightKg: number,
  lengthCm: number,
  trophyRank: 'common' | 'large' | 'trophy' | 'legendary',
  castDistanceM: number,
): ActiveFightState {
  const sizeRatio = weightKg / Math.max(0.2, species.avgWeightKg);
  const maxStamina = Math.round(species.staminaBase * (0.7 + Math.min(2.2, sizeRatio) * 0.45));
  return {
    speciesId: species.id,
    speciesName: species.name,
    weightKg,
    lengthCm,
    trophyRank,
    distanceM: Math.max(8, castDistanceM),
    initialDistanceM: Math.max(8, castDistanceM),
    fishStamina: maxStamina,
    maxStamina,
    lineTension: 28,
    dragSetting: 0.65,
    fishRunTimer: 1.4,
    fishRunning: false,
    fishDirection: 0,
    slackTimer: 0,
    overTensionTimer: 0,
    status: 'active',
  };
}

/**
 * Pure step function for realistic fish fighting (and sunken artifact snag retrieval) physics.
 */
export function stepFightPhysics(
  fight: ActiveFightState,
  setup: EquippedSetup,
  reeling: boolean,
  pullRodUp: boolean,
  dt: number,
  rng: () => number = Math.random,
): ActiveFightState {
  if (fight.status !== 'active') return fight;
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));

  const rod = ROD_BY_ID[setup.rodId];
  const reel = REEL_BY_ID[setup.reelId];
  const line = LINE_BY_ID[setup.lineId];
  if (!rod || !reel || !line) return fight;

  // Heavy sunken artifact retrieval: steady dead-weight resistance, no fish bursts or escapes
  if (fight.artifactId && ARTIFACT_BY_ID[fight.artifactId]) {
    const next = { ...fight, fishRunning: false, fishDirection: 0 };
    const effectiveCapacityKg = Math.min(rod.maxLoadKg, line.strengthKg);
    const deadDragKg = Math.min(effectiveCapacityKg * 0.48, next.weightKg * 0.55 + 0.7);
    const targetTension = reeling
      ? Math.min(68, (deadDragKg / Math.max(1, effectiveCapacityKg)) * 90 + (pullRodUp ? 10 : 0))
      : 14;
    next.lineTension = next.lineTension + (targetTension - next.lineTension) * Math.min(1, clampedDt * 6);
    if (reeling) {
      const pullSpeed = Math.max(2.1, (2.6 + (pullRodUp ? 0.9 : 0)) * reel.retrieveSpeed);
      next.distanceM = Math.max(0, next.distanceM - pullSpeed * clampedDt);
    }
    next.fishStamina = Math.max(0, Math.round((next.distanceM / Math.max(1, next.initialDistanceM)) * next.maxStamina));
    if (next.distanceM <= 1.2) {
      next.distanceM = 0;
      next.status = 'landed';
    }
    return next;
  }

  const species = FISH_BY_ID[fight.speciesId];
  if (!species) return fight;

  const next = { ...fight };
  const effectiveCapacityKg = Math.min(rod.maxLoadKg, line.strengthKg);
  const dragForceKg = reel.dragPowerKg * next.dragSetting;

  // Update fish burst/run behavior
  next.fishRunTimer -= clampedDt;
  if (next.fishRunTimer <= 0) {
    const staminaFrac = next.fishStamina / Math.max(1, next.maxStamina);
    next.fishRunning = staminaFrac > 0.14 && rng() < 0.35 + staminaFrac * 0.42;
    next.fishRunTimer = next.fishRunning ? 0.9 + rng() * 1.4 : 1.1 + rng() * 1.7;
    next.fishDirection = (rng() * 2 - 1) * (next.fishRunning ? 1 : 0.45);
  }

  // Fish pull force in kg
  const staminaFactor = 0.35 + 0.65 * (next.fishStamina / Math.max(1, next.maxStamina));
  const burstMultiplier = next.fishRunning ? 1.85 : 0.72;
  const fishPullKg =
    next.weightKg * species.fightPower * staminaFactor * burstMultiplier * 0.72;

  // Player pull force
  const playerPullKg = (reeling ? dragForceKg : dragForceKg * 0.15) + (pullRodUp ? rod.maxLoadKg * 0.18 : 0);

  // Target tension (0..100) relative to weak link (rod/line)
  const loadKg = fishPullKg + (reeling ? Math.min(dragForceKg, fishPullKg * 0.85 + 0.8) : 0);
  const rawTension = (loadKg / Math.max(1, effectiveCapacityKg)) * 92;
  const targetTension = Math.max(
    reeling ? 16 : 4,
    Math.min(115, rawTension + (pullRodUp ? 12 : 0)),
  );

  // Smooth tension response
  next.lineTension = next.lineTension + (targetTension - next.lineTension) * Math.min(1, clampedDt * 6.5);
  next.lineTension = Math.max(0, Math.min(100, next.lineTension));

  // Drain fish stamina when line is taut
  if (next.lineTension > 15) {
    const drain = (next.lineTension * 0.35 + (reeling ? 10 : 3)) * clampedDt;
    next.fishStamina = Math.max(0, next.fishStamina - drain);
  }

  // Distance change
  if (reeling) {
    const netPull = playerPullKg - fishPullKg;
    if (netPull >= 0) {
      const pullSpeed = Math.max(1.2, (1.8 + netPull * 0.45) * reel.retrieveSpeed);
      next.distanceM = Math.max(0, next.distanceM - pullSpeed * clampedDt);
    } else {
      // Strong fish strips line against drag
      const stripSpeed = Math.min(4.2, Math.abs(netPull) * 0.45);
      next.distanceM = Math.min(next.initialDistanceM + 22, next.distanceM + stripSpeed * clampedDt);
    }
  } else if (next.fishRunning) {
    next.distanceM = Math.min(next.initialDistanceM + 22, next.distanceM + 2.4 * clampedDt);
  }

  // Check win/loss conditions
  if (next.distanceM <= 1.2) {
    next.distanceM = 0;
    next.status = 'landed';
    return next;
  }

  if (next.lineTension >= 95) {
    next.overTensionTimer += clampedDt;
    if (next.overTensionTimer >= 1.45) {
      next.status = 'snapped';
      return next;
    }
  } else {
    next.overTensionTimer = Math.max(0, next.overTensionTimer - clampedDt * 1.4);
  }

  if (next.lineTension <= 7 && !reeling) {
    next.slackTimer += clampedDt;
    if (next.slackTimer >= 3.8) {
      next.status = 'escaped';
      return next;
    }
  } else {
    next.slackTimer = Math.max(0, next.slackTimer - clampedDt * 2);
  }

  return next;
}

export function evaluateGroundbaitCraft(
  baseId: string,
  aromaId: string,
  additiveId: string,
): {
  name: string;
  totalCost: number;
  quality: number;
  attractBonus: number;
  marketValue: number;
  profit: number;
  portions: number;
} | null {
  const base = INGREDIENT_BY_ID[baseId];
  const aroma = INGREDIENT_BY_ID[aromaId];
  const additive = INGREDIENT_BY_ID[additiveId];
  if (
    !base ||
    !aroma ||
    !additive ||
    base.category !== 'base' ||
    aroma.category !== 'aroma' ||
    additive.category !== 'additive'
  ) {
    return null;
  }

  const totalCost = base.cost + aroma.cost + additive.cost;
  const rawPower = base.attractPower + aroma.attractPower + additive.attractPower;
  // Synergy bonus for well-matched recipes
  let synergy = 1.0;
  if (base.id === 'ing_sunflower_cake' && additive.id === 'ing_corn_crushed') synergy = 1.15;
  if (base.id === 'ing_millet_pellet' && aroma.id === 'ing_bloodworm_oil') synergy = 1.2;
  if (aroma.id === 'ing_anise' && additive.id === 'ing_hemp_seed') synergy = 1.16;
  if (base.id === 'ing_millet_pellet' && additive.id === 'ing_shrimp_meal') synergy = 1.22;

  const quality = Math.min(100, Math.round(rawPower * 92 * synergy));
  const attractBonus = Math.round(Math.min(0.95, rawPower * synergy * 0.85) * 100) / 100;

  // Crafted groundbait is always profitable to sell on the angler market!
  const appealAvg = (base.marketAppeal + aroma.marketAppeal + additive.marketAppeal) / 3;
  const marketValue = Math.round(totalCost * (1.28 + appealAvg * 0.32) * synergy);
  const profit = marketValue - totalCost;

  const shortBase = base.name.split(' ')[0];
  const shortAroma = aroma.name.split(' ').pop() ?? aroma.name;
  const name = `Смесь «${shortBase} + ${shortAroma}»`;

  return {
    name,
    totalCost,
    quality,
    attractBonus,
    marketValue,
    profit,
    portions: 6,
  };
}

export function createGroundbaitBatch(
  baseId: string,
  aromaId: string,
  additiveId: string,
): GroundbaitBatch | null {
  const evalResult = evaluateGroundbaitCraft(baseId, aromaId, additiveId);
  if (!evalResult) return null;
  return {
    id: `gb_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    name: evalResult.name,
    baseId,
    aromaId,
    additiveId,
    quality: evalResult.quality,
    attractBonus: evalResult.attractBonus,
    marketValue: evalResult.marketValue,
    portions: evalResult.portions,
  };
}

export function recordCatchInSave(
  state: PlayerSaveState,
  caught: CaughtFish,
  keepInNet: boolean,
): PlayerSaveState {
  const prevRec = state.diary[caught.speciesId];
  const isNewRecord = !prevRec || caught.weightKg > prevRec.maxWeightKg;

  const updatedCaught: CaughtFish = {
    ...caught,
    isNewRecord,
    xpEarned: keepInNet ? caught.xpEarned : Math.round(caught.xpEarned * 1.35),
  };

  const nextDiary = {
    ...state.diary,
    [caught.speciesId]: {
      speciesId: caught.speciesId,
      caughtCount: (prevRec?.caughtCount ?? 0) + 1,
      maxWeightKg: isNewRecord ? caught.weightKg : prevRec.maxWeightKg,
      maxLengthCm: isNewRecord ? caught.lengthCm : prevRec.maxLengthCm,
      bestWaterName: isNewRecord ? caught.waterName : prevRec.bestWaterName,
      bestCaughtAt: isNewRecord ? caught.caughtAt : prevRec.bestCaughtAt,
      bestTrophyRank: isNewRecord ? caught.trophyRank : prevRec.bestTrophyRank,
    },
  };

  const nextXp = state.xp + updatedCaught.xpEarned;
  const { level } = calculateLevelFromXp(nextXp);

  return {
    ...state,
    xp: nextXp,
    level,
    keepnet: keepInNet ? [updatedCaught, ...state.keepnet] : state.keepnet,
    diary: nextDiary,
    totalFishCaught: state.totalFishCaught + 1,
  };
}

export function recordArtifactInSave(
  state: PlayerSaveState,
  artifact: CaughtArtifact,
  sellImmediately: boolean,
): PlayerSaveState {
  const nextXp = state.xp + artifact.xpEarned;
  const { level } = calculateLevelFromXp(nextXp);
  const nextFoundIds = state.foundArtifactIds.includes(artifact.artifactId)
    ? state.foundArtifactIds
    : [...state.foundArtifactIds, artifact.artifactId];

  return {
    ...state,
    xp: nextXp,
    level,
    money: sellImmediately ? state.money + artifact.marketPrice : state.money,
    totalMoneyEarned: sellImmediately
      ? state.totalMoneyEarned + artifact.marketPrice
      : state.totalMoneyEarned,
    artifacts: sellImmediately ? state.artifacts : [artifact, ...state.artifacts],
    foundArtifactIds: nextFoundIds,
  };
}

export function checkWaterUnlockStatus(
  state: PlayerSaveState,
  waterId: string,
): { unlocked: boolean; canUnlockNow: boolean; reason?: string } {
  const water = WATER_BY_ID[waterId];
  if (!water) return { unlocked: false, canUnlockNow: false, reason: 'Водоём не найден' };
  if (state.unlockedWaterIds.includes(waterId)) {
    return { unlocked: true, canUnlockNow: false };
  }
  if (state.level < water.unlockLevel) {
    return {
      unlocked: false,
      canUnlockNow: false,
      reason: `Нужен ${water.unlockLevel} уровень (сейчас ${state.level})`,
    };
  }
  const hasVehicle = state.ownedVehicleIds.some((v) => canVehicleAccessWater(v, water));
  if (!hasVehicle) {
    const reqSpec = VEHICLE_BY_ID[water.requiredVehicle];
    return {
      unlocked: false,
      canUnlockNow: false,
      reason: `Требуется: ${reqSpec.name}`,
    };
  }
  if (state.money < water.unlockCost) {
    return {
      unlocked: false,
      canUnlockNow: false,
      reason: `Не хватает ${water.unlockCost - state.money} ₽ на путёвку`,
    };
  }
  return { unlocked: false, canUnlockNow: true };
}

/**
 * Applies Hardcore Mode mastery bonuses (+15% catch price, +25% XP) when enabled.
 */
export function applyHardcoreRewardMultiplier(
  basePrice: number,
  baseXp: number,
  hardcoreMode: boolean,
): { marketPrice: number; xpEarned: number } {
  if (!hardcoreMode) {
    return { marketPrice: basePrice, xpEarned: baseXp };
  }
  return {
    marketPrice: Math.round(basePrice * 1.15),
    xpEarned: Math.round(baseXp * 1.25),
  };
}

/**
 * In Hardcore Mode on spinning tackle, bites only strike during active line retrieve
 * so the player feels the tactile vibration burst while reeling.
 */
export function canTriggerBiteNow(
  rigType: RigType,
  hardcoreMode: boolean,
  isReeling: boolean,
): boolean {
  if (hardcoreMode && rigType === 'spinning') {
    return isReeling;
  }
  return true;
}

/**
 * Applies (or immediately replaces) active groundbait from any owned batch, decrementing 1 portion.
 */
export function applyGroundbaitBatchInSave(
  save: PlayerSaveState,
  batchId: string,
): PlayerSaveState {
  const batch = save.groundbaitBatches.find((b) => b.id === batchId);
  if (!batch || batch.portions <= 0) return save;

  const updatedBatches = save.groundbaitBatches
    .map((b) => (b.id === batchId ? { ...b, portions: b.portions - 1 } : b))
    .filter((b) => b.portions > 0);

  return {
    ...save,
    groundbaitBatches: updatedBatches,
    activeGroundbait: {
      name: batch.name,
      bonus: batch.attractBonus,
      remainingCasts: 5,
    },
  };
}

/**
 * Clears active groundbait from the fishing spot.
 */
export function clearGroundbaitInSave(save: PlayerSaveState): PlayerSaveState {
  if (!save.activeGroundbait) return save;
  return {
    ...save,
    activeGroundbait: null,
  };
}
