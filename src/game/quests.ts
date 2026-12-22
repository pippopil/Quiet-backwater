import { WATER_BY_ID, WATER_BODIES } from './data/waters';
import { FISH_BY_ID } from './data/fishCatalog';
import {
  BAIT_BY_ID,
  ECHO_SOUNDER_BY_ID,
  ICE_GEAR_BY_ID,
  KEEPNET_BY_ID,
  LANDING_NET_BY_ID,
  LINE_BY_ID,
  REEL_BY_ID,
  ROD_BY_ID,
  SPEARFISHING_GEAR_BY_ID,
} from './data/catalog';
import { calculateLevelFromXp } from './fishingEngine';
import type {
  CaughtFish,
  FishingQuestSpec,
  PlayerSaveState,
  QuestCadence,
  QuestProgressState,
  QuestRewardSpec,
  QuestRotationKeys,
} from './types';

export const MONTHLY_MEGA_QUEST_ID = 'q_monthly_mega_quest';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getDailyPeriodKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getWeeklyPeriodKey(date: Date = new Date()): string {
  // ISO-8601 week number in local calendar date
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNum = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - dayNum);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getFullYear()}-W${pad2(weekNo)}`;
}

export function getMonthlyPeriodKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function getQuestRotationKeys(date: Date = new Date()): QuestRotationKeys {
  return {
    daily: getDailyPeriodKey(date),
    weekly: getWeeklyPeriodKey(date),
    monthly: getMonthlyPeriodKey(date),
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const DAILY_CLEAR_REFRESH_MS = 60 * 60 * 1000; // 1 hour real-time cooldown after clearing all dailies

export function getQuestResetLabel(
  cadence: QuestCadence,
  now: Date = new Date(),
  dailyRefreshAtMs?: number,
): string {
  if (cadence === 'permanent') return 'Постоянное задание';

  if (cadence === 'daily' && dailyRefreshAtMs && dailyRefreshAtMs > now.getTime()) {
    const diffMs = Math.max(0, dailyRefreshAtMs - now.getTime());
    const totalMin = Math.ceil(diffMs / 60000);
    const hours = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    return hours > 0
      ? `Новые через ${hours} ч ${pad2(mins)} м`
      : `Новые через ${Math.max(1, mins)} мин`;
  }

  let target: Date;
  if (cadence === 'daily') {
    target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  } else if (cadence === 'weekly') {
    const dayNum = now.getDay() || 7; // Mon=1 .. Sun=7
    const daysUntilNextMon = 8 - dayNum;
    target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilNextMon, 0, 0, 0, 0);
  } else {
    target = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
  }

  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalMin = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;

  if (days >= 1) {
    return hours > 0 ? `Смена через ${days} дн. ${hours} ч` : `Смена через ${days} дн.`;
  }
  return `Смена через ${hours} ч ${pad2(mins)} м`;
}

function pickPrimarySpecies(waterId: string): {
  easySpeciesId: string;
  predatorOrBigId: string;
  rareId: string;
  commonIds: string[];
  predatorIds: string[];
} {
  const water = WATER_BY_ID[waterId];
  const rareId = water.rareSpeciesId;
  const nonRare = water.speciesIds.filter((id) => id !== rareId);
  const predatorIds = nonRare.filter((id) => FISH_BY_ID[id]?.predator);
  const easySpeciesId = nonRare[0] ?? rareId;
  const predator = predatorIds[0] ?? nonRare[nonRare.length - 1] ?? easySpeciesId;
  return {
    easySpeciesId,
    predatorOrBigId: predator,
    rareId,
    commonIds: nonRare.length > 0 ? nonRare : [rareId],
    predatorIds,
  };
}

const HARD_GEAR_REWARDS: Record<string, QuestRewardSpec> = {
  zarechye_pond: {
    money: 1200,
    xp: 220,
    reelId: 'reel_ultralight',
    baits: { corn: 20, dough: 15 },
  },
  svetlaya_river: {
    money: 2100,
    xp: 310,
    lineId: 'line_fluoro_12',
    baits: { caddisfly: 20, bloodworm: 25 },
  },
  glukhoe_peat: {
    money: 3200,
    xp: 420,
    landingNetId: 'lnet_carp',
    baits: { frog: 10, minnow: 12 },
  },
  sosnovka_reservoir: {
    money: 4800,
    xp: 560,
    rodId: 'rod_spin_jigmaster',
    baits: { live_perch: 5, live_gudgeon: 5 },
  },
  volga_ilmen: {
    money: 6400,
    xp: 720,
    reelId: 'reel_taiga5000',
    baits: { boilie: 15, nightcrawler: 14 },
  },
  mokhovoe_swamp: {
    money: 8200,
    xp: 880,
    iceGearId: 'tipup_arctic',
    baits: { live_crucian: 10, live_roach: 10 },
  },
  karelian_skalistaya: {
    money: 10500,
    xp: 1050,
    iceGearId: 'auger_titanium_150',
    baits: { live_gudgeon: 10 },
  },
  siberian_taiga_river: {
    money: 13500,
    xp: 1300,
    rodId: 'rod_ice_trophy',
    lineId: 'line_ice_leader_steel',
  },
  caspian_delta: {
    money: 17500,
    xp: 1650,
    reelId: 'reel_taiga_heavy',
    lineId: 'line_braid_55',
  },
  polar_fjord: {
    money: 22000,
    xp: 2100,
    iceGearId: 'ice_suit_arctic',
    spearfishingGearId: 'swet_9mm',
  },
};

const MEDIUM_BAIT_REWARDS: Record<string, QuestRewardSpec> = {
  zarechye_pond: { money: 680, xp: 120, baits: { worm: 20, pearl_barley: 20 } },
  svetlaya_river: { money: 1150, xp: 175, baits: { maggot: 25, corn: 20 } },
  glukhoe_peat: { money: 1850, xp: 240, baits: { nightcrawler: 14, minnow: 12 } },
  sosnovka_reservoir: { money: 2600, xp: 310, baits: { bloodworm: 25, live_roach: 5 } },
  volga_ilmen: { money: 3400, xp: 390, baits: { mussel: 14, frog: 10 } },
  mokhovoe_swamp: { money: 4400, xp: 470, baits: { live_crucian: 5, live_roach: 5 } },
  karelian_skalistaya: { money: 5600, xp: 560, baits: { ice_gammarus: 20, live_gudgeon: 5 } },
  siberian_taiga_river: { money: 7200, xp: 680, baits: { live_perch: 5, live_gudgeon: 5 } },
  caspian_delta: { money: 9200, xp: 820, baits: { boilie: 20, frog: 12 } },
  polar_fjord: { money: 11800, xp: 1020, baits: { live_gudgeon: 10, live_perch: 10 } },
};

function getEffectiveDailyKey(now: Date, dailyCycle = 0): string {
  const base = getDailyPeriodKey(now);
  return dailyCycle > 0 ? `${base}#${dailyCycle}` : base;
}

