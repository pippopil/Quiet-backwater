import { LAKE_CENTER_X, LAKE_CENTER_Z } from './engine3d/worldPhysics';
import type { EchoSounderItem, WaterBody, WaterDeepPit } from './types';

export const WATER_DEEP_PITS: WaterDeepPit[] = [
  {
    id: 'pit_zarechye_sump',
    waterId: 'zarechye_pond',
    name: 'Иловая западина',
    x: -14,
    z: -34,
    radiusM: 9.5,
    depthBoostM: 2.3,
    catfishBonus: 1.15,
  },
  {
    id: 'pit_svetlaya_eddy',
    waterId: 'svetlaya_river',
    name: 'Омут за перекатом',
    x: 16,
    z: -38,
    radiusM: 10.5,
    depthBoostM: 3.6,
    catfishBonus: 1.65,
  },
  {
    id: 'pit_glukhoe_peat',
    waterId: 'glukhoe_peat',
    name: 'Чёрный провал',
    x: -12,
    z: -48,
    radiusM: 12.0,
    depthBoostM: 4.1,
    catfishBonus: 1.55,
  },
  {
    id: 'pit_sosnovka_channel',
    waterId: 'sosnovka_reservoir',
    name: 'Затопленное русло (яма)',
    x: 10,
    z: -46,
    radiusM: 13.5,
    depthBoostM: 5.2,
    catfishBonus: 1.85,
  },
  {
    id: 'pit_ilmen_som_1',
    waterId: 'volga_ilmen',
    name: 'Сомовья яма «Старица»',
    x: -8,
    z: -40,
    radiusM: 14.0,
    depthBoostM: 6.4,
    catfishBonus: 2.15,
  },
  {
    id: 'pit_ilmen_som_2',
    waterId: 'volga_ilmen',
    name: 'Глухой омут с коряжником',
    x: 22,
    z: -56,
    radiusM: 12.5,
    depthBoostM: 7.2,
    catfishBonus: 2.25,
  },
  {
    id: 'pit_mokhovoe_bog',
    waterId: 'mokhovoe_swamp',
    name: 'Торфяная воронка',
    x: 6,
    z: -44,
    radiusM: 11.0,
    depthBoostM: 3.8,
    catfishBonus: 1.45,
  },
  {
    id: 'pit_skalistaya_ledge',
    waterId: 'karelian_skalistaya',
    name: 'Каменистый свал',
    x: -18,
    z: -52,
    radiusM: 13.0,
    depthBoostM: 5.8,
    catfishBonus: 1.4,
  },
  {
    id: 'pit_taiga_whirlpool',
    waterId: 'siberian_taiga_river',
    name: 'Тайменевый улов (яма)',
    x: 14,
    z: -50,
    radiusM: 13.5,
    depthBoostM: 6.0,
    catfishBonus: 1.75,
  },
  {
    id: 'pit_caspian_som_1',
    waterId: 'caspian_delta',
    name: 'Волжская сомовья яма',
    x: -10,
    z: -42,
    radiusM: 15.0,
    depthBoostM: 7.8,
    catfishBonus: 2.35,
  },
  {
    id: 'pit_caspian_som_2',
    waterId: 'caspian_delta',
    name: 'Раскатный желоб',
    x: 20,
    z: -58,
    radiusM: 14.0,
    depthBoostM: 8.4,
    catfishBonus: 2.4,
  },
  {
    id: 'pit_polar_trench',
    waterId: 'polar_fjord',
    name: 'Арктическая впадина',
    x: 0,
    z: -56,
    radiusM: 15.5,
    depthBoostM: 9.2,
    catfishBonus: 1.35,
  },
];

export function getDeepPitsForWater(waterId: string): WaterDeepPit[] {
  return WATER_DEEP_PITS.filter((p) => p.waterId === waterId);
}

export interface DepthEvaluation {
  depthM: number;
  inPit: boolean;
  pitName: string | null;
  catfishPitBonus: number;
  pitProximity: number; // 0..1
}

