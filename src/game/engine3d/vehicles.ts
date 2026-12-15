import * as THREE from 'three';
import { VEHICLE_BY_ID } from '../data/catalog';
import type { VehicleClass } from '../types';

export interface VehicleRig {
  root: THREE.Group;
  chassis: THREE.Group;
  wheels: THREE.Object3D[];
  propeller: THREE.Object3D | null;
  steeringWheel: THREE.Object3D;
  cockpitCameraPos: THREE.Vector3;
  setNightLights: (nightFactor: number) => void;
  setBraking?: (braking: boolean) => void;
}

/**
 * Creates a tapered automotive/marine loft (wider at bottom beltline, narrower at roof — real tumblehome!)
 * between a bottom rectangle (bw x bd) and a top rectangle (tw x td) with optional Z shift.
 * Produces authentic sloped windshields, sloped rear glass, and angled side windows instead of boxy cubes.
 */
function createTaperedLoft(
  bottomW: number,
  bottomD: number,
  topW: number,
  topD: number,
  height: number,
  topOffsetZ = 0,
): THREE.BufferGeometry {
  const bw = bottomW * 0.5;
  const bd = bottomD * 0.5;
  const tw = topW * 0.5;
  const td = topD * 0.5;

  // 8 corners: 0..3 bottom (FL, FR, RR, RL), 4..7 top (FL, FR, RR, RL)
  // +Z is vehicle front, -Z is vehicle rear
  const verts = [
    [-bw, 0, bd],
    [bw, 0, bd],
    [bw, 0, -bd],
    [-bw, 0, -bd],
    [-tw, height, td + topOffsetZ],
    [tw, height, td + topOffsetZ],
    [tw, height, -td + topOffsetZ],
    [-tw, height, -td + topOffsetZ],
  ];

  // Build crisp non-indexed faces with clean per-face normals
  const faces = [
    // Top roof
    [4, 5, 6],
    [4, 6, 7],
    // Front windshield (+Z)
    [0, 1, 5],
    [0, 5, 4],
    // Rear window (-Z)
    [2, 3, 7],
    [2, 7, 6],
    // Right side (+X)
    [1, 2, 6],
    [1, 6, 5],
    // Left side (-X)
    [3, 0, 4],
    [3, 4, 7],
    // Bottom cap
    [0, 3, 2],
    [0, 2, 1],
  ];

  const positions: number[] = [];
  for (const [a, b, c] of faces) {
    positions.push(...verts[a], ...verts[b], ...verts[c]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a curved tubular bar/railing/snorkel/rollcage using TubeGeometry.
 */
function createTubeFromPoints(
  points: Array<[number, number, number]>,
  radius: number,
  material: THREE.Material,
  tubularSegments = 18,
  radialSegments = 8,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Builds a realistic multi-part wheel with rounded tire sidewalls, recessed brake rotor,
 * sculpted multi-spoke alloy rim, center hub, and optional chunky off-road/swamp tread lugs.
 */
function buildRealisticWheel(
  radius: number,
  width: number,
  style: 'alloy' | 'offroad' | 'balloon',
  rubberMat: THREE.Material,
  rimMat: THREE.Material,
  darkMetalMat: THREE.Material,
  accentMat: THREE.Material,
): THREE.Group {
  const wg = new THREE.Group();

  // Outer tread cylinder + rounded sidewall tori so tires look genuinely curved, not sharp cans
  const treadRadius = radius * 0.96;
  const tread = new THREE.Mesh(
    new THREE.CylinderGeometry(treadRadius, treadRadius, width * 0.78, 22),
    rubberMat,
  );
  tread.rotation.z = Math.PI / 2;
  tread.castShadow = true;
  wg.add(tread);

  const sidewallTube = style === 'balloon' ? width * 0.24 : width * 0.16;
  const sidewallMajor = radius - sidewallTube * 0.85;
  [-1, 1].forEach((side) => {
    const sw = new THREE.Mesh(
      new THREE.TorusGeometry(sidewallMajor, sidewallTube, 10, 22),
      rubberMat,
    );
    sw.rotation.y = Math.PI / 2;
    sw.position.x = side * (width * 0.32);
    sw.castShadow = true;
    wg.add(sw);
  });

  // Chunky molded tread lugs for off-road & swamp balloon tires
  if (style === 'offroad' || style === 'balloon') {
    const lugCount = style === 'balloon' ? 14 : 12;
    const lugGeo = new THREE.BoxGeometry(
      width * (style === 'balloon' ? 0.86 : 0.74),
      style === 'balloon' ? 0.055 : 0.028,
      style === 'balloon' ? 0.1 : 0.055,
    );
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, rubberMat);
      lug.position.set(0, Math.cos(a) * (radius - 0.01), Math.sin(a) * (radius - 0.01));
      lug.rotation.x = -a;
      lug.rotation.y = style === 'balloon' ? (i % 2 === 0 ? 0.22 : -0.22) : 0;
      wg.add(lug);
    }
  }

  // Recessed dark brake drum / rotor dish
  const rimOuterR = radius * (style === 'balloon' ? 0.44 : style === 'offroad' ? 0.54 : 0.62);
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(rimOuterR, rimOuterR, width * 0.72, 18),
    darkMetalMat,
  );
  barrel.rotation.z = Math.PI / 2;
  wg.add(barrel);

  // Outer metallic rim lip ring on both faces
  [-1, 1].forEach((side) => {
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rimOuterR * 0.96, 0.022, 8, 18), rimMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = side * (width * 0.41);
    wg.add(lip);
  });

  // Sculpted spokes + center hub cap on outer face (both sides so left/right wheels both look detailed)
  const spokeCount = style === 'alloy' ? 5 : 6;
  const spokeGeo = new THREE.BoxGeometry(0.032, rimOuterR * 1.72, rimOuterR * 0.2);
  [-1, 1].forEach((side) => {
    const faceX = side * (width * 0.39);
    for (let i = 0; i < spokeCount; i++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.position.x = faceX;
      sp.rotation.x = (i / spokeCount) * Math.PI;
      wg.add(sp);
    }
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(rimOuterR * 0.28, rimOuterR * 0.32, 0.06, 12),
      style === 'balloon' ? accentMat : rimMat,
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.x = side * (width * 0.42);
    wg.add(hub);
  });

  return wg;
}

