import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearDoneDevNotes,
  createDevNote,
  deleteDevNote,
  formatDevHourLabel,
  formatDevNoteContextLine,
  formatDevNotesMarkdown,
  parseDevNotesImport,
  toggleDevNoteDone,
  updateDevNoteText,
} from './devNotes';

const SAMPLE_CTX = {
  sceneMode: 'fishing' as const,
  waterId: 'zarechye_pond',
  waterName: 'Пруд Заречье',
  season: 'summer' as const,
  timeLabel: '06:30',
  rigType: 'float' as const,
  inBoat: true,
  cameraMode: 'third_person' as const,
};

test('formatDevHourLabel wraps hours and pads minutes', () => {
  assert.equal(formatDevHourLabel(6.5), '06:30');
  assert.equal(formatDevHourLabel(24.25), '00:15');
  assert.equal(formatDevHourLabel(-1), '23:00');
});

test('createDevNote and list mutators work cleanly without mutating originals', () => {
  const note = createDevNote('  Поправить брызги  ', 'physics', 'high', SAMPLE_CTX, '2026-12-21T13:00:00Z');
  assert.equal(note.text, 'Поправить брызги');
  assert.equal(note.category, 'physics');
  assert.equal(note.priority, 'high');
  assert.equal(note.done, false);
  assert.ok(formatDevNoteContextLine(note.context).includes('Пруд Заречье'));
  assert.ok(formatDevNoteContextLine(note.context).includes('Лодка'));

  const toggled = toggleDevNoteDone([note], note.id);
  assert.equal(toggled[0].done, true);
  assert.equal(note.done, false);

  const edited = updateDevNoteText(toggled, note.id, 'Поправить брызги у лодки');
  assert.equal(edited[0].text, 'Поправить брызги у лодки');

  const cleared = clearDoneDevNotes(edited);
  assert.equal(cleared.length, 0);

  const removed = deleteDevNote([note], note.id);
  assert.equal(removed.length, 0);
});

test('formatDevNotesMarkdown and parseDevNotesImport round-trip safely', () => {
  const n1 = createDevNote('Добавить туман на рассвете', 'improve', 'normal', SAMPLE_CTX, '2026-12-21T13:00:00Z');
  const md = formatDevNotesMarkdown([n1]);
  assert.ok(md.includes('[ ]'));
  assert.ok(md.includes('Добавить туман на рассвете'));
  assert.ok(md.includes('Пруд Заречье'));

  const valid = parseDevNotesImport(JSON.stringify([n1]));
  assert.equal(valid.ok, true);
  assert.equal(valid.notes?.length, 1);

  const wrapped = parseDevNotesImport(JSON.stringify({ notes: [n1] }));
  assert.equal(wrapped.ok, true);
  assert.equal(wrapped.notes?.length, 1);

  const bad = parseDevNotesImport('not json');
  assert.equal(bad.ok, false);
});
