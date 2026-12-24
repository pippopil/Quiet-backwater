import { useEffect, useState } from 'react';
import {
  Anchor,
  Award,
  Briefcase,
  Car,
  Check,
  Clock,
  FlaskConical,
  Gavel,
  Lock,
  MapPin,
  Radar,
  ScrollText,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Store,
  Trophy,
  Truck,
  Waves,
  X,
} from 'lucide-react';
import {
  ARTIFACT_BY_ID,
  ARTIFACT_CATALOG,
  ARTIFACT_RARITY_LABELS,
} from '../game/data/artifacts';
import {
  BAITS,
  CRAYFISH_BAITS,
  CRAYFISH_TRAPS,
  ECHO_SOUNDERS,
  FLOATS,
  GROUNDBAIT_INGREDIENTS,
  ICE_GEAR,
  KEEPNETS,
  LANDING_NETS,
  LINES,
  REELS,
  RODS,
  SPEARFISHING_GEAR,
  SPEARFISHING_GEAR_PRICE,
  SPEARFISHING_UNLOCK_LEVEL,
  VEHICLES,
  VEHICLE_BY_ID,
  WORK_JOBS,
} from '../game/data/catalog';
import { FISH_BY_ID } from '../game/data/fishCatalog';
import { WATER_BODIES, WATER_BY_ID } from '../game/data/waters';
import { isIceFishingAvailable } from '../game/iceFishing';
import {
  countClaimableQuests,
  formatQuestRewardLines,
  getCrossWaterQuests,
  getMonthlyMegaQuest,
  getQuestProgress,
  getQuestResetLabel,
  getQuestsForWater,
} from '../game/quests';
import {
  ACHIEVEMENT_CATEGORIES,
  countClaimableAchievements,
  countUnlockedAchievements,
  evaluateAllAchievements,
  getUnlockedTitleBadges,
  type AchievementCategory,
} from '../game/achievements';
import {
  evaluateTournament,
  formatTournamentCountdown,
} from '../game/tournaments';
import {
  RIG_LABELS,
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
  CaughtArtifact,
  DrivingDestination,
  FishTraitTag,
  PlayerSaveState,
  VehicleClass,
} from '../game/types';
import { ArtifactIllustration } from './ArtifactIllustration';
import { FishIllustration } from './FishIllustration';

export type HubTab =
  | 'waters'
  | 'quests'
  | 'achievements'
  | 'tournaments'
  | 'shop'
  | 'market'
  | 'craft'
  | 'work';

interface WorldHubModalProps {
  initialTab: HubTab;
  save: PlayerSaveState;
  onClose: () => void;
  onUnlockWater: (waterId: string) => void;
  onTravelToDestination: (dest: DrivingDestination, instant: boolean) => void;
  onBuyRod: (rodId: string) => void;
  onBuyReel: (reelId: string) => void;
  onBuyLine: (lineId: string) => void;
  onBuyFloat: (floatId: string) => void;
  onEquipFloat: (floatId: string) => void;
  onBuyBait: (baitId: string) => void;
  onBuyKeepnet: (keepnetId: string) => void;
  onEquipKeepnet: (keepnetId: string) => void;
  onBuyLandingNet: (landingNetId: string) => void;
  onEquipLandingNet: (landingNetId: string) => void;
  onBuySpearfishingGear: () => void;
  onBuySpearfishingGearItem: (itemId: string) => void;
  onEquipSpearfishingGearItem: (itemId: string) => void;
  onBuyIceGear: (itemId: string) => void;
  onEquipIceGear: (itemId: string) => void;
  onBuyCrayfishTrap: (trapId: string) => void;
  onEquipCrayfishTrap: (trapId: string) => void;
  onBuyCrayfishBait: (baitId: string) => void;
  onBuyEchoSounder: (sonarId: string) => void;
  onEquipEchoSounder: (sonarId: string) => void;
  onBuyIngredient: (ingId: string) => void;
  onBuyVehicle: (vehicleId: VehicleClass) => void;
  onSelectVehicle: (vehicleId: VehicleClass) => void;
  onRepairVehicle: (vehicleId: VehicleClass) => void;
  onSellFish: (uid: string) => void;
  onSellAllFish: () => void;
  onSellCrayfish: (uid: string) => void;
  onSellAllCrayfish: () => void;
  onSellArtifact: (uid: string) => void;
  onSellAllArtifacts: () => void;
  onStartArtifactAuction: (artifact: CaughtArtifact) => void;
  onCraftGroundbait: (baseId: string, aromaId: string, additiveId: string, sellImmediately: boolean) => void;
  onThrowGroundbait: (batchId: string) => void;
  onSellGroundbait: (batchId: string) => void;
  onClaimQuest: (questId: string) => void;
  onClaimAchievement: (achievementId: string) => void;
  onClaimTournamentPrize: () => void;
}