function buildWaterQuestsForDate(now: Date = new Date(), dailyCycle = 0): FishingQuestSpec[] {
  const dailyKey = getEffectiveDailyKey(now, dailyCycle);
  const list: FishingQuestSpec[] = [];

  for (const water of WATER_BODIES) {
    const { easySpeciesId, predatorOrBigId, rareId, commonIds, predatorIds } = pickPrimarySpecies(
      water.id,
    );
    const predSpecies = FISH_BY_ID[predatorOrBigId];
    const rareSpecies = FISH_BY_ID[rareId];

    const seedEasy = hashSeed(`${dailyKey}:${water.id}:easy`);
    const seedMed = hashSeed(`${dailyKey}:${water.id}:med`);

    const baseEasyCount = water.order <= 2 ? 3 : water.order <= 6 ? 4 : 5;
    const easyVariant = seedEasy % 3;
    const easyCount =
      easyVariant === 0 ? baseEasyCount : easyVariant === 1 ? baseEasyCount + 1 : Math.max(2, baseEasyCount - 1);
    const targetEasySpeciesId = commonIds[seedEasy % commonIds.length] ?? easySpeciesId;
    const targetEasySpecies = FISH_BY_ID[targetEasySpeciesId];
    const easyMoney = Math.round(350 + water.order * 480 + easyVariant * 90);
    const easyXp = Math.round(55 + water.order * 45 + easyVariant * 15);

    const easyQuest: FishingQuestSpec =
      easyVariant === 1 && targetEasySpecies
        ? {
            id: `q_${water.id}_easy`,
            waterId: water.id,
            tier: 'easy',
            cadence: 'daily',
            title: `Ежедневка: ${targetEasySpecies.name}`,
            description: `Поймайте ${Math.max(2, baseEasyCount - 1)} шт. вида «${targetEasySpecies.name}» на водоёме «${water.name}». Обновляется ежедневно.`,
            objectiveType: 'catch_species',
            targetSpeciesId: targetEasySpeciesId,
            targetCount: Math.max(2, baseEasyCount - 1),
            reward: { money: easyMoney + 120, xp: easyXp + 25 },
          }
        : {
            id: `q_${water.id}_easy`,
            waterId: water.id,
            tier: 'easy',
            cadence: 'daily',
            title:
              easyVariant === 0
                ? `Разминка дня: «${water.name}»`
                : `Утренний клёв: «${water.name}»`,
            description: `Поймайте ${easyCount} рыб(ы) на водоёме «${water.name}». Подойдёт любая снасть.`,
            objectiveType: 'catch_count',
            targetCount: easyCount,
            reward: { money: easyMoney, xp: easyXp },
          };

    const medVariant = seedMed % 2;
    const baseMedWeight = Math.max(
      2.5,
      Math.round((water.order * 2.2 + (predSpecies?.avgWeightKg ?? 1)) * 10) / 10,
    );
    const medWeight =
      medVariant === 0 ? baseMedWeight : Math.round((baseMedWeight * 1.15) * 10) / 10;
    const medPredatorId = predatorIds.length > 0 ? predatorIds[seedMed % predatorIds.length] : null;
    const medPredSpecies = medPredatorId ? FISH_BY_ID[medPredatorId] : null;
    const medBaseReward = MEDIUM_BAIT_REWARDS[water.id] ?? { money: easyMoney * 2, xp: easyXp * 2 };

    const medQuest: FishingQuestSpec =
      medVariant === 1 && medPredSpecies
        ? {
            id: `q_${water.id}_medium`,
            waterId: water.id,
            tier: 'medium',
            cadence: 'daily',
            title: `Охота дня: ${medPredSpecies.name}`,
            description: `Поймайте ${water.order <= 4 ? 2 : 3} экз. «${medPredSpecies.name}» на локации «${water.name}».`,
            objectiveType: 'catch_species',
            targetSpeciesId: medPredSpecies.id,
            targetCount: water.order <= 4 ? 2 : 3,
            reward: {
              ...medBaseReward,
              money: Math.round((medBaseReward.money ?? 600) * 1.12),
            },
          }
        : {
            id: `q_${water.id}_medium`,
            waterId: water.id,
            tier: 'medium',
            cadence: 'daily',
            title: `Норма дня: ${medWeight.toFixed(1)} кг`,
            description: `Добудьте суммарно ${medWeight.toFixed(1)} кг рыбы на локации «${water.name}» за сегодня.`,
            objectiveType: 'catch_weight_kg',
            targetWeightKg: medWeight,
            reward: medBaseReward,
          };

    const minBigWeight = Math.max(
      0.8,
      Math.round((predSpecies?.trophyWeightKg ?? 2) * 0.52 * 10) / 10,
    );

    const hardQuest: FishingQuestSpec = {
      id: `q_${water.id}_hard`,
      waterId: water.id,
      tier: 'hard',
      cadence: 'permanent',
      title: `Испытание: трофей «${rareSpecies?.name ?? predSpecies?.name ?? 'хозяин вод'}»`,
      description: `Поймайте ${predSpecies?.name ?? 'крупную рыбу'} от ${minBigWeight.toFixed(1)} кг ИЛИ редкую рыбу «${rareSpecies?.name ?? 'легенду'}» на водоёме «${water.name}».`,
      objectiveType: 'catch_trophy_or_rare',
      targetCount: 1,
      targetSpeciesId: predatorOrBigId,
      minSingleWeightKg: minBigWeight,
      requireTrophyOrRare: true,
      reward: HARD_GEAR_REWARDS[water.id] ?? { money: easyMoney * 4, xp: easyXp * 3 },
    };

    list.push(easyQuest, medQuest, hardQuest);
  }

  return list;
}

