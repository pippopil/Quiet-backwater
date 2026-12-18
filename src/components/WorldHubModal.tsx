import { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Car,
  Check,
  FlaskConical,
  Lock,
  MapPin,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  X,
} from 'lucide-react';
import {
  ARTIFACT_BY_ID,
  ARTIFACT_CATALOG,
  ARTIFACT_RARITY_LABELS,
} from '../game/data/artifacts';
import {
  BAITS,
  BAIT_BY_ID,
  GROUNDBAIT_INGREDIENTS,
  KEEPNETS,
  LANDING_NETS,
  LINES,
  REELS,
  RODS,
  VEHICLES,
  VEHICLE_BY_ID,
  WORK_JOBS,
} from '../game/data/catalog';
import { FISH_BY_ID, FISH_CATALOG } from '../game/data/fishCatalog';
import { WATER_BODIES } from '../game/data/waters';
import {
  RIG_LABELS,
  SEASON_LABELS,
  TIME_LABELS,
  WEATHER_LABELS,
  calculateLevelFromXp,
  canVehicleAccessWater,
  checkWaterUnlockStatus,
  evaluateGroundbaitCraft,
  evaluateKeepnetCapacity,
} from '../game/fishingEngine';
import {
  calculateVehicleRepairCost,
  getVehicleDamageSummary,
} from '../game/engine3d/vehiclePhysics';
import type {
  DrivingDestination,
  FishTraitTag,
  PlayerSaveState,
  VehicleClass,
} from '../game/types';
import { ArtifactIllustration } from './ArtifactIllustration';
import { FishIllustration } from './FishIllustration';

export type HubTab = 'waters' | 'shop' | 'market' | 'craft' | 'work' | 'diary';

interface WorldHubModalProps {
  initialTab: HubTab;
  save: PlayerSaveState;
  onClose: () => void;
  onUnlockWater: (waterId: string) => void;
  onTravelToDestination: (dest: DrivingDestination, instant: boolean) => void;
  onBuyRod: (rodId: string) => void;
  onBuyReel: (reelId: string) => void;
  onBuyLine: (lineId: string) => void;
  onBuyBait: (baitId: string) => void;
  onBuyKeepnet: (keepnetId: string) => void;
  onEquipKeepnet: (keepnetId: string) => void;
  onBuyLandingNet: (landingNetId: string) => void;
  onEquipLandingNet: (landingNetId: string) => void;
  onBuyIngredient: (ingId: string) => void;
  onBuyVehicle: (vehicleId: VehicleClass) => void;
  onSelectVehicle: (vehicleId: VehicleClass) => void;
  onRepairVehicle: (vehicleId: VehicleClass) => void;
  onSellFish: (uid: string) => void;
  onSellAllFish: () => void;
  onSellArtifact: (uid: string) => void;
  onSellAllArtifacts: () => void;
  onCraftGroundbait: (baseId: string, aromaId: string, additiveId: string, sellImmediately: boolean) => void;
  onThrowGroundbait: (batchId: string) => void;
  onSellGroundbait: (batchId: string) => void;
  onCompleteQuickJob: (jobId: string) => void;
}

const SHOP_CATEGORIES = [
  { id: 'rods', label: 'Удилища' },
  { id: 'reels', label: 'Катушки' },
  { id: 'lines', label: 'Лески' },
  { id: 'baits', label: 'Наживки' },
  { id: 'nets', label: 'Садки и подсаки' },
  { id: 'vehicles', label: 'Техника' },
] as const;

const SHOP_TRAIT_FILTERS: Array<{ id: 'all' | FishTraitTag; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'peaceful', label: 'Мирная' },
  { id: 'predator', label: 'Хищник' },
  { id: 'fast_current', label: 'Течение' },
  { id: 'wary', label: 'Осторожная' },
  { id: 'trophy_heavy', label: 'Трофей' },
];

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

