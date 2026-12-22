import { ARTIFACT_BY_ID, ARTIFACT_CATALOG } from './data/artifacts';
import {
  BAIT_BY_ID,
  INGREDIENT_BY_ID,
  KEEPNETS,
  KEEPNET_BY_ID,
  LANDING_NETS,
  LANDING_NET_BY_ID,
  LINE_BY_ID,
  REEL_BY_ID,
  ROD_BY_ID,
  VEHICLE_BY_ID,
} from './data/catalog';
import { FISH_BY_ID } from './data/fishCatalog';
import { WATER_BY_ID } from './data/waters';
import {
  computePressureJumpMultiplier,
  computeWindDirectionMultiplier,
  pickWindDirection,
  shiftWindDirection,
} from './weatherDynamics';
import type {
  ActiveFightState,
  ActiveGroundbaitEffect,
  ArtifactSpec,
  CaughtArtifact,
  CaughtFish,
  EquippedSetup,
  FishBehaviorStyle,
  FishSpecies,
  GroundbaitBatch,
  KeepnetItem,
  LandingNetItem,
  PlayerSaveState,
  RigType,
  Season,
  SpinningRetrieveStyle,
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
  ice: 'Зимняя удочка',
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
  let needed = 340;
  while (remaining >= needed && level < 50) {
    remaining -= needed;
    level += 1;
    needed = Math.round(340 * Math.pow(1.48, level - 1));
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

  const windDirection = pickWindDirection(condition, season, rng);
  // Simulate realistic pressure jump relative to baseline trend
  const pressureDeltaMmHg =
    condition === 'storm'
      ? -Math.round((4 + rng() * 5) * 10) / 10
      : pressureTrend === 'falling'
        ? -Math.round((1.5 + rng() * 4.5) * 10) / 10
        : pressureTrend === 'rising'
          ? Math.round((1.5 + rng() * 4.5) * 10) / 10
          : Math.round(((rng() - 0.5) * 2.2) * 10) / 10;

  return {
    season,
    condition,
    timeOfDay,
    timeHours: defaultHours[timeOfDay],
    temperatureC,
    waterTempC,
    pressureMmHg: pressureBase,
    pressureTrend,
    pressureDeltaMmHg,
    windSpeedMs,
    windDirection,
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
    const next = generateWeather(nextDay, SEASONS[seasonIdx], nextTime, rng);
    return {
      ...next,
      pressureDeltaMmHg: Math.max(-12, Math.min(12, Math.round((next.pressureMmHg - weather.pressureMmHg) * 10) / 10)),
    };
  }
  // Intraday barometric shift & gentle wind rotation
  const shiftRaw =
    weather.condition === 'storm'
      ? -3 - rng() * 3
      : weather.pressureTrend === 'rising'
        ? 1 + rng() * 3
        : weather.pressureTrend === 'falling'
          ? -(1 + rng() * 3)
          : (rng() - 0.5) * 3.2;
  const pressureDeltaMmHg = Math.round(shiftRaw * 10) / 10;
  const nextPressure = Math.max(726, Math.min(780, Math.round(weather.pressureMmHg + pressureDeltaMmHg)));
  const nextTrend: WeatherState['pressureTrend'] =
    pressureDeltaMmHg >= 1.5 ? 'rising' : pressureDeltaMmHg <= -1.5 ? 'falling' : 'steady';

  return {
    ...weather,
    timeOfDay: nextTime,
    timeHours: defaultHours[nextTime],
    pressureMmHg: nextPressure,
    pressureTrend: nextTrend,
    pressureDeltaMmHg,
    windDirection: shiftWindDirection(weather.windDirection, rng),
    temperatureC:
      weather.temperatureC + (nextTime === 'day' ? 4 : nextTime === 'night' ? -4 : -1),
  };
}

export function getLureDepthProfile(baitId: string): {
  sinkRateMs: number;
  cruiseDepthM: number;
  isTopwater: boolean;
} {
  switch (baitId) {
    case 'frog':
      return { sinkRateMs: 0.12, cruiseDepthM: 0.35, isTopwater: true };
    case 'crankbait':
      return { sinkRateMs: 0.18, cruiseDepthM: 1.0, isTopwater: false };
    case 'wobbler':
      return { sinkRateMs: 0.28, cruiseDepthM: 1.5, isTopwater: false };
    case 'spinner':
      return { sinkRateMs: 0.48, cruiseDepthM: 1.7, isTopwater: false };
    case 'spoon':
      return { sinkRateMs: 0.7, cruiseDepthM: 2.8, isTopwater: false };
    case 'jig':
      return { sinkRateMs: 0.9, cruiseDepthM: 4.5, isTopwater: false };
    case 'rattlin':
      return { sinkRateMs: 1.05, cruiseDepthM: 5.5, isTopwater: false };
    default:
      return { sinkRateMs: 0.5, cruiseDepthM: 1.8, isTopwater: false };
  }
}

export function stepSpinningLureDepth(
  currentDepthM: number,
  bottomDepthM: number,
  baitId: string,
  spinningStyle: SpinningRetrieveStyle,
  isReeling: boolean,
  dt: number,
): number {
  const maxDepth = Math.max(0.4, bottomDepthM - 0.08);
  const minDepth = 0.2;
  const profile = getLureDepthProfile(baitId);

  if (profile.isTopwater) {
    const target = isReeling ? 0.2 : Math.min(maxDepth, 0.45);
    const next = currentDepthM + (target - currentDepthM) * Math.min(1, dt * 3.0);
    return Math.round(Math.max(minDepth, Math.min(maxDepth, next)) * 100) / 100;
  }

  let next = currentDepthM;
  if (isReeling) {
    if (spinningStyle === 'jig') {
      // Jigging lifts the lure off the bottom on retrieve before dropping on pause
      next -= 0.48 * dt;
    } else if (spinningStyle === 'twitch') {
      const target = Math.min(maxDepth, Math.max(0.6, profile.cruiseDepthM * 0.9));
      next += (target - currentDepthM) * Math.min(1, dt * 1.4);
    } else {
      // Steady retrieve settles toward the lure's hydrodynamic diving depth
      const target = Math.min(maxDepth, profile.cruiseDepthM);
      next += (target - currentDepthM) * Math.min(1, dt * 1.25);
    }
  } else {
    // Pause allows weighted lures to sink naturally toward the bottom (crankbait floats slowly up)
    if (baitId === 'crankbait') {
      next -= 0.16 * dt;
    } else {
      next += profile.sinkRateMs * dt;
    }
  }

  return Math.round(Math.max(minDepth, Math.min(maxDepth, next)) * 100) / 100;
}

const PEACEFUL_PLANT_BAITS = new Set(['bread', 'dough', 'corn', 'pearl_barley', 'boilie']);

/**
 * Computes realistic ichthyological bite affinity score for a given species under
 * current water temperature, current flow, wind/oxygenation, barometric pressure,
 * light/time of day, bottom depth, actual bait/lure depth vs feeding layer,
 * line stealth vs species wariness, and groundbait.
 * Returns 0 if the tackle/bait is biologically incompatible (e.g. roach on spinner).
 */
export function calculateBiteScore(
  species: FishSpecies,
  water: WaterBody,
  weather: WeatherState,
  setup: EquippedSetup,
  activeGroundbait: ActiveGroundbaitEffect | null,
  castDepthM: number,
  spinningStyle: SpinningRetrieveStyle = 'steady',
  baitDepthM?: number,
  catfishPitBonus = 1.0,
  localCurrentStrength?: number,
): number {
  const rod = ROD_BY_ID[setup.rodId];
  const reel = REEL_BY_ID[setup.reelId];
  const line = LINE_BY_ID[setup.lineId];
  const bait = BAIT_BY_ID[setup.baitId];
  if (!rod || !line || !bait) return 0;

  // Rig and bait compatibility check
  if (!bait.rigTypes.includes(rod.rigType)) return 0;

  const baitIdx = species.preferredBaits.indexOf(bait.id);
  const explicitlyPreferred = baitIdx >= 0;

  // Strict ichthyology gating:
  // 1) Peaceful species never chase artificial spinning lures or live fish/frogs unless explicitly listed (e.g. omnivorous ide on #3 spinner).
  if (bait.isLure && !species.predator && !explicitlyPreferred) {
    return 0;
  }
  if ((bait.id === 'minnow' || bait.id === 'frog' || bait.isLiveBait) && !species.predator && !explicitlyPreferred) {
    return 0;
  }
  // 2) Strict predators never eat plant/dough baits (bread, corn, barley, dough, boilies) unless explicitly listed (e.g. chub on corn, beluga/catfish on boilie).
  if (PEACEFUL_PLANT_BAITS.has(bait.id) && species.predator && !explicitlyPreferred) {
    return 0;
  }
  // 3) Artificial spinning lures are rejected by any species that doesn't hunt on spinning (e.g. peaceful fish, ruffe, smelt, burbot, lamprey, eel).
  if (rod.rigType === 'spinning' && !species.preferredRigs.includes('spinning') && (!species.predator || bait.isLure)) {
    return 0;
  }
  // 4) Unlisted lures are gated by realistic mouth/prey size: small fish (< 1.8 kg) skip #3 spinner / 22g spoon / 110mm wobbler / 75mm rattlin,
  //    and small predators (< 1.0 kg) skip large ice spoons/balancers/rattlins.
  if (bait.isLure && !explicitlyPreferred) {
    if (rod.rigType === 'spinning' && species.maxWeightKg < 1.8) {
      return 0;
    }
    if (rod.rigType === 'ice' && bait.id !== 'ice_mormyshka' && species.maxWeightKg < 1.0) {
      return 0;
    }
    if (species.id === 'rare_beluga' && (bait.id === 'spinner' || bait.id === 'crankbait')) {
      return 0;
    }
  }

  let score = 1.0;

  // 1. Bait preference (strongest real-world biological selector)
  if (baitIdx === 0) score *= 2.35;
  else if (baitIdx === 1) score *= 1.9;
  else if (baitIdx >= 2) score *= 1.55;
  else if (species.predator && bait.isLure) {
    // Small ambush predators rarely hit oversized deep-water lures, and giant catfish rarely chase tiny #3 spinners / chub cranks
    if ((species.id === 'catfish' || species.id === 'rare_albino_catfish') && (bait.id === 'spinner' || bait.id === 'crankbait')) {
      score *= 0.12;
    } else if (species.maxWeightKg < 4.0 && (bait.id === 'rattlin' || bait.id === 'wobbler' || bait.id === 'spoon')) {
      score *= 0.28;
    } else {
      score *= 0.85;
    }
  } else if (!species.predator && !bait.isLure) {
    score *= 0.58;
  } else if (species.predator && !bait.isLure) {
    // Predators only rarely take non-preferred natural baits like worms/leeches
    score *= 0.35;
  } else {
    return 0;
  }

  // 2. Rig, feeding-layer & spinning retrieve presentation match + rod sensitivity
  if (species.preferredRigs.includes(rod.rigType)) {
    score *= 1.38;
  } else {
    score *= 0.72;
  }
  const actualBaitDepthM = Math.max(
    0.2,
    Math.min(Math.max(0.4, castDepthM), baitDepthM ?? castDepthM),
  );
  if (rod.rigType === 'feeder' && species.feedingLayer === 'bottom') {
    score *= 1.18;
  } else if (rod.rigType === 'float' && species.feedingLayer !== 'bottom' && actualBaitDepthM <= 4.8) {
    score *= 1.14;
  } else if (rod.rigType === 'float' && castDepthM > 6.5) {
    score *= 0.78;
  } else if (rod.rigType === 'spinning' && species.predator) {
    score *= 1.12;
  } else if (rod.rigType === 'ice') {
    if (species.feedingLayer === 'bottom' || species.feedingLayer === 'mid') score *= 1.16;
    if (bait.isLure && species.predator) score *= 1.15;
    else if (!bait.isLure && !species.predator) score *= 1.12;
  }
  if (rod.rigType === 'spinning') {
    if (spinningStyle === 'jig') {
      if (species.feedingLayer === 'bottom') score *= 1.22;
      else if (species.feedingLayer === 'surface') score *= 0.76;
    } else if (spinningStyle === 'twitch') {
      const ambushPredators = ['pike', 'taimen', 'trout', 'rare_nelma', 'rare_onega_salmon', 'perch'];
      if (ambushPredators.includes(species.id)) score *= 1.22;
      else if (!species.predator) score *= 0.8;
    } else {
      if (species.feedingLayer === 'surface' || species.feedingLayer === 'mid') score *= 1.14;
    }
  }
  score *= 0.94 + (rod.sensitivity - 0.8) * 0.16;

  // 2b. Equipped tackle fish-trait specialization bonuses (rod, reel, line, bait)
  const specItems = [rod.specialization, reel?.specialization, line.specialization, bait.specialization];
  const waterCurrentTag: 'still' | 'moderate' | 'fast' =
    water.currentStrength <= 0.22 ? 'still' : water.currentStrength <= 0.55 ? 'moderate' : 'fast';
  let stealthBonusTotal = 0;
  let traitBonus = 0;
  for (const spec of specItems) {
    if (!spec) continue;
    if (spec.preferredSpeciesIds?.includes(species.id)) traitBonus += 0.04;
    if (spec.preferredLayers?.includes(species.feedingLayer)) traitBonus += 0.025;
    if (spec.preferredCurrents?.includes(waterCurrentTag)) traitBonus += 0.025;
    if (spec.predatorAffinity === 'predator' && species.predator) traitBonus += 0.025;
    else if (spec.predatorAffinity === 'peaceful' && !species.predator) traitBonus += 0.025;
    if (spec.stealthBonus) stealthBonusTotal += spec.stealthBonus;
  }
  score *= 1 + Math.min(0.24, traitBonus);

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
  score *= computePressureJumpMultiplier(weather.pressureDeltaMmHg, weather.pressureTrend, species);

  // 6. Weather condition, wind oxygenation & wind direction (onshore vs offshore)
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
  score *= computeWindDirectionMultiplier(weather.windDirection, wind, species);

  // 7. Time of day & light sensitivity (e.g. zander/catfish/burbot nocturnal peak)
  if (species.preferredTime.includes(weather.timeOfDay)) {
    score *= 1.28;
  } else {
    const isLightShy = species.id === 'zander' || species.id === 'burbot' || species.id === 'catfish';
    score *= isLightShy && weather.timeOfDay === 'day' && weather.condition === 'clear' ? 0.56 : 0.78;
  }

  // 8. Spot depth, water-column layer matching & river current
  if (castDepthM >= species.minDepthM && castDepthM <= species.maxDepthM) {
    score *= 1.22;
  } else {
    const depthDiff =
      castDepthM < species.minDepthM
        ? species.minDepthM - castDepthM
        : castDepthM - species.maxDepthM;
    score *= Math.max(0.4, 1.0 - depthDiff * 0.11);
  }

  const safeBottomM = Math.max(0.5, castDepthM);
  const depthFraction = Math.min(1, Math.max(0, actualBaitDepthM / safeBottomM));
  const distFromBottomM = Math.max(0, safeBottomM - actualBaitDepthM);
  if (species.feedingLayer === 'surface') {
    if (actualBaitDepthM <= 1.8 || depthFraction <= 0.45) score *= 1.14;
    else if (actualBaitDepthM > 2.6 && depthFraction > 0.72) score *= 0.42;
  } else if (species.feedingLayer === 'mid') {
    if (depthFraction >= 0.24 && depthFraction <= 0.8) score *= 1.12;
    else if (safeBottomM > 2.4 && (actualBaitDepthM < 0.45 || distFromBottomM < 0.15)) score *= 0.7;
  } else {
    // Bottom feeders strongly reward getting the bait/lure down to the bottom layer
    if (distFromBottomM <= 0.75 || depthFraction >= 0.72) score *= 1.16;
    else if (distFromBottomM > 1.7 && depthFraction < 0.48) score *= 0.34;
  }

  const curr = localCurrentStrength ?? water.currentStrength;
  const currentMatches =
    (species.preferredCurrent === 'still' && curr <= 0.22) ||
    (species.preferredCurrent === 'moderate' && curr >= 0.12 && curr <= 0.6) ||
    (species.preferredCurrent === 'fast' && curr >= 0.35);
  score *= currentMatches ? 1.18 : curr >= 0.5 && species.preferredCurrent === 'still' ? 0.72 : 0.86;
  // On swift river stretches, heavy feeder/float tackle holds bottom/drift much better than light bamboo
  if (curr >= 0.45 && rod.rigType === 'feeder' && species.feedingLayer === 'bottom') {
    score *= 1.12;
  } else if (curr >= 0.55 && rod.rigType === 'float' && rod.sensitivity < 1.12) {
    score *= 0.88;
  }

  // 9. Line stealth vs species wariness (amplified in crystal-clear sunny calm water)
  const clearWaterFactor =
    water.id === 'karelian_skalistaya' || water.id === 'siberian_taiga_river'
      ? 1.15
      : water.id === 'svetlaya_river'
        ? 0.85
        : 0.55;
  const calmGlareMult = weather.condition === 'clear' && wind < 2.0 ? 1.25 : 1.0;
  const effectiveVisibility = Math.max(0.03, line.visibility - Math.min(0.18, stealthBonusTotal));
  const stealthPenalty = 1 - effectiveVisibility * species.wariness * clearWaterFactor * calmGlareMult;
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

  // 11b. Deep pit catfish ambush bonus — classic bottom/feeder fishing in river holes & omuts
  if (
    catfishPitBonus > 1.01 &&
    (species.id === 'catfish' || species.id === 'rare_albino_catfish')
  ) {
    const rigPitMult = rod.rigType === 'feeder' ? 1.35 : 0.85;
    score *= catfishPitBonus * rigPitMult;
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
  spotMultiplier = 1.0,
  spotNote?: string,
  spinningStyle: SpinningRetrieveStyle = 'steady',
  baitDepthM?: number,
  localCurrentStrength?: number,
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

  const activeScores: number[] = [];
  let bestScore = 0;
  let topSpecies: FishSpecies | null = null;
  for (const id of water.speciesIds) {
    const sp = FISH_BY_ID[id];
    if (!sp || sp.isRareSpecial) continue;
    const s = calculateBiteScore(
      sp,
      water,
      weather,
      setup,
      activeGroundbait,
      castDepthM,
      spinningStyle,
      baitDepthM,
      1.0,
      localCurrentStrength,
    );
    if (s > 0) activeScores.push(s);
    if (s > bestScore) {
      bestScore = s;
      topSpecies = sp;
    }
  }
  activeScores.sort((a, b) => b - a);
  const top3Sum = (activeScores[0] ?? 0) + (activeScores[1] ?? 0) + (activeScores[2] ?? 0);

  // Smooth saturating probability curve (8..96%) scaled by live fish migration & spot freshness
  const clampedSpot = Math.max(0.28, Math.min(1.65, spotMultiplier));
  const effectiveSignal = (bestScore * 0.72 + top3Sum * 0.12) * clampedSpot;
  const rawPercent = 10 + 86 * (effectiveSignal / (effectiveSignal + 7.2));
  const normalized = Math.min(96, Math.max(8, Math.round(rawPercent)));

  let label = 'Умеренный клёв';
  if (normalized >= 78) label = 'Активный жор';
  else if (normalized >= 58) label = 'Хороший клёв';
  else if (normalized < 38) label = 'Осторожный клёв';

  let tip = water.featureTitle;
  if (spotNote && clampedSpot < 0.68) {
    tip = spotNote;
  } else if (spotNote && clampedSpot >= 1.2) {
    tip = spotNote;
  } else if (activeGroundbait && activeGroundbait.remainingCasts > 0) {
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
    rank === 'legendary' ? 2.05 : rank === 'trophy' ? 1.5 : rank === 'large' ? 1.15 : 0.84;
  return Math.max(20, Math.round(species.basePricePerKg * weightKg * rankMult));
}

export function selectHookedFish(
  water: WaterBody,
  weather: WeatherState,
  setup: EquippedSetup,
  activeGroundbait: ActiveGroundbaitEffect | null,
  castDepthM: number,
  rng: () => number = Math.random,
  spinningStyle: SpinningRetrieveStyle = 'steady',
  baitDepthM?: number,
  catfishPitBonus = 1.0,
  localCurrentStrength?: number,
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
    const score = calculateBiteScore(
      sp,
      water,
      weather,
      setup,
      activeGroundbait,
      castDepthM,
      spinningStyle,
      baitDepthM,
      catfishPitBonus,
      localCurrentStrength,
    );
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
  const pitTrophyBoost =
    catfishPitBonus > 1.2 && (chosen.id === 'catfish' || chosen.id === 'rare_albino_catfish')
      ? Math.min(0.45, (catfishPitBonus - 1) * 0.4)
      : 0;
  const trophyBoost =
    (water.featureTrophyBoost ?? 0) +
    pitTrophyBoost +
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

/**
 * Classifies authentic fighting & biting habits per fish species.
 */
export function getFishBehaviorStyle(species: FishSpecies): FishBehaviorStyle {
  if (species.uniqueBehavior === 'suction_anchor' || species.uniqueBehavior === 'current_glider') {
    return 'bottom_tank';
  }
  if (species.uniqueBehavior === 'boulder_acrobat') {
    return 'acrobat_jumper';
  }
  if (species.uniqueBehavior === 'phantom_sprinter' || species.uniqueBehavior === 'surface_skitter') {
    return 'jerky_striker';
  }
  if (
    species.bodyShape === 'catfish' ||
    species.bodyShape === 'sturgeon' ||
    species.id === 'carp' ||
    species.id === 'rare_giant_sazan'
  ) {
    return 'bottom_tank';
  }
  if (
    species.id === 'pike' ||
    species.id === 'trout' ||
    species.id === 'asp' ||
    species.id === 'taimen' ||
    species.id === 'char' ||
    (species.predator && species.bodyShape === 'elongated' && species.feedingLayer !== 'bottom')
  ) {
    return 'acrobat_jumper';
  }
  if (
    species.bodyShape === 'perch' ||
    species.id === 'zander' ||
    species.id === 'chub' ||
    species.id === 'grayling' ||
    species.id === 'ide' ||
    species.predator
  ) {
    return 'jerky_striker';
  }
  return 'cautious_nibbler';
}

export function shouldRequireLandingNet(
  weightKg: number,
  trophyRank: 'common' | 'large' | 'trophy' | 'legendary',
): boolean {
  return weightKg >= 1.8 || trophyRank === 'trophy' || trophyRank === 'legendary';
}

export function getEquippedKeepnet(save: PlayerSaveState): KeepnetItem {
  return KEEPNET_BY_ID[save.equipped.keepnetId ?? 'keepnet_starter'] ?? KEEPNETS[0];
}

export function getEquippedLandingNet(setup: EquippedSetup): LandingNetItem {
  return LANDING_NET_BY_ID[setup.landingNetId ?? 'lnet_starter'] ?? LANDING_NETS[0];
}

export function evaluateKeepnetCapacity(
  save: PlayerSaveState,
  incomingFishWeightKg = 0,
): {
  keepnet: KeepnetItem;
  currentWeightKg: number;
  currentCount: number;
  maxWeightKg: number;
  weightRatio: number;
  isFull: boolean;
  canFitIncoming: boolean;
  overflowReason?: string;
} {
  const keepnet = getEquippedKeepnet(save);
  const currentWeightKg =
    Math.round(save.keepnet.reduce((sum, f) => sum + f.weightKg, 0) * 100) / 100;
  const currentCount = save.keepnet.length;
  const weightRatio = Math.min(1, currentWeightKg / Math.max(0.1, keepnet.maxWeightKg));
  const isFull = currentWeightKg >= keepnet.maxWeightKg;

  const nextWeight = Math.round((currentWeightKg + incomingFishWeightKg) * 100) / 100;

  let overflowReason: string | undefined;
  if (incomingFishWeightKg > 0 && nextWeight > keepnet.maxWeightKg) {
    overflowReason = `Не хватает места в садке (${currentWeightKg.toFixed(1)} + ${incomingFishWeightKg.toFixed(2)} > ${keepnet.maxWeightKg} кг) — продайте улов или улучшите садок!`;
  }

  return {
    keepnet,
    currentWeightKg,
    currentCount,
    maxWeightKg: keepnet.maxWeightKg,
    weightRatio,
    isFull,
    canFitIncoming: !overflowReason,
    overflowReason,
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
  const behaviorStyle = getFishBehaviorStyle(species);
  const requiresLandingNet = shouldRequireLandingNet(weightKg, trophyRank);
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
    fishRunTimer: behaviorStyle === 'jerky_striker' ? 0.85 : 1.4,
    fishRunning: false,
    fishDirection: 0,
    slackTimer: 0,
    overTensionTimer: 0,
    behaviorStyle,
    isJumping: false,
    behaviorHint:
      behaviorStyle === 'acrobat_jumper'
        ? 'Резвый хищник — готовьтесь к свечкам!'
        : behaviorStyle === 'bottom_tank'
          ? 'Тяжёлая рыба — давит ко дну!'
          : behaviorStyle === 'jerky_striker'
            ? 'Дергает в стороны!'
            : 'Осторожно выводите из травы',
    requiresLandingNet,
    needsLandingNetNow: false,
    nettingRiskTimer: 0,
    status: 'active',
  };
}

/**
 * Pure helper to scoop a big fish near the bank using the equipped landing net («подсак»).
 */
export function attemptLandingNetCapture(
  fight: ActiveFightState,
  setup: EquippedSetup,
): ActiveFightState {
  if (fight.status !== 'active') return fight;
  const landingNet = getEquippedLandingNet(setup);
  if (!fight.needsLandingNetNow && fight.distanceM > landingNet.reachM + 0.35) {
    return fight;
  }
  return {
    ...fight,
    distanceM: 0,
    needsLandingNetNow: false,
    isJumping: false,
    status: 'landed',
  };
}

/**
 * Pure step function for realistic fish fighting (with species-specific behavior,
 * big-fish landing net staging, and sunken artifact snag retrieval) physics.
 */
export function stepFightPhysics(
  fight: ActiveFightState,
  setup: EquippedSetup,
  reeling: boolean,
  pullRodUp: boolean,
  dt: number,
  rng: () => number = Math.random,
  localCurrentStrength = 0,
): ActiveFightState {
  if (fight.status !== 'active') return fight;
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));

  const rod = ROD_BY_ID[setup.rodId];
  const reel = REEL_BY_ID[setup.reelId];
  const line = LINE_BY_ID[setup.lineId];
  if (!rod || !reel || !line) return fight;

  // Heavy sunken artifact retrieval: steady dead-weight resistance, no fish bursts or escapes
  if (fight.artifactId && ARTIFACT_BY_ID[fight.artifactId]) {
    const next = { ...fight, fishRunning: false, fishDirection: 0, isJumping: false };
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
  const style = next.behaviorStyle ?? getFishBehaviorStyle(species);
  next.behaviorStyle = style;
  const effectiveCapacityKg = Math.min(rod.maxLoadKg, line.strengthKg);
  const dragForceKg = reel.dragPowerKg * next.dragSetting;

  // Evaluate weak link and tackle overload ratio (near or exceeding rod/line/reel limits)
  const reelLimitKg = reel.dragPowerKg * 1.15;
  const weakLinkKg = Math.min(rod.maxLoadKg, line.strengthKg, reelLimitKg);
  const weakestGearLabel =
    rod.maxLoadKg <= line.strengthKg && rod.maxLoadKg <= reelLimitKg
      ? 'Удилище'
      : line.strengthKg <= reelLimitKg
        ? 'Леска'
        : 'Катушка';
  const fishLoadPotentialKg = next.weightKg * Math.max(0.45, species.fightPower);
  const overloadRatio = fishLoadPotentialKg / Math.max(0.5, weakLinkKg);
  const heavyControl = Math.min(
    0.28,
    (rod.specialization?.heavyFishBonus ?? 0) +
      (reel.specialization?.heavyFishBonus ?? 0) +
      (line.specialization?.heavyFishBonus ?? 0),
  );
  next.overloadRatio = Math.round(overloadRatio * 100) / 100;
  next.weakestGearLabel = weakestGearLabel;
  next.overloadWarning =
    overloadRatio > 1.05 ? 'overloaded' : overloadRatio >= 0.72 ? 'near_limit' : undefined;

  const isNearLimit = overloadRatio >= 0.72;
  const overloadIntensity = isNearLimit
    ? Math.max(0, overloadRatio - 0.72) * (1 - heavyControl)
    : 0;
  const overloadForceMult = 1 + Math.min(0.85, overloadIntensity * 0.75);
  const staminaResist = isNearLimit
    ? Math.max(0.35, 1 - Math.min(0.58, overloadIntensity * 0.55))
    : 1.0;
  const stripMult = isNearLimit ? 1 + Math.min(1.1, overloadIntensity * 0.9) : 1.0;
  const snapRate =
    overloadRatio > 1.05
      ? Math.min(2.3, 1.2 + (overloadRatio - 1.05) * 0.95 * (1 - heavyControl * 0.5))
      : isNearLimit
        ? 1.15
        : 1.0;

  // Species-specific burst / jump / deep-dive behavior (+ 5 unique rare river behaviors)
  const unique = species.uniqueBehavior;
  next.fishRunTimer -= clampedDt;
  if (next.fishRunTimer <= 0) {
    const staminaFrac = next.fishStamina / Math.max(1, next.maxStamina);
    const runBoost = overloadRatio > 1.05 ? 0.14 : isNearLimit ? 0.06 : 0;
    if (unique === 'suction_anchor') {
      const anchoring = staminaFrac > 0.1 && rng() < 0.52 + runBoost;
      next.fishRunning = anchoring;
      next.isJumping = false;
      next.fishRunTimer = anchoring ? 1.55 + rng() * 1.4 : 0.9 + rng() * 1.0;
      next.fishDirection = anchoring ? 0 : (rng() * 2 - 1) * 0.65;
      next.behaviorHint = anchoring
        ? 'Присосалась к камню! Потяните удилище вверх!'
        : 'Сорвалась с камня — выкачивайте!';
    } else if (unique === 'phantom_sprinter') {
      next.fishRunning = staminaFrac > 0.08 && rng() < 0.58 + staminaFrac * 0.3 + runBoost;
      next.isJumping = false;
      next.fishRunTimer = next.fishRunning ? 0.72 + rng() * 0.68 : 0.6 + rng() * 0.7;
      next.fishDirection = (next.fishDirection >= 0 ? -1 : 1) * (next.fishRunning ? 1.0 : 0.45);
      next.behaviorHint = next.fishRunning
        ? 'Спринт по течению с резким разворотом!'
        : 'Короткая пауза — выбирайте леску!';
    } else if (unique === 'boulder_acrobat') {
      next.fishRunning = staminaFrac > 0.08 && rng() < 0.55 + staminaFrac * 0.35 + runBoost;
      next.isJumping = next.fishRunning && next.distanceM > 2.4 && rng() < 0.78;
      next.fishRunTimer = next.fishRunning ? 0.65 + rng() * 0.85 : 0.7 + rng() * 0.9;
      next.fishDirection = (rng() * 2 - 1) * 1.0;
      next.behaviorHint = next.isJumping
        ? 'Серия свечек! Не давайте слабины!'
        : next.fishRunning
          ? 'Рывок за валуны!'
          : 'Передышка — подматывайте!';
    } else if (unique === 'current_glider') {
      next.fishRunning = staminaFrac > 0.12 && rng() < 0.5 + staminaFrac * 0.35 + runBoost;
      next.isJumping = false;
      next.fishRunTimer = next.fishRunning ? 1.45 + rng() * 1.35 : 1.05 + rng() * 1.25;
      next.fishDirection = (rng() * 2 - 1) * 0.95;
      next.behaviorHint = next.fishRunning
        ? 'Подставила бок течению — не форсируйте!'
        : 'Уходит по дуге — подбирайте слабину!';
    } else if (unique === 'surface_skitter') {
      next.fishRunning = staminaFrac > 0.1 && rng() < 0.56 + staminaFrac * 0.3 + runBoost;
      next.isJumping = next.fishRunning && rng() < 0.4;
      next.fishRunTimer = 0.42 + rng() * 0.52;
      next.fishDirection = (rng() * 2 - 1) * 0.96;
      next.behaviorHint = next.fishRunning
        ? 'Глиссирует по поверхности с тряской!'
        : 'Ведите плавно у самой плёнки!';
    } else if (style === 'acrobat_jumper') {
      next.fishRunning = staminaFrac > 0.1 && rng() < 0.45 + staminaFrac * 0.4 + runBoost;
      next.isJumping = next.fishRunning && next.distanceM > 3.2 && rng() < 0.55;
      next.fishRunTimer = next.fishRunning ? 0.75 + rng() * 1.05 : 0.85 + rng() * 1.1;
      next.fishDirection = (rng() * 2 - 1) * (next.fishRunning ? 1.0 : 0.55);
      next.behaviorHint = next.isJumping
        ? 'Свечка над водой! Держите натяжение!'
        : next.fishRunning
          ? 'Мощный боковой бросок!'
          : 'Передышка — подматывайте!';
    } else if (style === 'bottom_tank') {
      next.fishRunning = staminaFrac > 0.14 && rng() < 0.42 + staminaFrac * 0.35 + runBoost;
      next.isJumping = false;
      next.fishRunTimer = next.fishRunning ? 1.45 + rng() * 1.65 : 1.15 + rng() * 1.5;
      next.fishDirection = (rng() * 2 - 1) * 0.42;
      next.behaviorHint = next.fishRunning
        ? 'Давит ко дну — не перетяните леску!'
        : 'Упёрлась у дна — выкачивайте!';
    } else if (style === 'jerky_striker') {
      next.fishRunning = staminaFrac > 0.12 && rng() < 0.48 + staminaFrac * 0.35 + runBoost;
      next.isJumping = false;
      next.fishRunTimer = 0.55 + rng() * 0.75;
      next.fishDirection = (rng() * 2 - 1) * (next.fishRunning ? 0.92 : 0.45);
      next.behaviorHint = next.fishRunning ? 'Резкие рывки и тряска головой!' : 'Подтягивайте плавно';
    } else {
      next.fishRunning = staminaFrac > 0.14 && rng() < 0.32 + staminaFrac * 0.38 + runBoost;
      next.isJumping = false;
      next.fishRunTimer = next.fishRunning ? 1.0 + rng() * 1.35 : 1.2 + rng() * 1.6;
      next.fishDirection = (rng() * 2 - 1) * (next.fishRunning ? 0.85 : 0.35);
      next.behaviorHint = next.fishRunning ? 'Уходит в сторону камышей!' : 'Идёт к берегу';
    }
  }

  // Fish pull force in kg tailored by species archetype + overload escalation
  const staminaFactor = 0.35 + 0.65 * (next.fishStamina / Math.max(1, next.maxStamina));
  const suctionBroken = unique === 'suction_anchor' && pullRodUp;
  const burstMultiplier = next.fishRunning
    ? unique === 'suction_anchor'
      ? suctionBroken
        ? 0.95
        : 2.15
      : unique === 'phantom_sprinter'
        ? 2.12
        : unique === 'boulder_acrobat'
          ? 1.96
          : unique === 'surface_skitter'
            ? 1.88
            : style === 'bottom_tank'
              ? 1.98
              : style === 'acrobat_jumper'
                ? 1.88
                : 1.75
    : style === 'bottom_tank'
      ? 0.88
      : 0.7;
  const currentGliderMult = unique === 'current_glider' && next.fishRunning ? 1.9 : 1.0;
  const currentDragKg =
    Math.max(0, Math.min(1.25, localCurrentStrength)) *
    (0.45 + Math.min(1.8, next.weightKg * 0.18)) *
    currentGliderMult;
  const fishPullKg =
    next.weightKg * species.fightPower * staminaFactor * burstMultiplier * 0.72 * overloadForceMult +
    currentDragKg;

  // Player pull force (also capped subtly when rod/reel is near limit)
  const playerPullKg =
    (reeling ? dragForceKg : dragForceKg * 0.15) + (pullRodUp ? rod.maxLoadKg * 0.18 : 0);

  // Target tension (0..100) relative to weak link (rod/line/reel)
  const loadKg = fishPullKg + (reeling ? Math.min(dragForceKg, fishPullKg * 0.85 + 0.8) : 0);
  const rawTension = (loadKg / Math.max(1, effectiveCapacityKg)) * 92;
  const targetTension = Math.max(
    reeling ? 16 : 4,
    Math.min(115, rawTension + (pullRodUp ? 12 : 0)),
  );

  // Smooth tension response
  next.lineTension = next.lineTension + (targetTension - next.lineTension) * Math.min(1, clampedDt * 6.5);
  next.lineTension = Math.max(0, Math.min(100, next.lineTension));

  // Drain fish stamina when line is taut (slower when fish overpowers tackle or glides broadside)
  if (next.lineTension > 15) {
    const stoppingPowerRatio = Math.min(
      1.25,
      Math.max(0.35, (weakLinkKg * 1.1) / Math.max(0.8, fishLoadPotentialKg)),
    );
    const gliderConserve = unique === 'current_glider' && next.fishRunning ? 0.72 : 1.0;
    const drain =
      (next.lineTension * 0.35 + (reeling ? 10 : 3)) *
      staminaResist *
      stoppingPowerRatio *
      gliderConserve *
      clampedDt;
    next.fishStamina = Math.max(0, next.fishStamina - drain);
  }

  // Distance change
  if (reeling) {
    const netPull = playerPullKg - fishPullKg;
    if (netPull >= 0) {
      const pullSpeed = Math.max(1.2, (1.8 + netPull * 0.45) * reel.retrieveSpeed * (overloadRatio > 1.05 ? 0.72 : 1));
      next.distanceM = Math.max(0, next.distanceM - pullSpeed * clampedDt);
    } else {
      const stripSpeed = Math.min(5.8, Math.abs(netPull) * 0.45 * stripMult);
      next.distanceM = Math.min(next.initialDistanceM + 26, next.distanceM + stripSpeed * clampedDt);
    }
  } else if (next.fishRunning) {
    next.distanceM = Math.min(next.initialDistanceM + 26, next.distanceM + 2.4 * stripMult * clampedDt);
  }

  // Landing Net staging for large fish (>= 1.8 kg or trophy/legendary)
  const landingNet = getEquippedLandingNet(setup);
  if (next.requiresLandingNet) {
    if (next.distanceM <= landingNet.reachM) {
      next.needsLandingNetNow = true;
      next.distanceM = Math.max(1.85, next.distanceM);
      next.behaviorHint = 'Крупная рыба у берега — берите в подсак!';
      // Over-yanking a heavy fish at the bank without using the landing net risks hook pull
      if (reeling && next.lineTension > 76) {
        next.nettingRiskTimer = (next.nettingRiskTimer ?? 0) + clampedDt;
        const safetyMargin = next.weightKg <= landingNet.maxSafeWeightKg ? 4.8 : 3.2;
        if (next.nettingRiskTimer >= safetyMargin) {
          next.status = 'escaped';
          return next;
        }
      } else {
        next.nettingRiskTimer = Math.max(0, (next.nettingRiskTimer ?? 0) - clampedDt * 1.2);
      }
    } else {
      next.needsLandingNetNow = false;
    }
  } else if (next.distanceM <= 1.2) {
    // Small/medium fish can be lifted onto the pier directly without landing net
    next.distanceM = 0;
    next.status = 'landed';
    return next;
  }

  if (next.lineTension >= 95) {
    next.overTensionTimer += clampedDt * snapRate;
    if (next.overTensionTimer >= 1.45) {
      next.status = 'snapped';
      return next;
    }
  } else if (overloadRatio > 1.05 && next.lineTension >= 88) {
    next.overTensionTimer += clampedDt * snapRate * 0.55;
    if (next.overTensionTimer >= 1.45) {
      next.status = 'snapped';
      return next;
    }
  } else {
    next.overTensionTimer = Math.max(0, next.overTensionTimer - clampedDt * 1.4);
  }

  const slackLimit = style === 'acrobat_jumper' && next.isJumping ? 2.4 : 3.8;
  if (next.lineTension <= 7 && !reeling) {
    next.slackTimer += clampedDt;
    if (next.slackTimer >= slackLimit) {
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

  const entry = {
    uid: updatedCaught.uid,
    weightKg: updatedCaught.weightKg,
    lengthCm: updatedCaught.lengthCm,
    waterName: updatedCaught.waterName,
    spotLabel: updatedCaught.spotLabel,
    depthM: updatedCaught.depthM,
    caughtAt: updatedCaught.caughtAt,
    caughtDateIso: updatedCaught.caughtDateIso,
    trophyRank: updatedCaught.trophyRank,
  };
  const prevTop = Array.isArray(prevRec?.topCatches) ? prevRec.topCatches : [];
  const nextTopCatches = [...prevTop, entry]
    .sort((a, b) => b.weightKg - a.weightKg)
    .slice(0, 5);

  const nextDiary = {
    ...state.diary,
    [caught.speciesId]: {
      speciesId: caught.speciesId,
      caughtCount: (prevRec?.caughtCount ?? 0) + 1,
      maxWeightKg: isNewRecord ? caught.weightKg : prevRec.maxWeightKg,
      maxLengthCm: isNewRecord ? caught.lengthCm : prevRec.maxLengthCm,
      bestWaterName: isNewRecord ? caught.waterName : prevRec.bestWaterName,
      bestSpotLabel: isNewRecord ? caught.spotLabel : prevRec?.bestSpotLabel,
      bestDepthM: isNewRecord ? caught.depthM : prevRec?.bestDepthM,
      bestCaughtAt: isNewRecord ? caught.caughtAt : prevRec.bestCaughtAt,
      bestDateIso: isNewRecord ? caught.caughtDateIso : prevRec?.bestDateIso,
      bestTrophyRank: isNewRecord ? caught.trophyRank : prevRec.bestTrophyRank,
      topCatches: nextTopCatches,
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
