import * as THREE from 'three';

export interface LoftRing {
  y: number;
  cx?: number;
  cz?: number;
  rx: number;
  rz: number;
  /** Optional multiplier applied to the front half (+Z) for anatomical/garment asymmetry */
  frontScale?: number;
  /** Optional multiplier applied to the back half (-Z) for glutes, calf, shoulder blades */
  backScale?: number;
  /** Optional super-ellipse squareness (2 = ellipse, 2.6..4 = boxy tailored pack/garment) */
  power?: number;
  /** Subtle cloth fold harmonic amplitude around the circumference */
  wrinkleAmp?: number;
  /** Frequency of cloth fold harmonics */
  wrinkleFreq?: number;
  /** Phase offset of cloth fold harmonics */
  wrinklePhase?: number;
  /** Optional per-ring custom radial modulation (theta in [0, 2*PI], where 0 = +X, PI/2 = +Z) */
  modulate?: (theta: number, r: number) => number;
}

export interface LoftOptions {
  radialSegments?: number;
  capBottom?: boolean;
  capTop?: boolean;
  /** Theta start angle in radians (default 0) */
  thetaStart?: number;
  /** Theta sweep length in radians (default 2*PI for closed loft) */
  thetaLength?: number;
  /** UV repeat along U (circumference) */
  uRepeat?: number;
  /** UV repeat along V (height) */
  vRepeat?: number;
  /** Flip normals if needed */
  doubleSided?: boolean;
}

function superEllipsePoint(
  cosT: number,
  sinT: number,
  power: number,
): [number, number] {
  if (Math.abs(power - 2) < 0.01) return [cosT, sinT];
  const e = 2 / power;
  const sx = Math.sign(cosT) * Math.pow(Math.abs(cosT), e);
  const sz = Math.sign(sinT) * Math.pow(Math.abs(sinT), e);
  return [sx, sz];
}

/**
 * Builds an anatomically contoured, smoothly shaded organic mesh from stacked cross-section rings.
 * Coordinates follow Three.js right-handed convention: +X = right, +Y = up, +Z = front (face/toes).
 */