export function WorldHubModal({
  initialTab,
  save,
  onClose,
  onUnlockWater,
  onTravelToDestination,
  onBuyRod,
  onBuyReel,
  onBuyLine,
  onBuyBait,
  onBuyKeepnet,
  onEquipKeepnet,
  onBuyLandingNet,
  onEquipLandingNet,
  onBuyIngredient,
  onBuyVehicle,
  onSelectVehicle,
  onRepairVehicle,
  onSellFish,
  onSellAllFish,
  onSellArtifact,
  onSellAllArtifacts,
  onCraftGroundbait,
  onThrowGroundbait,
  onSellGroundbait,
  onCompleteQuickJob,
}: WorldHubModalProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [shopCat, setShopCat] = useState<(typeof SHOP_CATEGORIES)[number]['id']>('rods');
  const [traitFilter, setTraitFilter] = useState<'all' | FishTraitTag>('all');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Groundbait crafting selection
  const bases = GROUNDBAIT_INGREDIENTS.filter((i) => i.category === 'base');
  const aromas = GROUNDBAIT_INGREDIENTS.filter((i) => i.category === 'aroma');
  const additives = GROUNDBAIT_INGREDIENTS.filter((i) => i.category === 'additive');

  const [baseId, setBaseId] = useState(bases[0].id);
  const [aromaId, setAromaId] = useState(aromas[0].id);
  const [additiveId, setAdditiveId] = useState(additives[0].id);
  const [diaryFilter, setDiaryFilter] = useState<'all' | 'rare' | 'caught'>('all');

  const levelInfo = calculateLevelFromXp(save.xp);
  const craftPreview = evaluateGroundbaitCraft(baseId, aromaId, additiveId);
  const keepnetCap = evaluateKeepnetCapacity(save);
  const keepnetTotal = save.keepnet.reduce((acc, f) => acc + f.marketPrice, 0);
  const artifactsTotal = save.artifacts.reduce((acc, a) => acc + a.marketPrice, 0);
  const rareSpeciesList = FISH_CATALOG.filter((sp) => sp.isRareSpecial);
  const caughtRareCount = rareSpeciesList.filter((sp) => Boolean(save.diary[sp.id])).length;

  const tabs: Array<{ id: HubTab; label: string; icon: typeof MapPin }> = [
    { id: 'waters', label: 'Водоёмы (10)', icon: MapPin },
    { id: 'shop', label: 'Магазин', icon: ShoppingBag },
    {
      id: 'market',
      label:
        save.keepnet.length + save.artifacts.length > 0
          ? `Рынок (${save.keepnet.length + save.artifacts.length})`
          : 'Рынок и скупка',
      icon: Store,
    },
    { id: 'craft', label: 'Прикормка', icon: FlaskConical },
    { id: 'work', label: 'Работа', icon: Briefcase },
    { id: 'diary', label: 'Дневник рыб', icon: BookOpen },
  ];

  const hasBase = (save.ingredientInventory[baseId] ?? 0) > 0;
  const hasAroma = (save.ingredientInventory[aromaId] ?? 0) > 0;
  const hasAdditive = (save.ingredientInventory[additiveId] ?? 0) > 0;
  const canCraftNow = hasBase && hasAroma && hasAdditive;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4 bg-black/75">
      <div className="hud-panel rounded-2xl w-full max-w-5xl h-[94dvh] sm:h-[88dvh] flex flex-col overflow-hidden text-[#edf3ee]">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0d1712]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-[#f4f8f4]">
              БАЗА РЫБАКА И КАРТА
            </h2>
            <div className="flex items-center gap-3 text-xs sm:text-sm font-mono-num">
              <span className="text-[#e8bc5c] font-bold">{save.money.toLocaleString('ru-RU')} ₽</span>
              <span className="text-[#9fb7a5]">
                Ур. {levelInfo.level} ({levelInfo.currentXp}/{levelInfo.nextLevelXp} XP)
              </span>
              <span className="hidden md:inline text-[#8fb8a0]">
                Транспорт: {VEHICLE_BY_ID[save.selectedVehicleId].name}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть базу"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#edf3ee] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Разделы базы"
          className="flex items-center gap-1.5 px-3 sm:px-6 py-2.5 border-b border-white/10 bg-[#111e18] overflow-x-auto custom-scroll shrink-0"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#d49a38] text-[#111914]'
                    : 'bg-white/5 text-[#bfd1c2] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-6">
          {/* ================= 1. 10 WATER BODIES ================= */}
          {tab === 'waters' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#f4f7f2]">
                    Карта водоёмов (10 локаций)
                  </h3>
                  <p className="text-xs text-[#a5b9a8]">
                    Выбирайте транспорт и отправляйтесь на рыбалку. Глухие водоёмы требуют внедорожник 4×4, болотоход или СВП.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onTravelToDestination(
                        {
                          type: 'shop',
                          id: 'town_shop',
                          title: 'Рыболовный магазин «Клёвое место»',
                          subtitle: 'Снасти, наживки и техника',
                          distanceM: 650,
                          terrain: 'asphalt',
                          requiredVehicle: 'sedan',
                        },
                        false,
                      )
                    }
                    className="px-3 py-2 rounded-xl bg-[#1f362c] hover:bg-[#2a473a] border border-white/10 text-[#dce9de] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Car className="w-4 h-4 text-[#d4a853]" />
                    <span>Поехать на авто в магазин</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {WATER_BODIES.map((water) => {
                  const status = checkWaterUnlockStatus(save, water.id);
                  const isCurrent = save.currentWaterId === water.id;
                  const reqVehicle = VEHICLE_BY_ID[water.requiredVehicle];
                  const activeVehicleId = save.selectedVehicleId;
                  const activeVehicle = VEHICLE_BY_ID[activeVehicleId];
                  const activeVehicleFits = canVehicleAccessWater(activeVehicleId, water);

                  return (
                    <div
                      key={water.id}
                      className={`rounded-2xl p-4 border transition-colors ${
                        isCurrent
                          ? 'bg-[#182c22] border-[#d4a853]/70'
                          : status.unlocked
                            ? 'bg-[#121f19] border-white/12'
                            : 'bg-[#0f1814] border-white/8 opacity-90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div>
                          <div className="text-[11px] text-[#9eb4a2] font-mono-num">
                            #{water.order} · {water.region} · глубина до {water.maxDepthM} м
                          </div>
                          <h4 className="font-display text-lg font-bold text-[#f4f7f2] leading-snug">
                            {water.name}
                          </h4>
                        </div>
                        {isCurrent && (
                          <span className="text-xs font-bold text-[#e6be6c] shrink-0">Выбрано</span>
                        )}
                      </div>

                      {/* Unique Feature ("Фишка водоёма") */}
                      <div className="text-xs font-semibold text-[#87d1a5] mb-1">
                        Фишка: {water.featureTitle}
                      </div>
                      <p className="text-xs text-[#bdd0c0] leading-relaxed mb-2.5">
                        {water.featureDescription}
                      </p>

                      {/* Fish list, exclusive rare jewel & vehicle requirement */}
                      <div className="text-[11px] text-[#9fb5a3] mb-3 space-y-1">
                        <div>
                          Рыба:{' '}
                          <span className="text-[#dce8de]">
                            {water.speciesIds
                              .filter((id) => !FISH_BY_ID[id]?.isRareSpecial)
                              .map((id) => FISH_BY_ID[id]?.name)
                              .join(', ')}
                          </span>
                        </div>
                        {FISH_BY_ID[water.rareSpeciesId] && (
                          <div className="flex items-center gap-1 text-[#f3c662] font-semibold">
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Особая редкая: {FISH_BY_ID[water.rareSpeciesId].name}
                              {save.diary[water.rareSpeciesId] ? ' ✓' : ''}
                            </span>
                          </div>
                        )}
                        <div className="font-mono-num">
                          Рекомендуется: <span className="text-[#e5c47c]">{reqVehicle.name}</span> · Путь: {water.travelDistanceM} м
                        </div>
                        {!activeVehicleFits && status.unlocked && (
                          <div className="text-[#ff9c7a] font-semibold">
                            Ваш «{activeVehicle.name}» может застрять в грязи — смените технику в Магазине → Техника!
                          </div>
                        )}
                      </div>

                      {status.unlocked ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onTravelToDestination(
                                {
                                  type: 'water',
                                  id: water.id,
                                  title: water.name,
                                  subtitle: water.region,
                                  distanceM: water.travelDistanceM,
                                  terrain: water.roadTerrain,
                                  requiredVehicle: activeVehicleId,
                                },
                                false,
                              )
                            }
                            className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                              activeVehicleFits
                                ? 'bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914]'
                                : 'bg-[#8c3d26] hover:bg-[#a6492e] text-white'
                            }`}
                          >
                            <Car className="w-4 h-4" />
                            <span>
                              {activeVehicleFits
                                ? `Поехать (${activeVehicle.name.split(' ')[0]})`
                                : `Рискнуть на ${activeVehicle.name.split(' ')[0]}`}
                            </span>
                          </button>
                          {activeVehicleFits && (
                            <button
                              type="button"
                              onClick={() =>
                                onTravelToDestination(
                                  {
                                    type: 'water',
                                    id: water.id,
                                    title: water.name,
                                    subtitle: water.region,
                                    distanceM: water.travelDistanceM,
                                    terrain: water.roadTerrain,
                                    requiredVehicle: activeVehicleId,
                                  },
                                  true,
                                )
                              }
                              className="py-2 px-3 rounded-xl bg-[#1e3228] hover:bg-[#284336] text-[#dce8de] font-semibold text-xs cursor-pointer whitespace-nowrap"
                            >
                              {isCurrent ? 'К воде' : 'Быстро'}
                            </button>
                          )}
                        </div>
                      ) : status.canUnlockNow ? (
                        <button
                          type="button"
                          onClick={() => onUnlockWater(water.id)}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#2a734f] hover:bg-[#348a5f] text-white font-bold text-xs cursor-pointer"
                        >
                          Открыть водоём за {water.unlockCost.toLocaleString('ru-RU')} ₽
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-[#d6967a] bg-[#221916] px-3 py-2 rounded-xl border border-[#d6967a]/20">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Ур. {water.unlockLevel} · {water.unlockCost.toLocaleString('ru-RU')} ₽ — {status.reason}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= 2. TACKLE & VEHICLE SHOP ================= */}
          {tab === 'shop' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0e1813] rounded-xl border border-white/10 w-fit">
                  {SHOP_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setShopCat(c.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        shopCat === c.id
                          ? 'bg-[#2a6b4e] text-white'
                          : 'text-[#afc4b3] hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                {(shopCat === 'rods' || shopCat === 'reels' || shopCat === 'lines' || shopCat === 'baits') && (
                  <div
                    data-testid="shop-trait-filter"
                    className="flex flex-wrap items-center gap-1 p-1 bg-[#0e1813] rounded-xl border border-white/10 w-fit"
                  >
                    {SHOP_TRAIT_FILTERS.map((tf) => (
                      <button
                        key={tf.id}
                        type="button"
                        data-testid={`shop-filter-${tf.id}`}
                        onClick={() => setTraitFilter(tf.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          traitFilter === tf.id
                            ? 'bg-[#d49a38] text-[#111914]'
                            : 'text-[#9db5a3] hover:text-white'
                        }`}
                      >
                        {tf.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {shopCat === 'rods' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {RODS.filter(
                    (rod) => traitFilter === 'all' || rod.specialization?.tags.includes(traitFilter),
                  ).map((rod) => {
                    const owned = save.ownedRodIds.includes(rod.id);
                    return (
                      <div key={rod.id} className="bg-[#121f19] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-[#87d1a5] font-semibold font-mono-num">
                            {RIG_LABELS[rod.rigType]} · Тест до {rod.maxLoadKg} кг · Заброс {rod.castRangeM} м
                          </div>
                          <div className="font-display text-lg font-bold text-white mt-0.5">{rod.name}</div>
                          {rod.specialization && (
                            <div className="text-[11px] text-[#dfb96c] mt-1 font-medium">
                              Для рыбы: {rod.specialization.targetSummary}
                            </div>
                          )}
                          <p className="text-xs text-[#adc0b0] mt-1">{rod.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-white/10">
                          <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                            {rod.price === 0 ? 'Базовая' : `${rod.price.toLocaleString('ru-RU')} ₽`}
                          </span>
                          {owned ? (
                            <span className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1">
                              <Check className="w-4 h-4" /> В наличии
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={save.money < rod.price}
                              onClick={() => onBuyRod(rod.id)}
                              className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                            >
                              Купить
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {shopCat === 'reels' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {REELS.filter(
                    (reel) => traitFilter === 'all' || reel.specialization?.tags.includes(traitFilter),
                  ).map((reel) => {
                    const owned = save.ownedReelIds.includes(reel.id);
                    return (
                      <div key={reel.id} className="bg-[#121f19] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-[#87d1a5] font-semibold font-mono-num">
                            Фрикцион {reel.dragPowerKg} кг · Вымотка ×{reel.retrieveSpeed}
                          </div>
                          <div className="font-display text-lg font-bold text-white mt-0.5">{reel.name}</div>
                          {reel.specialization && (
                            <div className="text-[11px] text-[#dfb96c] mt-1 font-medium">
                              Для рыбы: {reel.specialization.targetSummary}
                            </div>
                          )}
                          <p className="text-xs text-[#adc0b0] mt-1">{reel.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-white/10">
                          <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                            {reel.price === 0 ? 'Базовая' : `${reel.price.toLocaleString('ru-RU')} ₽`}
                          </span>
                          {owned ? (
                            <span className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1">
                              <Check className="w-4 h-4" /> В наличии
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={save.money < reel.price}
                              onClick={() => onBuyReel(reel.id)}
                              className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                            >
                              Купить
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {shopCat === 'lines' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {LINES.filter(
                    (line) => traitFilter === 'all' || line.specialization?.tags.includes(traitFilter),
                  ).map((line) => {
                    const owned = save.ownedLineIds.includes(line.id);
                    return (
                      <div key={line.id} className="bg-[#121f19] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-[#87d1a5] font-semibold font-mono-num">
                            Разрыв {line.strengthKg} кг · Заметность {Math.round(line.visibility * 100)}%
                          </div>
                          <div className="font-display text-lg font-bold text-white mt-0.5">{line.name}</div>
                          {line.specialization && (
                            <div className="text-[11px] text-[#dfb96c] mt-1 font-medium">
                              Для рыбы: {line.specialization.targetSummary}
                            </div>
                          )}
                          <p className="text-xs text-[#adc0b0] mt-1">{line.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-white/10">
                          <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                            {line.price === 0 ? 'Базовая' : `${line.price.toLocaleString('ru-RU')} ₽`}
                          </span>
                          {owned ? (
                            <span className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1">
                              <Check className="w-4 h-4" /> В наличии
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={save.money < line.price}
                              onClick={() => onBuyLine(line.id)}
                              className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                            >
                              Купить
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {shopCat === 'baits' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {BAITS.filter(
                    (bait) => traitFilter === 'all' || bait.specialization?.tags.includes(traitFilter),
                  ).map((bait) => {
                    const count = save.baitInventory[bait.id] ?? 0;
                    const alreadyOwnedLure = bait.isLure && count > 0;
                    return (
                      <div key={bait.id} className="bg-[#121f19] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-[#87d1a5] font-semibold">
                            {bait.rigTypes.map((r) => RIG_LABELS[r]).join(' / ')} ·{' '}
                            {bait.isLure ? 'Многоразовая' : `Упаковка ${bait.packSize} шт`}
                          </div>
                          <div className="font-display text-lg font-bold text-white mt-0.5">{bait.name}</div>
                          {bait.specialization && (
                            <div className="text-[11px] text-[#dfb96c] mt-1 font-medium">
                              Для рыбы: {bait.specialization.targetSummary}
                            </div>
                          )}
                          <p className="text-xs text-[#adc0b0] mt-1">{bait.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-white/10">
                          <div className="text-xs font-mono-num">
                            <span className="text-sm font-bold text-[#e8bc5c]">
                              {bait.price.toLocaleString('ru-RU')} ₽
                            </span>
                            <span className="text-[#9eb4a2] ml-2">
                              У вас: {bait.isLure ? (count > 0 ? 'есть' : 'нет') : `${count} шт`}
                            </span>
                          </div>
                          {alreadyOwnedLure ? (
                            <span className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1">
                              <Check className="w-4 h-4" /> Куплено
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={save.money < bait.price}
                              onClick={() => onBuyBait(bait.id)}
                              className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                            >
                              Купить
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {shopCat === 'nets' && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#f4f7f2]">
                        Садки для рыбы
                      </h4>
                      <p className="text-xs text-[#a5b9a8]">
                        Увеличивайте вместимость по весу и числу хвостов, чтобы забирать крупный улов и трофеи за одну вылазку.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {KEEPNETS.map((kn) => {
                        const owned = (save.ownedKeepnetIds ?? ['keepnet_starter']).includes(kn.id);
                        const equipped = (save.equipped.keepnetId ?? 'keepnet_starter') === kn.id;
                        return (
                          <div
                            key={kn.id}
                            className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                              equipped
                                ? 'bg-[#192e23] border-[#d4a853]/75'
                                : 'bg-[#121f19] border-white/10'
                            }`}
                          >
                            <div>
                              <div className="text-[11px] text-[#87d1a5] font-semibold font-mono-num">
                                До {kn.maxWeightKg} кг · До {kn.maxFishCount} рыб
                              </div>
                              <div className="font-display text-lg font-bold text-white mt-0.5">{kn.name}</div>
                              <p className="text-xs text-[#adc0b0] mt-1">{kn.description}</p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-white/10">
                              <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                                {kn.price === 0 ? 'Стартовый' : `${kn.price.toLocaleString('ru-RU')} ₽`}
                              </span>
                              {owned ? (
                                <button
                                  type="button"
                                  onClick={() => onEquipKeepnet(kn.id)}
                                  className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                    equipped
                                      ? 'bg-[#2a6b4e] text-white'
                                      : 'bg-white/10 hover:bg-white/20 text-white'
                                  }`}
                                >
                                  {equipped ? 'Экипирован' : 'Выбрать'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={save.money < kn.price}
                                  onClick={() => onBuyKeepnet(kn.id)}
                                  className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                                >
                                  Купить
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-white/10">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#f4f7f2]">
                        Подсаки для крупной рыбы
                      </h4>
                      <p className="text-xs text-[#a5b9a8]">
                        Крупная рыба (от 1.8 кг) и трофеи берутся у берега в подсак. Более длинная ручка позволяет подхватывать рыбу раньше и безопаснее.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {LANDING_NETS.map((ln) => {
                        const owned = (save.ownedLandingNetIds ?? ['lnet_starter']).includes(ln.id);
                        const equipped = (save.equipped.landingNetId ?? 'lnet_starter') === ln.id;
                        return (
                          <div
                            key={ln.id}
                            className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                              equipped
                                ? 'bg-[#192e23] border-[#d4a853]/75'
                                : 'bg-[#121f19] border-white/10'
                            }`}
                          >
                            <div>
                              <div className="text-[11px] text-[#87d1a5] font-semibold font-mono-num">
                                Охват {ln.reachM.toFixed(1)} м · Надёжен до {ln.maxSafeWeightKg} кг
                              </div>
                              <div className="font-display text-lg font-bold text-white mt-0.5">{ln.name}</div>
                              <p className="text-xs text-[#adc0b0] mt-1">{ln.description}</p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-white/10">
                              <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                                {ln.price === 0 ? 'Стартовый' : `${ln.price.toLocaleString('ru-RU')} ₽`}
                              </span>
                              {owned ? (
                                <button
                                  type="button"
                                  onClick={() => onEquipLandingNet(ln.id)}
                                  className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                    equipped
                                      ? 'bg-[#2a6b4e] text-white'
                                      : 'bg-white/10 hover:bg-white/20 text-white'
                                  }`}
                                >
                                  {equipped ? 'Экипирован' : 'Выбрать'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={save.money < ln.price}
                                  onClick={() => onBuyLandingNet(ln.id)}
                                  className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                                >
                                  Купить
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {shopCat === 'vehicles' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {VEHICLES.map((veh) => {
                    const owned = save.ownedVehicleIds.includes(veh.id);
                    const selected = save.selectedVehicleId === veh.id;
                    const dmg = save.vehicleDamage?.[veh.id];
                    const integrity = Math.round(dmg?.bodyIntegrity ?? 100);
                    const repairCost = calculateVehicleRepairCost(dmg, veh.id);
                    const dmgItems = getVehicleDamageSummary(dmg);

                    return (
                      <div
                        key={veh.id}
                        className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                          selected
                            ? 'bg-[#192e23] border-[#d4a853]/75'
                            : 'bg-[#121f19] border-white/10'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs text-[#87d1a5] font-semibold">
                            <span>{veh.subtitle}</span>
                            <span className="font-mono-num">до {veh.maxSpeedKmh} км/ч</span>
                          </div>
                          <div className="font-display text-xl font-bold text-white mt-0.5">{veh.name}</div>
                          <p className="text-xs text-[#adc0b0] mt-1.5 leading-relaxed">{veh.description}</p>
                          {owned && (
                            <div
                              data-testid={`vehicle-condition-${veh.id}`}
                              className={`mt-2.5 rounded-xl px-3 py-2 border text-xs ${
                                repairCost > 0
                                  ? 'bg-[#2a1916] border-[#e06d53]/40 text-[#ffb5a1]'
                                  : 'bg-[#101c16] border-white/10 text-[#96d4ae]'
                              }`}
                            >
                              <div className="font-mono-num font-bold">
                                Состояние: {integrity}%
                              </div>
                              {dmgItems.length > 0 ? (
                                <div className="text-[11px] text-[#f2b39c] mt-0.5">
                                  Поломки: {dmgItems.join(' · ')}
                                </div>
                              ) : (
                                <div className="text-[11px] text-[#83b897] mt-0.5">
                                  Исправен, повреждений нет
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/10">
                          <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                            {veh.price === 0 ? 'Стартовый' : `${veh.price.toLocaleString('ru-RU')} ₽`}
                          </span>
                          {owned ? (
                            <div className="flex items-center gap-2">
                              {repairCost > 0 && (
                                <button
                                  type="button"
                                  data-testid={`vehicle-repair-${veh.id}`}
                                  disabled={save.money < repairCost}
                                  onClick={() => onRepairVehicle(veh.id)}
                                  className="px-3 py-2 rounded-lg bg-[#b94429] hover:bg-[#cf5133] disabled:opacity-40 text-white font-bold text-xs font-mono-num cursor-pointer"
                                >
                                  Отремонтировать ({repairCost.toLocaleString('ru-RU')} ₽)
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onSelectVehicle(veh.id)}
                                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                  selected
                                    ? 'bg-[#2a6b4e] text-white'
                                    : 'bg-white/10 hover:bg-white/20 text-white'
                                }`}
                              >
                                {selected ? 'Выбран в гараже' : 'Выбрать'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={save.money < veh.price}
                              onClick={() => onBuyVehicle(veh.id)}
                              className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                            >
                              Купить технику
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================= 3. FISH MARKET ================= */}
          {tab === 'market' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Рыбный рынок — {keepnetCap.keepnet.name} ({keepnetCap.currentWeightKg.toFixed(1)}/{keepnetCap.maxWeightKg} кг · {keepnetCap.currentCount}/{keepnetCap.maxFishCount} шт.)
                  </h3>
                  <p className="text-xs text-[#a5b9a8]">
                    Сдавайте свежий улов скупщику. Крупные и трофейные экземпляры оцениваются с повышенным коэффициентом.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('shop');
                      setShopCat('nets');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#1a2d24] hover:bg-[#233d31] border border-white/15 text-[#d7e6da] font-semibold text-xs cursor-pointer"
                  >
                    Улучшить садок
                  </button>
                  {save.keepnet.length > 0 && (
                    <button
                      type="button"
                      onClick={onSellAllFish}
                      className="px-5 py-2.5 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-sm cursor-pointer font-mono-num"
                    >
                      Продать всю рыбу (+{keepnetTotal.toLocaleString('ru-RU')} ₽)
                    </button>
                  )}
                </div>
              </div>

              {save.keepnet.length === 0 ? (
                <div className="text-center py-12 bg-[#111c17] rounded-2xl border border-white/8">
                  <div className="text-base font-semibold text-[#d2dfd4]">Садок пока пуст</div>
                  <p className="text-xs text-[#95ab99] mt-1">
                    Поймайте рыбу на водоёме и оставьте её в садке, чтобы продать на рынке.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {save.keepnet.map((fish) => {
                    const sp = FISH_BY_ID[fish.speciesId];
                    return (
                      <div
                        key={fish.uid}
                        className="bg-[#121f19] border border-white/10 rounded-xl p-3.5 flex items-center gap-3"
                      >
                        {sp && (
                          <div className="w-24 shrink-0 bg-[#0d1612] rounded-lg p-1.5 border border-white/5">
                            <FishIllustration species={sp} className="w-full h-12" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-sm text-white truncate">{fish.speciesName}</div>
                          <div className="text-xs text-[#a6baa9] font-mono-num mt-0.5">
                            {fish.weightKg.toFixed(2)} кг · {fish.lengthCm} см · {fish.waterName}
                          </div>
                          <div className="text-xs font-bold text-[#e8bc5c] font-mono-num mt-1">
                            {fish.marketPrice.toLocaleString('ru-RU')} ₽
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSellFish(fish.uid)}
                          className="px-3.5 py-2 rounded-lg bg-[#256647] hover:bg-[#2f7d58] text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          Продать
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Antique & Sunken Artifact Buyer Section */}
              <div className="pt-5 mt-5 border-t border-white/10 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#f5d07a] flex items-center gap-2">
                      <Sparkles className="w-5 h-5" />
                      <span>
                        Скупщик антиквариата — Артефакты ({save.artifacts.length} шт.)
                      </span>
                    </h3>
                    <p className="text-xs text-[#a5b9a8]">
                      Редкие предметы, поднятые со дна водоёмов. Найдено уникальных видов: {save.foundArtifactIds.length} / {ARTIFACT_CATALOG.length}.
                    </p>
                  </div>
                  {save.artifacts.length > 0 && (
                    <button
                      type="button"
                      onClick={onSellAllArtifacts}
                      className="px-5 py-2.5 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-sm cursor-pointer font-mono-num"
                    >
                      Продать все артефакты (+{artifactsTotal.toLocaleString('ru-RU')} ₽)
                    </button>
                  )}
                </div>

                {save.artifacts.length === 0 ? (
                  <div className="text-center py-8 bg-[#111c17] rounded-2xl border border-white/8">
                    <div className="text-sm font-semibold text-[#d2dfd4]">Находок в рюкзаке пока нет</div>
                    <p className="text-xs text-[#95ab99] mt-1">
                      При ловле (особенно на фидер и на глубине) иногда попадаются старинные монеты, часы и реликвии — их можно дорого продать здесь.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {save.artifacts.map((art) => {
                      const spec = ARTIFACT_BY_ID[art.artifactId];
                      const rarityMeta = ARTIFACT_RARITY_LABELS[art.rarity];
                      return (
                        <div
                          key={art.uid}
                          className={`${rarityMeta.bg} border ${rarityMeta.border} rounded-xl p-3.5 flex items-center gap-3`}
                        >
                          {spec && (
                            <div className="w-20 shrink-0 bg-[#0d1612] rounded-lg p-1.5 border border-white/5 flex items-center justify-center">
                              <ArtifactIllustration artifact={spec} className="w-16 h-12" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className={`text-[10px] font-bold uppercase tracking-wider ${rarityMeta.color}`}>
                              {rarityMeta.label} · {art.era}
                            </div>
                            <div className="font-bold text-sm text-white truncate">{art.name}</div>
                            <div className="text-xs text-[#a6baa9] font-mono-num mt-0.5 truncate">
                              {art.waterName} · {art.foundAt}
                            </div>
                            <div className="text-xs font-bold text-[#f0c05a] font-mono-num mt-1">
                              {art.marketPrice.toLocaleString('ru-RU')} ₽
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSellArtifact(art.uid)}
                            className="px-3.5 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] text-xs font-bold cursor-pointer shrink-0"
                          >
                            Продать
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 4. GROUNDBAIT CRAFTING & MARKET ================= */}
          {tab === 'craft' && (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Мастерская прикормки (Крафт и торговля на рынке)
                </h3>
                <p className="text-xs text-[#a5b9a8] mt-0.5">
                  Смешивайте основу, ароматизатор и добавку. Готовую смесь можно использовать на водоёме для усиления клёва или выгодно продать другим рыбакам на рынке, чтобы накопить на снасти и вездеход!
                </p>
              </div>

              {/* Ingredient Market Stock */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                {[
                  { title: '1. Основа', list: bases, selected: baseId, set: setBaseId },
                  { title: '2. Ароматизатор', list: aromas, selected: aromaId, set: setAromaId },
                  { title: '3. Добавка', list: additives, selected: additiveId, set: setAdditiveId },
                ].map((col) => (
                  <div key={col.title} className="bg-[#111d17] border border-white/10 rounded-xl p-3.5 space-y-2">
                    <div className="font-display text-sm font-bold text-[#e6be6c] uppercase tracking-wide">
                      {col.title}
                    </div>
                    {col.list.map((ing) => {
                      const stock = save.ingredientInventory[ing.id] ?? 0;
                      const isSel = col.selected === ing.id;
                      return (
                        <div
                          key={ing.id}
                          className={`rounded-lg p-2.5 border transition-colors ${
                            isSel
                              ? 'bg-[#1b3126] border-[#d4a853]/75'
                              : 'bg-[#0e1713] border-white/8'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => col.set(ing.id)}
                              className="text-left flex-1 cursor-pointer"
                            >
                              <div className="text-xs font-bold text-white">{ing.name}</div>
                              <div className="text-[11px] text-[#9eb4a2] mt-0.5">{ing.targetNote}</div>
                            </button>
                            <button
                              type="button"
                              disabled={save.money < ing.cost}
                              onClick={() => onBuyIngredient(ing.id)}
                              className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-[#d49a38] hover:text-[#111914] disabled:opacity-40 text-[11px] font-bold font-mono-num cursor-pointer shrink-0"
                            >
                              +{ing.cost} ₽
                            </button>
                          </div>
                          <div className="text-[11px] font-mono-num text-[#7fd19f] mt-1">
                            В наличии: {stock} шт.
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* Live Recipe Preview & Craft Actions */}
              {craftPreview && (
                <div className="hud-panel-warm rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="font-display text-lg font-bold text-[#f7e3b7]">
                      {craftPreview.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num text-[#d5e3d7]">
                      <span>Качество: {craftPreview.quality}/100</span>
                      <span>·</span>
                      <span>Бонус клёва: +{Math.round(craftPreview.attractBonus * 100)}%</span>
                      <span>·</span>
                      <span>Себестоимость: {craftPreview.totalCost} ₽</span>
                      <span>·</span>
                      <span className="text-[#87e0a8] font-bold">
                        Рыночная цена: {craftPreview.marketValue} ₽ (прибыль +{craftPreview.profit} ₽)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!canCraftNow}
                      onClick={() => onCraftGroundbait(baseId, aromaId, additiveId, false)}
                      className="px-4 py-2.5 rounded-xl bg-[#256647] hover:bg-[#2f7d58] disabled:opacity-40 text-white font-bold text-xs cursor-pointer whitespace-nowrap"
                    >
                      Смешать для рыбалки
                    </button>
                    <button
                      type="button"
                      disabled={!canCraftNow}
                      onClick={() => onCraftGroundbait(baseId, aromaId, additiveId, true)}
                      className="px-4 py-2.5 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer whitespace-nowrap"
                    >
                      Сделать и продать (+{craftPreview.marketValue} ₽)
                    </button>
                  </div>
                </div>
              )}

              {/* Ready Groundbait Inventory */}
              {save.groundbaitBatches.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#9eb4a2]">
                    Готовые партии прикормки ({save.groundbaitBatches.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {save.groundbaitBatches.map((batch) => {
                      const isActive = save.activeGroundbait?.name === batch.name;
                      return (
                        <div
                          key={batch.id}
                          className="bg-[#121f19] border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-white truncate">{batch.name}</span>
                              {isActive && (
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1d4531] text-[#8be0ad] shrink-0">
                                  Активна
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#9eb4a2] font-mono-num">
                              Качество {batch.quality}% · +{Math.round(batch.attractBonus * 100)}% к клёву · {batch.portions} порц.
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onThrowGroundbait(batch.id)}
                              className="px-2.5 py-2 rounded-lg bg-[#256647] hover:bg-[#2f7d58] text-white font-bold text-xs cursor-pointer"
                            >
                              {isActive ? 'Обновить' : 'Применить'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onSellGroundbait(batch.id)}
                              className="px-2.5 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-xs font-mono-num cursor-pointer"
                            >
                              {batch.marketValue} ₽
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= 5. WORK / JOBS ================= */}
          {tab === 'work' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Подработка и рейсы (Заработок на снасти и технику)
                </h3>
                <p className="text-xs text-[#a5b9a8] mt-0.5">
                  Выполняйте заказы на своей технике: можно проехать маршрут в 3D или быстро отработать смену. Выполнено смен: {save.shiftsCompleted}.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {WORK_JOBS.map((job) => {
                  const reqSpec = VEHICLE_BY_ID[job.requiredVehicle];
                  const hasVehicle = save.ownedVehicleIds.some((v) => {
                    const spec = VEHICLE_BY_ID[v];
                    return spec.allowedTerrains.includes(job.terrain);
                  });

                  return (
                    <div
                      key={job.id}
                      className="bg-[#121f19] border border-white/10 rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#87d1a5] font-semibold">
                          <span>{job.employer}</span>
                          <span className="font-mono-num text-[#e8bc5c] font-bold">
                            +{job.payRubles.toLocaleString('ru-RU')} ₽ · +{job.xpReward} XP
                          </span>
                        </div>
                        <h4 className="font-display text-lg font-bold text-white mt-0.5">
                          {job.title}
                        </h4>
                        <p className="text-xs text-[#adc0b0] mt-1 leading-relaxed">{job.description}</p>
                        <div className="text-[11px] text-[#9eb4a2] mt-2 font-mono-num">
                          Техника: {reqSpec.name} · Дистанция: {job.distanceM} м
                        </div>
                      </div>

                      {hasVehicle ? (
                        <div className="flex gap-2 pt-2 border-t border-white/10">
                          <button
                            type="button"
                            onClick={() =>
                              onTravelToDestination(
                                {
                                  type: 'work',
                                  id: job.id,
                                  title: job.title,
                                  subtitle: job.employer,
                                  distanceM: job.distanceM,
                                  terrain: job.terrain,
                                  requiredVehicle: job.requiredVehicle,
                                  jobId: job.id,
                                },
                                false,
                              )
                            }
                            className="flex-1 py-2.5 px-3 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Truck className="w-4 h-4" />
                            <span>Поехать в 3D рейс</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onCompleteQuickJob(job.id)}
                            className="py-2.5 px-3.5 rounded-xl bg-[#20382d] hover:bg-[#2a4a3b] text-[#e2ede4] font-semibold text-xs cursor-pointer whitespace-nowrap"
                          >
                            Быстрая смена
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-[#d6967a] bg-[#221916] px-3 py-2 rounded-xl">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Купите {reqSpec.name} в магазине техники</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= 6. FISH DIARY & ENCYCLOPEDIA ================= */}
          {tab === 'diary' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Дневник и справочник рыб ({Object.keys(save.diary).length} / {FISH_CATALOG.length} видов поймано)
                  </h3>
                  <p className="text-xs text-[#a5b9a8]">
                    Реальные веса, длины, предпочтения по давлению, погоде и времени года + ваши личные рекорды в килограммах.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#0e1813] rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setDiaryFilter('all')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      diaryFilter === 'all' ? 'bg-[#2a6b4e] text-white' : 'text-[#a6baa9]'
                    }`}
                  >
                    Все виды ({FISH_CATALOG.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiaryFilter('rare')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      diaryFilter === 'rare' ? 'bg-[#b98225] text-[#111914]' : 'text-[#e8c26b]'
                    }`}
                  >
                    Редкие ({caughtRareCount}/{rareSpeciesList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiaryFilter('caught')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      diaryFilter === 'caught' ? 'bg-[#2a6b4e] text-white' : 'text-[#a6baa9]'
                    }`}
                  >
                    Пойманные ({Object.keys(save.diary).length})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {FISH_CATALOG.filter((sp) => {
                  if (diaryFilter === 'rare') return Boolean(sp.isRareSpecial);
                  if (diaryFilter === 'caught') return Boolean(save.diary[sp.id]);
                  return true;
                }).map((sp) => {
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
                          <span>Особая редкая рыба водоёма · {sp.basePricePerKg.toLocaleString('ru-RU')} ₽/кг</span>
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
                        <FishIllustration species={sp} className="w-full h-20" />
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
