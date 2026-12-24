import { FISH_BY_ID } from './data/fishCatalog';
import { WATER_BODIES, WATER_BY_ID } from './data/waters';
import { calculateLevelFromXp } from './fishingEngine';
import type { CaughtFish, PlayerSaveState, TournamentSaveState } from './types';

export type TournamentFormat =
  | 'total_weight'
  | 'biggest_fish'
  | 'rare_score'
  | 'predator_weight'
  | 'species_variety';

export interface TournamentPrizeTier {
  maxRank: number;
  label: string;
  money: number;
  xp: number;
}

export interface TournamentSpec {
  weekKey: string;
  title: string;
  description: string;
  format: TournamentFormat;
  targetWaterId: string | null; // null = any water body
  targetWaterName: string;
  unit: string;
  endsAtMs: number;
  prizeTiers: TournamentPrizeTier[];
}

export interface TournamentStandingRow {
  id: string;
  name: string;
  region: string;
  score: number;
  rank: number;
  isPlayer: boolean;
  prizeMoney: number;
}

export interface TournamentOverview {
  spec: TournamentSpec;
  state: TournamentSaveState;
  playerScore: number;
  playerRank: number;
  standings: TournamentStandingRow[];
  unlockedMoney: number;
  unlockedXp: number;
  claimableMoney: number;
  claimableXp: number;
  remainingMs: number;
}

export const TOURNAMENT_PRIZE_TIERS: TournamentPrizeTier[] = [
  { maxRank: 1, label: '1 место (Чемпион)', money: 24000, xp: 2200 },
  { maxRank: 2, label: '2 место (Серебро)', money: 14000, xp: 1350 },
  { maxRank: 3, label: '3 место (Бронза)', money: 8500, xp: 850 },
  { maxRank: 5, label: '4–5 место (Призёр)', money: 4000, xp: 400 },
  { maxRank: 99, label: 'Участник (от 5 рыб)', money: 1500, xp: 180 },
];

const BOT_ROSTER: Array<{ name: string; region: string }> = [
  { name: 'Михалыч', region: 'Тверь' },
  { name: 'Сергей Волгин', region: 'Астрахань' },
  { name: 'Андрей К.', region: 'Карелия' },
  { name: 'Дядя Паша', region: 'Ярославль' },
  { name: 'Никита Егерь', region: 'Красноярск' },
  { name: 'Илья Сомов', region: 'Самара' },
  { name: 'Ольга Рыбак', region: 'Казань' },
  { name: 'Фёдор Лёд', region: 'Мурманск' },
  { name: 'Виктор С.', region: 'Воронеж' },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getTournamentWeekBounds(nowMs: number = Date.now()): {
  weekKey: string;
  startsAtMs: number;
  endsAtMs: number;
  progress: number;
} {
  const d = new Date(nowMs);
  const utcDay = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = (utcDay + 6) % 7;
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMon));
  const endsAtMs = start.getTime() + 7 * 24 * 60 * 60 * 1000;
  const startsAtMs = start.getTime();
  const progress = Math.max(0.15, Math.min(1.0, (nowMs - startsAtMs) / (endsAtMs - startsAtMs)));

  const jan4 = new Date(Date.UTC(start.getUTCFullYear(), 0, 4));
  const weekNum = Math.ceil(((start.getTime() - jan4.getTime()) / 86400000 + jan4.getUTCDay() + 1) / 7);
  const weekKey = `${start.getUTCFullYear()}-W${String(Math.max(1, weekNum)).padStart(2, '0')}`;
  return { weekKey, startsAtMs, endsAtMs, progress };
}

