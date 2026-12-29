import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Smooth multi-octave 2D noise in [0, 1] used to clump grass and wild sedge organically
 * instead of scattering uniform confetti across the terrain.
 */
export function grassDensityNoise(x: number, z: number, seed = 0): number {
  const a = Math.sin(x * 0.21 + seed * 1.37) * Math.cos(z * 0.19 - seed * 0.83);
  const b = Math.sin((x * 0.43 - z * 0.37) + seed * 2.11) * 0.5;
  const c = Math.cos((x * 0.87 + z * 0.79) - seed * 3.07) * 0.25;
  return THREE.MathUtils.clamp((a + b + c) / 1.75 * 0.5 + 0.5, 0, 1);
}

function ensureVertexColor(
  geo: THREE.BufferGeometry,
  colorFn: (x: number, y: number, z: number, u: number, v: number) => [number, number, number],
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute | undefined;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = uv ? uv.getX(i) : 0.5;
    const v = uv ? uv.getY(i) : 0.5;
    const [r, gr, b] = colorFn(x, y, z, u, v);
    colors[i * 3] = r;
    colors[i * 3 + 1] = gr;
    colors[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function blendNormalsUpward(
  geo: THREE.BufferGeometry,
  centerY: number,
  upBias: number,
  radialWeight = 0.7,
): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const tmp = new THREE.Vector3();
  const cur = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    cur.set(norm.getX(i), norm.getY(i), norm.getZ(i));
    tmp.set(pos.getX(i), (pos.getY(i) - centerY) * 0.55 + upBias, pos.getZ(i)).normalize();
    cur.lerp(tmp, radialWeight).normalize();
    norm.setXYZ(i, cur.x, cur.y, cur.z);
  }
  norm.needsUpdate = true;
  return geo;
}

function mergeNonIndexed(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) {
    if (!parts.includes(g)) g.dispose();
  }
  for (const p of parts) p.dispose();
  if (!merged) {
    throw new Error('Failed to merge foliage geometries');
  }
  return merged;
}

/**
 * Builds a single curved, tapered, V-folded 3D grass blade (non-indexed BufferGeometry)
 * with baked root-to-tip natural color gradient so grass looks like physical blades,
 * never flat painted sticker billboards.
 */