const WEEKLY_EXPLORER_POOL: Array<{
  title: string;
  description: string;
  waters: string[];
  money: number;
  xp: number;
  keepnetId?: string;
  baits: Record<string, number>;
}> = [
  {
    title: 'Недельный тур: «Три берега»',
    description: 'Поймайте по одной рыбе на водоёмах: «Заречье», «Река Светлая» и «Сосновка».',
    waters: ['zarechye_pond', 'svetlaya_river', 'sosnovka_reservoir'],
    money: 9500,
    xp: 980,
    keepnetId: 'keepnet_pro',
    baits: { corn: 20, worm: 25 },
  },
  {
    title: 'Недельный тур: «Тихие затоны»',
    description: 'Отметьтесь уловом на трёх разных водоёмах: «Заречье», «Глухое» и «Ильмень».',
    waters: ['zarechye_pond', 'glukhoe_peat', 'volga_ilmen'],
    money: 11200,
    xp: 1150,
    keepnetId: 'keepnet_pro',
    baits: { nightcrawler: 18, boilie: 12 },
  },
  {
    title: 'Недельный тур: «От пруда до Волги»',
    description: 'Поймайте любую рыбу на локациях: «Река Светлая», «Сосновка» и «Каспийские раскаты».',
    waters: ['svetlaya_river', 'sosnovka_reservoir', 'caspian_delta'],
    money: 12800,
    xp: 1320,
    keepnetId: 'keepnet_pro',
    baits: { chicken_liver: 10, catfish_pellet: 10 },
  },
];

const WEEKLY_HUNTER_POOL: Array<{
  title: string;
  description: string;
  waters: string[];
  money: number;
  xp: number;
  iceGearId?: string;
  baits: Record<string, number>;
}> = [
  {
    title: 'Недельная охота: «Властелин севера»',
    description: 'Поймайте хищника на каждом из 3 северных водоёмов: «Моховое», «Скалистая» и «Тайга».',
    waters: ['mokhovoe_swamp', 'karelian_skalistaya', 'siberian_taiga_river'],
    money: 15500,
    xp: 1650,
    iceGearId: 'auger_motor_200',
    baits: { live_gudgeon: 15, live_perch: 15 },
  },
  {
    title: 'Недельная охота: «Клык и щучий удар»',
    description: 'Поймайте хищную рыбу на локациях: «Глухое», «Сосновка» и «Ильмень».',
    waters: ['glukhoe_peat', 'sosnovka_reservoir', 'volga_ilmen'],
    money: 14200,
    xp: 1520,
    baits: { frog: 14, minnow: 16, chicken_liver: 8 },
  },
  {
    title: 'Недельная охота: «Ледяной маршрут»',
    description: 'Добудьте хищника на трёх суровых водоёмах: «Скалистая», «Тайга» и «Ледяной Фьорд».',
    waters: ['karelian_skalistaya', 'siberian_taiga_river', 'polar_fjord'],
    money: 18500,
    xp: 1920,
    iceGearId: 'auger_motor_200',
    baits: { live_gudgeon: 18, live_crucian: 14 },
  },
];

