import { useState } from 'react';
import {
  Coins,
  Compass,
  Fish,
  MessageCircle,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import {
  buildBribeSuccessLine,
  buildNpcBiteReply,
  buildNpcCatchReply,
  createSecretTipFromNpc,
} from '../game/npcDialogue';
import type {
  NpcProfile,
  NpcSecretTip,
  PlayerSaveState,
  WaterBody,
} from '../game/types';

interface NpcDialogueModalProps {
  npc: NpcProfile;
  allNpcs: NpcProfile[];
  water: WaterBody;
  save: PlayerSaveState;
  onSelectNpc: (npc: NpcProfile) => void;
  onBribeNpc: (npc: NpcProfile, tip: NpcSecretTip) => void;
  onClose: () => void;
}

const MOOD_META = {
  friendly: { label: 'Доброжелательный', cls: 'bg-[#193b29] text-[#8be0ad] border-[#5ec289]/40' },
  grumpy: { label: 'Угрюмый', cls: 'bg-[#451d18] text-[#ffbfa6] border-[#e07048]/45' },
  secretive: { label: 'Скрытный', cls: 'bg-[#3d3017] text-[#f5d388] border-[#d9a645]/45' },
} as const;

export function NpcDialogueModal({
  npc,
  allNpcs,
  water,
  save,
  onSelectNpc,
  onBribeNpc,
  onClose,
}: NpcDialogueModalProps) {
  const alreadyBribed = Boolean(save.npcBribedIds?.includes(npc.id));
  const [speechText, setSpeechText] = useState<string>('');
  const [wasRefused, setWasRefused] = useState<boolean>(false);
  const [unlockedTip, setUnlockedTip] = useState<NpcSecretTip | null>(null);
  const [lastInitKey, setLastInitKey] = useState<string>('');

  const initKey = `${npc.id}:${water.name}`;
  if (lastInitKey !== initKey) {
    setLastInitKey(initKey);
    setWasRefused(false);
    const existingTip = Object.values(save.npcTips ?? {}).find(
      (t) => t.npcName === npc.name || t.waterId === npc.rumorWaterId,
    );
    if (alreadyBribed && existingTip) {
      setUnlockedTip(existingTip);
      setSpeechText(
        `А, это снова ты! Помнишь, я тебе про «${existingTip.waterName}» говорил? Не упусти «${existingTip.speciesName}».`,
      );
    } else if (npc.mood === 'grumpy') {
      setUnlockedTip(null);
      setSpeechText('Чего встал над душой? Тут место занято. Задавай вопрос быстрее или проходи мимо.');
    } else if (npc.mood === 'secretive') {
      setUnlockedTip(null);
      setSpeechText('Тише, спугнёшь… Что хотел узнать у старого рыбака?');
    } else {
      setUnlockedTip(null);
      setSpeechText(`Приветствую на «${water.name}»! Хороший денёк у воды. Спрашивай, что интересует.`);
    }
  }

  const handleAskBite = () => {
    const res = buildNpcBiteReply(npc, water, save, alreadyBribed);
    setWasRefused(res.refused);
    setSpeechText(res.text);
  };

  const handleAskCatch = () => {
    const res = buildNpcCatchReply(npc, alreadyBribed);
    setWasRefused(res.refused);
    setSpeechText(res.text);
  };

  const handleOfferBribe = () => {
    if (alreadyBribed || save.money < npc.bribeCostRubles) return;
    const tip = createSecretTipFromNpc(npc, save.weather.dayNumber, npc.bribeCostRubles);
    setWasRefused(false);
    setUnlockedTip(tip);
    setSpeechText(buildBribeSuccessLine(npc, tip));
    onBribeNpc(npc, tip);
  };

  const moodMeta = MOOD_META[npc.mood];
  const canAffordBribe = save.money >= npc.bribeCostRubles;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-black/72"
      data-testid="npc-dialogue-modal"
    >
      <div className="hud-panel rounded-2xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden text-[#edf3ee] border border-[#d4a853]/35 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#0d1712] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#1a2e24] border border-[#d4a853]/50 flex items-center justify-center shrink-0">
              <UserRound className="w-5 h-5 text-[#e8bc5c]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-lg font-bold text-[#f4f8f4] truncate">
                  {npc.name}
                </h2>
                <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${moodMeta.cls}`}>
                  {moodMeta.label}
                </span>
              </div>
              <div className="text-[11px] text-[#9eb5a3] capitalize">{npc.title}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть беседу"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#edf3ee] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Angler switcher on current water body */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-white/8 bg-[#101c16] overflow-x-auto custom-scroll shrink-0">
          <span className="text-[10px] uppercase tracking-wider text-[#8ba391] shrink-0 mr-1">
            На берегу:
          </span>
          {allNpcs.map((cand) => {
            const active = cand.id === npc.id;
            return (
              <button
                key={cand.id}
                type="button"
                onClick={() => onSelectNpc(cand)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#d49a38] text-[#111914]'
                    : 'bg-white/6 text-[#c5d6c7] hover:bg-white/12'
                }`}
              >
                {cand.name}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-3">
          {/* Speech Bubble */}
          <div
            data-testid="npc-speech-text"
            className={`rounded-xl p-3.5 border text-sm leading-relaxed ${
              wasRefused
                ? 'bg-[#2a1614] border-[#e07048]/45 text-[#ffd9cc]'
                : 'bg-[#13231c] border-white/12 text-[#eef5ef]'
            }`}
          >
            <div className="flex items-start gap-2">
              <MessageCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#e8bc5c]" />
              <p>{speechText}</p>
            </div>
          </div>

          {/* Unlocked Legendary Tip Card */}
          {unlockedTip && (
            <div
              data-testid="npc-legendary-tip"
              className="rounded-xl p-3.5 bg-gradient-to-br from-[#2b2412] to-[#13231b] border border-[#e6b95c]/55 space-y-1.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#f4cf72] uppercase tracking-wide">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Секрет о легендарной рыбе</span>
              </div>
              <div className="text-sm font-bold text-white">
                {unlockedTip.speciesName} — «{unlockedTip.waterName}»
              </div>
              <div className="text-xs text-[#d7e5d9] space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Fish className="w-3.5 h-3.5 text-[#87d1a5] shrink-0" />
                  <span>Наживки: {unlockedTip.recommendedBaitNames.join(', ')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#8ed8e6] shrink-0" />
                  <span>
                    Время: {unlockedTip.bestTimeLabel} · Глубина: {unlockedTip.depthHint}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Question & Bribe Actions */}
          <div className="grid grid-cols-1 gap-2 pt-1">
            <button
              type="button"
              data-testid="npc-ask-bite"
              onClick={handleAskBite}
              className="w-full py-2.5 px-3.5 rounded-xl bg-[#193026] hover:bg-[#224133] border border-[#62b587]/35 text-left text-xs sm:text-sm font-semibold text-[#edf5ee] flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>«Как сегодня клюёт?»</span>
              <MessageCircle className="w-4 h-4 text-[#7fd19f] shrink-0" />
            </button>

            <button
              type="button"
              data-testid="npc-ask-catch"
              onClick={handleAskCatch}
              className="w-full py-2.5 px-3.5 rounded-xl bg-[#193026] hover:bg-[#224133] border border-[#62b587]/35 text-left text-xs sm:text-sm font-semibold text-[#edf5ee] flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>«Что поймал и на какую наживку?»</span>
              <Fish className="w-4 h-4 text-[#8ed8e6] shrink-0" />
            </button>

            {!alreadyBribed && (
              <button
                type="button"
                data-testid="npc-offer-bribe"
                disabled={!canAffordBribe}
                onClick={handleOfferBribe}
                className="w-full py-2.5 px-3.5 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-45 text-[#111914] font-bold text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer shadow-lg"
              >
                <span className="text-left">
                  Предложить вознаграждение ({npc.bribeCostRubles.toLocaleString('ru-RU')} ₽) за секрет о легенде
                </span>
                <Coins className="w-4 h-4 shrink-0" />
              </button>
            )}

            {!alreadyBribed && !canAffordBribe && (
              <div className="text-[11px] text-[#f0a587] text-center">
                Недостаточно средств (у вас {save.money.toLocaleString('ru-RU')} ₽)
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
