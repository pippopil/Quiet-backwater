import { useState } from 'react';
import { Award, BookOpen, Calendar, ChevronDown, ChevronUp, MapPin, Search, Sparkles, Trophy, X } from 'lucide-react';
import { BAIT_BY_ID } from '../game/data/catalog';
import { FISH_BY_ID, FISH_CATALOG } from '../game/data/fishCatalog';
import {
  RIG_LABELS,
  SEASON_LABELS,
  TIME_LABELS,
  WEATHER_LABELS,
} from '../game/fishingEngine';
import type { DiaryRecord, PlayerSaveState } from '../game/types';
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

const TROPHY_RANK_LABELS = {
  common: 'Обычная',
  large: 'Крупная',
  trophy: 'Трофей',
  legendary: 'Легенда',
} as const;

const TROPHY_RANK_CLASSES = {
  common: 'text-[#b8cbbd] bg-white/5 border-white/10',
  large: 'text-[#8ad8ec] bg-[#16313a] border-[#5ab3c7]/35',
  trophy: 'text-[#f3c662] bg-[#2a2210] border-[#e5b34b]/55',
  legendary: 'text-[#ffb26b] bg-[#331a10] border-[#f28540]/70',
} as const;

function formatCatchDate(iso?: string, gameDay?: string): string {
  if (!iso) return gameDay ?? 'Неизвестно';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return gameDay ?? iso;
    const formatted = dt.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    return gameDay ? `${formatted} · ${gameDay}` : formatted;
  } catch {
    return gameDay ?? iso;
  }
}

function getAllTimeBiggest(diary: Record<string, DiaryRecord>): { name: string; rec: DiaryRecord } | null {
  let best: DiaryRecord | null = null;
  for (const rec of Object.values(diary)) {
    if (!best || rec.maxWeightKg > best.maxWeightKg) {
      best = rec;
    }
  }
  if (!best) return null;
  return { name: FISH_BY_ID[best.speciesId]?.name ?? best.speciesId, rec: best };
}