function buildSingleGrassBlade(
  baseX: number,
  baseZ: number,
  yaw: number,
  height: number,
  baseWidth: number,
  curveDrop: number,
  twistRad: number,
  segments: number,
  toneShift: number,
  dryness: number,
): THREE.BufferGeometry {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  // Build vertex rows: 3 verts per level (left, center ridge, right) except tip (1 vert)
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];

  // Natural muted Russian meadow palette (avoids neon painted green)
  const baseR = THREE.MathUtils.clamp(0.14 + dryness * 0.08 + toneShift * 0.03, 0.08, 0.35);
  const baseG = THREE.MathUtils.clamp(0.21 + toneShift * 0.04, 0.12, 0.42);
  const baseB = THREE.MathUtils.clamp(0.08 + toneShift * 0.02, 0.04, 0.2);

  const midR = THREE.MathUtils.clamp(0.28 + dryness * 0.24 + toneShift * 0.05, 0.18, 0.68);
  const midG = THREE.MathUtils.clamp(0.42 + toneShift * 0.06 - dryness * 0.04, 0.26, 0.64);
  const midB = THREE.MathUtils.clamp(0.14 + dryness * 0.04, 0.08, 0.28);

  const tipR = THREE.MathUtils.clamp(0.48 + dryness * 0.26 + toneShift * 0.06, 0.32, 0.85);
  const tipG = THREE.MathUtils.clamp(0.56 + toneShift * 0.05 - dryness * 0.06, 0.34, 0.74);
  const tipB = THREE.MathUtils.clamp(0.2 + dryness * 0.08, 0.1, 0.36);

  const pushVert = (
    lx: number,
    ly: number,
    lz: number,
    u: number,
    v: number,
    nx: number,
    ny: number,
    nz: number,
  ) => {
    const rx = lx * cosY - lz * sinY + baseX;
    const rz = lx * sinY + lz * cosY + baseZ;
    positions.push(rx, ly, rz);
    uvs.push(u, v);

    // Smooth vertical gradient + subtle soil-root AO
    let r: number;
    let g: number;
    let b: number;
    if (v < 0.5) {
      const k = v * 2;
      r = THREE.MathUtils.lerp(baseR, midR, k);
      g = THREE.MathUtils.lerp(baseG, midG, k);
      b = THREE.MathUtils.lerp(baseB, midB, k);
    } else {
      const k = (v - 0.5) * 2;
      r = THREE.MathUtils.lerp(midR, tipR, k);
      g = THREE.MathUtils.lerp(midG, tipG, k);
      b = THREE.MathUtils.lerp(midB, tipB, k);
    }
    colors.push(r, g, b);

    // Blend blade normal strongly upward so sunlight glides smoothly across the meadow
    const wnx = nx * cosY - nz * sinY;
    const wnz = nx * sinY + nz * cosY;
    const nLen = Math.hypot(wnx, ny, wnz) || 1;
    normals.push(wnx / nLen, ny / nLen, wnz / nLen);
  };

  // Sample rows
  const rowWidth = (t: number) => baseWidth * Math.pow(Math.max(0, 1 - t), 0.78);
  const rowY = (t: number) => height * (t - 0.2 * curveDrop * t * t * t);
  const rowZ = (t: number) => height * curveDrop * 0.52 * Math.pow(Math.max(0, t), 1.85);

  const emitQuad = (
    a0: [number, number, number, number, number, number, number, number],
    a1: [number, number, number, number, number, number, number, number],
    b0: [number, number, number, number, number, number, number, number],
    b1: [number, number, number, number, number, number, number, number],
  ) => {
    pushVert(...a0);
    pushVert(...a1);
    pushVert(...b1);
    pushVert(...a0);
    pushVert(...b1);
    pushVert(...b0);
  };

  for (let s = 0; s < segments; s++) {
    const t0 = s / segments;
    const t1 = (s + 1) / segments;
    const w0 = rowWidth(t0) * 0.5;
    const w1 = rowWidth(t1) * 0.5;
    const y0 = rowY(t0);
    const y1 = rowY(t1);
    const z0 = rowZ(t0);
    const z1 = rowZ(t1);
    const ridge0 = w0 * 0.24;
    const ridge1 = w1 * 0.24;
    const tw0 = Math.sin(t0 * twistRad) * w0 * 0.35;
    const tw1 = Math.sin(t1 * twistRad) * w1 * 0.35;

    if (s === segments - 1) {
      // Taper cleanly to a pointed curved tip
      const tipX = Math.sin(twistRad) * baseWidth * 0.14;
      const tip: [number, number, number, number, number, number, number, number] = [
        tipX,
        y1,
        z1,
        0.5,
        1.0,
        0,
        0.92,
        0.38,
      ];
      const l0: [number, number, number, number, number, number, number, number] = [
        -w0,
        y0,
        z0 + tw0,
        0,
        t0,
        -0.36,
        0.78,
        0.52,
      ];
      const c0: [number, number, number, number, number, number, number, number] = [
        0,
        y0,
        z0 - ridge0,
        0.5,
        t0,
        0,
        0.84,
        0.54,
      ];
      const r0: [number, number, number, number, number, number, number, number] = [
        w0,
        y0,
        z0 - tw0,
        1,
        t0,
        0.36,
        0.78,
        0.52,
      ];
      pushVert(...l0);
      pushVert(...c0);
      pushVert(...tip);
      pushVert(...c0);
      pushVert(...r0);
      pushVert(...tip);
    } else {
      const l0: [number, number, number, number, number, number, number, number] = [
        -w0,
        y0,
        z0 + tw0,
        0,
        t0,
        -0.38,
        0.72,
        0.58,
      ];
      const c0: [number, number, number, number, number, number, number, number] = [
        0,
        y0,
        z0 - ridge0,
        0.5,
        t0,
        0,
        0.78,
        0.62,
      ];
      const r0: [number, number, number, number, number, number, number, number] = [
        w0,
        y0,
        z0 - tw0,
        1,
        t0,
        0.38,
        0.72,
        0.58,
      ];
      const l1: [number, number, number, number, number, number, number, number] = [
        -w1,
        y1,
        z1 + tw1,
        0,
        t1,
        -0.32,
        0.8,
        0.5,
      ];
      const c1: [number, number, number, number, number, number, number, number] = [
        0,
        y1,
        z1 - ridge1,
        0.5,
        t1,
        0,
        0.86,
        0.5,
      ];
      const r1: [number, number, number, number, number, number, number, number] = [
        w1,
        y1,
        z1 - tw1,
        1,
        t1,
        0.32,
        0.8,
        0.5,
      ];
      emitQuad(l0, c0, l1, c1);
      emitQuad(c0, r0, c1, r1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a subtle tapered dry grass seed panicle head on top of tall meadow stalks.
 */
function buildSeedPanicle(
  baseX: number,
  baseZ: number,
  yaw: number,
  stalkH: number,
  curveDrop: number,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tipZ = stalkH * curveDrop * 0.52;
  const tipY = stalkH * (1 - 0.2 * curveDrop);

  // Slender stem
  const stem = new THREE.CylinderGeometry(0.004, 0.008, stalkH, 4, 2);
  stem.translate(0, stalkH * 0.5, 0);
  const sPos = stem.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const py = sPos.getY(i);
    const t = THREE.MathUtils.clamp(py / stalkH, 0, 1);
    sPos.setY(i, stalkH * (t - 0.2 * curveDrop * t * t * t));
    sPos.setZ(i, sPos.getZ(i) + stalkH * curveDrop * 0.52 * Math.pow(t, 1.85));
  }
  stem.computeVertexNormals();
  parts.push(
    ensureVertexColor(stem, (_x, y) => {
      const t = THREE.MathUtils.clamp(y / stalkH, 0, 1);
      return [
        THREE.MathUtils.lerp(0.24, 0.56, t),
        THREE.MathUtils.lerp(0.32, 0.54, t),
        THREE.MathUtils.lerp(0.14, 0.26, t),
      ];
    }),
  );

  // Subtle elongated wheat-gold plume
  const head = new THREE.ConeGeometry(0.028, 0.16, 5, 1);
  head.rotateX(curveDrop * 0.55);
  head.translate(0, tipY + 0.06, tipZ + curveDrop * 0.03);
  parts.push(
    ensureVertexColor(head, (_x, _y, _z, _u, v) => [
      THREE.MathUtils.lerp(0.56, 0.78, v),
      THREE.MathUtils.lerp(0.5, 0.68, v),
      THREE.MathUtils.lerp(0.24, 0.36, v),
    ]),
  );

  const merged = mergeNonIndexed(parts);
  merged.rotateY(yaw);
  merged.translate(baseX, 0, baseZ);
  return merged;
}

/**
 * Builds realistic 3D curved grass blade clumps in three distinct height tiers.
 * Pivoted flush at bottom-center (y = 0) with baked root AO & natural muted meadow colors.
 */
export function buildGrassBladeClumpGeometry(
  variant: 'short' | 'medium' | 'tall',
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const seedBase = variant === 'short' ? 101 : variant === 'medium' ? 307 : 619;
  const bladeCount = variant === 'short' ? 11 : variant === 'medium' ? 13 : 14;
  const radius = variant === 'short' ? 0.28 : variant === 'medium' ? 0.34 : 0.4;
  const minH = variant === 'short' ? 0.16 : variant === 'medium' ? 0.34 : 0.68;
  const maxH = variant === 'short' ? 0.32 : variant === 'medium' ? 0.66 : 1.28;
  const baseW = variant === 'short' ? 0.038 : variant === 'medium' ? 0.044 : 0.052;
  const segs = variant === 'short' ? 2 : variant === 'medium' ? 3 : 4;

  for (let i = 0; i < bladeCount; i++) {
    const k = seedBase + i * 7.13;
    const ang = (i / bladeCount) * Math.PI * 2 + (hash01(k * 1.9) - 0.5) * 0.6;
    const dist = Math.pow(hash01(k * 3.1), 0.72) * radius;
    const bx = Math.cos(ang) * dist;
    const bz = Math.sin(ang) * dist;
    const yaw = ang + (hash01(k * 5.7) - 0.5) * 1.4;
    const h = THREE.MathUtils.lerp(minH, maxH, hash01(k * 2.3));
    const width = baseW * (0.76 + hash01(k * 4.7) * 0.58);
    const curveDrop =
      variant === 'short'
        ? 0.35 + hash01(k * 8.1) * 0.42
        : variant === 'medium'
          ? 0.42 + hash01(k * 8.1) * 0.58
          : 0.48 + hash01(k * 8.1) * 0.72;
    const twist = (hash01(k * 6.3) - 0.5) * 1.2;
    const toneShift = hash01(k * 9.7) - 0.5;
    const dryness = hash01(k * 11.3) > 0.76 ? 0.65 + hash01(k * 12.1) * 0.35 : hash01(k * 13.7) * 0.25;

    parts.push(buildSingleGrassBlade(bx, bz, yaw, h, width, curveDrop, twist, segs, toneShift, dryness));
  }

  // Tall lakeside meadow sedge includes 2-3 fine wheat-gold seed stalks
  if (variant === 'tall') {
    for (let s = 0; s < 3; s++) {
      const k = 900 + s * 17.3;
      const ang = (s / 3) * Math.PI * 2 + hash01(k * 1.7) * 1.2;
      const dist = 0.08 + hash01(k * 2.9) * 0.16;
      parts.push(
        buildSeedPanicle(
          Math.cos(ang) * dist,
          Math.sin(ang) * dist,
          ang + (hash01(k * 4.1) - 0.5) * 0.7,
          0.95 + hash01(k * 5.3) * 0.46,
          0.32 + hash01(k * 6.7) * 0.35,
        ),
      );
    }
  }

  return mergeNonIndexed(parts);
}

/**
 * Helper to create a curved tapered woody branch/limb tube segment.
 */
function buildTaperedBranch(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const cos = Math.cos(v);
      const sin = Math.sin(v);
      positions.push(
        p.x + r * (cos * N.x + sin * B.x),
        p.y + r * (cos * N.y + sin * B.y),
        p.z + r * (cos * N.z + sin * B.z),
      );
      uvs.push(j / radialSegs, t * 2.5);
    }
  }

  const row = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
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
 * Builds a realistic root-flared Russian spruce/pine trunk with visible 3D woody
 * buttress roots and tiered primary bough arms extending beneath each needle whorl.
 * Height frame: y = -0.2 .. 7.7 m (1:1 aligned with buildSpruceCanopyGeometry).
 */
export function buildSpruceTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Slightly bowed natural main stem
  const pts = [
    new THREE.Vector2(0.46, -0.22),
    new THREE.Vector2(0.32, 0.28),
    new THREE.Vector2(0.24, 1.1),
    new THREE.Vector2(0.2, 2.5),
    new THREE.Vector2(0.15, 4.1),
    new THREE.Vector2(0.1, 5.7),
    new THREE.Vector2(0.055, 7.1),
    new THREE.Vector2(0.02, 7.75),
  ];
  const trunk = new THREE.LatheGeometry(pts, 9);
  const tPos = trunk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const py = tPos.getY(i);
    const bendX = Math.sin(py * 0.42) * 0.06;
    const bendZ = Math.cos(py * 0.31) * 0.04;
    tPos.setX(i, tPos.getX(i) + bendX);
    tPos.setZ(i, tPos.getZ(i) + bendZ);
  }
  trunk.computeVertexNormals();
  parts.push(trunk);

  // 4 flared surface buttress roots anchoring trunk firmly into slopes
  for (let r = 0; r < 4; r++) {
    const ang = (r / 4) * Math.PI * 2 + hash01(r * 13.7) * 0.65;
    const cx = Math.cos(ang);
    const cz = Math.sin(ang);
    parts.push(
      buildTaperedBranch(
        [
          new THREE.Vector3(cx * 0.14, 0.55, cz * 0.14),
          new THREE.Vector3(cx * 0.36, 0.14, cz * 0.36),
          new THREE.Vector3(cx * 0.62, -0.18, cz * 0.62),
        ],
        0.13,
        0.04,
        3,
        5,
      ),
    );
  }

  // Real 3D woody primary bough stubs radiating under the lower/mid needle whorls
  const limbTiers: Array<[number, number, number]> = [
    [1.75, 5, 2.05],
    [2.75, 5, 1.75],
    [3.85, 4, 1.38],
    [4.95, 4, 0.98],
  ];
  for (let ti = 0; ti < limbTiers.length; ti++) {
    const [y, cnt, reach] = limbTiers[ti];
    for (let j = 0; j < cnt; j++) {
      const k = ti * 31 + j * 11;
      const ang = (j / cnt) * Math.PI * 2 + ti * 0.72 + (hash01(k) - 0.5) * 0.35;
      const len = reach * (0.82 + hash01(k * 1.9) * 0.28);
      const droop = 0.28 + (1 - ti / limbTiers.length) * 0.28;
      const cx = Math.cos(ang);
      const cz = Math.sin(ang);
      parts.push(
        buildTaperedBranch(
          [
            new THREE.Vector3(cx * 0.08, y, cz * 0.08),
            new THREE.Vector3(cx * len * 0.52, y - droop * 0.45, cz * len * 0.52),
            new THREE.Vector3(cx * len, y - droop * 0.22, cz * len),
          ],
          Math.max(0.032, 0.068 - ti * 0.011),
          0.016,
          3,
          4,
        ),
      );
    }
  }

  return mergeNonIndexed(parts);
}