const MONTHLY_MEGA_POOL: Array<{
  title: string;
  description: string;
  waters: string[];
  requirePredator: boolean;
  requireTrophyOrRare: boolean;
  money: number;
  xp: number;
  echoSounderId: string;
  reelId: string;
  baits: Record<string, number>;
  label: string;
}> = [
  {
    title: 'Контракт месяца: «Большой маршрут рыболова»',
    description:
      'За календарный месяц отметьтесь уловом на 5 разных водоёмах (от «Заречья» до «Тайги»). Самая выгодная награда сезона!',
    waters: [
      'zarechye_pond',
      'svetlaya_river',
      'sosnovka_reservoir',
      'volga_ilmen',
      'siberian_taiga_river',
    ],
    requirePredator: false,
    requireTrophyOrRare: false,
    money: 65000,
    xp: 5500,
    echoSounderId: 'sonar_pitfinder',
    reelId: 'reel_arctic8000',
    baits: { chicken_liver: 20, catfish_pellet: 20, boilie: 25, live_gudgeon: 15 },
    label: '65 000 ₽ · картплоттер «Омут-HD» · «Арктика 8000» · запас элитных наживок',
  },
  {
    title: 'Контракт месяца: «Охотник за великими реками»',
    description:
      'Поймайте по одной рыбе на 5 ключевых водоёмах месяца: «Река Светлая», «Глухое», «Ильмень», «Каспийские раскаты» и «Ледяной Фьорд».',
    waters: [
      'svetlaya_river',
      'glukhoe_peat',
      'volga_ilmen',
      'caspian_delta',
      'polar_fjord',
    ],
    requirePredator: false,
    requireTrophyOrRare: false,
    money: 72000,
    xp: 6200,
    echoSounderId: 'sonar_pitfinder',
    reelId: 'reel_arctic8000',
    baits: { chicken_liver: 24, catfish_pellet: 24, frog: 18, live_perch: 16 },
    label: '72 000 ₽ · картплоттер «Омут-HD» · «Арктика 8000» · набор сомовьих наживок',
  },
  {
    title: 'Контракт месяца: «Пять стихий России»',
    description:
      'Добудьте улов на пяти непохожих локациях месяца: «Заречье», «Моховое», «Скалистая», «Тайга» и «Каспийские раскаты».',
    waters: [
      'zarechye_pond',
      'mokhovoe_swamp',
      'karelian_skalistaya',
      'siberian_taiga_river',
      'caspian_delta',
    ],
    requirePredator: false,
    requireTrophyOrRare: false,
    money: 68000,
    xp: 5800,
    echoSounderId: 'sonar_pitfinder',
    reelId: 'reel_arctic8000',
    baits: { boilie: 30, catfish_pellet: 22, live_crucian: 15, live_gudgeon: 15 },
    label: '68 000 ₽ · картплоттер «Омут-HD» · «Арктика 8000» · премиум-набор наживок',
  },
];

export function buildCrossWaterQuestsForDate(now: Date = new Date()): FishingQuestSpec[] {
  const weeklyKey = getWeeklyPeriodKey(now);
  const expPick = WEEKLY_EXPLORER_POOL[hashSeed(`${weeklyKey}:exp`) % WEEKLY_EXPLORER_POOL.length];
  const huntPick = WEEKLY_HUNTER_POOL[hashSeed(`${weeklyKey}:hunt`) % WEEKLY_HUNTER_POOL.length];

  return [
    {
      id: 'q_chain_keeper_of_depths',
      waterId: 'multi',
      tier: 'legendary_chain',
      cadence: 'weekly',
      title: expPick.title,
      description: expPick.description,
      objectiveType: 'cross_water_catch',
      requiredWaterIds: expPick.waters,
      targetCount: expPick.waters.length,
      reward: {
        money: expPick.money,
        xp: expPick.xp,
        keepnetId: expPick.keepnetId,
        baits: expPick.baits,
        label: 'Недельная экспедиция · обновление каждый понедельник',
      },
    },
    {
      id: 'q_chain_ice_taiga_hunter',
      waterId: 'multi',
      tier: 'legendary_chain',
      cadence: 'weekly',
      title: huntPick.title,
      description: huntPick.description,
      objectiveType: 'cross_water_catch',
      requiredWaterIds: huntPick.waters,
      requirePredator: true,
      targetCount: huntPick.waters.length,
      reward: {
        money: huntPick.money,
        xp: huntPick.xp,
        iceGearId: huntPick.iceGearId,
        baits: huntPick.baits,
        label: 'Недельная охота · обновление каждый понедельник',
      },
    },
    {
      id: 'q_chain_master_of_waters',
      waterId: 'multi',
      tier: 'legendary_chain',
      cadence: 'permanent',
      title: 'Финальный путь: «Легенда пяти горизонтов»',
      description:
        'Поймайте крупный трофей или эксклюзивную редкую рыбу на 4 великих водоёмах: «Ильмень», «Тайга», «Каспийские раскаты» и «Ледяной Фьорд».',
      objectiveType: 'cross_water_catch',
      requiredWaterIds: ['volga_ilmen', 'siberian_taiga_river', 'caspian_delta', 'polar_fjord'],
      requireTrophyOrRare: true,
      targetCount: 4,
      reward: {
        money: 25000,
        xp: 3200,
        rodId: 'rod_quest_legend',
        reelId: 'reel_arctic8000',
        landingNetId: 'lnet_trophy',
        label: 'Лучшая снасть игры: «Мастер Всех Вод» (98 кг) + «Арктика 8000»',
      },
    },
  ];
}

