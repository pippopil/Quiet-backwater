import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OPEN_WORLD_NODE_BY_ID,
  OPEN_WORLD_ROAD_SEGMENTS,
  OPEN_WORLD_SIGNPOSTS,
  OPEN_WORLD_WATER_NODES,
  classifyWaterPassability,
  evaluateOpenWorldNavTargets,
  findArrivedWaterNode,
  generateOpenWorldHazards,
  sampleOpenWorldSurface,
} from './openWorldMap';

test('open-world map connects all 10 water bodies via branching non-linear paths', () => {
  assert.equal(OPEN_WORLD_WATER_NODES.length, 10);
  assert.ok(OPEN_WORLD_SIGNPOSTS.length >= 5, 'should place multiple intersection signposts');
  assert.ok(OPEN_WORLD_ROAD_SEGMENTS.length >= 8, 'should have branching trail segments');

  // Verify no single straight tunnel: Zarechye goes West (-X), Svetlaya goes East (+X)
  const zarechye = OPEN_WORLD_NODE_BY_ID['zarechye_pond'];
  const svetlaya = OPEN_WORLD_NODE_BY_ID['svetlaya_river'];
  assert.ok(zarechye.x < -70 && svetlaya.x > 70, 'first two waters lie on opposite compass branches');

  // Every water node should sit directly on/near its road surface
  for (const node of OPEN_WORLD_WATER_NODES) {
    const sample = sampleOpenWorldSurface(node.x, node.z);
    assert.ok(sample.distFromRoadM < 6.5, `water ${node.waterId} should connect to road, dist=${sample.distFromRoadM}`);
  }
});

test('sedan can reach asphalt/dirt waters easily while northern mud, swamp & arctic water require specialized vehicles', () => {
  assert.equal(classifyWaterPassability('sedan', OPEN_WORLD_NODE_BY_ID['zarechye_pond']), 'easy');
  assert.equal(classifyWaterPassability('sedan', OPEN_WORLD_NODE_BY_ID['svetlaya_river']), 'hard');
  assert.equal(classifyWaterPassability('sedan', OPEN_WORLD_NODE_BY_ID['glukhoe_peat']), 'impassable');
  assert.equal(classifyWaterPassability('offroad', OPEN_WORLD_NODE_BY_ID['glukhoe_peat']), 'easy');
  assert.equal(classifyWaterPassability('offroad', OPEN_WORLD_NODE_BY_ID['mokhovoe_swamp']), 'impassable');
  assert.equal(classifyWaterPassability('swamp_buggy', OPEN_WORLD_NODE_BY_ID['mokhovoe_swamp']), 'easy');
  assert.equal(classifyWaterPassability('swamp_buggy', OPEN_WORLD_NODE_BY_ID['caspian_delta']), 'impassable');
  assert.equal(classifyWaterPassability('hovercraft', OPEN_WORLD_NODE_BY_ID['caspian_delta']), 'easy');

  const hazards = generateOpenWorldHazards();
  assert.ok(hazards.length >= 20, 'open-world dirt/mud/swamp branches must contain physical hazards');
  assert.ok(
    !hazards.some((h) => h.id.includes('west_zarechye')),
    'paved highway to Zarechye stays clean and smooth for sedan',
  );
});

test('dynamic navigation compass updates bearing and arrival detects any water node reached in open world', () => {
  const targets = evaluateOpenWorldNavTargets(0, -40, 0, 'sedan', ['zarechye_pond'], 'zarechye_pond');
  assert.equal(targets[0].waterId, 'zarechye_pond');
  // Facing north (heading=0), Zarechye is to our West (-X), so relativeBearingRad should be positive (left) or negative (right) cleanly non-zero
  assert.ok(Math.abs(targets[0].relativeBearingRad) > 0.35, 'should report clear lateral steering angle at fork');

  const svetlayaNode = OPEN_WORLD_NODE_BY_ID['svetlaya_river'];
  const arrived = findArrivedWaterNode(svetlayaNode.x - 4, svetlayaNode.z + 5);
  assert.equal(arrived?.waterId, 'svetlaya_river');
});