/**
 * Builds a single gently arching 3D drooping spruce bough frond card textured with
 * a crisp horizontal needle-spray alpha cutout (uv.v=0 at trunk, uv.v=1 at outer tip).
 */
function buildDroopingBoughFrond(
  width: number,
  length: number,
  droop: number,
  archUpTip: number,
  yaw: number,
  pitch: number,
  roll: number,
  anchorY: number,
  radialOffset: number,
  tierNorm: number,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 2, 3);
  // Orient so v=0 (bottom of plane) sits at trunk (z=0) and v=1 extends outward along +Z
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, length * 0.5);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const t = THREE.MathUtils.clamp(pz / length, 0, 1); // 0=trunk, 1=outer tip
    const side = Math.abs(px) / (width * 0.5 + 1e-4);

    // Natural catenary droop with slight upturned tip & gentle concave V-cup
    const droopY = -Math.sin(t * Math.PI * 0.85) * droop + Math.pow(t, 2.4) * archUpTip;
    const cupY = -side * side * 0.14 * (0.35 + t * 0.65);
    pos.setY(i, droopY + cupY);

    // Baked vertical + radial AO: deep dark pine interior, bright sunlit outer needle tips
    const ao =
      THREE.MathUtils.lerp(0.36, 1.0, Math.pow(t, 0.72)) *
      THREE.MathUtils.lerp(0.76, 1.08, tierNorm) *
      THREE.MathUtils.lerp(0.92, 1.05, side * 0.5);
    colors[i * 3] = Math.min(1.12, ao * (0.94 + tierNorm * 0.08));
    colors[i * 3 + 1] = Math.min(1.15, ao * (1.0 + tierNorm * 0.04));
    colors[i * 3 + 2] = Math.min(1.06, ao * 0.92);

    // Ensure v=0 at trunk, v=1 at tip matches spruce spray texture orientation
    uv.setY(i, 1 - t);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.rotateZ(roll);
  geo.rotateX(pitch);
  geo.translate(0, 0, radialOffset);
  geo.rotateY(yaw);
  geo.translate(0, anchorY, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a volumetric multi-tiered drooping 3D spruce/pine crown (9 staggered whorls +
 * upright spire leader fronds). Eliminates the flat X-billboard look from every camera angle!
 */
export function buildSpruceCanopyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const whorls: Array<[number, number, number, number, number]> = [
    // [y, count, width, length, droop]
    [1.72, 6, 1.75, 2.55, 0.78],
    [2.32, 6, 1.65, 2.35, 0.68],
    [2.95, 5, 1.52, 2.12, 0.58],
    [3.58, 5, 1.4, 1.9, 0.5],
    [4.24, 5, 1.24, 1.65, 0.42],
    [4.88, 4, 1.1, 1.42, 0.34],
    [5.52, 4, 0.94, 1.16, 0.25],
    [6.16, 4, 0.76, 0.9, 0.16],
    [6.76, 3, 0.6, 0.66, 0.08],
  ];

  for (let wi = 0; wi < whorls.length; wi++) {
    const [y, cnt, w, len, droop] = whorls[wi];
    const tierNorm = wi / (whorls.length - 1);
    for (let j = 0; j < cnt; j++) {
      const k = wi * 43 + j * 17;
      const yaw = (j / cnt) * Math.PI * 2 + wi * 0.69 + (hash01(k) - 0.5) * 0.36;
      const lVar = len * (0.82 + hash01(k * 1.9) * 0.36);
      const wVar = w * (0.86 + hash01(k * 2.7) * 0.28);
      const pitch = 0.08 - tierNorm * 0.24 + (hash01(k * 3.1) - 0.5) * 0.14;
      const roll = (hash01(k * 4.3) - 0.5) * 0.28;
      const yVar = y + (hash01(k * 5.9) - 0.5) * 0.18;
      parts.push(
        buildDroopingBoughFrond(
          wVar,
          lVar,
          droop * (0.82 + hash01(k * 6.3) * 0.34),
          0.18 + tierNorm * 0.14,
          yaw,
          pitch,
          roll,
          yVar,
          0.06,
          tierNorm,
        ),
      );
    }
  }

  // Upright narrow spruce leader spire crown at the very apex
  for (let s = 0; s < 3; s++) {
    const spire = new THREE.PlaneGeometry(0.68, 1.38, 1, 2);
    spire.translate(0, 0.62, 0);
    spire.rotateY((s / 3) * Math.PI + 0.3);
    spire.translate(0, 6.85, 0);
    spire.computeVertexNormals();
    parts.push(
      ensureVertexColor(spire, (_x, py) => {
        const t = THREE.MathUtils.clamp((py - 6.8) / 1.4, 0, 1);
        const shade = THREE.MathUtils.lerp(0.84, 1.12, t);
        return [shade, shade * 1.02, shade * 0.94];
      }),
    );
  }

  const merged = mergeNonIndexed(parts);
  return blendNormalsUpward(merged, 3.8, 2.8, 0.62);
}

