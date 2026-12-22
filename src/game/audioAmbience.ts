import type { Season, TimeOfDay, WeatherCondition } from './types';

export type FootstepSurface = 'grass' | 'snow' | 'wood' | 'gravel' | 'ice';
export type FishSplashSize = 'small' | 'medium' | 'heavy';

export interface AmbienceAcousticProfile {
  whisperFreqHz: number;
  whisperGain: number;
  forestEventIntervalMs: number;
  fishSplashIntervalMs: number;
  nightForestActive: boolean;
}

export function computeAmbienceProfile(
  season: Season,
  timeOfDay: TimeOfDay,
  condition: WeatherCondition,
  windSpeedMs: number,
  isOutdoorFishing: boolean,
): AmbienceAcousticProfile {
  const windNorm = Math.max(0.08, Math.min(1.0, windSpeedMs / 10));
  const isNight = timeOfDay === 'night';
  const isTwilight = timeOfDay === 'dawn' || timeOfDay === 'dusk';
  const nightForestActive = season !== 'winter' && (isNight || isTwilight);

  const whisperFreqHz =
    season === 'winter'
      ? 1480 + windNorm * 460
      : season === 'autumn'
        ? 1120 + windNorm * 380
        : 920 + windNorm * 320;
  const whisperGain =
    (isOutdoorFishing ? 0.022 : 0.01) *
    (0.32 + windNorm * 0.92) *
    (isNight ? 1.18 : 1.0) *
    (condition === 'storm' ? 1.35 : condition === 'rain' ? 1.1 : 1.0);

  const forestEventIntervalMs =
    season === 'winter'
      ? 9200
      : isNight
        ? 6400
        : isTwilight
          ? 7600
          : 10500;

  const fishSplashIntervalMs =
    season === 'winter'
      ? Number.POSITIVE_INFINITY
      : condition === 'storm'
        ? 14000
        : isTwilight || isNight
          ? 5800
          : 8800;

  return {
    whisperFreqHz,
    whisperGain,
    forestEventIntervalMs,
    fishSplashIntervalMs,
    nightForestActive,
  };
}

export type AnglerCueKind =
  | 'idle'
  | 'cough'
  | 'bite'
  | 'exert'
  | 'missed'
  | 'escaped'
  | 'snap'
  | 'trophy'
  | 'catch'
  | 'crayfish';

export interface AnglerCueContext {
  speciesName?: string;
  weightKg?: number;
  count?: number;
  isNewRecord?: boolean;
  isSpecial?: boolean;
}

export const ANGLER_PHRASES: Record<AnglerCueKind, string[]> = {
  idle: [
    'Эх, тишина… хоть душу отведёшь от суеты.',
    'Ну что, хвостатые, когда кормиться надумаете?',
    'Хорошо сидеть у воды. Ни шума, ни гама.',
    'Надо б термос достать, горло промочить.',
    'Гляди-ка, вода сегодня свинцовая… к перемене.',
    'Старики говорили: пока туман не сойдёт — клёв хитрый.',
    'Пусть весь мир подождёт. Тут главное — не суетиться.',
    'Эх, вот бы сейчас крепкого чайку да с дымком.',
    'Чтой-то затихла речка… видать, хищник где-то рядом кружит.',
    'Люблю это дело. Никакого начальства, только поплавок да ветер.',
    'Ладно, посидим, потерпим. Рыбака терпение кормит.',
    'Вон, малёк в стороны шарахнулся… чует беду.',
    'Снасти вроде в порядке, прикормка добрая — дело за водой.',
    'Дышится тут легко. На все лёгкие.',
  ],
  cough: [
    'Кхм… эх, сырость пробирает до самых костей.',
    'Хррм… прохладой с реки тянет, пора воротник поднять.',
    'Кхм-кхм… аж в горле запершило от тумана.',
    'Кхм… старый стал, кости на погоду ноют.',
    'Кхм-хм… вот ведь ветер колючий.',
    'Эх, кхм… крепкий воздух с утра.',
    'Хм-кхм… надо бы шарф не забывать.',
    'Кхм… промозгло сегодня, но ничего, перетерпим.',
    'Кхрм… тише, не распугай рыбу-то.',
    'Кхм… сырой берег — не курорт, зато клёвый.',
  ],
  bite: [
    'Ага! Повело!',
    'Опа! Есть движение!',
    'Тихо… клюёт, зараза!',
    'Вот оно! Пошло дело!',
    'Дёрнуло! Держи ухо востро!',
    'Ха! Зашевелилось!',
    'Ну-ка, ну-ка… тянет!',
    'Есть тычок! Сейчас возьмёт!',
    'Оп-па, притопило!',
    'Во! Пошла родная!',
    'Не спим, парни… поклёвка!',
    'А ну, иди сюда, хитрая!',
    'Колокольчик? Не, в руку ударило!',
  ],
  exert: [
    'Ух, тяжёлый чертяка пошёл!',
    'Ого, ко дну давит! Не отпущу!',
    'Ну-ка, иди сюда, бугай!',
    'Эх, гнёт-то как… крепкий попался!',
    'Погоди-ка, не дёргайся, щас утихнешь!',
    'Хррх… вот это дурь в рыбине!',
    'Фрикцион поёт — значит, стоящая штука!',
    'Стой, куда в коряги пошёл! Назад!',
    'Уф… руки аж ноют, но я тебя дожму!',
    'Держи натяг, не давай слабину!',
    'Ай, упирается! Ничего, вымотаем!',
    'Вот это тяжесть… как мешок с камнями!',
  ],
  missed: [
    'Тьфу ты, чёрт! Рано дёрнул!',
    'Эх, промазал… торопыга старый.',
    'Вот зараза, выплюнула!',
    'Ай, мимо! Только губу ей погладил.',
    'Чёрт побери, зевнул момент!',
    'Хм… перехитрила меня, чешуйчатая.',
    'Тьфу! Не успел, шустрая больно.',
    'Эх, сбил приманку, наглая морда.',
    'Да чтоб её… прямо в молоко!',
    'Ну вот, опередила. Ничего, ещё попадётся.',
    'Руки крюки! Зачем так спешил?',
    'Глаз да глаз за ней нужен. Мимо.',
  ],
  escaped: [
    'Тьфу! Сошла с крючка, зараза!',
    'Чёрт подери, прямо под берегом ушла!',
    'Эх, слабину дал — вот и результат!',
    'Да ну тебя! Вывернулась-таки!',
    'Обидно до скрипа зубов… ушёл экземпляр.',
    'Ах ты ж хитрая тварь, свалила!',
    'Проворонил! Подержал на крючке и хватит.',
    'Вот ведь… мордой мотнула и привет.',
    'Хррм… зато адреналина хапнул.',
    'Пустой крючок… на этот раз твоя взяла.',
    'Не дожал! Самого себя винить надо.',
    'Эх, гуляй, пока везёт. В другой раз встретимся.',
  ],
  snap: [
    'Да твою ж мать! Леска лопнула!',
    'Чёрт, проклятье! Снасть не выдержала!',
    'Тьфу ты! Как нитку срезало!',
    'Ну вот, приплыли… обрыв!',
    'Твою дивизию! Такой зверь ушёл вместе с крючком!',
    'Хррм… жадничать не надо было, потолще б ставил.',
    'Эх, перетёрло! Вот это силища была!',
    'Блин, весь монтаж на дне оставил…',
    'Всё, приехали. Вязать заново придётся.',
    'Здоровый, видать, крокодил был… не удержал.',
    'Тьфу, поводок в хлам! Урок на будущее.',
  ],
  trophy: [
    'Вот это махина! Таких ещё поискать!',
    'Ого-го! Вот это трофей на всю жизнь!',
    'Ай да зверь! У мужиков челюсти отпадут!',
    'Эх, ради такого и мёрзнешь на рассвете!',
    'Красавец! Тяжёлый, зараза, аж руки трясутся!',
    'Ну, дал ты мне жару, приятель! Уважаю!',
    'Вот это рыбина! Чистый шедевр природы!',
    'Ха! Не зря я сюда приехал!',
    'Блин, еле в подсак затолкал! Знатный трофей!',
    'Ух, старый волк воды попался!',
    'Такого не стыдно и сфоткать, и на стену!',
    'Вот это да! Самое время перевести дух.',
  ],
  catch: [
    'Есть! Добротный экземпляр!',
    'Ага, попался, голубчик!',
    'Неплохо, в садок пойдёт!',
    'Во! Вот это уже дело!',
    'Ладно, забираем. Хороша рыбка.',
    'Есть контакт, есть результат!',
    'Хорош! Не зря наживку тратил.',
    'Ха, попалась, хитрая!',
    'Вот за это я рыбалку и люблю!',
    'Оп, и дома. Нормальный вес.',
    'Тёплая ещё… упругая! Годно.',
    'Ну, начало положено. Так держать.',
    'Приличный кусок. На жарёху самое то.',
  ],
  crayfish: [
    'Опа, клешнятые полезли! Добро!',
    'Отлично, раколовка своё дело знает!',
    'Вот это добыча к пенному!',
    'Хорошо зашли, аж шебуршат!',
    'А ну, не щипайся! В ведро полезай!',
    'Жирные, крепкие! Знатный улов.',
    'Ха! Приманка сработала на ура!',
    'Эх, будет сегодня знатный ужин!',
    'Неплохо набилось. Ставим ещё разок.',
    'Ого, какие панцири! Не мелочь!',
  ],
};

