import type { CaughtArtifact } from './types';

export interface AuctionBidder {
  id: string;
  name: string;
  role: string;
  maxMultiplier: number; // max willingness relative to marketPrice
  aggressiveness: number; // 0.05..0.22 step per round
  droppedOut: boolean;
}

export interface AuctionBidEntry {
  round: number;
  bidderId: string;
  bidderName: string;
  amount: number;
}

export type AuctionMarketMood = 'cold' | 'normal' | 'hot';

export interface ArtifactAuctionState {
  artifact: CaughtArtifact;
  round: number;
  maxRounds: number;
  bidders: AuctionBidder[];
  currentBid: number;
  leaderId: string;
  leaderName: string;
  marketMood: AuctionMarketMood;
  history: AuctionBidEntry[];
  status: 'active' | 'sold' | 'withdrawn';
}

const BUYER_POOL: Array<{
  id: string;
  name: string;
  role: string;
  minMult: number;
  maxMult: number;
  agg: number;
}> = [
  { id: 'collector_volga', name: 'Григорий Волгин', role: 'Коллекционер старины', minMult: 0.72, maxMult: 1.55, agg: 0.12 },
  { id: 'museum_rep', name: 'Анна Соколова', role: 'Краеведческий музей', minMult: 0.78, maxMult: 1.75, agg: 0.14 },
  { id: 'antique_dealer', name: 'Виктор Штерн', role: 'Антиквар из столицы', minMult: 0.68, maxMult: 1.98, agg: 0.17 },
  { id: 'private_buyer', name: 'Олег Морозов', role: 'Частный покупатель', minMult: 0.62, maxMult: 1.38, agg: 0.10 },
  { id: 'restorer', name: 'Илья Савин', role: 'Реставратор', minMult: 0.70, maxMult: 1.62, agg: 0.13 },
];

export function createArtifactAuction(
  artifact: CaughtArtifact,
  rng: () => number = Math.random,
): ArtifactAuctionState {
  const rarityBoost =
    artifact.rarity === 'relic'
      ? 0.18
      : artifact.rarity === 'rare'
        ? 0.10
        : artifact.rarity === 'uncommon'
          ? 0.04
          : 0;

  // Authentic risk/reward market mood roll: ~35% cold (loss risk), ~40% normal, ~25% hot
  const moodRoll = rng();
  const marketMood: AuctionMarketMood =
    moodRoll < 0.35 ? 'cold' : moodRoll < 0.75 ? 'normal' : 'hot';
  const moodShift = marketMood === 'cold' ? -0.24 : marketMood === 'hot' ? 0.22 : 0.0;

  // Pick 3 distinct buyers
  const pool = [...BUYER_POOL];
  const selected: AuctionBidder[] = [];
  for (let i = 0; i < 3; i++) {
    const idx = Math.floor(rng() * pool.length);
    const b = pool.splice(idx, 1)[0];
    const rawCap = b.minMult + rng() * (b.maxMult - b.minMult) + rarityBoost + moodShift;
    selected.push({
      id: b.id,
      name: b.name,
      role: b.role,
      maxMultiplier: Number(Math.max(0.58, Math.min(2.35, rawCap)).toFixed(2)),
      aggressiveness: Number((b.agg * (0.8 + rng() * 0.35)).toFixed(3)),
      droppedOut: false,
    });
  }

  const openingBidder = selected[0];
  const openFactor =
    marketMood === 'cold'
      ? 0.68 + rng() * 0.18
      : marketMood === 'hot'
        ? 0.96 + rng() * 0.16
        : 0.84 + rng() * 0.18;
  const openingBid = Math.max(
    50,
    Math.round((artifact.marketPrice * openFactor) / 10) * 10,
  );

  return {
    artifact,
    round: 1,
    maxRounds: 5,
    bidders: selected,
    currentBid: openingBid,
    leaderId: openingBidder.id,
    leaderName: openingBidder.name,
    marketMood,
    history: [
      {
        round: 1,
        bidderId: openingBidder.id,
        bidderName: openingBidder.name,
        amount: openingBid,
      },
    ],
    status: 'active',
  };
}