/**
 * Shared branch tips for silver birch trunk & foliage clusters so leafy clusters always
 * wrap organically around real forked woody limbs.
 */
const BIRCH_CROWN_BRANCH_ANCHORS: Array<[number, number, number, number]> = [
  // [x, y, z, clusterRadiusScale]
  [-1.12, 4.15, 0.48, 1.0],
  [1.04, 4.35, 0.54, 1.05],
  [0.24, 4.25, -1.08, 0.95],
  [-0.55, 5.15, -0.72, 1.08],
  [0.68, 5.35, -0.44, 1.0],
  [-0.78, 5.45, 0.68, 0.98],
  [0.54, 5.65, 0.78, 0.96],
  [-0.14, 6.28, -0.1, 1.05],
];

/**
 * Builds a graceful slightly curved Russian silver-birch trunk with dark flared base,
 * ascending forked upper limbs, and slender spreading secondary branches.
 */
export function buildBirchTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Graceful slightly sinuous main trunk
  parts.push(
    buildTaperedBranch(
      [
        new THREE.Vector3(0, -0.22, 0),
        new THREE.Vector3(0.05, 0.95, 0.02),
        new THREE.Vector3(0.11, 2.15, -0.04),
        new THREE.Vector3(0.04, 3.45, 0.05),
        new THREE.Vector3(-0.08, 4.95, 0.02),
        new THREE.Vector3(-0.14, 6.18, -0.08),
      ],
      0.26,
      0.045,
      8,
      8,
    ),
  );

  // Subtle surface buttress flares
  for (let r = 0; r < 3; r++) {
    const ang = (r / 3) * Math.PI * 2 + 0.4;
    const cx = Math.cos(ang);
    const cz = Math.sin(ang);
    parts.push(
      buildTaperedBranch(
        [
          new THREE.Vector3(cx * 0.09, 0.4, cz * 0.09),
          new THREE.Vector3(cx * 0.28, 0.06, cz * 0.28),
          new THREE.Vector3(cx * 0.46, -0.2, cz * 0.46),
        ],
        0.095,
        0.03,
        3,
        5,
      ),
    );
  }

  // Forked ascending primary & secondary limbs leading directly to canopy cluster anchors
  const forkStarts: Array<[number, number, number]> = [
    [0.05, 2.95, 0.03],
    [0.04, 3.15, 0.04],
    [0.05, 3.05, -0.02],
    [-0.02, 3.9, 0.02],
    [-0.01, 4.05, 0.03],
    [-0.04, 4.25, 0.04],
    [-0.05, 4.45, 0.03],
    [-0.09, 5.15, 0.0],
  ];

  for (let i = 0; i < BIRCH_CROWN_BRANCH_ANCHORS.length; i++) {
    const [tx, ty, tz] = BIRCH_CROWN_BRANCH_ANCHORS[i];
    const [sx, sy, sz] = forkStarts[i];
    parts.push(
      buildTaperedBranch(
        [
          new THREE.Vector3(sx, sy, sz),
          new THREE.Vector3(
            THREE.MathUtils.lerp(sx, tx, 0.52) + (hash01(i * 19.3) - 0.5) * 0.22,
            THREE.MathUtils.lerp(sy, ty, 0.56),
            THREE.MathUtils.lerp(sz, tz, 0.52) + (hash01(i * 23.1) - 0.5) * 0.22,
          ),
          new THREE.Vector3(tx, ty, tz),
        ],
        i < 3 ? 0.085 : 0.056,
        0.018,
        4,
        5,
      ),
    );
  }

  return mergeNonIndexed(parts);
}

