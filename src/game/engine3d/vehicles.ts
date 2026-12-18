import * as THREE from 'three';
import { VEHICLE_BY_ID } from '../data/catalog';
import type { VehicleClass, VehicleDamageState } from '../types';
import type { TextureBundle } from './textures';

export interface VehicleRig {
  root: THREE.Group;
  chassis: THREE.Group;
  wheels: THREE.Object3D[];
  wheelKnuckles: THREE.Object3D[];
  wheelRestY: number[];
  wheelFlatDrop: number[];
  damageTilt: { dropY: number; pitch: number; roll: number };
  rudders: THREE.Object3D[];
  propeller: THREE.Object3D | null;
  steeringWheel: THREE.Object3D;
  cockpitCameraPos: THREE.Vector3;
  setNightLights: (nightFactor: number) => void;
  setBraking?: (braking: boolean) => void;
  setDriverSeated: (seated: boolean) => void;
  setFirstPersonDriverHidden: (hidden: boolean) => void;
  setDriverSteer: (steerNorm: number) => void;
  applyDamageVisuals: (damage: VehicleDamageState) => void;
}

type VehicleTexSubset = Pick<
  TextureBundle,
  | 'contactShadowMap'
  | 'tireTreadMap'
  | 'tireTreadNormal'
  | 'vehicleGrilleMap'
  | 'vehicleGrilleNormal'
  | 'headlightLensMap'
  | 'taillightLensMap'
  | 'licensePlateMap'
  | 'dashboardClusterMap'
  | 'galvanizedMap'
  | 'fabricMap'
>;

/**
 * Builds an oriented rectangular structural pillar or strut between two 3D points
 * (replaces toy-like cylindrical tubes for car A/B/C pillars and wiper arms).
 */
function createStrutBetween(
  p0: [number, number, number],
  p1: [number, number, number],
  width: number,
  depth: number,
  material: THREE.Material,
): THREE.Mesh {
  const a = new THREE.Vector3(p0[0], p0[1], p0[2]);
  const b = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.BoxGeometry(width, len, depth);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

/**
 * Creates a curved tubular bar/railing/snorkel/rollcage using TubeGeometry.
 */
function createTubeFromPoints(
  points: Array<[number, number, number]>,
  radius: number,
  material: THREE.Material,
  tubularSegments = 16,
  radialSegments = 8,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Builds a single sloped planar quad between 4 3D vertices (for crisp flush automotive glass,
 * curved roof sheets, and interior headliners without solid-block artifacts).
 */
function createQuadMesh(
  verts: Array<[number, number, number]>,
  material: THREE.Material,
  uvs: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
): THREE.Mesh {
  const pos = new Float32Array([
    ...verts[0],
    ...verts[1],
    ...verts[2],
    ...verts[0],
    ...verts[2],
    ...verts[3],
  ]);
  const uvArr = new Float32Array([
    ...uvs[0],
    ...uvs[1],
    ...uvs[2],
    ...uvs[0],
    ...uvs[2],
    ...uvs[3],
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

/**
 * Builds a realistic framed automotive greenhouse (sloped windshield, side windows,
 * rear backlight, slim structural pillars, thin sculpted roof skin + headliner, and wipers)
 * so both exterior silhouette and 1st-person cockpit view look authentic.
 */
function addFramedGreenhouse(
  parent: THREE.Object3D,
  opts: {
    baseY: number;
    height: number;
    frontZ: number;
    rearZ: number;
    roofFrontZ: number;
    roofRearZ: number;
    bottomHalfW: number;
    topHalfW: number;
    midPillarZ?: number;
    rearQuarterZ?: number;
    bodyMat: THREE.Material;
    trimMat: THREE.Material;
    windshieldMat: THREE.Material;
    sideGlassMat: THREE.Material;
    headlinerMat: THREE.Material;
    wiperBaseY: number;
    wiperZ: number;
  },
): void {
  const {
    baseY,
    height,
    frontZ,
    rearZ,
    roofFrontZ,
    roofRearZ,
    bottomHalfW,
    topHalfW,
    midPillarZ,
    rearQuarterZ,
    bodyMat,
    trimMat,
    windshieldMat,
    sideGlassMat,
    headlinerMat,
    wiperBaseY,
    wiperZ,
  } = opts;
  const topY = baseY + height;

  // Front windshield glass (ultra-clear low-opacity laminated glass for clean cockpit view)
  const ws = createQuadMesh(
    [
      [-bottomHalfW * 0.96, baseY + 0.02, frontZ],
      [bottomHalfW * 0.96, baseY + 0.02, frontZ],
      [topHalfW * 0.95, topY - 0.02, roofFrontZ],
      [-topHalfW * 0.95, topY - 0.02, roofFrontZ],
    ],
    windshieldMat,
  );
  ws.renderOrder = 2;
  parent.add(ws);

  // Rear window glass
  const rw = createQuadMesh(
    [
      [bottomHalfW * 0.95, baseY + 0.02, rearZ],
      [-bottomHalfW * 0.95, baseY + 0.02, rearZ],
      [-topHalfW * 0.94, topY - 0.02, roofRearZ],
      [topHalfW * 0.94, topY - 0.02, roofRearZ],
    ],
    sideGlassMat,
  );
  rw.renderOrder = 2;
  parent.add(rw);

  // Left and right side window panes + black rubber window moldings + slim structural pillars
  [-1, 1].forEach((side) => {
    const bx = side * (bottomHalfW - 0.015);
    const tx = side * (topHalfW - 0.015);

    const sideGlass = createQuadMesh(
      side > 0
        ? [
            [bx, baseY + 0.02, frontZ - 0.03],
            [bx, baseY + 0.02, rearZ + 0.03],
            [tx, topY - 0.02, roofRearZ + 0.03],
            [tx, topY - 0.02, roofFrontZ - 0.03],
          ]
        : [
            [bx, baseY + 0.02, rearZ + 0.03],
            [bx, baseY + 0.02, frontZ - 0.03],
            [tx, topY - 0.02, roofFrontZ - 0.03],
            [tx, topY - 0.02, roofRearZ + 0.03],
          ],
      sideGlassMat,
    );
    sideGlass.renderOrder = 2;
    parent.add(sideGlass);

    // Lower rubber window beltline weatherstrip
    parent.add(createStrutBetween([bx, baseY + 0.015, frontZ], [bx, baseY + 0.015, rearZ], 0.026, 0.026, trimMat));
    // Upper roof rail cantrail
    parent.add(createStrutBetween([tx, topY, roofFrontZ], [tx, topY, roofRearZ], 0.045, 0.045, bodyMat));

    // A-pillar (slim structural beam so cockpit view is clear & natural)
    parent.add(createStrutBetween([bx, baseY, frontZ], [tx, topY, roofFrontZ], 0.042, 0.048, bodyMat));
    // B-pillar (center door divider)
    if (midPillarZ !== undefined) {
      parent.add(
        createStrutBetween(
          [bx, baseY, midPillarZ],
          [tx, topY, midPillarZ - 0.05],
          0.04,
          0.058,
          trimMat,
        ),
      );
    }
    // Optional C-pillar before D-pillar on 4x4 / wagon
    if (rearQuarterZ !== undefined) {
      parent.add(
        createStrutBetween(
          [bx, baseY, rearQuarterZ],
          [tx, topY, rearQuarterZ - 0.04],
          0.042,
          0.068,
          bodyMat,
        ),
      );
    }
    // Rear pillar (C or D pillar)
    parent.add(createStrutBetween([bx, baseY, rearZ], [tx, topY, roofRearZ], 0.048, 0.072, bodyMat));

    // Windshield wiper arm + rubber blade at base of windshield
    const wiperPivotX = side > 0 ? 0.34 : -0.14;
    parent.add(
      createStrutBetween(
        [wiperPivotX, wiperBaseY, wiperZ],
        [wiperPivotX - 0.38, wiperBaseY + 0.11, wiperZ - 0.11],
        0.014,
        0.014,
        trimMat,
      ),
    );
  });

  // Thin sculpted outer roof sheet + dark interior headliner (zero bulging capsule blobs!)
  const roofShape = new THREE.Shape();
  const roofLen = roofFrontZ - roofRearZ;
  roofShape.moveTo(-roofLen * 0.5, 0);
  roofShape.lineTo(roofLen * 0.5, 0);
  roofShape.quadraticCurveTo(roofLen * 0.52, 0.042, roofLen * 0.42, 0.046);
  roofShape.lineTo(-roofLen * 0.42, 0.046);
  roofShape.quadraticCurveTo(-roofLen * 0.52, 0.042, -roofLen * 0.5, 0);

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: topHalfW * 1.94,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -topHalfW * 0.97);
  roofGeo.rotateY(-Math.PI / 2);
  const roofMesh = new THREE.Mesh(roofGeo, bodyMat);
  roofMesh.position.set(0, topY - 0.005, (roofFrontZ + roofRearZ) * 0.5);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  parent.add(roofMesh);

  // Dark headliner trim plate + interior rearview mirror
  const headliner = new THREE.Mesh(
    new THREE.BoxGeometry(topHalfW * 1.76, 0.014, roofLen * 0.9),
    headlinerMat,
  );
  headliner.position.set(0, topY - 0.012, (roofFrontZ + roofRearZ) * 0.5);
  const rvStem = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.036, 0.016), trimMat);
  rvStem.position.set(0, topY - 0.03, roofFrontZ - 0.035);
  const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.036, 0.018), trimMat);
  rvMirror.position.set(0, topY - 0.052, roofFrontZ - 0.045);
  parent.add(headliner, rvStem, rvMirror);
}

/**
 * Adds a genuinely hollow, dry, lifelike automotive cockpit interior:
 * carpeted floor pan, rubber footwell mats, sloped firewall with 3 pedals,
 * inner door cards (armrests, chrome latches, map pockets, speaker grilles),
 * B-pillar seatbelts, center tunnel with handbrake, cupholders & leather-booted shifter,
 * full dashboard with glovebox, air vents, radio/HVAC dials, illuminated gauge binnacle,
 * column stalks, steering wheel, sun visors, contoured bucket seats & rear bench!
 */
interface CockpitDriverController {
  setDriverSeated: (seated: boolean) => void;
  setFirstPersonDriverHidden: (hidden: boolean) => void;
  setDriverSteer: (steerNorm: number) => void;
}