export function getMonthlyMegaQuest(now: Date = new Date()): FishingQuestSpec {
  const monthKey = getMonthlyPeriodKey(now);
  const pick = MONTHLY_MEGA_POOL[hashSeed(`${monthKey}:mega`) % MONTHLY_MEGA_POOL.length];
  return {
    id: MONTHLY_MEGA_QUEST_ID,
    waterId: 'multi',
    tier: 'monthly_mega',
    cadence: 'monthly',
    title: pick.title,
    description: pick.description,
    objectiveType: 'cross_water_catch',
    requiredWaterIds: pick.waters,
    requirePredator: pick.requirePredator,
    requireTrophyOrRare: pick.requireTrophyOrRare,
    targetCount: pick.waters.length,
    reward: {
      money: pick.money,
      xp: pick.xp,
      echoSounderId: pick.echoSounderId,
      reelId: pick.reelId,
      baits: pick.baits,
      label: pick.label,
    },
  };
}

export const CROSS_WATER_QUESTS: FishingQuestSpec[] = buildCrossWaterQuestsForDate();

export const ALL_QUESTS: FishingQuestSpec[] = [
  ...buildWaterQuestsForDate(),
  ...CROSS_WATER_QUESTS,
];

export const QUEST_BY_ID: Record<string, FishingQuestSpec> = Object.fromEntries(
  [...ALL_QUESTS, getMonthlyMegaQuest()].map((q) => [q.id, q]),
);

export function getAllActiveQuests(
  now: Date = new Date(),
  dailyCycle = 0,
): FishingQuestSpec[] {
  return [
    ...buildWaterQuestsForDate(now, dailyCycle),
    ...buildCrossWaterQuestsForDate(now),
    getMonthlyMegaQuest(now),
  ];
}

export function getQuestsForWater(
  waterId: string,
  now: Date = new Date(),
  dailyCycle = 0,
): FishingQuestSpec[] {
  return buildWaterQuestsForDate(now, dailyCycle).filter((q) => q.waterId === waterId);
}

export function getCrossWaterQuests(now: Date = new Date()): FishingQuestSpec[] {
  return buildCrossWaterQuestsForDate(now);
}

export function getQuestById(
  questId: string,
  now: Date = new Date(),
  dailyCycle = 0,
): FishingQuestSpec | undefined {
  return getAllActiveQuests(now, dailyCycle).find((q) => q.id === questId) ?? QUEST_BY_ID[questId];
}

export function areAllDailyQuestsClaimed(
  save: PlayerSaveState,
  now: Date = new Date(),
): boolean {
  const cycle = save.questRotationKeys?.dailyCycle ?? 0;
  const expectedKey = getEffectiveDailyKey(now, cycle);
  const dailies = buildWaterQuestsForDate(now, cycle).filter((q) => q.cadence === 'daily');
  if (dailies.length === 0) return false;
  return dailies.every((q) => {
    const p = save.questProgress?.[q.id];
    return Boolean(p && p.claimed && (!p.periodKey || p.periodKey === expectedKey));
  });
}