/**
 * Builds a domed curved foliage cluster card patch for volumetric broadleaf tree crowns.
 */
function buildCurvedLeafClusterCard(
  sizeW: number,
  sizeH: number,
  domeDepth: number,
  centerY: number,
  cx: number,
  cy: number,
  cz: number,
  yaw: number,
  pitch: number,
  roll: number,
  aoBase: number,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(sizeW, sizeH, 2, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i) / (sizeW * 0.5);
    const ly = pos.getY(i) / (sizeH * 0.5);
    const r2 = lx * lx + ly * ly;
    pos.setZ(i, (1 - r2 * 0.55) * domeDepth);
  }
  geo.rotateZ(roll);
  geo.rotateX(pitch);
  geo.rotateY(yaw);
  geo.translate(cx, cy, cz);
  geo.computeVertexNormals();

  return ensureVertexColor(geo, (x, y, z) => {
    const distFromCore = Math.hypot(x, (y - centerY) * 0.85, z);
    const radialLit = THREE.MathUtils.clamp(distFromCore / 2.3, 0, 1);
    const heightLit = THREE.MathUtils.clamp((y - 3.1) / 3.4, 0, 1);
    const shade = THREE.MathUtils.clamp(aoBase + radialLit * 0.34 + heightLit * 0.38, 0.36, 1.14);
    return [shade * (0.96 + heightLit * 0.08), shade * 1.02, shade * 0.88];
  });
}