function addDetailedCockpit(
  parent: THREE.Object3D,
  opts: {
    floorY: number;
    seatZ: number;
    seatSpreadX: number;
    dashZ: number;
    dashY: number;
    dashW: number;
    cabinHalfW?: number;
    cabinFrontZ?: number;
    cabinRearZ?: number;
    hasRearBench?: boolean;
    visorY?: number;
    seatMat: THREE.Material;
    darkTrimMat: THREE.Material;
    dashClusterMat: THREE.Material;
    chromeMat: THREE.Material;
    steeringWheel: THREE.Object3D;
  },
): CockpitDriverController {
  const {
    floorY,
    seatZ,
    seatSpreadX,
    dashZ,
    dashY,
    dashW,
    cabinHalfW = dashW * 0.5 + 0.03,
    cabinFrontZ = dashZ + 0.28,
    cabinRearZ = seatZ - 0.92,
    hasRearBench = true,
    visorY = dashY + 0.52,
    seatMat,
    darkTrimMat,
    dashClusterMat,
    chromeMat,
    steeringWheel,
  } = opts;

  const carpetMat = new THREE.MeshStandardMaterial({ color: 0x16191a, roughness: 0.97, metalness: 0.0 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x0e1011, roughness: 0.92, metalness: 0.04 });
  const doorCardMat = new THREE.MeshStandardMaterial({ color: 0x24282b, roughness: 0.86, metalness: 0.08 });
  const woodAccentMat = new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.52, metalness: 0.1 });
  const cabinLen = Math.max(1.2, cabinFrontZ - cabinRearZ);
  const cabinMidZ = (cabinFrontZ + cabinRearZ) * 0.5;

  // 1. Dark acoustic carpeted cabin floor pan + front rubber floor mats
  const floorPan = new THREE.Mesh(
    new THREE.BoxGeometry(cabinHalfW * 1.96, 0.045, cabinLen),
    carpetMat,
  );
  floorPan.position.set(0, floorY - 0.02, cabinMidZ);
  floorPan.receiveShadow = true;
  parent.add(floorPan);

  [-seatSpreadX, seatSpreadX].forEach((sx) => {
    const mat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.012, 0.48), rubberMat);
    mat.position.set(sx, floorY + 0.008, dashZ - 0.22);
    parent.add(mat);
  });

  // 2. Front firewall bulkhead + driver pedal box (clutch, brake, accelerator)
  const firewall = new THREE.Mesh(
    new THREE.BoxGeometry(cabinHalfW * 1.92, Math.max(0.36, dashY - floorY), 0.05),
    carpetMat,
  );
  firewall.position.set(0, (floorY + dashY) * 0.5, cabinFrontZ - 0.02);
  parent.add(firewall);

  const pedalOffsets: Array<[number, number, number]> = [
    [seatSpreadX + 0.11, 0.055, 0.09],
    [seatSpreadX + 0.01, 0.065, 0.085],
    [seatSpreadX - 0.09, 0.048, 0.13],
  ];
  pedalOffsets.forEach(([px, pw, ph]) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.14, 0.014), darkTrimMat);
    arm.position.set(px, floorY + 0.18, cabinFrontZ - 0.09);
    arm.rotation.x = 0.32;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.014), chromeMat);
    pad.position.set(px, floorY + 0.115, cabinFrontZ - 0.125);
    pad.rotation.x = -0.35;
    parent.add(arm, pad);
  });

  // 3. Detailed Inner Door Cards (upholstered panel, armrest, chrome opener latch, window crank, pocket, speaker)
  const doorMidZ = (cabinFrontZ + Math.max(cabinRearZ, seatZ - 0.46)) * 0.5;
  const doorSpan = Math.max(0.9, cabinFrontZ - Math.max(cabinRearZ, seatZ - 0.52));
  [-1, 1].forEach((side) => {
    const dx = side * (cabinHalfW - 0.055);
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.036, Math.max(0.34, dashY - floorY + 0.04), doorSpan), doorCardMat);
    card.position.set(dx, (floorY + dashY) * 0.5 + 0.01, doorMidZ);

    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.46), darkTrimMat);
    armrest.position.set(dx - side * 0.032, floorY + 0.32, seatZ + 0.18);

    const doorLatch = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.085), chromeMat);
    doorLatch.position.set(dx - side * 0.02, dashY - 0.07, seatZ + 0.34);

    const mapPocket = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.36), rubberMat);
    mapPocket.position.set(dx - side * 0.022, floorY + 0.12, seatZ + 0.24);

    const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.018, 12), rubberMat);
    speaker.rotation.z = Math.PI / 2;
    speaker.position.set(dx - side * 0.018, floorY + 0.16, cabinFrontZ - 0.22);

    // B-pillar seatbelt strap anchor
    const beltStrap = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.56, 0.038), rubberMat);
    beltStrap.position.set(dx - side * 0.015, floorY + 0.48, seatZ - 0.32);
    beltStrap.rotation.x = 0.08;

    parent.add(card, armrest, doorLatch, mapPocket, speaker, beltStrap);
  });

  // 4. Contoured automotive front bucket seats + bolsters + rounded headrests + seatbelt buckles
  [-seatSpreadX, seatSpreadX].forEach((sx) => {
    const baseRail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.4), rubberMat);
    baseRail.position.set(sx, floorY + 0.025, seatZ - 0.02);
    const cushion = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.24, 4, 10), seatMat);
    cushion.rotation.x = Math.PI / 2;
    cushion.scale.set(1.18, 1.0, 0.36);
    cushion.position.set(sx, floorY + 0.085, seatZ);
    const backrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.36, 4, 10), seatMat);
    backrest.scale.set(1.12, 1.0, 0.34);
    backrest.rotation.x = -0.18;
    backrest.position.set(sx, floorY + 0.36, seatZ - 0.22);
    const headrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.09, 4, 10), seatMat);
    headrest.rotation.z = Math.PI / 2;
    headrest.scale.set(0.85, 1.0, 0.62);
    headrest.position.set(sx, floorY + 0.67, seatZ - 0.27);
    parent.add(baseRail, cushion, backrest, headrest);
  });

  // 5. Rear passenger bench & parcel shelf (visible through rear & side windows)
  if (hasRearBench && cabinRearZ < seatZ - 0.62) {
    const rearZ = cabinRearZ + 0.32;
    const benchCushion = new THREE.Mesh(new THREE.BoxGeometry(cabinHalfW * 1.66, 0.12, 0.44), seatMat);
    benchCushion.position.set(0, floorY + 0.08, rearZ + 0.14);
    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(cabinHalfW * 1.64, 0.46, 0.13), seatMat);
    benchBack.position.set(0, floorY + 0.34, rearZ - 0.08);
    benchBack.rotation.x = -0.16;
    const parcelShelf = new THREE.Mesh(new THREE.BoxGeometry(cabinHalfW * 1.72, 0.03, 0.28), carpetMat);
    parcelShelf.position.set(0, dashY + 0.02, cabinRearZ + 0.1);
    parent.add(benchCushion, benchBack, parcelShelf);
    [-0.44, 0.44].forEach((hx) => {
      const rHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.08), seatMat);
      rHead.position.set(hx, floorY + 0.6, rearZ - 0.12);
      parent.add(rHead);
    });
  }

  // 6. Sculpted Dashboard, Glovebox, Center Air Vents, Radio/HVAC Dials & Illuminated Instrument Binnacle
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(dashW, 0.1, 0.36), darkTrimMat);
  dashUpper.position.set(0, dashY + 0.03, dashZ + 0.03);
  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(dashW * 0.96, 0.18, 0.24), doorCardMat);
  dashLower.position.set(0, dashY - 0.1, dashZ + 0.05);

  // Passenger glovebox lid + handle latch
  const glovebox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.03), darkTrimMat);
  glovebox.position.set(-seatSpreadX * 0.95, dashY - 0.08, dashZ - 0.075);
  const gloveLatch = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.018, 0.018), chromeMat);
  gloveLatch.position.set(-seatSpreadX * 0.95, dashY - 0.03, dashZ - 0.09);

  // Center stack faceplate with wooden/metallic trim, twin air vents, radio screen & 3 rotary HVAC dials
  const centerStack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.04), woodAccentMat);
  centerStack.position.set(0, dashY - 0.08, dashZ - 0.075);
  const radioScreen = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.018), rubberMat);
  radioScreen.position.set(0, dashY - 0.045, dashZ - 0.095);
  const vents = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.048, 0.02), rubberMat);
  vents.position.set(0, dashY + 0.015, dashZ - 0.095);
  parent.add(dashUpper, dashLower, glovebox, gloveLatch, centerStack, radioScreen, vents);

  for (let d = -1; d <= 1; d++) {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), chromeMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(d * 0.068, dashY - 0.125, dashZ - 0.095);
    parent.add(dial);
  }

  const binnacleBack = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.08), darkTrimMat);
  binnacleBack.position.set(seatSpreadX * 0.42, dashY + 0.11, dashZ - 0.105);
  const binnacleHood = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.02, 0.1), darkTrimMat);
  binnacleHood.position.set(seatSpreadX * 0.42, dashY + 0.195, dashZ - 0.118);
  parent.add(binnacleBack, binnacleHood);

  // Illuminated Speedometer / Tachometer / Radio instrument cluster
  const clusterHolder = new THREE.Group();
  clusterHolder.position.set(seatSpreadX * 0.42, dashY + 0.112, dashZ - 0.155);
  clusterHolder.rotation.x = 0.14;
  const clusterPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.165), dashClusterMat);
  clusterPlane.rotation.y = Math.PI;
  clusterHolder.add(clusterPlane);
  parent.add(clusterHolder);

  // 7. Angled steering column + turn-signal & wiper stalks + steering wheel
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.28, 10), darkTrimMat);
  col.rotation.x = Math.PI / 2 - 0.28;
  col.position.set(seatSpreadX, dashY + 0.035, dashZ - 0.16);
  parent.add(col);

  [-1, 1].forEach((side) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.12, 6), rubberMat);
    stalk.rotation.z = side * 1.32;
    stalk.position.set(seatSpreadX + side * 0.075, dashY + 0.06, dashZ - 0.22);
    parent.add(stalk);
  });

  steeringWheel.position.set(seatSpreadX, dashY + 0.075, dashZ - 0.27);
  steeringWheel.rotation.x = -0.28;
  parent.add(steeringWheel);

  // 8. Center transmission tunnel + leather gear boot + chrome rod + handbrake lever + cupholders
  const tunnel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.96), darkTrimMat);
  tunnel.position.set(0, floorY + 0.09, seatZ + 0.14);
  const shiftBoot = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.09, 8), rubberMat);
  shiftBoot.position.set(0, floorY + 0.22, seatZ + 0.31);
  const shifterRod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.19, 8), chromeMat);
  shifterRod.rotation.x = 0.14;
  shifterRod.position.set(0, floorY + 0.28, seatZ + 0.32);
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), darkTrimMat);
  shifterKnob.position.set(0, floorY + 0.38, seatZ + 0.34);

  const handbrake = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, 0.22), rubberMat);
  handbrake.position.set(-0.04, floorY + 0.22, seatZ + 0.04);
  handbrake.rotation.x = 0.34;
  const handbrakeBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 8), chromeMat);
  handbrakeBtn.rotation.x = Math.PI / 2;
  handbrakeBtn.position.set(-0.04, floorY + 0.26, seatZ + 0.14);

  const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.05, 10, 1, true), rubberMat);
  cup1.position.set(0.045, floorY + 0.19, seatZ - 0.08);
  const cup2 = cup1.clone();
  cup2.position.set(-0.045, floorY + 0.19, seatZ - 0.08);
  parent.add(tunnel, shiftBoot, shifterRod, shifterKnob, handbrake, handbrakeBtn, cup1, cup2);

  // 9. Twin Sun Visors tucked flush against upper windshield headliner
  [-seatSpreadX, seatSpreadX].forEach((vx) => {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.009, 0.09), doorCardMat);
    visor.position.set(vx, visorY + 0.088, dashZ - 0.08);
    visor.rotation.x = 0.05;
    parent.add(visor);
  });

  // 10. Seated 3D Driver Character (visible in 3rd-person, arms & gloves visible on steering wheel in 1st-person)
  const driverGroup = new THREE.Group();
  const driverLegsGroup = new THREE.Group();
  const driverTorsoGroup = new THREE.Group();
  const driverArmsGroup = new THREE.Group();
  const driverHeadGroup = new THREE.Group();

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x3b5239, roughness: 0.86, metalness: 0.04 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x5c472f, roughness: 0.88 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x262e36, roughness: 0.9 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x181a1b, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.65 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x241d18, roughness: 0.82 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x2f4332, roughness: 0.88 });

  const driverX = seatSpreadX;
  // Thighs seated on cushion + calves angled toward pedal box
  [-0.095, 0.095].forEach((lx) => {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 4, 8), pantsMat);
    thigh.rotation.x = Math.PI / 2 - 0.14;
    thigh.position.set(driverX + lx, floorY + 0.15, seatZ + 0.16);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.25, 4, 8), pantsMat);
    calf.rotation.x = 0.28;
    calf.position.set(driverX + lx, floorY + 0.13, dashZ - 0.2);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.16), bootMat);
    boot.position.set(driverX + lx, floorY + 0.045, dashZ - 0.12);
    driverLegsGroup.add(thigh, calf, boot);
  });

  // Jacket torso + fishing vest leaning softly against seat backrest
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.11, 0.21), pantsMat);
  pelvis.position.set(driverX, floorY + 0.15, seatZ - 0.04);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.25, 5, 10), jacketMat);
  chest.scale.set(1.16, 1.0, 0.72);
  chest.rotation.x = -0.16;
  chest.position.set(driverX, floorY + 0.38, seatZ - 0.11);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.28, 0.19), vestMat);
  vest.rotation.x = -0.16;
  vest.position.set(driverX, floorY + 0.38, seatZ - 0.105);
  driverTorsoGroup.add(pelvis, chest, vest);

  // Arms reaching forward to grip steering wheel rim at (driverX, dashY + 0.075, dashZ - 0.27)
  const wheelY = dashY + 0.075;
  const wheelZ = dashZ - 0.27;
  const shoulderY = floorY + 0.51;
  const shoulderZ = seatZ - 0.12;
  driverArmsGroup.position.set(driverX, wheelY, wheelZ);

  [-1, 1].forEach((side) => {
    const shPos = new THREE.Vector3(side * 0.175, shoulderY - wheelY, shoulderZ - wheelZ);
    const elbowPos = new THREE.Vector3(side * 0.2, -0.12, -0.18);
    const handPos = new THREE.Vector3(side * 0.135, 0.015, -0.02);

    const upperArm = createStrutBetween(
      [shPos.x, shPos.y, shPos.z],
      [elbowPos.x, elbowPos.y, elbowPos.z],
      0.075,
      0.075,
      jacketMat,
    );
    const forearm = createStrutBetween(
      [elbowPos.x, elbowPos.y, elbowPos.z],
      [handPos.x, handPos.y, handPos.z],
      0.062,
      0.062,
      jacketMat,
    );
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), gloveMat);
    glove.scale.set(0.95, 0.85, 1.15);
    glove.position.copy(handPos);
    driverArmsGroup.add(upperArm, forearm, glove);
  });

  // Neck, face/head & peaked cap seated slightly behind camera Z so cockpit camera stays crystal-clear
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.09, 8), skinMat);
  neck.position.set(driverX, floorY + 0.58, seatZ - 0.14);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), skinMat);
  cranium.scale.set(0.92, 1.08, 1.0);
  cranium.position.set(driverX, floorY + 0.69, seatZ - 0.13);
  const capCrown = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
  capCrown.position.set(driverX, floorY + 0.705, seatZ - 0.135);
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.016, 0.11), capMat);
  capBrim.position.set(driverX, floorY + 0.72, seatZ - 0.035);
  capBrim.rotation.x = 0.15;
  driverHeadGroup.add(neck, cranium, capCrown, capBrim);

  driverGroup.add(driverLegsGroup, driverTorsoGroup, driverArmsGroup, driverHeadGroup);
  driverGroup.visible = false;
  parent.add(driverGroup);

  return {
    setDriverSeated: (seated: boolean) => {
      driverGroup.visible = seated;
    },
    setFirstPersonDriverHidden: (hidden: boolean) => {
      driverHeadGroup.visible = !hidden;
      driverTorsoGroup.visible = !hidden;
      driverLegsGroup.visible = !hidden;
      // Keep gloved hands gripping the steering wheel visible even in 1st-person cockpit!
      driverArmsGroup.visible = true;
    },
    setDriverSteer: (steerNorm: number) => {
      const s = THREE.MathUtils.clamp(steerNorm, -1, 1);
      driverArmsGroup.rotation.z = s * 0.24;
      driverArmsGroup.rotation.y = s * 0.08;
    },
  };
}

