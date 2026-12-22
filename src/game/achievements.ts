import { ARTIFACT_CATALOG } from './data/artifacts';
import { FISH_CATALOG } from './data/fishCatalog';
import { WATER_BODIES } from './data/waters';
import { calculateLevelFromXp } from './fishingEngine';
import type { PlayerSaveState } from './types';

export type AchievementCategory = 'trophies' | 'exploration' | 'treasures' | 'mastery';

export interface AchievementSpec {
  id: string;
  category: AchievementCategory;
  title: string;
  description: string;
  target: number;
  unit?: string;
  rewardMoney: number;
  rewardXp: number;
  titleBadge?: string;
  measure: (save: PlayerSaveState) => number;
}

export interface AchievementEvaluation {
  spec: AchievementSpec;
  current: number;
  target: number;
  pct: number;
  unlocked: boolean;
  claimed: boolean;
  claimable: boolean;
}

export const ACHIEVEMENT_CATEGORIES: Array<{ id: 'all' | AchievementCategory; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'trophies', label: 'Трофеи' },
  { id: 'exploration', label: 'Водоёмы' },
  { id: 'treasures', label: 'Клады и раки' },
  { id: 'mastery', label: 'Мастерство' },
];

const RARE_SPECIES_IDS = new Set(FISH_CATALOG.filter((f) => f.isRareSpecial).map((f) => f.id));
const TOTAL_RARE_COUNT = Math.max(1, RARE_SPECIES_IDS.size);
const TOTAL_WATER_COUNT = Math.max(1, WATER_BODIES.length);
const TOTAL_ARTIFACT_COUNT = Math.max(1, ARTIFACT_CATALOG.length);

function countRareCaught(save: PlayerSaveState): number {
  let count = 0;
  for (const speciesId of Object.keys(save.diary ?? {})) {
    const rec = save.diary[speciesId];
    if (RARE_SPECIES_IDS.has(speciesId) && rec && rec.caughtCount > 0) {
      count += 1;
    }
  }
  return count;
}

function countTrophySpecies(save: PlayerSaveState): number {
  let count = 0;
  for (const rec of Object.values(save.diary ?? {})) {
    if (rec && (rec.bestTrophyRank === 'trophy' || rec.bestTrophyRank === 'legendary')) {
      count += 1;
    }
  }
  return count;
}

function getMaxWeightKg(save: PlayerSaveState): number {
  let max = 0;
  for (const rec of Object.values(save.diary ?? {})) {
    if (rec && rec.maxWeightKg > max) {
      max = rec.maxWeightKg;
    }
  }
  return Math.round(max * 10) / 10;
}

function countDistinctSpeciesCaught(save: PlayerSaveState): number {
  let count = 0;
  for (const rec of Object.values(save.diary ?? {})) {
    if (rec && rec.caughtCount > 0) count += 1;
  }
  return count;
}

function getTotalCrayfish(save: PlayerSaveState): number {
  if (typeof save.totalCrayfishCaught === 'number' && Number.isFinite(save.totalCrayfishCaught)) {
    return save.totalCrayfishCaught;
  }
  return (save.crayfishCatch ?? []).reduce((sum, item) => sum + (item.count ?? 1), 0);
}

