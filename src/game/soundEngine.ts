import type { Season, TerrainType, TimeOfDay, VehicleClass, WeatherCondition } from './types';
import {
  NatureAmbienceController,
  type AnglerCueContext,
  type AnglerCueKind,
  type FishSplashSize,
  type FootstepSurface,
} from './audioAmbience';

export type { AnglerCueContext, AnglerCueKind, FishSplashSize };

export interface EngineAudioTelemetry {
  terrain?: TerrainType;
  bogLevel?: number;
  isStuck?: boolean;
  isWinter?: boolean;
  throttle?: number;
}

class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private voiceEnabled = true;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private roadNoiseNode: AudioBufferSourceNode | null = null;
  private roadNoiseFilter: BiquadFilterNode | null = null;
  private roadNoiseGain: GainNode | null = null;
  private lastReelClickMs = 0;
  private reelClickBuffer: AudioBuffer | null = null;
  private ambience = new NatureAmbienceController();

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopEngine();
      this.ambience.stop();
    }
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (enabled) {
      this.ambience.unlockSpeech();
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public unlockVoice(): void {
    if (!this.muted && this.voiceEnabled) {
      this.ambience.unlockSpeech();
    }
  }

  public setOnAnglerPhrase(cb: ((phrase: string, kind: AnglerCueKind) => void) | null): void {
    this.ambience.setOnPhrase(cb);
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public updateAmbience(
    active: boolean,
    season: Season,
    timeOfDay: TimeOfDay,
    condition: WeatherCondition,
    windSpeedMs: number,
    isOutdoorFishing: boolean,
  ): void {
    if (!active || this.muted) {
      this.ambience.stop();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ambience.update(
      ctx,
      true,
      season,
      timeOfDay,
      condition,
      windSpeedMs,
      isOutdoorFishing,
      this.voiceEnabled,
    );
  }

  public playFootstep(surface: FootstepSurface, speedNorm = 0.7): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ambience.playFootstep(ctx, surface, speedNorm);
  }

  public playFishSplash(size: FishSplashSize = 'medium', pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ambience.playFishSplash(ctx, size, pan);
  }

  public playAnglerCue(kind: AnglerCueKind, context?: AnglerCueContext): string | null {
    if (this.muted || !this.voiceEnabled) return null;
    const ctx = this.ensureContext();
    return this.ambience.playAnglerCue(ctx, kind, true, context);
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public playCast(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1950, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(640, now + 0.27);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  private connectToOutput(ctx: AudioContext, node: AudioNode, pan = 0): void {
    if (Math.abs(pan) > 0.02 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(ctx.destination);
      return;
    }
    node.connect(ctx.destination);
  }

  public playPlop(pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.16);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    this.connectToOutput(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playBiteBell(pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1320, 1760].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.18, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.24);
      osc.connect(gain);
      this.connectToOutput(ctx, gain, pan);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.25);
    });
  }

  public playFeederBell(pan = 0.55): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Authentic clip-on twin brass feeder bell («колокольчик») jingle
    const strikes = [0, 0.075, 0.16, 0.245, 0.34];
    strikes.forEach((offset, idx) => {
      const t = now + offset;
      const amp = idx === 0 || idx === 3 ? 0.14 : 0.095;
      [2520, 3260, 4420].forEach((freq, partial) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = partial === 0 ? 'sine' : 'triangle';
        const detune = (Math.random() - 0.5) * 40;
        osc.frequency.setValueAtTime(freq + detune, t);
        const pAmp = amp * (partial === 0 ? 1 : partial === 1 ? 0.5 : 0.25);
        const decay = partial === 0 ? 0.32 : 0.2;
        gain.gain.setValueAtTime(0.0004, t);
        gain.gain.linearRampToValueAtTime(pAmp, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0004, t + decay);
        osc.connect(gain);
        this.connectToOutput(ctx, gain, pan);
        osc.start(t);
        osc.stop(t + decay + 0.02);
      });
    });
  }

  private getReelClickBuffer(ctx: AudioContext): AudioBuffer {
    if (this.reelClickBuffer && this.reelClickBuffer.sampleRate === ctx.sampleRate) {
      return this.reelClickBuffer;
    }
    const len = Math.max(64, Math.floor(ctx.sampleRate * 0.016));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.6);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    this.reelClickBuffer = buf;
    return buf;
  }

  public playReelTick(tension: number, isFighting = false): void {
    const clampedT = Math.max(0, Math.min(100, tension));
    const perfNow = performance.now();
    // Gentle spacing: unhurried greased bearing turn when retrieving, crisper clutch pawl ticks under fish load
    const interval = isFighting
      ? Math.max(85, 195 - clampedT * 0.95)
      : Math.max(135, 175 - clampedT * 0.5);
    if (perfNow - this.lastReelClickMs < interval) return;
    this.lastReelClickMs = perfNow;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Soft dampened mechanical gear/pawl transient (zero harsh square-wave buzz)
    const noise = ctx.createBufferSource();
    noise.buffer = this.getReelClickBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(
      isFighting ? 1150 + clampedT * 6.5 : 880 + (Math.random() - 0.5) * 90,
      now,
    );
    bp.Q.value = isFighting ? 3.2 : 2.2;
    const nGain = ctx.createGain();
    const clickVol = isFighting ? 0.018 + clampedT * 0.00018 : 0.014;
    nGain.gain.setValueAtTime(clickVol, now);
    nGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.015);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    // 2. Warm low-mid rotor thump / soft clutch ping (sine/triangle, low volume)
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = isFighting && clampedT >= 52 ? 'triangle' : 'sine';
    const baseHz = isFighting
      ? 290 + clampedT * 2.2 + (Math.random() - 0.5) * 28
      : 195 + (Math.random() - 0.5) * 18;
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.68, now + 0.022);
    oGain.gain.setValueAtTime(isFighting ? 0.024 : 0.015, now);
    oGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.024);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  public playSplash(pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.34);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    noise.connect(filter);
    filter.connect(gain);
    this.connectToOutput(ctx, gain, pan);
    noise.start(now);
  }

  private lastDrillSoundMs = 0;

  public playIceDrillCrunch(intensity = 0.65): void {
    const perfNow = performance.now();
    if (perfNow - this.lastDrillSoundMs < 95) return;
    this.lastDrillSoundMs = perfNow;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const k = Math.max(0.2, Math.min(1.0, intensity));

    const len = Math.floor(ctx.sampleRate * 0.085);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      const grit = (Math.random() * 2 - 1) * (0.65 + 0.35 * Math.sin(i * 0.42));
      data[i] = grit * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450 + Math.random() * 750, now);
    bp.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.085 * k, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(92 + k * 28, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.07);
    og.gain.setValueAtTime(0.045 * k, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playFlagSnap(pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp metallic spring twang + alert double-ping
    const twang = ctx.createOscillator();
    const tGain = ctx.createGain();
    twang.type = 'triangle';
    twang.frequency.setValueAtTime(340, now);
    twang.frequency.exponentialRampToValueAtTime(980, now + 0.08);
    twang.frequency.exponentialRampToValueAtTime(620, now + 0.22);
    tGain.gain.setValueAtTime(0.18, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    twang.connect(tGain);
    this.connectToOutput(ctx, tGain, pan);
    twang.start(now);
    twang.stop(now + 0.25);

    [1520, 1980].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.06 + idx * 0.09);
      g.gain.setValueAtTime(0.12, now + 0.06 + idx * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06 + idx * 0.09 + 0.18);
      osc.connect(g);
      this.connectToOutput(ctx, g, pan);
      osc.start(now + 0.06 + idx * 0.09);
      osc.stop(now + 0.06 + idx * 0.09 + 0.19);
    });
  }

  public playImpact(strength = 0.6): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const s = Math.max(0.25, Math.min(1.0, strength));

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + s * 35, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    oGain.gain.setValueAtTime(0.18 * s, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);

    const len = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.Q.value = 1.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.2 * s, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  public playCatchFanfare(isTrophy: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isTrophy ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.1);
      gain.gain.setValueAtTime(0.16, now + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.36);
    });
  }

  public playCoin(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [987.77, 1318.51].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      gain.gain.setValueAtTime(0.14, now + i * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.23);
    });
  }

  public updateEngine(
    active: boolean,
    speedFrac: number,
    vehicle: VehicleClass,
    extras?: EngineAudioTelemetry,
  ): void {
    if (!active || this.muted) {
      this.stopEngine();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.engineOsc || !this.engineGain || !this.engineFilter || !this.engineSubOsc) {
      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = vehicle === 'hovercraft' || vehicle === 'swamp_buggy' ? 'sawtooth' : 'triangle';
      subOsc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = vehicle === 'hovercraft' ? 460 : 220;
      gain.gain.value = 0.04;
      osc.connect(filter);
      subOsc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      subOsc.start();
      this.engineOsc = osc;
      this.engineSubOsc = subOsc;
      this.engineFilter = filter;
      this.engineGain = gain;

      // Surface rumble / wheelspin noise layer
      const nLen = ctx.sampleRate * 2;
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) nData[i] = Math.random() * 2 - 1;
      const rSrc = ctx.createBufferSource();
      rSrc.buffer = nBuf;
      rSrc.loop = true;
      const rFlt = ctx.createBiquadFilter();
      rFlt.type = 'bandpass';
      rFlt.frequency.value = 260;
      rFlt.Q.value = 1.0;
      const rGain = ctx.createGain();
      rGain.gain.value = 0.0001;
      rSrc.connect(rFlt);
      rFlt.connect(rGain);
      rGain.connect(ctx.destination);
      rSrc.start();
      this.roadNoiseNode = rSrc;
      this.roadNoiseFilter = rFlt;
      this.roadNoiseGain = rGain;
    }

    const sp = Math.max(0, Math.min(1.2, Math.abs(speedFrac)));
    const terrain = extras?.terrain ?? 'asphalt';
    const bog = Math.max(0, Math.min(1, extras?.bogLevel ?? 0));
    const stuck = Boolean(extras?.isStuck);
    const loadFactor =
      (terrain === 'swamp' ? 0.45 : terrain === 'mud' ? 0.35 : terrain === 'dirt' ? 0.16 : 0) +
      bog * 0.45;
    const isWheelspin = (stuck || bog > 0.35) && (extras?.throttle ?? 0) > 0.25;

    // Simulate realistic 4-speed automatic gear shifts via sawtooth RPM Saw wave
    const gearMod = vehicle === 'hovercraft' ? sp : (sp * 3.2) % 1.05;
    const baseHz =
      vehicle === 'swamp_buggy'
        ? 42
        : vehicle === 'hovercraft'
          ? 88
          : vehicle === 'offroad'
            ? 52
            : 58;
    const spinBoost = isWheelspin ? 38 + Math.sin(ctx.currentTime * 14) * 6 : 0;
    const targetHz =
      baseHz +
      sp * (vehicle === 'hovercraft' ? 110 : 54) +
      gearMod * (vehicle === 'hovercraft' ? 0 : 28) +
      loadFactor * 16 +
      spinBoost;
    this.engineOsc.frequency.setTargetAtTime(targetHz, ctx.currentTime, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(targetHz * 0.5, ctx.currentTime, 0.06);

    const filterCutoff =
      (vehicle === 'hovercraft' ? 380 : 190) + sp * 190 + loadFactor * 120 + (isWheelspin ? 190 : 0);
    this.engineFilter.frequency.setTargetAtTime(filterCutoff, ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(
      0.028 + sp * 0.036 + loadFactor * 0.018 + (isWheelspin ? 0.022 : 0),
      ctx.currentTime,
      0.08,
    );

    // Road surface texture sound (gravel rattle, mud squelch, winter snow crunch, wheelspin)
    if (this.roadNoiseFilter && this.roadNoiseGain) {
      const freq = extras?.isWinter
        ? 1150 + sp * 500
        : isWheelspin
          ? 680 + bog * 420
          : terrain === 'mud' || terrain === 'swamp'
            ? 310 + bog * 260
            : terrain === 'dirt'
              ? 520 + sp * 280
              : 240 + sp * 140;
      const noiseVol =
        sp < 0.02 && !isWheelspin
          ? 0.0001
          : isWheelspin
            ? 0.048
            : terrain === 'asphalt'
              ? 0.012 + sp * 0.018
              : 0.02 + sp * 0.03 + bog * 0.025;
      this.roadNoiseFilter.frequency.setTargetAtTime(freq, ctx.currentTime, 0.08);
      this.roadNoiseFilter.Q.setTargetAtTime(terrain === 'mud' ? 2.2 : 1.0, ctx.currentTime, 0.1);
      this.roadNoiseGain.gain.setTargetAtTime(noiseVol, ctx.currentTime, 0.08);
    }
  }

  public stopEngine(): void {
    for (const node of [this.engineOsc, this.engineSubOsc, this.roadNoiseNode]) {
      if (node) {
        try {
          node.stop();
          node.disconnect();
        } catch {
          // ignore
        }
      }
    }
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.roadNoiseNode = null;
    for (const g of [this.engineGain, this.engineFilter, this.roadNoiseGain, this.roadNoiseFilter]) {
      if (g) {
        try {
          g.disconnect();
        } catch {
          // ignore
        }
      }
    }
    this.engineGain = null;
    this.engineFilter = null;
    this.roadNoiseGain = null;
    this.roadNoiseFilter = null;
  }

  public playSonarPing(depthM: number, hasFish = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const clampedDepth = Math.max(1, Math.min(40, depthM));
    const baseFreq = hasFish ? 1480 : 1220 - Math.min(340, clampedDepth * 14);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(hasFish ? 0.095 : 0.065, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (hasFish ? 0.22 : 0.16));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);

    if (hasFish) {
      // Soft secondary echo confirming fish return
      const echo = ctx.createOscillator();
      const eg = ctx.createGain();
      const echoDelay = Math.min(0.24, 0.07 + clampedDepth * 0.005);
      echo.type = 'sine';
      echo.frequency.setValueAtTime(baseFreq * 1.18, now + echoDelay);
      eg.gain.setValueAtTime(0.0001, now + echoDelay);
      eg.gain.linearRampToValueAtTime(0.055, now + echoDelay + 0.01);
      eg.gain.exponentialRampToValueAtTime(0.0001, now + echoDelay + 0.12);
      echo.connect(eg);
      eg.connect(ctx.destination);
      echo.start(now + echoDelay);
      echo.stop(now + echoDelay + 0.14);
    }
  }
}

export const soundEngine = new ProceduralSoundEngine();