/**
 * Builds a hyper-detailed multi-part wheel assembly with separate steering knuckle mount
 * (so front wheels pivot left/right cleanly), stationary ventilated brake rotor + caliper,
 * textured vulcanized rubber tread, rounded sidewalls, deep-dish alloy/steel/beadlock rim,
 * lug nuts, and optional 3D mud/balloon chevron lugs!
 */
function buildRealisticWheelAssembly(
  radius: number,
  width: number,
  style: 'alloy' | 'offroad' | 'balloon',
  sideSign: -1 | 1,
  mats: {
    tireMat: THREE.Material;
    sidewallMat: THREE.Material;
    rimMat: THREE.Material;
    darkMetalMat: THREE.Material;
    caliperMat: THREE.Material;
    accentMat: THREE.Material;
  },
): { knuckle: THREE.Group; spin: THREE.Group } {
  const knuckle = new THREE.Group();
  const spin = new THREE.Group();
  knuckle.add(spin);

  const rimOuterR = radius * (style === 'balloon' ? 0.44 : style === 'offroad' ? 0.54 : 0.62);

  // Stationary brake rotor + red/graphite caliper mounted to steering knuckle
  if (style !== 'balloon') {
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(rimOuterR * 0.82, rimOuterR * 0.82, 0.028, 18),
      mats.rimMat,
    );
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = -sideSign * (width * 0.08);
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.065, rimOuterR * 0.45, rimOuterR * 0.32), mats.caliperMat);
    caliper.position.set(-sideSign * (width * 0.06), rimOuterR * 0.42, rimOuterR * 0.35);
    knuckle.add(rotor, caliper);
  }

  // Sculpted tire tread cylinder with procedural normal-mapped rubber tread
  const treadRadius = radius * 0.965;
  const tread = new THREE.Mesh(
    new THREE.CylinderGeometry(treadRadius, treadRadius, width * 0.78, 28, 1, false),
    mats.tireMat,
  );
  tread.rotation.z = Math.PI / 2;
  tread.castShadow = true;
  spin.add(tread);

  // Curved rubber sidewalls (TorusGeometry)
  const sidewallTube = style === 'balloon' ? width * 0.25 : width * 0.165;
  const sidewallMajor = radius - sidewallTube * 0.86;
  [-1, 1].forEach((s) => {
    const sw = new THREE.Mesh(new THREE.TorusGeometry(sidewallMajor, sidewallTube, 12, 26), mats.sidewallMat);
    sw.rotation.y = Math.PI / 2;
    sw.position.x = s * (width * 0.31);
    sw.castShadow = true;
    spin.add(sw);
  });

  // Molded 3D chevron lugs for off-road mud tires & massive Sherp low-pressure balloon tires
  if (style === 'offroad' || style === 'balloon') {
    const lugCount = style === 'balloon' ? 16 : 14;
    const lugGeo = new THREE.BoxGeometry(
      width * (style === 'balloon' ? 0.44 : 0.38),
      style === 'balloon' ? 0.052 : 0.026,
      style === 'balloon' ? 0.095 : 0.048,
    );
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      // Split V-chevron halves for realistic agricultural/Sherp/MT directional tread!
      [-1, 1].forEach((half) => {
        const lug = new THREE.Mesh(lugGeo, mats.sidewallMat);
        const phase = half > 0 ? a : a + Math.PI / lugCount;
        lug.position.set(
          half * width * 0.21,
          Math.cos(phase) * (radius - 0.008),
          Math.sin(phase) * (radius - 0.008),
        );
        lug.rotation.x = -phase;
        lug.rotation.y = half * (style === 'balloon' ? 0.32 : 0.2);
        spin.add(lug);
      });
    }
  }

  // Deep-dish inner wheel barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(rimOuterR, rimOuterR, width * 0.72, 22),
    mats.darkMetalMat,
  );
  barrel.rotation.z = Math.PI / 2;
  spin.add(barrel);

  // Machined metallic outer rim lip + center dish face
  const faceX = sideSign * (width * 0.38);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimOuterR * 0.96, 0.022, 10, 24), mats.rimMat);
  lip.rotation.y = Math.PI / 2;
  lip.position.x = sideSign * (width * 0.41);
  spin.add(lip);

  // Sculpted spokes / beadlock ring + lug nuts on outer face
  if (style === 'balloon') {
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(rimOuterR * 0.88, rimOuterR * 0.92, 0.05, 18),
      mats.accentMat,
    );
    dish.rotation.z = Math.PI / 2;
    dish.position.x = faceX;
    spin.add(dish);
    // Beadlock perimeter bolts + central inflation valve lines
    for (let b = 0; b < 10; b++) {
      const ba = (b / 10) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.04, 6), mats.rimMat);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(
        sideSign * (width * 0.425),
        Math.cos(ba) * rimOuterR * 0.82,
        Math.sin(ba) * rimOuterR * 0.82,
      );
      spin.add(bolt);
    }
  } else {
    const spokeCount = style === 'alloy' ? 6 : 5;
    const spokeGeo = new THREE.BoxGeometry(0.026, rimOuterR * 0.9, rimOuterR * 0.16);
    for (let i = 0; i < spokeCount; i++) {
      const sa = (i / spokeCount) * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, mats.rimMat);
      sp.position.set(faceX, Math.cos(sa) * rimOuterR * 0.48, Math.sin(sa) * rimOuterR * 0.48);
      sp.rotation.x = -sa;
      spin.add(sp);
    }
  }

  // Center hub cap + 5 steel wheel lug nuts
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(rimOuterR * 0.24, rimOuterR * 0.27, 0.065, 14),
    mats.darkMetalMat,
  );
  hub.rotation.z = Math.PI / 2;
  hub.position.x = sideSign * (width * 0.405);
  spin.add(hub);

  for (let l = 0; l < 5; l++) {
    const la = (l / 5) * Math.PI * 2;
    const lugNut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 6), mats.rimMat);
    lugNut.rotation.z = Math.PI / 2;
    lugNut.position.set(
      sideSign * (width * 0.415),
      Math.cos(la) * rimOuterR * 0.34,
      Math.sin(la) * rimOuterR * 0.34,
    );
    spin.add(lugNut);
  }

  return { knuckle, spin };
}

