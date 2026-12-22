import { AlertTriangle, Award, Check, RefreshCw, Sparkles } from 'lucide-react';
import { FISH_BY_ID } from '../game/data/fishCatalog';
import type { evaluateKeepnetCapacity } from '../game/fishingEngine';
import type { CaughtFish } from '../game/types';
import { FishIllustration } from './FishIllustration';

interface CatchModalProps {
  caught: CaughtFish;
  keepnetStatus: ReturnType<typeof evaluateKeepnetCapacity>;
  keepnetFish?: CaughtFish[];
  onKeep: () => void;
  onRelease: () => void;
  onReleaseFromKeepnet?: (uid: string) => void;
}

const TROPHY_LABELS: Record<CaughtFish['trophyRank'], { text: string; color: string }> = {
  common: { text: 'Обычный экземпляр', color: 'text-[#bdd0c0]' },
  large: { text: 'Крупный улов', color: 'text-[#7fd19f]' },
  trophy: { text: 'ТРОФЕЙ!', color: 'text-[#f0c05a]' },
  legendary: { text: 'РЕКОРД ВОДОЁМА!', color: 'text-[#ff8a54]' },
};

export function CatchModal({
  caught,
  keepnetStatus,
  keepnetFish = [],
  onKeep,
  onRelease,
  onReleaseFromKeepnet,
}: CatchModalProps) {
  const species = FISH_BY_ID[caught.speciesId];
  const rank = TROPHY_LABELS[caught.trophyRank];
  const isRare = Boolean(species?.isRareSpecial);
  const canKeep = keepnetStatus.canFitIncoming;
  const fillPct = Math.round(keepnetStatus.weightRatio * 100);
  const releasableFish = [...keepnetFish].sort((a, b) => a.marketPrice - b.marketPrice);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-black/65">
      <div
        className={`hud-panel-warm rounded-2xl max-w-md w-full max-h-[calc(100dvh-24px)] overflow-y-auto custom-scroll p-4 sm:p-6 text-[#edf3ee] ${
          isRare ? 'ring-2 ring-[#f0c05a]/80' : ''
        }`}
      >
        {isRare && (
          <div className="mb-3 px-3 py-1.5 rounded-lg bg-[#332710] border border-[#f0c05a]/55 text-[#f7ce6a] text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            <span>Особая редкая рыба водоёма!</span>
          </div>
        )}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className={`text-xs font-bold uppercase tracking-wider ${rank.color}`}>
              {rank.text}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f7faf7] mt-0.5">
              {caught.speciesName}
            </h2>
            {species && (
              <div className="text-xs italic text-[#9eb4a2]">{species.latinName}</div>
            )}
          </div>
          {caught.isNewRecord && (
            <div className="flex items-center gap-1 text-xs font-bold text-[#f5c85b] shrink-0">
              <Award className="w-4 h-4" />
              <span>Новый рекорд!</span>
            </div>
          )}
        </div>

        {/* Realistic Fish Illustration Stage */}
        {species && (
          <div className="bg-[#0e1915] border border-white/10 rounded-xl p-4 my-3 flex items-center justify-center">
            <FishIllustration species={species} className="w-full max-w-[280px] h-28" />
          </div>
        )}

        {/* Quantitative Metrics (tabular-nums) */}
        <div className="grid grid-cols-3 gap-2.5 my-3.5 font-mono-num">
          <div className="bg-[#111c17] rounded-xl p-2.5 border border-white/10 text-center">
            <div className="text-[11px] text-[#9eb4a2]">Вес</div>
            <div className="text-lg font-bold text-[#f7faf7]">{caught.weightKg.toFixed(2)} кг</div>
          </div>
          <div className="bg-[#111c17] rounded-xl p-2.5 border border-white/10 text-center">
            <div className="text-[11px] text-[#9eb4a2]">Длина</div>
            <div className="text-lg font-bold text-[#f7faf7]">{caught.lengthCm} см</div>
          </div>
          <div className="bg-[#111c17] rounded-xl p-2.5 border border-white/10 text-center">
            <div className="text-[11px] text-[#9eb4a2]">На рынке</div>
            <div className="text-lg font-bold text-[#e8bc5c]">{caught.marketPrice} ₽</div>
          </div>
        </div>

        {/* Keepnet Fill Summary */}
        <div
          data-testid="catch-keepnet-bar"
          className="bg-[#101a15] rounded-xl px-3 py-2 border border-white/10 text-xs font-mono-num"
        >
          <div className="flex items-center justify-between text-[#b8cbbd] mb-1">
            <span>{keepnetStatus.keepnet.name}</span>
            <span>
              {keepnetStatus.currentWeightKg.toFixed(1)} / {keepnetStatus.maxWeightKg} кг
            </span>
          </div>
          <div className="h-1.5 bg-black/50 rounded-full overflow-hidden">
            <div
              className="h-full"
              style={{
                width: `${Math.min(100, fillPct)}%`,
                backgroundColor: !canKeep ? '#e6492d' : fillPct >= 80 ? '#d9a43b' : '#4fb87a',
              }}
            />
          </div>
        </div>

        {!canKeep && keepnetStatus.overflowReason && (
          <div
            data-testid="catch-keepnet-overflow"
            className="mt-2.5 px-3 py-2 rounded-xl bg-[#3a1812] border border-[#e66948]/55 text-[#ffcab8] text-xs space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#f27c54] shrink-0 mt-0.5" />
              <span>{keepnetStatus.overflowReason}</span>
            </div>
            {onReleaseFromKeepnet && releasableFish.length > 0 && (
              <div className="space-y-1 pt-1.5 border-t border-white/10">
                <div className="text-[11px] font-semibold text-[#ffe0bd]">
                  Освободите место — отпустите рыбу из садка:
                </div>
                <div className="max-h-32 overflow-y-auto custom-scroll space-y-1 pr-0.5">
                  {releasableFish.map((item) => (
                    <div
                      key={item.uid}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#1c100d]/90 border border-white/10"
                    >
                      <div className="min-w-0 text-[11px]">
                        <div className="font-semibold text-[#f3ebe6] truncate">
                          {item.speciesName}
                        </div>
                        <div className="text-[#c5b0a7] font-mono-num">
                          {item.weightKg.toFixed(2)} кг · {item.marketPrice} ₽
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`release-keepnet-fish-${item.uid}`}
                        onClick={() => onReleaseFromKeepnet(item.uid)}
                        className="px-2.5 py-1 rounded-md bg-[#2a5e44] hover:bg-[#357756] text-white text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                      >
                        Отпустить
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2.5 mt-4">
          <button
            type="button"
            disabled={!canKeep}
            onClick={onKeep}
            className="flex-1 py-3 px-4 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 disabled:cursor-not-allowed text-[#111914] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{canKeep ? `В садок (+${caught.xpEarned} XP)` : 'Садок полон'}</span>
          </button>
          <button
            type="button"
            onClick={onRelease}
            className={`py-3 px-4 rounded-xl border text-sm flex items-center justify-center gap-1.5 cursor-pointer ${
              canKeep
                ? 'bg-[#1a2b23] hover:bg-[#243b30] border-white/15 text-[#d5e3d7] font-semibold'
                : 'flex-1 bg-[#256647] hover:bg-[#2f7d58] border-[#7fd19f]/50 text-white font-bold'
            }`}
          >
            <RefreshCw className="w-4 h-4" />
            <span>Отпустить (+{Math.round(caught.xpEarned * 1.35)} XP)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
