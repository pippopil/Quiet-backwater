import { useState } from 'react';
import { Award, BookOpen, Search, Sparkles, X } from 'lucide-react';
import { BAIT_BY_ID } from '../game/data/catalog';
import { FISH_CATALOG } from '../game/data/fishCatalog';
import {
  RIG_LABELS,
  SEASON_LABELS,
  TIME_LABELS,
  WEATHER_LABELS,
} from '../game/fishingEngine';
import type { PlayerSaveState } from '../game/types';
import { FishIllustration } from './FishIllustration';

interface FishDiaryModalProps {
  save: PlayerSaveState;
  onClose: () => void;
}

const FEEDING_LAYER_LABELS = {
  surface: 'Поверхность',
  mid: 'Толща воды',
  bottom: 'Придонный слой',
} as const;

const CURRENT_PREF_LABELS = {
  still: 'Стоячая вода',
  moderate: 'Умеренное течение',
  fast: 'Сильное течение',
} as const;

export function FishDiaryModal({ save, onClose }: FishDiaryModalProps) {
  const [diaryFilter, setDiaryFilter] = useState<'all' | 'rare' | 'caught'>('all');
  const [query, setQuery] = useState('');

  const rareSpeciesList = FISH_CATALOG.filter((sp) => sp.isRareSpecial);
  const caughtRareCount = rareSpeciesList.filter((sp) => Boolean(save.diary[sp.id])).length;
  const normalizedQuery = query.trim().toLowerCase();

  const filteredSpecies = FISH_CATALOG.filter((sp) => {
    if (diaryFilter === 'rare' && !sp.isRareSpecial) return false;
    if (diaryFilter === 'caught' && !save.diary[sp.id]) return false;
    if (!normalizedQuery) return true;
    return (
      sp.name.toLowerCase().includes(normalizedQuery) ||
      sp.latinName.toLowerCase().includes(normalizedQuery) ||
      sp.family.toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <div
      data-testid="fish-diary-modal"
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4 bg-black/75"
    >
      <div className="hud-panel rounded-2xl w-full max-w-5xl h-[94dvh] sm:h-[88dvh] flex flex-col overflow-hidden text-[#edf3ee]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0d1712]">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-[#d4a853] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-2xl font-bold tracking-wide text-[#f4f8f4] truncate">
                СПРАВОЧНИК И ДНЕВНИК РЫБ
              </h2>
              <p className="text-[11px] sm:text-xs text-[#9eb4a2] font-mono-num">
                Поймано видов: {Object.keys(save.diary).length} / {FISH_CATALOG.length} · Редких: {caughtRareCount}/{rareSpeciesList.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="fish-diary-close"
            onClick={onClose}
            aria-label="Закрыть справочник"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#edf3ee] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-white/10 bg-[#111e18] shrink-0">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#8ea693] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск рыбы по названию..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0c1511] border border-white/10 text-xs sm:text-sm text-white placeholder-[#7d9482] focus:outline-none focus:border-[#d4a853]/70"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0e1813] rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setDiaryFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                diaryFilter === 'all' ? 'bg-[#2a6b4e] text-white' : 'text-[#a6baa9]'
              }`}
            >
              Все ({FISH_CATALOG.length})
            </button>
            <button
              type="button"
              onClick={() => setDiaryFilter('rare')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                diaryFilter === 'rare' ? 'bg-[#b98225] text-[#111914]' : 'text-[#e8c26b]'
              }`}
            >
              Редкие ({caughtRareCount}/{rareSpeciesList.length})
            </button>
            <button
              type="button"
              onClick={() => setDiaryFilter('caught')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                diaryFilter === 'caught' ? 'bg-[#2a6b4e] text-white' : 'text-[#a6baa9]'
              }`}
            >
              Пойманные ({Object.keys(save.diary).length})
            </button>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-6">
          {filteredSpecies.length === 0 ? (
            <div className="text-center py-14 text-sm text-[#9bb1a0]">
              По вашему запросу виды не найдены.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredSpecies.map((sp) => {
                const rec = save.diary[sp.id];
                return (
                  <div
                    key={sp.id}
                    className={`rounded-2xl p-4 border ${
                      sp.isRareSpecial
                        ? 'bg-[#1c1a12] border-[#e5b34b]/60'
                        : rec
                          ? 'bg-[#14231c] border-[#d4a853]/45'
                          : 'bg-[#101a15] border-white/10'
                    }`}
                  >
                    {sp.isRareSpecial && (
                      <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#f3c662] flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Особая редкая рыба · {sp.basePricePerKg.toLocaleString('ru-RU')} ₽/кг</span>
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <div className="font-display text-lg font-bold text-white leading-tight">
                          {sp.name}
                        </div>
                        <div className="text-[11px] italic text-[#93aa98]">
                          {sp.latinName} · {sp.family}
                        </div>
                      </div>
                      {rec ? (
                        <div className="text-right font-mono-num shrink-0">
                          <div className="text-xs font-bold text-[#f0c05a] flex items-center gap-1 justify-end">
                            <Award className="w-3.5 h-3.5" />
                            Рекорд: {rec.maxWeightKg.toFixed(2)} кг
                          </div>
                          <div className="text-[11px] text-[#9eb4a2]">
                            {rec.maxLengthCm} см · Поймано: {rec.caughtCount}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#7f9684]">Ещё не поймана</span>
                      )}
                    </div>

                    <div className="bg-[#0c1410] rounded-xl p-2.5 border border-white/5 mb-2.5">
                      <FishIllustration species={sp} className="w-full h-24" />
                    </div>

                    <p className="text-xs text-[#c2d3c5] leading-relaxed mb-2">{sp.description}</p>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[#9eb4a2] font-mono-num pt-2 border-t border-white/10">
                      <div>
                        Вес в природе:{' '}
                        <span className="text-[#dce8de]">
                          {sp.minWeightKg}–{sp.maxWeightKg} кг
                        </span>
                      </div>
                      <div>
                        Трофей от:{' '}
                        <span className="text-[#e8bc5c]">{sp.trophyWeightKg} кг</span>
                      </div>
                      <div>
                        Темп. воды:{' '}
                        <span className="text-[#9ee0d0]">
                          +{sp.optimalWaterTempMin}..+{sp.optimalWaterTempMax}°C
                        </span>
                      </div>
                      <div>
                        Глубина:{' '}
                        <span className="text-[#dce8de]">
                          {sp.minDepthM}–{sp.maxDepthM} м ({FEEDING_LAYER_LABELS[sp.feedingLayer]})
                        </span>
                      </div>
                      <div>
                        Течение:{' '}
                        <span className="text-[#dce8de]">
                          {CURRENT_PREF_LABELS[sp.preferredCurrent]}
                        </span>
                      </div>
                      <div>
                        Осторожность:{' '}
                        <span className={sp.wariness >= 0.7 ? 'text-[#f0c05a]' : 'text-[#dce8de]'}>
                          {sp.wariness >= 0.75
                            ? 'Высокая (нужен флюр)'
                            : sp.wariness >= 0.45
                              ? 'Средняя'
                              : 'Низкая'}
                        </span>
                      </div>
                      <div>
                        Давление:{' '}
                        <span className="text-[#dce8de]">
                          {sp.optimalPressureMin}–{sp.optimalPressureMax} мм
                        </span>
                      </div>
                      <div>
                        Время клёва:{' '}
                        <span className="text-[#dce8de]">
                          {sp.preferredTime.map((t) => TIME_LABELS[t]).join(', ')}
                        </span>
                      </div>
                      <div>
                        Сезон:{' '}
                        <span className="text-[#dce8de]">
                          {sp.preferredSeasons.map((s) => SEASON_LABELS[s]).join(', ')}
                        </span>
                      </div>
                      <div>
                        Погода:{' '}
                        <span className="text-[#dce8de]">
                          {sp.preferredWeather.map((w) => WEATHER_LABELS[w]).join(', ')}
                        </span>
                      </div>
                      <div className="col-span-2">
                        Снасти и наживки:{' '}
                        <span className="text-[#c5ebd0]">
                          {sp.preferredRigs.map((r) => RIG_LABELS[r]).join('/')} ·{' '}
                          {sp.preferredBaits.map((b) => BAIT_BY_ID[b]?.name ?? b).join(', ')}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