/**
 * Adds a rounded curved wheel-arch fender flare + dark recessed inner wheelhouse tub
 * so wheels sit convincingly inside sculpted fenders with zero see-through gaps.
 */
function addWheelArchAndLiner(
  parent: THREE.Object3D,
  sideSign: -1 | 1,
  archX: number,
  y: number,
  z: number,
  radius: number,
  flareThickness: number,
  flareMat: THREE.Material,
  linerMat: THREE.Material,
): void {
  const flare = new THREE.Mesh(
    new THREE.TorusGeometry(radius, flareThickness, 8, 16, Math.PI * 0.96),
    flareMat,
  );
  flare.rotation.y = Math.PI / 2;
  flare.rotation.z = 0.06;
  flare.position.set(sideSign * archX, y, z);
  flare.castShadow = true;
  parent.add(flare);

  // Dark inner wheel well liner tub
  const liner = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, 0.34, 14, 1, false, 0, Math.PI),
    linerMat,
  );
  liner.rotation.z = Math.PI / 2;
  liner.rotation.x = Math.PI / 2;
  liner.position.set(sideSign * (archX - 0.14), y, z);
  parent.add(liner);
}

/**
 * Builds high-craft, sculpted automotive and marine vehicles with automotive clearcoat paint,
 * procedural normal-mapped rubber tires, textured honeycomb grilles, fluted headlamps,
 * segmented Russian taillights & plates, illuminated cockpit gauges, articulated steering knuckles,
 * suspension travel, and dynamic night beams.
 */