export function createSculptedLoft(
  rings: LoftRing[],
  options: LoftOptions = {},
): THREE.BufferGeometry {
  const radialSegments = options.radialSegments ?? 24;
  const thetaStart = options.thetaStart ?? 0;
  const thetaLength = options.thetaLength ?? Math.PI * 2;
  const isClosed = Math.abs(thetaLength - Math.PI * 2) < 1e-4;
  const capBottom = (options.capBottom ?? true) && isClosed;
  const capTop = (options.capTop ?? true) && isClosed;
  const uRepeat = options.uRepeat ?? 1;
  const vRepeat = options.vRepeat ?? 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringCount = rings.length;
  const stride = radialSegments + 1;
  const yMin = rings[0].y;
  const ySpan = Math.max(1e-4, rings[ringCount - 1].y - yMin);

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const cx = ring.cx ?? 0;
    const cz = ring.cz ?? 0;
    const frontScale = ring.frontScale ?? 1;
    const backScale = ring.backScale ?? 1;
    const power = ring.power ?? 2;
    const wAmp = ring.wrinkleAmp ?? 0;
    const wFreq = ring.wrinkleFreq ?? 6;
    const wPhase = ring.wrinklePhase ?? 0;
    const v = ((ring.y - yMin) / ySpan) * vRepeat;

    for (let s = 0; s <= radialSegments; s++) {
      const frac = s / radialSegments;
      const theta = thetaStart + frac * thetaLength;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const [seX, seZ] = superEllipsePoint(cosT, sinT, power);
      let mod = 1;
      if (wAmp !== 0) {
        mod += wAmp * Math.sin(theta * wFreq + wPhase) + wAmp * 0.45 * Math.cos(theta * (wFreq * 2 - 1) - wPhase * 1.4);
      }
      if (ring.modulate) {
        mod *= ring.modulate(theta, r / Math.max(1, ringCount - 1));
      }

      const zHalfScale = sinT >= 0 ? frontScale : backScale;
      const x = cx + seX * ring.rx * mod;
      const z = cz + seZ * ring.rz * zHalfScale * mod;
      positions.push(x, ring.y, z);
      uvs.push(frac * uRepeat, v);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    const rowA = r * stride;
    const rowB = (r + 1) * stride;
    for (let s = 0; s < radialSegments; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      // Outward winding for theta going from +X (0) toward +Z (PI/2) as y ascends
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capBottom && rings[0].rx > 0.001 && rings[0].rz > 0.001) {
    const centerIdx = positions.length / 3;
    const first = rings[0];
    positions.push(first.cx ?? 0, first.y, first.cz ?? 0);
    uvs.push(0.5 * uRepeat, 0);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capTop && rings[ringCount - 1].rx > 0.001 && rings[ringCount - 1].rz > 0.001) {
    const centerIdx = positions.length / 3;
    const last = rings[ringCount - 1];
    positions.push(last.cx ?? 0, last.y, last.cz ?? 0);
    uvs.push(0.5 * uRepeat, vRepeat);
    const lastRow = (ringCount - 1) * stride;
    for (let s = 0; s < radialSegments; s++) {
      indices.push(centerIdx, lastRow + s + 1, lastRow + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flat, contoured leather/webbing strap mesh following a 3D CatmullRomCurve3,
 * keeping strap thickness low and width realistic so it hugs shoulders & packs seamlessly.
 */
export function createStrapGeometry(
  curve: THREE.CatmullRomCurve3,
  width: number,
  thickness: number,
  segments = 20,
  normalHint = new THREE.Vector3(0, 0, 1),
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const ht = thickness * 0.5;
  const shape = new THREE.Shape();
  const r = Math.min(hw, ht) * 0.45;
  shape.moveTo(-hw + r, -ht);
  shape.lineTo(hw - r, -ht);
  shape.quadraticCurveTo(hw, -ht, hw, -ht + r);
  shape.lineTo(hw, ht - r);
  shape.quadraticCurveTo(hw, ht, hw - r, ht);
  shape.lineTo(-hw + r, ht);
  shape.quadraticCurveTo(-hw, ht, -hw, ht - r);
  shape.lineTo(-hw, -ht + r);
  shape.quadraticCurveTo(-hw, -ht, -hw + r, -ht);

  // Build oriented rectangular ribbon frames so strap never twists unexpectedly
  const pts = curve.getPoints(segments);
  const profile: Array<[number, number]> = [
    [-hw, -ht],
    [hw, -ht],
    [hw, ht],
    [-hw, ht],
  ];
  const pCount = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const prevNormal = normalHint.clone().normalize();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getTangent(t, tangent).normalize();
    side.crossVectors(tangent, prevNormal);
    if (side.lengthSq() < 1e-4) {
      side.crossVectors(tangent, new THREE.Vector3(1, 0, 0));
    }
    side.normalize();
    normal.crossVectors(side, tangent).normalize();
    prevNormal.copy(normal);

    const p = pts[i];
    for (let j = 0; j < pCount; j++) {
      const [ox, oy] = profile[j];
      const vx = p.x + side.x * ox + normal.x * oy;
      const vy = p.y + side.y * ox + normal.y * oy;
      const vz = p.z + side.z * ox + normal.z * oy;
      positions.push(vx, vy, vz);
      uvs.push(j / pCount, t * 4);
    }
  }

  for (let i = 0; i < segments; i++) {
    const a = i * pCount;
    const b = (i + 1) * pCount;
    for (let j = 0; j < pCount; j++) {
      const jn = (j + 1) % pCount;
      indices.push(a + j, b + j, a + jn);
      indices.push(a + jn, b + j, b + jn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a genuinely arched, tapering baseball/angler cap visor with realistic thickness.
 */
export function createCurvedCapVisor(): THREE.BufferGeometry {
  const segU = 18;
  const segV = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const thick = 0.0085;
  const buildSheet = (yOffset: number) => {
    const base = positions.length / 3;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = crown attachment, 1 = front tip
      const widthAtV = THREE.MathUtils.lerp(0.112, 0.088, Math.pow(v, 1.35));
      const reach = v * 0.112;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const s = u * 2 - 1; // -1..1 across brim
        const x = s * widthAtV;
        // Curved front arc following head circumference at attachment & tapering to rounded tip
        const arcZ = Math.cos(s * 0.92) * THREE.MathUtils.lerp(0.036, 0.056, v);
        const z = 0.084 + reach + arcZ - (1 - v) * 0.018;
        // Natural athletic downward arch across width + gentle downward pitch forward
        const archY = -(s * s) * (0.018 + v * 0.022) - v * 0.026;
        positions.push(x, archY + yOffset, z);
        uvs.push(u, v);
      }
    }
    return base;
  };

  const topBase = buildSheet(thick * 0.5);
  const botBase = buildSheet(-thick * 0.5);
  const stride = segU + 1;

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const tA = topBase + iv * stride + iu;
      const tB = tA + 1;
      const tC = tA + stride;
      const tD = tC + 1;
      indices.push(tA, tC, tB, tB, tC, tD);

      const bA = botBase + iv * stride + iu;
      const bB = bA + 1;
      const bC = bA + stride;
      const bD = bC + 1;
      indices.push(bA, bB, bC, bB, bD, bC);
    }
  }

  // Front rim stitching lip
  for (let iu = 0; iu < segU; iu++) {
    const t0 = topBase + segV * stride + iu;
    const t1 = t0 + 1;
    const b0 = botBase + segV * stride + iu;
    const b1 = b0 + 1;
    indices.push(t0, b0, t1, t1, b0, b1);
  }
  // Side rims
  for (let iv = 0; iv < segV; iv++) {
    const tl0 = topBase + iv * stride;
    const tl1 = tl0 + stride;
    const bl0 = botBase + iv * stride;
    const bl1 = bl0 + stride;
    indices.push(tl0, tl1, bl0, bl0, tl1, bl1);

    const tr0 = topBase + iv * stride + segU;
    const tr1 = tr0 + stride;
    const br0 = botBase + iv * stride + segU;
    const br1 = br0 + stride;
    indices.push(tr0, br0, tr1, tr1, br0, br1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic contoured outdoor wading boot foot (vamp, arched instep, toe spring & heel).
 */
export function createSculptedBootFoot(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Side profile in (Z, Y) plane: Z = length (back -0.055 to toe +0.205), Y = height
  shape.moveTo(-0.052, -0.088);
  shape.lineTo(0.145, -0.088);
  shape.quadraticCurveTo(0.198, -0.086, 0.206, -0.068); // subtle toe spring
  shape.quadraticCurveTo(0.208, -0.036, 0.168, -0.022); // rounded boot toe cap
  shape.quadraticCurveTo(0.11, -0.004, 0.055, 0.028); // instep vamp slope
  shape.lineTo(-0.048, 0.028);
  shape.quadraticCurveTo(-0.068, -0.015, -0.064, -0.062); // Achilles heel counter
  shape.quadraticCurveTo(-0.062, -0.088, -0.052, -0.088);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.092,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 4,
    curveSegments: 14,
  });
  // Center width along X, align Z forward (+Z = toes)
  geo.translate(0, 0, -0.046);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a chunky treaded Vibram lug boot sole matching createSculptedBootFoot().
 */
export function createBootSoleGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.058, -0.106);
  shape.lineTo(-0.008, -0.106);
  shape.lineTo(-0.002, -0.095); // heel breast step
  shape.lineTo(0.052, -0.095); // arch shank recess
  shape.lineTo(0.058, -0.105);
  shape.lineTo(0.158, -0.105);
  shape.quadraticCurveTo(0.204, -0.102, 0.214, -0.082);
  shape.lineTo(0.205, -0.074);
  shape.lineTo(-0.06, -0.078);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.05);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted anatomical human ear (curved helix shell).
 */
export function createSculptedEarGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.022);
  shape.bezierCurveTo(0.014, -0.022, 0.018, -0.006, 0.018, 0.01);
  shape.bezierCurveTo(0.018, 0.025, 0.008, 0.03, -0.002, 0.026);
  shape.bezierCurveTo(-0.01, 0.02, -0.008, -0.005, -0.006, -0.016);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.0025,
    bevelSegments: 2,
  });
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a natural adult male human nose bridge & rounded tip (no cone/carrot look!).
 */
export function createSculptedNoseGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.028); // nasion between brows
  shape.quadraticCurveTo(0.016, 0.006, 0.025, -0.012); // bridge
  shape.quadraticCurveTo(0.028, -0.02, 0.016, -0.024); // rounded tip
  shape.lineTo(-0.004, -0.021); // columella/base
  shape.lineTo(-0.004, 0.028);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.008);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an anatomically sculpted adult human hand with flattened palm, knuckle ridge,
 * 4 distinct tapered curled fingers (index, middle, ring, pinky), and angled opposable thumb.
 */