export function syncPeriodicQuests(save: PlayerSaveState, now: Date = new Date()): PlayerSaveState {
  const keys = getQuestRotationKeys(now);
  const prevKeys = save.questRotationKeys;
  const dayChanged = !prevKeys || prevKeys.daily !== keys.daily;
  const prevCycle = dayChanged ? 0 : (prevKeys?.dailyCycle ?? 0);
  const prevRefreshAt = dayChanged ? undefined : prevKeys?.dailyRefreshAtMs;
  const cooldownElapsed = Boolean(prevRefreshAt && now.getTime() >= prevRefreshAt);

  if (
    prevKeys &&
    !dayChanged &&
    !cooldownElapsed &&
    prevKeys.weekly === keys.weekly &&
    prevKeys.monthly === keys.monthly
  ) {
    return save;
  }

  const nextCycle = cooldownElapsed ? prevCycle + 1 : prevCycle;
  const nextRefreshAtMs = cooldownElapsed ? undefined : prevRefreshAt;
  const nextDailyKey = getEffectiveDailyKey(now, nextCycle);

  const nextProgress: Record<string, QuestProgressState> = { ...(save.questProgress ?? {}) };
  const active = getAllActiveQuests(now, nextCycle);

  for (const q of active) {
    if (q.cadence === 'daily' && (dayChanged || cooldownElapsed)) {
      if (nextProgress[q.id]?.periodKey !== nextDailyKey) {
        delete nextProgress[q.id];
      }
    } else if (q.cadence === 'weekly' && prevKeys?.weekly !== keys.weekly) {
      if (nextProgress[q.id]?.periodKey !== keys.weekly) {
        delete nextProgress[q.id];
      }
    } else if (q.cadence === 'monthly' && prevKeys?.monthly !== keys.monthly) {
      if (nextProgress[q.id]?.periodKey !== keys.monthly) {
        delete nextProgress[q.id];
      }
    }
  }

  return {
    ...save,
    questProgress: nextProgress,
    questRotationKeys: {
      ...keys,
      ...(nextCycle > 0 ? { dailyCycle: nextCycle } : {}),
      ...(nextRefreshAtMs ? { dailyRefreshAtMs: nextRefreshAtMs } : {}),
    },
  };
}

export function createEmptyQuestProgress(periodKey?: string): QuestProgressState {
  return {
    currentCount: 0,
    currentWeightKg: 0,
    completedWaterIds: [],
    completed: false,
    claimed: false,
    ...(periodKey ? { periodKey } : {}),
  };
}

function getPeriodKeyForQuest(
  q: FishingQuestSpec,
  now: Date,
  dailyCycle = 0,
): string | undefined {
  if (q.cadence === 'daily') return getEffectiveDailyKey(now, dailyCycle);
  if (q.cadence === 'weekly') return getWeeklyPeriodKey(now);
  if (q.cadence === 'monthly') return getMonthlyPeriodKey(now);
  return undefined;
}

export function getQuestProgress(
  save: PlayerSaveState,
  questId: string,
  now: Date = new Date(),
): QuestProgressState {
  const cycle = save.questRotationKeys?.dailyCycle ?? 0;
  const q = getQuestById(questId, now, cycle);
  const expectedKey = q ? getPeriodKeyForQuest(q, now, cycle) : undefined;
  const raw = save.questProgress?.[questId];
  if (!raw) return createEmptyQuestProgress(expectedKey);
  if (expectedKey && raw.periodKey && raw.periodKey !== expectedKey) {
    return createEmptyQuestProgress(expectedKey);
  }
  return raw;
}

export function countClaimableQuests(save: PlayerSaveState, now: Date = new Date()): number {
  let count = 0;
  for (const q of getAllActiveQuests(now)) {
    const p = getQuestProgress(save, q.id, now);
    if (p.completed && !p.claimed) count += 1;
  }
  return count;
}

export function formatQuestRewardLines(reward: QuestRewardSpec): string[] {
  const lines: string[] = [];
  if (reward.money && reward.money > 0) {
    lines.push(`${reward.money.toLocaleString('ru-RU')} ₽`);
  }
  if (reward.xp && reward.xp > 0) {
    lines.push(`+${reward.xp} XP`);
  }
  if (reward.echoSounderId && ECHO_SOUNDER_BY_ID[reward.echoSounderId]) {
    lines.push(`Эхолот: ${ECHO_SOUNDER_BY_ID[reward.echoSounderId].name}`);
  }
  if (reward.rodId && ROD_BY_ID[reward.rodId]) {
    lines.push(`Удилище: ${ROD_BY_ID[reward.rodId].name}`);
  }
  if (reward.reelId && REEL_BY_ID[reward.reelId]) {
    lines.push(`Катушка: ${REEL_BY_ID[reward.reelId].name}`);
  }
  if (reward.lineId && LINE_BY_ID[reward.lineId]) {
    lines.push(`Леска: ${LINE_BY_ID[reward.lineId].name}`);
  }
  if (reward.keepnetId && KEEPNET_BY_ID[reward.keepnetId]) {
    lines.push(`Садок: ${KEEPNET_BY_ID[reward.keepnetId].name}`);
  }
  if (reward.landingNetId && LANDING_NET_BY_ID[reward.landingNetId]) {
    lines.push(`Подсак: ${LANDING_NET_BY_ID[reward.landingNetId].name}`);
  }
  if (reward.iceGearId && ICE_GEAR_BY_ID[reward.iceGearId]) {
    lines.push(`Зимнее: ${ICE_GEAR_BY_ID[reward.iceGearId].name}`);
  }
  if (reward.spearfishingGearId && SPEARFISHING_GEAR_BY_ID[reward.spearfishingGearId]) {
    lines.push(`Подводное: ${SPEARFISHING_GEAR_BY_ID[reward.spearfishingGearId].name}`);
  }
  if (reward.baits) {
    for (const [bId, qty] of Object.entries(reward.baits)) {
      const b = BAIT_BY_ID[bId];
      if (b && qty > 0) lines.push(`${b.name} ×${qty}`);
    }
  }
  return lines;
}

