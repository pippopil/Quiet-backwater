export type ReelAudioFamily =
  | 'classic_centerpin'
  | 'ultralight'
  | 'modern_spinning'
  | 'baitrunner'
  | 'heavy_spinning'
  | 'multiplier'
  | 'ice_open'
  | 'ice_multiplier';

export interface ReelSoundProfile {
  reelId: string;
  family: ReelAudioFamily;
  retrieveIntervalMs: number;
  fightIntervalMs: number;
  pawlFreqHz: number;
  pawlQ: number;
  bodyFreqHz: number;
  bodyWave: 'sine' | 'triangle' | 'sawtooth';
  dragScreamBaseHz: number;
  dragScreamTopHz: number;
  dragPulseRateHz: number;
  dragResonanceQ: number;
  harmonicRatio: number; // subtle metallic spool ring multiplier
  harmonicMix: number; // 0..0.45
  volumeScale: number;
}

export interface DragScreamParams {
  intervalMs: number;
  pulseCount: number;
  pulseSpacingSec: number;
  clickFreqHz: number;
  clickQ: number;
  spoolRingHz: number;
  spoolWave: 'sine' | 'triangle' | 'sawtooth';
  harmonicMix: number;
  gain: number;
  lineSingGain: number;
  lineSingFreqHz: number;
  sizeFactor: number;
}

export const REEL_SOUND_PROFILES: Record<string, ReelSoundProfile> = {
  reel_classic: {
    reelId: 'reel_classic',
    family: 'classic_centerpin',
    retrieveIntervalMs: 162,
    fightIntervalMs: 108,
    pawlFreqHz: 1120,
    pawlQ: 3.4,
    bodyFreqHz: 215,
    bodyWave: 'triangle',
    dragScreamBaseHz: 1280,
    dragScreamTopHz: 2050,
    dragPulseRateHz: 19,
    dragResonanceQ: 3.6,
    harmonicRatio: 1.52,
    harmonicMix: 0.22,
    volumeScale: 1.0,
  },
  reel_ultralight: {
    reelId: 'reel_ultralight',
    family: 'ultralight',
    retrieveIntervalMs: 124,
    fightIntervalMs: 74,
    pawlFreqHz: 2680,
    pawlQ: 6.2,
    bodyFreqHz: 385,
    bodyWave: 'sine',
    dragScreamBaseHz: 2450,
    dragScreamTopHz: 3900,
    dragPulseRateHz: 32,
    dragResonanceQ: 5.8,
    harmonicRatio: 1.88,
    harmonicMix: 0.34,
    volumeScale: 0.9,
  },
  reel_river3000: {
    reelId: 'reel_river3000',
    family: 'modern_spinning',
    retrieveIntervalMs: 144,
    fightIntervalMs: 92,
    pawlFreqHz: 1640,
    pawlQ: 4.1,
    bodyFreqHz: 265,
    bodyWave: 'triangle',
    dragScreamBaseHz: 1620,
    dragScreamTopHz: 2620,
    dragPulseRateHz: 24,
    dragResonanceQ: 4.3,
    harmonicRatio: 1.66,
    harmonicMix: 0.26,
    volumeScale: 0.98,
  },
  reel_baitrunner4000: {
    reelId: 'reel_baitrunner4000',
    family: 'baitrunner',
    retrieveIntervalMs: 176,
    fightIntervalMs: 118,
    pawlFreqHz: 760,
    pawlQ: 2.6,
    bodyFreqHz: 148,
    bodyWave: 'sine',
    dragScreamBaseHz: 880,
    dragScreamTopHz: 1480,
    dragPulseRateHz: 14,
    dragResonanceQ: 2.8,
    harmonicRatio: 1.32,
    harmonicMix: 0.14,
    volumeScale: 1.08,
  },
  reel_taiga5000: {
    reelId: 'reel_taiga5000',
    family: 'heavy_spinning',
    retrieveIntervalMs: 152,
    fightIntervalMs: 98,
    pawlFreqHz: 1290,
    pawlQ: 3.8,
    bodyFreqHz: 225,
    bodyWave: 'triangle',
    dragScreamBaseHz: 1380,
    dragScreamTopHz: 2250,
    dragPulseRateHz: 21,
    dragResonanceQ: 4.0,
    harmonicRatio: 1.58,
    harmonicMix: 0.25,
    volumeScale: 1.05,
  },
  reel_jig6000: {
    reelId: 'reel_jig6000',
    family: 'heavy_spinning',
    retrieveIntervalMs: 160,
    fightIntervalMs: 102,
    pawlFreqHz: 980,
    pawlQ: 4.4,
    bodyFreqHz: 172,
    bodyWave: 'sawtooth',
    dragScreamBaseHz: 1090,
    dragScreamTopHz: 1880,
    dragPulseRateHz: 17,
    dragResonanceQ: 4.5,
    harmonicRatio: 1.48,
    harmonicMix: 0.28,
    volumeScale: 1.1,
  },
  reel_taiga_heavy: {
    reelId: 'reel_taiga_heavy',
    family: 'heavy_spinning',
    retrieveIntervalMs: 170,
    fightIntervalMs: 112,
    pawlFreqHz: 830,
    pawlQ: 3.9,
    bodyFreqHz: 136,
    bodyWave: 'sawtooth',
    dragScreamBaseHz: 940,
    dragScreamTopHz: 1690,
    dragPulseRateHz: 15,
    dragResonanceQ: 4.1,
    harmonicRatio: 1.42,
    harmonicMix: 0.3,
    volumeScale: 1.14,
  },
  reel_arctic8000: {
    reelId: 'reel_arctic8000',
    family: 'multiplier',
    retrieveIntervalMs: 184,
    fightIntervalMs: 122,
    pawlFreqHz: 640,
    pawlQ: 5.2,
    bodyFreqHz: 118,
    bodyWave: 'sawtooth',
    dragScreamBaseHz: 760,
    dragScreamTopHz: 1520,
    dragPulseRateHz: 13,
    dragResonanceQ: 5.1,
    harmonicRatio: 1.75,
    harmonicMix: 0.38,
    volumeScale: 1.2,
  },
  reel_ice_mini: {
    reelId: 'reel_ice_mini',
    family: 'ice_open',
    retrieveIntervalMs: 132,
    fightIntervalMs: 82,
    pawlFreqHz: 2260,
    pawlQ: 5.6,
    bodyFreqHz: 340,
    bodyWave: 'sine',
    dragScreamBaseHz: 2120,
    dragScreamTopHz: 3420,
    dragPulseRateHz: 27,
    dragResonanceQ: 5.4,
    harmonicRatio: 1.92,
    harmonicMix: 0.35,
    volumeScale: 0.92,
  },
  reel_ice_frost: {
    reelId: 'reel_ice_frost',
    family: 'ice_multiplier',
    retrieveIntervalMs: 146,
    fightIntervalMs: 90,
    pawlFreqHz: 1420,
    pawlQ: 4.8,
    bodyFreqHz: 205,
    bodyWave: 'triangle',
    dragScreamBaseHz: 1490,
    dragScreamTopHz: 2390,
    dragPulseRateHz: 22,
    dragResonanceQ: 4.7,
    harmonicRatio: 1.62,
    harmonicMix: 0.27,
    volumeScale: 1.02,
  },
};