export const ACHIEVEMENT_CATALOG: AchievementSpec[] = [
  // ---- Rare Trophies ----
  {
    id: 'ach_first_trophy',
    category: 'trophies',
    title: 'Первое трофейное фото',
    description: 'Поймайте рыбу ранга «Трофей» или «Легендарная».',
    target: 1,
    rewardMoney: 1200,
    rewardXp: 180,
    titleBadge: 'Трофейщик',
    measure: countTrophySpecies,
  },
  {
    id: 'ach_heavyweight_10',
    category: 'trophies',
    title: 'Десятикилограммовый гигант',
    description: 'Выведите трофей весом не менее 10 кг.',
    target: 10,
    unit: 'кг',
    rewardMoney: 2500,
    rewardXp: 320,
    titleBadge: 'Покоритель глубин',
    measure: getMaxWeightKg,
  },
  {
    id: 'ach_first_rare',
    category: 'trophies',
    title: 'Редкая добыча',
    description: 'Поймайте любой редкий вид водоёма.',
    target: 1,
    rewardMoney: 3000,
    rewardXp: 400,
    titleBadge: 'Искатель редкостей',
    measure: countRareCaught,
  },
  {
    id: 'ach_five_rare',
    category: 'trophies',
    title: 'Охотник за легендами',
    description: 'Впишите в дневник 5 разных редких видов.',
    target: 5,
    rewardMoney: 8500,
    rewardXp: 900,
    titleBadge: 'Охотник за легендами',
    measure: countRareCaught,
  },
  {
    id: 'ach_all_rare',
    category: 'trophies',
    title: 'Повелитель всех легенд',
    description: `Соберите все ${TOTAL_RARE_COUNT} редких видов со всех водоёмов.`,
    target: TOTAL_RARE_COUNT,
    rewardMoney: 25000,
    rewardXp: 2200,
    titleBadge: 'Легенда водоёмов',
    measure: countRareCaught,
  },

  // ---- Exploration ----
  {
    id: 'ach_waters_3',
    category: 'exploration',
    title: 'Разведчик округи',
    description: 'Откройте доступ к 3 водоёмам.',
    target: 3,
    rewardMoney: 1500,
    rewardXp: 200,
    measure: (save) => (save.unlockedWaterIds ?? []).length,
  },
  {
    id: 'ach_waters_6',
    category: 'exploration',
    title: 'Дальние берега',
    description: 'Откройте доступ к 6 водоёмам.',
    target: 6,
    rewardMoney: 4500,
    rewardXp: 520,
    titleBadge: 'Странник',
    measure: (save) => (save.unlockedWaterIds ?? []).length,
  },
  {
    id: 'ach_waters_all',
    category: 'exploration',
    title: 'Хозяин всех берегов',
    description: `Откройте все ${TOTAL_WATER_COUNT} водоёмов на карте.`,
    target: TOTAL_WATER_COUNT,
    rewardMoney: 12000,
    rewardXp: 1200,
    titleBadge: 'Следопыт',
    measure: (save) => (save.unlockedWaterIds ?? []).length,
  },
  {
    id: 'ach_vehicles_3',
    category: 'exploration',
    title: 'Свой автопарк',
    description: 'Соберите в гараже 3 вида техники.',
    target: 3,
    rewardMoney: 5000,
    rewardXp: 550,
    titleBadge: 'Вездеходчик',
    measure: (save) => (save.ownedVehicleIds ?? []).length,
  },
  {
    id: 'ach_npc_tips_3',
    category: 'exploration',
    title: 'Знакомства на берегу',
    description: 'Выведайте секреты о клёве у 3 рыбаков.',
    target: 3,
    rewardMoney: 2200,
    rewardXp: 280,
    measure: (save) => (save.npcBribedIds ?? []).length,
  },

  // ---- Treasures & Crayfish ----
  {
    id: 'ach_artifact_1',
    category: 'treasures',
    title: 'Первая находка со дна',
    description: 'Поднимите любой затопленный артефакт.',
    target: 1,
    rewardMoney: 900,
    rewardXp: 140,
    measure: (save) => (save.foundArtifactIds ?? []).length,
  },
  {
    id: 'ach_artifact_6',
    category: 'treasures',
    title: 'Кладоискатель',
    description: 'Найдите 6 уникальных артефактов.',
    target: 6,
    rewardMoney: 4000,
    rewardXp: 480,
    titleBadge: 'Кладоискатель',
    measure: (save) => (save.foundArtifactIds ?? []).length,
  },
  {
    id: 'ach_artifact_all',
    category: 'treasures',
    title: 'Хранитель музея',
    description: `Соберите коллекцию из всех ${TOTAL_ARTIFACT_COUNT} артефактов.`,
    target: TOTAL_ARTIFACT_COUNT,
    rewardMoney: 16000,
    rewardXp: 1500,
    titleBadge: 'Хранитель дна',
    measure: (save) => (save.foundArtifactIds ?? []).length,
  },
  {
    id: 'ach_crayfish_10',
    category: 'treasures',
    title: 'Рачий промысел',
    description: 'Выловите 10 раков с помощью раколовок.',
    target: 10,
    unit: 'шт.',
    rewardMoney: 2000,
    rewardXp: 260,
    titleBadge: 'Раколов',
    measure: getTotalCrayfish,
  },

  // ---- Mastery ----
  {
    id: 'ach_fish_25',
    category: 'mastery',
    title: 'Уверенный старт',
    description: 'Поймайте в сумме 25 рыб.',
    target: 25,
    rewardMoney: 1400,
    rewardXp: 200,
    measure: (save) => save.totalFishCaught ?? 0,
  },
  {
    id: 'ach_species_10',
    category: 'mastery',
    title: 'Знаток ихтиофауны',
    description: 'Запишите в дневник 10 разных видов рыб.',
    target: 10,
    rewardMoney: 1800,
    rewardXp: 240,
    measure: countDistinctSpeciesCaught,
  },
  {
    id: 'ach_species_20',
    category: 'mastery',
    title: 'Опытный ихтиолог',
    description: 'Запишите в дневник 20 разных видов рыб.',
    target: 20,
    rewardMoney: 5500,
    rewardXp: 650,
    titleBadge: 'Ихтиолог',
    measure: countDistinctSpeciesCaught,
  },
  {
    id: 'ach_species_35',
    category: 'mastery',
    title: 'Академик водоёмов',
    description: 'Запишите в дневник 35 разных видов рыб.',
    target: 35,
    rewardMoney: 15000,
    rewardXp: 1600,
    titleBadge: 'Академик вод',
    measure: countDistinctSpeciesCaught,
  },
  {
    id: 'ach_level_10',
    category: 'mastery',
    title: 'Опытный рыболов',
    description: 'Достигните 10 уровня рыболова.',
    target: 10,
    unit: 'ур.',
    rewardMoney: 4500,
    rewardXp: 600,
    titleBadge: 'Мастер',
    measure: (save) => calculateLevelFromXp(save.xp ?? 0).level,
  },
  {
    id: 'ach_money_50k',
    category: 'mastery',
    title: 'Промысловый капитал',
    description: 'Заработайте за всё время 50 000 ₽.',
    target: 50000,
    unit: '₽',
    rewardMoney: 6000,
    rewardXp: 700,
    titleBadge: 'Промысловик',
    measure: (save) => save.totalMoneyEarned ?? 0,
  },
];