export function advanceQuestsOnCatch(
  state: PlayerSaveState,
  caught: CaughtFish,
  now: Date = new Date(),
): { nextProgress: Record<string, QuestProgressState>; newlyCompleted: FishingQuestSpec[] } {
  const synced = syncPeriodicQuests(state, now);
  const cycle = synced.questRotationKeys?.dailyCycle ?? 0;
  const prevMap = synced.questProgress ?? {};
  const nextProgress: Record<string, QuestProgressState> = { ...prevMap };
  const newlyCompleted: FishingQuestSpec[] = [];
  const species = FISH_BY_ID[caught.speciesId];
  const isTrophyOrRare =
    caught.trophyRank === 'trophy' ||
    caught.trophyRank === 'legendary' ||
    Boolean(species?.isRareSpecial);
  const isPredator = Boolean(species?.predator);

  for (const quest of getAllActiveQuests(now, cycle)) {
    const periodKey = getPeriodKeyForQuest(quest, now, cycle);
    const prevRaw = prevMap[quest.id];
    const prev =
      prevRaw && (!periodKey || !prevRaw.periodKey || prevRaw.periodKey === periodKey)
        ? prevRaw
        : createEmptyQuestProgress(periodKey);
    if (prev.completed || prev.claimed) continue;

    if (quest.waterId !== 'multi' && quest.waterId !== caught.waterId) continue;

    let updated: QuestProgressState | null = null;

    if (quest.objectiveType === 'catch_count') {
      const target = quest.targetCount ?? 1;
      const currentCount = Math.min(target, prev.currentCount + 1);
      updated = {
        ...prev,
        periodKey,
        currentCount,
        completed: currentCount >= target,
      };
    } else if (quest.objectiveType === 'catch_weight_kg') {
      const target = quest.targetWeightKg ?? 1;
      const currentWeightKg =
        Math.round(Math.min(target, prev.currentWeightKg + caught.weightKg) * 100) / 100;
      updated = {
        ...prev,
        periodKey,
        currentWeightKg,
        currentCount: prev.currentCount + 1,
        completed: currentWeightKg >= target,
      };
    } else if (quest.objectiveType === 'catch_species') {
      if (quest.targetSpeciesId && caught.speciesId !== quest.targetSpeciesId) continue;
      const target = quest.targetCount ?? 1;
      const currentCount = Math.min(target, prev.currentCount + 1);
      updated = {
        ...prev,
        periodKey,
        currentCount,
        completed: currentCount >= target,
      };
    } else if (quest.objectiveType === 'catch_trophy_or_rare') {
      const matchesRare = Boolean(species?.isRareSpecial);
      const matchesTargetBig =
        (!quest.targetSpeciesId || caught.speciesId === quest.targetSpeciesId) &&
        caught.weightKg >= (quest.minSingleWeightKg ?? 0);
      const matchesGenericTrophy =
        caught.trophyRank === 'trophy' || caught.trophyRank === 'legendary';
      if (!matchesRare && !matchesTargetBig && !matchesGenericTrophy) continue;
      const target = quest.targetCount ?? 1;
      const currentCount = Math.min(target, prev.currentCount + 1);
      updated = {
        ...prev,
        periodKey,
        currentCount,
        currentWeightKg: Math.max(prev.currentWeightKg, caught.weightKg),
        completed: currentCount >= target,
      };
    } else if (quest.objectiveType === 'cross_water_catch') {
      const reqWaters = quest.requiredWaterIds ?? [];
      if (!reqWaters.includes(caught.waterId)) continue;
      if (quest.requirePredator && !isPredator) continue;
      if (quest.requireTrophyOrRare && !isTrophyOrRare) continue;
      const doneWaters = new Set(prev.completedWaterIds ?? []);
      if (doneWaters.has(caught.waterId)) continue;
      doneWaters.add(caught.waterId);
      const nextWaters = Array.from(doneWaters);
      const target = quest.targetCount ?? reqWaters.length;
      updated = {
        ...prev,
        periodKey,
        completedWaterIds: nextWaters,
        currentCount: nextWaters.length,
        completed: nextWaters.length >= target,
      };
    }

    if (updated) {
      nextProgress[quest.id] = updated;
      if (updated.completed && !prev.completed) {
        newlyCompleted.push(quest);
      }
    }
  }

  return { nextProgress, newlyCompleted };
}