export function createSculptedHand(
  side: -1 | 1,
  skinMat: THREE.Material,
): THREE.Group {
  const hand = new THREE.Group();

  // Flattened sculpted palm loft
  const palmGeo = createSculptedLoft(
    [
      { y: -0.046, rx: 0.036, rz: 0.016, power: 2.6 }, // knuckles
      { y: -0.022, rx: 0.038, rz: 0.018, power: 2.5 }, // mid-palm
      { y: 0.004, rx: 0.031, rz: 0.019, power: 2.2 },  // wrist heel
    ],
    { radialSegments: 14 },
  );
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.position.set(0, -0.004, 0.004);
  hand.add(palm);

  // 4 distinct tapered slightly curled fingers
  const fingerSpecs = [
    { x: side * -0.024, len: 0.056, r: 0.0085, curl: 0.58 }, // index
    { x: side * -0.008, len: 0.062, r: 0.0088, curl: 0.64 }, // middle
    { x: side * 0.008, len: 0.057, r: 0.0082, curl: 0.7 },   // ring
    { x: side * 0.023, len: 0.046, r: 0.0072, curl: 0.76 },  // pinky
  ];

  for (const f of fingerSpecs) {
    const fRoot = new THREE.Group();
    fRoot.position.set(f.x, -0.048, 0.008);
    fRoot.rotation.x = f.curl * 0.52;

    const prox = new THREE.Mesh(new THREE.CapsuleGeometry(f.r, f.len * 0.44, 4, 7), skinMat);
    prox.position.y = -f.len * 0.24;
    fRoot.add(prox);

    const distPivot = new THREE.Group();
    distPivot.position.set(0, -f.len * 0.48, 0);
    distPivot.rotation.x = f.curl * 0.85;
    const dist = new THREE.Mesh(new THREE.CapsuleGeometry(f.r * 0.82, f.len * 0.36, 4, 7), skinMat);
    dist.position.y = -f.len * 0.2;
    distPivot.add(dist);
    fRoot.add(distPivot);
    hand.add(fRoot);
  }

  // Opposable angled thumb
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(side * -0.032, -0.022, 0.015);
  thumbPivot.rotation.set(0.32, side * 0.25, side * 0.55);
  const tProx = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.028, 4, 7), skinMat);
  tProx.position.y = -0.016;
  const tTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0086, 0.022, 4, 7), skinMat);
  tTip.position.set(side * 0.004, -0.036, 0.008);
  tTip.rotation.x = 0.38;
  thumbPivot.add(tProx, tTip);
  hand.add(thumbPivot);

  return hand;
}