export interface AnglerVoiceSettings {
  pitch: number;
  rate: number;
  volume: number;
}

export function getAnglerVoiceSettings(kind: AnglerCueKind): AnglerVoiceSettings {
  switch (kind) {
    case 'trophy':
      return { pitch: 0.82, rate: 0.94, volume: 1.0 };
    case 'bite':
      return { pitch: 0.78, rate: 0.98, volume: 1.0 };
    case 'snap':
      return { pitch: 0.72, rate: 0.98, volume: 1.0 };
    case 'catch':
    case 'crayfish':
      return { pitch: 0.76, rate: 0.92, volume: 1.0 };
    case 'exert':
      return { pitch: 0.7, rate: 0.88, volume: 1.0 };
    case 'escaped':
    case 'missed':
      return { pitch: 0.72, rate: 0.89, volume: 1.0 };
    case 'cough':
      return { pitch: 0.7, rate: 0.86, volume: 0.95 };
    case 'idle':
    default:
      return { pitch: 0.74, rate: 0.88, volume: 0.94 };
  }
}

function formatRuWeight(weightKg?: number): string {
  if (typeof weightKg !== 'number' || !Number.isFinite(weightKg) || weightKg <= 0) return '';
  if (weightKg < 1) return `${Math.round(weightKg * 1000)} г`;
  return `${weightKg.toFixed(1).replace('.', ',')} кг`;
}

export function pickAnglerPhrase(kind: AnglerCueKind, rng: () => number = Math.random): string {
  const list = ANGLER_PHRASES[kind];
  return list[Math.floor(rng() * list.length) % list.length];
}

