import type { FishSpecies, Season, TimeOfDay, WaterBody, WeatherCondition, WeatherState, WindDirection } from './types';

export const WIND_DIRECTIONS: WindDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export const WIND_DIRECTION_LABELS: Record<WindDirection, string> = {
  N: 'С',
  NE: 'СВ',
  E: 'В',
  SE: 'ЮВ',
  S: 'Ю',
  SW: 'ЮЗ',
  W: 'З',
  NW: 'СЗ',
};

export const WIND_DIRECTION_FULL_LABELS: Record<WindDirection, string> = {
  N: 'Северный',
  NE: 'Северо-восточный',
  E: 'Восточный',
  SE: 'Юго-восточный',
  S: 'Южный',
  SW: 'Юго-западный',
  W: 'Западный',
  NW: 'Северо-западный',
};

export const WIND_DIRECTION_ARROWS: Record<WindDirection, string> = {
  N: '↓',
  NE: '↙',
  E: '←',
  SE: '↖',
  S: '↑',
  SW: '↗',
  W: '→',
  NW: '↘',
};

/**
 * Classifies how wind direction affects fishing comfort and food drift:
 * SW/W/S bring warmer fronts & oxygenated onshore ripple; N/NE/E carry cold offshore air.
 */
export function getWindThermalKind(dir?: WindDirection): 'warm_onshore' | 'neutral' | 'cold_offshore' {
  if (!dir) return 'neutral';
  if (dir === 'SW' || dir === 'W' || dir === 'S') return 'warm_onshore';
  if (dir === 'N' || dir === 'NE' || dir === 'E') return 'cold_offshore';
  return 'neutral';
}

export function getWindDirectionEffectLabel(dir?: WindDirection): string {
  const kind = getWindThermalKind(dir);
  if (kind === 'warm_onshore') return 'нагонный · тёплый';
  if (kind === 'cold_offshore') return 'отжимной · холодный';
  return 'боковой · умеренный';
}

export function pickWindDirection(
  condition: WeatherCondition,
  season: Season,
  rng: () => number = Math.random,
): WindDirection {
  const r = rng();
  if (condition === 'storm') {
    // Storms typically swing from SW/W/NW
    const stormDirs: WindDirection[] = ['SW', 'W', 'NW', 'S'];
    return stormDirs[Math.floor(r * stormDirs.length) % stormDirs.length];
  }
  if (condition === 'clear' && season === 'winter') {
    // Crisp high-pressure winter anticyclones favor N/NE/E
    const coldDirs: WindDirection[] = ['N', 'NE', 'E', 'NW'];
    return coldDirs[Math.floor(r * coldDirs.length) % coldDirs.length];
  }
  if (condition === 'rain') {
    const rainDirs: WindDirection[] = ['SW', 'W', 'SE', 'S'];
    return rainDirs[Math.floor(r * rainDirs.length) % rainDirs.length];
  }
  return WIND_DIRECTIONS[Math.floor(r * WIND_DIRECTIONS.length) % WIND_DIRECTIONS.length];
}

export function shiftWindDirection(
  current: WindDirection | undefined,
  rng: () => number = Math.random,
): WindDirection {
  if (!current) return WIND_DIRECTIONS[Math.floor(rng() * WIND_DIRECTIONS.length) % WIND_DIRECTIONS.length];
  const idx = WIND_DIRECTIONS.indexOf(current);
  const step = rng() < 0.25 ? -1 : rng() < 0.5 ? 1 : 0;
  return WIND_DIRECTIONS[(idx + step + WIND_DIRECTIONS.length) % WIND_DIRECTIONS.length];
}

/**
 * Real barometric pressure-jump multiplier:
 * - Sharp jumps (|delta| >= 6 mmHg) temporarily shut down cautious peaceful fish,
 *   while moderate drops (-2..-5 mmHg) trigger feeding frenzies in predators.
 * - Steady pressure (|delta| <= 1 mmHg) strongly favors peaceful species.
 */
export function computePressureJumpMultiplier(
  deltaMmHg: number | undefined,
  pressureTrend: WeatherState['pressureTrend'],
  species: Pick<FishSpecies, 'predator' | 'wariness'>,
): number {
  const delta = typeof deltaMmHg === 'number' && Number.isFinite(deltaMmHg) ? deltaMmHg : 0;
  const absDelta = Math.abs(delta);

  if (absDelta >= 7) {
    // Severe barometric shock — fish hug the bottom except opportunistic ambush predators
    if (species.predator && delta < 0) return 0.88;
    return Math.max(0.58, 0.72 - species.wariness * 0.14);
  }
  if (absDelta >= 4) {
    if (delta < 0 && species.predator) return 1.18; // Pre-front predator rush!
    if (delta > 0 && species.predator) return 0.9;
    return delta < 0 ? 0.84 : 0.8;
  }
  if (absDelta <= 1.5 && pressureTrend === 'steady') {
    return species.predator ? 1.03 : 1.14;
  }
  if (delta < -1.5 && species.predator) {
    return 1.1;
  }
  return 1.0;
}

/**
 * Wind direction + speed multiplier:
 * Warm onshore breezes (SW/W/S) push insect drift & warm surface water -> active fish.
 * Cold offshore winds (N/NE/E) above 3 m/s chill the shallows and suppress surface/peaceful bite.
 */