export function getReelSoundProfile(reelId?: string): ReelSoundProfile {
  if (reelId && REEL_SOUND_PROFILES[reelId]) {
    return REEL_SOUND_PROFILES[reelId];
  }
  return REEL_SOUND_PROFILES.reel_classic;
}

/**
 * Computes individual clutch/drag ratchet scream parameters when a fish surges or
 * strains the line. Bigger fish and tighter tension produce faster clicks,
 * fuller spool resonance, and taut line singing.
 */
export function computeDragScreamParams(
  reelId: string | undefined,
  tension: number,
  fishWeightKg: number,
  isRunning: boolean,
  dragSetting = 0.65,
): DragScreamParams | null {
  const clampedT = Math.max(0, Math.min(100, tension));
  // Drag engages during fish runs or when line strain pushes past 44%
  if (!isRunning && clampedT < 44) return null;

  const profile = getReelSoundProfile(reelId);
  const weight = Math.max(0.1, fishWeightKg);
  // Smooth log-like size curve: 0.3kg => ~0.2, 3kg => ~0.62, 10kg => ~0.88, 25kg+ => 1.0
  const sizeFactor = Math.max(0.2, Math.min(1.0, Math.log10(weight + 1) / Math.log10(26)));
  const tensionNorm = Math.max(0, Math.min(1, (clampedT - 28) / 72));
  const dragTight = Math.max(0.2, Math.min(1.0, dragSetting));

  // If the fish isn't running, tension below 52% only emits occasional subtle ticks
  const runBoost = isRunning ? 1.0 : tensionNorm > 0.33 ? 0.68 : 0.38;
  const pulseRate =
    profile.dragPulseRateHz *
    (0.75 + tensionNorm * 0.95 + sizeFactor * 0.55) *
    (isRunning ? 1.25 : 0.8);
  const pulseSpacingSec = Math.max(0.018, Math.min(0.082, 1 / Math.max(8, pulseRate)));
  const pulseCount = isRunning ? Math.min(6, Math.max(3, Math.round(2.5 + sizeFactor * 2.5 + tensionNorm * 1.2))) : Math.min(4, Math.max(2, Math.round(1.5 + tensionNorm * 2.0)));
  const intervalMs = Math.max(70, Math.min(240, Math.round(pulseSpacingSec * pulseCount * 1000 * 0.92)));

  const pitchSweep = Math.min(1, tensionNorm * 0.72 + (isRunning ? 0.22 : 0) + dragTight * 0.14);
  const clickFreqHz = Math.round(
    profile.dragScreamBaseHz + (profile.dragScreamTopHz - profile.dragScreamBaseHz) * pitchSweep,
  );
  // Larger fish impart heavier low-mid spool resonance
  const spoolRingHz = Math.round(
    profile.bodyFreqHz * (1.22 + pitchSweep * 0.58 - sizeFactor * 0.14),
  );

  const gain = Math.min(
    0.16,
    (0.028 + tensionNorm * 0.055 + sizeFactor * 0.042) * runBoost * profile.volumeScale,
  );
  // High-tension singing line («поющая плетёнка») audible on big surges near the red zone
  const lineSingGain =
    clampedT >= 64 && (isRunning || sizeFactor >= 0.45)
      ? Math.min(0.032, ((clampedT - 64) / 36) * 0.024 * (0.5 + sizeFactor * 0.7))
      : 0;
  const lineSingFreqHz = Math.round(620 + tensionNorm * 780 + (1 - sizeFactor) * 180);

  return {
    intervalMs,
    pulseCount,
    pulseSpacingSec,
    clickFreqHz,
    clickQ: profile.dragResonanceQ,
    spoolRingHz,
    spoolWave: profile.bodyWave,
    harmonicMix: profile.harmonicMix * (0.7 + sizeFactor * 0.45),
    gain,
    lineSingGain,
    lineSingFreqHz,
    sizeFactor,
  };
}
