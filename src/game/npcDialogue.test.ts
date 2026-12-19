import test from 'node:test';
import assert from 'node:assert/strict';
import { WATER_BODIES } from './data/waters';
import { FISH_BY_ID } from './data/fishCatalog';
import { createInitialSaveState } from './storage';
import {
  buildBribeSuccessLine,
  buildNpcBiteReply,
  buildNpcCatchReply,
  createSecretTipFromNpc,
  getNpcsForWater,
} from './npcDialogue';

test('each water has 3 NPCs with friendly, grumpy, and secretive moods', () => {
  for (const w of WATER_BODIES) {
    const npcs = getNpcsForWater(w.id);
    assert.equal(npcs.length, 3);
    assert.deepEqual(npcs.map((n) => n.mood), ['friendly', 'grumpy', 'secretive']);
    for (const n of npcs) {
      assert.ok(n.bribeCostRubles > 0);
      assert.ok(FISH_BY_ID[n.favoriteSpeciesId]);
    }
  }
});

test('friendly NPC answers bite & catch; grumpy NPC refuses until bribed', () => {
  const save = createInitialSaveState();
  const water = WATER_BODIES[0];
  const [friendly, grumpy] = getNpcsForWater(water.id);

  const fBite = buildNpcBiteReply(friendly, water, save, false);
  assert.equal(fBite.refused, false);
  assert.ok(fBite.text.length > 20);

  const fCatch = buildNpcCatchReply(friendly, false);
  assert.equal(fCatch.refused, false);
  assert.ok(fCatch.text.includes('«'));

  const gBite = buildNpcBiteReply(grumpy, water, save, false);
  assert.equal(gBite.refused, true);

  const gBiteAfterBribe = buildNpcBiteReply(grumpy, water, save, true);
  assert.equal(gBiteAfterBribe.refused, false);
});

test('bribing NPC reveals a real legendary fish secret with valid baits and water name', () => {
  const water = WATER_BODIES[3];
  const [, grumpy] = getNpcsForWater(water.id);
  const tip = createSecretTipFromNpc(grumpy, 2, grumpy.bribeCostRubles);

  assert.equal(tip.waterId, water.id);
  assert.equal(tip.speciesId, water.rareSpeciesId);
  assert.ok(tip.recommendedBaitIds.length >= 1);
  assert.ok(tip.recommendedBaitNames.length >= 1);
  const line = buildBribeSuccessLine(grumpy, tip);
  assert.ok(line.includes(tip.speciesName));
  assert.ok(line.includes(tip.waterName));
});