/**
 * Builds an airy, asymmetric 3D volumetric silver-birch / alder crown from 24 curved
 * multi-angle twig-leaf cluster cards anchored around the real forked branches.
 */
export function buildBirchCanopyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const centerY = 4.9;

  for (let i = 0; i < BIRCH_CROWN_BRANCH_ANCHORS.length; i++) {
    const [ax, ay, az, sc] = BIRCH_CROWN_BRANCH_ANCHORS[i];
    const baseYaw = Math.atan2(ax, az);
    // 3 intersecting tilted curved sub-clusters per branch tip = rich 3D volume from all angles!
    for (let c = 0; c < 3; c++) {
      const k = i * 37 + c * 13;
      const ox = ax + (hash01(k * 1.7) - 0.5) * 0.65;
      const oy = ay + (hash01(k * 2.3) - 0.38) * 0.62;
      const oz = az + (hash01(k * 2.9) - 0.5) * 0.65;
      const w = (1.72 + hash01(k * 4.1) * 0.68) * sc;
      const h = (1.62 + hash01(k * 5.3) * 0.65) * sc;
      const yaw = baseYaw + (c * Math.PI) / 3 + (hash01(k * 6.7) - 0.5) * 0.48;
      const pitch = -0.35 + hash01(k * 7.3) * 0.72;
      const roll = (hash01(k * 8.1) - 0.5) * 0.65;
      parts.push(
        buildCurvedLeafClusterCard(w, h, 0.28, centerY, ox, oy, oz, yaw, pitch, roll, 0.42),
      );
    }
  }

  const merged = mergeNonIndexed(parts);
  return blendNormalsUpward(merged, centerY, 2.2, 0.68);
}