export function formatTournamentCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days} д ${String(hours).padStart(2, '0')} ч ${String(mins).padStart(2, '0')} м`;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getWeeklyTournament(nowMs: number = Date.now()): TournamentSpec {
  const { weekKey, endsAtMs } = getTournamentWeekBounds(nowMs);
  const seed = hashSeed(`tournament:${weekKey}`);
  const formats: TournamentFormat[] = [
    'total_weight',
    'biggest_fish',
    'rare_score',
    'predator_weight',
    'species_variety',
  ];
  const format = formats[seed % formats.length];
  const useAnyWater = (seed >> 3) % 3 === 0;
  const waterIdx = (seed >> 5) % Math.min(6, WATER_BODIES.length);
  const targetWater = useAnyWater ? null : WATER_BODIES[waterIdx];
  const targetWaterName = targetWater ? targetWater.name : 'Любой водоём';

  const meta: Record<TournamentFormat, { title: string; description: string; unit: string }> = {
    total_weight: {
      title: 'Кубок полного садка',
      description: `Наберите максимальный суммарный вес пойманной рыбы (${targetWaterName}).`,
      unit: 'кг',
    },
    biggest_fish: {
      title: 'Охота за гигантом недели',
      description: `В зачёт идёт одна самая крупная рыба за неделю (${targetWaterName}).`,
      unit: 'кг',
    },
    rare_score: {
      title: 'Лига трофеев и легенд',
      description: `Очки за ранг улова: обычная 10, крупная 25, трофей 60, легенда 140, редкий вид ×2 (${targetWaterName}).`,
      unit: 'очк.',
    },
    predator_weight: {
      title: 'Битва хищников',
      description: `Учитывается суммарный вес пойманных хищных видов (${targetWaterName}).`,
      unit: 'кг',
    },
    species_variety: {
      title: 'Большой ихтиолог',
      description: `Поймайте как можно больше разных видов рыб за неделю (${targetWaterName}).`,
      unit: 'видов',
    },
  };

  return {
    weekKey,
    title: meta[format].title,
    description: meta[format].description,
    format,
    targetWaterId: targetWater?.id ?? null,
    targetWaterName,
    unit: meta[format].unit,
    endsAtMs,
    prizeTiers: TOURNAMENT_PRIZE_TIERS,
  };
}

export function createEmptyTournamentState(weekKey: string): TournamentSaveState {
  return {
    weekKey,
    totalWeightKg: 0,
    bestWeightKg: 0,
    predatorWeightKg: 0,
    rareScore: 0,
    fishCount: 0,
    caughtSpeciesIds: [],
    claimedMoneyRubles: 0,
    claimedXp: 0,
  };
}

export function ensureCurrentTournamentState(
  save: PlayerSaveState,
  nowMs: number = Date.now(),
): TournamentSaveState {
  const { weekKey } = getTournamentWeekBounds(nowMs);
  if (save.tournamentState && save.tournamentState.weekKey === weekKey) {
    return save.tournamentState;
  }
  return createEmptyTournamentState(weekKey);
}

function getFishScoreValue(caught: CaughtFish): number {
  const sp = FISH_BY_ID[caught.speciesId];
  const base =
    caught.trophyRank === 'legendary'
      ? 140
      : caught.trophyRank === 'trophy'
        ? 60
        : caught.trophyRank === 'large'
          ? 25
          : 10;
  return sp?.isRareSpecial ? base * 2 : base;
}

export function advanceTournamentOnCatch(
  save: PlayerSaveState,
  caught: CaughtFish,
  nowMs: number = Date.now(),
): PlayerSaveState {
  const spec = getWeeklyTournament(nowMs);
  const current = ensureCurrentTournamentState(save, nowMs);

  const waterMatches =
    spec.targetWaterId === null ||
    caught.waterId === spec.targetWaterId ||
    WATER_BY_ID[caught.waterId]?.name === spec.targetWaterName;
  if (!waterMatches) {
    return save.tournamentState?.weekKey === spec.weekKey
      ? save
      : { ...save, tournamentState: current };
  }

  const sp = FISH_BY_ID[caught.speciesId];
  const speciesSet = new Set(current.caughtSpeciesIds);
  speciesSet.add(caught.speciesId);

  const nextState: TournamentSaveState = {
    ...current,
    totalWeightKg: Math.round((current.totalWeightKg + caught.weightKg) * 100) / 100,
    bestWeightKg: Math.round(Math.max(current.bestWeightKg, caught.weightKg) * 100) / 100,
    predatorWeightKg: sp?.predator
      ? Math.round((current.predatorWeightKg + caught.weightKg) * 100) / 100
      : current.predatorWeightKg,
    rareScore: current.rareScore + getFishScoreValue(caught),
    fishCount: current.fishCount + 1,
    caughtSpeciesIds: Array.from(speciesSet),
  };

  return {
    ...save,
    tournamentState: nextState,
  };
}

function readPlayerScore(state: TournamentSaveState, format: TournamentFormat): number {
  switch (format) {
    case 'total_weight':
      return Math.round(state.totalWeightKg * 10) / 10;
    case 'biggest_fish':
      return Math.round(state.bestWeightKg * 10) / 10;
    case 'rare_score':
      return Math.round(state.rareScore);
    case 'predator_weight':
      return Math.round(state.predatorWeightKg * 10) / 10;
    case 'species_variety':
      return state.caughtSpeciesIds.length;
  }
}

function getPrizeForRank(rank: number, fishCount: number): TournamentPrizeTier | null {
  if (fishCount <= 0) return null;
  for (const tier of TOURNAMENT_PRIZE_TIERS) {
    if (rank <= tier.maxRank) {
      if (tier.maxRank === 99 && fishCount < 5) return null;
      return tier;
    }
  }
  return null;
}

export function evaluateTournament(
  save: PlayerSaveState,
  nowMs: number = Date.now(),
): TournamentOverview {
  const bounds = getTournamentWeekBounds(nowMs);
  const spec = getWeeklyTournament(nowMs);
  const state = ensureCurrentTournamentState(save, nowMs);
  const playerScore = readPlayerScore(state, spec.format);

  const rng = seededRng(hashSeed(`bots:${spec.weekKey}:${spec.format}`));
  const botCount = 9;
  const shuffled = [...BOT_ROSTER].sort(() => rng() - 0.5).slice(0, botCount);
  const baseScale =
    spec.format === 'total_weight'
      ? 58
      : spec.format === 'biggest_fish'
        ? 19.5
        : spec.format === 'rare_score'
          ? 520
          : spec.format === 'predator_weight'
            ? 34
            : 12;

  const progressBoost = 0.68 + bounds.progress * 0.38;
  const entries: Array<{ id: string; name: string; region: string; score: number; isPlayer: boolean }> =
    shuffled.map((bot, idx) => {
      const rankSpread = 0.42 + (idx / Math.max(1, botCount - 1)) * 0.86 + rng() * 0.16;
      const leaderBoost = idx === botCount - 1 ? 1.24 : idx === botCount - 2 ? 1.12 : 1.0;
      const raw = baseScale * rankSpread * progressBoost * leaderBoost;
      const score =
        spec.format === 'rare_score' || spec.format === 'species_variety'
          ? Math.max(1, Math.round(raw))
          : Math.round(raw * 10) / 10;
      return {
        id: `bot_${idx}`,
        name: bot.name,
        region: bot.region,
        score,
        isPlayer: false,
      };
    });

  entries.push({
    id: 'player',
    name: 'Вы',
    region: `Ур. ${calculateLevelFromXp(save.xp).level}`,
    score: playerScore,
    isPlayer: true,
  });

  entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.isPlayer ? -1 : b.isPlayer ? 1 : 0;
  });

  const standings: TournamentStandingRow[] = entries.map((row, idx) => {
    const rank = idx + 1;
    const tier = getPrizeForRank(rank, row.isPlayer ? state.fishCount : 1);
    return {
      ...row,
      rank,
      prizeMoney: tier?.money ?? 0,
    };
  });

  const playerRow = standings.find((r) => r.isPlayer)!;
  const unlockedTier = getPrizeForRank(playerRow.rank, state.fishCount);
  const unlockedMoney = unlockedTier?.money ?? 0;
  const unlockedXp = unlockedTier?.xp ?? 0;
  const claimableMoney = Math.max(0, unlockedMoney - state.claimedMoneyRubles);
  const claimableXp = Math.max(0, unlockedXp - state.claimedXp);

  return {
    spec,
    state,
    playerScore,
    playerRank: playerRow.rank,
    standings,
    unlockedMoney,
    unlockedXp,
    claimableMoney,
    claimableXp,
    remainingMs: Math.max(0, spec.endsAtMs - nowMs),
  };
}

export function claimTournamentPrize(
  save: PlayerSaveState,
  nowMs: number = Date.now(),
): { nextState: PlayerSaveState; claimed: boolean; rewardLabel: string } {
  const overview = evaluateTournament(save, nowMs);
  if (overview.claimableMoney <= 0 && overview.claimableXp <= 0) {
    return { nextState: save, claimed: false, rewardLabel: '' };
  }

  const nextXp = (save.xp ?? 0) + overview.claimableXp;
  const { level } = calculateLevelFromXp(nextXp);
  const nextTournamentState: TournamentSaveState = {
    ...overview.state,
    claimedMoneyRubles: overview.state.claimedMoneyRubles + overview.claimableMoney,
    claimedXp: overview.state.claimedXp + overview.claimableXp,
    claimedBestRank:
      overview.state.claimedBestRank !== undefined
        ? Math.min(overview.state.claimedBestRank, overview.playerRank)
        : overview.playerRank,
  };

  return {
    nextState: {
      ...save,
      money: save.money + overview.claimableMoney,
      totalMoneyEarned: (save.totalMoneyEarned ?? 0) + overview.claimableMoney,
      xp: nextXp,
      level,
      tournamentState: nextTournamentState,
    },
    claimed: true,
    rewardLabel: `${overview.spec.title} (${overview.playerRank} место): +${overview.claimableMoney.toLocaleString('ru-RU')} ₽ · +${overview.claimableXp} XP`,
  };
}