export function buildAnglerPhrase(
  kind: AnglerCueKind,
  context?: AnglerCueContext,
  rng: () => number = Math.random,
): string {
  const name = context?.speciesName?.trim();
  const weightTxt = formatRuWeight(context?.weightKg);

  if (kind === 'trophy' && name) {
    if (context?.isNewRecord) {
      const recordTemplates = weightTxt
        ? [
            `Новый рекорд! ${name} на ${weightTxt}! Вот это махина!`,
            `Эх, перебил свой рекорд! ${name}, ${weightTxt}!`,
            `Есть личный рекорд! ${name} — ${weightTxt} чистого веса!`,
            `Вот это да! Новый рекорд — ${name}, ${weightTxt}!`,
          ]
        : [
            `Новый рекорд! Вот это ${name}!`,
            `Перебил рекорд! Знатный ${name}!`,
          ];
      return recordTemplates[Math.floor(rng() * recordTemplates.length) % recordTemplates.length];
    }
    const templates = weightTxt
      ? [
          `Ай да зверь! ${name} на ${weightTxt}!`,
          `Ого-го! ${name}, ${weightTxt}! Мужики не поверят!`,
          `Вот это трофей! ${name} на ${weightTxt}!`,
          `Знатный ${name}! Целых ${weightTxt}! Руки аж гудят.`,
          `Ну, дал жару ${name}! ${weightTxt} — не шутка!`,
          `Вот это экземпляр! ${name} на ${weightTxt}!`,
        ]
      : [
          `Ай да зверь! ${name}! Вот это трофей!`,
          `Ого-го! Взял-таки ${name}!`,
          `Знатный ${name} попался! Уважаю!`,
        ];
    return templates[Math.floor(rng() * templates.length) % templates.length];
  }

  if (kind === 'catch' && name) {
    const templates = weightTxt
      ? [
          `Есть! ${name} на ${weightTxt}!`,
          `Ага, ${name} попался, ${weightTxt}! В садок!`,
          `Хорош ${name}! ${weightTxt} чистого веса!`,
          `Ладно, ${name}, ${weightTxt} — забираем.`,
          `Во! ${name} на ${weightTxt}! Добротная штука.`,
          `Неплохой ${name}. Почти ${weightTxt}, годно!`,
          `Попался, голубчик! ${name}, ${weightTxt}!`,
        ]
      : [
          `Есть! Попался ${name}!`,
          `Неплохо! ${name} в садок пойдёт!`,
          `Ага, ${name} дома! Хорошо пошло.`,
          `Добро, ${name} взят!`,
        ];
    return templates[Math.floor(rng() * templates.length) % templates.length];
  }

  if (kind === 'exert' && name) {
    const templates = weightTxt
      ? [
          `Ух, тяжело идёт! Похоже, ${name} на ${weightTxt}!`,
          `Ого, гнёт! Никак ${name}, под ${weightTxt}!`,
          `Хррх… давит ко дну! Видать, ${name}, ${weightTxt}!`,
        ]
      : [
          `Ух, давит ко дну! Похоже, ${name}!`,
          `Эх, упирается! Крепкий ${name} сел!`,
        ];
    return templates[Math.floor(rng() * templates.length) % templates.length];
  }

  if (kind === 'escaped' && name) {
    const templates = [
      `Эх, сошёл ${name}! Прямо с крючка!`,
      `Чёрт, ${name} ушёл! Обидно до скрипа зубов!`,
      `Ну как же так, ${name} сорвался!`,
      `Тьфу ты, ${name} вывернулся! В другой раз поймаю!`,
      `Вот зараза… ${name} прямо у берега свалил!`,
      `Эх, гуляй, ${name}. Повезло тебе сегодня.`,
    ];
    return templates[Math.floor(rng() * templates.length) % templates.length];
  }

  if (kind === 'snap' && name) {
    const templates = [
      `Да твою ж дивизию! ${name} леску оборвал!`,
      `Чёрт! ${name} как нитку снасть срезал!`,
      `Хррм… не сдюжила леска! ${name} ушёл!`,
      `Тьфу! Такой ${name} оборвал и привет!`,
    ];
    return templates[Math.floor(rng() * templates.length) % templates.length];
  }

  if (kind === 'crayfish' && context?.count) {
    const templates = weightTxt
      ? [
          `Опа! Поймал раков: ${context.count} шт., на ${weightTxt}!`,
          `Отлично! В раколовке ${context.count} шт., тянут на ${weightTxt}!`,
          `Жирные клешнятые! ${context.count} шт., ${weightTxt}!`,
        ]
      : [
          `Опа! В раколовке ${context.count} шт.! Добро!`,
          `Отлично, налезли: ${context.count} шт.!`,
        ];
    return templates[Math.floor(rng() * templates.length) % templates.length];
  }

  return pickAnglerPhrase(kind, rng);
}

export class NatureAmbienceController {
  private windNode: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private whisperNode: AudioBufferSourceNode | null = null;
  private whisperFilter: BiquadFilterNode | null = null;
  private whisperGain: GainNode | null = null;
  private whisperPanner: StereoPannerNode | null = null;

  private rainNode: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private lastEventMs = 0;
  private lastForestMs = 0;
  private lastWhisperSwellMs = 0;
  private lastSplashMs = 0;
  private lastCricketMs = 0;
  private lastWaveMs = 0;
  private lastThunderMs = 0;
  private lastVoiceMs = 0;
  private lastAmbientVoiceMs = 0;
  private lastCueByKind: Partial<Record<AnglerCueKind, number>> = {};
  private lastIdlePhraseMs = 0;
  private lastPhraseByKind: Partial<Record<AnglerCueKind, string>> = {};
  private speechUnlocked = false;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private speakTimerId: number | null = null;
  private onPhraseCallback: ((phrase: string, kind: AnglerCueKind) => void) | null = null;
  private cachedRuVoice: SpeechSynthesisVoice | null = null;
  private voicesListenerBound = false;
  private active = false;

  public setOnPhrase(cb: ((phrase: string, kind: AnglerCueKind) => void) | null): void {
    this.onPhraseCallback = cb;
  }