/**
 * Builds a lush domed riverside shrub from 8 curved arching fan cards (no sharp X planes).
 */
export function buildLayeredBushGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const k = 400 + i * 19;
    const yaw = (i / 8) * Math.PI * 2 + (hash01(k) - 0.5) * 0.35;
    const tiltOut = 0.28 + hash01(k * 2.1) * 0.32;
    const w = 1.25 + hash01(k * 3.7) * 0.4;
    const h = 1.15 + hash01(k * 4.3) * 0.38;
    const r = 0.2 + hash01(k * 5.1) * 0.16;

    const geo = new THREE.PlaneGeometry(w, h, 2, 2);
    geo.translate(0, h * 0.46, 0);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const py = THREE.MathUtils.clamp(pos.getY(v) / h, 0, 1);
      const px = pos.getX(v) / (w * 0.5);
      // Arch gracefully outward like real willow/alder branches
      pos.setZ(v, pos.getZ(v) + Math.pow(py, 1.55) * 0.28 - px * px * 0.12);
    }
    geo.rotateX(tiltOut);
    geo.translate(0, 0, r);
    geo.rotateY(yaw);
    geo.computeVertexNormals();
    parts.push(
      ensureVertexColor(geo, (_x, y) => {
        const t = THREE.MathUtils.clamp(y / h, 0, 1);
        const ao = THREE.MathUtils.lerp(0.45, 1.06, Math.pow(t, 0.72));
        return [ao * 0.96, ao * 1.02, ao * 0.9];
      }),
    );
  }
  const merged = mergeNonIndexed(parts);
  return blendNormalsUpward(merged, 0.48, 1.0, 0.65);
}
