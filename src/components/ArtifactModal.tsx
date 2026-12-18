import { Check, Coins, Sparkles } from 'lucide-react';
import { ARTIFACT_BY_ID, ARTIFACT_RARITY_LABELS } from '../game/data/artifacts';
import type { CaughtArtifact } from '../game/types';
import { ArtifactIllustration } from './ArtifactIllustration';

interface ArtifactModalProps {
  artifact: CaughtArtifact;
  onKeep: () => void;
  onSellNow: () => void;
}

export function ArtifactModal({ artifact, onKeep, onSellNow }: ArtifactModalProps) {
  const spec = ARTIFACT_BY_ID[artifact.artifactId];
  const rarityMeta = ARTIFACT_RARITY_LABELS[artifact.rarity];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-black/70">
      <div
        className={`hud-panel-warm rounded-2xl max-w-md w-full max-h-[calc(100dvh-24px)] overflow-y-auto custom-scroll p-4 sm:p-6 text-[#edf3ee] border ${rarityMeta.border}`}
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div
              className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${rarityMeta.color}`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{rarityMeta.label}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f7faf7] mt-0.5 leading-tight">
              {artifact.name}
            </h2>
            <div className="text-xs italic text-[#9eb4a2]">{artifact.era}</div>
          </div>
          {artifact.isFirstDiscovery && (
            <div className="text-xs font-bold text-[#f5c85b] shrink-0 bg-[#2c2414] border border-[#e5b34b]/40 px-2.5 py-1 rounded-lg">
              Новая находка!
            </div>
          )}
        </div>

        {/* Artifact Artwork Stage */}
        {spec && (
          <div className="bg-[#0e1915] border border-white/10 rounded-xl p-4 my-3 flex items-center justify-center">
            <ArtifactIllustration artifact={spec} className="w-full max-w-[200px] h-28" />
          </div>
        )}

        {spec && (
          <p className="text-xs text-[#c5d6c8] leading-relaxed mb-3">{spec.description}</p>
        )}

        {/* Metrics */}
        <div className="grid grid-cols-3 gap-2.5 my-3 font-mono-num">
          <div className="bg-[#111c17] rounded-xl p-2.5 border border-white/10 text-center">
            <div className="text-[11px] text-[#9eb4a2]">Вес</div>
            <div className="text-base font-bold text-[#f7faf7]">{artifact.weightKg.toFixed(2)} кг</div>
          </div>
          <div className="bg-[#111c17] rounded-xl p-2.5 border border-white/10 text-center">
            <div className="text-[11px] text-[#9eb4a2]">Опыт</div>
            <div className="text-base font-bold text-[#87d1a5]">+{artifact.xpEarned} XP</div>
          </div>
          <div className="bg-[#111c17] rounded-xl p-2.5 border border-white/10 text-center">
            <div className="text-[11px] text-[#9eb4a2]">Оценка</div>
            <div className="text-base font-bold text-[#f0c05a]">
              {artifact.marketPrice.toLocaleString('ru-RU')} ₽
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 mt-4">
          <button
            type="button"
            onClick={onKeep}
            className="flex-1 py-3 px-3 rounded-xl bg-[#256647] hover:bg-[#2f7d58] text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>В рюкзак</span>
          </button>
          <button
            type="button"
            onClick={onSellNow}
            className="flex-1 py-3 px-3 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer font-mono-num"
          >
            <Coins className="w-4 h-4" />
            <span>Продать ({artifact.marketPrice.toLocaleString('ru-RU')} ₽)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