/**
 * Adds a rounded curved wheel-arch fender flare over each wheel position.
 */
function addFenderFlare(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius: number,
  thickness: number,
  mat: THREE.Material,
): void {
  const flare = new THREE.Mesh(
    new THREE.TorusGeometry(radius, thickness, 8, 14, Math.PI * 0.94),
    mat,
  );
  flare.rotation.y = Math.PI / 2;
  flare.rotation.z = 0.09;
  flare.position.set(x, y, z);
  flare.castShadow = true;
  parent.add(flare);
}

/**
 * Adds interior front seats + headrests visible cleanly through the tinted greenhouse glass.
 */
function addCabinSeats(parent: THREE.Object3D, baseY: number, zPos: number, spreadX: number, mat: THREE.Material): void {
  [-spreadX, spreadX].forEach((sx) => {
    const seatBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.32, 4, 8), mat);
    seatBack.scale.set(1.25, 1.0, 0.45);
    seatBack.rotation.x = -0.18;
    seatBack.position.set(sx, baseY + 0.25, zPos - 0.14);
    const headrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.08, 4, 8), mat);
    headrest.scale.set(1.25, 1.0, 0.65);
    headrest.position.set(sx, baseY + 0.56, zPos - 0.2);
    parent.add(seatBack, headrest);
  });
}

/**
 * Builds high-craft, sculpted automotive and marine vehicles with automotive clearcoat paint,
 * tapered tumblehome cabins, dark glazed windows with A/B/C pillars, wheel arch flares,
 * detailed spoked wheels, mirrors, grilles, exhausts, and dynamic night headlights.
 */
