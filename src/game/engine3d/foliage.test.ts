import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBirchCanopyGeometry,
  buildBirchTrunkGeometry,
  buildGrassBladeClumpGeometry,
  buildLayeredBushGeometry,
  buildSpruceCanopyGeometry,
  buildSpruceTrunkGeometry,
  grassDensityNoise,
} from './foliage';

function assertValidGeo(
  geo: ReturnType<typeof buildGrassBladeClumpGeometry>,
  expectVertexColors: boolean,
) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  assert.ok(pos && pos.count > 0, 'geometry must have vertices');
  assert.ok(norm && norm.count === pos.count, 'normals must match vertex count');
  assert.ok(uv && uv.count === pos.count, 'uvs must match vertex count');
  if (expectVertexColors) {
    const col = geo.attributes.color;
    assert.ok(col && col.count === pos.count, 'vertex colors must match vertex count');
  }
  for (let i = 0; i < pos.array.length; i++) {
    assert.ok(Number.isFinite(pos.array[i]), 'position contains NaN/Infinity');
    assert.ok(Number.isFinite(norm.array[i]), 'normal contains NaN/Infinity');
  }
  if (expectVertexColors) {
    const col = geo.attributes.color;
    for (let i = 0; i < col.array.length; i++) {
      assert.ok(Number.isFinite(col.array[i]), 'color contains NaN/Infinity');
    }
  }
  geo.computeBoundingBox();
  assert.ok(geo.boundingBox, 'bounding box must compute cleanly');
  return geo.boundingBox;
}

test('3D grass clumps have valid attributes, grounded roots, and distinct height tiers', () => {
  const shortGeo = buildGrassBladeClumpGeometry('short');
  const medGeo = buildGrassBladeClumpGeometry('medium');
  const tallGeo = buildGrassBladeClumpGeometry('tall');

  const bShort = assertValidGeo(shortGeo, true);
  const bMed = assertValidGeo(medGeo, true);
  const bTall = assertValidGeo(tallGeo, true);

  assert.ok(Math.abs(bShort.min.y) < 0.05, 'short grass should sit flush on ground');
  assert.ok(Math.abs(bMed.min.y) < 0.05, 'medium grass should sit flush on ground');
  assert.ok(Math.abs(bTall.min.y) < 0.05, 'tall grass should sit flush on ground');

  assert.ok(bShort.max.y < bMed.max.y, 'medium grass must be taller than short grass');
  assert.ok(bMed.max.y < bTall.max.y, 'tall grass must be taller than medium grass');

  shortGeo.dispose();
  medGeo.dispose();
  tallGeo.dispose();
});

test('branching spruce/birch trunks, layered canopies, and shrubs merge cleanly without NaNs', () => {
  const spruceTrunk = buildSpruceTrunkGeometry();
  const spruceCanopy = buildSpruceCanopyGeometry();
  const birchTrunk = buildBirchTrunkGeometry();
  const birchCanopy = buildBirchCanopyGeometry();
  const bush = buildLayeredBushGeometry();

  const bST = assertValidGeo(spruceTrunk, false);
  const bSC = assertValidGeo(spruceCanopy, true);
  const bBT = assertValidGeo(birchTrunk, false);
  const bBC = assertValidGeo(birchCanopy, true);
  assertValidGeo(bush, true);

  assert.ok(bST.min.y < 0 && bST.max.y > 7, 'spruce trunk should anchor below ground and reach crown');
  assert.ok(bSC.max.y > 7.5 && bSC.min.y > 0.5, 'spruce canopy whorls should span trunk height');
  assert.ok(bBT.min.y < 0 && bBT.max.y > 6, 'birch trunk should anchor below ground and fork high');
  assert.ok(bBC.max.y > 6.5 && bBC.min.y > 2.0, 'birch clusters should wrap around upper branches');

  spruceTrunk.dispose();
  spruceCanopy.dispose();
  birchTrunk.dispose();
  birchCanopy.dispose();
  bush.dispose();
});

test('grassDensityNoise returns deterministic bounded values in [0, 1]', () => {
  for (let x = -30; x <= 30; x += 6) {
    for (let z = -30; z <= 30; z += 6) {
      const v = grassDensityNoise(x, z, 2.5);
      assert.ok(v >= 0 && v <= 1, `expected density in [0,1], got ${v}`);
      assert.equal(v, grassDensityNoise(x, z, 2.5));
    }
  }
});