export function evaluateAchievement(spec: AchievementSpec, save: PlayerSaveState): AchievementEvaluation {
  const raw = Math.max(0, spec.measure(save));
  const current = Math.min(spec.target, raw);
  const pct = Math.min(100, Math.round((current / Math.max(0.001, spec.target)) * 100));
  const unlocked = raw >= spec.target;
  const claimed = Boolean(save.claimedAchievementIds?.includes(spec.id));
  return {
    spec,
    current,
    target: spec.target,
    pct,
    unlocked,
    claimed,
    claimable: unlocked && !claimed,
  };
}

export function evaluateAllAchievements(save: PlayerSaveState): AchievementEvaluation[] {
  return ACHIEVEMENT_CATALOG.map((spec) => evaluateAchievement(spec, save));
}

export function countClaimableAchievements(save: PlayerSaveState): number {
  return evaluateAllAchievements(save).filter((a) => a.claimable).length;
}

export function countUnlockedAchievements(save: PlayerSaveState): number {
  return evaluateAllAchievements(save).filter((a) => a.unlocked).length;
}

export function getUnlockedTitleBadges(save: PlayerSaveState): string[] {
  const claimedIds = new Set(save.claimedAchievementIds ?? []);
  const badges: string[] = [];
  for (const spec of ACHIEVEMENT_CATALOG) {
    if (spec.titleBadge && claimedIds.has(spec.id)) {
      badges.push(spec.titleBadge);
    }
  }
  return badges;
}

export function claimAchievementReward(
  save: PlayerSaveState,
  achievementId: string,
): { nextState: PlayerSaveState; claimed: boolean; rewardLabel: string } {
  const spec = ACHIEVEMENT_CATALOG.find((a) => a.id === achievementId);
  if (!spec) return { nextState: save, claimed: false, rewardLabel: '' };

  const ev = evaluateAchievement(spec, save);
  if (!ev.claimable) return { nextState: save, claimed: false, rewardLabel: '' };

  const nextXp = (save.xp ?? 0) + spec.rewardXp;
  const { level } = calculateLevelFromXp(nextXp);
  const nextClaimed = [...(save.claimedAchievementIds ?? []), spec.id];

  const parts = [
    `${spec.rewardMoney.toLocaleString('ru-RU')} ₽`,
    `+${spec.rewardXp} XP`,
  ];
  if (spec.titleBadge) {
    parts.push(`титул «${spec.titleBadge}»`);
  }

  return {
    nextState: {
      ...save,
      money: save.money + spec.rewardMoney,
      totalMoneyEarned: (save.totalMoneyEarned ?? 0) + spec.rewardMoney,
      xp: nextXp,
      level,
      claimedAchievementIds: nextClaimed,
    },
    claimed: true,
    rewardLabel: `${spec.title}: ${parts.join(' · ')}`,
  };
}