export function createVehicleRig(vehicleClass: VehicleClass, tex: VehicleTexSubset): VehicleRig {
  const spec = VEHICLE_BY_ID[vehicleClass];
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  // Soft radial contact shadow right underneath vehicle
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(vehicleClass === 'hovercraft' ? 4.1 : 3.1, vehicleClass === 'hovercraft' ? 6.5 : 5.6),
    new THREE.MeshBasicMaterial({
      map: tex.contactShadowMap,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Authentic automotive PBR materials
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.bodyColor,
    roughness: vehicleClass === 'sedan' ? 0.2 : vehicleClass === 'hovercraft' ? 0.26 : 0.34,
    metalness: vehicleClass === 'hovercraft' ? 0.25 : 0.58,
    clearcoat: vehicleClass === 'swamp_buggy' ? 0.45 : 0.98,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.62,
    metalness: 0.25,
    envMapIntensity: 1.15,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x191c1e, roughness: 0.84, metalness: 0.14 });
  const headlinerMat = new THREE.MeshStandardMaterial({ color: 0x25282a, roughness: 0.94, metalness: 0.02 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xedf2f7,
    roughness: 0.09,
    metalness: 0.96,
    envMapIntensity: 1.95,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xdce2e8,
    roughness: 0.16,
    metalness: 0.9,
    envMapIntensity: 1.65,
  });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0x9e241b, roughness: 0.38, metalness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.tireTreadMap,
    normalMap: tex.tireTreadNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.92,
    metalness: 0.04,
  });
  const sidewallMat = new THREE.MeshStandardMaterial({ color: 0x181a1b, roughness: 0.9, metalness: 0.04 });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x353a3e,
    map: tex.fabricMap,
    roughness: 0.9,
    metalness: 0.03,
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.vehicleGrilleMap,
    normalMap: tex.vehicleGrilleNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.45,
    metalness: 0.6,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.licensePlateMap,
    roughness: 0.42,
    metalness: 0.08,
  });
  const dashClusterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.dashboardClusterMap,
    emissive: 0xffd79c,
    emissiveMap: tex.dashboardClusterMap,
    emissiveIntensity: 0.2,
    roughness: 0.45,
  });
  const sideGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e3038,
    roughness: 0.04,
    metalness: 0.16,
    clearcoat: 1.0,
    envMapIntensity: 1.75,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const windshieldMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff2fa,
    roughness: 0.03,
    metalness: 0.08,
    clearcoat: 1.0,
    envMapIntensity: 1.45,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.headlightLensMap,
    emissive: 0xffe49c,
    emissiveMap: tex.headlightLensMap,
    emissiveIntensity: 0.35,
    roughness: 0.1,
    metalness: 0.2,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xeb9224,
    emissive: 0xc26c0c,
    emissiveIntensity: 0.32,
    roughness: 0.22,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.taillightLensMap,
    emissive: 0xc92620,
    emissiveMap: tex.taillightLensMap,
    emissiveIntensity: 0.42,
    roughness: 0.18,
  });

  // Real road-illuminating night SpotLight + subtle night-only beam cones
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff1c4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.ConeGeometry(1.15, 8.2, 14, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  const leftBeam = new THREE.Mesh(beamGeo, beamMat);
  const rightBeam = new THREE.Mesh(beamGeo, beamMat);
  leftBeam.visible = false;
  rightBeam.visible = false;
  chassis.add(leftBeam, rightBeam);

  const headSpot = new THREE.SpotLight(0xfff0c8, 0, 40, Math.PI / 4.2, 0.58, 1.45);
  headSpot.position.set(0, 1.05, 2.25);
  headSpot.target.position.set(0, 0.1, 18.0);
  chassis.add(headSpot, headSpot.target);

  const wheels: THREE.Object3D[] = [];
  const wheelKnuckles: THREE.Object3D[] = [];
  const wheelRestY: number[] = [];
  const wheelFlatDrop: number[] = [];
  const damageTilt = { dropY: 0, pitch: 0, roll: 0 };
  const rudders: THREE.Object3D[] = [];
  let propeller: THREE.Object3D | null = null;
  let cockpitCameraPos = new THREE.Vector3(0.36, 1.32, 0.14);
  let hoodGroup: THREE.Group | null = null;
  let frontBumperGroup: THREE.Group | null = null;
  let leftMirrorGroup: THREE.Group | null = null;
  let cockpitDriver: CockpitDriverController | null = null;
  const baseBodyRoughness = vehicleClass === 'sedan' ? 0.2 : vehicleClass === 'hovercraft' ? 0.26 : 0.34;

  // Detailed 3-spoke automotive steering wheel
  const steeringWheel = new THREE.Group();
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.017, 10, 22), sidewallMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.036, 14), darkTrimMat);
  wheelHub.rotation.x = Math.PI / 2;
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.024, 0.016), chromeMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.135, 0.016), chromeMat);
  spokeV.position.y = -0.068;
  steeringWheel.add(wheelRim, wheelHub, spokeH, spokeV);

  const addWheel = (
    x: number,
    y: number,
    z: number,
    radius: number,
    width: number,
    style: 'alloy' | 'offroad' | 'balloon',
  ) => {
    const sideSign: -1 | 1 = x < 0 ? -1 : 1;
    const { knuckle, spin } = buildRealisticWheelAssembly(radius, width, style, sideSign, {
      tireMat,
      sidewallMat,
      rimMat,
      darkMetalMat: darkTrimMat,
      caliperMat,
      accentMat: trimMat,
    });
    knuckle.position.set(x, y, z);
    root.add(knuckle);
    wheelKnuckles.push(knuckle);
    wheelRestY.push(y);
    wheelFlatDrop.push(0);
    wheels.push(spin);
  };

  if (vehicleClass === 'sedan') {
    // 1. Classic Russian 3-Box Sedan («Лада-Классика»): HOLLOW cabin between front engine bay & rear trunk!
    const extrudeSedanSection = (shape: THREE.Shape, width: number, offsetX = 0) => {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 3,
      });
      geo.translate(0, 0, -width * 0.5);
      geo.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, bodyMat);
      mesh.position.x = offsetX;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      chassis.add(mesh);
    };

    // Front Engine Bay & Hood (z = 0.86 .. 2.22)
    const frontShape = new THREE.Shape();
    frontShape.moveTo(0.86, 0.34);
    frontShape.lineTo(0.86, 0.97);
    frontShape.lineTo(1.0, 0.97);
    frontShape.lineTo(2.08, 0.84);
    frontShape.lineTo(2.22, 0.66);
    frontShape.lineTo(2.18, 0.33);
    frontShape.lineTo(1.76, 0.33);
    frontShape.absarc(1.36, 0.37, 0.4, 0, Math.PI, false);
    frontShape.closePath();
    extrudeSedanSection(frontShape, 1.68);

    // Rear Trunk Deck & Quarter Panels (z = -2.24 .. -1.10)
    const rearShape = new THREE.Shape();
    rearShape.moveTo(-2.22, 0.34);
    rearShape.lineTo(-2.24, 0.84);
    rearShape.lineTo(-1.3, 0.96);
    rearShape.lineTo(-1.1, 0.96);
    rearShape.lineTo(-1.1, 0.34);
    rearShape.absarc(-1.36, 0.37, 0.4, 0, Math.PI, false);
    rearShape.closePath();
    extrudeSedanSection(rearShape, 1.68);

    // Hollow Cabin Side Door Skins (left & right outer doors only — leaving interior completely open!)
    const doorShape = new THREE.Shape();
    doorShape.moveTo(-1.12, 0.34);
    doorShape.lineTo(-1.12, 0.965);
    doorShape.lineTo(0.92, 0.97);
    doorShape.lineTo(0.92, 0.34);
    doorShape.closePath();
    extrudeSedanSection(doorShape, 0.075, -0.805);
    extrudeSedanSection(doorShape, 0.075, 0.805);

    // Front inner dashboard bulkhead cowl lip (keeps hood-to-cabin seam sealed)
    const cowlShelf = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 0.24), darkTrimMat);
    cowlShelf.position.set(0, 0.94, 0.84);
    chassis.add(cowlShelf);

    // Subtle raised hood panel + crease pivoted at cowl so damage dents/pops the hood visibly
    hoodGroup = new THREE.Group();
    hoodGroup.position.set(0, 0.96, 0.92);
    const hoodCrease = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.032, 1.05), bodyMat);
    hoodCrease.position.set(0, -0.025, 0.56);
    hoodCrease.rotation.x = 0.11;
    const hoodPanel = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.024, 1.12), bodyMat);
    hoodPanel.position.set(0, -0.04, 0.58);
    hoodPanel.rotation.x = 0.11;
    hoodGroup.add(hoodCrease, hoodPanel);
    const cowlVent = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.025, 0.14), darkTrimMat);
    cowlVent.position.set(0, 0.975, 0.96);
    chassis.add(hoodGroup, cowlVent);

    // Underbody chassis floor, front/rear axle beams & muffler canister
    const underPan = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 4.05), darkTrimMat);
    underPan.position.set(0, 0.38, 0);
    const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.68, 10), darkTrimMat);
    rearAxle.rotation.z = Math.PI / 2;
    rearAxle.position.set(0, 0.34, -1.36);
    const diffHousing = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), darkTrimMat);
    diffHousing.position.set(0, 0.34, -1.36);
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.48, 10), chromeMat);
    muffler.rotation.x = Math.PI / 2;
    muffler.position.set(-0.46, 0.28, -1.96);
    chassis.add(underPan, rearAxle, diffHousing, muffler);

    // 2. Framed Greenhouse Cabin (slim pillars, clear windshield + wipers + interior mirror!)
    addFramedGreenhouse(chassis, {
      baseY: 0.98,
      height: 0.5,
      frontZ: 0.92,
      rearZ: -1.32,
      roofFrontZ: 0.42,
      roofRearZ: -0.9,
      bottomHalfW: 0.81,
      topHalfW: 0.65,
      midPillarZ: -0.14,
      bodyMat,
      trimMat: darkTrimMat,
      windshieldMat,
      sideGlassMat,
      headlinerMat,
      wiperBaseY: 0.99,
      wiperZ: 0.91,
    });

    // Side body protective trim moldings, chrome door handles, sculpted mirrors, wheel-arch liners & mudflaps
    [-1, 1].forEach((side) => {
      const molding = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.045, 2.02), darkTrimMat);
      molding.position.set(side * 0.89, 0.66, 0.0);
      const rockerSill = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 1.94), darkTrimMat);
      rockerSill.position.set(side * 0.885, 0.36, 0.0);
      chassis.add(molding, rockerSill);

      // Door panel shutlines (subtle dark recessed vertical seams)
      [0.86, -0.14, -1.04].forEach((sz) => {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.52, 0.012), darkTrimMat);
        seam.position.set(side * 0.886, 0.68, sz);
        chassis.add(seam);
      });

      [0.24, -0.58].forEach((dz) => {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.13), chromeMat);
        handle.position.set(side * 0.9, 0.86, dz);
        chassis.add(handle);
      });

      // Side mirror with reflective glass (left mirror group can snap off on heavy impacts)
      const arm = createStrutBetween([side * 0.82, 0.97, 0.72], [side * 0.98, 1.03, 0.68], 0.024, 0.03, darkTrimMat);
      const mHousing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.08), darkTrimMat);
      mHousing.position.set(side * 1.02, 1.04, 0.66);
      const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.078), chromeMat);
      mGlass.rotation.y = Math.PI;
      mGlass.position.set(side * 1.02, 1.04, 0.618);
      if (side === -1) {
        leftMirrorGroup = new THREE.Group();
        leftMirrorGroup.add(arm, mHousing, mGlass);
        chassis.add(leftMirrorGroup);
      } else {
        chassis.add(arm, mHousing, mGlass);
      }

      addWheelArchAndLiner(chassis, side as -1 | 1, 0.88, 0.37, 1.36, 0.405, 0.036, darkTrimMat, darkTrimMat);
      addWheelArchAndLiner(chassis, side as -1 | 1, 0.88, 0.37, -1.36, 0.405, 0.036, darkTrimMat, darkTrimMat);

      // Rubber mudflaps behind rear wheels
      const mudflap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.025), darkTrimMat);
      mudflap.position.set(side * 0.84, 0.25, -1.78);
      chassis.add(mudflap);
    });

    // 3. Detailed Front & Rear Fascia: Textured Grille, Fluted Headlamps, Segmented Taillights & Russian Plates
    const grilleHousing = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.05), chromeMat);
    grilleHousing.position.set(0, 0.68, 2.255);
    const grilleFace = new THREE.Mesh(new THREE.PlaneGeometry(0.91, 0.18), grilleMat);
    grilleFace.position.set(0, 0.68, 2.283);
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), chromeMat);
    emblem.position.set(0, 0.68, 2.29);
    chassis.add(grilleHousing, grilleFace, emblem);

    // Contoured front & rear steel/rubber impact bumpers (front bumper bends/detaches on crashes)
    frontBumperGroup = new THREE.Group();
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 0.12), darkTrimMat);
    fBumper.position.set(0, 0.42, 2.27);
    const fBumperChrome = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.035, 0.13), chromeMat);
    fBumperChrome.position.set(0, 0.42, 2.275);
    const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.105), plateMat);
    fPlate.position.set(0, 0.42, 2.345);
    frontBumperGroup.add(fBumper, fBumperChrome, fPlate);

    const rBumper = fBumper.clone();
    rBumper.position.set(0, 0.42, -2.28);
    const rBumperChrome = fBumperChrome.clone();
    rBumperChrome.position.set(0, 0.42, -2.285);
    chassis.add(frontBumperGroup, rBumper, rBumperChrome);

    // Crisp Russian license plate rear
    const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.105), plateMat);
    rPlate.rotation.y = Math.PI;
    rPlate.position.set(0, 0.64, -2.295);
    const rearTrunkTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.03), chromeMat);
    rearTrunkTrim.position.set(0, 0.82, -2.285);
    chassis.add(rPlate, rearTrunkTrim);

    [-0.66, 0.66].forEach((hx) => {
      // Rectangular chrome-framed fluted headlamp + amber corner turn signal
      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.17, 0.05), chromeMat);
      hlBox.position.set(hx, 0.68, 2.255);
      const hlLens = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.14), headLightMat);
      hlLens.position.set(hx, 0.68, 2.285);
      const blinker = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 0.05), amberMat);
      blinker.position.set(hx + Math.sign(hx) * 0.19, 0.68, 2.255);
      const fogLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.05), headLightMat);
      fogLamp.position.set(hx * 0.72, 0.34, 2.26);
      chassis.add(hlBox, hlLens, blinker, fogLamp);

      // Segmented Russian rear taillight cluster
      const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.05), darkTrimMat);
      tailHousing.position.set(hx * 0.96, 0.71, -2.28);
      const tailFace = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.155), tailLightMat);
      tailFace.rotation.y = Math.PI;
      tailFace.position.set(hx * 0.96, 0.71, -2.308);
      chassis.add(tailHousing, tailFace);
    });

    const exhaustTip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 12), chromeMat);
    exhaustTip.rotation.x = Math.PI / 2;
    exhaustTip.position.set(-0.46, 0.28, -2.26);
    chassis.add(exhaustTip);

    leftBeam.position.set(-0.66, 0.66, 7.2);
    rightBeam.position.set(0.66, 0.66, 7.2);

    // 4. Detailed Hollow Cockpit Interior with Floor Mats, Pedals, Door Cards, Gauges, Shifter, Handbrake & Rear Bench
    cockpitDriver = addDetailedCockpit(chassis, {
      floorY: 0.48,
      seatZ: -0.08,
      seatSpreadX: 0.36,
      dashZ: 0.68,
      dashY: 0.88,
      dashW: 1.5,
      cabinHalfW: 0.78,
      cabinFrontZ: 0.9,
      cabinRearZ: -1.1,
      visorY: 1.42,
      seatMat,
      darkTrimMat,
      dashClusterMat,
      chromeMat,
      steeringWheel,
    });
    cockpitCameraPos = new THREE.Vector3(0.36, 1.29, -0.04);

    // 5. Four Planted 6-Spoke Alloy Wheels with Steerable Front Knuckles
    addWheel(-0.92, 0.36, 1.36, 0.36, 0.24, 'alloy');
    addWheel(0.92, 0.36, 1.36, 0.36, 0.24, 'alloy');
    addWheel(-0.92, 0.36, -1.36, 0.36, 0.24, 'alloy');
    addWheel(0.92, 0.36, -1.36, 0.36, 0.24, 'alloy');
  } else if (vehicleClass === 'offroad') {
    // 1. Iconic Russian 4x4 («Нива-Тайга 4×4») — hollow cabin between engine bay & rear cargo!
    const extrudeOffroadSection = (shape: THREE.Shape, width: number, offsetX = 0) => {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: true,
        bevelThickness: 0.042,
        bevelSize: 0.04,
        bevelSegments: 3,
      });
      geo.translate(0, 0, -width * 0.5);
      geo.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, bodyMat);
      mesh.position.x = offsetX;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      chassis.add(mesh);
    };

    const frontSuvShape = new THREE.Shape();
    frontSuvShape.moveTo(0.84, 0.54);
    frontSuvShape.lineTo(0.84, 1.28);
    frontSuvShape.lineTo(1.06, 1.28);
    frontSuvShape.lineTo(2.04, 1.18);
    frontSuvShape.lineTo(2.14, 0.8);
    frontSuvShape.lineTo(2.0, 0.54);
    frontSuvShape.lineTo(1.78, 0.54);
    frontSuvShape.absarc(1.36, 0.52, 0.5, 0, Math.PI, false);
    frontSuvShape.closePath();
    extrudeOffroadSection(frontSuvShape, 1.74);

    const rearSuvShape = new THREE.Shape();
    rearSuvShape.moveTo(-2.12, 0.56);
    rearSuvShape.lineTo(-2.14, 1.24);
    rearSuvShape.lineTo(-1.82, 1.25);
    rearSuvShape.lineTo(-1.82, 0.56);
    rearSuvShape.absarc(-1.36, 0.52, 0.5, 0, Math.PI, false);
    rearSuvShape.closePath();
    extrudeOffroadSection(rearSuvShape, 1.74);

    // Thin outer side skins along cabin + rear cargo quarters (leaving cabin hollow!)
    const sideSuvShape = new THREE.Shape();
    sideSuvShape.moveTo(-1.84, 0.56);
    sideSuvShape.lineTo(-1.84, 1.25);
    sideSuvShape.lineTo(0.88, 1.27);
    sideSuvShape.lineTo(0.88, 0.56);
    sideSuvShape.lineTo(-0.86, 0.56);
    sideSuvShape.absarc(-1.36, 0.52, 0.5, 0, Math.PI, false);
    sideSuvShape.closePath();
    extrudeOffroadSection(sideSuvShape, 0.08, -0.83);
    extrudeOffroadSection(sideSuvShape, 0.08, 0.83);

    // Undercarriage ladder rails, skid plate, live rear axle differential & exhaust
    const chassisFrame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.18, 3.85), darkTrimMat);
    chassisFrame.position.set(0, 0.52, 0);
    const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 0.72), chromeMat);
    skidPlate.position.set(0, 0.48, 1.98);
    skidPlate.rotation.x = -0.35;
    const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.76, 10), darkTrimMat);
    rearAxle.rotation.z = Math.PI / 2;
    rearAxle.position.set(0, 0.48, -1.36);
    const diffBall = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), darkTrimMat);
    diffBall.position.set(0.12, 0.48, -1.36);
    hoodGroup = new THREE.Group();
    hoodGroup.position.set(0, 1.28, 0.92);
    const hoodIntake = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.36), darkTrimMat);
    hoodIntake.position.set(0, 0.01, 0.36);
    const suvHoodPlate = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.024, 1.05), bodyMat);
    suvHoodPlate.position.set(0, -0.02, 0.56);
    suvHoodPlate.rotation.x = 0.09;
    hoodGroup.add(hoodIntake, suvHoodPlate);
    chassis.add(chassisFrame, skidPlate, rearAxle, diffBall, hoodGroup);

    // 2. Framed Expedition Greenhouse Cabin (sloped windshield, B/C/D pillars, flush steel roof, wipers)
    addFramedGreenhouse(chassis, {
      baseY: 1.26,
      height: 0.64,
      frontZ: 0.88,
      rearZ: -1.92,
      roofFrontZ: 0.42,
      roofRearZ: -1.8,
      bottomHalfW: 0.86,
      topHalfW: 0.73,
      midPillarZ: -0.1,
      rearQuarterZ: -1.04,
      bodyMat,
      trimMat: darkTrimMat,
      windshieldMat,
      sideGlassMat,
      headlinerMat,
      wiperBaseY: 1.28,
      wiperZ: 0.88,
    });

    // Flared rubber wheel arches, inner liners, steel rock sliders, side mirrors & mudflaps
    [-1, 1].forEach((side) => {
      addWheelArchAndLiner(chassis, side as -1 | 1, 0.94, 0.52, 1.36, 0.52, 0.068, darkTrimMat, darkTrimMat);
      addWheelArchAndLiner(chassis, side as -1 | 1, 0.94, 0.52, -1.36, 0.52, 0.068, darkTrimMat, darkTrimMat);
      const step = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.62, 8), darkTrimMat);
      step.rotation.x = Math.PI / 2;
      step.position.set(side * 0.98, 0.45, 0);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.14), darkTrimMat);
      handle.position.set(side * 0.93, 1.12, -0.02);
      const arm = createStrutBetween([side * 0.86, 1.32, 0.68], [side * 1.06, 1.39, 0.64], 0.022, 0.026, darkTrimMat);
      const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.07), darkTrimMat);
      mBody.position.set(side * 1.09, 1.4, 0.63);
      const mudflap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.03), darkTrimMat);
      mudflap.position.set(side * 0.94, 0.34, -1.86);
      if (side === -1) {
        leftMirrorGroup = new THREE.Group();
        leftMirrorGroup.add(arm, mBody);
        chassis.add(step, handle, leftMirrorGroup, mudflap);
      } else {
        chassis.add(step, handle, arm, mBody, mudflap);
      }
    });

    // 3. Heavy Steel Winch Bumper, Bullbar, Recovery Shackles, Slatted Grille, Round Lamps & Eyebrow Blinkers
    frontBumperGroup = new THREE.Group();
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.18), darkTrimMat);
    frontBumper.position.set(0, 0.62, 2.21);
    const bullBar = createTubeFromPoints(
      [
        [-0.78, 0.7, 2.25],
        [-0.72, 1.16, 2.28],
        [0, 1.2, 2.31],
        [0.72, 1.16, 2.28],
        [0.78, 0.7, 2.25],
      ],
      0.038,
      darkTrimMat,
      16,
      8,
    );
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.38, 12), chromeMat);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(0, 0.74, 2.24);
    const fPlate4x4 = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.105), plateMat);
    fPlate4x4.position.set(0, 0.62, 2.305);
    frontBumperGroup.add(frontBumper, bullBar, winchDrum, fPlate4x4);

    const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.32, 0.05), darkTrimMat);
    grilleFrame.position.set(0, 0.98, 2.18);
    const grilleFace = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.28), grilleMat);
    grilleFace.position.set(0, 0.98, 2.21);
    chassis.add(frontBumperGroup, grilleFrame, grilleFace);

    const rBumper4x4 = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.16), darkTrimMat);
    rBumper4x4.position.set(0, 0.64, -2.21);
    const rPlate4x4 = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.105), plateMat);
    rPlate4x4.rotation.y = Math.PI;
    rPlate4x4.position.set(-0.56, 0.92, -2.2);
    chassis.add(rBumper4x4, rPlate4x4);

    [-0.68, 0.68].forEach((hx) => {
      // Iconic round headlamps + fender-top amber eyebrow pods
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.024, 8, 16), chromeMat);
      bezel.position.set(hx, 0.98, 2.2);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 16), headLightMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(hx, 0.98, 2.195);
      const eyebrow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.12), amberMat);
      eyebrow.position.set(hx * 0.96, 1.24, 2.08);
      const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 12), caliperMat);
      shackle.position.set(hx * 0.72, 0.56, 2.31);
      chassis.add(bezel, lens, eyebrow, shackle);

      // Rear segmented taillights
      const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.06), darkTrimMat);
      tlHousing.position.set(hx * 1.06, 0.98, -2.19);
      const tlFace = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.3), tailLightMat);
      tlFace.rotation.y = Math.PI;
      tlFace.position.set(hx * 1.06, 0.98, -2.225);
      chassis.add(tlHousing, tlFace);
    });

    // External snorkel with cyclonic pre-cleaner head
    chassis.add(
      createTubeFromPoints(
        [
          [0.92, 1.18, 1.15],
          [0.92, 1.32, 0.84],
          [0.8, 1.98, 0.36],
          [0.8, 2.08, 0.3],
        ],
        0.044,
        darkTrimMat,
        14,
        8,
      ),
    );
    const snorkelHead = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.1, 12), darkTrimMat);
    snorkelHead.position.set(0.8, 2.12, 0.3);
    chassis.add(snorkelHead);

    // Expedition Roof Basket + Red Stamped Jerrycan + Orange Recovery Traction Boards + Tarp Roll
    const rackLoop = createTubeFromPoints(
      [
        [-0.7, 1.98, 0.2],
        [0.7, 1.98, 0.2],
        [0.7, 1.98, -1.72],
        [-0.7, 1.98, -1.72],
        [-0.7, 1.98, 0.2],
      ],
      0.026,
      darkTrimMat,
      20,
      6,
    );
    const jerryCan = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.16, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xa63126, roughness: 0.48, metalness: 0.35 }),
    );
    jerryCan.position.set(-0.36, 2.04, -1.16);
    const sandTrackMat = new THREE.MeshStandardMaterial({ color: 0xd66b1e, roughness: 0.65 });
    const sandTrack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 1.15), sandTrackMat);
    sandTrack.position.set(0.38, 2.01, -0.96);
    const tarpRoll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 1.12, 12),
      new THREE.MeshStandardMaterial({ color: 0x4e5c42, map: tex.fabricMap, roughness: 0.92 }),
    );
    tarpRoll.rotation.z = Math.PI / 2;
    tarpRoll.position.set(0, 2.06, -0.22);
    chassis.add(rackLoop, jerryCan, sandTrack, tarpRoll);

    // Rear full-size spare wheel on swing carrier
    const { knuckle: spareCarrier } = buildRealisticWheelAssembly(0.42, 0.26, 'offroad', 1, {
      tireMat,
      sidewallMat,
      rimMat,
      darkMetalMat: darkTrimMat,
      caliperMat,
      accentMat: trimMat,
    });
    spareCarrier.rotation.y = Math.PI / 2;
    spareCarrier.position.set(0.18, 1.18, -2.31);
    chassis.add(spareCarrier);

    leftBeam.position.set(-0.68, 0.96, 7.2);
    rightBeam.position.set(0.68, 0.96, 7.2);

    cockpitDriver = addDetailedCockpit(chassis, {
      floorY: 0.72,
      seatZ: -0.1,
      seatSpreadX: 0.42,
      dashZ: 0.62,
      dashY: 1.19,
      dashW: 1.56,
      cabinHalfW: 0.81,
      cabinFrontZ: 0.85,
      cabinRearZ: -1.35,
      visorY: 1.82,
      seatMat,
      darkTrimMat,
      dashClusterMat,
      chromeMat,
      steeringWheel,
    });
    cockpitCameraPos = new THREE.Vector3(0.42, 1.65, -0.02);

    addWheel(-1.02, 0.48, 1.36, 0.48, 0.34, 'offroad');
    addWheel(1.02, 0.48, 1.36, 0.48, 0.34, 'offroad');
    addWheel(-1.02, 0.48, -1.36, 0.48, 0.34, 'offroad');
    addWheel(1.02, 0.48, -1.36, 0.48, 0.34, 'offroad');
  } else if (vehicleClass === 'swamp_buggy') {
    // 1. Amphibious Aluminum/Steel Boat-Prow Hull («Шерп-Тундра») — hollow dry cabin tub!
    const extrudeSherpPart = (shape: THREE.Shape, width: number, mat: THREE.Material, offsetX = 0) => {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -width * 0.5);
      geo.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.x = offsetX;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      chassis.add(mesh);
    };

    // Lower boat-keel underpan (below floorY = 1.32)
    const hullBottomShape = new THREE.Shape();
    hullBottomShape.moveTo(-1.84, 0.78);
    hullBottomShape.lineTo(1.38, 0.72);
    hullBottomShape.lineTo(2.08, 1.26);
    hullBottomShape.lineTo(1.9, 1.32);
    hullBottomShape.lineTo(-1.98, 1.32);
    hullBottomShape.lineTo(-2.04, 1.08);
    hullBottomShape.closePath();
    extrudeSherpPart(hullBottomShape, 1.76, trimMat);

    // Front prow nose deck (z = 1.52 .. 2.08)
    const prowNoseShape = new THREE.Shape();
    prowNoseShape.moveTo(1.52, 1.26);
    prowNoseShape.lineTo(2.08, 1.26);
    prowNoseShape.lineTo(1.9, 1.62);
    prowNoseShape.lineTo(1.52, 1.62);
    prowNoseShape.closePath();
    extrudeSherpPart(prowNoseShape, 1.76, trimMat);

    // Thin side hull coamings along cabin (leaving interior completely hollow!)
    const hullWallShape = new THREE.Shape();
    hullWallShape.moveTo(-1.94, 1.26);
    hullWallShape.lineTo(1.58, 1.26);
    hullWallShape.lineTo(1.58, 1.6);
    hullWallShape.lineTo(-1.94, 1.56);
    hullWallShape.closePath();
    extrudeSherpPart(hullWallShape, 0.09, trimMat, -0.84);
    extrudeSherpPart(hullWallShape, 0.09, trimMat, 0.84);

    // Rear engine/cargo bulkhead & thin side walls (z = -1.8 .. 0.25)
    const rearBulkShape = new THREE.Shape();
    rearBulkShape.moveTo(-1.8, 1.32);
    rearBulkShape.lineTo(-1.55, 1.32);
    rearBulkShape.lineTo(-1.55, 2.45);
    rearBulkShape.lineTo(-1.68, 2.45);
    rearBulkShape.lineTo(-1.8, 2.15);
    rearBulkShape.closePath();
    extrudeSherpPart(rearBulkShape, 1.62, bodyMat);

    const rearSideShape = new THREE.Shape();
    rearSideShape.moveTo(-1.76, 1.55);
    rearSideShape.lineTo(0.25, 1.55);
    rearSideShape.lineTo(0.25, 2.45);
    rearSideShape.lineTo(-1.68, 2.45);
    rearSideShape.lineTo(-1.76, 2.15);
    rearSideShape.closePath();
    extrudeSherpPart(rearSideShape, 0.08, bodyMat, -0.77);
    extrudeSherpPart(rearSideShape, 0.08, bodyMat, 0.77);

    // Recessed rear cargo door outline, glass porthole, handle & horizontal engine louvers
    const hatchFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.05), darkTrimMat);
    hatchFrame.position.set(0, 1.98, -1.84);
    const hatchDoor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.64, 0.06), bodyMat);
    hatchDoor.position.set(0, 1.98, -1.845);
    const hatchWindow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.07), sideGlassMat);
    hatchWindow.position.set(0, 2.12, -1.85);
    const hatchHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.04), chromeMat);
    hatchHandle.position.set(0.28, 1.88, -1.88);
    chassis.add(hatchFrame, hatchDoor, hatchWindow, hatchHandle);
    [-1, 1].forEach((side) => {
      for (let v = 0; v < 3; v++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.42), darkTrimMat);
        louver.position.set(side * 0.85, 1.78 + v * 0.09, -1.35);
        chassis.add(louver);
      }
    });

    addFramedGreenhouse(chassis, {
      baseY: 1.56,
      height: 0.88,
      frontZ: 1.62,
      rearZ: -1.78,
      roofFrontZ: 1.12,
      roofRearZ: -1.76,
      bottomHalfW: 0.9,
      topHalfW: 0.76,
      midPillarZ: 0.25,
      bodyMat,
      trimMat: darkTrimMat,
      windshieldMat,
      sideGlassMat,
      headlinerMat,
      wiperBaseY: 1.58,
      wiperZ: 1.61,
    });

    // External tubular roll-cage + side step plates + recovery shackles + roof LED bar
    [-1, 1].forEach((side) => {
      chassis.add(
        createTubeFromPoints(
          [
            [side * 0.95, 1.48, 1.62],
            [side * 0.8, 2.48, 1.08],
            [side * 0.8, 2.5, -1.68],
            [side * 0.95, 1.5, -1.86],
          ],
          0.042,
          darkTrimMat,
          18,
          8,
        ),
      );
      const stepPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.05, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x8f989e, map: tex.galvanizedMap, metalness: 0.7, roughness: 0.4 }),
      );
      stepPlate.position.set(side * 0.96, 1.04, 0.0);
      const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 6, 12), caliperMat);
      shackle.position.set(side * 0.54, 1.12, 2.04);
      chassis.add(stepPlate, shackle);
    });

    // Roof LED light bar with 8 lens optics
    const lightBarHousing = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.11, 0.14), darkTrimMat);
    lightBarHousing.position.set(0, 2.54, 1.08);
    chassis.add(lightBarHousing);
    for (let i = -3.5; i <= 3.5; i++) {
      const led = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.04, 10), headLightMat);
      led.rotation.x = Math.PI / 2;
      led.position.set(i * 0.17, 2.54, 1.15);
      chassis.add(led);
    }

    // Stainless upright exhaust stack with weather flap + headlamps + rear taillights + jerrycan
    chassis.add(
      createTubeFromPoints(
        [
          [0.98, 1.52, -0.4],
          [1.04, 2.22, -0.45],
          [0.94, 2.72, -0.52],
        ],
        0.052,
        chromeMat,
        10,
        8,
      ),
    );
    [-0.66, 0.66].forEach((tx) => {
      const frontLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14), headLightMat);
      frontLamp.rotation.x = Math.PI / 2;
      frontLamp.position.set(tx, 1.32, 2.09);
      const rearLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 12), tailLightMat);
      rearLamp.rotation.x = Math.PI / 2;
      rearLamp.position.set(tx, 1.38, -2.08);
      chassis.add(frontLamp, rearLamp);
    });
    const rPlateSherp = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.105), plateMat);
    rPlateSherp.rotation.y = Math.PI;
    rPlateSherp.position.set(0, 1.24, -2.09);
    const rearFuelCan = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.46, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xb33424, roughness: 0.48, metalness: 0.3 }),
    );
    rearFuelCan.position.set(-0.62, 1.66, -1.94);
    chassis.add(rPlateSherp, rearFuelCan);

    leftBeam.position.set(-0.65, 2.15, 6.8);
    rightBeam.position.set(0.65, 2.15, 6.8);

    cockpitDriver = addDetailedCockpit(chassis, {
      floorY: 1.32,
      seatZ: 0.64,
      seatSpreadX: 0.44,
      dashZ: 1.34,
      dashY: 1.68,
      dashW: 1.62,
      cabinHalfW: 0.84,
      cabinFrontZ: 1.56,
      cabinRearZ: -1.4,
      visorY: 2.36,
      seatMat,
      darkTrimMat,
      dashClusterMat,
      chromeMat,
      steeringWheel,
    });
    cockpitCameraPos = new THREE.Vector3(0.44, 2.14, 0.56);

    // 4 Massive Low-Pressure Chevron Balloon Tires (unmistakable Sherp silhouette!)
    addWheel(-1.26, 0.8, 1.24, 0.8, 0.66, 'balloon');
    addWheel(1.26, 0.8, 1.24, 0.8, 0.66, 'balloon');
    addWheel(-1.26, 0.8, -1.24, 0.8, 0.66, 'balloon');
    addWheel(1.26, 0.8, -1.24, 0.8, 0.66, 'balloon');
  } else {
    // HOVERCRAFT (СВП «Арктика-Х») — Hypalon bag & angled finger skirt + marine wheelhouse + shrouded prop + articulated rudders
    const cushionCore = new THREE.Mesh(new THREE.CapsuleGeometry(1.12, 2.45, 8, 18), sidewallMat);
    cushionCore.rotation.x = Math.PI / 2;
    cushionCore.scale.set(1.18, 1.0, 0.32);
    cushionCore.position.set(0, 0.32, 0);
    cushionCore.castShadow = true;
    chassis.add(cushionCore);

    const fingerGeo = new THREE.BoxGeometry(0.24, 0.34, 0.24);
    const fingerCount = 28;
    for (let i = 0; i < fingerCount; i++) {
      const a = (i / fingerCount) * Math.PI * 2;
      const fx = Math.sin(a) * 1.32;
      const fz = Math.cos(a) * 2.38;
      const finger = new THREE.Mesh(fingerGeo, sidewallMat);
      finger.position.set(fx, 0.18, fz);
      finger.rotation.y = a;
      finger.rotation.x = Math.cos(a) * 0.28;
      finger.rotation.z = -Math.sin(a) * 0.28;
      chassis.add(finger);
    }

    // Boat-Plan Composite Hull Deck + Non-Skid Foredeck Walking Mat
    const hullPlan = new THREE.Shape();
    hullPlan.moveTo(0, 2.55);
    hullPlan.quadraticCurveTo(1.26, 2.15, 1.3, 0.85);
    hullPlan.lineTo(1.28, -2.05);
    hullPlan.quadraticCurveTo(1.15, -2.42, 0.72, -2.45);
    hullPlan.lineTo(-0.72, -2.45);
    hullPlan.quadraticCurveTo(-1.15, -2.42, -1.28, -2.05);
    hullPlan.lineTo(-1.3, 0.85);
    hullPlan.quadraticCurveTo(-1.26, 2.15, 0, 2.55);

    const deckGeo = new THREE.ExtrudeGeometry(hullPlan, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, bodyMat);
    deck.position.set(0, 0.72, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    chassis.add(deck);

    // Side cabin coaming bulwarks (hollow inside the wheelhouse!)
    [-0.91, 0.91].forEach((sx) => {
      const bulwark = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 2.34), bodyMat);
      bulwark.position.set(sx, 0.83, 0.39);
      bulwark.castShadow = true;
      chassis.add(bulwark);
    });
    const bowCoaming = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 0.14), bodyMat);
    bowCoaming.position.set(0, 0.83, 1.54);
    const aftBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 0.14), bodyMat);
    aftBulkhead.position.set(0, 0.83, -0.78);
    chassis.add(bowCoaming, aftBulkhead);

    const nonSkidMat = new THREE.MeshStandardMaterial({ color: 0x3b444a, roughness: 0.94, metalness: 0.05 });
    const foredeckMat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.82), nonSkidMat);
    foredeckMat.position.set(0, 0.78, 1.98);
    chassis.add(foredeckMat);

    // Rescue-orange marine sheer bumper
    const sheerPts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      sheerPts.push([Math.sin(a) * 1.36, 0.68, Math.cos(a) * 2.52]);
    }
    chassis.add(createTubeFromPoints(sheerPts, 0.072, trimMat, 36, 8));

    // Framed Marine Wheelhouse Cabin
    addFramedGreenhouse(chassis, {
      baseY: 0.92,
      height: 0.82,
      frontZ: 1.56,
      rearZ: -0.78,
      roofFrontZ: 1.12,
      roofRearZ: -0.72,
      bottomHalfW: 0.95,
      topHalfW: 0.76,
      midPillarZ: 0.35,
      bodyMat,
      trimMat: darkTrimMat,
      windshieldMat,
      sideGlassMat,
      headlinerMat,
      wiperBaseY: 0.95,
      wiperZ: 1.55,
    });

    // Bow stainless safety pulpit rails, nav lamps, rescue lifebuoy, and radar dome
    [-1, 1].forEach((side) => {
      chassis.add(
        createTubeFromPoints(
          [
            [side * 1.08, 0.92, 1.25],
            [side * 0.95, 1.24, 1.65],
            [side * 0.46, 1.24, 2.25],
            [side * 0.36, 0.92, 2.32],
          ],
          0.024,
          chromeMat,
          12,
          6,
        ),
      );
      const navLamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 8),
        new THREE.MeshStandardMaterial({
          color: side < 0 ? 0xe63529 : 0x26c954,
          emissive: side < 0 ? 0xb81d14 : 0x168f38,
          emissiveIntensity: 0.9,
        }),
      );
      navLamp.position.set(side * 0.72, 1.82, 0.66);
      chassis.add(navLamp);
    });

    // Orange lifebuoy mounted on starboard cabin flank
    const lifebuoy = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 10, 18), trimMat);
    lifebuoy.rotation.y = Math.PI / 2;
    lifebuoy.position.set(0.92, 1.26, -0.32);
    chassis.add(lifebuoy);

    const mast = createTubeFromPoints(
      [
        [0, 1.8, -0.25],
        [0, 2.36, -0.42],
      ],
      0.032,
      chromeMat,
      6,
      8,
    );
    const radarDome = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.14, 16), bodyMat);
    radarDome.position.set(0, 2.38, -0.42);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), amberMat);
    beacon.position.set(0, 2.5, -0.42);
    chassis.add(mast, radarDome, beacon);

    // Aerodynamic Bell-Mouth Propulsion Fan Duct + 5-Blade Propeller + Articulated Twin Rudders
    const ductPts = [
      new THREE.Vector2(0.84, -0.28),
      new THREE.Vector2(0.95, -0.22),
      new THREE.Vector2(1.02, 0.0),
      new THREE.Vector2(0.96, 0.24),
      new THREE.Vector2(0.85, 0.28),
      new THREE.Vector2(0.82, 0.0),
      new THREE.Vector2(0.84, -0.28),
    ];
    const ductGeo = new THREE.LatheGeometry(ductPts, 28);
    ductGeo.rotateX(Math.PI / 2);
    const shroud = new THREE.Mesh(ductGeo, trimMat);
    shroud.position.set(0, 1.62, -1.78);
    shroud.castShadow = true;
    chassis.add(shroud);

    [-0.36, 0.36].forEach((rx) => {
      const rudderPivot = new THREE.Group();
      rudderPivot.position.set(rx, 1.62, -2.32);
      const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.058, 1.2, 0.42), bodyMat);
      rudder.castShadow = true;
      const rudderStripe = new THREE.Mesh(new THREE.BoxGeometry(0.066, 1.14, 0.095), trimMat);
      rudderStripe.position.set(0, 0, -0.17);
      rudderPivot.add(rudder, rudderStripe);
      chassis.add(rudderPivot);
      rudders.push(rudderPivot);
    });

    propeller = new THREE.Group();
    propeller.position.set(0, 1.62, -1.78);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 14), chromeMat);
    spinner.rotation.x = Math.PI / 2;
    spinner.position.z = 0.08;
    propeller.add(spinner);
    for (let i = 0; i < 5; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.025), darkTrimMat);
      const a = (i / 5) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0);
      blade.rotation.z = a - Math.PI / 2;
      blade.rotation.y = 0.32;
      propeller.add(blade);
    }
    chassis.add(propeller);

    // Marine spotlights on bow
    [-0.68, 0.68].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 14), headLightMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(hx, 1.02, 1.98);
      chassis.add(hl);
    });
    leftBeam.position.set(-0.68, 0.98, 7.2);
    rightBeam.position.set(0.68, 0.98, 7.2);

    cockpitDriver = addDetailedCockpit(chassis, {
      floorY: 0.76,
      seatZ: 0.55,
      seatSpreadX: 0.42,
      dashZ: 1.32,
      dashY: 1.15,
      dashW: 1.56,
      cabinHalfW: 0.88,
      cabinFrontZ: 1.52,
      cabinRearZ: -0.72,
      visorY: 1.66,
      seatMat,
      darkTrimMat,
      dashClusterMat,
      chromeMat,
      steeringWheel,
    });
    cockpitCameraPos = new THREE.Vector3(0.42, 1.54, 0.7);
  }

  let lastNightF = 0;
  let isBraking = false;
  const applyLightState = () => {
    const f = lastNightF;
    headLightMat.emissiveIntensity = 0.18 + f * 2.8;
    tailLightMat.emissiveIntensity = (isBraking ? 2.6 : 0.22) + f * 1.45;
    dashClusterMat.emissiveIntensity = 0.45 + f * 0.65;
    headSpot.intensity = f > 0.35 ? (f - 0.35) * 42 : 0;
    const nightBeam = f > 0.62 ? (f - 0.62) / 0.38 : 0;
    beamMat.opacity = nightBeam * 0.085;
    leftBeam.visible = nightBeam > 0.02;
    rightBeam.visible = nightBeam > 0.02;
  };

  const setNightLights = (nightFactor: number) => {
    lastNightF = THREE.MathUtils.clamp(nightFactor, 0, 1);
    applyLightState();
  };
  const setBraking = (braking: boolean) => {
    if (isBraking !== braking) {
      isBraking = braking;
      applyLightState();
    }
  };
  const setDriverSeated = (seated: boolean) => {
    cockpitDriver?.setDriverSeated(seated);
  };
  const setFirstPersonDriverHidden = (hidden: boolean) => {
    cockpitDriver?.setFirstPersonDriverHidden(hidden);
  };
  const setDriverSteer = (steerNorm: number) => {
    cockpitDriver?.setDriverSteer(steerNorm);
  };
  const applyDamageVisuals = (damage: VehicleDamageState) => {
    const integrity = THREE.MathUtils.clamp(damage.bodyIntegrity ?? 100, 0, 100);
    bodyMat.roughness = THREE.MathUtils.clamp(baseBodyRoughness + ((100 - integrity) / 100) * 0.42, 0.2, 0.78);

    const flats = damage.flatTires ?? [false, false, false, false];
    let flatCount = 0;
    let leftFlats = 0;
    let rightFlats = 0;
    let frontFlats = 0;
    let rearFlats = 0;
    for (let i = 0; i < wheels.length; i++) {
      const isFlat = Boolean(flats[i]);
      if (isFlat) {
        flatCount++;
        if (i === 0 || i === 2) leftFlats++;
        if (i === 1 || i === 3) rightFlats++;
        if (i < 2) frontFlats++;
        else rearFlats++;
        wheels[i].scale.set(1.06, 0.72, 1.06);
        wheelFlatDrop[i] = 0.09;
      } else {
        wheels[i].scale.set(1, 1, 1);
        wheelFlatDrop[i] = 0;
      }
    }
    damageTilt.dropY = -flatCount * 0.026 - ((100 - integrity) / 100) * 0.02;
    damageTilt.roll = (leftFlats - rightFlats) * 0.048 + (damage.hoodDented ? 0.015 : 0);
    damageTilt.pitch = (rearFlats - frontFlats) * 0.032;

    if (hoodGroup) {
      if (damage.hoodDented) {
        hoodGroup.rotation.x = -0.14;
        hoodGroup.rotation.z = 0.03;
        hoodGroup.position.y = (vehicleClass === 'offroad' ? 1.28 : 0.96) + 0.035;
      } else {
        hoodGroup.rotation.set(0, 0, 0);
        hoodGroup.position.y = vehicleClass === 'offroad' ? 1.28 : 0.96;
      }
    }
    if (frontBumperGroup) {
      if (damage.detachedBumper) {
        frontBumperGroup.visible = integrity > 55;
        frontBumperGroup.rotation.z = 0.22;
        frontBumperGroup.rotation.x = 0.16;
        frontBumperGroup.position.y = -0.12;
      } else {
        frontBumperGroup.visible = true;
        frontBumperGroup.rotation.set(0, 0, 0);
        frontBumperGroup.position.y = 0;
      }
    }
    if (leftMirrorGroup) {
      leftMirrorGroup.visible = !damage.detachedMirror;
    }
  };

  setNightLights(0);

  return {
    root,
    chassis,
    wheels,
    wheelKnuckles,
    wheelRestY,
    wheelFlatDrop,
    damageTilt,
    rudders,
    propeller,
    steeringWheel,
    cockpitCameraPos,
    setNightLights,
    setBraking,
    setDriverSeated,
    setFirstPersonDriverHidden,
    setDriverSteer,
    applyDamageVisuals,
  };
}
