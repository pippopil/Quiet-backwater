import type { Season, TimeOfDay, WeatherCondition } from './types';

export type FootstepSurface = 'grass' | 'snow' | 'wood' | 'gravel' | 'ice';
export type AnglerCueKind = 'idle' | 'cough' | 'exert' | 'missed' | 'snap' | 'trophy' | 'catch';

export const ANGLER_PHRASES: Record<AnglerCueKind, string[]> = {
  idle: [
    'Эх, красота-то какая…',
    'Ну что, рыбка, клюнешь сегодня?',
    'Тихо-то как… душа отдыхает.',
    'Надо бы чайку попить потом.',
    'Хорошо у воды, никуда спешить не надо.',
  ],
  cough: [
    'Кхм… сыро сегодня у берега.',
    'Эх, прохладно тянет с воды.',
    'Кхм-кхм… аж в горле першит.',
  ],
  exert: [
    'Ух, тяжёлый пошёл!',
    'Ого, давит ко дну! Держись!',
    'Ну-ка, иди сюда, милый!',
    'Эх, спина не железная, но вытащим!',
  ],
  missed: [
    'Эх, чёрт возьми, сорвалась!',
    'Ёлки-палки, рано подсёк!',
    'Ну блин, прямо из-под носа ушла!',
    'Тьфу ты, опять мимо!',
  ],
  snap: [
    'Да твою ж дивизию! Леска лопнула!',
    'Эх, проклятье! Такой экземпляр ушёл!',
    'Чёрт, надо снасть покрепче ставить!',
  ],
  trophy: [
    'Ай да красавец! Вот это трофей!',
    'Ого-го! Мужики не поверят!',
    'Вот это да! За таким и ехали!',
  ],
  catch: [
    'Есть! Хороший экземпляр!',
    'Ага, попалась родимая!',
    'Неплохо, в садок пойдёт!',
  ],
};

export function pickAnglerPhrase(kind: AnglerCueKind, rng: () => number = Math.random): string {
  const list = ANGLER_PHRASES[kind];
  return list[Math.floor(rng() * list.length) % list.length];
}

export class NatureAmbienceController {
  private windNode: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private rainNode: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private lastEventMs = 0;
  private lastCricketMs = 0;
  private lastWaveMs = 0;
  private lastThunderMs = 0;
  private lastVoiceMs = 0;
  private lastIdlePhraseMs = 0;
  private active = false;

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
      this.playCricketChirp(ctx, isNight ? 0.018 : 0.009, (Math.random() - 0.5) * 1.6);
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

  public playAnglerCue(ctx: AudioContext, kind: AnglerCueKind, voiceEnabled: boolean): string | null {
    if (!voiceEnabled) return null;
    const perfNow = performance.now();
    const minCooldown = kind === 'snap' || kind === 'trophy' ? 3500 : kind === 'missed' ? 4800 : 12000;
    if (perfNow - this.lastVoiceMs < minCooldown) return null;
    this.lastVoiceMs = perfNow;

    const now = ctx.currentTime;
    // Procedural warm chest grunt / cough / chuckle so audio works even without browser TTS voices
    if (kind === 'cough') {
      [0, 0.14].forEach((off) => {
        const t = now + off;
        const src = ctx.createBufferSource();
        src.buffer = this.ensureNoiseBuffer(ctx);
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(420, t);
        flt.Q.value = 2.8;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0005, t);
        gain.gain.linearRampToValueAtTime(0.045, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.11);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(ctx.destination);
        src.start(t);
        src.stop(t + 0.12);
      });
    } else if (kind === 'exert' || kind === 'missed' || kind === 'snap') {
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const startHz = kind === 'snap' ? 148 : 112;
      osc.frequency.setValueAtTime(startHz, now);
      osc.frequency.exponentialRampToValueAtTime(76, now + 0.22);
      flt.type = 'bandpass';
      flt.frequency.value = kind === 'exert' ? 380 : 490;
      flt.Q.value = 2.2;
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.25);
      osc.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    }

    const phrase = pickAnglerPhrase(kind);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        if (!synth.speaking) {
          const utter = new SpeechSynthesisUtterance(phrase);
          utter.lang = 'ru-RU';
          utter.rate = kind === 'snap' || kind === 'exert' ? 1.08 : 0.96;
          utter.pitch = 0.84;
          utter.volume = 0.42;
          const ruVoice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('ru'));
          if (ruVoice) utter.voice = ruVoice;
          synth.speak(utter);
        }
      } catch {
        // ignore speech synthesis restrictions
      }
    }
    return phrase;
  }
}
