import { useState } from 'react';
import { Gavel, TrendingDown, TrendingUp, Users, X } from 'lucide-react';
import { ARTIFACT_BY_ID, ARTIFACT_RARITY_LABELS } from '../game/data/artifacts';
import {
  advanceAuctionRound,
  createArtifactAuction,
  type ArtifactAuctionState,
} from '../game/artifactAuction';
import type { CaughtArtifact } from '../game/types';
import { ArtifactIllustration } from './ArtifactIllustration';

interface ArtifactAuctionModalProps {
  artifact: CaughtArtifact;
  onAcceptSale: (artifactUid: string, finalPrice: number, buyerName: string) => void;
  onCancel: () => void;
}

export function ArtifactAuctionModal({
  artifact,
  onAcceptSale,
  onCancel,
}: ArtifactAuctionModalProps) {
  const [auction, setAuction] = useState<ArtifactAuctionState>(() =>
    createArtifactAuction(artifact),
  );
  const [lastEvent, setLastEvent] = useState<string>(() =>
    auction.marketMood === 'cold'
      ? `Спокойный зал: стартовая ставка ниже оценки (${artifact.marketPrice.toLocaleString('ru-RU')} ₽) — риск проигрыша!`
      : auction.marketMood === 'hot'
        ? `Ажиотаж! Коллекционеры спорят за лот (${artifact.marketPrice.toLocaleString('ru-RU')} ₽).`
        : `Открытие торгов! Рыночная оценка: ${artifact.marketPrice.toLocaleString('ru-RU')} ₽.`,
  );

  const spec = ARTIFACT_BY_ID[artifact.artifactId];
  const rarityMeta = ARTIFACT_RARITY_LABELS[artifact.rarity];
  const activeChallengers = auction.bidders.filter(
    (b) => !b.droppedOut && b.id !== auction.leaderId,
  );
  const canRaiseMore = auction.round < auction.maxRounds && activeChallengers.length > 0;
  const gainPct = Math.round(((auction.currentBid - artifact.marketPrice) / Math.max(1, artifact.marketPrice)) * 100);

  const handleNextRound = () => {
    const res = advanceAuctionRound(auction);
    setAuction(res.nextState);
    setLastEvent(res.eventText);
  };

  return (
    <div
      data-testid="artifact-auction-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-black/75"
    >
      <div className="hud-panel-warm rounded-2xl max-w-lg w-full max-h-[calc(100dvh-24px)] overflow-y-auto custom-scroll p-5 text-[#edf3ee]">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Gavel className="w-5 h-5 text-[#f0c05a] shrink-0" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#f7faf7] leading-tight">
                Аукцион находок
              </h2>
              <div className={`text-[11px] font-bold uppercase tracking-wider ${rarityMeta.color}`}>
                {rarityMeta.label} · {artifact.era}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Закрыть аукцион"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#edf3ee] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Lot Card */}
        <div className={`${rarityMeta.bg} border ${rarityMeta.border} rounded-xl p-3 flex items-center gap-3 mb-3.5`}>
          {spec && (
            <div className="w-20 shrink-0 bg-[#0d1612] rounded-lg p-1.5 border border-white/10 flex items-center justify-center">
              <ArtifactIllustration artifact={spec} className="w-16 h-12" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="font-bold text-base text-white truncate">{artifact.name}</div>
            <div className="text-xs text-[#b5c7b8] font-mono-num">
              Рыночная оценка: {artifact.marketPrice.toLocaleString('ru-RU')} ₽
            </div>
            <div className="text-[11px] text-[#9eb4a2] mt-0.5">
              Раунд торгов: {auction.round} / {auction.maxRounds}
            </div>
          </div>
        </div>

        {/* Current Best Bid */}
        <div className="bg-[#0e1914] border border-[#f0c05a]/45 rounded-xl p-3.5 text-center mb-3">
          <div className="text-[11px] uppercase tracking-wider text-[#b5c9b8]">
            Текущая лучшая ставка ({auction.leaderName})
          </div>
          <div
            data-testid="auction-current-bid"
            className="font-display text-3xl font-bold text-[#f5c85b] font-mono-num mt-0.5"
          >
            {auction.currentBid.toLocaleString('ru-RU')} ₽
          </div>
          <div
            className={`text-xs font-semibold inline-flex items-center gap-1 mt-0.5 font-mono-num ${
              gainPct > 0
                ? 'text-[#7fd19f]'
                : gainPct < 0
                  ? 'text-[#f27c54]'
                  : 'text-[#d8e0d8]'
            }`}
          >
            {gainPct < 0 ? (
              <TrendingDown className="w-3.5 h-3.5" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5" />
            )}
            <span>
              {gainPct > 0
                ? `+${gainPct}% к обычной цене`
                : gainPct < 0
                  ? `${gainPct}% ниже обычной цены`
                  : 'Ровно по рыночной цене'}
            </span>
          </div>
        </div>

        <div className="px-3 py-2 rounded-lg bg-[#16271f] border border-white/10 text-xs text-[#e5eedf] mb-3">
          {lastEvent}
        </div>

        {/* Buyers list */}
        <div className="mb-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#9db4a1] flex items-center gap-1.5 mb-2">
            <Users className="w-3.5 h-3.5" />
            <span>Участники торгов</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {auction.bidders.map((b) => {
              const isLeader = b.id === auction.leaderId;
              return (
                <div
                  key={b.id}
                  className={`rounded-lg px-3 py-2 border flex items-center justify-between text-xs ${
                    isLeader
                      ? 'bg-[#21331e] border-[#e8bc5c]/65 text-white'
                      : b.droppedOut
                        ? 'bg-[#121916] border-white/5 text-[#6f8274] line-through'
                        : 'bg-[#101c17] border-white/10 text-[#c9dacb]'
                  }`}
                >
                  <div>
                    <div className="font-semibold">{b.name}</div>
                    <div className="text-[10px] opacity-80">{b.role}</div>
                  </div>
                  <span className="font-semibold text-[11px]">
                    {isLeader ? 'Лидирует' : b.droppedOut ? 'Вышел' : 'Думает...'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            data-testid="auction-next-round"
            disabled={!canRaiseMore}
            onClick={handleNextRound}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#256647] hover:bg-[#2f7d58] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm cursor-pointer"
          >
            {canRaiseMore ? 'Ждать следующую ставку' : 'Ставки достигли максимума'}
          </button>
          <button
            type="button"
            data-testid="auction-accept-bid"
            onClick={() => onAcceptSale(artifact.uid, auction.currentBid, auction.leaderName)}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-sm cursor-pointer font-mono-num"
          >
            Продать за {auction.currentBid.toLocaleString('ru-RU')} ₽
          </button>
        </div>
      </div>
    </div>
  );
}
