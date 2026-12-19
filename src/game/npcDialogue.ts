import { BAIT_BY_ID } from './data/catalog';
import { FISH_BY_ID } from './data/fishCatalog';
import { WATER_BY_ID, WATER_BODIES } from './data/waters';
import { TIME_LABELS, evaluateBiteForecast } from './fishingEngine';
import type {
  NpcMood,
  NpcProfile,
  NpcSecretTip,
  PlayerSaveState,
  WaterBody,
} from './types';

const ANGLER_NAMES = [
  'Михалыч',
  'Семёныч',
  'Дядя Коля',
  'Андрей Петрович',
  'Василий Игнатьич',
  'Степан',
  'Егор Багров',
  'Аркадий',
  'Федотыч',
  'Дед Игнат',
  'Виктор',
  'Савелий',
  'Лёха Крючок',
  'Григорий',
  'Пал Палыч',
];

const ANGLER_TITLES = [
  'старожил берега',
  'местный спиннингист',
  'угрюмый егерь',
  'бывалый карпятник',
  'таёжный следопыт',
  'знаток ям и бровок',
];

const JACKET_PALETTE = [0x3b5842, 0x2d4a5c, 0x5c4734];
const CAP_PALETTE = [0x8f552d, 0xb68a3b, 0x3b634a];

const GRUMPY_REFUSAL_LINES = [
  'Да иди ты лесом, не видишь — клюёт! Не буду я тебе свои места и наживки сдавать.',
  'Пошёл бы ты подальше, земляк! Сам подбирай наживку, я тут не справочное бюро.',
  'Отвали, не мешай! Расшугаешь всю рыбу. За просто так ничего не скажу.',
  'Ишь какой хитрый! Пошёл-ка ты к другому берегу — свои секреты задарма не раздаю.',
];

const SECRETIVE_REFUSAL_LINES = [
  'Э-э, друг, не так быстро. Хорошая точка и наживка денег стоят — просто так болтать не стану.',
  'Про легендарную рыбу молчать положено… ну, разве что если подкинешь на добрые снасти.',
  'Хм… кое-что я знаю про крупняк на соседних водах. Но за «спасибо» рот не открою.',
];

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getNpcsForWater(waterId: string): NpcProfile[] {
  const water = WATER_BY_ID[waterId] ?? WATER_BODIES[0];
  const nonRare = water.speciesIds.filter((id) => id !== water.rareSpeciesId);
  const moods: NpcMood[] = ['friendly', 'grumpy', 'secretive'];

  return moods.map((mood, idx) => {
    const seed = deterministicHash(`${water.id}_npc_${idx}`);
    const name = ANGLER_NAMES[(water.order * 3 + idx + seed) % ANGLER_NAMES.length];
    const title =
      mood === 'grumpy'
        ? 'угрюмый местный'
        : mood === 'secretive'
          ? 'бывалый охотник за трофеями'
          : ANGLER_TITLES[seed % ANGLER_TITLES.length];
    const favoriteSpeciesId = nonRare[idx % Math.max(1, nonRare.length)] ?? water.rareSpeciesId;
    const favSp = FISH_BY_ID[favoriteSpeciesId];
    const favoriteBaitId = favSp?.preferredBaits[0] ?? 'worm';

    // Rumor points to either this water's rare fish or a higher-tier neighboring water's legendary fish
    const rumorOffset = idx === 1 ? 0 : idx === 2 ? 1 : 2;
    const targetWaterIdx = Math.min(WATER_BODIES.length - 1, water.order - 1 + rumorOffset);
    const rumorWater = WATER_BODIES[targetWaterIdx] ?? water;

    const bribeCostRubles =
      mood === 'friendly'
        ? 180 + water.order * 60
        : mood === 'grumpy'
          ? 250 + water.order * 90
          : 320 + water.order * 110;

    return {
      id: `${water.id}_npc_${idx}`,
      waterId: water.id,
      slotIndex: idx,
      name,
      title,
      mood,
      bribeCostRubles,
      jacketColor: JACKET_PALETTE[idx],
      capColor: CAP_PALETTE[idx],
      favoriteSpeciesId,
      favoriteBaitId,
      rumorWaterId: rumorWater.id,
    };
  });
}