export function advanceAuctionRound(
  state: ArtifactAuctionState,
  rng: () => number = Math.random,
): { nextState: ArtifactAuctionState; eventText: string } {
  if (state.status !== 'active') {
    return { nextState: state, eventText: 'Торги завершены.' };
  }

  const nextRound = state.round + 1;
  const basePrice = Math.max(100, state.artifact.marketPrice);

  // Challengers who aren't leading and haven't dropped out
  const eligible = state.bidders.filter(
    (b) => !b.droppedOut && b.id !== state.leaderId && b.maxMultiplier * basePrice > state.currentBid * 1.03,
  );

  // Mark bidders whose max is below next step as dropped out
  const nextBidders = state.bidders.map((b) => {
    if (b.droppedOut || b.id === state.leaderId) return b;
    if (b.maxMultiplier * basePrice <= state.currentBid * 1.04) {
      return { ...b, droppedOut: true };
    }
    return b;
  });

  if (eligible.length === 0 || nextRound > state.maxRounds) {
    // In a cold market when waiting too long, the remaining leader can slightly lower their offer or hold firm
    const coldPullback =
      state.marketMood === 'cold' && rng() < 0.45 && state.currentBid > basePrice * 0.62;
    if (coldPullback) {
      const reducedBid = Math.max(
        50,
        Math.round((state.currentBid * (0.9 + rng() * 0.05)) / 10) * 10,
      );
      return {
        nextState: {
          ...state,
          bidders: nextBidders,
          currentBid: reducedBid,
          round: Math.min(state.maxRounds, nextRound),
        },
        eventText: `Спрос слабый — ${state.leaderName} снизил предложение до ${reducedBid.toLocaleString('ru-RU')} ₽!`,
      };
    }
    return {
      nextState: {
        ...state,
        bidders: nextBidders,
        round: Math.min(state.maxRounds, nextRound),
      },
      eventText: 'Покупатели больше не готовы повышать — можно забирать текущую ставку или снять лот.',
    };
  }

  // Pick a remaining challenger; in cold/normal markets they sometimes lose nerve and drop out
  const challenger = eligible[Math.floor(rng() * eligible.length)];
  const passChance =
    state.marketMood === 'cold' ? 0.36 : state.marketMood === 'normal' ? 0.16 : 0.05;
  if (rng() < passChance) {
    const updatedBidders = nextBidders.map((b) =>
      b.id === challenger.id ? { ...b, droppedOut: true } : b,
    );
    const lossDrop = state.marketMood === 'cold' && rng() < 0.4;
    const adjustedBid = lossDrop
      ? Math.max(50, Math.round((state.currentBid * (0.92 + rng() * 0.04)) / 10) * 10)
      : state.currentBid;
    return {
      nextState: {
        ...state,
        bidders: updatedBidders,
        currentBid: adjustedBid,
        round: nextRound,
      },
      eventText: lossDrop
        ? `${challenger.name} усомнился в ценности и вышел; ${state.leaderName} сбил ставку до ${adjustedBid.toLocaleString('ru-RU')} ₽.`
        : `${challenger.name} не стал рисковать и вышел из торгов.`,
    };
  }

  const rawStep = Math.round((basePrice * challenger.aggressiveness * (0.75 + rng() * 0.5)) / 10) * 10;
  const minStep = Math.max(20, Math.round((basePrice * 0.04) / 10) * 10);
  const capPrice = Math.round((basePrice * challenger.maxMultiplier) / 10) * 10;
  const nextBid = Math.min(capPrice, state.currentBid + Math.max(minStep, rawStep));

  if (nextBid <= state.currentBid) {
    const updatedBidders = nextBidders.map((b) =>
      b.id === challenger.id ? { ...b, droppedOut: true } : b,
    );
    return {
      nextState: {
        ...state,
        bidders: updatedBidders,
        round: nextRound,
      },
      eventText: `${challenger.name} вышел из торгов.`,
    };
  }

  const entry: AuctionBidEntry = {
    round: nextRound,
    bidderId: challenger.id,
    bidderName: challenger.name,
    amount: nextBid,
  };

  return {
    nextState: {
      ...state,
      round: nextRound,
      bidders: nextBidders,
      currentBid: nextBid,
      leaderId: challenger.id,
      leaderName: challenger.name,
      history: [entry, ...state.history],
    },
    eventText: `${challenger.name} перебил ставку: ${nextBid.toLocaleString('ru-RU')} ₽!`,
  };
}