export function computeWindDirectionMultiplier(
  windDirection: WindDirection | undefined,
  windSpeedMs: number,
  species: Pick<FishSpecies, 'predator' | 'feedingLayer' | 'preferredSeasons'>,
): number {
  if (!windDirection) return 1.0;
  const kind = getWindThermalKind(windDirection);
  const strengthFactor = Math.min(1, Math.max(0, (windSpeedMs - 0.8) / 6.5));
  const coldTolerant = species.preferredSeasons.includes('winter');

  if (kind === 'warm_onshore') {
    if (windSpeedMs > 9.5) return species.feedingLayer === 'bottom' ? 1.05 : 0.9;
    return 1 + strengthFactor * (species.feedingLayer === 'surface' ? 0.18 : 0.12);
  }
  if (kind === 'cold_offshore') {
    if (coldTolerant && species.predator) {
      return 1 + strengthFactor * 0.04;
    }
    const penalty = species.feedingLayer === 'surface' ? 0.22 : species.predator ? 0.08 : 0.15;
    return Math.max(0.72, 1 - strengthFactor * penalty);
  }
  return 1.0;
}

export function getTimeOfDayFromHour(hour: number): TimeOfDay {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 10) return 'dawn';
  if (h >= 10 && h < 17.5) return 'day';
  if (h >= 17.5 && h < 21.5) return 'dusk';
  return 'night';
}

/**
 * Computes a smooth 0..100 hourly bite activity factor combining
 * solar dawn/dusk peaks, season, pressure jump stability, and wind direction.
 */
export function computeHourlyBiteFactor(
  hour: number,
  weather: WeatherState,
  water?: Pick<WaterBody, 'featureMorningBoost'>,
): number {
  const h = ((hour % 24) + 24) % 24;
  // Classic twin-peak circadian curve (dawn ~6:30, dusk ~19:30, secondary midday/night dips)
  const dawnPeak = Math.exp(-Math.pow((h - 6.5) / 2.2, 2));
  const duskPeak = Math.exp(-Math.pow((h - 19.5) / 2.3, 2));
  const middayCurve =
    weather.season === 'winter'
      ? Math.exp(-Math.pow((h - 12.5) / 3.0, 2)) * 0.65 // winter midday sun warms bite
      : weather.condition === 'clear' && weather.season === 'summer'
        ? -0.22 * Math.exp(-Math.pow((h - 13.5) / 2.8, 2)) // hot summer noon slump
        : 0.14 * Math.exp(-Math.pow((h - 13.0) / 3.4, 2));
  const nightActivity =
    weather.season === 'summer'
      ? 0.2 * Math.exp(-Math.pow(((h + 12) % 24) - 12, 2) / 14)
      : 0.05;

  let base = 44 + (dawnPeak * 34 + duskPeak * 32) + middayCurve * 26 + nightActivity * 20;

  if (water?.featureMorningBoost && (dawnPeak > 0.45 || duskPeak > 0.45)) {
    base += water.featureMorningBoost * 35;
  }

  // Barometric stability + pressure jump impact
  const delta = weather.pressureDeltaMmHg ?? 0;
  const absDelta = Math.abs(delta);
  if (absDelta >= 7) base -= 16;
  else if (absDelta >= 4) base += delta < 0 ? -4 : -8;
  else if (absDelta <= 1.5 && weather.pressureTrend === 'steady') base += 9;
  else if (delta < -1.5) base += 4;

  // Optimal pressure window bonus
  if (weather.pressureMmHg >= 748 && weather.pressureMmHg <= 762) base += 6;
  else if (weather.pressureMmHg < 738 || weather.pressureMmHg > 772) base -= 10;

  // Wind direction & speed
  const windKind = getWindThermalKind(weather.windDirection);
  if (windKind === 'warm_onshore' && weather.windSpeedMs >= 1.2 && weather.windSpeedMs <= 7.5) {
    base += 8;
  } else if (windKind === 'cold_offshore' && weather.windSpeedMs >= 2.5) {
    base -= 9;
  }

  return Math.max(12, Math.min(98, Math.round(base)));
}

export interface HourlyBitePoint {
  hour: number;
  label: string;
  activity: number; // 0..100
  isCurrent: boolean;
}

export function computeHourlyBiteCurve(
  weather: WeatherState,
  water?: Pick<WaterBody, 'featureMorningBoost'>,
): HourlyBitePoint[] {
  const curHourRaw = typeof weather.timeHours === 'number' ? weather.timeHours : 12;
  const curHour = Math.floor(((curHourRaw % 24) + 24) % 24);
  const points: HourlyBitePoint[] = [];
  for (let h = 0; h < 24; h++) {
    points.push({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      activity: computeHourlyBiteFactor(h, weather, water),
      isCurrent: h === curHour,
    });
  }
  return points;
}

export function formatPressureDelta(deltaMmHg?: number): string {
  const d = typeof deltaMmHg === 'number' && Number.isFinite(deltaMmHg) ? Math.round(deltaMmHg) : 0;
  if (d === 0) return '0 мм';
  return `${d > 0 ? '+' : ''}${d} мм`;
}

export function describePressureJump(deltaMmHg?: number): { label: string; tone: 'good' | 'neutral' | 'warn' } {
  const d = typeof deltaMmHg === 'number' && Number.isFinite(deltaMmHg) ? deltaMmHg : 0;
  if (Math.abs(d) >= 7) {
    return { label: d < 0 ? 'Резкий обвал!' : 'Резкий скачок!', tone: 'warn' };
  }
  if (Math.abs(d) >= 4) {
    return { label: d < 0 ? 'Спад давления' : 'Рост давления', tone: 'neutral' };
  }
  if (Math.abs(d) <= 1.5) {
    return { label: 'Ровно', tone: 'good' };
  }
  return { label: d < 0 ? 'Плавный спад' : 'Плавный рост', tone: 'good' };
}