export function buildNpcBiteReply(
  npc: NpcProfile,
  water: WaterBody,
  save: PlayerSaveState,
  alreadyBribed: boolean,
): { refused: boolean; text: string } {
  if (npc.mood === 'grumpy' && !alreadyBribed) {
    const idx = deterministicHash(npc.id + '_bite') % GRUMPY_REFUSAL_LINES.length;
    return { refused: true, text: GRUMPY_REFUSAL_LINES[idx] };
  }
  if (npc.mood === 'secretive' && !alreadyBribed) {
    const idx = deterministicHash(npc.id + '_sec') % SECRETIVE_REFUSAL_LINES.length;
    return { refused: true, text: SECRETIVE_REFUSAL_LINES[idx] };
  }

  const forecast = evaluateBiteForecast(
    water,
    save.weather,
    save.equipped,
    save.activeGroundbait,
    Math.min(water.maxDepthM, Math.max(1.8, water.maxDepthM * 0.55)),
  );
  const verdict =
    forecast.percent >= 78
      ? 'сегодня клёв прямо огонь!'
      : forecast.percent >= 58
        ? 'берёт неплохо, особенно если не шуметь.'
        : forecast.percent >= 40
          ? 'вяловато сегодня, давление скачет — приходится высиживать.'
          : 'глуховато пока, но у бровки рыба крутится.';

  return {
    refused: false,
    text: `Здорово! На «${water.name}» ${verdict} (прогноз клёва около ${forecast.percent}% — ${forecast.label}). ${forecast.tip}`,
  };
}

export function buildNpcCatchReply(
  npc: NpcProfile,
  alreadyBribed: boolean,
): { refused: boolean; text: string } {
  if (npc.mood === 'grumpy' && !alreadyBribed) {
    const idx = deterministicHash(npc.id + '_catch') % GRUMPY_REFUSAL_LINES.length;
    return { refused: true, text: GRUMPY_REFUSAL_LINES[idx] };
  }
  if (npc.mood === 'secretive' && !alreadyBribed) {
    const idx = deterministicHash(npc.id + '_catch_sec') % SECRETIVE_REFUSAL_LINES.length;
    return { refused: true, text: SECRETIVE_REFUSAL_LINES[idx] };
  }

  const sp = FISH_BY_ID[npc.favoriteSpeciesId];
  const bait = BAIT_BY_ID[npc.favoriteBaitId];
  const estWeight = sp
    ? (sp.avgWeightKg * (0.95 + (deterministicHash(npc.id) % 50) / 100)).toFixed(2)
    : '1.20';

  return {
    refused: false,
    text: `С утра взял неплохой экземпляр: ${sp?.name ?? 'карась'} примерно на ${estWeight} кг! Лучше всего откликается на «${bait?.name ?? 'червь навозный'}», глубина около ${sp ? `${sp.minDepthM.toFixed(1)}–${Math.min(sp.maxDepthM, sp.minDepthM + 3.2).toFixed(1)} м` : '1.5–3 м'}.`,
  };
}

export function createSecretTipFromNpc(
  npc: NpcProfile,
  dayNumber: number,
  paidRubles: number,
): NpcSecretTip {
  const rumorWater = WATER_BY_ID[npc.rumorWaterId] ?? WATER_BY_ID[npc.waterId];
  const rareSpecies = FISH_BY_ID[rumorWater.rareSpeciesId];
  const baitIds = rareSpecies?.preferredBaits.slice(0, 3) ?? ['worm'];
  const baitNames = baitIds.map((id) => BAIT_BY_ID[id]?.name ?? id);
  const bestTimeLabel = rareSpecies?.preferredTime.map((t) => TIME_LABELS[t]).join(', ') ?? 'Рассвет, Закат';
  const depthHint = rareSpecies
    ? `${rareSpecies.minDepthM.toFixed(1)}–${Math.min(rumorWater.maxDepthM, rareSpecies.maxDepthM).toFixed(1)} м`
    : 'у глубокой ямы';

  return {
    id: `tip_${rumorWater.id}_${rumorWater.rareSpeciesId}`,
    npcName: npc.name,
    waterId: rumorWater.id,
    waterName: rumorWater.name,
    speciesId: rumorWater.rareSpeciesId,
    speciesName: rareSpecies?.name ?? 'Легендарный трофей',
    recommendedBaitIds: baitIds,
    recommendedBaitNames: baitNames,
    bestTimeLabel,
    depthHint,
    unlockedAtDay: dayNumber,
    paidRubles,
  };
}

export function buildBribeSuccessLine(npc: NpcProfile, tip: NpcSecretTip): string {
  const intro =
    npc.mood === 'grumpy'
      ? 'Ну… ладно, за такие деньги расскажу, только никому!'
      : 'Вот это деловой разговор! Слушай внимательно, пока никто не слышит.';

  return `${intro} На водоёме «${tip.waterName}» водится настоящая легенда — ${tip.speciesName}! Бери: ${tip.recommendedBaitNames.join(', ')}. Лучшее время: ${tip.bestTimeLabel}. Держись глубины ${tip.depthHint}.`;
}