export function evaluateDepthAtPoint(
  water: WaterBody,
  worldX: number,
  worldZ: number,
  baseDepthM: number,
): DepthEvaluation {
  const pits = getDeepPitsForWater(water.id);
  let bestDepth = Math.max(0.8, baseDepthM);
  let inPit = false;
  let pitName: string | null = null;
  let catfishPitBonus = 1.0;
  let pitProximity = 0;

  for (const pit of pits) {
    const dist = Math.hypot(worldX - pit.x, worldZ - pit.z);
    if (dist < pit.radiusM * 1.45) {
      const prox = Math.max(0, 1 - dist / (pit.radiusM * 1.45));
      if (prox > pitProximity) pitProximity = prox;
    }
    if (dist <= pit.radiusM) {
      const t = 1 - dist / pit.radiusM;
      const smooth = t * t * (3 - 2 * t);
      const pitDepth = Math.min(water.maxDepthM + 4.5, baseDepthM + pit.depthBoostM * smooth);
      if (pitDepth > bestDepth) {
        bestDepth = pitDepth;
      }
      if (smooth > 0.25) {
        inPit = true;
        pitName = pit.name;
        catfishPitBonus = Math.max(catfishPitBonus, 1 + (pit.catfishBonus - 1) * Math.min(1, smooth + 0.2));
      }
    }
  }

  return {
    depthM: Math.round(bestDepth * 10) / 10,
    inPit,
    pitName,
    catfishPitBonus,
    pitProximity,
  };
}

export interface SonarFishBlip {
  xFrac: number; // 0..1 across screen
  depthFrac: number; // 0..1 relative to displayMaxDepth
  size: 'small' | 'medium' | 'large' | 'monster';
  isBottomPredator: boolean;
}

export interface SonarProfile {
  displayMaxDepthM: number;
  currentDepthM: number;
  inPit: boolean;
  pitName: string | null;
  bottomSamples: number[]; // length 32 normalized depth 0..1
  pitMask: boolean[]; // length 32
  fishBlips: SonarFishBlip[];
  thermoclineFrac: number | null; // 0..1
  waterTempC: number;
  hasCatfishSignal: boolean;
  castTargetLabel: string;
  sideScanLeft?: number[]; // length 24 bottom reflectivity 0..1
  sideScanRight?: number[]; // length 24 bottom reflectivity 0..1
  sideScanPitSide?: 'left' | 'right' | 'center' | null;
}