  private resolveRuVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return this.cachedRuVoice;
      const ruVoices = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('ru'));
      if (ruVoices.length === 0) return null;
      const deepMaleHints = [
        'yuri',
        'boris',
        'dmitry',
        'pavel',
        'aleksandr',
        'alexander',
        'ivan',
        'maxim',
        'igor',
        'sergey',
        'ru-ru-x-rud',
        'ru-ru-x-rue',
        'male',
        'дмитр',
        'павел',
        'алекс',
        'иван',
        'макс',
        'юрий',
        'борис',
        'серг',
      ];
      const femaleHints = [
        'milena',
        'irina',
        'svetlana',
        'anna',
        'elena',
        'katya',
        'tatyana',
        'maria',
        'daria',
        'ru-ru-x-ruc',
        'ru-ru-x-ruf',
        'female',
        'милен',
        'ирин',
        'светлан',
        'анна',
        'елен',
        'кат',
        'татьян',
        'мария',
        'дарья',
      ];
      const deepMale = ruVoices.find((v) => {
        const lower = v.name.toLowerCase();
        return deepMaleHints.some((h) => lower.includes(h));
      });
      const nonFemale = ruVoices.find((v) => {
        const lower = v.name.toLowerCase();
        return !femaleHints.some((h) => lower.includes(h));
      });
      this.cachedRuVoice = deepMale ?? nonFemale ?? ruVoices[0];
      return this.cachedRuVoice;
    } catch {
      return null;
    }
  }

  public unlockSpeech(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (!this.voicesListenerBound && typeof synth.addEventListener === 'function') {
        this.voicesListenerBound = true;
        synth.addEventListener('voiceschanged', () => {
          this.resolveRuVoice();
        });
      }
      this.resolveRuVoice();
      if (synth.paused) synth.resume();
      if (!this.speechUnlocked) {
        this.speechUnlocked = true;
        // Silent short utterance warms up Android WebView / iOS Safari TTS engine inside user gesture
        const warm = new SpeechSynthesisUtterance('');
        warm.volume = 0;
        synth.speak(warm);
      }
    } catch {
      // ignore unsupported TTS environments
    }
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-ish noise feels much warmer and more natural in headphones than raw white noise
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.14) * 1.6));
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private ensureBeds(ctx: AudioContext): void {
    if (!this.windNode || !this.windFilter || !this.windGain) {
      const buf = this.ensureNoiseBuffer(ctx);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 320;
      flt.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.windNode = src;
      this.windFilter = flt;
      this.windGain = gain;
    }

    if (!this.whisperNode || !this.whisperFilter || !this.whisperGain) {
      const buf = this.ensureNoiseBuffer(ctx);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1040;
      flt.Q.value = 2.4;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(flt);
      flt.connect(gain);
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = 0;
        gain.connect(panner);
        panner.connect(ctx.destination);
        this.whisperPanner = panner;
      } else {
        gain.connect(ctx.destination);
      }
      src.start();

      this.whisperNode = src;
      this.whisperFilter = flt;
      this.whisperGain = gain;
    }

    if (!this.rainNode || !this.rainFilter || !this.rainGain) {
      const buf = this.ensureNoiseBuffer(ctx);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const flt = ctx.createBiquadFilter();
      flt.type = 'highpass';
      flt.frequency.value = 1450;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.rainNode = src;
      this.rainFilter = flt;
      this.rainGain = gain;
    }
  }

  private connectPanned(ctx: AudioContext, node: AudioNode, pan: number): void {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(ctx.destination);
    } else {
      node.connect(ctx.destination);
    }
  }

  public stop(): void {
    this.active = false;
    if (this.windNode) {
      try {
        this.windNode.stop();
        this.windNode.disconnect();
      } catch {
        // ignore
      }
      this.windNode = null;
      this.windFilter = null;
      this.windGain = null;
    }
    if (this.whisperNode) {
      try {
        this.whisperNode.stop();
        this.whisperNode.disconnect();
      } catch {
        // ignore
      }
      this.whisperNode = null;
      this.whisperFilter = null;
      this.whisperGain = null;
      this.whisperPanner = null;
    }
    if (this.rainNode) {
      try {
        this.rainNode.stop();
        this.rainNode.disconnect();
      } catch {
        // ignore
      }
      this.rainNode = null;
      this.rainFilter = null;
      this.rainGain = null;
    }
  }

  public update(
    ctx: AudioContext,
    enabled: boolean,
    season: Season,
    timeOfDay: TimeOfDay,
    condition: WeatherCondition,
    windSpeedMs: number,
    isOutdoorFishing: boolean,
    voiceEnabled: boolean,
  ): void {
    if (!enabled) {
      this.stop();
      return;
    }
    this.active = true;
    this.ensureBeds(ctx);

    const now = ctx.currentTime;
    const perfNow = performance.now();
    const gust = 0.72 + 0.28 * Math.sin(now * 0.43) + 0.14 * Math.sin(now * 1.13);
    const windNorm = Math.max(0.08, Math.min(1.0, windSpeedMs / 10));

    // Wind ambience bed tuned to season (winter breeze whistles higher through bare trees)
    if (this.windFilter && this.windGain) {
      const baseFreq =
        season === 'winter'
          ? 520 + windNorm * 320
          : season === 'autumn'
            ? 390 + windNorm * 240
            : 270 + windNorm * 180;
      const windVol = (isOutdoorFishing ? 0.036 : 0.018) * (0.35 + windNorm * 0.85) * gust;
      this.windFilter.frequency.setTargetAtTime(baseFreq, now, 0.35);
      this.windFilter.Q.setTargetAtTime(season === 'winter' ? 1.55 : 0.65, now, 0.35);
      this.windGain.gain.setTargetAtTime(windVol, now, 0.25);
    }

    const profile = computeAmbienceProfile(season, timeOfDay, condition, windSpeedMs, isOutdoorFishing);

    // Whispering wind bed gently drifting through reeds and forest canopy
    if (this.whisperFilter && this.whisperGain) {
      const breath = 0.52 + 0.38 * Math.sin(now * 0.27 + 1.1) + 0.22 * Math.sin(now * 0.67);
      const driftFreq = profile.whisperFreqHz * (0.86 + 0.24 * Math.sin(now * 0.19));
      this.whisperFilter.frequency.setTargetAtTime(driftFreq, now, 0.45);
      this.whisperGain.gain.setTargetAtTime(Math.max(0.0002, profile.whisperGain * breath), now, 0.38);
      if (this.whisperPanner) {
        this.whisperPanner.pan.setTargetAtTime(Math.sin(now * 0.14) * 0.58, now, 0.6);
      }
    }

    // Rain / storm bed
    if (this.rainGain && this.rainFilter) {
      const isRain = condition === 'rain';
      const isStorm = condition === 'storm';
      const targetRain = isStorm ? 0.085 : isRain ? 0.048 : 0.0001;
      this.rainFilter.frequency.setTargetAtTime(isStorm ? 1150 : 1650, now, 0.4);
      this.rainGain.gain.setTargetAtTime(targetRain * (isOutdoorFishing ? 1 : 0.55), now, 0.3);
    }

    if (!isOutdoorFishing) return;

    const isNight = timeOfDay === 'night';
    const isTwilight = timeOfDay === 'dawn' || timeOfDay === 'dusk';

    // Gentle shoreline water lap (absent on frozen winter lakes — replaced by ice creak)
    if (season !== 'winter' && perfNow - this.lastWaveMs > 3200 + Math.random() * 2400) {
      this.lastWaveMs = perfNow;
      this.playWaveLap(ctx, 0.016 + windNorm * 0.014, (Math.random() - 0.5) * 1.4);
    }

    // Soft stereo wind-whisper gusts brushing past reeds and pines
    if (perfNow - this.lastWhisperSwellMs > 6200 + Math.random() * 5200) {
      this.lastWhisperSwellMs = perfNow;
      const pan = (Math.random() - 0.5) * 1.5;
      this.playWindWhisper(ctx, pan, profile.whisperFreqHz, 0.014 + windNorm * 0.02);
    }

    // Ambient fish splashes in open water (surface dimples, tail slaps, predator boils)
    if (
      season !== 'winter' &&
      perfNow - this.lastSplashMs > profile.fishSplashIntervalMs + Math.random() * 5600
    ) {
      this.lastSplashMs = perfNow;
      const pan = (Math.random() - 0.5) * 1.7;
      const roll = Math.random();
      const size: FishSplashSize =
        roll < 0.18 && (isNight || isTwilight)
          ? 'heavy'
          : roll < 0.62
            ? 'medium'
            : 'small';
      this.playFishSplash(ctx, size, pan);
    }

    // Distant rolling thunder during storms
    if (condition === 'storm' && perfNow - this.lastThunderMs > 9500 + Math.random() * 9000) {
      this.lastThunderMs = perfNow;
      this.playDistantThunder(ctx);
    }

    // Night crickets / cicadas in spring & summer
    if (
      (isNight || isTwilight) &&
      (season === 'summer' || season === 'spring') &&
      condition !== 'storm' &&
      perfNow - this.lastCricketMs > 950 + Math.random() * 650
    ) {
      this.lastCricketMs = perfNow;
      this.playCricketChirp(ctx, isNight ? 0.02 : 0.01, (Math.random() - 0.5) * 1.6);
    }

    // Layered night forest atmosphere: leaf rustles, nightjar tremolo, distant twig snaps
    if (perfNow - this.lastForestMs > profile.forestEventIntervalMs + Math.random() * 4800) {
      this.lastForestMs = perfNow;
      const side = Math.random() < 0.5 ? -1 : 1;
      const pan = side * (0.45 + Math.random() * 0.45);
      const r = Math.random();
      if (profile.nightForestActive && condition !== 'storm') {
        if (r < 0.42) {
          this.playForestRustle(ctx, pan, isNight ? 0.022 : 0.015);
        } else if (r < 0.72 && (season === 'spring' || season === 'summer') && isNight) {
          this.playNightjarCall(ctx, pan);
        } else if (r < 0.88) {
          this.playTwigSnap(ctx, pan);
        } else {
          this.playOwlHoot(ctx, pan);
        }
      } else if (season !== 'winter' && r < 0.55) {
        this.playForestRustle(ctx, pan, 0.014);
      }
    }

    // Seasonal & time-of-day wildlife sound events
    const eventInterval = season === 'winter' ? 7800 : isNight ? 8800 : 4200;
    if (perfNow - this.lastEventMs > eventInterval + Math.random() * 3400) {
      this.lastEventMs = perfNow;
      const pan = (Math.random() - 0.5) * 1.65;
      if (season === 'winter') {
        this.playIceCreak(ctx, pan);
      } else if (isNight) {
        if (Math.random() < 0.52) this.playOwlHoot(ctx, pan);
        else if (season === 'summer' || season === 'spring') this.playFrogCroak(ctx, pan);
      } else if (season === 'autumn') {
        if (Math.random() < 0.48) this.playCrowCaw(ctx, pan);
        else this.playBirdChirp(ctx, pan, 0.8);
      } else if (condition !== 'storm') {
        this.playBirdChirp(ctx, pan, season === 'spring' ? 1.15 : 0.95);
      }
    }

    // Periodic ambient Russian angler cough / sigh / relaxing remark (rare, natural)
    if (
      voiceEnabled &&
      perfNow - this.lastIdlePhraseMs > 38000 + Math.random() * 28000 &&
      this.active
    ) {
      this.lastIdlePhraseMs = perfNow;
      if (Math.random() < 0.38) {
        this.playAnglerCue(ctx, 'cough', true);
      } else {
        this.playAnglerCue(ctx, 'idle', true);
      }
    }
  }

  private playWaveLap(ctx: AudioContext, vol: number, pan: number): void {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(340, now);
    flt.frequency.linearRampToValueAtTime(620, now + 0.55);
    flt.frequency.exponentialRampToValueAtTime(210, now + 1.9);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 2.0);
    src.connect(flt);
    flt.connect(gain);
    this.connectPanned(ctx, gain, pan);
    src.start(now);
    src.stop(now + 2.1);
  }

  private playWindWhisper(ctx: AudioContext, pan: number, baseFreq: number, vol: number): void {
    const now = ctx.currentTime;
    const dur = 2.6 + Math.random() * 2.1;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 2.8 + Math.random() * 1.2;
    flt.frequency.setValueAtTime(baseFreq * 0.72, now);
    flt.frequency.linearRampToValueAtTime(baseFreq * 1.38, now + dur * 0.45);
    flt.frequency.exponentialRampToValueAtTime(baseFreq * 0.66, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0004, now);
    gain.gain.linearRampToValueAtTime(vol, now + dur * 0.36);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + dur);

    src.connect(flt);
    flt.connect(gain);
    this.connectPanned(ctx, gain, pan);
    src.start(now);
    src.stop(now + dur + 0.08);
  }

  private playForestRustle(ctx: AudioContext, pan: number, vol: number): void {
    const now = ctx.currentTime;
    const puffs = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < puffs; i++) {
      const t = now + i * (0.28 + Math.random() * 0.18);
      const dur = 0.55 + Math.random() * 0.45;
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1650 + Math.random() * 900, t);
      flt.frequency.exponentialRampToValueAtTime(980 + Math.random() * 400, t + dur);
      flt.Q.value = 1.1;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0003, t);
      gain.gain.linearRampToValueAtTime(vol * (0.75 + Math.random() * 0.4), t + dur * 0.32);
      gain.gain.exponentialRampToValueAtTime(0.0003, t + dur);
      src.connect(flt);
      flt.connect(gain);
      this.connectPanned(ctx, gain, pan + (Math.random() - 0.5) * 0.18);
      src.start(t);
      src.stop(t + dur + 0.05);
    }
  }

  private playNightjarCall(ctx: AudioContext, pan: number): void {
    // Distant nocturnal nightjar (козодой) soft pulsing forest trill
    const now = ctx.currentTime;
    const pulses = 10 + Math.floor(Math.random() * 6);
    const baseHz = 960 + Math.random() * 140;
    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.072;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const pitchShift = 1 + (i % 2 === 0 ? 0.025 : -0.025);
      osc.frequency.setValueAtTime(baseHz * pitchShift, t);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 0.94, t + 0.055);
      const env = Math.sin((i / pulses) * Math.PI);
      gain.gain.setValueAtTime(0.0002, t);
      gain.gain.linearRampToValueAtTime(0.011 * (0.35 + env * 0.65), t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0002, t + 0.06);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(t);
      osc.stop(t + 0.065);
    }
  }

  private playTwigSnap(ctx: AudioContext, pan: number): void {
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.045);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 3.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1450 + Math.random() * 800, now);
    flt.Q.value = 2.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.024, now);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.042);
    src.connect(flt);
    flt.connect(gain);
    this.connectPanned(ctx, gain, pan);
    src.start(now);
  }

  public playFishSplash(ctx: AudioContext, size: FishSplashSize = 'medium', pan = 0): void {
    const now = ctx.currentTime;
    const scale = size === 'heavy' ? 1.0 : size === 'medium' ? 0.68 : 0.45;

    // 1. Crisp upward water-cavity bubble pop (Minnaert bubble resonance rises in pitch — never a low descending buzz)
    const bubbleStart = size === 'heavy' ? 280 : size === 'medium' ? 420 : 620;
    const bubbleEnd = size === 'heavy' ? 620 : size === 'medium' ? 920 : 1240;
    const bubbleDur = size === 'heavy' ? 0.085 : size === 'medium' ? 0.068 : 0.052;
    const plop = ctx.createOscillator();
    const pGain = ctx.createGain();
    plop.type = 'sine';
    plop.frequency.setValueAtTime(bubbleStart, now);
    plop.frequency.exponentialRampToValueAtTime(bubbleEnd, now + bubbleDur);
    pGain.gain.setValueAtTime(0.0004, now);
    pGain.gain.linearRampToValueAtTime(0.032 * scale, now + 0.01);
    pGain.gain.exponentialRampToValueAtTime(0.0004, now + bubbleDur + 0.015);
    plop.connect(pGain);
    this.connectPanned(ctx, pGain, pan);
    plop.start(now);
    plop.stop(now + bubbleDur + 0.025);

    // 2. Layered surface shimmer & delicate spray noise (high-passed so it sounds like water, not wind or bass)
    const sprayDur = size === 'heavy' ? 0.44 : size === 'medium' ? 0.28 : 0.16;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(size === 'heavy' ? 900 : 1300, now);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(size === 'heavy' ? 1850 : size === 'medium' ? 2400 : 3000, now);
    bp.frequency.exponentialRampToValueAtTime(size === 'heavy' ? 1050 : 1450, now + sprayDur);
    bp.Q.value = 1.1;
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0004, now);
    sGain.gain.linearRampToValueAtTime(0.052 * scale, now + 0.022);
    sGain.gain.exponentialRampToValueAtTime(0.0004, now + sprayDur);
    src.connect(hp);
    hp.connect(bp);
    bp.connect(sGain);
    this.connectPanned(ctx, sGain, pan);
    src.start(now);
    src.stop(now + sprayDur + 0.04);

    // 3. Soft expanding water ring droplets
    const droplets = size === 'heavy' ? 4 : size === 'medium' ? 2 : 1;
    for (let i = 0; i < droplets; i++) {
      const dt = now + 0.09 + i * 0.075 + Math.random() * 0.045;
      const drop = ctx.createOscillator();
      const dGain = ctx.createGain();
      drop.type = 'sine';
      const f0 = 560 + Math.random() * 440;
      drop.frequency.setValueAtTime(f0, dt);
      drop.frequency.exponentialRampToValueAtTime(f0 * 1.55, dt + 0.042);
      dGain.gain.setValueAtTime(0.0003, dt);
      dGain.gain.linearRampToValueAtTime(0.015 * scale, dt + 0.006);
      dGain.gain.exponentialRampToValueAtTime(0.0003, dt + 0.055);
      drop.connect(dGain);
      this.connectPanned(ctx, dGain, pan + (Math.random() - 0.5) * 0.18);
      drop.start(dt);
      drop.stop(dt + 0.065);
    }
  }

  private playBirdChirp(ctx: AudioContext, pan: number, rate: number): void {
    const now = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = (2400 + Math.random() * 1400) * rate;
    for (let i = 0; i < notes; i++) {
      const t = now + i * (0.095 + Math.random() * 0.045);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const f0 = base * (0.9 + Math.random() * 0.35);
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * (1.18 + Math.random() * 0.25), t + 0.045);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, t + 0.09);
      gain.gain.setValueAtTime(0.0004, t);
      gain.gain.linearRampToValueAtTime(0.022 + Math.random() * 0.012, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0004, t + 0.095);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(t);
      osc.stop(t + 0.11);
    }
  }

  private playCricketChirp(ctx: AudioContext, vol: number, pan: number): void {
    const now = ctx.currentTime;
    const pulses = 3 + Math.floor(Math.random() * 2);
    const freq = 4100 + Math.random() * 650;
    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0003, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0003, t + 0.042);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(t);
      osc.stop(t + 0.048);
    }
  }

  private playOwlHoot(ctx: AudioContext, pan: number): void {
    const now = ctx.currentTime;
    [0, 0.58].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const f = idx === 0 ? 390 : 340;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.9, t + 0.36);
      gain.gain.setValueAtTime(0.0004, t);
      gain.gain.linearRampToValueAtTime(0.026, t + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0004, t + 0.42);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  private playFrogCroak(ctx: AudioContext, pan: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
    osc.frequency.linearRampToValueAtTime(92, now + 0.24);
    flt.type = 'bandpass';
    flt.frequency.value = 310;
    flt.Q.value = 3.5;
    gain.gain.setValueAtTime(0.0004, now);
    gain.gain.linearRampToValueAtTime(0.024, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.28);
    osc.connect(flt);
    flt.connect(gain);
    this.connectPanned(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private playCrowCaw(ctx: AudioContext, pan: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.linearRampToValueAtTime(510, now + 0.26);
    flt.type = 'bandpass';
    flt.frequency.value = 1180;
    flt.Q.value = 2.6;
    gain.gain.setValueAtTime(0.0004, now);
    gain.gain.linearRampToValueAtTime(0.016, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.28);
    osc.connect(flt);
    flt.connect(gain);
    this.connectPanned(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private playIceCreak(ctx: AudioContext, pan: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const startHz = 280 + Math.random() * 240;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.42, now + 0.55);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.022, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.58);
    osc.connect(gain);
    this.connectPanned(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  private playDistantThunder(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(140, now);
    flt.frequency.exponentialRampToValueAtTime(48, now + 2.6);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 2.9);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 3.0);
  }

  public playFootstep(ctx: AudioContext, surface: FootstepSurface, speedNorm = 0.7): void {
    const now = ctx.currentTime;
    const v = 0.6 + Math.min(1, Math.max(0.2, speedNorm)) * 0.45;
    const len = Math.floor(ctx.sampleRate * (surface === 'snow' ? 0.16 : 0.095));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = surface === 'snow'
        ? Math.sin(t * Math.PI) * (0.65 + 0.35 * Math.sin(i * 0.18))
        : Math.pow(1 - t, 1.9);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const flt = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (surface === 'snow') {
      // Crisp crunch of packed winter snow + subtle high-freq squeak
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1850 + Math.random() * 900, now);
      flt.Q.value = 1.65;
      gain.gain.setValueAtTime(0.068 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      const squeak = ctx.createOscillator();
      const sGain = ctx.createGain();
      squeak.type = 'sine';
      squeak.frequency.setValueAtTime(2700 + Math.random() * 600, now);
      squeak.frequency.exponentialRampToValueAtTime(2150, now + 0.08);
      sGain.gain.setValueAtTime(0.009 * v, now);
      sGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.09);
      squeak.connect(sGain);
      sGain.connect(ctx.destination);
      squeak.start(now);
      squeak.stop(now + 0.1);
    } else if (surface === 'wood') {
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(480 + Math.random() * 140, now);
      gain.gain.setValueAtTime(0.05 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      const knock = ctx.createOscillator();
      const kGain = ctx.createGain();
      knock.type = 'triangle';
      knock.frequency.setValueAtTime(125 + Math.random() * 26, now);
      knock.frequency.exponentialRampToValueAtTime(58, now + 0.06);
      kGain.gain.setValueAtTime(0.055 * v, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      knock.connect(kGain);
      kGain.connect(ctx.destination);
      knock.start(now);
      knock.stop(now + 0.072);
    } else if (surface === 'ice') {
      flt.type = 'highpass';
      flt.frequency.setValueAtTime(2400 + Math.random() * 500, now);
      gain.gain.setValueAtTime(0.036 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    } else if (surface === 'gravel') {
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1350 + Math.random() * 500, now);
      flt.Q.value = 1.2;
      gain.gain.setValueAtTime(0.05 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    } else {
      // Soft grass rustle + quiet turf thud
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(760 + Math.random() * 260, now);
      flt.Q.value = 0.85;
      gain.gain.setValueAtTime(0.044 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    }

    noise.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playAnglerCue(
    ctx: AudioContext | null,
    kind: AnglerCueKind,
    voiceEnabled: boolean,
    context?: AnglerCueContext,
  ): string | null {
    if (!voiceEnabled) return null;
    const perfNow = performance.now();
    const isAmbient = kind === 'idle' || kind === 'cough';
    const isPriority =
      kind === 'catch' ||
      kind === 'trophy' ||
      kind === 'escaped' ||
      kind === 'missed' ||
      kind === 'snap' ||
      kind === 'crayfish';

    if (isAmbient) {
      if (
        (this.lastAmbientVoiceMs > 0 && perfNow - this.lastAmbientVoiceMs < 14000) ||
        (this.lastVoiceMs > 0 && perfNow - this.lastVoiceMs < 6000)
      ) {
        return null;
      }
      this.lastAmbientVoiceMs = perfNow;
    } else if (isPriority) {
      const sameLast = this.lastCueByKind[kind] ?? 0;
      if (sameLast > 0 && perfNow - sameLast < 900) return null;
    } else {
      const minCooldown = kind === 'bite' ? 1800 : 4500;
      const sameLast = this.lastCueByKind[kind] ?? 0;
      if (sameLast > 0 && perfNow - sameLast < minCooldown) return null;
    }

    this.lastCueByKind[kind] = perfNow;
    this.lastVoiceMs = perfNow;

    // Procedural deep raspy chest grunt / cough / sigh / cheer so audio feels gruff even without TTS voices
    if (ctx) {
      const now = ctx.currentTime;
      if (kind === 'cough') {
        [0, 0.16].forEach((off) => {
          const t = now + off;
          const src = ctx.createBufferSource();
          src.buffer = this.ensureNoiseBuffer(ctx);
          const flt = ctx.createBiquadFilter();
          flt.type = 'bandpass';
          flt.frequency.setValueAtTime(280, t);
          flt.Q.value = 2.4;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0005, t);
          gain.gain.linearRampToValueAtTime(0.072, t + 0.022);
          gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.13);
          src.connect(flt);
          flt.connect(gain);
          gain.connect(ctx.destination);
          src.start(t);
          src.stop(t + 0.14);
        });
      } else if (kind === 'exert' || kind === 'missed' || kind === 'escaped' || kind === 'snap') {
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const startHz = kind === 'snap' ? 112 : kind === 'escaped' ? 96 : 84;
        const endHz = kind === 'escaped' ? 52 : 58;
        const dur = kind === 'escaped' ? 0.36 : 0.28;
        osc.frequency.setValueAtTime(startHz, now);
        osc.frequency.exponentialRampToValueAtTime(endHz, now + dur);
        flt.type = 'bandpass';
        flt.frequency.value = kind === 'exert' ? 270 : kind === 'escaped' ? 350 : 320;
        flt.Q.value = 2.2;
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.linearRampToValueAtTime(kind === 'snap' ? 0.125 : 0.095, now + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
        osc.connect(flt);
        flt.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);

        // Throat rasp noise layer for gravelly texture
        const rasp = ctx.createBufferSource();
        rasp.buffer = this.ensureNoiseBuffer(ctx);
        const rFlt = ctx.createBiquadFilter();
        rFlt.type = 'bandpass';
        rFlt.frequency.setValueAtTime(kind === 'snap' ? 680 : 520, now);
        rFlt.Q.value = 3.2;
        const rGain = ctx.createGain();
        rGain.gain.setValueAtTime(0.0004, now);
        rGain.gain.linearRampToValueAtTime(0.038, now + 0.03);
        rGain.gain.exponentialRampToValueAtTime(0.0004, now + dur * 0.9);
        rasp.connect(rFlt);
        rFlt.connect(rGain);
        rGain.connect(ctx.destination);
        rasp.start(now);
        rasp.stop(now + dur);
      } else if (kind === 'bite' || kind === 'catch' || kind === 'trophy' || kind === 'crayfish') {
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const startHz = kind === 'bite' ? 92 : kind === 'trophy' ? 98 : 88;
        const endHz = kind === 'bite' ? 128 : kind === 'trophy' ? 152 : 122;
        const dur = kind === 'trophy' ? 0.34 : 0.22;
        osc.frequency.setValueAtTime(startHz, now);
        osc.frequency.exponentialRampToValueAtTime(endHz, now + dur);
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(kind === 'trophy' ? 430 : 360, now);
        flt.Q.value = 2.5;
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.linearRampToValueAtTime(kind === 'trophy' ? 0.11 : 0.088, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
        osc.connect(flt);
        flt.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);

        const rasp = ctx.createBufferSource();
        rasp.buffer = this.ensureNoiseBuffer(ctx);
        const rFlt = ctx.createBiquadFilter();
        rFlt.type = 'bandpass';
        rFlt.frequency.setValueAtTime(480, now);
        rFlt.Q.value = 3.0;
        const rGain = ctx.createGain();
        rGain.gain.setValueAtTime(0.0004, now);
        rGain.gain.linearRampToValueAtTime(0.032, now + 0.022);
        rGain.gain.exponentialRampToValueAtTime(0.0004, now + dur * 0.85);
        rasp.connect(rFlt);
        rFlt.connect(rGain);
        rGain.connect(ctx.destination);
        rasp.start(now);
        rasp.stop(now + dur);
      }
    }

    // Avoid immediate back-to-back duplicate phrases in the same category
    const prevPhrase = this.lastPhraseByKind[kind];
    let phrase = buildAnglerPhrase(kind, context);
    for (let attempt = 0; attempt < 4 && phrase === prevPhrase; attempt++) {
      phrase = buildAnglerPhrase(kind, context);
    }
    this.lastPhraseByKind[kind] = phrase;
    this.onPhraseCallback?.(phrase, kind);

    if (typeof window !== 'undefined') {
      const voiceCfg = getAnglerVoiceSettings(kind);
      const shouldInterrupt = isPriority || kind === 'bite';
      const nativeTts = (
        window as unknown as {
          AndroidNativeTTS?: {
            speak?: (text: string, pitch: number, rate: number, volume: number, interrupt: boolean) => void;
          };
        }
      ).AndroidNativeTTS;

      // Primary path for Android Capacitor APK: native android.speech.tts.TextToSpeech bridge
      if (nativeTts && typeof nativeTts.speak === 'function') {
        try {
          nativeTts.speak(phrase, voiceCfg.pitch, voiceCfg.rate, voiceCfg.volume, shouldInterrupt);
          return phrase;
        } catch {
          // Fall through to web speechSynthesis if bridge throws
        }
      }

      if ('speechSynthesis' in window) {
        try {
          const synth = window.speechSynthesis;
          if (synth.paused) synth.resume();
          if (!shouldInterrupt && (synth.speaking || synth.pending)) {
            return phrase;
          }
          if (this.speakTimerId !== null) {
            window.clearTimeout(this.speakTimerId);
            this.speakTimerId = null;
          }
          const needCancel = shouldInterrupt && (synth.speaking || synth.pending);
          if (needCancel) {
            synth.cancel();
          }
          const launchUtterance = () => {
            this.speakTimerId = null;
            try {
              if (synth.paused) synth.resume();
              const utter = new SpeechSynthesisUtterance(phrase);
              utter.lang = 'ru-RU';
              utter.rate = voiceCfg.rate;
              utter.pitch = voiceCfg.pitch;
              utter.volume = voiceCfg.volume;
              const ruVoice = this.resolveRuVoice();
              if (ruVoice) utter.voice = ruVoice;
              // Retain ref until finished so Chromium/Android WebView won't GC mid-utterance
              this.activeUtterance = utter;
              utter.onend = () => {
                if (this.activeUtterance === utter) this.activeUtterance = null;
              };
              utter.onerror = () => {
                if (this.activeUtterance === utter) this.activeUtterance = null;
              };
              synth.speak(utter);
            } catch {
              // ignore TTS launch failure
            }
          };
          // Defer speak after cancel so Chromium/Android WebView does not silently drop the new utterance
          if (needCancel) {
            this.speakTimerId = window.setTimeout(launchUtterance, 75);
          } else {
            launchUtterance();
          }
        } catch {
          // ignore speech synthesis restrictions
        }
      }
    }
    return phrase;
  }
}