const SHOP_CATEGORIES = [
  { id: 'rods', label: 'Удилища' },
  { id: 'reels', label: 'Катушки' },
  { id: 'lines', label: 'Лески и поплавки' },
  { id: 'baits', label: 'Наживки' },
  { id: 'nets', label: 'Садки' },
  { id: 'sonar', label: 'Эхолоты' },
  { id: 'ice', label: 'Зимняя ловля' },
  { id: 'crayfish', label: 'Раколовки' },
  { id: 'spear', label: 'Подводная охота' },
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

export function WorldHubModal({
  initialTab,
  save,
  onClose,
  onUnlockWater,
  onTravelToDestination,
  onBuyRod,
  onBuyReel,
  onBuyLine,
  onBuyFloat,
  onEquipFloat,
  onBuyBait,
  onBuyKeepnet,
  onEquipKeepnet,
  onBuyLandingNet,
  onEquipLandingNet,
  onBuySpearfishingGear,
  onBuySpearfishingGearItem,
  onEquipSpearfishingGearItem,
  onBuyIceGear,
  onEquipIceGear,
  onBuyCrayfishTrap,
  onEquipCrayfishTrap,
  onBuyCrayfishBait,
  onBuyEchoSounder,
  onEquipEchoSounder,
  onBuyIngredient,
  onBuyVehicle,
  onSelectVehicle,
  onRepairVehicle,
  onSellFish,
  onSellAllFish,
  onSellCrayfish,
  onSellAllCrayfish,
  onSellArtifact,
  onSellAllArtifacts,
  onStartArtifactAuction,
  onCraftGroundbait,
  onThrowGroundbait,
  onSellGroundbait,
  onClaimQuest,
  onClaimAchievement,
  onClaimTournamentPrize,
}: WorldHubModalProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [questWaterId, setQuestWaterId] = useState<string>(save.currentWaterId);
  const [achCategory, setAchCategory] = useState<'all' | AchievementCategory>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [shopCat, setShopCat] = useState<(typeof SHOP_CATEGORIES)[number]['id']>('rods');
  const [traitFilter, setTraitFilter] = useState<'all' | FishTraitTag>('all');

  useEffect(() => {
    if (tab !== 'tournaments') return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [tab]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setQuestWaterId(save.currentWaterId);
  }, [save.currentWaterId]);

  // Groundbait crafting selection
  const bases = GROUNDBAIT_INGREDIENTS.filter((i) => i.category === 'base');
  const aromas = GROUNDBAIT_INGREDIENTS.filter((i) => i.category === 'aroma');
  const additives = GROUNDBAIT_INGREDIENTS.filter((i) => i.category === 'additive');

  const [baseId, setBaseId] = useState(bases[0].id);
  const [aromaId, setAromaId] = useState(aromas[0].id);
  const [additiveId, setAdditiveId] = useState(additives[0].id);

  const levelInfo = calculateLevelFromXp(save.xp);
  const craftPreview = evaluateGroundbaitCraft(baseId, aromaId, additiveId);
  const keepnetCap = evaluateKeepnetCapacity(save);
  const keepnetTotal = save.keepnet.reduce((acc, f) => acc + f.marketPrice, 0);
  const crayfishList = save.crayfishCatch ?? [];
  const crayfishTotal = crayfishList.reduce((acc, c) => acc + c.marketPrice, 0);
  const artifactsTotal = save.artifacts.reduce((acc, a) => acc + a.marketPrice, 0);

  const claimableCount = countClaimableQuests(save);
  const claimableAchCount = countClaimableAchievements(save);
  const tournamentOverview = evaluateTournament(save, nowMs);
  const hasTournamentPrize = tournamentOverview.claimableMoney > 0;
  const tabs: Array<{ id: HubTab; label: string; icon: typeof MapPin }> = [
    { id: 'waters', label: 'Водоёмы (10)', icon: MapPin },
    {
      id: 'quests',
      label: claimableCount > 0 ? `Квесты (${claimableCount}!)` : 'Квесты',
      icon: ScrollText,
    },
    {
      id: 'achievements',
      label: claimableAchCount > 0 ? `Достижения (${claimableAchCount}!)` : 'Достижения',
      icon: Award,
    },
    {
      id: 'tournaments',
      label: hasTournamentPrize ? 'Турниры (!)' : 'Турниры',
      icon: Trophy,
    },
    { id: 'shop', label: 'Магазин', icon: ShoppingBag },
    {
      id: 'market',
      label:
        save.keepnet.length + save.artifacts.length > 0
          ? `Рынок (${save.keepnet.length + save.artifacts.length})`
          : 'Рынок и аукцион',
      icon: Store,
    },
    { id: 'craft', label: 'Прикормка', icon: FlaskConical },
    { id: 'work', label: 'Работа', icon: Briefcase },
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
          {/* ================= 1B. QUESTS & ROTATING CONTRACTS ================= */}
          {tab === 'quests' && (() => {
            const megaQuest = getMonthlyMegaQuest();
            const megaProg = getQuestProgress(save, megaQuest.id);
            const megaWaters = megaQuest.requiredWaterIds ?? [];
            const megaDoneWaters = megaProg.completedWaterIds ?? [];
            const megaTarget = megaQuest.targetCount ?? megaWaters.length;
            const megaPct = Math.min(100, Math.round((megaProg.currentCount / Math.max(1, megaTarget)) * 100));
            const megaRewards = formatQuestRewardLines(megaQuest.reward);

            return (
            <div className="space-y-6" data-testid="hub-quests-tab">
              {/* Monthly Mega-Quest (Most Lucrative) */}
              <section className="space-y-3" data-testid="monthly-mega-quest-section">
                <div className="pb-2 border-b border-[#e6b95c]/35 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#ffe08a] flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-[#f0c056]" />
                      Месячный мега-квест
                    </h3>
                    <p className="text-xs text-[#c7d4c8]">
                      Самый выгодный контракт в игре — обновляется 1-го числа каждого месяца.
                    </p>
                  </div>
                  <span className="text-xs font-mono-num text-[#f5cf72]">
                    {getQuestResetLabel('monthly')}
                  </span>
                </div>

                <div
                  data-testid={`quest-card-${megaQuest.id}`}
                  className="rounded-xl p-4 sm:p-5 bg-gradient-to-br from-[#2f2310] via-[#211d12] to-[#112018] border border-[#f0c259]/55 space-y-3 shadow-lg"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-[#f5cf72]">
                        Раз в месяц · {megaWaters.length} водоёма
                      </div>
                      <div className="font-display text-xl font-bold text-white mt-0.5">
                        {megaQuest.title}
                      </div>
                      <p className="text-xs text-[#d6dfd6] mt-1">{megaQuest.description}</p>
                    </div>
                    {megaProg.claimed ? (
                      <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#193b29] text-[#8be0ad] text-xs font-semibold">
                        <Check className="w-3.5 h-3.5" /> Выполнено
                      </span>
                    ) : megaProg.completed ? (
                      <button
                        type="button"
                        data-testid={`claim-quest-${megaQuest.id}`}
                        onClick={() => onClaimQuest(megaQuest.id)}
                        className="shrink-0 px-4 py-2 rounded-xl bg-[#e6b348] hover:bg-[#f2c462] text-[#111914] font-bold text-xs cursor-pointer shadow-lg"
                      >
                        Забрать награду
                      </button>
                    ) : (
                      <span className="shrink-0 font-mono-num text-sm font-bold text-[#f7d57a]">
                        {megaProg.currentCount} / {megaTarget}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {megaWaters.map((wId) => {
                      const done = megaDoneWaters.includes(wId);
                      const wName = WATER_BY_ID[wId]?.name ?? wId;
                      return (
                        <span
                          key={wId}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium border ${
                            done
                              ? 'bg-[#193b29] border-[#5ec289]/50 text-[#9ce8bb]'
                              : 'bg-white/6 border-white/12 text-[#c3d0c4]'
                          }`}
                        >
                          {done && <Check className="w-3 h-3" />}
                          {wName}
                        </span>
                      );
                    })}
                  </div>

                  <div className="h-2 rounded-full bg-white/12 overflow-hidden">
                    <div
                      className="h-full bg-[#f0c056] transition-all"
                      style={{ width: `${megaPct}%` }}
                    />
                  </div>

                  <div className="text-xs text-[#ffe39a] font-semibold">
                    Награда: {megaRewards.join(' · ')}
                  </div>
                </div>
              </section>

              {/* Weekly cross-water quests + Permanent finale */}
              <section className="space-y-3">
                <div className="pb-2 border-b border-[#e6b95c]/25 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#f6d98a] flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-[#e6b95c]" />
                      Недельные экспедиции и финал
                    </h3>
                    <p className="text-xs text-[#b9cbbd]">
                      Совместные задания по нескольким водоёмам меняются раз в неделю (по понедельникам).
                    </p>
                  </div>
                  <span className="text-xs font-mono-num text-[#d8c48a]">
                    {getQuestResetLabel('weekly')}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {getCrossWaterQuests().map((q) => {
                    const prog = getQuestProgress(save, q.id);
                    const reqWaters = q.requiredWaterIds ?? [];
                    const doneWaters = prog.completedWaterIds ?? [];
                    const target = q.targetCount ?? reqWaters.length;
                    const pct = Math.min(100, Math.round((prog.currentCount / Math.max(1, target)) * 100));
                    const rewards = formatQuestRewardLines(q.reward);
                    return (
                      <div
                        key={q.id}
                        data-testid={`quest-card-${q.id}`}
                        className="rounded-xl p-4 bg-gradient-to-br from-[#231f12] to-[#121f18] border border-[#d4a853]/40 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold text-[#f3ce73]">
                              {q.cadence === 'weekly'
                                ? `Недельная ротация · ${getQuestResetLabel('weekly')}`
                                : 'Постоянная легендарная цепочка'}
                            </div>
                            <div className="font-display text-lg font-bold text-white">{q.title}</div>
                            <p className="text-xs text-[#cad8cc] mt-0.5">{q.description}</p>
                          </div>
                          {prog.claimed ? (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#193b29] text-[#8be0ad] text-xs font-semibold">
                              <Check className="w-3.5 h-3.5" /> Выполнено
                            </span>
                          ) : prog.completed ? (
                            <button
                              type="button"
                              data-testid={`claim-quest-${q.id}`}
                              onClick={() => onClaimQuest(q.id)}
                              className="shrink-0 px-4 py-2 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-xs cursor-pointer shadow-lg"
                            >
                              Забрать награду
                            </button>
                          ) : (
                            <span className="shrink-0 font-mono-num text-xs font-bold text-[#e8bc5c]">
                              {prog.currentCount} / {target}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {reqWaters.map((wId) => {
                            const done = doneWaters.includes(wId);
                            const wName = WATER_BY_ID[wId]?.name ?? wId;
                            return (
                              <span
                                key={wId}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                  done
                                    ? 'bg-[#193b29] border-[#5ec289]/50 text-[#9ce8bb]'
                                    : 'bg-white/5 border-white/10 text-[#b4c5b7]'
                                }`}
                              >
                                {done && <Check className="w-3 h-3" />}
                                {wName}
                              </span>
                            );
                          })}
                        </div>

                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[#e6b95c] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="text-[11px] text-[#e7cf8f] font-medium pt-0.5">
                          Награда: {rewards.join(' · ')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Daily per-water quests + Permanent gear quest */}
              <section className="space-y-3">
                <div className="pb-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#f4f7f2]">
                      Задания на водоёмах (ежедневная смена)
                    </h3>
                    <p className="text-xs text-[#a5b9a8]">
                      Простые и средние задания обновляются каждый день; испытание на снаряжение — постоянное.
                    </p>
                  </div>
                  <span className="text-xs font-mono-num text-[#87d1a5]">
                    {getQuestResetLabel('daily', new Date(), save.questRotationKeys?.dailyRefreshAtMs)}
                  </span>
                </div>

                <div className="flex gap-1.5 overflow-x-auto custom-scroll pb-1">
                  {WATER_BODIES.map((w) => {
                    const active = questWaterId === w.id;
                    const wClaimable = getQuestsForWater(
                      w.id,
                      new Date(),
                      save.questRotationKeys?.dailyCycle ?? 0,
                    ).some((q) => {
                      const p = getQuestProgress(save, q.id);
                      return Boolean(p.completed && !p.claimed);
                    });
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setQuestWaterId(w.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#2a6b4e] text-white border border-[#72b895]/60'
                            : 'bg-white/6 text-[#b8cbbb] hover:bg-white/12 border border-transparent'
                        }`}
                      >
                        {w.order}. {w.name.replace(/«|»/g, '')}
                        {wClaimable ? ' ★' : ''}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {getQuestsForWater(
                    questWaterId,
                    new Date(),
                    save.questRotationKeys?.dailyCycle ?? 0,
                  ).map((q) => {
                    const prog = getQuestProgress(save, q.id);
                    const isWeight = q.objectiveType === 'catch_weight_kg';
                    const currVal = isWeight ? prog.currentWeightKg : prog.currentCount;
                    const targetVal = isWeight ? (q.targetWeightKg ?? 1) : (q.targetCount ?? 1);
                    const pct = Math.min(100, Math.round((currVal / Math.max(0.1, targetVal)) * 100));
                    const rewards = formatQuestRewardLines(q.reward);
                    const tierMeta =
                      q.tier === 'easy'
                        ? { label: 'Ежедневный · Простой', cls: 'text-[#87d1a5]' }
                        : q.tier === 'medium'
                          ? { label: 'Ежедневный · Средний', cls: 'text-[#8ed8e6]' }
                          : { label: 'Постоянный · Снаряжение', cls: 'text-[#f0c766]' };

                    return (
                      <div
                        key={q.id}
                        data-testid={`quest-card-${q.id}`}
                        className="bg-[#121f19] border border-white/12 rounded-xl p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className={`text-[11px] font-semibold ${tierMeta.cls}`}>
                            {tierMeta.label}
                          </div>
                          <div className="font-display text-base font-bold text-white leading-snug">
                            {q.title}
                          </div>
                          <p className="text-xs text-[#b3c5b6]">{q.description}</p>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-white/10">
                          <div className="flex items-center justify-between text-[11px] font-mono-num">
                            <span className="text-[#9eb5a3]">Прогресс</span>
                            <span className="font-bold text-white">
                              {isWeight
                                ? `${currVal.toFixed(1)} / ${targetVal.toFixed(1)} кг`
                                : `${currVal} / ${targetVal}`}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-[#62b587] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="text-[11px] text-[#e8c670] leading-snug">
                            {rewards.join(' · ')}
                          </div>
                          {prog.claimed ? (
                            <div className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1 pt-0.5">
                              <Check className="w-4 h-4" /> Награда получена
                            </div>
                          ) : prog.completed ? (
                            <button
                              type="button"
                              data-testid={`claim-quest-${q.id}`}
                              onClick={() => onClaimQuest(q.id)}
                              className="w-full py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-xs cursor-pointer"
                            >
                              Забрать награду
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Unlocked NPC Legendary Rumors */}
              {Object.keys(save.npcTips ?? {}).length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="font-display text-base font-bold text-[#f4cf72] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    Слухи рыбаков о легендарной рыбе
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {Object.values(save.npcTips ?? {}).map((tip) => (
                      <div
                        key={tip.id}
                        className="rounded-xl p-3 bg-[#1d1c12] border border-[#d4a853]/35 text-xs space-y-1"
                      >
                        <div className="font-bold text-white">
                          {tip.speciesName} · «{tip.waterName}»
                        </div>
                        <div className="text-[#d7e5d9]">
                          Наживки: {tip.recommendedBaitNames.join(', ')}
                        </div>
                        <div className="text-[#9eb5a3]">
                          {tip.bestTimeLabel} · Глубина {tip.depthHint} · от {tip.npcName}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
            );
          })()}

          {/* ================= ACHIEVEMENTS & REWARDS ================= */}
          {tab === 'achievements' && (() => {
            const allEvals = evaluateAllAchievements(save);
            const unlockedTotal = countUnlockedAchievements(save);
            const totalCount = allEvals.length;
            const overallPct = Math.round((unlockedTotal / Math.max(1, totalCount)) * 100);
            const titles = getUnlockedTitleBadges(save);
            const filtered = allEvals.filter(
              (ev) => achCategory === 'all' || ev.spec.category === achCategory,
            );
            const categoryLabel: Record<AchievementCategory, string> = {
              trophies: 'Трофеи',
              exploration: 'Водоёмы',
              treasures: 'Клады и раки',
              mastery: 'Мастерство',
            };

            return (
              <div className="space-y-5" data-testid="achievements-panel">
                <div className="rounded-xl bg-[#122019] border border-[#d49a38]/35 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#f4f7f2] flex items-center gap-2">
                        <Award className="w-5 h-5 text-[#e8bc5c]" />
                        Достижения и награды
                      </h3>
                      <p className="text-xs text-[#a5b9a8]">
                        За редкие трофеи, открытие водоёмов, найденные артефакты и улов раков.
                      </p>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="text-sm font-bold text-[#e8bc5c]">
                        Открыто {unlockedTotal} / {totalCount}
                      </div>
                      <div className="text-[11px] text-[#9eb5a3]">
                        {claimableAchCount > 0
                          ? `Ждут награды: ${claimableAchCount}`
                          : `${overallPct}% пути`}
                      </div>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#e8bc5c] transition-all"
                      style={{ width: `${overallPct}%` }}
                    />
                  </div>
                  {titles.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] text-[#9eb5a3] mr-1">Титулы:</span>
                      {titles.map((title) => (
                        <span
                          key={title}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#2b2413] text-[#f0c766] border border-[#d49a38]/40"
                        >
                          {title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-1.5 overflow-x-auto custom-scroll pb-1">
                  {ACHIEVEMENT_CATEGORIES.map((cat) => {
                    const active = achCategory === cat.id;
                    const catClaimable = allEvals.filter(
                      (ev) => (cat.id === 'all' || ev.spec.category === cat.id) && ev.claimable,
                    ).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-testid={`ach-filter-${cat.id}`}
                        onClick={() => setAchCategory(cat.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#2a6b4e] text-white border border-[#72b895]/60'
                            : 'bg-white/6 text-[#b8cbbb] hover:bg-white/12 border border-transparent'
                        }`}
                      >
                        {cat.label}
                        {catClaimable > 0 ? ` (${catClaimable}!)` : ''}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filtered.map((ev) => {
                    const { spec } = ev;
                    const formatNum = (val: number) =>
                      spec.unit === '₽'
                        ? Math.round(val).toLocaleString('ru-RU')
                        : spec.unit === 'кг'
                          ? val.toFixed(1)
                          : `${Math.round(val)}`;
                    const cardBorder = ev.claimable
                      ? 'border-[#e8bc5c]/70 bg-[#1c2317]'
                      : ev.claimed
                        ? 'border-[#62b587]/40 bg-[#101c16]'
                        : 'border-white/12 bg-[#121f19]';
                    return (
                      <div
                        key={spec.id}
                        data-testid={`achievement-card-${spec.id}`}
                        className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${cardBorder}`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-[#8ed8e6]">
                              {categoryLabel[spec.category]}
                            </span>
                            {spec.titleBadge && (
                              <span className="text-[#e8bc5c] font-semibold truncate">
                                «{spec.titleBadge}»
                              </span>
                            )}
                          </div>
                          <div className="font-display text-base font-bold text-white leading-snug flex items-center gap-1.5">
                            {ev.claimed ? (
                              <Trophy className="w-4 h-4 text-[#e8bc5c] shrink-0" />
                            ) : ev.claimable ? (
                              <Sparkles className="w-4 h-4 text-[#f0c766] shrink-0" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-[#7f9786] shrink-0" />
                            )}
                            <span>{spec.title}</span>
                          </div>
                          <p className="text-xs text-[#b3c5b6]">{spec.description}</p>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-white/10">
                          <div className="flex items-center justify-between text-[11px] font-mono-num">
                            <span className="text-[#9eb5a3]">Прогресс</span>
                            <span className="font-bold text-white">
                              {formatNum(ev.current)} / {formatNum(ev.target)}
                              {spec.unit ? ` ${spec.unit}` : ''}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                ev.unlocked ? 'bg-[#e8bc5c]' : 'bg-[#62b587]'
                              }`}
                              style={{ width: `${ev.pct}%` }}
                            />
                          </div>
                          <div className="text-[11px] text-[#e8c670] leading-snug">
                            Награда: {spec.rewardMoney.toLocaleString('ru-RU')} ₽ · +{spec.rewardXp} XP
                            {spec.titleBadge ? ` · Титул «${spec.titleBadge}»` : ''}
                          </div>
                          {ev.claimed ? (
                            <div className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1 pt-0.5">
                              <Check className="w-4 h-4" /> Получено
                            </div>
                          ) : ev.claimable ? (
                            <button
                              type="button"
                              data-testid={`claim-achievement-${spec.id}`}
                              onClick={() => onClaimAchievement(spec.id)}
                              className="w-full py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-xs cursor-pointer"
                            >
                              Забрать награду
                            </button>
                          ) : (
                            <div className="text-[11px] text-[#8ba190] font-medium">
                              Выполнено на {ev.pct}%
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* ================= WEEKLY FISHING TOURNAMENTS ================= */}
          {tab === 'tournaments' && (
            <div className="space-y-5" data-testid="tournaments-panel">
              <div className="rounded-xl bg-[#181f16] border border-[#d49a38]/45 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#f0c766] flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" />
                      <span>Еженедельный турнир · {tournamentOverview.spec.weekKey}</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-white leading-tight">
                      {tournamentOverview.spec.title}
                    </h3>
                    <p className="text-xs text-[#b7c9bb] max-w-2xl">
                      {tournamentOverview.spec.description}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0e1712] border border-white/10 px-3.5 py-2.5 text-right shrink-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#9bb3a1] flex items-center justify-end gap-1">
                      <Clock className="w-3 h-3 text-[#e8bc5c]" />
                      <span>До конца недели</span>
                    </div>
                    <div
                      data-testid="tournament-timer"
                      className="font-mono-num text-base font-extrabold text-[#f3cb6a] mt-0.5"
                    >
                      {formatTournamentCountdown(tournamentOverview.remainingMs)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-white/10">
                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono-num">
                    <div>
                      <span className="text-[#9bb3a1]">Ваше место: </span>
                      <span className="font-bold text-white text-sm">
                        #{tournamentOverview.playerRank}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#9bb3a1]">Результат: </span>
                      <span className="font-bold text-[#7fd19f] text-sm">
                        {tournamentOverview.playerScore} {tournamentOverview.spec.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#9bb3a1]">Поймано в зачёт: </span>
                      <span className="font-bold text-white">
                        {tournamentOverview.state.fishCount}
                      </span>
                    </div>
                  </div>

                  {tournamentOverview.claimableMoney > 0 ? (
                    <button
                      type="button"
                      data-testid="claim-tournament-prize-btn"
                      onClick={onClaimTournamentPrize}
                      className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-extrabold text-xs cursor-pointer"
                    >
                      Забрать приз (+{tournamentOverview.claimableMoney.toLocaleString('ru-RU')} ₽ · +{tournamentOverview.claimableXp} XP)
                    </button>
                  ) : tournamentOverview.state.claimedMoneyRubles > 0 ? (
                    <div className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1">
                      <Check className="w-4 h-4" />
                      Уже получено: {tournamentOverview.state.claimedMoneyRubles.toLocaleString('ru-RU')} ₽
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#9bb3a1]">
                      Поймайте рыбу в зачёт, чтобы открыть призы
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Leaderboard */}
                <div className="lg:col-span-2 rounded-xl bg-[#101c16] border border-white/10 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-white/10 text-xs font-bold text-[#e5eee7] flex items-center justify-between">
                    <span>Таблица лидеров</span>
                    <span className="text-[#9bb3a1] font-normal">
                      Зачёт: {tournamentOverview.spec.targetWaterName}
                    </span>
                  </div>
                  <div className="divide-y divide-white/8">
                    {tournamentOverview.standings.map((row) => (
                      <div
                        key={row.id}
                        className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                          row.isPlayer ? 'bg-[#213322] text-white font-bold' : 'text-[#cad7cd]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-6 text-center font-mono-num font-extrabold shrink-0 ${
                              row.rank === 1
                                ? 'text-[#f3cb6a]'
                                : row.rank === 2
                                  ? 'text-[#d2dce0]'
                                  : row.rank === 3
                                    ? 'text-[#d69766]'
                                    : 'text-[#8ea595]'
                            }`}
                          >
                            {row.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate">
                              {row.name}
                              {row.isPlayer ? ' ★' : ''}
                            </div>
                            <div className="text-[10px] text-[#8ea595] font-normal truncate">
                              {row.region}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-4 shrink-0 font-mono-num">
                          <span className="text-[#e8f0e9]">
                            {row.score} {tournamentOverview.spec.unit}
                          </span>
                          <span className="text-[#e8bc5c] w-20 text-right">
                            {row.prizeMoney > 0 ? `${row.prizeMoney.toLocaleString('ru-RU')} ₽` : '—'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Prize Tiers */}
                <div className="rounded-xl bg-[#101c16] border border-white/10 p-4 space-y-2.5 h-fit">
                  <div className="text-xs font-bold text-[#f0c766] uppercase tracking-wider">
                    Призовой фонд
                  </div>
                  <div className="space-y-2">
                    {tournamentOverview.spec.prizeTiers.map((tier) => (
                      <div
                        key={tier.label}
                        className="rounded-lg bg-white/5 border border-white/8 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-[#dbe6dd]">{tier.label}</span>
                        <span className="font-mono-num font-bold text-[#e8bc5c] shrink-0">
                          {tier.money.toLocaleString('ru-RU')} ₽
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#8fa695] leading-relaxed pt-1">
                    При росте позиции в таблице можно дозабрать разницу до более высокой награды.
                  </p>
                </div>
              </div>
            </div>
          )}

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
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {isCurrent && (
                            <span className="text-xs font-bold text-[#e6be6c]">Выбрано</span>
                          )}
                          {water.iceFishing?.enabled && (
                            <span
                              data-testid={`water-ice-badge-${water.id}`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                isIceFishingAvailable(water, save.weather.season)
                                  ? 'bg-[#122e3d] border-[#78c9eb]/55 text-[#a8e5ff]'
                                  : 'bg-[#132026] border-[#6ca6c2]/35 text-[#8cc4de]'
                              }`}
                            >
                              <Snowflake className="w-3 h-3 shrink-0" />
                              <span>
                                Подлёдная · {water.iceFishing.iceThicknessCm} см
                                {water.iceFishing.alwaysFrozen ? ' (круглый год)' : ' (зимой)'}
                              </span>
                            </span>
                          )}
                        </div>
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
                            {rod.questOnly
                              ? 'Легендарный квест'
                              : rod.price === 0
                                ? 'Базовая'
                                : `${rod.price.toLocaleString('ru-RU')} ₽`}
                          </span>
                          {owned ? (
                            <span className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1">
                              <Check className="w-4 h-4" /> В наличии
                            </span>
                          ) : rod.questOnly ? (
                            <span className="text-xs font-semibold text-[#f3ce73] flex items-center gap-1">
                              <Trophy className="w-4 h-4" /> За квест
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
                <div className="space-y-5">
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
                              {`${line.price.toLocaleString('ru-RU')} ₽`}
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

                  <div>
                    <h4 className="font-display text-base font-bold text-[#f2d08b] mb-2">
                      Поплавки (теряются при обрыве вместе с леской и наживкой)
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {FLOATS.map((flt) => {
                        const owned = (save.ownedFloatIds ?? []).includes(flt.id);
                        const equipped = save.equipped.floatId === flt.id;
                        return (
                          <div key={flt.id} className="bg-[#121f19] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3">
                            <div>
                              <div className="text-[11px] text-[#87d1a5] font-semibold font-mono-num">
                                Чувствит. ×{flt.sensitivity.toFixed(2)} · Устойчив. к ветру ×{flt.windStability.toFixed(2)}
                              </div>
                              <div className="font-display text-lg font-bold text-white mt-0.5">{flt.name}</div>
                              <p className="text-xs text-[#adc0b0] mt-1">{flt.description}</p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-white/10">
                              <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                                {`${flt.price.toLocaleString('ru-RU')} ₽`}
                              </span>
                              {owned ? (
                                equipped ? (
                                  <span className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1">
                                    <Check className="w-4 h-4" /> Установлен
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onEquipFloat(flt.id)}
                                    className="px-3 py-1.5 rounded-lg bg-[#234d39] hover:bg-[#2d6349] text-white font-semibold text-xs cursor-pointer"
                                  >
                                    Поставить
                                  </button>
                                )
                              ) : (
                                <button
                                  type="button"
                                  disabled={save.money < flt.price}
                                  onClick={() => onBuyFloat(flt.id)}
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
                            {bait.isLiveBait ? 'Живец для жерлиц · ' : ''}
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
                        Вместимость садка считается только по общему весу улова (в килограммах).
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
                                Вместимость до {kn.maxWeightKg} кг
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

                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#a5b9a8]">
                    <span>Снаряжение для льда и подводной охоты вынесено в отдельные разделы магазина.</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShopCat('ice')}
                        className="px-3 py-1.5 rounded-lg bg-[#14303e] hover:bg-[#1c4254] border border-[#78c9eb]/40 text-[#a8e5ff] font-semibold cursor-pointer"
                      >
                        Зимняя ловля
                      </button>
                      <button
                        type="button"
                        onClick={() => setShopCat('spear')}
                        className="px-3 py-1.5 rounded-lg bg-[#10262c] hover:bg-[#183840] border border-[#5cc4d8]/40 text-[#8de0ee] font-semibold cursor-pointer"
                      >
                        Подводная охота
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {shopCat === 'ice' && (
                <div className="space-y-4">
                  <div className="rounded-xl p-3.5 bg-[#0f222c] border border-[#78c9eb]/35 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#a8e5ff] flex items-center gap-1.5">
                        <Snowflake className="w-4 h-4" />
                        <span>Снаряжение для зимней подлёдной рыбалки</span>
                      </h4>
                      <p className="text-xs text-[#b5d0dc] mt-0.5">
                        Ледобур нужен, чтобы сверлить лунку (проверяйте толщину льда на карте водоёмов). Костюм и палатка спасают от холода. Зимние удочки, катушки, лески и приманки также доступны во вкладках сверху.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ICE_GEAR.map((item) => {
                      const ownedIds = save.ownedIceGearIds ?? [];
                      const owned = ownedIds.includes(item.id);
                      const eq = save.equippedIceGear ?? {};
                      const equipped =
                        (item.slot === 'auger' && eq.augerId === item.id) ||
                        (item.slot === 'suit' && eq.suitId === item.id) ||
                        (item.slot === 'tent' && eq.tentId === item.id) ||
                        (item.slot === 'tipup' && eq.tipUpId === item.id);
                      const slotLabel =
                        item.slot === 'auger'
                          ? `Ледобур · ${item.statsSummary}`
                          : item.slot === 'suit'
                            ? `Зимний костюм · ${item.statsSummary}`
                            : item.slot === 'tipup'
                              ? `Жерлицы · ${item.statsSummary}`
                              : `Палатка · ${item.statsSummary}`;

                      return (
                        <div
                          key={item.id}
                          data-testid={`ice-gear-card-${item.id}`}
                          className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                            equipped
                              ? 'bg-[#132b36] border-[#78c9eb]/75'
                              : 'bg-[#101c22] border-white/10'
                          }`}
                        >
                          <div>
                            <div className="text-[11px] text-[#8fd4f2] font-semibold font-mono-num">
                              {slotLabel}
                            </div>
                            <div className="font-display text-lg font-bold text-white mt-0.5">
                              {item.name}
                            </div>
                            <p className="text-xs text-[#adc2cc] mt-1">{item.description}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-white/10">
                            <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                              {item.price.toLocaleString('ru-RU')} ₽
                            </span>
                            {owned ? (
                              <button
                                type="button"
                                data-testid={`equip-ice-gear-${item.id}`}
                                onClick={() => onEquipIceGear(item.id)}
                                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                  equipped
                                    ? 'bg-[#2a6b4e] text-white'
                                    : 'bg-white/10 hover:bg-white/20 text-white'
                                }`}
                              >
                                {equipped ? 'Экипировано' : 'Надеть / взять'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid={`buy-ice-gear-${item.id}`}
                                disabled={save.money < item.price}
                                onClick={() => onBuyIceGear(item.id)}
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

                  {/* Quick-buy Live Bait («Живец для жерлиц») */}
                  <div className="pt-2">
                    <h4 className="font-display text-base font-bold text-[#ffd2a6] mb-2">
                      Живец для зимних жерлиц
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {BAITS.filter((b) => b.isLiveBait).map((bait) => {
                        const count = save.baitInventory[bait.id] ?? 0;
                        return (
                          <div
                            key={bait.id}
                            data-testid={`live-bait-card-${bait.id}`}
                            className="bg-[#18191e] border border-[#e67e22]/35 rounded-xl p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div>
                              <div className="text-[11px] text-[#f5b076] font-semibold">
                                Живец · упаковка {bait.packSize} шт
                              </div>
                              <div className="font-display text-base font-bold text-white mt-0.5">
                                {bait.name}
                              </div>
                              {bait.specialization && (
                                <div className="text-[11px] text-[#dfb96c] mt-0.5">
                                  Для рыбы: {bait.specialization.targetSummary}
                                </div>
                              )}
                              <p className="text-xs text-[#b7bcc4] mt-1">{bait.description}</p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-white/10">
                              <div className="text-xs font-mono-num">
                                <span className="text-sm font-bold text-[#e8bc5c]">
                                  {bait.price.toLocaleString('ru-RU')} ₽
                                </span>
                                <span className="text-[#a4b0b8] ml-2">У вас: {count} шт</span>
                              </div>
                              <button
                                type="button"
                                data-testid={`buy-live-bait-${bait.id}`}
                                disabled={save.money < bait.price}
                                onClick={() => onBuyBait(bait.id)}
                                className="px-4 py-1.5 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                              >
                                Купить
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {shopCat === 'crayfish' && (
                <div className="space-y-4">
                  <div className="rounded-xl p-3.5 bg-[#1b1612] border border-[#e39b56]/35 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#ffcb96] flex items-center gap-1.5">
                        <Anchor className="w-4 h-4" />
                        <span>Раколовки и приманки на раков</span>
                      </h4>
                      <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] text-[#e0ccb6]">
                        <div className="rounded-lg bg-black/25 border border-white/10 px-2.5 py-1.5">
                          <span className="font-bold text-[#ffcb96]">1. Снасть:</span> купите раколовку и хотя бы 1 приманку ниже.
                        </div>
                        <div className="rounded-lg bg-black/25 border border-white/10 px-2.5 py-1.5">
                          <span className="font-bold text-[#ffcb96]">2. Установка:</span> на водоёме откройте «Действия» → «Раколовки».
                        </div>
                        <div className="rounded-lg bg-black/25 border border-white/10 px-2.5 py-1.5">
                          <span className="font-bold text-[#ffcb96]">3. Улов:</span> ловите рыбу дальше — через 15–30 сек нажмите «РАКОЛОВКА! Вынуть».
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {CRAYFISH_TRAPS.map((trap) => {
                      const ownedIds = save.ownedCrayfishTrapIds ?? [];
                      const owned = ownedIds.includes(trap.id);
                      const equipped = save.equippedCrayfishTrapId === trap.id;
                      return (
                        <div
                          key={trap.id}
                          data-testid={`crayfish-trap-card-${trap.id}`}
                          className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                            equipped
                              ? 'bg-[#2a1f16] border-[#e69a50]/75'
                              : 'bg-[#171614] border-white/10'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                              <span className="text-[#f2b377] font-semibold">
                                {trap.statsSummary} · скорость ×{trap.speedMult.toFixed(2)}
                              </span>
                            </div>
                            <div className="font-display text-lg font-bold text-white mt-0.5">
                              {trap.name}
                            </div>
                            <p className="text-xs text-[#cbbab0] mt-1">{trap.description}</p>
                            <div className="text-[11px] text-[#e0c48a] mt-1.5 font-mono-num">
                              Бонус веса: +{Math.round(trap.weightBonus * 100)}% · Трофей: +{Math.round(trap.trophyChanceBonus * 100)}%
                            </div>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-white/10">
                            <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                              {trap.price.toLocaleString('ru-RU')} ₽
                            </span>
                            {owned ? (
                              <button
                                type="button"
                                data-testid={`equip-crayfish-trap-${trap.id}`}
                                onClick={() => onEquipCrayfishTrap(trap.id)}
                                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                  equipped
                                    ? 'bg-[#2a6b4e] text-white'
                                    : 'bg-white/10 hover:bg-white/20 text-white'
                                }`}
                              >
                                {equipped ? 'Выбрано' : 'Взять'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid={`buy-crayfish-trap-${trap.id}`}
                                disabled={save.money < trap.price}
                                onClick={() => onBuyCrayfishTrap(trap.id)}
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

                  <div className="pt-2">
                    <h4 className="font-display text-base font-bold text-[#ffd2a6] mb-2">
                      Приманки для раколовок
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {CRAYFISH_BAITS.map((bait) => {
                        const count = save.crayfishBaitInventory?.[bait.id] ?? 0;
                        return (
                          <div
                            key={bait.id}
                            data-testid={`crayfish-bait-card-${bait.id}`}
                            className="bg-[#181715] border border-[#e39b56]/30 rounded-xl p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div>
                              <div className="text-[11px] text-[#f5b076] font-semibold font-mono-num">
                                Приманка · упаковка {bait.packSize} шт · притяжение ×{bait.attractMult.toFixed(2)}
                              </div>
                              <div className="font-display text-base font-bold text-white mt-0.5">
                                {bait.name}
                              </div>
                              <p className="text-xs text-[#c7bdb5] mt-1">{bait.description}</p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-white/10">
                              <div className="text-xs font-mono-num">
                                <span className="text-sm font-bold text-[#e8bc5c]">
                                  {bait.price.toLocaleString('ru-RU')} ₽
                                </span>
                                <span className="text-[#b5a99e] ml-2">У вас: {count} шт</span>
                              </div>
                              <button
                                type="button"
                                data-testid={`buy-crayfish-bait-${bait.id}`}
                                disabled={save.money < bait.price}
                                onClick={() => onBuyCrayfishBait(bait.id)}
                                className="px-4 py-1.5 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                              >
                                Купить
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {shopCat === 'spear' && (
                <div className="space-y-4">
                  <div className="rounded-xl p-4 border bg-[#102026] border-[#5cc4d8]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-[#7ad9e8] font-semibold flex items-center gap-1.5">
                        <Waves className="w-3.5 h-3.5" />
                        <span>Подводная охота · Открывается с {SPEARFISHING_UNLOCK_LEVEL}-го уровня</span>
                      </div>
                      <div className="font-display text-lg font-bold text-white mt-0.5">
                        Стартовый комплект подводного охотника
                      </div>
                      <p className="text-xs text-[#b5ced4] mt-1">
                        Сразу открывает кнопку «Нырок (ПО)» на любом водоёме. Ниже можно докупать улучшенные ружья, маски, гидрокостюмы и фонарь.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                        {SPEARFISHING_GEAR_PRICE.toLocaleString('ru-RU')} ₽
                      </span>
                      {save.spearfishingGearOwned ? (
                        <span className="text-xs font-semibold text-[#7fd19f] flex items-center gap-1">
                          <Check className="w-4 h-4" /> Куплено
                        </span>
                      ) : save.level < SPEARFISHING_UNLOCK_LEVEL ? (
                        <span className="text-xs text-[#d6967a] flex items-center gap-1">
                          <Lock className="w-3.5 h-3.5" /> Нужен Ур. {SPEARFISHING_UNLOCK_LEVEL}
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid="buy-spearfishing-gear"
                          disabled={save.money < SPEARFISHING_GEAR_PRICE}
                          onClick={onBuySpearfishingGear}
                          className="px-4 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs cursor-pointer"
                        >
                          Купить комплект
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {SPEARFISHING_GEAR.map((item) => {
                      const ownedIds = save.ownedSpearfishingGearIds ?? [];
                      const owned = ownedIds.includes(item.id);
                      const eq = save.equippedSpearfishingGear ?? {};
                      const equipped =
                        (item.slot === 'gun' && eq.gunId === item.id) ||
                        (item.slot === 'mask_fins' && eq.maskFinsId === item.id) ||
                        (item.slot === 'wetsuit' && eq.wetsuitId === item.id) ||
                        (item.slot === 'flashlight' && eq.flashlightId === item.id);
                      const slotTitle =
                        item.slot === 'gun'
                          ? 'Подводное ружьё'
                          : item.slot === 'mask_fins'
                            ? 'Маска и ласты'
                            : item.slot === 'wetsuit'
                              ? 'Гидрокостюм'
                              : 'Подводный фонарь';

                      return (
                        <div
                          key={item.id}
                          data-testid={`spear-gear-card-${item.id}`}
                          className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                            equipped
                              ? 'bg-[#122a30] border-[#5cc4d8]/75'
                              : 'bg-[#0f1d21] border-white/10'
                          }`}
                        >
                          <div>
                            <div className="text-[11px] text-[#7ad9e8] font-semibold font-mono-num">
                              {slotTitle} · {item.statsSummary}
                            </div>
                            <div className="font-display text-lg font-bold text-white mt-0.5">
                              {item.name}
                            </div>
                            <p className="text-xs text-[#aec5ca] mt-1">{item.description}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-white/10">
                            <span className="font-mono-num text-sm font-bold text-[#e8bc5c]">
                              {item.price.toLocaleString('ru-RU')} ₽
                            </span>
                            {owned ? (
                              <button
                                type="button"
                                data-testid={`equip-spear-gear-${item.id}`}
                                onClick={() => onEquipSpearfishingGearItem(item.id)}
                                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                  equipped
                                    ? 'bg-[#2a6b4e] text-white'
                                    : 'bg-white/10 hover:bg-white/20 text-white'
                                }`}
                              >
                                {equipped ? 'Экипировано' : 'Экипировать'}
                              </button>
                            ) : save.level < SPEARFISHING_UNLOCK_LEVEL ? (
                              <span className="text-xs text-[#d6967a] flex items-center gap-1">
                                <Lock className="w-3.5 h-3.5" /> Нужен Ур. {SPEARFISHING_UNLOCK_LEVEL}
                              </span>
                            ) : (
                              <button
                                type="button"
                                data-testid={`buy-spear-gear-${item.id}`}
                                disabled={save.money < item.price}
                                onClick={() => onBuySpearfishingGearItem(item.id)}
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
              )}

              {shopCat === 'sonar' && (
                <div className="space-y-3" data-testid="shop-sonar-tab">
                  <div className="rounded-xl p-3 bg-[#102420] border border-[#5ec299]/30 text-xs text-[#cde5da] flex items-center gap-2">
                    <Radar className="w-4 h-4 text-[#6be0b2] shrink-0" />
                    <span>
                      Эхолоты показывают глубину, рельеф дна, термоклин и рыбу прямо во время рыбалки. Старшие модели выделяют сомовьи ямы.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {ECHO_SOUNDERS.map((sonar) => {
                      const owned = Boolean(save.ownedEchoSounderIds?.includes(sonar.id));
                      const equipped = save.equippedEchoSounderId === sonar.id;
                      return (
                        <div
                          key={sonar.id}
                          data-testid={`sonar-card-${sonar.id}`}
                          className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                            equipped
                              ? 'bg-[#152e27] border-[#6be0b2]/75'
                              : 'bg-[#121f19] border-white/10'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#8ecfb6] mb-1">
                              <span>Эхолот · Класс {sonar.tier}</span>
                              <span className="font-mono-num">до {sonar.maxDepthM} м · луч {sonar.scanRangeM} м</span>
                            </div>
                            <div className="font-bold text-base text-[#f3f7f3]">{sonar.name}</div>
                            <p className="text-xs text-[#a5b9a8] mt-1 leading-snug">{sonar.description}</p>
                            <div className="flex flex-wrap gap-1.5 mt-2.5 text-[10px]">
                              {sonar.showRelief && <span className="px-2 py-0.5 rounded bg-[#183028] text-[#9de3c7]">Рельеф дна</span>}
                              {sonar.showFishDots && <span className="px-2 py-0.5 rounded bg-[#183028] text-[#9de3c7]">Рыба точками</span>}
                              {sonar.showFishArcs && <span className="px-2 py-0.5 rounded bg-[#172e3a] text-[#8fdff5]">Дуги рыб</span>}
                              {sonar.showThermocline && <span className="px-2 py-0.5 rounded bg-[#2c2a17] text-[#f0d37d]">Термоклин</span>}
                              {sonar.showDeepPits && <span className="px-2 py-0.5 rounded bg-[#362413] text-[#ffb85c] font-semibold">Поиск ям</span>}
                              {sonar.showSpeciesHint && <span className="px-2 py-0.5 rounded bg-[#3d2514] text-[#ffd178] font-semibold">Метки сома</span>}
                            </div>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-white/8">
                            <span className="font-mono-num font-bold text-[#e8bc5c]">
                              {owned ? 'В наличии' : `${sonar.price.toLocaleString('ru-RU')} ₽`}
                            </span>
                            {equipped ? (
                              <span className="text-xs font-semibold text-[#7ae0b5] flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" /> Активен
                              </span>
                            ) : owned ? (
                              <button
                                type="button"
                                data-testid={`equip-sonar-${sonar.id}`}
                                onClick={() => onEquipEchoSounder(sonar.id)}
                                className="px-4 py-2 rounded-lg bg-[#2a6b4e] hover:bg-[#34825f] text-white font-bold text-xs cursor-pointer"
                              >
                                Выбрать
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid={`buy-sonar-${sonar.id}`}
                                disabled={save.money < sonar.price}
                                onClick={() => onBuyEchoSounder(sonar.id)}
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
                    Рыбный рынок — {keepnetCap.keepnet.name} ({keepnetCap.currentWeightKg.toFixed(1)} / {keepnetCap.maxWeightKg} кг)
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
                          <div className="flex flex-col gap-1.5 shrink-0">
                            <button
                              type="button"
                              data-testid={`artifact-auction-btn-${art.uid}`}
                              onClick={() => onStartArtifactAuction(art)}
                              className="px-3.5 py-2 rounded-lg bg-[#256647] hover:bg-[#2f7d58] text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1"
                            >
                              <Gavel className="w-3.5 h-3.5" />
                              <span>Аукцион</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSellArtifact(art.uid)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#1d2e26] hover:bg-[#2a4236] text-[#d5e3d7] text-[11px] font-semibold cursor-pointer"
                            >
                              Сразу ({art.marketPrice} ₽)
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Crayfish Catch Market Section */}
              <div className="pt-5 mt-5 border-t border-white/10 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#ffbe85] flex items-center gap-2">
                      <Anchor className="w-5 h-5" />
                      <span>Улов раков ({crayfishList.reduce((acc, c) => acc + c.count, 0)} шт.)</span>
                    </h3>
                    <p className="text-xs text-[#b5a99e]">
                      Свежие раки из раколовок ценятся высоко — особенно крупные озёрные и редкий голубой жемчужный рак.
                    </p>
                  </div>
                  {crayfishList.length > 0 && (
                    <button
                      type="button"
                      data-testid="market-sell-all-crayfish"
                      onClick={onSellAllCrayfish}
                      className="px-5 py-2.5 rounded-xl bg-[#d49a38] hover:bg-[#e5aa46] text-[#111914] font-bold text-sm cursor-pointer font-mono-num"
                    >
                      Продать всех раков (+{crayfishTotal.toLocaleString('ru-RU')} ₽)
                    </button>
                  )}
                </div>

                {crayfishList.length === 0 ? (
                  <div className="text-center py-6 bg-[#141715] rounded-2xl border border-white/8">
                    <div className="text-sm font-semibold text-[#d9d0c7]">Раков в садке пока нет</div>
                    <p className="text-xs text-[#a59b92] mt-1">
                      Купите раколовку и приманку во вкладке Магазин → «Раколовки», затем установите их на водоёме через «Действия».
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {crayfishList.map((cf) => (
                      <div
                        key={cf.uid}
                        data-testid={`market-crayfish-${cf.uid}`}
                        className="bg-[#1b1613] border border-[#e39b56]/30 rounded-xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              cf.variant === 'blue_pearl'
                                ? 'text-[#7fd9f5]'
                                : cf.variant === 'trophy_volga'
                                  ? 'text-[#f5c76e]'
                                  : 'text-[#f0a56b]'
                            }`}
                          >
                            {cf.count} шт. · {cf.lengthCm} см · {cf.weightKg.toFixed(2)} кг
                          </div>
                          <div className="font-bold text-sm text-white truncate">{cf.speciesName}</div>
                          <div className="text-xs text-[#b5a99e] font-mono-num mt-0.5 truncate">
                            {cf.waterName} · {cf.caughtAt}
                          </div>
                          <div className="text-xs font-bold text-[#f0c05a] font-mono-num mt-1">
                            {cf.marketPrice.toLocaleString('ru-RU')} ₽
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSellCrayfish(cf.uid)}
                          className="px-3.5 py-2 rounded-lg bg-[#256647] hover:bg-[#2f7d58] text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          Продать
                        </button>
                      </div>
                    ))}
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
                  Полноценные рейсы с грузом: сначала доезжайте до точки погрузки, загружайте машину, затем везите тяжёлый груз к точке выгрузки. Выполнено рейсов: {save.shiftsCompleted}.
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
                          Техника: {reqSpec.name} · Дистанция: {job.distanceM} м · Этапы: Погрузка → Доставка
                        </div>
                      </div>

                      {hasVehicle ? (
                        <div className="flex gap-2 pt-2 border-t border-white/10">
                          <button
                            type="button"
                            data-testid={`start-job-${job.id}`}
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
                            <span>Взять рейс (погрузка → доставка)</span>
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

        </div>
      </div>
    </div>
  );
}