export function claimQuestReward(
  state: PlayerSaveState,
  questId: string,
  now: Date = new Date(),
): { nextState: PlayerSaveState; claimed: boolean; rewardLabel: string } {
  const synced = syncPeriodicQuests(state, now);
  const cycle = synced.questRotationKeys?.dailyCycle ?? 0;
  const quest = getQuestById(questId, now, cycle);
  if (!quest) return { nextState: synced, claimed: false, rewardLabel: '' };
  const prog = getQuestProgress(synced, questId, now);
  if (!prog.completed || prog.claimed) {
    return { nextState: synced, claimed: false, rewardLabel: '' };
  }

  const r = quest.reward;
  const periodKey = getPeriodKeyForQuest(quest, now, cycle);

  // If monthly reward includes an echo sounder / reel the player already owns, grant generous cash compensation
  let duplicateBonus = 0;
  const prevSonars = synced.ownedEchoSounderIds ?? [];
  let ownedEchoSounderIds = prevSonars;
  if (r.echoSounderId) {
    if (prevSonars.includes(r.echoSounderId)) {
      duplicateBonus += Math.round((ECHO_SOUNDER_BY_ID[r.echoSounderId]?.price ?? 0) * 0.5);
    } else {
      ownedEchoSounderIds = [...prevSonars, r.echoSounderId];
    }
  }

  const ownedReelIds =
    r.reelId && !synced.ownedReelIds.includes(r.reelId)
      ? [...synced.ownedReelIds, r.reelId]
      : synced.ownedReelIds;
  if (r.reelId && synced.ownedReelIds.includes(r.reelId) && quest.cadence === 'monthly') {
    duplicateBonus += Math.round((REEL_BY_ID[r.reelId]?.price ?? 0) * 0.5);
  }

  const totalMoney = (r.money ?? 0) + duplicateBonus;
  const nextMoney = synced.money + totalMoney;
  const nextXp = synced.xp + (r.xp ?? 0);
  const { level } = calculateLevelFromXp(nextXp);

  const ownedRodIds =
    r.rodId && !synced.ownedRodIds.includes(r.rodId)
      ? [...synced.ownedRodIds, r.rodId]
      : synced.ownedRodIds;
  const ownedLineIds =
    r.lineId && !synced.ownedLineIds.includes(r.lineId)
      ? [...synced.ownedLineIds, r.lineId]
      : synced.ownedLineIds;
  const prevKeepnets = synced.ownedKeepnetIds ?? ['keepnet_starter'];
  const ownedKeepnetIds =
    r.keepnetId && !prevKeepnets.includes(r.keepnetId)
      ? [...prevKeepnets, r.keepnetId]
      : prevKeepnets;
  const prevLandingNets = synced.ownedLandingNetIds ?? ['lnet_starter'];
  const ownedLandingNetIds =
    r.landingNetId && !prevLandingNets.includes(r.landingNetId)
      ? [...prevLandingNets, r.landingNetId]
      : prevLandingNets;
  const prevIce = synced.ownedIceGearIds ?? [];
  const ownedIceGearIds =
    r.iceGearId && !prevIce.includes(r.iceGearId)
      ? [...prevIce, r.iceGearId]
      : prevIce;
  const prevSpear = synced.ownedSpearfishingGearIds ?? [];
  const ownedSpearfishingGearIds =
    r.spearfishingGearId && !prevSpear.includes(r.spearfishingGearId)
      ? [...prevSpear, r.spearfishingGearId]
      : prevSpear;

  const baitInventory = { ...synced.baitInventory };
  if (r.baits) {
    for (const [bId, qty] of Object.entries(r.baits)) {
      baitInventory[bId] = (baitInventory[bId] ?? 0) + qty;
    }
  }

  const nextState: PlayerSaveState = {
    ...synced,
    money: nextMoney,
    totalMoneyEarned: synced.totalMoneyEarned + totalMoney,
    xp: nextXp,
    level,
    ownedRodIds,
    ownedReelIds,
    ownedLineIds,
    ownedKeepnetIds,
    ownedLandingNetIds,
    ownedIceGearIds,
    ownedSpearfishingGearIds,
    ownedEchoSounderIds,
    equippedEchoSounderId: synced.equippedEchoSounderId ?? r.echoSounderId,
    spearfishingGearOwned: synced.spearfishingGearOwned || Boolean(r.spearfishingGearId),
    baitInventory,
    questProgress: {
      ...(synced.questProgress ?? {}),
      [questId]: {
        ...prog,
        periodKey,
        claimed: true,
      },
    },
    questRotationKeys: {
      ...getQuestRotationKeys(now),
      ...(cycle > 0 ? { dailyCycle: cycle } : {}),
      ...(synced.questRotationKeys?.dailyRefreshAtMs
        ? { dailyRefreshAtMs: synced.questRotationKeys.dailyRefreshAtMs }
        : {}),
    },
  };

  // Start 1-hour refresh countdown once ALL daily quests are completed & claimed
  if (
    quest.cadence === 'daily' &&
    areAllDailyQuestsClaimed(nextState, now) &&
    !nextState.questRotationKeys?.dailyRefreshAtMs
  ) {
    nextState.questRotationKeys = {
      ...(nextState.questRotationKeys ?? getQuestRotationKeys(now)),
      dailyRefreshAtMs: now.getTime() + DAILY_CLEAR_REFRESH_MS,
    };
  }

  const rewardParts = formatQuestRewardLines(r);
  if (duplicateBonus > 0) {
    rewardParts.push(`+${duplicateBonus.toLocaleString('ru-RU')} ₽ (за дубликат)`);
  }

  return {
    nextState,
    claimed: true,
    rewardLabel: rewardParts.join(' · '),
  };
}
