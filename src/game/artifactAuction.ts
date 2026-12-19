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

export interface ArtifactAuctionState {
  artifact: CaughtArtifact;
  round: number;
  maxRounds: number;
  bidders: AuctionBidder[];
  currentBid: number;
  leaderId: string;
  leaderName: string;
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
  { id: 'collector_volga', name: 'Григорий Волгин', role: 'Коллекционер старины', minMult: 1.25, maxMult: 1.65, agg: 0.14 },
  { id: 'museum_rep', name: 'Анна Соколова', role: 'Краеведческий музей', minMult: 1.35, maxMult: 1.95, agg: 0.16 },
  { id: 'antique_dealer', name: 'Виктор Штерн', role: 'Антиквар из столицы', minMult: 1.45, maxMult: 2.25, agg: 0.19 },
  { id: 'private_buyer', name: 'Олег Морозов', role: 'Частный покупатель', minMult: 1.18, maxMult: 1.52, agg: 0.11 },
  { id: 'restorer', name: 'Илья Савин', role: 'Реставратор', minMult: 1.28, maxMult: 1.78, agg: 0.15 },
];

export function createArtifactAuction(
  artifact: CaughtArtifact,
  rng: () => number = Math.random,
): ArtifactAuctionState {
  const rarityBoost =
    artifact.rarity === 'relic'
      ? 0.25
      : artifact.rarity === 'rare'
        ? 0.15
        : artifact.rarity === 'uncommon'
          ? 0.08
          : 0;

  // Pick 3 distinct buyers
  const pool = [...BUYER_POOL];
  const selected: AuctionBidder[] = [];
  for (let i = 0; i < 3; i++) {
    const idx = Math.floor(rng() * pool.length);
    const b = pool.splice(idx, 1)[0];
    selected.push({
      id: b.id,
      name: b.name,
      role: b.role,
      maxMultiplier: Number((b.minMult + rng() * (b.maxMult - b.minMult) + rarityBoost).toFixed(2)),
      aggressiveness: Number((b.agg * (0.85 + rng() * 0.3)).toFixed(3)),
      droppedOut: false,
    });
  }

  const openingBidder = selected[0];
  const openingBid = Math.max(
    artifact.marketPrice + 20,
    Math.round((artifact.marketPrice * (1.03 + rng() * 0.08)) / 10) * 10,
  );

  return {
    artifact,
    round: 1,
    maxRounds: 5,
    bidders: selected,
    currentBid: openingBid,
    leaderId: openingBidder.id,
    leaderName: openingBidder.name,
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
    (b) => !b.droppedOut && b.id !== state.leaderId && b.maxMultiplier * basePrice > state.currentBid * 1.04,
  );

  // Mark bidders whose max is below next step as dropped out
  const nextBidders = state.bidders.map((b) => {
    if (b.droppedOut || b.id === state.leaderId) return b;
    if (b.maxMultiplier * basePrice <= state.currentBid * 1.05) {
      return { ...b, droppedOut: true };
    }
    return b;
  });

  if (eligible.length === 0 || nextRound > state.maxRounds) {
    return {
      nextState: {
        ...state,
        bidders: nextBidders,
        round: Math.min(state.maxRounds, nextRound),
      },
      eventText: 'Покупатели больше не готовы повышать — можно забирать текущую ставку.',
    };
  }

  // Pick strongest remaining challenger with slight randomness
  const challenger = eligible[Math.floor(rng() * eligible.length)];
  const rawStep = Math.round((basePrice * challenger.aggressiveness * (0.85 + rng() * 0.45)) / 10) * 10;
  const minStep = Math.max(30, Math.round((basePrice * 0.06) / 10) * 10);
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