export function buildSonarProfile(
  water: WaterBody,
  sonar: EchoSounderItem,
  worldX: number,
  worldZ: number,
  baseDepthM: number,
  waterTempC: number,
  elapsedSec: number,
  castDistanceM = 18,
  hasActiveSchoolNearby = false,
): SonarProfile {
  const sampleCount = 32;
  const bottomDepths: number[] = [];
  const pitMask: boolean[] = [];

  // Scan transect from shore/angler toward lake center or around current cast point
  const dx = LAKE_CENTER_X - worldX;
  const dz = LAKE_CENTER_Z - worldZ;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  const rightX = -dirZ;
  const rightZ = dirX;
  const scanHalf = Math.min(sonar.scanRangeM * 0.5, 22);

  let maxSampleDepth = baseDepthM + 1.5;
  for (let i = 0; i < sampleCount; i++) {
    const frac = i / (sampleCount - 1);
    const offset = (frac - 0.5) * scanHalf * 2;
    const sx = worldX + dirX * offset;
    const sz = worldZ + dirZ * offset;
    const waveMod = Math.sin(frac * 7.5 + elapsedSec * 0.25 + castDistanceM * 0.1) * 0.28;
    const localBase = Math.max(1.0, baseDepthM + (frac - 0.45) * 1.4 + waveMod);
    const ev = evaluateDepthAtPoint(water, sx, sz, localBase);
    bottomDepths.push(ev.depthM);
    pitMask.push(ev.inPit);
    if (ev.depthM > maxSampleDepth) maxSampleDepth = ev.depthM;
  }

  const centerEval = evaluateDepthAtPoint(water, worldX, worldZ, baseDepthM);
  const displayMaxDepthM = Math.max(
    4,
    Math.min(sonar.maxDepthM, Math.ceil(Math.max(maxSampleDepth, centerEval.depthM) * 1.2)),
  );

  const bottomSamples = bottomDepths.map((d) =>
    Math.max(0.08, Math.min(0.98, d / displayMaxDepthM)),
  );

  const fishBlips: SonarFishBlip[] = [];
  const hasCatfishSpecies =
    water.speciesIds.includes('catfish') || water.speciesIds.includes('rare_albino_catfish');

  if (sonar.showFishDots || sonar.showFishArcs) {
    const baseFishCount = hasActiveSchoolNearby ? 6 : 3;
    const extraPitFish = centerEval.inPit && hasCatfishSpecies ? 2 : 0;
    const total = Math.min(sonar.tier * 2 + 2, baseFishCount + extraPitFish);

    for (let i = 0; i < total; i++) {
      const seed = (i + 1) * 3.17 + Math.floor(elapsedSec * 0.35) * 0.17;
      const xFrac = ((Math.sin(seed * 2.13) * 0.5 + 0.5) * 0.86 + 0.07 + elapsedSec * (0.04 + (i % 3) * 0.015)) % 0.92 + 0.04;
      const sampleIdx = Math.min(sampleCount - 1, Math.max(0, Math.round(xFrac * (sampleCount - 1))));
      const localBottom = bottomSamples[sampleIdx];
      const isCatfishSlot = extraPitFish > 0 && i >= total - extraPitFish;
      const depthFrac = isCatfishSlot
        ? Math.max(0.25, localBottom - 0.06 - (i % 2) * 0.05)
        : Math.max(0.14, localBottom * (0.28 + ((Math.cos(seed * 4.1) * 0.5 + 0.5) * 0.58)));

      fishBlips.push({
        xFrac,
        depthFrac,
        size: isCatfishSlot ? 'monster' : i % 3 === 0 ? 'large' : i % 2 === 0 ? 'medium' : 'small',
        isBottomPredator: isCatfishSlot,
      });
    }
  }

  // Lateral SideScan reflectivity (left/right channels perpendicular to cast line)
  let sideScanLeft: number[] | undefined;
  let sideScanRight: number[] | undefined;
  let sideScanPitSide: SonarProfile['sideScanPitSide'] = null;

  if (sonar.showSideScan) {
    const sideCount = 24;
    sideScanLeft = [];
    sideScanRight = [];
    let leftPitHits = 0;
    let rightPitHits = 0;
    const lateralRange = Math.min(28, sonar.scanRangeM * 0.52);

    for (let i = 0; i < sideCount; i++) {
      const frac = (i + 1) / sideCount;
      const dLat = frac * lateralRange;
      const evL = evaluateDepthAtPoint(water, worldX - rightX * dLat, worldZ - rightZ * dLat, baseDepthM);
      const evR = evaluateDepthAtPoint(water, worldX + rightX * dLat, worldZ + rightZ * dLat, baseDepthM);

      const ridgeL = Math.max(0, Math.sin(frac * 18 + worldX * 0.25 + elapsedSec * 0.2)) * 0.22;
      const ridgeR = Math.max(0, Math.cos(frac * 16 + worldZ * 0.22 + elapsedSec * 0.2)) * 0.22;
      const lVal = Math.min(1, 0.22 + evL.pitProximity * 0.55 + (evL.inPit ? 0.28 : 0) + ridgeL);
      const rVal = Math.min(1, 0.22 + evR.pitProximity * 0.55 + (evR.inPit ? 0.28 : 0) + ridgeR);

      if (evL.inPit) leftPitHits++;
      if (evR.inPit) rightPitHits++;
      sideScanLeft.push(Math.round(lVal * 100) / 100);
      sideScanRight.push(Math.round(rVal * 100) / 100);
    }

    if (centerEval.inPit) sideScanPitSide = 'center';
    else if (leftPitHits > rightPitHits && leftPitHits > 0) sideScanPitSide = 'left';
    else if (rightPitHits > 0) sideScanPitSide = 'right';
  }

  const thermoclineFrac =
    sonar.showThermocline && centerEval.depthM >= 4.2
      ? Math.max(0.32, Math.min(0.68, 0.48 + (waterTempC - 14) * 0.008))
      : null;

  const hasCatfishSignal =
    Boolean(sonar.showDeepPits && sonar.showSpeciesHint && centerEval.inPit && hasCatfishSpecies);

  return {
    displayMaxDepthM,
    currentDepthM: Math.min(sonar.maxDepthM, centerEval.depthM),
    inPit: centerEval.inPit,
    pitName: sonar.showDeepPits ? centerEval.pitName : null,
    bottomSamples,
    pitMask: sonar.showDeepPits ? pitMask : pitMask.map(() => false),
    fishBlips,
    thermoclineFrac,
    waterTempC,
    hasCatfishSignal,
    castTargetLabel:
      centerEval.inPit && sonar.showDeepPits
        ? centerEval.pitName ?? 'Глубокая яма'
        : centerEval.depthM >= 5.5
          ? 'Свал / глубина'
          : 'Бровка / плато',
    sideScanLeft,
    sideScanRight,
    sideScanPitSide,
  };
}
