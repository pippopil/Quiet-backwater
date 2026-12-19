import type { VehicleClass } from './types';

class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private lastReelClickMs = 0;
  private reelClickBuffer: AudioBuffer | null = null;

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
    }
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

  public updateEngine(active: boolean, speedFrac: number, vehicle: VehicleClass): void {
    if (!active || this.muted) {
      this.stopEngine();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.engineOsc || !this.engineGain) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = vehicle === 'hovercraft' ? 'sawtooth' : vehicle === 'swamp_buggy' ? 'sawtooth' : 'triangle';
      filter.type = 'lowpass';
      filter.frequency.value = vehicle === 'hovercraft' ? 420 : 210;
      gain.gain.value = 0.04;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.engineOsc = osc;
      this.engineGain = gain;
    }

    const baseHz =
      vehicle === 'swamp_buggy'
        ? 44
        : vehicle === 'hovercraft'
          ? 92
          : vehicle === 'offroad'
            ? 56
            : 64;
    const targetHz = baseHz + Math.abs(speedFrac) * (vehicle === 'hovercraft' ? 115 : 85);
    this.engineOsc.frequency.setTargetAtTime(targetHz, ctx.currentTime, 0.06);
    this.engineGain.gain.setTargetAtTime(0.035 + Math.abs(speedFrac) * 0.045, ctx.currentTime, 0.08);
  }

  public stopEngine(): void {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
      } catch {
        // ignore
      }
      this.engineOsc = null;
    }
    if (this.engineGain) {
      try {
        this.engineGain.disconnect();
      } catch {
        // ignore
      }
      this.engineGain = null;
    }
  }
}

export const soundEngine = new ProceduralSoundEngine();
