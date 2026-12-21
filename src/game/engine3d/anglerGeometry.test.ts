import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createBootSoleGeometry,
  createCurvedCapVisor,
  createSculptedBootFoot,
  createSculptedEarGeometry,
  createSculptedHand,
  createSculptedLoft,
  createSculptedNoseGeometry,
  createStrapGeometry,
} from './anglerGeometry';

function assertValidGeometry(geo: THREE.BufferGeometry, name: string): void {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  assert.ok(pos && pos.count > 0, `${name} should have vertices`);
  assert.ok(norm && norm.count === pos.count, `${name} should have matching normals`);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)), `${name} vertex ${i} finite`);
    assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)), `${name} normal ${i} finite`);
  }
  const idx = geo.getIndex();
  if (idx) {
    assert.ok(idx.count >= 3 && idx.count % 3 === 0, `${name} triangle index count valid`);
  }
}

test('sculpted angler geometries produce finite normals, UVs, and valid bounds', () => {
  const loft = createSculptedLoft([
    { y: 0, rx: 0.2, rz: 0.14, backScale: 1.15, power: 2.3 },
    { y: 0.3, rx: 0.24, rz: 0.15, frontScale: 1.08, wrinkleAmp: 0.02, wrinkleFreq: 6 },
    { y: 0.6, rx: 0.12, rz: 0.1 },
  ]);
  assertValidGeometry(loft, 'torsoLoft');
  assert.ok(loft.getAttribute('uv'));

  const strap = createStrapGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.1, 0.5, -0.1),
      new THREE.Vector3(-0.1, 0.55, 0.05),
      new THREE.Vector3(-0.1, 0.35, 0.14),
    ]),
    0.036,
    0.01,
    12,
  );
  assertValidGeometry(strap, 'strap');

  const visor = createCurvedCapVisor();
  assertValidGeometry(visor, 'visor');

  const boot = createSculptedBootFoot();
  assertValidGeometry(boot, 'bootFoot');
  const sole = createBootSoleGeometry();
  assertValidGeometry(sole, 'bootSole');
  sole.computeBoundingBox();
  assert.ok(sole.boundingBox && sole.boundingBox.min.y < -0.1 && sole.boundingBox.min.y > -0.125);

  assertValidGeometry(createSculptedEarGeometry(), 'ear');
  assertValidGeometry(createSculptedNoseGeometry(), 'nose');

  const hand = createSculptedHand(1, new THREE.MeshStandardMaterial());
  assert.ok(hand.children.length === 6, 'hand should contain palm + 4 fingers + thumb');
  hand.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      assertValidGeometry((obj as THREE.Mesh).geometry, 'handMesh');
    }
  });
});