export function createVehicleRig(vehicleClass: VehicleClass, contactShadowMap: THREE.Texture): VehicleRig {
  const spec = VEHICLE_BY_ID[vehicleClass];
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  // Soft radial contact shadow right underneath vehicle
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(vehicleClass === 'hovercraft' ? 4.0 : 3.0, vehicleClass === 'hovercraft' ? 6.4 : 5.5),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Automotive & marine PBR materials with authentic clearcoat & roughness separation
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.bodyColor,
    roughness: vehicleClass === 'sedan' ? 0.22 : vehicleClass === 'hovercraft' ? 0.28 : 0.36,
    metalness: vehicleClass === 'hovercraft' ? 0.24 : 0.52,
    clearcoat: vehicleClass === 'swamp_buggy' ? 0.42 : 0.96,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.68,
    metalness: 0.22,
    envMapIntensity: 1.1,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e2224, roughness: 0.82, metalness: 0.15 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe8eef4,
    roughness: 0.1,
    metalness: 0.96,
    envMapIntensity: 1.9,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd8dfe6,
    roughness: 0.16,
    metalness: 0.9,
    envMapIntensity: 1.6,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x191b1c, roughness: 0.92, metalness: 0.04 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.88, metalness: 0.04 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x172b3a,
    roughness: 0.04,
    metalness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.0,
    transparent: true,
    opacity: 0.68,
  });
  // Extra-clear windshield for 1st-person cockpit visibility
  const windshieldMat = new THREE.MeshPhysicalMaterial({
    color: 0x7aa4be,
    roughness: 0.04,
    metalness: 0.22,
    clearcoat: 1.0,
    envMapIntensity: 1.75,
    transparent: true,
    opacity: 0.26,
  });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e2,
    emissive: 0xffe49c,
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.1,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xeb9224,
    emissive: 0xc26c0c,
    emissiveIntensity: 0.3,
    roughness: 0.22,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xc92620,
    emissive: 0xa61914,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xedf0f2, roughness: 0.45, metalness: 0.05 });

  // Real road-illuminating night SpotLight + ultra-subtle night-only volumetric cones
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

  const headSpot = new THREE.SpotLight(0xfff0c8, 0, 38, Math.PI / 4.2, 0.58, 1.5);
  headSpot.position.set(0, 1.05, 2.25);
  headSpot.target.position.set(0, 0.1, 18.0);
  chassis.add(headSpot, headSpot.target);

  const wheels: THREE.Object3D[] = [];
  let propeller: THREE.Object3D | null = null;
  let cockpitCameraPos = new THREE.Vector3(0.36, 1.44, 0.22);

  // Detailed steering wheel
  const steeringWheel = new THREE.Group();
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.017, 8, 20), rubberMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 12), darkTrimMat);
  wheelHub.rotation.x = Math.PI / 2;
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.016), chromeMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.13, 0.016), chromeMat);
  spokeV.position.y = -0.065;
  steeringWheel.add(wheelRim, wheelHub, spokeH, spokeV);

  const addWheel = (
    x: number,
    y: number,
    z: number,
    radius: number,
    width: number,
    style: 'alloy' | 'offroad' | 'balloon',
  ) => {
    const wg = buildRealisticWheel(radius, width, style, rubberMat, rimMat, darkTrimMat, trimMat);
    wg.position.set(x, y, z);
    root.add(wg);
    wheels.push(wg);
  };

  if (vehicleClass === 'sedan') {
    // 1. Sculpted lower car body with genuine wheel-well arch cutouts & curved front/rear overhangs
    const lowerShape = new THREE.Shape();
    lowerShape.moveTo(-2.22, 0.36);
    lowerShape.quadraticCurveTo(-2.28, 0.62, -2.14, 0.9); // curved rear bumper -> trunk deck
    lowerShape.lineTo(-1.32, 0.97); // trunk lid
    lowerShape.lineTo(1.02, 0.99); // beltline along doors
    lowerShape.quadraticCurveTo(1.65, 0.96, 2.16, 0.78); // sleek sloped hood
    lowerShape.quadraticCurveTo(2.3, 0.56, 2.2, 0.34); // rounded front nose/bumper
    // Front wheel arch cutout
    lowerShape.lineTo(1.74, 0.34);
    lowerShape.absarc(1.36, 0.38, 0.39, 0, Math.PI, false);
    // Rocker sill between wheels
    lowerShape.lineTo(-0.97, 0.34);
    // Rear wheel arch cutout
    lowerShape.absarc(-1.36, 0.38, 0.39, 0, Math.PI, false);
    lowerShape.closePath();

    const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
      depth: 1.66,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.08,
      bevelSegments: 4,
    });
    lowerGeo.translate(0, 0, -0.83);
    lowerGeo.rotateY(-Math.PI / 2);
    const lowerBody = new THREE.Mesh(lowerGeo, bodyMat);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    chassis.add(lowerBody);

    // Dark recessed underbody floor pan & inner wheel well liners
    const underPan = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.22, 4.15), darkTrimMat);
    underPan.position.set(0, 0.42, 0);
    chassis.add(underPan);

    // Subtle raised center hood power dome
    const hoodDome = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.75, 4, 10), bodyMat);
    hoodDome.rotation.x = Math.PI / 2;
    hoodDome.scale.set(1.35, 1.0, 0.14);
    hoodDome.position.set(0, 0.94, 1.48);
    chassis.add(hoodDome);

    // 2. Tapered Greenhouse Cabin (real automotive tumblehome — narrower curved roof!)
    const glassCabinGeo = createTaperedLoft(1.64, 2.28, 1.24, 1.28, 0.54, -0.14);
    const glassCabin = new THREE.Mesh(glassCabinGeo, glassMat);
    glassCabin.position.set(0, 0.96, -0.12);
    chassis.add(glassCabin);

    // Clearer front windshield overlay so 1st-person cockpit looks unobstructed
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.68), windshieldMat);
    frontGlass.position.set(0, 1.22, 0.8);
    frontGlass.rotation.x = -0.68;
    chassis.add(frontGlass);

    // Painted sculpted curved roof cap sitting cleanly atop the tapered greenhouse
    const roofCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.72, 6, 12), bodyMat);
    roofCap.rotation.x = Math.PI / 2;
    roofCap.scale.set(1.06, 1.0, 0.14);
    roofCap.position.set(0, 1.5, -0.26);
    roofCap.castShadow = true;
    chassis.add(roofCap);

    // Sleek painted A, B, and C pillars framing the greenhouse
    [-1, 1].forEach((side) => {
      // A-pillar (front windshield frame)
      chassis.add(
        createTubeFromPoints(
          [
            [side * 0.78, 0.97, 0.96],
            [side * 0.61, 1.49, 0.46],
          ],
          0.036,
          bodyMat,
          6,
          6,
        ),
      );
      // B-pillar (center door divider)
      chassis.add(
        createTubeFromPoints(
          [
            [side * 0.81, 0.97, -0.12],
            [side * 0.62, 1.49, -0.18],
          ],
          0.038,
          darkTrimMat,
          6,
          6,
        ),
      );
      // C-pillar (rear fastback roof pillar)
      chassis.add(
        createTubeFromPoints(
          [
            [side * 0.78, 0.97, -1.2],
            [side * 0.61, 1.49, -0.84],
          ],
          0.048,
          bodyMat,
          6,
          6,
        ),
      );
      // Sleek longitudinal roof rails
      chassis.add(
        createTubeFromPoints(
          [
            [side * 0.54, 1.52, 0.34],
            [side * 0.54, 1.55, -0.22],
            [side * 0.54, 1.52, -0.82],
          ],
          0.018,
          chromeMat,
          10,
          6,
        ),
      );
      // Chrome door handles (front & rear)
      [0.24, -0.58].forEach((dz) => {
        const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.11, 4, 6), chromeMat);
        handle.rotation.x = Math.PI / 2;
        handle.position.set(side * 0.91, 0.86, dz);
        chassis.add(handle);
      });
      // Aerodynamic side mirrors on stalks
      const stalk = createTubeFromPoints(
        [
          [side * 0.84, 0.98, 0.7],
          [side * 0.99, 1.04, 0.66],
        ],
        0.02,
        darkTrimMat,
        4,
        6,
      );
      const mirrorCap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bodyMat);
      mirrorCap.scale.set(1.2, 0.72, 0.78);
      mirrorCap.position.set(side * 1.03, 1.05, 0.64);
      chassis.add(stalk, mirrorCap);

      // Matte wheel-arch fender trims
      addFenderFlare(chassis, side * 0.87, 0.38, 1.36, 0.4, 0.04, darkTrimMat);
      addFenderFlare(chassis, side * 0.87, 0.38, -1.36, 0.4, 0.04, darkTrimMat);
    });

    // 3. Sculpted Front Grille, Dual Projector Headlights, Contoured Bumpers, Wraparound Taillights & Exhausts
    const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.08), darkTrimMat);
    grilleFrame.position.set(0, 0.65, 2.3);
    chassis.add(grilleFrame);
    for (let s = -1; s <= 1; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.022, 0.09), chromeMat);
      slat.position.set(0, 0.65 + s * 0.06, 2.31);
      chassis.add(slat);
    }
    const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.12, 0.08), darkTrimMat);
    lowerIntake.position.set(0, 0.4, 2.31);
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.03), plateMat);
    frontPlate.position.set(0, 0.47, 2.35);
    // Dark recessed rear license plate garnish + subtle trunk lip spoiler
    const rearGarnish = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.04), darkTrimMat);
    rearGarnish.position.set(0, 0.65, -2.31);
    const rearPlate = frontPlate.clone();
    rearPlate.position.set(0, 0.65, -2.34);
    const rearEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12), chromeMat);
    rearEmblem.rotation.x = Math.PI / 2;
    rearEmblem.position.set(0, 0.85, -2.31);
    const lipSpoiler = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 1.54, 4, 8), bodyMat);
    lipSpoiler.rotation.z = Math.PI / 2;
    lipSpoiler.position.set(0, 0.99, -2.2);
    const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.08), darkTrimMat);
    rearDiffuser.position.set(0, 0.35, -2.31);
    chassis.add(lowerIntake, frontPlate, rearGarnish, rearPlate, rearEmblem, lipSpoiler, rearDiffuser);

    // Contoured rounded bumper strips sitting proudly outside the beveled body
    const fBumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 1.66, 6, 10), trimMat);
    fBumper.rotation.z = Math.PI / 2;
    fBumper.position.set(0, 0.41, 2.28);
    const rBumper = fBumper.clone();
    rBumper.position.set(0, 0.42, -2.29);
    chassis.add(fBumper, rBumper);

    [-0.64, 0.64].forEach((hx) => {
      // Sculpted dual-optic headlight pod + amber corner blinker (proud of beveled nose)
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.2, 6, 10), lightMat);
      pod.rotation.z = Math.PI / 2;
      pod.scale.set(1, 1, 0.55);
      pod.position.set(hx, 0.7, 2.29);
      const blinker = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), amberMat);
      blinker.position.set(hx + Math.sign(hx) * 0.17, 0.7, 2.24);
      chassis.add(pod, blinker);

      // Prominent multi-element crimson + amber + white reverse taillights (proud at z = -2.32!)
      const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.06), darkTrimMat);
      tailHousing.position.set(hx, 0.77, -2.3);
      const tailRed = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.24, 6, 10), tailLightMat);
      tailRed.rotation.z = Math.PI / 2;
      tailRed.scale.set(1, 1, 0.55);
      tailRed.position.set(hx + Math.sign(hx) * 0.04, 0.79, -2.32);
      const tailAmber = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.05), amberMat);
      tailAmber.position.set(hx + Math.sign(hx) * 0.14, 0.72, -2.32);
      const tailRev = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.05), plateMat);
      tailRev.position.set(hx - Math.sign(hx) * 0.08, 0.72, -2.32);
      chassis.add(tailHousing, tailRed, tailAmber, tailRev);

      // Chrome exhaust tailpipe
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 10), chromeMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(hx * 0.78, 0.31, -2.34);
      chassis.add(exhaust);
    });

    leftBeam.position.set(-0.64, 0.66, 7.2);
    rightBeam.position.set(0.64, 0.66, 7.2);

    // Interior dashboard, seats & steering wheel
    addCabinSeats(chassis, 0.66, -0.05, 0.36, seatMat);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.2, 0.42), darkTrimMat);
    dash.position.set(0, 0.92, 0.64);
    chassis.add(dash);
    steeringWheel.position.set(0.36, 1.0, 0.54);
    steeringWheel.rotation.x = -0.35;
    chassis.add(steeringWheel);
    cockpitCameraPos = new THREE.Vector3(0.36, 1.32, 0.14);

    // 4 Realistic 5-Spoke Alloy Wheels with planted stance
    addWheel(-0.95, 0.36, 1.36, 0.36, 0.25, 'alloy');
    addWheel(0.95, 0.36, 1.36, 0.36, 0.25, 'alloy');
    addWheel(-0.95, 0.36, -1.36, 0.36, 0.25, 'alloy');
    addWheel(0.95, 0.36, -1.36, 0.36, 0.25, 'alloy');
  } else if (vehicleClass === 'offroad') {
    // 1. Sculpted Expedition 4x4 Body with High Wheel Arch Cutouts & Angled Front Apron
    const lowerShape = new THREE.Shape();
    lowerShape.moveTo(-2.12, 0.58);
    lowerShape.lineTo(-2.1, 1.24);
    lowerShape.lineTo(1.05, 1.28);
    lowerShape.quadraticCurveTo(1.72, 1.26, 2.12, 1.12);
    lowerShape.lineTo(2.16, 0.72);
    lowerShape.lineTo(1.92, 0.54);
    lowerShape.lineTo(1.78, 0.54);
    lowerShape.absarc(1.36, 0.52, 0.5, 0, Math.PI, false);
    lowerShape.lineTo(-0.86, 0.54);
    lowerShape.absarc(-1.36, 0.52, 0.5, 0, Math.PI, false);
    lowerShape.closePath();

    const suvGeo = new THREE.ExtrudeGeometry(lowerShape, {
      depth: 1.76,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.07,
      bevelSegments: 3,
    });
    suvGeo.translate(0, 0, -0.88);
    suvGeo.rotateY(-Math.PI / 2);
    const lowerBody = new THREE.Mesh(suvGeo, bodyMat);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    chassis.add(lowerBody);

    // Skid plate & chassis frame rails underneath
    const chassisFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 3.95), darkTrimMat);
    chassisFrame.position.set(0, 0.56, 0);
    const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.75), chromeMat);
    skidPlate.position.set(0, 0.5, 1.98);
    skidPlate.rotation.x = -0.35;
    chassis.add(chassisFrame, skidPlate);

    // Raised hood scoop
    const hoodScoop = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.56, 4, 8), bodyMat);
    hoodScoop.rotation.x = Math.PI / 2;
    hoodScoop.scale.set(1.25, 1.0, 0.22);
    hoodScoop.position.set(0, 1.29, 1.44);
    chassis.add(hoodScoop);

    // 2. Tapered Expedition Greenhouse Cabin (sloped windshield + dark side/cargo windows + sturdy pillars)
    const cabinLoft = createTaperedLoft(1.74, 2.75, 1.48, 2.22, 0.68, -0.2);
    const cabinGlass = new THREE.Mesh(cabinLoft, glassMat);
    cabinGlass.position.set(0, 1.26, -0.52);
    chassis.add(cabinGlass);

    const roofCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 1.25, 6, 12), bodyMat);
    roofCap.rotation.x = Math.PI / 2;
    roofCap.scale.set(1.04, 1.0, 0.14);
    roofCap.position.set(0, 1.96, -0.74);
    roofCap.castShadow = true;
    chassis.add(roofCap);

    [-1, 1].forEach((side) => {
      // A, B, C, D pillars
      const pillars: Array<[[number, number, number], [number, number, number], number]> = [
        [[side * 0.85, 1.26, 0.82], [side * 0.73, 1.94, 0.38], 0.044],
        [[side * 0.86, 1.26, -0.05], [side * 0.74, 1.94, -0.1], 0.044],
        [[side * 0.86, 1.26, -0.98], [side * 0.74, 1.94, -1.02], 0.046],
        [[side * 0.85, 1.26, -1.86], [side * 0.73, 1.94, -1.82], 0.052],
      ];
      for (const [p0, p1, rad] of pillars) {
        chassis.add(createTubeFromPoints([p0, p1], rad, bodyMat, 4, 6));
      }

      // Chunky matte wheel-arch flares + steel running board
      addFenderFlare(chassis, side * 0.96, 0.52, 1.36, 0.52, 0.065, darkTrimMat);
      addFenderFlare(chassis, side * 0.96, 0.52, -1.36, 0.52, 0.065, darkTrimMat);
      const step = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.65, 8), darkTrimMat);
      step.rotation.x = Math.PI / 2;
      step.position.set(side * 1.0, 0.45, 0);
      chassis.add(step);

      // Rugged boxy-rounded side mirrors on tubular arms
      chassis.add(
        createTubeFromPoints(
          [
            [side * 0.88, 1.34, 0.66],
            [side * 1.08, 1.4, 0.62],
          ],
          0.02,
          darkTrimMat,
          4,
          6,
        ),
      );
      const mirror = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.09, 4, 8), darkTrimMat);
      mirror.scale.set(0.7, 1.15, 0.65);
      mirror.position.set(side * 1.1, 1.42, 0.62);
      chassis.add(mirror);
    });

    // 3. Tubular Steel Front Bullbar, Winch, Slatted Grille, Round Headlights & Snorkel
    const bullBar = createTubeFromPoints(
      [
        [-0.86, 0.64, 2.24],
        [-0.78, 1.14, 2.28],
        [0, 1.18, 2.31],
        [0.78, 1.14, 2.28],
        [0.86, 0.64, 2.24],
      ],
      0.042,
      darkTrimMat,
      16,
      8,
    );
    const bullMid = createTubeFromPoints(
      [
        [-0.82, 0.88, 2.27],
        [0.82, 0.88, 2.27],
      ],
      0.032,
      darkTrimMat,
      8,
      8,
    );
    const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.44, 12), chromeMat);
    winch.rotation.z = Math.PI / 2;
    winch.position.set(0, 0.72, 2.25);
    chassis.add(bullBar, bullMid, winch);

    // Classic slotted 4x4 grille (proud of bevel)
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.34, 0.08), darkTrimMat);
    grille.position.set(0, 0.98, 2.24);
    chassis.add(grille);
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.1), trimMat);
      bar.position.set(i * 0.13, 0.98, 2.26);
      chassis.add(bar);
    }

    // Rear steel step bumper + license plate
    const rearBumper4x4 = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 1.76, 4, 8), darkTrimMat);
    rearBumper4x4.rotation.z = Math.PI / 2;
    rearBumper4x4.position.set(0, 0.62, -2.23);
    chassis.add(rearBumper4x4);

    // Round chrome-bezel headlights + amber signals + fog lamps + proud vertical taillights
    [-0.68, 0.68].forEach((hx) => {
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.024, 8, 16), chromeMat);
      bezel.position.set(hx, 1.0, 2.27);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 14), lightMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(hx, 1.0, 2.26);
      const amber = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), amberMat);
      amber.position.set(hx + Math.sign(hx) * 0.16, 0.92, 2.25);
      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), lightMat);
      fog.rotation.x = Math.PI / 2;
      fog.position.set(hx * 0.56, 0.95, 2.33);
      chassis.add(bezel, lens, amber, fog);

      const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.2, 4, 8), tailLightMat);
      tl.position.set(hx * 1.12, 1.02, -2.23);
      const tlAmber = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), amberMat);
      tlAmber.position.set(hx * 1.12, 0.88, -2.23);
      chassis.add(tl, tlAmber);
    });

    // External curved snorkel along passenger A-pillar
    chassis.add(
      createTubeFromPoints(
        [
          [0.95, 1.18, 1.15],
          [0.95, 1.32, 0.82],
          [0.82, 1.98, 0.36],
          [0.82, 2.08, 0.28],
        ],
        0.045,
        darkTrimMat,
        14,
        8,
      ),
    );

    // Tubular Expedition Roof Rack + Spare Jerrycan & Camp Roll
    const rackLoop = createTubeFromPoints(
      [
        [-0.7, 2.04, 0.22],
        [0.7, 2.04, 0.22],
        [0.7, 2.04, -1.72],
        [-0.7, 2.04, -1.72],
        [-0.7, 2.04, 0.22],
      ],
      0.028,
      darkTrimMat,
      20,
      6,
    );
    const jerryCan = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.2, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xa63126, roughness: 0.52, metalness: 0.28 }),
    );
    jerryCan.position.set(-0.34, 2.1, -1.1);
    const tarpRoll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 1.15, 10),
      new THREE.MeshStandardMaterial({ color: 0x5c694c, roughness: 0.9 }),
    );
    tarpRoll.rotation.z = Math.PI / 2;
    tarpRoll.position.set(0, 2.12, -0.32);
    chassis.add(rackLoop, jerryCan, tarpRoll);

    // Rear-mounted full-size spare wheel proud of bevel
    const spare = buildRealisticWheel(0.42, 0.26, 'offroad', rubberMat, rimMat, darkTrimMat, trimMat);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.2, -2.35);
    chassis.add(spare);

    leftBeam.position.set(-0.68, 0.96, 7.2);
    rightBeam.position.set(0.68, 0.96, 7.2);

    // Interior
    addCabinSeats(chassis, 0.96, -0.1, 0.42, seatMat);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.22, 0.42), darkTrimMat);
    dash.position.set(0, 1.32, 0.56);
    chassis.add(dash);
    steeringWheel.position.set(0.42, 1.4, 0.48);
    steeringWheel.rotation.x = -0.35;
    chassis.add(steeringWheel);
    cockpitCameraPos = new THREE.Vector3(0.42, 1.72, 0.12);

    // 4 Chunky Deep-Lug Off-Road Wheels
    addWheel(-1.02, 0.48, 1.36, 0.48, 0.34, 'offroad');
    addWheel(1.02, 0.48, 1.36, 0.48, 0.34, 'offroad');
    addWheel(-1.02, 0.48, -1.36, 0.48, 0.34, 'offroad');
    addWheel(1.02, 0.48, -1.36, 0.48, 0.34, 'offroad');
  } else if (vehicleClass === 'swamp_buggy') {
    // 1. Sculpted Angular Amphibious Boat-Prow Hull («Шерп / Болотник» — zero boxes!)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-1.82, 0.78);
    hullShape.lineTo(1.38, 0.72);
    hullShape.lineTo(2.05, 1.24); // angled amphibious prow!
    hullShape.lineTo(1.88, 1.62);
    hullShape.lineTo(-1.92, 1.56);
    hullShape.lineTo(-2.02, 1.08);
    hullShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 1.78,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    hullGeo.translate(0, 0, -0.89);
    hullGeo.rotateY(-Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, trimMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    chassis.add(hull);

    // 2. Sculpted Sloped Forward-Control Expedition Cab with Tapered Sides & Angled Nose
    const cabLoft = createTaperedLoft(1.86, 3.25, 1.48, 2.38, 0.96, -0.25);
    const cabGlass = new THREE.Mesh(cabLoft, glassMat);
    cabGlass.position.set(0, 1.54, -0.05);
    chassis.add(cabGlass);

    // Armored painted cab side panels & sloped roof shell
    const roofShell = new THREE.Mesh(new THREE.CapsuleGeometry(0.74, 1.15, 6, 12), bodyMat);
    roofShell.rotation.x = Math.PI / 2;
    roofShell.scale.set(1.04, 1.0, 0.18);
    roofShell.position.set(0, 2.52, -0.32);
    roofShell.castShadow = true;
    chassis.add(roofShell);

    // Rear solid body deck behind side windows
    const rearDeck = new THREE.Mesh(createTaperedLoft(1.88, 1.5, 1.52, 1.32, 0.94, 0.02), bodyMat);
    rearDeck.position.set(0, 1.55, -1.04);
    rearDeck.castShadow = true;
    chassis.add(rearDeck);

    // External tubular steel roll-cage, side protection rails & roof light-bar mount
    [-1, 1].forEach((side) => {
      chassis.add(
        createTubeFromPoints(
          [
            [side * 0.94, 1.48, 1.56],
            [side * 0.78, 2.52, 0.88],
            [side * 0.78, 2.54, -1.56],
            [side * 0.94, 1.5, -1.86],
          ],
          0.044,
          darkTrimMat,
          18,
          8,
        ),
      );
      // Heavy front bumper guard & tow hook
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.025, 6, 12), chromeMat);
      hook.position.set(side * 0.56, 1.12, 2.02);
      chassis.add(hook);
    });

    // Crossbar & multi-lens LED roof light bar
    const lightBarHousing = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 1.25, 4, 8), darkTrimMat);
    lightBarHousing.rotation.z = Math.PI / 2;
    lightBarHousing.position.set(0, 2.6, 0.96);
    chassis.add(lightBarHousing);
    for (let i = -3; i <= 3; i++) {
      const led = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 10), lightMat);
      led.rotation.x = Math.PI / 2;
      led.position.set(i * 0.18, 2.6, 1.03);
      chassis.add(led);
    }

    // Curved exhaust/snorkel stack + proud rear taillights & expedition jerrycan on back
    chassis.add(
      createTubeFromPoints(
        [
          [0.98, 1.52, -0.4],
          [1.04, 2.22, -0.45],
          [0.92, 2.68, -0.52],
        ],
        0.055,
        darkTrimMat,
        10,
        8,
      ),
    );
    [-0.68, 0.68].forEach((tx) => {
      const rearLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), tailLightMat);
      rearLamp.rotation.x = Math.PI / 2;
      rearLamp.position.set(tx, 1.38, -2.12);
      const frontLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), lightMat);
      frontLamp.rotation.x = Math.PI / 2;
      frontLamp.position.set(tx, 1.32, 2.08);
      chassis.add(rearLamp, frontLamp);
    });
    const rearFuelCan = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.16, 0.28, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0xb33424, roughness: 0.52, metalness: 0.25 }),
    );
    rearFuelCan.scale.set(1.2, 1.0, 0.55);
    rearFuelCan.position.set(0, 1.75, -1.94);
    chassis.add(rearFuelCan);
    leftBeam.position.set(-0.65, 2.15, 6.8);
    rightBeam.position.set(0.65, 2.15, 6.8);

    // Interior
    addCabinSeats(chassis, 1.48, 0.65, 0.44, seatMat);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 0.42), darkTrimMat);
    dash.position.set(0, 1.72, 1.24);
    chassis.add(dash);
    steeringWheel.position.set(0.44, 1.82, 1.14);
    steeringWheel.rotation.x = -0.35;
    chassis.add(steeringWheel);
    cockpitCameraPos = new THREE.Vector3(0.44, 2.18, 0.72);

    // 4 Massive Low-Pressure Chevron Balloon Tires (unmistakable Sherp silhouette!)
    addWheel(-1.26, 0.8, 1.24, 0.8, 0.66, 'balloon');
    addWheel(1.26, 0.8, 1.24, 0.8, 0.66, 'balloon');
    addWheel(-1.26, 0.8, -1.24, 0.8, 0.66, 'balloon');
    addWheel(1.26, 0.8, -1.24, 0.8, 0.66, 'balloon');
  } else {
    // HOVERCRAFT (СВП «Хивус / Арктика») — curved boat-plan hull + segmented finger skirt + twin fan ducts!
    // 1. Segmented inflatable rubber air-cushion skirt (24 sculpted rubber cushion fingers around perimeter!)
    const cushionCore = new THREE.Mesh(new THREE.CapsuleGeometry(1.12, 2.45, 8, 16), rubberMat);
    cushionCore.rotation.x = Math.PI / 2;
    cushionCore.scale.set(1.18, 1.0, 0.34);
    cushionCore.position.set(0, 0.28, 0);
    cushionCore.castShadow = true;
    chassis.add(cushionCore);

    const fingerGeo = new THREE.CapsuleGeometry(0.18, 0.26, 4, 8);
    const fingerCount = 24;
    for (let i = 0; i < fingerCount; i++) {
      const a = (i / fingerCount) * Math.PI * 2;
      const fx = Math.sin(a) * 1.32;
      const fz = Math.cos(a) * 2.38;
      const finger = new THREE.Mesh(fingerGeo, rubberMat);
      finger.position.set(fx, 0.24, fz);
      finger.rotation.z = -Math.sin(a) * 0.22;
      finger.rotation.x = Math.cos(a) * 0.22;
      chassis.add(finger);
    }

    // 2. Sculpted Boat-Plan Marine Hull Deck (curved pointed bow + wide rounded stern!)
    const hullPlan = new THREE.Shape();
    hullPlan.moveTo(0, 2.55); // sleek curved bow tip
    hullPlan.quadraticCurveTo(1.26, 2.15, 1.3, 0.85);
    hullPlan.lineTo(1.28, -2.05);
    hullPlan.quadraticCurveTo(1.15, -2.42, 0.72, -2.45);
    hullPlan.lineTo(-0.72, -2.45);
    hullPlan.quadraticCurveTo(-1.15, -2.42, -1.28, -2.05);
    hullPlan.lineTo(-1.3, 0.85);
    hullPlan.quadraticCurveTo(-1.26, 2.15, 0, 2.55);

    const deckGeo = new THREE.ExtrudeGeometry(hullPlan, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.07,
      bevelSegments: 3,
    });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, bodyMat);
    deck.position.set(0, 0.86, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    chassis.add(deck);

    // Bright rescue-orange marine fender sheer bumper wrapping the hull edge
    const sheerPts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      sheerPts.push([Math.sin(a) * 1.36, 0.68, Math.cos(a) * 2.52]);
    }
    chassis.add(createTubeFromPoints(sheerPts, 0.075, trimMat, 32, 8));

    // 3. Aerodynamic Tapered Marine Wheelhouse Cabin with Panoramic Tinted Windows
    const cabinLoft = createTaperedLoft(1.94, 2.42, 1.46, 1.56, 0.86, -0.18);
    const cabinGlass = new THREE.Mesh(cabinLoft, glassMat);
    cabinGlass.position.set(0, 0.9, 0.42);
    chassis.add(cabinGlass);

    // Aerodynamic curved marine cabin roof
    const roofCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, 0.88, 6, 12), bodyMat);
    roofCap.rotation.x = Math.PI / 2;
    roofCap.scale.set(1.06, 1.0, 0.22);
    roofCap.position.set(0, 1.78, 0.24);
    roofCap.castShadow = true;
    chassis.add(roofCap);

    // Stainless steel bow safety rails + navigation radar mast
    [-1, 1].forEach((side) => {
      chassis.add(
        createTubeFromPoints(
          [
            [side * 1.08, 0.92, 1.25],
            [side * 0.95, 1.22, 1.65],
            [side * 0.46, 1.22, 2.25],
            [side * 0.36, 0.92, 2.32],
          ],
          0.024,
          chromeMat,
          12,
          6,
        ),
      );
      // Marine navigation lamps (Port = Red, Starboard = Green)
      const navLamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 8),
        new THREE.MeshStandardMaterial({
          color: side < 0 ? 0xe63529 : 0x26c954,
          emissive: side < 0 ? 0xb81d14 : 0x168f38,
          emissiveIntensity: 0.9,
        }),
      );
      navLamp.position.set(side * 0.72, 1.84, 0.66);
      chassis.add(navLamp);
    });

    const mast = createTubeFromPoints(
      [
        [0, 1.84, -0.25],
        [0, 2.38, -0.42],
      ],
      0.032,
      chromeMat,
      6,
      8,
    );
    const radarDome = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 14), bodyMat);
    radarDome.position.set(0, 2.4, -0.42);
    chassis.add(mast, radarDome);

    // 4. Aerodynamic Bell-Mouth Aviation Fan Duct (LatheGeometry) + Multi-Blade Propeller + Twin Rudders
    const ductPts = [
      new THREE.Vector2(0.84, -0.28),
      new THREE.Vector2(0.95, -0.22),
      new THREE.Vector2(1.0, 0.0),
      new THREE.Vector2(0.96, 0.24),
      new THREE.Vector2(0.85, 0.28),
      new THREE.Vector2(0.82, 0.0),
      new THREE.Vector2(0.84, -0.28),
    ];
    const ductGeo = new THREE.LatheGeometry(ductPts, 24);
    ductGeo.rotateX(Math.PI / 2);
    const shroud = new THREE.Mesh(ductGeo, trimMat);
    shroud.position.set(0, 1.62, -1.78);
    shroud.castShadow = true;
    chassis.add(shroud);

    // Twin aerodynamic steering rudders behind the fan duct
    [-0.36, 0.36].forEach((rx) => {
      const rudder = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 1.25, 4, 8), bodyMat);
      rudder.scale.set(0.6, 1.0, 4.2);
      rudder.position.set(rx, 1.62, -2.14);
      chassis.add(rudder);
    });

    propeller = new THREE.Group();
    propeller.position.set(0, 1.62, -1.78);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 12), chromeMat);
    spinner.rotation.x = Math.PI / 2;
    spinner.position.z = 0.08;
    propeller.add(spinner);
    for (let i = 0; i < 5; i++) {
      const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.64, 4, 8), darkTrimMat);
      blade.scale.set(1.2, 1.0, 0.22);
      const a = (i / 5) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
      blade.rotation.z = a - Math.PI / 2;
      blade.rotation.y = 0.32; // real aerodynamic blade pitch!
      propeller.add(blade);
    }
    chassis.add(propeller);

    // Marine spotlights on bow
    [-0.68, 0.68].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.1, 12), lightMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(hx, 1.02, 1.98);
      chassis.add(hl);
    });
    leftBeam.position.set(-0.68, 0.98, 7.2);
    rightBeam.position.set(0.68, 0.98, 7.2);

    // Interior helm
    addCabinSeats(chassis, 0.94, 0.55, 0.42, seatMat);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.22, 0.42), darkTrimMat);
    dash.position.set(0, 1.18, 1.32);
    chassis.add(dash);
    steeringWheel.position.set(0.38, 1.26, 1.22);
    steeringWheel.rotation.x = -0.35;
    chassis.add(steeringWheel);
    cockpitCameraPos = new THREE.Vector3(0.38, 1.56, 0.84);
  }

  let lastNightF = 0;
  let isBraking = false;
  const applyLightState = () => {
    const f = lastNightF;
    lightMat.emissiveIntensity = 0.25 + f * 3.2;
    tailLightMat.emissiveIntensity = (isBraking ? 2.8 : 0.32) + f * 1.65;
    headSpot.intensity = f > 0.35 ? (f - 0.35) * 42 : 0;
    // Never render floating grey cones during bright daylight/golden hour!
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
  setNightLights(0);

  return {
    root,
    chassis,
    wheels,
    propeller,
    steeringWheel,
    cockpitCameraPos,
    setNightLights,
    setBraking,
  };
}