export function FishDiaryModal({ save, onClose }: FishDiaryModalProps) {
  const [diaryFilter, setDiaryFilter] = useState<'all' | 'trophies' | 'rare' | 'caught' | 'uncaught'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'weight' | 'date' | 'count'>('name');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const rareSpeciesList = FISH_CATALOG.filter((sp) => sp.isRareSpecial);
  const caughtRareCount = rareSpeciesList.filter((sp) => Boolean(save.diary[sp.id])).length;
  const trophyCount = Object.values(save.diary).filter(
    (r) => r.bestTrophyRank === 'trophy' || r.bestTrophyRank === 'legendary',
  ).length;
  const biggest = getAllTimeBiggest(save.diary);
  const normalizedQuery = query.trim().toLowerCase();

  const filteredSpecies = FISH_CATALOG.filter((sp) => {
    const rec = save.diary[sp.id];
    if (diaryFilter === 'rare' && !sp.isRareSpecial) return false;
    if (diaryFilter === 'caught' && !rec) return false;
    if (diaryFilter === 'uncaught' && rec) return false;
    if (
      diaryFilter === 'trophies' &&
      (!rec || (rec.bestTrophyRank !== 'trophy' && rec.bestTrophyRank !== 'legendary'))
    ) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      sp.name.toLowerCase().includes(normalizedQuery) ||
      sp.latinName.toLowerCase().includes(normalizedQuery) ||
      sp.family.toLowerCase().includes(normalizedQuery) ||
      (rec?.bestWaterName ?? '').toLowerCase().includes(normalizedQuery) ||
      (rec?.bestSpotLabel ?? '').toLowerCase().includes(normalizedQuery)
    );
  }).sort((a, b) => {
    const ra = save.diary[a.id];
    const rb = save.diary[b.id];
    if (sortBy === 'weight') return (rb?.maxWeightKg ?? -1) - (ra?.maxWeightKg ?? -1);
    if (sortBy === 'count') return (rb?.caughtCount ?? -1) - (ra?.caughtCount ?? -1);
    if (sortBy === 'date') {
      const ta = ra?.bestDateIso ? new Date(ra.bestDateIso).getTime() : 0;
      const tb = rb?.bestDateIso ? new Date(rb.bestDateIso).getTime() : 0;
      return tb - ta;
    }
    return a.name.localeCompare(b.name, 'ru');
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
                ДНЕВНИК ТРОФЕЕВ И СПРАВОЧНИК
              </h2>
              <p className="text-[11px] sm:text-xs text-[#9eb4a2] font-mono-num">
                Видов: {Object.keys(save.diary).length}/{FISH_CATALOG.length} · Трофеев: {trophyCount} · Редких: {caughtRareCount}/{rareSpeciesList.length}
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

        {/* All-time biggest trophy highlight banner */}
        {biggest && (
          <div
            data-testid="diary-biggest-banner"
            className="px-4 sm:px-6 py-2.5 bg-[#1b170e] border-b border-[#e5b34b]/30 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="w-4 h-4 text-[#f5c45a] shrink-0" />
              <span className="text-[#d6c291]">Рекорд рыбалки:</span>
              <span className="font-bold text-white truncate">{biggest.name}</span>
              <span className="font-mono-num font-bold text-[#ffd466]">
                {biggest.rec.maxWeightKg.toFixed(2)} кг · {biggest.rec.maxLengthCm} см
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#c7bfa9] font-mono-num">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#8ad8ec]" />
                {biggest.rec.bestWaterName}
                {biggest.rec.bestSpotLabel ? ` · ${biggest.rec.bestSpotLabel}` : ''}
                {typeof biggest.rec.bestDepthM === 'number' ? ` (${biggest.rec.bestDepthM.toFixed(1)} м)` : ''}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3 h-3 text-[#e8bc5c]" />
                {formatCatchDate(biggest.rec.bestDateIso, biggest.rec.bestCaughtAt)}
              </span>
            </div>
          </div>
        )}

        {/* Search, Sort & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b border-white/10 bg-[#111e18] shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-[210px]">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-[#8ea693] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Рыба, водоём или точка..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[#0c1511] border border-white/10 text-xs text-white placeholder-[#7d9482] focus:outline-none focus:border-[#d4a853]/70"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Сортировка дневника"
              className="py-1.5 px-2.5 rounded-xl bg-[#0c1511] border border-white/10 text-xs text-[#dce8de] focus:outline-none focus:border-[#d4a853]/70 cursor-pointer"
            >
              <option value="name">По имени</option>
              <option value="weight">По рекорду (кг)</option>
              <option value="date">По дате поимки</option>
              <option value="count">По количеству</option>
            </select>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0e1813] rounded-xl border border-white/10 overflow-x-auto max-w-full">
            {(
              [
                ['all', `Все (${FISH_CATALOG.length})`],
                ['trophies', `Трофеи (${trophyCount})`],
                ['rare', `Редкие (${caughtRareCount}/${rareSpeciesList.length})`],
                ['caught', `Пойманные (${Object.keys(save.diary).length})`],
                ['uncaught', 'Осталось'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDiaryFilter(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  diaryFilter === key
                    ? key === 'rare' || key === 'trophies'
                      ? 'bg-[#b98225] text-[#111914]'
                      : 'bg-[#2a6b4e] text-white'
                    : 'text-[#a6baa9] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-6">
          {filteredSpecies.length === 0 ? (
            <div className="text-center py-14 text-sm text-[#9bb1a0]">
              По вашему запросу записи не найдены.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredSpecies.map((sp) => {
                const rec = save.diary[sp.id];
                const topList = rec?.topCatches ?? [];
                const isExpanded = expandedId === sp.id;

                return (
                  <div
                    key={sp.id}
                    data-testid={`diary-card-${sp.id}`}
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
                            {rec.maxWeightKg.toFixed(2)} кг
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

                    {/* Detailed Trophy Record Box */}
                    {rec && (
                      <div className="mb-2.5 p-2.5 rounded-xl bg-[#0e1914] border border-[#d4a853]/35 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#d4a853]">
                            Личный рекорд
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${TROPHY_RANK_CLASSES[rec.bestTrophyRank]}`}
                          >
                            {TROPHY_RANK_LABELS[rec.bestTrophyRank]}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-1 text-[11px] text-[#cdded0] font-mono-num">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#7fd2f5] shrink-0" />
                            <span className="truncate">
                              {rec.bestWaterName}
                              {rec.bestSpotLabel ? ` · ${rec.bestSpotLabel}` : ''}
                              {typeof rec.bestDepthM === 'number' ? ` · ${rec.bestDepthM.toFixed(1)} м` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[#c9d1ba]">
                            <Calendar className="w-3.5 h-3.5 text-[#e8bc5c] shrink-0" />
                            <span>{formatCatchDate(rec.bestDateIso, rec.bestCaughtAt)}</span>
                          </div>
                        </div>

                        {topList.length > 1 && (
                          <div className="pt-1 border-t border-white/10">
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : sp.id)}
                              className="w-full flex items-center justify-between text-[10.5px] font-semibold text-[#9fc4b0] hover:text-white cursor-pointer"
                            >
                              <span>История лучших поимок ({topList.length})</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                            {isExpanded && (
                              <div className="mt-1.5 space-y-1">
                                {topList.map((entry, idx) => (
                                  <div
                                    key={entry.uid}
                                    className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] font-mono-num px-2 py-1 rounded-lg bg-black/25 border border-white/5"
                                  >
                                    <span className="font-bold text-[#f3dfb0]">
                                      #{idx + 1} · {entry.weightKg.toFixed(2)} кг ({entry.lengthCm} см)
                                    </span>
                                    <span className="text-[#9ec7d6] truncate max-w-[190px]">
                                      {entry.waterName}
                                      {entry.spotLabel ? `, ${entry.spotLabel}` : ''}
                                    </span>
                                    <span className="text-[#8ea693] w-full">
                                      {formatCatchDate(entry.caughtDateIso, entry.caughtAt)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <p className="text-xs text-[#c2d3c5] leading-relaxed mb-2">{sp.description}</p>
                    {sp.behaviorDescription && (
                      <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-[#231f13] border border-[#d49a38]/35 text-[11px] text-[#f0cb73] leading-snug">
                        Особенность: {sp.behaviorDescription}
                      </div>
                    )}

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
