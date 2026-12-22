import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANGLER_PHRASES,
  NatureAmbienceController,
  buildAnglerPhrase,
  computeAmbienceProfile,
  getAnglerVoiceSettings,
  type AnglerCueKind,
} from './audioAmbience';

test('buildAnglerPhrase weaves fish species, weight, record, escape, snap, and crayfish details', () => {
  const catchLine = buildAnglerPhrase('catch', { speciesName: 'Карась золотой', weightKg: 0.85 }, () => 0);
  assert.ok(catchLine.includes('Карась золотой'));
  assert.ok(catchLine.includes('850 г'));

  const trophyLine = buildAnglerPhrase(
    'trophy',
    { speciesName: 'Сом обыкновенный', weightKg: 14.3, isNewRecord: true },
    () => 0,
  );
  assert.ok(trophyLine.includes('Новый рекорд'));
  assert.ok(trophyLine.includes('Сом обыкновенный'));
  assert.ok(trophyLine.includes('14,3 кг'));

  const escapedLine = buildAnglerPhrase('escaped', { speciesName: 'Щука' }, () => 0);
  assert.ok(escapedLine.includes('Щука'));
  assert.ok(/сошёл|ушёл|сорвался/i.test(escapedLine));

  const snapLine = buildAnglerPhrase('snap', { speciesName: 'Сазан' }, () => 0);
  assert.ok(snapLine.includes('Сазан'));
  assert.ok(/оборвал|леск/i.test(snapLine));

  const crayfishLine = buildAnglerPhrase('crayfish', { count: 3, weightKg: 0.52 }, () => 0);
  assert.ok(crayfishLine.includes('3 шт.'));
  assert.ok(crayfishLine.includes('520 г'));
});

test('ambient angler cues do not suppress catch or escape reactions and notify phrase listener', () => {
  const ctrl = new NatureAmbienceController();
  const heard: Array<{ kind: string; phrase: string }> = [];
  ctrl.setOnPhrase((phrase, kind) => {
    heard.push({ kind, phrase });
  });

  const idlePhrase = ctrl.playAnglerCue(null, 'idle', true);
  assert.ok(idlePhrase && idlePhrase.length > 0);

  // Catch immediately after idle chatter must NOT be suppressed by ambient cooldown
  const catchPhrase = ctrl.playAnglerCue(null, 'catch', true, {
    speciesName: 'Окунь',
    weightKg: 0.45,
  });
  assert.ok(catchPhrase && catchPhrase.includes('Окунь'));

  // Escaped immediately after catch must also speak
  const escapedPhrase = ctrl.playAnglerCue(null, 'escaped', true, {
    speciesName: 'Судак',
  });
  assert.ok(escapedPhrase && escapedPhrase.includes('Судак'));

  // Disabled voice returns null and emits nothing
  const muted = ctrl.playAnglerCue(null, 'trophy', false, { speciesName: 'Карп', weightKg: 9 });
  assert.equal(muted, null);

  assert.equal(heard.length, 3);
  assert.deepEqual(
    heard.map((h) => h.kind),
    ['idle', 'catch', 'escaped'],
  );
});

test('computeAmbienceProfile tunes night forest, wind whisper, and fish splashes by season and time', () => {
  const summerNight = computeAmbienceProfile('summer', 'night', 'clear', 5, true);
  const summerDay = computeAmbienceProfile('summer', 'day', 'clear', 5, true);
  const summerStorm = computeAmbienceProfile('summer', 'night', 'storm', 9, true);
  const winterNight = computeAmbienceProfile('winter', 'night', 'clear', 5, true);

  assert.equal(summerNight.nightForestActive, true);
  assert.equal(summerDay.nightForestActive, false);
  assert.equal(winterNight.nightForestActive, false);

  assert.ok(summerNight.whisperGain > summerDay.whisperGain);
  assert.ok(summerStorm.whisperGain > summerNight.whisperGain);
  assert.ok(winterNight.whisperFreqHz > summerNight.whisperFreqHz);

  assert.ok(summerNight.forestEventIntervalMs < summerDay.forestEventIntervalMs);
  assert.ok(summerNight.fishSplashIntervalMs < summerDay.fishSplashIntervalMs);
  assert.equal(Number.isFinite(winterNight.fishSplashIntervalMs), false);
});

test('ANGLER_PHRASES provides rich unique Russian lines and gruff low-pitch voice settings', () => {
  const kinds = Object.keys(ANGLER_PHRASES) as AnglerCueKind[];
  assert.ok(kinds.length >= 10);
  for (const kind of kinds) {
    const lines = ANGLER_PHRASES[kind];
    assert.ok(lines.length >= 10, `Expected >= 10 phrases for ${kind}, got ${lines.length}`);
    assert.equal(new Set(lines).size, lines.length, `Duplicate phrases found in ${kind}`);

    const cfg = getAnglerVoiceSettings(kind);
    assert.ok(cfg.pitch >= 0.68 && cfg.pitch <= 0.85, `Expected safe gruff pitch for ${kind}, got ${cfg.pitch}`);
    assert.ok(cfg.rate >= 0.78 && cfg.rate <= 1.0, `Expected grounded rate for ${kind}, got ${cfg.rate}`);
  }
});
