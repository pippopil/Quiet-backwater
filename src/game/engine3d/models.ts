import * as THREE from 'three';
import type { FishingPhase, RigType } from '../types';
import type { TextureBundle } from './textures';
import { PIER_DECK_Y, shoreHeightAt } from './worldPhysics';
import { computeHumanGaitPose } from './gaitMath';
import { computeSegmentBendWeight } from '../rodPhysics';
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
import { createAnglerTextures } from './anglerTextures';
export { createVehicleRig, type VehicleRig } from './vehicles';

export interface AnglerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  fpHandsGroup: THREE.Group;
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  rodAnchor: THREE.Group;
  rodSegments: THREE.Group[];
  rodTipMarker: THREE.Object3D;
  reelHandle: THREE.Object3D;
  bobberMesh: THREE.Group;
  lureMesh: THREE.Group;
  feederMesh: THREE.Group;
  fishMesh: THREE.Group;
  fishTail: THREE.Object3D;
  landingNetGroup: THREE.Group;
  setRigVisual: (rigType: RigType) => void;
  setRodBend: (
    bendAmount: number,
    sidePull: number,
    tipOsc?: number,
    rigType?: RigType,
    tipSide?: number,
  ) => void;
  setFishColors: (backHex: string, flankHex: string, finHex: string, scale: number) => void;
  updateHumanPose: (
    dt: number,
    elapsed: number,
    walkSpeed: number,
    phase: FishingPhase,
    castPower: number,
    reeling: boolean,
    fightTension: number,
    turnRate?: number,
    strafeSpeed?: number,
    landingNetDip?: number,
    rodEquipped?: boolean,
  ) => void;
  syncRodToHand: (inThirdPerson: boolean, wristPitchOffset?: number, fallbackPitch?: number) => void;
  syncLeftHandToReelHandle: (active: boolean) => void;
  setWarmFireGlint: (intensity: number) => void;
}

export interface CampfireRig {
  root: THREE.Group;
  flameWorldOffset: THREE.Vector3;
  update: (
    elapsed: number,
    nightFactor: number,
    windSpeed: number,
  ) => { flicker: number; cracklePop: number };
  dispose: () => void;
}

export interface PierRig {
  root: THREE.Group;
  lanternPosition: THREE.Vector3;
  setNightGlow: (nightFactor: number) => void;
}

export interface CabinRig {
  root: THREE.Group;
  setNightGlow: (nightFactor: number) => void;
}

export interface NpcAnglerRig {
  root: THREE.Group;
  bobberWorldOffset: THREE.Vector3;
  update: (elapsed: number, waterSurfaceY: number) => void;
  setTalkingTarget: (playerPos: THREE.Vector3 | null) => void;
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

/**
 * Builds an anatomically proportioned, lifelike 3D human fisherman (height ~1.78m)
 * pivoted at bottom-center (boots flush at y = 0), with sculpted face, articulated limbs,
 * sculpted hands gripping the rod/reel, contact shadow, and realistic procedural animation.
 */
export function createAnglerRig(textures: TextureBundle): AnglerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Grounding contact shadow right under boots
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.018;
  bodyGroup.add(shadowDisc);

  // Dedicated high-resolution procedural PBR garment, leather, boot, hair & face texture suite
  const aTex = createAnglerTextures(12);

  const bootMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.bootMap,
    normalMap: aTex.bootNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.56,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.5,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x161816,
    roughness: 0.94,
    metalness: 0.02,
  });
  const randMat = new THREE.MeshStandardMaterial({
    color: 0x3b362e,
    roughness: 0.85,
    metalness: 0.03,
  });
  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.pantsMap,
    normalMap: aTex.pantsNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.88,
    metalness: 0.01,
    sheen: 0.3,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(0x909c8a),
  });
  const kneePadMat = new THREE.MeshPhysicalMaterial({
    color: 0x3e463e,
    normalMap: aTex.pantsNormal,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughness: 0.84,
    metalness: 0.03,
    sheen: 0.2,
    sheenRoughness: 0.82,
  });
  const jacketMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.jacketMap,
    normalMap: aTex.jacketNormal,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.8,
    metalness: 0.02,
    sheen: 0.44,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xadc29d),
  });
  const vestMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.vestMap,
    normalMap: aTex.vestNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.86,
    metalness: 0.02,
    sheen: 0.36,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0xe0cfa8),
  });
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.leatherMap,
    normalMap: aTex.leatherNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.48,
    metalness: 0.05,
    clearcoat: 0.16,
    clearcoatRoughness: 0.56,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xcfa750, roughness: 0.24, metalness: 0.92 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc6d0d6, roughness: 0.18, metalness: 0.94 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x2a2f32, roughness: 0.42, metalness: 0.76 });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xd69f7e,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.16,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xf2c4aa),
  });
  const faceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.faceMap,
    roughness: 0.6,
    metalness: 0.0,
    sheen: 0.15,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0xf0c0a5),
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.hairMap,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.2,
    sheenRoughness: 0.72,
  });
  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0x526449,
    normalMap: aTex.jacketNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughness: 0.82,
    metalness: 0.02,
    sheen: 0.34,
    sheenRoughness: 0.76,
    sheenColor: new THREE.Color(0x90a384),
  });
  const packMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.packMap,
    normalMap: aTex.packNormal,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughness: 0.9,
    metalness: 0.02,
    sheen: 0.28,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xc4ab87),
  });
  const packAccentMat = new THREE.MeshPhysicalMaterial({
    color: 0x6f553b,
    map: aTex.packMap,
    normalMap: aTex.packNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.22,
    sheenRoughness: 0.84,
  });
  const rodTubeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4938,
    roughness: 0.44,
    metalness: 0.14,
  });
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0x4b5c42,
    roughness: 0.92,
    metalness: 0.0,
  });
  const watchDialMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: aTex.watchDialMap,
    roughness: 0.16,
    metalness: 0.12,
    emissive: 0x264234,
    emissiveIntensity: 0.35,
  });

  // 1. Anatomically Sculpted Legs, Cargo Trousers & Rugged Vibram Wading Boots
  const thighGeo = createSculptedLoft(
    [
      { y: -0.43, rx: 0.078, rz: 0.082, backScale: 1.04, wrinkleAmp: 0.032, wrinkleFreq: 5, wrinklePhase: 0.4 },
      { y: -0.35, rx: 0.084, rz: 0.09, frontScale: 1.06, backScale: 1.08, wrinkleAmp: 0.026, wrinkleFreq: 4, wrinklePhase: 1.2 },
      { y: -0.24, rx: 0.096, rz: 0.104, frontScale: 1.08, backScale: 1.1, wrinkleAmp: 0.018, wrinkleFreq: 4, wrinklePhase: 2.1 },
      { y: -0.11, rx: 0.109, rz: 0.116, frontScale: 1.04, backScale: 1.14, wrinkleAmp: 0.015, wrinkleFreq: 3, wrinklePhase: 0.8 },
      { y: 0.02, rx: 0.112, rz: 0.116, backScale: 1.16, power: 2.15 },
      { y: 0.085, rx: 0.086, rz: 0.092, power: 2.1 },
    ],
    { radialSegments: 22 },
  );

  // Contoured knee-high wading boot shaft with calf bulge & ankle flex ripples
  const calfBootGeo = createSculptedLoft(
    [
      { y: -0.355, cz: -0.008, rx: 0.06, rz: 0.066, backScale: 1.06 },
      { y: -0.3, cz: -0.008, rx: 0.063, rz: 0.072, frontScale: 1.06, wrinkleAmp: 0.036, wrinkleFreq: 6, wrinklePhase: 0.5 },
      { y: -0.23, cz: -0.012, rx: 0.069, rz: 0.078, backScale: 1.18, wrinkleAmp: 0.02, wrinkleFreq: 5, wrinklePhase: 1.4 },
      { y: -0.13, cz: -0.016, rx: 0.081, rz: 0.089, backScale: 1.24 }, // gastrocnemius calf fullness
      { y: -0.04, cz: -0.012, rx: 0.083, rz: 0.087, backScale: 1.1 },
      { y: 0.018, cz: -0.006, rx: 0.086, rz: 0.089, power: 2.1 }, // flared cuff opening
    ],
    { radialSegments: 22 },
  );

  const bootFootGeo = createSculptedBootFoot();
  const bootSoleGeo = createBootSoleGeometry();

  // Gusseted cargo pocket with beveled flap
  const pocketShape = new THREE.Shape();
  pocketShape.moveTo(-0.046, -0.068);
  pocketShape.lineTo(0.046, -0.068);
  pocketShape.lineTo(0.048, 0.056);
  pocketShape.lineTo(-0.048, 0.056);
  pocketShape.closePath();
  const cargoPocketGeo = new THREE.ExtrudeGeometry(pocketShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  cargoPocketGeo.rotateY(Math.PI / 2);

  const flapShape = new THREE.Shape();
  flapShape.moveTo(-0.05, -0.018);
  flapShape.lineTo(0.05, -0.018);
  flapShape.lineTo(0.048, 0.018);
  flapShape.lineTo(-0.048, 0.018);
  flapShape.closePath();
  const pocketFlapGeo = new THREE.ExtrudeGeometry(flapShape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  pocketFlapGeo.rotateY(Math.PI / 2);

  const buildLeg = (
    side: -1 | 1,
  ): { root: THREE.Group; kneePivot: THREE.Group; anklePivot: THREE.Group } => {
    const legRoot = new THREE.Group();
    // Athletic, natural thigh spacing (eliminates wooden stilt gap!)
    legRoot.position.set(side * 0.114, 0.884, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    legRoot.add(thigh);

    // Sculpted outer cargo pocket + flap + brass snap button
    const pocket = new THREE.Mesh(cargoPocketGeo, pantsMat);
    pocket.position.set(side === 1 ? 0.094 : -0.114, -0.21, 0.012);
    pocket.rotation.z = side * -0.04;
    const flap = new THREE.Mesh(pocketFlapGeo, kneePadMat);
    flap.position.set(side === 1 ? 0.11 : -0.122, -0.156, 0.012);
    flap.rotation.z = side * -0.05;
    const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 8), brassMat);
    snap.rotation.z = Math.PI / 2;
    snap.position.set(side * 0.124, -0.165, 0.012);
    legRoot.add(pocket, flap, snap);

    // Articulated Knee Pivot with reinforced Cordura knee patch
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.415, 0.006);
    legRoot.add(kneePivot);

    const kneePatch = new THREE.Mesh(
      createSculptedLoft(
        [
          { y: -0.068, cz: 0.006, rx: 0.081, rz: 0.086, frontScale: 1.06, backScale: 1.02 },
          { y: 0.0, cz: 0.01, rx: 0.084, rz: 0.092, frontScale: 1.12, backScale: 0.98 },
          { y: 0.068, cz: 0.006, rx: 0.081, rz: 0.086, frontScale: 1.06, backScale: 1.02 },
        ],
        { radialSegments: 18 },
      ),
      kneePadMat,
    );
    kneePivot.add(kneePatch);

    // Sculpted calf-hugging knee-high rubber wading boot shaft
    const calf = new THREE.Mesh(calfBootGeo, bootMat);
    kneePivot.add(calf);

    // Molded boot top collar rim + leather gusset strap + brass roller buckle
    const bootCollar = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.009, 8, 22), randMat);
    bootCollar.rotation.x = Math.PI / 2;
    bootCollar.scale.set(1.0, 1.06, 1.0);
    bootCollar.position.set(0, 0.012, -0.006);
    const cinchTab = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, 0.065), leatherMat);
    cinchTab.position.set(side * 0.084, -0.042, -0.006);
    const bootBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.026, 0.024), brassMat);
    bootBuckle.position.set(side * 0.089, -0.042, 0.008);
    kneePivot.add(bootCollar, cinchTab, bootBuckle);

    // Articulated Ankle Pivot with sculpted boot foot & Vibram lug sole
    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -0.355, -0.008);
    kneePivot.add(anklePivot);

    const foot = new THREE.Mesh(bootFootGeo, bootMat);
    const sole = new THREE.Mesh(bootSoleGeo, soleMat);
    // Protective rubber mudguard welt wrapping foot perimeter
    const mudguard = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.011, 6, 18), randMat);
    mudguard.rotation.x = Math.PI / 2;
    mudguard.scale.set(0.84, 1.98, 0.65);
    mudguard.position.set(0, -0.065, 0.072);
    anklePivot.add(foot, sole, mudguard);

    return { root: legRoot, kneePivot, anklePivot };
  };

  const leftLegBuild = buildLeg(-1);
  const rightLegBuild = buildLeg(1);
  const leftLeg = leftLegBuild.root;
  const rightLeg = rightLegBuild.root;
  const leftKnee = leftLegBuild.kneePivot;
  const rightKnee = rightLegBuild.kneePivot;
  const leftAnkle = leftLegBuild.anklePivot;
  const rightAnkle = rightLegBuild.anklePivot;
  bodyGroup.add(leftLeg, rightLeg);

  // 2. Sculpted Pelvis, Athletic V-Tapered Parka Torso, Curved Utility Vest & Expedition Rucksack
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.884, 0);
  bodyGroup.add(torsoGroup);

  // Seamless sculpted pelvis / glutes connecting waist into upper thighs
  const pelvisGeo = createSculptedLoft(
    [
      { y: -0.08, rx: 0.162, rz: 0.118, backScale: 1.18, power: 2.2 },
      { y: 0.0, rx: 0.205, rz: 0.132, backScale: 1.22, power: 2.35 }, // realistic glutes fullness
      { y: 0.075, rx: 0.198, rz: 0.128, backScale: 1.08, power: 2.3 },
      { y: 0.135, rx: 0.184, rz: 0.124, power: 2.25 },
    ],
    { radialSegments: 24 },
  );
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  torsoGroup.add(pelvis);

  // Continuous Tailored Outdoor Parka Jacket (flared lower hem, cinched waist folds, broad V-taper back & chest!)
  const torsoGeo = createSculptedLoft(
    [
      // Draped flared hem over hips/glutes (zero separate cylinder skirt!)
      { y: 0.015, rx: 0.228, rz: 0.146, backScale: 1.22, power: 2.35, wrinkleAmp: 0.028, wrinkleFreq: 6, wrinklePhase: 0.6 },
      { y: 0.095, rx: 0.214, rz: 0.138, backScale: 1.14, power: 2.3, wrinkleAmp: 0.032, wrinkleFreq: 7, wrinklePhase: 1.8 },
      // Natural waist gather above belt
      { y: 0.18, rx: 0.192, rz: 0.132, backScale: 1.06, power: 2.25, wrinkleAmp: 0.026, wrinkleFreq: 6, wrinklePhase: 0.9 },
      // Lower ribcage / oblique flare
      { y: 0.3, rx: 0.208, rz: 0.14, frontScale: 1.04, backScale: 1.08, power: 2.3, wrinkleAmp: 0.014, wrinkleFreq: 5, wrinklePhase: 2.2 },
      // Broad muscular chest & upper-back lats / scapula
      { y: 0.44, rx: 0.238, rz: 0.152, frontScale: 1.08, backScale: 1.12, power: 2.4 },
      // Athletic flat shoulder girdle
      { y: 0.555, rx: 0.244, rz: 0.142, frontScale: 1.02, backScale: 1.1, power: 2.55 },
      // Sloped trapezius muscles leading cleanly into collar
      { y: 0.625, rx: 0.174, rz: 0.118, backScale: 1.08, power: 2.2 },
      { y: 0.675, rx: 0.102, rz: 0.092, power: 2.0 },
    ],
    { radialSegments: 30, uRepeat: 1, vRepeat: 1 },
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, jacketMat);
  torsoGroup.add(torsoMesh);

  // Tailored leather utility belt + solid brass buckle + rear loops
  const beltGeo = createSculptedLoft(
    [
      { y: 0.092, rx: 0.222, rz: 0.144, backScale: 1.14, power: 2.32 },
      { y: 0.138, rx: 0.214, rz: 0.141, backScale: 1.12, power: 2.3 },
    ],
    { radialSegments: 26 },
  );
  const belt = new THREE.Mesh(beltGeo, leatherMat);
  torsoGroup.add(belt);
  const buckleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.014), brassMat);
  buckleFrame.position.set(0, 0.116, 0.146);
  const hipPouch = new THREE.Mesh(cargoPocketGeo, leatherMat);
  hipPouch.scale.set(1.2, 0.85, 0.92);
  hipPouch.position.set(0.215, 0.088, 0.025);
  // Leather knife sheath with carved birch handle peeking out on left hip
  const sheath = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.095, 4, 8), leatherMat);
  sheath.position.set(-0.226, 0.045, -0.025);
  sheath.rotation.z = -0.14;
  const knifeHandle = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.052, 4, 8), vestMat);
  knifeHandle.position.set(-0.236, 0.115, -0.025);
  knifeHandle.rotation.z = -0.14;
  torsoGroup.add(buckleFrame, hipPouch, sheath, knifeHandle);

  // True Curved C-Shaped Multi-Pocket Angler Utility Vest (open front zipper, sleek back fit!)
  const vestGeo = createSculptedLoft(
    [
      { y: 0.17, rx: 0.204, rz: 0.14, frontScale: 1.06, backScale: 1.05, power: 2.32 },
      { y: 0.31, rx: 0.22, rz: 0.149, frontScale: 1.09, backScale: 1.08, power: 2.35 },
      { y: 0.46, rx: 0.244, rz: 0.158, frontScale: 1.09, backScale: 1.08, power: 2.42 },
      { y: 0.565, rx: 0.202, rz: 0.144, frontScale: 1.04, backScale: 1.05, power: 2.32 },
    ],
    {
      radialSegments: 26,
      thetaStart: Math.PI * 0.56,
      thetaLength: Math.PI * 1.88,
      capBottom: false,
      capTop: false,
    },
  );
  const vestMatDouble = vestMat.clone();
  vestMatDouble.side = THREE.DoubleSide;
  const vestMesh = new THREE.Mesh(vestGeo, vestMatDouble);
  torsoGroup.add(vestMesh);

  // Front pleated vest pockets + flaps + center brass zipper + clip-on tippet D-ring
  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.41, 0.012), brassMat);
  zipper.position.set(0, 0.365, 0.162);
  const zipperPull = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.022, 0.008), steelMat);
  zipperPull.position.set(0, 0.525, 0.172);
  torsoGroup.add(zipper, zipperPull);

  [-1, 1].forEach((sx) => {
    const chestP = new THREE.Mesh(cargoPocketGeo, vestMat);
    chestP.rotation.y = -Math.PI / 2;
    chestP.scale.set(0.68, 0.72, 0.85);
    chestP.position.set(sx * 0.105, 0.435, 0.154);

    const lowP = new THREE.Mesh(cargoPocketGeo, vestMat);
    lowP.rotation.y = -Math.PI / 2;
    lowP.scale.set(0.92, 0.82, 0.92);
    lowP.position.set(sx * 0.108, 0.255, 0.146);

    const dRing = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 6, 12), steelMat);
    dRing.position.set(sx * 0.072, 0.5, 0.162);
    torsoGroup.add(chestP, lowP, dRing);
  });

  // Tailored curved storm collar hugging neck + naturally draped folded rain hood resting on upper back
  const collarGeo = createSculptedLoft(
    [
      { y: 0.648, rx: 0.108, rz: 0.098, backScale: 1.12 },
      { y: 0.708, rx: 0.096, rz: 0.092, backScale: 1.14, wrinkleAmp: 0.024, wrinkleFreq: 5 },
    ],
    { radialSegments: 22, capTop: false },
  );
  const collarMat = jacketMat.clone();
  collarMat.side = THREE.DoubleSide;
  const collar = new THREE.Mesh(collarGeo, collarMat);
  torsoGroup.add(collar);

  // Soft pleated rain hood draped naturally behind the storm collar (no donut torus!)
  const hoodGeo = createSculptedLoft(
    [
      { y: 0.56, cz: -0.108, rx: 0.132, rz: 0.056, backScale: 1.25, wrinkleAmp: 0.055, wrinkleFreq: 5, wrinklePhase: 0.4 },
      { y: 0.618, cz: -0.095, rx: 0.146, rz: 0.068, backScale: 1.2, wrinkleAmp: 0.048, wrinkleFreq: 6, wrinklePhase: 1.1 },
      { y: 0.668, cz: -0.064, rx: 0.122, rz: 0.058, backScale: 1.12, wrinkleAmp: 0.036, wrinkleFreq: 5, wrinklePhase: 2.0 },
    ],
    { radialSegments: 20 },
  );
  const hood = new THREE.Mesh(hoodGeo, jacketMat);
  torsoGroup.add(hood);

  // Draped rain-hood drawcords resting cleanly over upper chest
  [-0.048, 0.048].forEach((cx) => {
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, 0.665, 0.088),
      new THREE.Vector3(cx * 1.15, 0.58, 0.142),
      new THREE.Vector3(cx * 1.05, 0.495, 0.158),
    ]);
    const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 10, 0.004, 6, false), cordMat);
    const toggle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.016, 8), darkMetalMat);
    toggle.position.set(cx * 1.05, 0.495, 0.158);
    torsoGroup.add(cord, toggle);
  });

  // 2B. Hero Multi-Compartment Canvas Expedition Rucksack (centerpiece of 3rd-person back view!)
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 0.0, -0.135);
  torsoGroup.add(packGroup);

  // Ergonomic sculpted waxed-canvas body (wider at base, soft shoulder taper, organic fabric folds)
  const packBodyGeo = createSculptedLoft(
    [
      { y: 0.175, cz: -0.082, rx: 0.176, rz: 0.095, backScale: 1.12, power: 2.95, wrinkleAmp: 0.018, wrinkleFreq: 6, wrinklePhase: 0.2 },
      { y: 0.26, cz: -0.096, rx: 0.184, rz: 0.104, backScale: 1.14, power: 2.85, wrinkleAmp: 0.022, wrinkleFreq: 5, wrinklePhase: 1.0 },
      { y: 0.39, cz: -0.092, rx: 0.178, rz: 0.1, backScale: 1.12, power: 2.75, wrinkleAmp: 0.02, wrinkleFreq: 6, wrinklePhase: 1.9 },
      { y: 0.5, cz: -0.078, rx: 0.162, rz: 0.092, backScale: 1.06, power: 2.65, wrinkleAmp: 0.016, wrinkleFreq: 5, wrinklePhase: 0.7 },
      { y: 0.545, cz: -0.072, rx: 0.136, rz: 0.08, power: 2.4 },
    ],
    { radialSegments: 26, uRepeat: 1.2, vRepeat: 1.0 },
  );
  const packBody = new THREE.Mesh(packBodyGeo, packMat);
  packGroup.add(packBody);

  // Reinforced full-grain leather pack bottom boot
  const packBaseGeo = createSculptedLoft(
    [
      { y: 0.158, cz: -0.078, rx: 0.172, rz: 0.093, backScale: 1.12, power: 2.95 },
      { y: 0.215, cz: -0.086, rx: 0.18, rz: 0.099, backScale: 1.13, power: 2.9 },
    ],
    { radialSegments: 24 },
  );
  const packBase = new THREE.Mesh(packBaseGeo, leatherMat);
  packGroup.add(packBase);

  // Overhanging draped canvas top lid flap with sewn edge profile
  const lidGeo = createSculptedLoft(
    [
      { y: 0.435, cz: -0.098, rx: 0.172, rz: 0.104, backScale: 1.14, power: 2.75, wrinkleAmp: 0.022, wrinkleFreq: 5 },
      { y: 0.505, cz: -0.088, rx: 0.17, rz: 0.102, backScale: 1.12, power: 2.7 },
      { y: 0.556, cz: -0.076, rx: 0.148, rz: 0.086, backScale: 1.06, power: 2.55 },
      { y: 0.572, cz: -0.072, rx: 0.09, rz: 0.056, power: 2.2 },
    ],
    { radialSegments: 24 },
  );
  const packLid = new THREE.Mesh(lidGeo, packAccentMat);
  packGroup.add(packLid);

  // Beveled zippered rear outer pocket + storm flap + paracord pull
  const rearPocketShape = new THREE.Shape();
  rearPocketShape.moveTo(-0.12, -0.068);
  rearPocketShape.lineTo(0.12, -0.068);
  rearPocketShape.lineTo(0.125, 0.062);
  rearPocketShape.lineTo(-0.125, 0.062);
  rearPocketShape.closePath();
  const rearPocketGeo = new THREE.ExtrudeGeometry(rearPocketShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 3,
  });
  const rearPocket = new THREE.Mesh(rearPocketGeo, packAccentMat);
  rearPocket.position.set(0, 0.285, -0.228);
  packGroup.add(rearPocket);

  // Horizontal brass zipper track & dangling pull cord on outer pocket
  const packZip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.008, 0.01), brassMat);
  packZip.position.set(0, 0.34, -0.242);
  const packPatch = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.036, 0.008), leatherMat);
  packPatch.position.set(0, 0.275, -0.244);
  packGroup.add(packZip, packPatch);

  // Curved leather lid cinch straps with beveled brass roller buckles (hugging outer lid cleanly!)
  [-0.088, 0.088].forEach((bx) => {
    const lidStrapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bx, 0.566, -0.095),
      new THREE.Vector3(bx, 0.556, -0.184),
      new THREE.Vector3(bx, 0.472, -0.222),
      new THREE.Vector3(bx, 0.355, -0.226),
      new THREE.Vector3(bx, 0.25, -0.214),
    ]);
    const lidStrap = new THREE.Mesh(
      createStrapGeometry(lidStrapCurve, 0.024, 0.009, 18, new THREE.Vector3(0, 0, -1)),
      leatherMat,
    );
    const buckleBox = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.014), brassMat);
    buckleBox.position.set(bx, 0.39, -0.228);
    const keeper = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.013), leatherMat);
    keeper.position.set(bx, 0.34, -0.227);
    packGroup.add(lidStrap, buckleBox, keeper);
  });

  // Right-side gusseted pocket holding brushed stainless steel thermos flask
  const sidePocket = new THREE.Mesh(
    createSculptedLoft(
      [
        { y: 0.195, rx: 0.048, rz: 0.052, power: 2.3 },
        { y: 0.335, rx: 0.052, rz: 0.054, power: 2.3 },
      ],
      { radialSegments: 16 },
    ),
    packAccentMat,
  );
  sidePocket.position.set(0.194, 0, -0.085);
  const thermosBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.215, 16), steelMat);
  thermosBody.position.set(0.196, 0.345, -0.085);
  const thermosNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.024, 16), darkMetalMat);
  thermosNeck.position.set(0.196, 0.456, -0.085);
  const thermosCap = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.035, 0.054, 16), steelMat);
  thermosCap.position.set(0.196, 0.486, -0.085);
  packGroup.add(sidePocket, thermosBody, thermosNeck, thermosCap);

  // Left-side olive spare rod transport tube with leather lashings & metal end caps
  const rodTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 14), rodTubeMat);
  rodTube.position.set(-0.205, 0.44, -0.09);
  rodTube.rotation.z = 0.06;
  const tubeCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 14), darkMetalMat);
  tubeCapTop.position.set(-0.222, 0.72, -0.09);
  tubeCapTop.rotation.z = 0.06;
  const tubeCapBot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.034, 14), darkMetalMat);
  tubeCapBot.position.set(-0.188, 0.165, -0.09);
  tubeCapBot.rotation.z = 0.06;
  packGroup.add(rodTube, tubeCapTop, tubeCapBot);
  [0.26, 0.46].forEach((ly) => {
    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 6, 14), leatherMat);
    lash.rotation.x = Math.PI / 2;
    lash.position.set(-0.205 + (0.44 - ly) * 0.06, ly, -0.09);
    packGroup.add(lash);
  });

  // Rolled canvas rain poncho / bedroll strapped snugly along the top lid with brass carabiner
  const bedrollGeo = createSculptedLoft(
    [
      { y: -0.185, rx: 0.056, rz: 0.056, wrinkleAmp: 0.03, wrinkleFreq: 5 },
      { y: -0.08, rx: 0.061, rz: 0.059, wrinkleAmp: 0.025, wrinkleFreq: 4 },
      { y: 0.08, rx: 0.06, rz: 0.062, wrinkleAmp: 0.028, wrinkleFreq: 5, wrinklePhase: 1.0 },
      { y: 0.185, rx: 0.055, rz: 0.056, wrinkleAmp: 0.03, wrinkleFreq: 5, wrinklePhase: 1.7 },
    ],
    { radialSegments: 18 },
  );
  const bedroll = new THREE.Mesh(bedrollGeo, capMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.595, -0.125);
  packGroup.add(bedroll);
  [-0.105, 0.105].forEach((rx) => {
    const rollStrap = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.0085, 6, 18), leatherMat);
    rollStrap.rotation.y = Math.PI / 2;
    rollStrap.position.set(rx, 0.595, -0.125);
    const rollBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.02, 0.014), brassMat);
    rollBuckle.position.set(rx, 0.595, -0.19);
    packGroup.add(rollStrap, rollBuckle);
  });

  // Small brass carabiner & coiled green paracord hanging from left pack daisy chain
  const carabiner = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 6, 12), brassMat);
  carabiner.position.set(-0.145, 0.28, -0.22);
  carabiner.rotation.y = 0.3;
  const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 14), cordMat);
  ropeCoil.position.set(-0.145, 0.24, -0.225);
  ropeCoil.rotation.y = 0.2;
  packGroup.add(carabiner, ropeCoil);

  // Flat ergonomic shoulder harness straps hugging the sculpted torso + chest sternum strap
  [-0.148, 0.148].forEach((sx) => {
    const harnessCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.515, -0.14),
      new THREE.Vector3(sx * 0.96, 0.592, -0.04),
      new THREE.Vector3(sx * 0.94, 0.578, 0.08),
      new THREE.Vector3(sx * 0.98, 0.44, 0.156),
      new THREE.Vector3(sx * 1.06, 0.27, 0.144),
      new THREE.Vector3(sx * 1.15, 0.19, 0.02),
      new THREE.Vector3(sx * 1.04, 0.18, -0.145),
    ]);
    const harness = new THREE.Mesh(
      createStrapGeometry(harnessCurve, 0.038, 0.011, 24, new THREE.Vector3(0, 1, 0)),
      leatherMat,
    );
    torsoGroup.add(harness);
  });
  // Horizontal chest sternum strap with matte black quick-release buckle
  const sternumCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.142, 0.425, 0.16),
    new THREE.Vector3(0, 0.425, 0.174),
    new THREE.Vector3(0.142, 0.425, 0.16),
  ]);
  const sternumStrap = new THREE.Mesh(
    createStrapGeometry(sternumCurve, 0.018, 0.008, 12, new THREE.Vector3(0, 0, 1)),
    cordMat,
  );
  const sternumBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.012), darkMetalMat);
  sternumBuckle.position.set(0, 0.425, 0.176);
  torsoGroup.add(sternumStrap, sternumBuckle);

  // 3. Sculpted Adult Male Head, Continuous Neck, Curved Ears, Natural Nose, Hair Skirt & 6-Panel Angler Cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.668, 0.006);
  torsoGroup.add(headGroup);

  // Continuous muscular neck with gentle forward adult posture
  const neckGeo = createSculptedLoft(
    [
      { y: -0.02, rx: 0.082, rz: 0.078, backScale: 1.08 },
      { y: 0.03, rx: 0.064, rz: 0.066, frontScale: 1.04 },
      { y: 0.078, rx: 0.058, rz: 0.062, frontScale: 1.06 }, // subtle Adam's apple
      { y: 0.115, rx: 0.066, rz: 0.072 },
    ],
    { radialSegments: 20 },
  );
  const neck = new THREE.Mesh(neckGeo, skinMat);
  headGroup.add(neck);

  // Soft knit neck gaiter sitting naturally inside the storm collar
  const gaiter = new THREE.Mesh(
    createSculptedLoft(
      [
        { y: 0.008, rx: 0.084, rz: 0.08, wrinkleAmp: 0.03, wrinkleFreq: 6 },
        { y: 0.048, rx: 0.076, rz: 0.074, wrinkleAmp: 0.028, wrinkleFreq: 5, wrinklePhase: 1.2 },
      ],
      { radialSegments: 20 },
    ),
    vestMat,
  );
  headGroup.add(gaiter);

  // High-resolution sculpted adult male cranium/cheekbones/jawline/chin
  const headGeo = new THREE.SphereGeometry(0.122, 34, 26);
  const hPos = headGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hPos.count; i++) {
    let hx = hPos.getX(i);
    let hy = hPos.getY(i);
    let hz = hPos.getZ(i);
    const yn = hy / 0.122; // -1..1
    // Taper jawline and add square masculine chin beneath cheekbones
    if (yn < 0.08) {
      const jt = Math.min(1, (0.08 - yn) / 1.08);
      hx *= 1 - jt * 0.22;
      if (hz > 0.02) {
        hz *= 1 + (1 - jt) * 0.04;
      }
      if (yn < -0.72 && hz > 0.04) {
        hz += 0.008 * Math.min(1, (-yn - 0.72) / 0.28); // subtle chin projection
      }
    }
    // Slight occipital fullness at back of skull + flattened temples
    if (hz < -0.02 && yn > -0.15) {
      hz *= 1.05;
    }
    hx *= 0.85;
    hy *= 1.08;
    hz *= 0.96;
    hPos.setXYZ(i, hx, hy, hz);
  }
  headGeo.computeVertexNormals();
  headGeo.rotateY(-Math.PI / 2);
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.position.set(0, 0.165, 0.008);
  headGroup.add(headMesh);

  // Single continuous sculpted hair skirt wrapping cleanly down back of skull & nape
  const hairGeo = createSculptedLoft(
    [
      { y: 0.088, cz: -0.018, rx: 0.072, rz: 0.072, backScale: 1.08, wrinkleAmp: 0.026, wrinkleFreq: 11 },
      { y: 0.125, cz: -0.016, rx: 0.095, rz: 0.096, backScale: 1.06, wrinkleAmp: 0.02, wrinkleFreq: 12, wrinklePhase: 0.7 },
      { y: 0.172, cz: -0.012, rx: 0.104, rz: 0.11, backScale: 1.06, wrinkleAmp: 0.014, wrinkleFreq: 10 },
      { y: 0.215, cz: -0.006, rx: 0.102, rz: 0.11, backScale: 1.02 },
    ],
    {
      radialSegments: 22,
      thetaStart: Math.PI * 0.94,
      thetaLength: Math.PI * 1.12,
      capBottom: false,
      capTop: false,
    },
  );
  const hairMatDouble = hairMat.clone();
  hairMatDouble.side = THREE.DoubleSide;
  const hairSkirt = new THREE.Mesh(hairGeo, hairMatDouble);
  headGroup.add(hairSkirt);

  // Sculpted natural human nose bridge & rounded tip
  const nose = new THREE.Mesh(createSculptedNoseGeometry(), skinMat);
  nose.position.set(0, 0.155, 0.112);
  headGroup.add(nose);

  // Sculpted natural human ears (curved helix shells, positive scale for clean normals)
  const earGeo = createSculptedEarGeometry();
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.102, 0.156, 0.002);
    ear.rotation.y = side === 1 ? -0.18 : Math.PI + 0.18;
    headGroup.add(ear);
  });

  // Structured 6-Panel Angler Cap (contoured crown + top button + arched visor + rear leather strap/clasp!)
  const capCrownGeo = new THREE.SphereGeometry(0.129, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.56);
  capCrownGeo.scale(0.91, 0.9, 1.03);
  const capCrown = new THREE.Mesh(capCrownGeo, capMat);
  capCrown.position.set(0, 0.188, 0.004);
  capCrown.rotation.x = -0.09;
  headGroup.add(capCrown);

  // Subtle stitched 6-panel crown seams + brass-rimmed top button
  const capButton = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.008, 12), leatherMat);
  capButton.position.set(0, 0.304, -0.008);
  headGroup.add(capButton);

  // Rear adjustable leather strap & brass clasp visible from behind!
  const capStrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.048, 0.194, -0.112),
    new THREE.Vector3(0, 0.192, -0.126),
    new THREE.Vector3(0.048, 0.194, -0.112),
  ]);
  const capBackStrap = new THREE.Mesh(
    createStrapGeometry(capStrapCurve, 0.016, 0.007, 10, new THREE.Vector3(0, 0, -1)),
    leatherMat,
  );
  const capClasp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.018, 0.012), brassMat);
  capClasp.position.set(0, 0.192, -0.128);
  headGroup.add(capBackStrap, capClasp);

  // Curved arched baseball/angler visor brim
  const visor = new THREE.Mesh(createCurvedCapVisor(), capMat);
  visor.position.set(0, 0.214, -0.006);
  visor.rotation.x = -0.02;
  headGroup.add(visor);

  // Leather stitched front emblem patch
  const capPatch = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.028, 0.006), leatherMat);
  capPatch.position.set(0, 0.244, 0.112);
  capPatch.rotation.x = -0.34;
  headGroup.add(capPatch);

  // 4. Seamless Shoulders, Sculpted Sleeves, Field Watch & Articulated 5-Finger Hands
  const upperArmGeo = createSculptedLoft(
    [
      { y: -0.285, rx: 0.056, rz: 0.058, wrinkleAmp: 0.03, wrinkleFreq: 5, wrinklePhase: 0.6 },
      { y: -0.205, rx: 0.064, rz: 0.066, wrinkleAmp: 0.022, wrinkleFreq: 4, wrinklePhase: 1.4 },
      { y: -0.105, rx: 0.074, rz: 0.076, backScale: 1.05 }, // tricep/bicep volume
      { y: -0.018, rx: 0.082, rz: 0.084, backScale: 1.06 }, // flush shoulder cap!
      { y: 0.042, rx: 0.066, rz: 0.068 },
    ],
    { radialSegments: 20 },
  );

  const forearmGeo = createSculptedLoft(
    [
      { y: -0.258, rx: 0.042, rz: 0.044, wrinkleAmp: 0.036, wrinkleFreq: 6, wrinklePhase: 0.9 },
      { y: -0.185, rx: 0.048, rz: 0.05, wrinkleAmp: 0.026, wrinkleFreq: 5, wrinklePhase: 0.2 },
      { y: -0.085, rx: 0.056, rz: 0.058, frontScale: 1.06 }, // brachioradialis fullness
      { y: 0.01, rx: 0.056, rz: 0.058 },
    ],
    { radialSegments: 20 },
  );

  const buildArm = (
    side: -1 | 1,
  ): { root: THREE.Group; elbowPivot: THREE.Group; handSocket: THREE.Object3D } => {
    const armRoot = new THREE.Group();
    // Seated snugly inside the sculpted parka shoulder yoke (zero gap!)
    armRoot.position.set(side * 0.228, 0.548, 0.004);

    // Smooth blended deltoid cap wrapping torso-to-sleeve seam
    const deltoidCap = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 12), jacketMat);
    deltoidCap.scale.set(0.95, 1.02, 1.02);
    deltoidCap.position.set(side * -0.006, 0.005, 0);
    armRoot.add(deltoidCap);

    const upperArm = new THREE.Mesh(upperArmGeo, jacketMat);
    armRoot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.28, 0.0);
    armRoot.add(elbowPivot);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), jacketMat);
    elbowJoint.scale.set(0.98, 0.95, 1.04);
    elbowPivot.add(elbowJoint);

    const forearm = new THREE.Mesh(forearmGeo, jacketMat);
    forearm.position.set(side * -0.008, 0, 0.005);
    forearm.rotation.z = side * -0.036;
    elbowPivot.add(forearm);

    // Ribbed inner cuff + outdoor Velcro adjuster tab
    const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.009, 8, 16), capMat);
    sleeveCuff.rotation.x = Math.PI / 2;
    sleeveCuff.position.set(side * -0.017, -0.256, 0.012);
    const velcroTab = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.038), leatherMat);
    velcroTab.position.set(side * 0.025, -0.254, 0.014);
    elbowPivot.add(sleeveCuff, velcroTab);

    // Rugged field wristwatch with glowing dial face on left wrist
    if (side === -1) {
      const watchStrap = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0055, 6, 14), leatherMat);
      watchStrap.rotation.x = Math.PI / 2;
      watchStrap.position.set(0.018, -0.274, 0.013);
      const watchCase = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.009, 14), steelMat);
      watchCase.rotation.z = Math.PI / 2;
      watchCase.position.set(-0.019, -0.274, 0.013);
      const watchDial = new THREE.Mesh(new THREE.CircleGeometry(0.014, 14), watchDialMat);
      watchDial.rotation.y = -Math.PI / 2;
      watchDial.position.set(-0.0242, -0.274, 0.013);
      elbowPivot.add(watchStrap, watchCase, watchDial);
    }

    // Real anatomically sculpted 5-finger adult hand!
    const hand = createSculptedHand(side, skinMat);
    hand.position.set(side * -0.018, -0.276, 0.014);
    elbowPivot.add(hand);

    // Palm grip socket locked inside curled fingers for exact zero-drift rod attachment
    const handSocket = new THREE.Object3D();
    handSocket.position.set(side * -0.018, -0.308, 0.028);
    // Natural handshake angle tilts rod shaft smoothly forward-up relative to forearm
    handSocket.rotation.set(0.56, 0, 0);
    elbowPivot.add(handSocket);

    return { root: armRoot, elbowPivot, handSocket };
  };

  const rightArmBuild = buildArm(1);
  const leftArmBuild = buildArm(-1);
  const rightArm = rightArmBuild.root;
  const leftArm = leftArmBuild.root;
  const rightElbow = rightArmBuild.elbowPivot;
  const leftElbow = leftArmBuild.elbowPivot;
  const rightHandSocket = rightArmBuild.handSocket;
  torsoGroup.add(rightArm, leftArm);

  // 5. Flexible Multi-Segment 3D Fishing Rod aligned cleanly to right-hand grip
  const rodAnchor = new THREE.Group();
  rodAnchor.position.set(0.24, 1.11, 0.31);
  root.add(rodAnchor);

  const corkMat = new THREE.MeshStandardMaterial({
    color: 0xc99c66,
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.88,
    metalness: 0.02,
  });
  const evaMat = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.78, metalness: 0.06 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.3, metalness: 0.84 });
  const spoolGoldMat = new THREE.MeshStandardMaterial({ color: 0xc29e58, roughness: 0.24, metalness: 0.9 });
  const monoSpoolMat = new THREE.MeshStandardMaterial({ color: 0x8ea3a6, roughness: 0.26, metalness: 0.35 });
  const blankMat = new THREE.MeshStandardMaterial({ color: 0x1a2529, roughness: 0.26, metalness: 0.55 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd0d7dd, roughness: 0.2, metalness: 0.9 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xf05c28, roughness: 0.32, metalness: 0.1 });

  // 1st-person sleeve & real sculpted 5-finger hand gripping the cork handle
  const fpHandsGroup = new THREE.Group();
  const fpRightSleeve = new THREE.Mesh(forearmGeo, jacketMat);
  fpRightSleeve.rotation.x = Math.PI * 0.46;
  fpRightSleeve.rotation.z = -0.18;
  fpRightSleeve.position.set(0.056, -0.055, -0.06);
  const fpRightHand = createSculptedHand(1, skinMat);
  fpRightHand.rotation.set(-Math.PI * 0.42, 0.18, -0.32);
  fpRightHand.position.set(0.015, 0.004, 0.035);
  fpHandsGroup.add(fpRightSleeve, fpRightHand);
  rodAnchor.add(fpHandsGroup);

  // Authentic split-grip cork handle + EVA butt cap + anodized gunmetal reel seat
  const buttCap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.06, 10), evaMat);
  buttCap.rotation.x = Math.PI / 2;
  buttCap.position.set(0, 0, -0.16);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.36, 12), corkMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0, 0.04);
  const reelSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 12), gunmetalMat);
  reelSeat.rotation.x = Math.PI / 2;
  reelSeat.position.set(0, 0, 0.25);
  const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.023, 0.09, 10), evaMat);
  foregrip.rotation.x = Math.PI / 2;
  foregrip.position.set(0, 0, 0.35);
  const seatRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 12), spoolGoldMat);
  seatRing.position.set(0, 0, 0.305);
  rodAnchor.add(buttCap, handle, reelSeat, foregrip, seatRing);

  // Realistic multi-part spinning reel: sculpted gunmetal body + chamfered aluminum spool + rotor + bail + crank
  const reelStem = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.068, 0.028), gunmetalMat);
  reelStem.position.set(0, -0.036, 0.23);
  const reelHousing = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.055, 6, 12), gunmetalMat);
  reelHousing.rotation.x = Math.PI / 2;
  reelHousing.position.set(0, -0.078, 0.205);
  const dragKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.022, 10), spoolGoldMat);
  dragKnob.rotation.x = Math.PI / 2;
  dragKnob.position.set(0, -0.078, 0.145);

  const spoolProfile = [
    new THREE.Vector2(0.012, -0.035),
    new THREE.Vector2(0.039, -0.035),
    new THREE.Vector2(0.039, -0.027),
    new THREE.Vector2(0.029, -0.024),
    new THREE.Vector2(0.029, 0.024),
    new THREE.Vector2(0.038, 0.027),
    new THREE.Vector2(0.036, 0.034),
    new THREE.Vector2(0.012, 0.034),
  ];
  const reelSpool = new THREE.Mesh(new THREE.LatheGeometry(spoolProfile, 16), spoolGoldMat);
  reelSpool.rotation.x = Math.PI / 2;
  reelSpool.position.set(0, -0.078, 0.265);
  const spooledLine = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.044, 14), monoSpoolMat);
  spooledLine.rotation.x = Math.PI / 2;
  spooledLine.position.set(0, -0.078, 0.265);
  const bailArc = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0032, 6, 14, Math.PI * 1.15), metalMat);
  bailArc.position.set(0, -0.078, 0.268);
  bailArc.rotation.z = -0.3;
  rodAnchor.add(reelStem, reelHousing, dragKnob, reelSpool, spooledLine, bailArc);

  const reelHandle = new THREE.Group();
  reelHandle.position.set(-0.042, -0.078, 0.21);
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.078, 0.014), metalMat);
  crankArm.position.set(0, -0.038, 0);
  const crankKnob = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.032, 4, 8), evaMat);
  crankKnob.rotation.z = Math.PI / 2;
  crankKnob.position.set(-0.022, -0.074, 0);
  reelHandle.add(crankArm, crankKnob);
  rodAnchor.add(reelHandle);

  // 5 chained flexible segments for realistic rod curvature under fight load
  const rodSegments: THREE.Group[] = [];
  let parentObj: THREE.Object3D = rodAnchor;
  const segLengths = [0.7, 0.66, 0.62, 0.58, 0.55];
  const segRadii = [0.017, 0.0135, 0.011, 0.0085, 0.0055];

  for (let i = 0; i < segLengths.length; i++) {
    const segGroup = new THREE.Group();
    segGroup.position.set(0, 0, i === 0 ? 0.39 : segLengths[i - 1]);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(segRadii[i] * 0.78, segRadii[i], segLengths[i], 8),
      i === segLengths.length - 1 ? tipMat : blankMat,
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(0, 0, segLengths[i] / 2);
    segGroup.add(mesh);

    // Metallic line-guide foot + ceramic SiC ring
    const guideStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0028, 0.024 - i * 0.002, 6), gunmetalMat);
    guideStem.position.set(0, -0.013 + i * 0.001, segLengths[i] * 0.85);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02 - i * 0.0022, 0.0028, 6, 12), gunmetalMat);
    ring.position.set(0, -0.024 + i * 0.002, segLengths[i] * 0.85);
    segGroup.add(guideStem, ring);

    parentObj.add(segGroup);
    rodSegments.push(segGroup);
    parentObj = segGroup;
  }

  const rodTipMarker = new THREE.Object3D();
  rodTipMarker.position.set(0, 0, segLengths[segLengths.length - 1]);
  parentObj.add(rodTipMarker);

  // Detailed balsa-wood float bobber (float rig) with weighted brass keel & striped high-vis antenna
  const bobberMesh = new THREE.Group();
  const bobberProfile = [
    new THREE.Vector2(0.004, -0.15),
    new THREE.Vector2(0.008, -0.08),
    new THREE.Vector2(0.048, -0.04),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.062, 0.045),
    new THREE.Vector2(0.028, 0.075),
    new THREE.Vector2(0.011, 0.095),
  ];
  const bobberBody = new THREE.Mesh(
    new THREE.LatheGeometry(bobberProfile, 14),
    new THREE.MeshStandardMaterial({ color: 0xe33a27, roughness: 0.22, metalness: 0.06 }),
  );
  const bobberBellyBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.056, 0.045, 14),
    new THREE.MeshStandardMaterial({ color: 0xf4f6f2, roughness: 0.28 }),
  );
  bobberBellyBand.position.y = -0.022;
  const bobberAntenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.013, 0.24, 8),
    new THREE.MeshStandardMaterial({
      color: 0xffd040,
      emissive: 0x6b4b00,
      emissiveIntensity: 0.35,
      roughness: 0.26,
    }),
  );
  bobberAntenna.position.y = 0.21;

  // Chemical night firefly stick («светлячок») mounted on top of the bobber antenna
  const fireflyMat = new THREE.MeshStandardMaterial({
    color: 0x9eff5a,
    emissive: 0x7cff38,
    emissiveIntensity: 0.0,
    roughness: 0.18,
  });
  const fireflyTip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.016, 0.056, 4, 8),
    fireflyMat,
  );
  fireflyTip.position.y = 0.345;
  const fireflyHaloMat = new THREE.MeshBasicMaterial({
    color: 0x8dff4f,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fireflyHalo = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), fireflyHaloMat);
  fireflyHalo.position.y = 0.345;
  const fireflyLight = new THREE.PointLight(0x88ff45, 0.0, 5.8, 1.9);
  fireflyLight.position.y = 0.37;
  bobberMesh.userData.firefly = {
    tip: fireflyTip,
    mat: fireflyMat,
    haloMat: fireflyHaloMat,
    halo: fireflyHalo,
    light: fireflyLight,
  };
  bobberMesh.add(bobberBody, bobberBellyBand, bobberAntenna, fireflyTip, fireflyHalo, fireflyLight);

  // Detailed spinning lure mesh (wobbler minnow + polycarbonate lip + spinning blade)
  const lureMesh = new THREE.Group();
  const lureBody = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.036, 0.15, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xd9c246, roughness: 0.16, metalness: 0.86 }),
  );
  lureBody.rotation.x = Math.PI / 2;
  lureBody.scale.set(0.75, 1, 1.15);
  const lureBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.008, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xe8edf0, roughness: 0.14, metalness: 0.94 }),
  );
  lureBlade.position.set(0, 0.042, -0.05);
  lureMesh.add(lureBody, lureBlade);

  // Detailed feeder mesh cage + lead bottom weight
  const feederMesh = new THREE.Group();
  const cage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.15, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x3b403c, roughness: 0.65, metalness: 0.62, side: THREE.DoubleSide }),
  );
  cage.rotation.x = Math.PI / 2;
  const leadWeight = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.022, 0.12), gunmetalMat);
  leadWeight.position.set(0, -0.055, 0);
  feederMesh.add(cage, leadWeight);

  // Anatomical Multi-Part 3D Fish Mesh visible in water during fight & landing
  const fishMesh = new THREE.Group();
  const fishBodyMat = new THREE.MeshStandardMaterial({
    color: 0x7b8f4e,
    roughness: 0.18,
    metalness: 0.34,
  });
  const fishBellyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e4d8,
    roughness: 0.24,
    metalness: 0.22,
  });
  const fishFinMat = new THREE.MeshStandardMaterial({
    color: 0xb6552f,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  // Streamlined LatheGeometry fish silhouette (nose at +Z, tail peduncle at -Z)
  const fishProfile = [
    new THREE.Vector2(0.001, 0.35),
    new THREE.Vector2(0.058, 0.29),
    new THREE.Vector2(0.112, 0.19),
    new THREE.Vector2(0.138, 0.06),
    new THREE.Vector2(0.125, -0.08),
    new THREE.Vector2(0.082, -0.2),
    new THREE.Vector2(0.042, -0.31),
    new THREE.Vector2(0.028, -0.34),
  ];
  const fishBodyGeo = new THREE.LatheGeometry(fishProfile, 16);
  fishBodyGeo.rotateX(Math.PI / 2);
  const fishBody = new THREE.Mesh(fishBodyGeo, fishBodyMat);
  fishBody.scale.set(0.54, 1.08, 1.0);
  fishMesh.add(fishBody);

  // Lighter silver belly keel
  const fishBelly = new THREE.Mesh(fishBodyGeo, fishBellyMat);
  fishBelly.scale.set(0.46, 0.72, 0.88);
  fishBelly.position.set(0, -0.048, 0.01);
  fishMesh.add(fishBelly);

  // Glossy realistic fish eyes on both sides of the head
  const fishIrisMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.15, metalness: 0.2 });
  const fishPupilMat = new THREE.MeshStandardMaterial({ color: 0x0e1012, roughness: 0.1 });
  [-1, 1].forEach((side) => {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), fishIrisMat);
    iris.position.set(side * 0.042, 0.025, 0.245);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), fishPupilMat);
    pupil.position.set(side * 0.054, 0.026, 0.252);
    // Swept pectoral fin
    const pectFin = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 4), fishFinMat);
    pectFin.position.set(side * 0.068, -0.052, 0.11);
    pectFin.rotation.set(-1.1, side * 0.42, side * 0.55);
    pectFin.scale.set(0.2, 1, 0.9);
    fishMesh.add(iris, pupil, pectFin);
  });

  // Swept dorsal & anal fins
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0, 0);
  dorsalShape.lineTo(0.06, 0.13);
  dorsalShape.lineTo(-0.14, 0.11);
  dorsalShape.lineTo(-0.18, 0);
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ExtrudeGeometry(dorsalShape, { depth: 0.012, bevelEnabled: false });
  dorsalGeo.rotateY(Math.PI / 2);
  dorsalGeo.translate(-0.006, 0.115, 0.02);
  const dorsalFin = new THREE.Mesh(dorsalGeo, fishFinMat);
  fishMesh.add(dorsalFin);

  // Forked articulated caudal tail fin
  const fishTail = new THREE.Group();
  fishTail.position.set(0, 0, -0.32);
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0.03);
  tailShape.lineTo(-0.19, 0.15);
  tailShape.lineTo(-0.12, 0.0);
  tailShape.lineTo(-0.19, -0.14);
  tailShape.lineTo(0, -0.03);
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.012, bevelEnabled: false });
  tailGeo.rotateY(Math.PI / 2);
  tailGeo.translate(-0.006, 0, 0);
  const tailMesh = new THREE.Mesh(tailGeo, fishFinMat);
  fishTail.add(tailMesh);
  fishMesh.add(fishTail);
  fishMesh.visible = false;

  // 3D Telescopic Landing Net («Подсак») swept into the water when landing a large fish
  const landingNetGroup = new THREE.Group();
  landingNetGroup.position.set(-0.32, 1.12, 0.22);
  const lNetPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.02, 2.05, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b483d, roughness: 0.55, metalness: 0.35 }),
  );
  lNetPole.rotation.x = Math.PI / 2;
  lNetPole.position.set(0, 0, 1.02);
  const lNetHoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.015, 8, 22),
    steelMat,
  );
  lNetHoop.rotation.x = Math.PI / 2;
  lNetHoop.scale.set(0.9, 1.15, 1.0);
  lNetHoop.position.set(0, 0, 2.34);
  const lNetMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.30, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({
      color: 0x203229,
      roughness: 0.9,
      wireframe: true,
    }),
  );
  lNetMesh.rotation.x = Math.PI;
  lNetMesh.scale.set(0.88, 1.25, 1.1);
  lNetMesh.position.set(0, -0.02, 2.34);
  landingNetGroup.add(lNetPole, lNetHoop, lNetMesh);
  landingNetGroup.visible = false;
  root.add(landingNetGroup);

  enableShadows(bodyGroup, true, true);
  shadowDisc.castShadow = false;
  shadowDisc.receiveShadow = false;
  enableShadows(rodAnchor, true, false);

  const setRigVisual = (rigType: RigType) => {
    blankMat.color.setHex(
      rigType === 'spinning'
        ? 0x1f3640
        : rigType === 'feeder'
          ? 0x2c241d
          : rigType === 'ice'
            ? 0x3b6e8c
            : 0x334029,
    );
    bobberMesh.visible = rigType === 'float';
    lureMesh.visible = rigType === 'spinning' || rigType === 'ice';
    feederMesh.visible = rigType === 'feeder';
  };

  const setRodBend = (
    bendAmount: number,
    sidePull: number,
    tipOsc = 0,
    rigType: RigType = 'float',
    tipSide = 0,
  ) => {
    const loadNorm = Math.max(0, Math.min(1, Math.abs(bendAmount) / 1.45));
    for (let i = 0; i < rodSegments.length; i++) {
      const w = computeSegmentBendWeight(rigType, i, loadNorm);
      // Independent tip whip loads primarily the final two flexible segments (quiver tip + upper-mid)
      const tipFactor = i === 4 ? 1.0 : i === 3 ? 0.36 : i === 2 ? 0.09 : 0;
      rodSegments[i].rotation.x = bendAmount * w * 1.05 + tipOsc * tipFactor;
      rodSegments[i].rotation.y = sidePull * w * 0.62 + tipSide * tipFactor;
    }
  };

  const setFishColors = (backHex: string, flankHex: string, finHex: string, scale: number) => {
    fishBodyMat.color.set(flankHex).lerp(new THREE.Color(backHex), 0.35);
    fishFinMat.color.set(finHex);
    const s = Math.max(0.55, Math.min(2.6, scale));
    fishMesh.scale.setScalar(s);
  };

  let walkCycle = 0;
  let gaitBlend = 0;
  let prevSpeedNorm = 0;
  let prevPhase: FishingPhase = 'idle';
  let castAnimTime = 0;
  let smoothedAccel = 0;
  let fightSurgePhase = 0;
  let reelCrankPhase = 0;
  let poseWristPitch = 0;
  const _socketPos = new THREE.Vector3();
  const _socketQuat = new THREE.Quaternion();
  const _rootInvQuat = new THREE.Quaternion();
  const _wristQuat = new THREE.Quaternion();
  const _xAxis = new THREE.Vector3(1, 0, 0);
  const _negYAxis = new THREE.Vector3(0, -1, 0);
  const _ikTarget = new THREE.Vector3();
  const _ikShoulder = new THREE.Vector3();
  const _ikDir = new THREE.Vector3();
  const _ikPole = new THREE.Vector3(-0.42, -0.58, -0.70).normalize();
  const _ikBendPerp = new THREE.Vector3();
  const _ikElbow = new THREE.Vector3();
  const _ikUpperDir = new THREE.Vector3();
  const _ikForeDir = new THREE.Vector3();
  const _ikUpperQuat = new THREE.Quaternion();
  const _ikUpperInvQuat = new THREE.Quaternion();
  const _ikForeQuat = new THREE.Quaternion();

  // Lightweight damped spring helper for organic overshoot & cushioned settle (no robotic straight-line stops!)
  const springVel = {
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    packY: 0,
    packRoll: 0,
    packPitch: 0,
  };
  const stepSpring = (
    cur: number,
    target: number,
    velKey: keyof typeof springVel,
    stiffness: number,
    damping: number,
    dt: number,
  ): number => {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    const force = (target - cur) * stiffness - springVel[velKey] * damping;
    springVel[velKey] += force * safeDt;
    return cur + springVel[velKey] * safeDt;
  };

  const updateHumanPose = (
    dt: number,
    elapsed: number,
    walkSpeed: number,
    phase: FishingPhase,
    castPower: number,
    reeling: boolean,
    fightTension: number,
    turnRate = 0,
    strafeSpeed = 0,
    landingNetDip = 0,
    rodEquipped = true,
  ) => {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    // Smooth biomechanical gait blend + real acceleration/braking lean inertia
    const speedNorm = phase === 'idle' ? THREE.MathUtils.clamp(walkSpeed / 3.7, 0, 1) : 0;
    const rawAccel = (speedNorm - prevSpeedNorm) / safeDt;
    prevSpeedNorm = speedNorm;
    smoothedAccel = THREE.MathUtils.damp(smoothedAccel, THREE.MathUtils.clamp(rawAccel, -2.5, 2.5), 5.5, safeDt);
    gaitBlend = THREE.MathUtils.damp(gaitBlend, speedNorm, 6.4, safeDt);

    if (gaitBlend > 0.015) {
      // Natural human cadence ~1.65–2.1 steps/sec proportional to ground speed
      walkCycle += safeDt * (2.5 + gaitBlend * 5.7);
    }

    // Track kinetic-chain cast follow-through timer
    if (phase === 'casting' && prevPhase !== 'casting') {
      castAnimTime = 0;
    } else if (phase === 'casting') {
      castAnimTime += safeDt;
    } else {
      castAnimTime = Math.max(0, castAnimTime - safeDt * 2.5);
    }
    prevPhase = phase;

    const gait = computeHumanGaitPose(
      walkCycle,
      gaitBlend,
      elapsed,
      turnRate,
      strafeSpeed,
      rodEquipped,
      smoothedAccel,
    );

    // Dynamic braced fishing stance legs for charging, casting, and fish fighting
    let leftHipTarget = gait.leftHipX;
    let rightHipTarget = gait.rightHipX;
    let leftKneeTarget = gait.leftKneeX;
    let rightKneeTarget = gait.rightKneeX;
    let leftAnkleTarget = gait.leftAnkleX;
    let rightAnkleTarget = gait.rightAnkleX;
    let pelvisDrop = 0;

    let targetTorsoPitch = gait.torsoPitchX;
    let targetTorsoYaw = gait.torsoCounterYawY;
    let targetTorsoRoll = gait.torsoLeanRollZ;
    let targetRightArmX = gait.rightShoulderX;
    let targetLeftArmX = gait.leftShoulderX;
    let targetRightArmY = gait.rightShoulderY;
    let targetLeftArmY = gait.leftShoulderY;
    let targetRightArmZ = gait.rightShoulderZ;
    let targetLeftArmZ = gait.leftShoulderZ;
    let targetRightElbowX = gait.rightElbowX;
    let targetLeftElbowX = gait.leftElbowX;
    let targetRightElbowZ = gait.rightElbowZ;
    let targetLeftElbowZ = gait.leftElbowZ;
    let headOverrideYaw = 0;
    let headOverridePitch = 0;

    let targetWristPitch = 0;

    if (phase === 'charging' && rodEquipped) {
      // Athletic coiled wind-up: weight transfers onto back (right) foot, rod loads high overhead
      const coil = Math.pow(THREE.MathUtils.clamp(castPower, 0, 1), 0.9);
      leftHipTarget = -0.18 - coil * 0.14;
      rightHipTarget = 0.08 + coil * 0.1;
      leftKneeTarget = 0.16 + coil * 0.1;
      rightKneeTarget = 0.22 + coil * 0.16;
      pelvisDrop = 0.025 + coil * 0.03;

      targetTorsoPitch = -0.1 - coil * 0.26;
      targetTorsoYaw = -0.22 - coil * 0.36;
      targetTorsoRoll = -0.05 - coil * 0.06;
      targetRightArmX = -0.78 - coil * 0.9;
      targetRightArmY = -0.12 * coil;
      targetRightArmZ = 0.2 + coil * 0.06;
      targetRightElbowX = -0.68 - coil * 0.26;
      targetWristPitch = -0.1 - coil * 0.26;
      targetLeftArmX = -0.24 - coil * 0.16;
      targetLeftArmY = 0.16;
      targetLeftArmZ = -0.16;
      targetLeftElbowX = -0.52 - coil * 0.16;
      headOverrideYaw = -targetTorsoYaw * 0.82; // eyes stay locked on target water
      headOverridePitch = 0.08;
    } else if (phase === 'casting' && rodEquipped) {
      // True overhead forward whip: arm sweeps from high overhead (-1.68) forward toward chest (-0.88),
      // wrist snaps forward, then settles cleanly onto the attentive waiting posture
      const t = castAnimTime;
      const snap = Math.sin(Math.min(1, t / 0.24) * Math.PI * 0.5);
      const settle = Math.max(0, Math.min(1, (t - 0.26) / 0.52));
      const whip = Math.sin(Math.min(1, t / 0.22) * Math.PI);

      leftHipTarget = -0.22 * (1 - settle * 0.7);
      rightHipTarget = 0.16 * (1 - settle * 0.7);
      leftKneeTarget = 0.24 * (1 - settle * 0.6);
      rightKneeTarget = 0.08;
      pelvisDrop = 0.028 * (1 - settle);

      targetTorsoPitch = THREE.MathUtils.lerp(-0.22, 0.18, snap) * (1 - settle * 0.65);
      targetTorsoYaw = THREE.MathUtils.lerp(-0.32, 0.24, snap) * (1 - settle * 0.65);
      targetTorsoRoll = 0.04 * snap * (1 - settle);
      targetRightArmX = THREE.MathUtils.lerp(-1.68, -0.88, snap) + settle * 0.66;
      targetRightArmY = THREE.MathUtils.lerp(-0.1, 0.08, snap);
      targetRightArmZ = THREE.MathUtils.lerp(0.24, 0.12, snap);
      targetRightElbowX = THREE.MathUtils.lerp(-0.92, -0.34, snap) - settle * 0.44;
      targetWristPitch = THREE.MathUtils.lerp(-0.28, 0.24, snap) - settle * 0.16 + whip * 0.08;
      targetLeftArmX = -0.14 + snap * 0.22;
      targetLeftArmZ = -0.18 - whip * 0.14;
      targetLeftElbowX = -0.44;
      headOverrideYaw = -targetTorsoYaw * 0.72;
      headOverridePitch = 0.06 + snap * 0.08 * (1 - settle);
    } else if (phase === 'fighting' && rodEquipped) {
      // Braced staggered stance + multi-harmonic fish surge & pump-and-wind rhythm!
      fightSurgePhase += safeDt * (1.8 + fightTension * 2.6);
      const surge = Math.sin(fightSurgePhase) * 0.55 + Math.sin(fightSurgePhase * 2.3 + 1.1) * 0.45;
      const strainTremor = fightTension > 0.68 ? Math.sin(elapsed * 32) * (fightTension - 0.68) * 0.09 : 0;

      leftHipTarget = -0.24;
      rightHipTarget = 0.14;
      leftKneeTarget = 0.28 + Math.max(0, surge) * 0.08 * fightTension;
      rightKneeTarget = 0.34 + fightTension * 0.1;
      leftAnkleTarget = 0.08;
      rightAnkleTarget = -0.06;
      pelvisDrop = 0.055 + fightTension * 0.03;

      targetTorsoPitch = -0.16 - fightTension * 0.26 - surge * 0.08 * fightTension;
      targetTorsoYaw = Math.sin(elapsed * 1.9) * 0.085 * fightTension + surge * 0.06 * fightTension;
      targetTorsoRoll = Math.sin(elapsed * 1.3) * 0.045 * fightTension;
      targetRightArmX = -0.44 - fightTension * 0.28 - surge * 0.1 * fightTension + strainTremor;
      targetRightArmY = 0.06;
      targetRightArmZ = 0.13 + Math.max(0, surge) * 0.04;
      targetRightElbowX = -0.94 - Math.max(0, surge) * 0.08 + strainTremor;
      targetRightElbowZ = -0.14;
      targetWristPitch = 0.1 - fightTension * 0.16;

      if (reeling) {
        reelCrankPhase += safeDt * (11.5 + fightTension * 4.5);
        // True circular cranking orbit on the spinning reel handle!
        targetLeftArmX = -0.3 + Math.sin(reelCrankPhase) * 0.14;
        targetLeftArmY = Math.cos(reelCrankPhase) * 0.09 + 0.08;
        targetLeftArmZ = -0.12 - Math.cos(reelCrankPhase) * 0.05;
        targetLeftElbowX = -0.88 + Math.cos(reelCrankPhase) * 0.2;
        targetLeftElbowZ = 0.18 + Math.sin(reelCrankPhase) * 0.06;
      } else {
        targetLeftArmX = -0.26 - fightTension * 0.08;
        targetLeftArmY = 0.12;
        targetLeftArmZ = -0.12;
        targetLeftElbowX = -0.84;
        targetLeftElbowZ = 0.18;
      }
      headOverridePitch = 0.12 + surge * 0.03;
      headOverrideYaw = -targetTorsoYaw * 0.45 + Math.sin(elapsed * 1.2) * 0.05;
    } else if (phase === 'waiting' && rodEquipped && reeling) {
      reelCrankPhase += safeDt * 10.2;
      // Smooth continuous hand-crank circle + gentle shoulder counter-balance
      targetTorsoYaw += Math.sin(reelCrankPhase) * 0.014;
      targetRightArmX = -0.17 + Math.sin(reelCrankPhase * 0.5) * 0.025;
      targetRightArmY = 0.06;
      targetRightArmZ = 0.11;
      targetRightElbowX = -0.82 + Math.cos(elapsed * 2.1) * 0.02;
      targetRightElbowZ = -0.14;
      targetWristPitch = 0.06;
      targetLeftArmX = -0.23 + Math.sin(reelCrankPhase) * 0.12;
      targetLeftArmY = Math.cos(reelCrankPhase) * 0.075 + 0.07;
      targetLeftArmZ = -0.1 - Math.cos(reelCrankPhase) * 0.04;
      targetLeftElbowX = -0.84 + Math.cos(reelCrankPhase) * 0.18;
      targetLeftElbowZ = 0.16 + Math.sin(reelCrankPhase) * 0.045;
      headOverridePitch = 0.1;
    } else if (phase === 'waiting' && rodEquipped) {
      // Alive attentive waiting pose: soft micro-twitches, breathing, slow water scanning
      const microTwitch = Math.sin(elapsed * 0.92) * 0.028 + Math.sin(elapsed * 2.15) * 0.01;
      targetRightArmX = -0.15 + microTwitch;
      targetRightArmY = 0.06;
      targetRightElbowX = -0.8 + microTwitch * 0.9;
      targetRightElbowZ = -0.14;
      targetWristPitch = 0.06 + microTwitch * 0.6;
      targetLeftArmX = 0.02 + Math.sin(elapsed * 0.61) * 0.035;
      targetLeftElbowX = -0.34 - Math.sin(elapsed * 0.44) * 0.05;
      targetLeftElbowZ = 0.1;
      headOverridePitch = 0.08 + Math.sin(elapsed * 0.37) * 0.035;
    }

    // Animated 3D Landing Net scoop extension
    if (landingNetDip > 0.01) {
      landingNetGroup.visible = true;
      const scoopArc = Math.sin(landingNetDip * Math.PI);
      landingNetGroup.rotation.x = 0.18 + scoopArc * 0.54;
      landingNetGroup.rotation.y = 0.28 - scoopArc * 0.34;
      landingNetGroup.position.set(-0.36 + scoopArc * 0.14, 1.06 - scoopArc * 0.28, 0.25 + scoopArc * 0.55);
      targetLeftArmX = -0.58 - scoopArc * 0.36;
      targetLeftArmY = 0.14 * scoopArc;
      targetLeftArmZ = -0.15;
      targetLeftElbowX = -0.42 - scoopArc * 0.26;
      targetTorsoPitch = 0.14 + scoopArc * 0.18;
      pelvisDrop = Math.max(pelvisDrop, 0.035 * scoopArc);
    } else {
      landingNetGroup.visible = false;
    }

    leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, leftHipTarget, 11, safeDt);
    rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, rightHipTarget, 11, safeDt);
    leftLeg.rotation.y = THREE.MathUtils.damp(leftLeg.rotation.y, gait.leftFootYawY, 9, safeDt);
    rightLeg.rotation.y = THREE.MathUtils.damp(rightLeg.rotation.y, gait.rightFootYawY, 9, safeDt);
    leftLeg.rotation.z = THREE.MathUtils.damp(leftLeg.rotation.z, gait.leftHipRollZ, 9, safeDt);
    rightLeg.rotation.z = THREE.MathUtils.damp(rightLeg.rotation.z, gait.rightHipRollZ, 9, safeDt);
    leftKnee.rotation.x = THREE.MathUtils.damp(leftKnee.rotation.x, leftKneeTarget, 12.5, safeDt);
    rightKnee.rotation.x = THREE.MathUtils.damp(rightKnee.rotation.x, rightKneeTarget, 12.5, safeDt);
    leftAnkle.rotation.x = THREE.MathUtils.damp(leftAnkle.rotation.x, leftAnkleTarget, 13, safeDt);
    rightAnkle.rotation.x = THREE.MathUtils.damp(rightAnkle.rotation.x, rightAnkleTarget, 13, safeDt);

    torsoGroup.position.x = THREE.MathUtils.damp(torsoGroup.position.x, gait.pelvisSwayX, 8, safeDt);
    torsoGroup.position.y = THREE.MathUtils.damp(
      torsoGroup.position.y,
      0.884 + gait.pelvisBobY + gait.clavicleBreathY - pelvisDrop,
      10,
      safeDt,
    );

    // Damped spring torso motion adds realistic weight, recoil & cushioned follow-through
    const stiffness = phase === 'casting' ? 115 : phase === 'fighting' ? 78 : 54;
    const damping = phase === 'casting' ? 15 : 11.5;
    torsoGroup.rotation.x = stepSpring(torsoGroup.rotation.x, targetTorsoPitch, 'torsoPitch', stiffness, damping, safeDt);
    torsoGroup.rotation.y = stepSpring(torsoGroup.rotation.y, targetTorsoYaw, 'torsoYaw', stiffness, damping, safeDt);
    torsoGroup.rotation.z = stepSpring(torsoGroup.rotation.z, targetTorsoRoll, 'torsoRoll', stiffness * 0.9, damping, safeDt);

    // Secondary spring physics on expedition backpack, draped hood & ribcage breathing
    const breathExpand = 1 + Math.sin(elapsed * 1.55) * 0.012;
    torsoMesh.scale.set(breathExpand, 1, 1 + Math.sin(elapsed * 1.55) * 0.017);
    const packTargetY = -gait.pelvisBobY * 0.55 - (phase === 'fighting' ? 0.01 : 0);
    const packTargetRoll = -gait.pelvisRollZ * 0.62 - smoothedAccel * 0.015;
    const packTargetPitch = -smoothedAccel * 0.055 + (phase === 'casting' ? -0.05 : 0);
    packGroup.position.y = stepSpring(packGroup.position.y, packTargetY, 'packY', 68, 9.5, safeDt);
    packGroup.rotation.z = stepSpring(packGroup.rotation.z, packTargetRoll, 'packRoll', 56, 8.2, safeDt);
    packGroup.rotation.x = stepSpring(packGroup.rotation.x, packTargetPitch, 'packPitch', 52, 8.0, safeDt);
    hood.rotation.x = THREE.MathUtils.damp(hood.rotation.x, Math.sin(walkCycle - 0.6) * 0.04 * gaitBlend, 8, safeDt);

    const armDamp = phase === 'casting' ? 18 : 11;
    rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, armDamp, safeDt);
    leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, 10.5, safeDt);
    rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRightArmY, armDamp * 0.9, safeDt);
    leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, targetLeftArmY, 9.5, safeDt);
    rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, armDamp * 0.9, safeDt);
    leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 9.5, safeDt);
    rightElbow.rotation.x = THREE.MathUtils.damp(rightElbow.rotation.x, targetRightElbowX, armDamp * 1.1, safeDt);
    leftElbow.rotation.x = THREE.MathUtils.damp(leftElbow.rotation.x, targetLeftElbowX, 11.5, safeDt);
    rightElbow.rotation.z = THREE.MathUtils.damp(rightElbow.rotation.z, targetRightElbowZ, armDamp, safeDt);
    leftElbow.rotation.z = THREE.MathUtils.damp(leftElbow.rotation.z, targetLeftElbowZ, 10.5, safeDt);
    poseWristPitch = THREE.MathUtils.damp(poseWristPitch, targetWristPitch, armDamp, safeDt);

    // Organic head anticipation: turns into steering first, stabilizes horizon, lingers naturally on water
    const targetHeadYaw =
      THREE.MathUtils.clamp(-turnRate * 0.28, -0.44, 0.44) -
      torsoGroup.rotation.y * 0.52 +
      gait.headIdleYawY +
      headOverrideYaw;
    const targetHeadPitch =
      phase === 'idle' ? gait.headIdlePitchX - gait.pelvisBobY * 0.85 : headOverridePitch;
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadYaw, 6.2, safeDt);
    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadPitch, 6.5, safeDt);
    headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, -torsoGroup.rotation.z * 0.55, 6.5, safeDt);
  };

  const syncRodToHand = (
    inThirdPerson: boolean,
    wristPitchOffset = 0,
    fallbackPitch = -0.3,
  ) => {
    if (!inThirdPerson) {
      rodAnchor.position.set(0.24, 1.11, 0.31);
      rodAnchor.rotation.set(fallbackPitch, 0, 0);
      return;
    }
    root.updateMatrixWorld(true);
    _socketPos.set(0, 0, -0.14);
    rightHandSocket.localToWorld(_socketPos);
    root.worldToLocal(_socketPos);
    rodAnchor.position.copy(_socketPos);

    rightHandSocket.getWorldQuaternion(_socketQuat);
    root.getWorldQuaternion(_rootInvQuat).invert();
    rodAnchor.quaternion.copy(_rootInvQuat).multiply(_socketQuat);
    _wristQuat.setFromAxisAngle(_xAxis, poseWristPitch + wristPitchOffset);
    rodAnchor.quaternion.multiply(_wristQuat);
  };

  const syncLeftHandToReelHandle = (active: boolean) => {
    if (!active || !bodyGroup.visible || !rodAnchor.visible) return;
    root.updateMatrixWorld(true);
    // Target the exact world position of the spinning crank knob, converted into torsoGroup local space
    _ikTarget.set(0, 0, 0);
    crankKnob.localToWorld(_ikTarget);
    torsoGroup.worldToLocal(_ikTarget);

    _ikShoulder.copy(leftArm.position);
    _ikDir.subVectors(_ikTarget, _ikShoulder);
    const l1 = 0.28; // upperArm -> elbowPivot distance
    const l2 = 0.295; // elbowPivot -> palm grip distance
    const rawDist = _ikDir.length();
    const minDist = Math.abs(l1 - l2) + 0.04;
    const maxDist = l1 + l2 - 0.015;
    const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);
    if (rawDist < 1e-4) return;
    _ikDir.multiplyScalar(1 / rawDist);

    // Law of cosines for shoulder->elbow angle
    const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
    const along = l1 * cosA;
    const perpLen = Math.sqrt(Math.max(0, l1 * l1 - along * along));

    // Orthogonalize pole hint (outward-left, down, slightly back) against _ikDir
    _ikBendPerp.copy(_ikPole).addScaledVector(_ikDir, -_ikPole.dot(_ikDir));
    if (_ikBendPerp.lengthSq() < 1e-5) {
      _ikBendPerp.set(-1, 0, 0).addScaledVector(_ikDir, _ikDir.x);
    }
    _ikBendPerp.normalize();

    _ikElbow.copy(_ikShoulder).addScaledVector(_ikDir, along).addScaledVector(_ikBendPerp, perpLen);

    // Point leftArm local -Y at elbow, then leftElbow local -Y at crankKnob
    _ikUpperDir.subVectors(_ikElbow, _ikShoulder).normalize();
    _ikUpperQuat.setFromUnitVectors(_negYAxis, _ikUpperDir);
    leftArm.quaternion.copy(_ikUpperQuat);

    _ikForeDir.subVectors(_ikTarget, _ikElbow).normalize();
    _ikUpperInvQuat.copy(_ikUpperQuat).invert();
    _ikForeDir.applyQuaternion(_ikUpperInvQuat).normalize();
    _ikForeQuat.setFromUnitVectors(_negYAxis, _ikForeDir);
    leftElbow.quaternion.copy(_ikForeQuat);
  };

  const setWarmFireGlint = (intensity: number): void => {
    const g = THREE.MathUtils.clamp(intensity, 0, 1);
    if (g <= 0.008) {
      metalMat.emissiveIntensity = 0;
      spoolGoldMat.emissiveIntensity = 0;
      gunmetalMat.emissiveIntensity = 0;
      blankMat.emissiveIntensity = 0;
      monoSpoolMat.emissiveIntensity = 0;
      corkMat.emissiveIntensity = 0;
      return;
    }
    // Soft warm amber-orange flame sheen catching metal spool, guide rings, blank & cork grip
    metalMat.emissive.setHex(0xff9636);
    metalMat.emissiveIntensity = g * 0.62;
    spoolGoldMat.emissive.setHex(0xff9e3c);
    spoolGoldMat.emissiveIntensity = g * 0.56;
    gunmetalMat.emissive.setHex(0xff7e26);
    gunmetalMat.emissiveIntensity = g * 0.36;
    blankMat.emissive.setHex(0xff7622);
    blankMat.emissiveIntensity = g * 0.28;
    monoSpoolMat.emissive.setHex(0xffa44a);
    monoSpoolMat.emissiveIntensity = g * 0.24;
    corkMat.emissive.setHex(0xff7d28);
    corkMat.emissiveIntensity = g * 0.14;
  };

  setRigVisual('float');

  return {
    root,
    bodyGroup,
    fpHandsGroup,
    headGroup,
    torsoGroup,
    rightArm,
    leftArm,
    leftLeg,
    rightLeg,
    rodAnchor,
    rodSegments,
    rodTipMarker,
    reelHandle,
    bobberMesh,
    lureMesh,
    feederMesh,
    fishMesh,
    fishTail,
    landingNetGroup,
    setRigVisual,
    setRodBend,
    setFishColors,
    updateHumanPose,
    syncRodToHand,
    syncLeftHandToReelHandle,
    setWarmFireGlint,
  };
}

/**
 * Builds a handcrafted weathered wooden fishing pier with individual spaced deck planks,
 * sloped shore entry ramp, round timber pilings & handrails, coiled rope bollards,
 * tackle crate/bucket, and a curved wrought-iron night lantern.
 * Deck top sits at PIER_DECK_Y (0.88m) — safely clear of all storm waves.
 */
export function createWoodenPier(
  woodMap: THREE.Texture,
  woodNormal: THREE.Texture,
  galvanizedMap?: THREE.Texture,
): PierRig {
  const root = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(1.28, 1.28),
    roughness: 0.84,
    metalness: 0.03,
  });
  const crateWoodMat = new THREE.MeshStandardMaterial({
    color: 0xb9946b,
    map: woodMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.88,
    metalness: 0.02,
  });
  const logBeamMat = new THREE.MeshStandardMaterial({
    color: 0x5c4734,
    map: woodMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughness: 0.9,
    metalness: 0.02,
  });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb2986d, roughness: 0.94, metalness: 0.0 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.38, metalness: 0.84 });
  const copperCapMat = new THREE.MeshStandardMaterial({ color: 0x4b564e, roughness: 0.42, metalness: 0.72 });
  const galvanizedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: galvanizedMap ?? null,
    roughness: 0.42,
    metalness: 0.76,
    side: THREE.DoubleSide,
  });

  const deckTopY = PIER_DECK_Y;
  const plankThick = 0.095;
  const plankCenterY = deckTopY - plankThick * 0.5;

  // Round timber longitudinal stringer logs beneath the walkway & T-head
  [-1.65, 0, 1.65].forEach((bx) => {
    const logBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 13.0, 10), logBeamMat);
    logBeam.rotation.x = Math.PI / 2;
    logBeam.position.set(bx, deckTopY - 0.22, -3.9);
    logBeam.castShadow = true;
    logBeam.receiveShadow = true;
    root.add(logBeam);
  });
  // Cross support beams under T-head
  [-7.6, -10.1].forEach((bz) => {
    const crossBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 6.7, 10), logBeamMat);
    crossBeam.rotation.z = Math.PI / 2;
    crossBeam.position.set(0, deckTopY - 0.22, bz);
    crossBeam.castShadow = true;
    crossBeam.receiveShadow = true;
    root.add(crossBeam);
  });

  // Individual handcrafted deck planks along walkway (z: 2.55 -> -7.15) with organic weathering variation
  const walkwayPlankCount = 28;
  const walkwayPlankGeo = new THREE.BoxGeometry(4.2, plankThick, 0.3);
  const walkwayPlanks = new THREE.InstancedMesh(walkwayPlankGeo, deckMat, walkwayPlankCount);
  walkwayPlanks.castShadow = true;
  walkwayPlanks.receiveShadow = true;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const eul = new THREE.Euler();
  const col = new THREE.Color();

  for (let i = 0; i < walkwayPlankCount; i++) {
    const z = 2.5 - i * 0.355;
    const jitterX = Math.sin(i * 4.3) * 0.04;
    const jitterY = Math.cos(i * 7.1) * 0.008;
    const widthScale = 0.985 + Math.sin(i * 2.9) * 0.025;
    p.set(jitterX, plankCenterY + jitterY, z);
    eul.set(Math.sin(i * 5.7) * 0.008, Math.sin(i * 3.1) * 0.006, Math.cos(i * 6.3) * 0.008);
    q.setFromEuler(eul);
    sc.set(widthScale, 1, 1);
    m.compose(p, q, sc);
    walkwayPlanks.setMatrixAt(i, m);
    col.setHex(0xffffff).offsetHSL(0, 0, Math.sin(i * 3.7) * 0.06);
    walkwayPlanks.setColorAt(i, col);
  }
  walkwayPlanks.computeBoundingSphere();
  root.add(walkwayPlanks);

  // Individual handcrafted planks across T-head platform (z: -7.25 -> -10.5)
  const headPlankCount = 10;
  const headPlankGeo = new THREE.BoxGeometry(6.8, plankThick, 0.31);
  const headPlanks = new THREE.InstancedMesh(headPlankGeo, deckMat, headPlankCount);
  headPlanks.castShadow = true;
  headPlanks.receiveShadow = true;
  for (let i = 0; i < headPlankCount; i++) {
    const z = -7.32 - i * 0.352;
    p.set(Math.sin(i * 5.1) * 0.03, plankCenterY + Math.cos(i * 4.2) * 0.007, z);
    eul.set(0, Math.sin(i * 2.4) * 0.005, Math.cos(i * 5.9) * 0.007);
    q.setFromEuler(eul);
    sc.set(0.99 + Math.sin(i * 3.8) * 0.015, 1, 1);
    m.compose(p, q, sc);
    headPlanks.setMatrixAt(i, m);
    col.setHex(0xffffff).offsetHSL(0, 0, Math.cos(i * 4.5) * 0.055);
    headPlanks.setColorAt(i, col);
  }
  headPlanks.computeBoundingSphere();
  root.add(headPlanks);

  // Sloped Timber Entry Ramp joining the pier walkway smoothly onto the grassy shore (z = 2.65 -> 4.55)
  const rampEndY = shoreHeightAt(0, 4.55);
  const rampPlankCount = 6;
  for (let i = 0; i < rampPlankCount; i++) {
    const t = (i + 0.5) / rampPlankCount;
    const rz = 2.65 + t * (4.55 - 2.65);
    const ry = deckTopY * (1 - t) + rampEndY * t - plankThick * 0.5;
    const rampPlank = new THREE.Mesh(new THREE.BoxGeometry(3.85, plankThick, 0.29), deckMat);
    rampPlank.position.set(0, ry, rz);
    rampPlank.rotation.x = Math.atan2(deckTopY - rampEndY, 4.55 - 2.65);
    rampPlank.castShadow = true;
    rampPlank.receiveShadow = true;
    root.add(rampPlank);
  }

  // Rounded front bumper log trim at the lake edge of T-platform
  const frontBumper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 6.85, 10), logBeamMat);
  frontBumper.rotation.z = Math.PI / 2;
  frontBumper.position.set(0, deckTopY + 0.03, -10.54);
  frontBumper.castShadow = true;
  root.add(frontBumper);

  // Heavy weathered round timber pilings driven deep into the lakebed
  const postGeo = new THREE.CylinderGeometry(0.14, 0.17, 4.4, 12);
  const postCoords: Array<[number, number, number, boolean]> = [
    [-1.96, 2.45, deckTopY + 0.92, false],
    [1.96, 2.45, deckTopY + 0.34, true],
    [-1.96, -1.9, deckTopY + 0.92, false],
    [1.96, -1.9, deckTopY + 0.34, false],
    [-1.96, -6.9, deckTopY + 0.92, false],
    [1.96, -6.9, deckTopY + 0.34, false],
    [-3.15, -10.2, deckTopY + 0.46, true],
    [3.15, -10.2, deckTopY + 0.46, true],
  ];
  for (const [x, z, topY, hasRope] of postCoords) {
    const post = new THREE.Mesh(postGeo, logBeamMat);
    post.position.set(x, topY - 2.2, z);
    post.castShadow = true;
    post.receiveShadow = true;
    root.add(post);

    // Rounded post cap
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), logBeamMat);
    cap.scale.set(1, 0.45, 1);
    cap.position.set(x, topY, z);
    root.add(cap);

    // Coiled mooring rope around front bollards
    if (hasRope) {
      for (let r = 0; r < 3; r++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 6, 14), ropeMat);
        coil.rotation.x = Math.PI / 2 + (r - 1) * 0.06;
        coil.position.set(x, topY - 0.15 - r * 0.045, z);
        root.add(coil);
      }
    }
  }

  // Round weathered timber handrails along left walkway side (matches collision boundary at x = -1.96)
  const railTop = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 9.65, 10), logBeamMat);
  railTop.rotation.x = Math.PI / 2;
  railTop.position.set(-1.96, deckTopY + 0.86, -2.25);
  railTop.castShadow = true;
  const railMid = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 9.65, 8), logBeamMat);
  railMid.rotation.x = Math.PI / 2;
  railMid.position.set(-1.96, deckTopY + 0.44, -2.25);
  railMid.castShadow = true;
  root.add(railTop, railMid);

  // 1. Realistic Galvanized Zinc Fishing Bucket with Corrugated Ribs, Wire Bail Handle & Dark Water Inside
  const bucketGroup = new THREE.Group();
  bucketGroup.position.set(-2.6, deckTopY, -8.25);

  const bucketProfile = [
    new THREE.Vector2(0.0, 0.008),
    new THREE.Vector2(0.178, 0.008),
    new THREE.Vector2(0.185, 0.03),
    new THREE.Vector2(0.198, 0.14),
    new THREE.Vector2(0.205, 0.155),
    new THREE.Vector2(0.201, 0.17),
    new THREE.Vector2(0.218, 0.30),
    new THREE.Vector2(0.226, 0.315),
    new THREE.Vector2(0.222, 0.33),
    new THREE.Vector2(0.236, 0.405),
    new THREE.Vector2(0.244, 0.416),
    new THREE.Vector2(0.234, 0.422),
    new THREE.Vector2(0.224, 0.402),
    new THREE.Vector2(0.184, 0.03),
  ];
  const bucketShell = new THREE.Mesh(new THREE.LatheGeometry(bucketProfile, 22), galvanizedMat);
  bucketShell.castShadow = true;
  bucketShell.receiveShadow = true;
  bucketGroup.add(bucketShell);

  // Dark glistening live-well water inside the zinc bucket
  const bucketWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.212, 18),
    new THREE.MeshStandardMaterial({ color: 0x162a2c, roughness: 0.08, metalness: 0.25 }),
  );
  bucketWater.rotation.x = -Math.PI / 2;
  bucketWater.position.y = 0.32;
  bucketGroup.add(bucketWater);

  // Arched steel wire bail handle resting at an angle + turned wooden hand grip
  const bailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.236, 0.40, 0),
    new THREE.Vector3(-0.22, 0.56, 0.12),
    new THREE.Vector3(0, 0.64, 0.17),
    new THREE.Vector3(0.22, 0.56, 0.12),
    new THREE.Vector3(0.236, 0.40, 0),
  ]);
  const bailWire = new THREE.Mesh(new THREE.TubeGeometry(bailCurve, 18, 0.008, 6, false), ironMat);
  const bailGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.13, 10), crateWoodMat);
  bailGrip.rotation.z = Math.PI / 2;
  bailGrip.position.set(0, 0.64, 0.17);
  bucketGroup.add(bailWire, bailGrip);
  root.add(bucketGroup);

  // 2. Real Multi-Part Slatted Cedar Wooden Fishing Crate + Iron Corner Brackets + Molded Tackle Box
  const crateGroup = new THREE.Group();
  crateGroup.position.set(-2.55, deckTopY, -9.2);
  crateGroup.rotation.y = 0.24;

  const cw = 0.74;
  const ch = 0.44;
  const cd = 0.48;
  // Inner recessed dark crate lining so gaps between slats show real shadow depth
  const crateCore = new THREE.Mesh(
    new THREE.BoxGeometry(cw - 0.06, ch - 0.05, cd - 0.06),
    new THREE.MeshStandardMaterial({ color: 0x2a1f16, roughness: 0.96 }),
  );
  crateCore.position.y = ch * 0.5;
  crateGroup.add(crateCore);

  // 4 vertical corner posts + iron corner reinforcement brackets
  [
    [-cw * 0.46, -cd * 0.44],
    [cw * 0.46, -cd * 0.44],
    [-cw * 0.46, cd * 0.44],
    [cw * 0.46, cd * 0.44],
  ].forEach(([cx, cz]) => {
    const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.065, ch, 0.065), logBeamMat);
    cornerPost.position.set(cx, ch * 0.5, cz);
    cornerPost.castShadow = true;
    crateGroup.add(cornerPost);

    [0.06, ch - 0.06].forEach((by) => {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.045, 0.078), ironMat);
      bracket.position.set(cx, by, cz);
      crateGroup.add(bracket);
    });
  });

  // 3 spaced horizontal cedar planks on front, back, left & right faces + slatted lid
  [0.08, 0.22, 0.36].forEach((sy) => {
    [-cd * 0.49, cd * 0.49].forEach((sz) => {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.11, 0.025), crateWoodMat);
      slat.position.set(0, sy, sz);
      slat.castShadow = true;
      slat.receiveShadow = true;
      crateGroup.add(slat);
    });
    [-cw * 0.49, cw * 0.49].forEach((sx) => {
      const sideSlat = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.11, cd), crateWoodMat);
      sideSlat.position.set(sx, sy, 0);
      sideSlat.castShadow = true;
      sideSlat.receiveShadow = true;
      crateGroup.add(sideSlat);
    });
  });
  [-0.14, 0, 0.14].forEach((lz) => {
    const lidBoard = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.02, 0.028, 0.135), crateWoodMat);
    lidBoard.position.set(0, ch + 0.012, lz);
    lidBoard.castShadow = true;
    lidBoard.receiveShadow = true;
    crateGroup.add(lidBoard);
  });

  // Molded Olive & Tan Angler Tackle Box resting neatly on top of the crate
  const tackleBoxGroup = new THREE.Group();
  tackleBoxGroup.position.set(0.04, ch + 0.026, 0.02);
  tackleBoxGroup.rotation.y = -0.18;
  const tbBaseMat = new THREE.MeshStandardMaterial({ color: 0x384a36, roughness: 0.48, metalness: 0.06 });
  const tbLidMat = new THREE.MeshStandardMaterial({ color: 0xa6895b, roughness: 0.44, metalness: 0.08 });
  const tbBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.22), tbBaseMat);
  tbBase.position.y = 0.07;
  tbBase.castShadow = true;
  const tbLid = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.055, 0.23), tbLidMat);
  tbLid.position.y = 0.16;
  tbLid.castShadow = true;
  const tbHandle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 6, 12, Math.PI), ironMat);
  tbHandle.position.set(0, 0.188, 0);
  [-0.11, 0.11].forEach((lx) => {
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.05, 0.018), ironMat);
    latch.position.set(lx, 0.135, 0.115);
    tackleBoxGroup.add(latch);
  });
  tackleBoxGroup.add(tbBase, tbLid, tbHandle);
  crateGroup.add(tackleBoxGroup);

  // Small red-lidded bait tin & brushed stainless steel camp mug beside tackle box
  const baitTinBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.052, 0.065, 12),
    new THREE.MeshStandardMaterial({ color: 0xd9d4c4, roughness: 0.42, metalness: 0.25 }),
  );
  baitTinBody.position.set(-0.24, ch + 0.058, 0.08);
  const baitTinLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.058, 0.018, 12),
    new THREE.MeshStandardMaterial({ color: 0xb63929, roughness: 0.46, metalness: 0.08 }),
  );
  baitTinLid.position.set(-0.24, ch + 0.095, 0.08);
  const campMug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.041, 0.095, 12),
    new THREE.MeshStandardMaterial({ color: 0xc2cbd0, roughness: 0.28, metalness: 0.86 }),
  );
  campMug.position.set(-0.24, ch + 0.072, -0.1);
  const mugHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.026, 0.005, 6, 10, Math.PI),
    ironMat,
  );
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(-0.28, ch + 0.072, -0.1);
  crateGroup.add(baitTinBody, baitTinLid, campMug, mugHandle);
  root.add(crateGroup);

  // 2b. Folding Fisherman's Camp Stool («раскладной стул») & Coiled Mooring Rope + Cast-Iron Cleat on right pier
  const stoolGroup = new THREE.Group();
  stoolGroup.position.set(2.38, deckTopY, -8.2);
  stoolGroup.rotation.y = -0.45;
  const stoolSeatMat = new THREE.MeshStandardMaterial({ color: 0x3b4832, roughness: 0.9, metalness: 0.02 });
  [-0.16, 0.16].forEach((sx) => {
    const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8), crateWoodMat);
    legA.position.set(sx, 0.24, 0);
    legA.rotation.x = 0.42;
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8), crateWoodMat);
    legB.position.set(sx, 0.24, 0);
    legB.rotation.x = -0.42;
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), ironMat);
    rivet.position.set(sx, 0.24, 0);
    stoolGroup.add(legA, legB, rivet);
  });
  const stoolSeat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.028, 0.32), stoolSeatMat);
  stoolSeat.position.set(0, 0.47, 0);
  stoolSeat.castShadow = true;
  stoolGroup.add(stoolSeat);
  root.add(stoolGroup);

  // Heavy cast-iron dock cleat + coiled mooring rope pile on front-right deck
  const cleatBase = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.08), ironMat);
  cleatBase.position.set(2.35, deckTopY + 0.016, -9.95);
  const cleatHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.3, 8), ironMat);
  cleatHorn.rotation.z = Math.PI / 2;
  cleatHorn.position.set(2.35, deckTopY + 0.068, -9.95);
  root.add(cleatBase, cleatHorn);
  for (let cr = 0; cr < 3; cr++) {
    const deckCoil = new THREE.Mesh(new THREE.TorusGeometry(0.14 + cr * 0.038, 0.018, 6, 16), ropeMat);
    deckCoil.rotation.x = Math.PI / 2;
    deckCoil.position.set(2.22, deckTopY + 0.018 + (cr === 2 ? 0.018 : 0), -9.35);
    root.add(deckCoil);
  }

  // 3. Wooden-Handle Landing Net (подсачек) leaning naturally against the left pier handrail
  const netGroup = new THREE.Group();
  netGroup.position.set(-1.76, deckTopY, -5.8);
  netGroup.rotation.z = 0.24;
  netGroup.rotation.x = 0.08;
  const netPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.75, 8), crateWoodMat);
  netPole.position.y = 0.87;
  netPole.castShadow = true;
  const netHoop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.014, 8, 20), ironMat);
  netHoop.scale.set(0.88, 1.18, 1.0);
  netHoop.position.set(0, 2.02, 0);
  const netMeshBasket = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
    new THREE.MeshStandardMaterial({
      color: 0x202c22,
      roughness: 0.92,
      wireframe: true,
    }),
  );
  netMeshBasket.rotation.x = Math.PI / 2;
  netMeshBasket.scale.set(0.86, 1.14, 1.25);
  netMeshBasket.position.set(0, 2.02, -0.02);
  netGroup.add(netPole, netHoop, netMeshBasket);
  root.add(netGroup);

  // 4. Antique Cast-Iron Lakeside Pier Lantern with Bolted Flange, 6 Corner Mullions & Tungsten Filament Bulb
  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.07, 8), ironMat);
  baseFlange.position.set(2.95, deckTopY + 0.035, -9.9);
  const basePedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.13, 0.38, 10), ironMat);
  basePedestal.position.set(2.95, deckTopY + 0.24, -9.9);
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.078, 1.85, 12), ironMat);
  lanternPost.position.set(2.95, deckTopY + 1.15, -9.9);
  lanternPost.castShadow = true;
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 8, 14), ironMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(2.95, deckTopY + 0.44, -9.9);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.95, deckTopY + 2.02, -9.9),
    new THREE.Vector3(2.92, deckTopY + 2.32, -9.9),
    new THREE.Vector3(2.68, deckTopY + 2.36, -9.9),
    new THREE.Vector3(2.5, deckTopY + 2.15, -9.9),
  ]);
  const lanternArm = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 16, 0.024, 8, false), ironMat);
  lanternArm.castShadow = true;

  // Decorative curved iron support scroll under lantern arm
  const scrollCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.93, deckTopY + 1.82, -9.9),
    new THREE.Vector3(2.8, deckTopY + 2.05, -9.9),
    new THREE.Vector3(2.68, deckTopY + 2.28, -9.9),
  ]);
  const scrollBrace = new THREE.Mesh(new THREE.TubeGeometry(scrollCurve, 10, 0.012, 6, false), ironMat);

  // Hexagonal ventilated copper-patina lantern hood + finial spire
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 6), copperCapMat);
  lanternCap.position.set(2.5, deckTopY + 2.07, -9.9);
  const lanternFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.032, 0.11, 8), ironMat);
  lanternFinial.position.set(2.5, deckTopY + 2.18, -9.9);
  const lanternBasePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.055, 6), ironMat);
  lanternBasePlate.position.set(2.5, deckTopY + 1.70, -9.9);

  // Real translucent amber glass panels + 6 dark wrought-iron corner cage mullions
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffe8b8,
    emissive: 0xffa638,
    emissiveIntensity: 0.16,
    roughness: 0.14,
    metalness: 0.1,
    transparent: true,
    opacity: 0.48,
  });
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.105, 0.28, 6), lanternGlassMat);
  lanternGlass.position.set(2.5, deckTopY + 1.86, -9.9);

  for (let mIdx = 0; mIdx < 6; mIdx++) {
    const a = (mIdx / 6) * Math.PI * 2;
    const mullion = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.30, 6), ironMat);
    mullion.position.set(
      2.5 + Math.cos(a) * 0.132,
      deckTopY + 1.86,
      -9.9 + Math.sin(a) * 0.132,
    );
    mullion.rotation.z = -Math.cos(a) * 0.12;
    mullion.rotation.x = Math.sin(a) * 0.12;
    root.add(mullion);
  }

  // Inner glowing glass Edison filament bulb
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffb84d,
    emissiveIntensity: 0.45,
    roughness: 0.15,
  });
  const filamentBulb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), bulbMat);
  filamentBulb.scale.set(0.85, 1.25, 0.85);
  filamentBulb.position.set(2.5, deckTopY + 1.9, -9.9);

  root.add(
    baseFlange,
    basePedestal,
    lanternPost,
    collarRing,
    lanternArm,
    scrollBrace,
    lanternCap,
    lanternFinial,
    lanternBasePlate,
    lanternGlass,
    filamentBulb,
  );

  const lanternPos = new THREE.Vector3(2.5, deckTopY + 1.86, -9.9);
  const lanternLight = new THREE.PointLight(0xffaa44, 0, 18, 1.6);
  lanternLight.position.copy(lanternPos);
  root.add(lanternLight);

  const setNightGlow = (nightFactor: number) => {
    const glow = THREE.MathUtils.clamp(nightFactor, 0, 1);
    lanternGlassMat.emissiveIntensity = 0.12 + glow * 2.6;
    bulbMat.emissiveIntensity = 0.35 + glow * 5.2;
    lanternLight.intensity = glow * 9.5;
  };

  return {
    root,
    lanternPosition: lanternPos,
    setNightGlow,
  };
}

/**
 * Builds an authentic Russian lakeside round-log cabin («сруб») with stacked interlocking logs,
 * pitched overhanging gable roof with exposed rafters, cobbled stone chimney, front porch steps,
 * shuttered mullioned windows, and warm glowing night lighting (zero flat boxes!).
 */
export function createLakesideCabin(
  woodMap: THREE.Texture,
  contactShadowMap: THREE.Texture,
  woodNormal?: THREE.Texture,
  roofMap?: THREE.Texture,
  roofNormal?: THREE.Texture,
  rockMap?: THREE.Texture,
  rockNormal?: THREE.Texture,
): CabinRig {
  const root = new THREE.Group();
  const logMat = new THREE.MeshStandardMaterial({
    color: 0xcba982,
    map: woodMap,
    normalMap: woodNormal ?? null,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.86,
    metalness: 0.02,
  });
  const darkTimberMat = new THREE.MeshStandardMaterial({
    color: 0x523c2a,
    map: woodMap,
    roughness: 0.9,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofMap ? 0xd8dfd8 : 0x324536,
    map: roofMap ?? null,
    normalMap: roofNormal ?? null,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.82,
    metalness: 0.06,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: rockMap ? 0xcacdc8 : 0x676b69,
    map: rockMap ?? null,
    normalMap: rockNormal ?? null,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.92,
    metalness: 0.03,
  });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x395443, roughness: 0.8, metalness: 0.04 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffe29c,
    emissive: 0xe89c32,
    emissiveIntensity: 0.35,
    roughness: 0.22,
  });

  // Grounding contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 8.6),
    new THREE.MeshBasicMaterial({ map: contactShadowMap, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Tapered fieldstone foundation base (Extends down -0.4m below origin so corners never float on slopes!)
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.45, 4.75, 0.95, 4), stoneMat);
  plinth.rotation.y = Math.PI / 4;
  plinth.scale.set(1.06, 1, 0.9);
  plinth.position.set(0, 0.08, 0);
  root.add(plinth);

  // Inner sealed wall core (prevents light leaks between stacked round logs)
  const innerCore = new THREE.Mesh(new THREE.BoxGeometry(5.85, 2.95, 4.85), darkTimberMat);
  innerCore.position.set(0, 1.98, 0);
  root.add(innerCore);

  // Stacked interlocking horizontal round logs («сруб») with protruding notched corners!
  const logR = 0.165;
  const logRows = 10;
  const frontBackLogGeo = new THREE.CylinderGeometry(logR, logR, 6.75, 10);
  frontBackLogGeo.rotateZ(Math.PI / 2);
  const sideLogGeo = new THREE.CylinderGeometry(logR, logR, 5.75, 10);
  sideLogGeo.rotateX(Math.PI / 2);

  for (let row = 0; row < logRows; row++) {
    const yFrontBack = 0.65 + row * 0.29;
    const ySide = yFrontBack + 0.14;
    [-2.5, 2.5].forEach((zPos) => {
      const log = new THREE.Mesh(frontBackLogGeo, logMat);
      log.position.set(0, yFrontBack, zPos);
      root.add(log);
    });
    [-3.0, 3.0].forEach((xPos) => {
      const log = new THREE.Mesh(sideLogGeo, logMat);
      log.position.set(xPos, ySide, 0);
      root.add(log);
    });
  }

  // Pitched wooden gable triangles at front/back
  const gableWallShape = new THREE.Shape();
  gableWallShape.moveTo(-3.15, 0);
  gableWallShape.lineTo(3.15, 0);
  gableWallShape.lineTo(0, 2.05);
  gableWallShape.closePath();
  const gableWallGeo = new THREE.ExtrudeGeometry(gableWallShape, { depth: 5.1, bevelEnabled: false });
  gableWallGeo.translate(0, 0, -2.55);
  const gableWall = new THREE.Mesh(gableWallGeo, logMat);
  gableWall.position.set(0, 3.45, 0);
  root.add(gableWall);

  // Overhanging pitched double-slope roof slabs + round ridge log & eaves beams
  [-1, 1].forEach((side) => {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.18, 7.6), roofMat);
    slope.position.set(side * 1.92, 4.5, -0.45);
    slope.rotation.z = -side * 0.56;
    root.add(slope);

    const eaveLog = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 7.75, 8), darkTimberMat);
    eaveLog.rotation.x = Math.PI / 2;
    eaveLog.position.set(side * 3.72, 3.44, -0.45);
    root.add(eaveLog);
  });
  const ridgeLog = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 7.85, 10), darkTimberMat);
  ridgeLog.rotation.x = Math.PI / 2;
  ridgeLog.position.set(0, 5.66, -0.45);
  root.add(ridgeLog);

  // Tapered cobbled stone chimney + cap
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 2.25, 6), stoneMat);
  chimney.position.set(1.55, 5.15, 0.45);
  const chimneyCap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.14, 6), darkTimberMat);
  chimneyCap.position.set(1.55, 6.3, 0.45);
  root.add(chimney, chimneyCap);

  // Stacked split birch/pine firewood pile («поленница») neatly under right cabin eave
  const firewoodGeo = new THREE.CylinderGeometry(0.068, 0.072, 0.52, 7);
  firewoodGeo.rotateZ(Math.PI / 2);
  for (let row = 0; row < 4; row++) {
    for (let colIdx = 0; colIdx < 6; colIdx++) {
      const fLog = new THREE.Mesh(firewoodGeo, row % 2 === 0 ? logMat : darkTimberMat);
      fLog.position.set(3.48, 0.36 + row * 0.13, -1.2 + colIdx * 0.165);
      root.add(fLog);
    }
  }

  // Timber front porch deck, stairs & carved round columns facing the lake (-Z)
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.26, 1.85), darkTimberMat);
  porchDeck.position.set(0, 0.46, -3.45);
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.42), darkTimberMat);
  step1.position.set(0, 0.25, -4.5);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.42), darkTimberMat);
  step2.position.set(0, 0.08, -4.85);
  root.add(porchDeck, step1, step2);

  [-2.85, -1.15, 1.15, 2.85].forEach((px) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.0, 10), darkTimberMat);
    col.position.set(px, 2.02, -4.15);
    root.add(col);
  });
  // Porch side railings
  [-2.0, 2.0].forEach((rx) => {
    const pRail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.65, 8), darkTimberMat);
    pRail.rotation.z = Math.PI / 2;
    pRail.position.set(rx, 1.28, -4.15);
    root.add(pRail);
  });

  // Glowing mullioned windows with painted wooden shutters
  [-1.65, 1.65].forEach((wx) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.1, 0.18), darkTimberMat);
    frame.position.set(wx, 2.08, -2.64);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.9, 0.22), windowMat);
    pane.position.set(wx, 2.08, -2.64);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.94, 0.25), darkTimberMat);
    mullionV.position.set(wx, 2.08, -2.64);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.25), darkTimberMat);
    mullionH.position.set(wx, 2.16, -2.64);
    // Open angled shutters flanking each window
    [-0.78, 0.78].forEach((sx) => {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.06, 0.06), shutterMat);
      shutter.position.set(wx + sx, 2.08, -2.7);
      shutter.rotation.y = Math.sign(sx) * -0.25;
      root.add(shutter);
    });
    root.add(frame, pane, mullionV, mullionH);
  });

  // Front wooden door with arched lintel trim
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.1, 0.18), darkTimberMat);
  door.position.set(0, 1.6, -2.64);
  root.add(door);

  // Warm porch light for dusk/night atmosphere
  const porchLight = new THREE.PointLight(0xffa947, 0, 15, 1.7);
  porchLight.position.set(0, 2.85, -3.4);
  root.add(porchLight);

  enableShadows(root, true, true);
  shadow.castShadow = false;
  shadow.receiveShadow = false;

  const setNightGlow = (nightFactor: number) => {
    const g = THREE.MathUtils.clamp(nightFactor, 0, 1);
    windowMat.emissiveIntensity = 0.25 + g * 2.1;
    porchLight.intensity = g * 5.5;
  };

  return { root, setNightGlow };
}

/**
 * Builds an authentic traditional Russian weathered wooden rowboat («лодка-плоскодонка»)
 * with curved clinker planking, dark tarred lower hull, bench thwarts, metal oarlocks,
 * and wooden oars resting inside — moored gently alongside the fishing pier!
 */
export function createMooredRowboat(
  woodMap: THREE.Texture,
  woodNormal: THREE.Texture,
): THREE.Group {
  const boat = new THREE.Group();
  const hullWoodMat = new THREE.MeshStandardMaterial({
    color: 0xa28362,
    map: woodMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.84,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const tarHullMat = new THREE.MeshStandardMaterial({
    color: 0x262421,
    map: woodMap,
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const trimGreenMat = new THREE.MeshStandardMaterial({
    color: 0x324d3d,
    map: woodMap,
    roughness: 0.72,
    metalness: 0.06,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.38, metalness: 0.85 });

  // Sculpted tapered boat hull lofted from stern (-Z) to pointed bow (+Z)
  const hullLen = 3.85;
  const hullSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const profileRings: Array<[number, number]> = [
    [0.0, -0.06],
    [0.52, -0.04],
    [0.86, 0.16],
    [1.0, 0.48],
    [0.92, 0.50],
    [0.78, 0.18],
    [0.45, 0.01],
    [0.0, 0.0],
  ];

  const halfWidthAt = (t: number) => {
    // 0 = flat transom stern, 0.55 = widest beam, 1.0 = pointed upturned bow
    if (t < 0.15) return 0.56 + (t / 0.15) * 0.14;
    if (t < 0.62) return 0.70 + Math.sin(((t - 0.15) / 0.47) * Math.PI * 0.5) * 0.08;
    const bowT = (t - 0.62) / 0.38;
    return 0.78 * Math.pow(1 - bowT, 1.35) + 0.02;
  };
  const sheerRiseAt = (t: number) => Math.pow(Math.max(0, t - 0.55) / 0.45, 2) * 0.24 + (t < 0.18 ? (0.18 - t) * 0.35 : 0);

  const ringPts = profileRings.length * 2 - 1; // mirrored port <-> starboard
  for (let s = 0; s <= hullSegs; s++) {
    const t = s / hullSegs;
    const z = (t - 0.5) * hullLen;
    const hw = halfWidthAt(t);
    const sheer = sheerRiseAt(t);

    // Starboard -> Keel -> Port
    for (let r = profileRings.length - 1; r >= 0; r--) {
      const [wx, wy] = profileRings[r];
      positions.push(wx * hw, wy + sheer * (wy > 0.1 ? 1 : 0.3), z);
      uvs.push(t * 2.5, r / profileRings.length);
    }
    for (let r = 1; r < profileRings.length; r++) {
      const [wx, wy] = profileRings[r];
      positions.push(-wx * hw, wy + sheer * (wy > 0.1 ? 1 : 0.3), z);
      uvs.push(t * 2.5, r / profileRings.length);
    }
  }

  for (let s = 0; s < hullSegs; s++) {
    for (let r = 0; r < ringPts - 1; r++) {
      const a = s * ringPts + r;
      const b = (s + 1) * ringPts + r;
      const c = (s + 1) * ringPts + r + 1;
      const d = s * ringPts + r + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  hullGeo.setIndex(indices);
  hullGeo.computeVertexNormals();

  const hullMesh = new THREE.Mesh(hullGeo, hullWoodMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  boat.add(hullMesh);

  // Dark tarred waterproof keel strip + transom board cleanly fitted inside stern
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, hullLen * 0.9), tarHullMat);
  keel.position.set(0, -0.07, -0.08);
  const transom = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.46, 0.06), trimGreenMat);
  transom.position.set(0, 0.24, -hullLen * 0.49);
  boat.add(keel, transom);

  // Helper computing inner hull half-width at (z, y) so seats NEVER poke through curved planks
  const innerHalfWidthAt = (z: number, y: number): number => {
    const t = THREE.MathUtils.clamp(z / hullLen + 0.5, 0, 1);
    const hw = halfWidthAt(t);
    const frac = y <= 0.18
      ? THREE.MathUtils.lerp(0.45, 0.78, THREE.MathUtils.clamp((y - 0.01) / 0.17, 0, 1))
      : THREE.MathUtils.lerp(0.78, 0.92, THREE.MathUtils.clamp((y - 0.18) / 0.32, 0, 1));
    return hw * frac;
  };

  // Sculpted fitted bench thwarts (extruded trapezoids matching exact hull taper)
  const buildFittedBench = (zBack: number, zFront: number, y: number, thickness = 0.046) => {
    const margin = 0.025;
    const hwBack = Math.max(0.14, innerHalfWidthAt(zBack, y) - margin);
    const hwFront = Math.max(0.14, innerHalfWidthAt(zFront, y) - margin);
    const shape = new THREE.Shape();
    shape.moveTo(-hwBack, zBack);
    shape.lineTo(hwBack, zBack);
    shape.lineTo(hwFront, zFront);
    shape.lineTo(-hwFront, zFront);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, trimGreenMat);
    mesh.position.y = y + thickness;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    boat.add(mesh);

    // Subtle transverse timber support cleats under each bench
    const cleatW = Math.min(hwBack, hwFront) * 1.65;
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(cleatW, 0.036, 0.045), hullWoodMat);
    cleat.position.set(0, y - 0.016, (zBack + zFront) * 0.5);
    boat.add(cleat);
  };

  // Stern seat, wide middle rowing seat, and tapered bow thwart (100% flush inside hull!)
  buildFittedBench(-1.62, -1.28, 0.32);
  buildFittedBench(-0.26, 0.08, 0.31);
  buildFittedBench(0.84, 1.32, 0.35);

  // Curved wooden inner gunwale rails following the sheer line on both sides
  [-1, 1].forEach((side) => {
    const railPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 12; s++) {
      const t = s / 12;
      const z = (t - 0.5) * hullLen;
      const hw = halfWidthAt(t) * 0.96;
      const sheer = sheerRiseAt(t);
      railPts.push(new THREE.Vector3(side * hw, 0.495 + sheer, z));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const railGeo = new THREE.TubeGeometry(railCurve, 20, 0.026, 6, false);
    const railMesh = new THREE.Mesh(railGeo, trimGreenMat);
    railMesh.castShadow = true;
    boat.add(railMesh);
  });

  // Slatted wooden floorboards («слани») along the bilge bottom with raised frame ribs
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 2.38), hullWoodMat);
    slat.position.set(i * 0.142, 0.068, -0.1);
    slat.receiveShadow = true;
    boat.add(slat);
  }
  [-1.0, -0.45, 0.1, 0.65].forEach((rz) => {
    const ribW = innerHalfWidthAt(rz, 0.07) * 1.72;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(ribW, 0.04, 0.045), tarHullMat);
    rib.position.set(0, 0.042, rz);
    boat.add(rib);
  });

  // Painted gunwale rub-rail trim + brass oarlocks + pair of weathered wooden oars resting inside
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb69148, roughness: 0.3, metalness: 0.85 });
  [-1, 1].forEach((side) => {
    const oarlock = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 6, 10, Math.PI * 1.4), brassMat);
    oarlock.rotation.z = Math.PI * 0.8;
    oarlock.position.set(side * 0.72, 0.54, 0.12);
    boat.add(oarlock);

    const oar = new THREE.Group();
    oar.position.set(side * 0.28, 0.39, -0.15);
    oar.rotation.y = side * 0.09;
    oar.rotation.x = 0.03;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 2.15, 8), hullWoodMat);
    shaft.rotation.x = Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.018, 0.54), trimGreenMat);
    blade.position.set(0, 0, -1.05);
    oar.add(shaft, blade);
    boat.add(oar);
  });

  // Compact Russian 2-stroke outboard motor («Ветерок») clamped to stern transom
  const motor = new THREE.Group();
  motor.position.set(0, 0.45, -hullLen * 0.5 - 0.04);
  const motorPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c566b,
    roughness: 0.32,
    metalness: 0.42,
    clearcoat: 0.8,
  });
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.16), ironMat);
  clamp.position.set(0, -0.02, 0.02);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.58, 0.13), ironMat);
  leg.position.set(0, -0.28, -0.08);
  const cavPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.24), ironMat);
  cavPlate.position.set(0, -0.45, -0.1);
  const gearPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.16, 4, 8), ironMat);
  gearPod.rotation.x = Math.PI / 2;
  gearPod.position.set(0, -0.54, -0.09);
  const cowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.18, 6, 12), motorPaintMat);
  cowl.rotation.x = Math.PI / 2;
  cowl.scale.set(0.95, 1.0, 1.15);
  cowl.position.set(0, 0.2, -0.08);
  const cowlCap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.08, 12), ironMat);
  cowlCap.position.set(0, 0.34, -0.08);
  const tillerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.48, 8), ironMat);
  tillerArm.rotation.x = Math.PI / 2 - 0.35;
  tillerArm.position.set(-0.08, 0.24, 0.2);
  // 3-blade propeller behind gear pod
  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI * 2;
    const propBlade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.012), brassMat);
    propBlade.position.set(Math.cos(ba) * 0.055, -0.54 + Math.sin(ba) * 0.055, -0.2);
    propBlade.rotation.z = ba - Math.PI / 2;
    propBlade.rotation.y = 0.35;
    motor.add(propBlade);
  }
  motor.add(clamp, leg, cavPlate, gearPod, cowl, cowlCap, tillerArm);
  boat.add(motor);

  // Mooring iron bow ring
  const bowRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 6, 12), ironMat);
  bowRing.position.set(0, 0.62, hullLen * 0.48);
  boat.add(bowRing);

  enableShadows(boat, true, true);
  return boat;
}

/**
 * Shoreline NPC Fisherman holding a 3.2m rod cast out over the water with line, bobber & bucket.
 */
export function createNpcAnglerRig(
  textures: TextureBundle,
  jacketHex = 0x3b5842,
  capHex = 0x8f552d,
  phaseOffset = 0,
): NpcAnglerRig {
  const root = new THREE.Group();
  const aTex = createAnglerTextures(12 + Math.round(phaseOffset * 5));

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 1.16),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.018;
  root.add(shadowDisc);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a684,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xf0c2a8),
  });
  const faceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: aTex.faceMap,
    roughness: 0.6,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: phaseOffset > 3 ? 0x5c5347 : 0x3b3127,
    roughness: 0.88,
  });
  const jacketMat = new THREE.MeshPhysicalMaterial({
    color: jacketHex,
    normalMap: aTex.jacketNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.82,
    metalness: 0.02,
    sheen: 0.38,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xbac8b0),
  });
  const vestMat = new THREE.MeshPhysicalMaterial({
    color: 0x6f654e,
    normalMap: aTex.vestNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.28,
    sheenRoughness: 0.8,
  });
  const trouserMat = new THREE.MeshPhysicalMaterial({
    color: 0x343f37,
    normalMap: aTex.pantsNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.88,
    metalness: 0.01,
    sheen: 0.24,
    sheenRoughness: 0.82,
  });
  const bootMat = new THREE.MeshPhysicalMaterial({
    color: 0x222623,
    normalMap: aTex.bootNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.56,
    metalness: 0.04,
    clearcoat: 0.2,
    clearcoatRoughness: 0.5,
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x141614, roughness: 0.94 });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x4b3523,
    normalMap: aTex.leatherNormal,
    roughness: 0.52,
    metalness: 0.05,
  });
  const capMat = new THREE.MeshPhysicalMaterial({
    color: capHex,
    normalMap: aTex.jacketNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.82,
    sheen: 0.3,
    sheenRoughness: 0.78,
  });
  const blankMat = new THREE.MeshStandardMaterial({ color: 0x273223, roughness: 0.36, metalness: 0.32 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a14a, roughness: 0.28, metalness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xbac6cc, roughness: 0.24, metalness: 0.9 });

  // Shared sculpted limb geometries matching the player angler's realistic silhouette
  const thighGeo = createSculptedLoft(
    [
      { y: -0.42, rx: 0.076, rz: 0.08, backScale: 1.04, wrinkleAmp: 0.025, wrinkleFreq: 5, wrinklePhase: 0.5 },
      { y: -0.25, rx: 0.094, rz: 0.1, frontScale: 1.06, backScale: 1.1 },
      { y: -0.06, rx: 0.108, rz: 0.114, backScale: 1.14, power: 2.15 },
      { y: 0.08, rx: 0.085, rz: 0.09, power: 2.1 },
    ],
    { radialSegments: 16 },
  );
  const calfGeo = createSculptedLoft(
    [
      { y: -0.355, cz: -0.008, rx: 0.058, rz: 0.064, backScale: 1.05 },
      { y: -0.22, cz: -0.012, rx: 0.068, rz: 0.077, backScale: 1.18 },
      { y: -0.12, cz: -0.015, rx: 0.079, rz: 0.087, backScale: 1.22 },
      { y: 0.015, cz: -0.006, rx: 0.084, rz: 0.088, power: 2.1 },
    ],
    { radialSegments: 16 },
  );
  const bootFootGeo = createSculptedBootFoot();
  const bootSoleGeo = createBootSoleGeometry();

  const makeNpcLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.114, 0.88, 0);
    const thigh = new THREE.Mesh(thighGeo, trouserMat);
    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0.006);
    const calf = new THREE.Mesh(calfGeo, bootMat);
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.355, -0.008);
    const foot = new THREE.Mesh(bootFootGeo, bootMat);
    const sole = new THREE.Mesh(bootSoleGeo, soleMat);
    ankle.add(foot, sole);
    knee.add(calf, ankle);
    hip.add(thigh, knee);
    return { hip, knee, ankle };
  };
  const leftNpcLeg = makeNpcLeg(-1);
  const rightNpcLeg = makeNpcLeg(1);
  const leftLegPivot = leftNpcLeg.hip;
  const rightLegPivot = rightNpcLeg.hip;
  const leftNpcKnee = leftNpcLeg.knee;
  const rightNpcKnee = rightNpcLeg.knee;
  const leftNpcAnkle = leftNpcLeg.ankle;
  const rightNpcAnkle = rightNpcLeg.ankle;
  root.add(leftLegPivot, rightLegPivot);

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.88, 0);
  root.add(pelvisGroup);

  const pelvisMesh = new THREE.Mesh(
    createSculptedLoft(
      [
        { y: -0.075, rx: 0.16, rz: 0.116, backScale: 1.18, power: 2.2 },
        { y: 0.01, rx: 0.2, rz: 0.13, backScale: 1.2, power: 2.3 },
        { y: 0.12, rx: 0.184, rz: 0.122, power: 2.25 },
      ],
      { radialSegments: 18 },
    ),
    trouserMat,
  );
  pelvisGroup.add(pelvisMesh);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.02, 0);
  pelvisGroup.add(torsoGroup);

  // Sculpted outdoor parka torso with waist gather, chest volume, broad shoulders & collar slope
  const torsoMesh = new THREE.Mesh(
    createSculptedLoft(
      [
        { y: 0.0, rx: 0.222, rz: 0.142, backScale: 1.2, power: 2.32, wrinkleAmp: 0.022, wrinkleFreq: 6 },
        { y: 0.14, rx: 0.194, rz: 0.132, backScale: 1.08, power: 2.25, wrinkleAmp: 0.02, wrinkleFreq: 6 },
        { y: 0.29, rx: 0.21, rz: 0.14, frontScale: 1.05, backScale: 1.08, power: 2.3 },
        { y: 0.44, rx: 0.236, rz: 0.15, frontScale: 1.08, backScale: 1.12, power: 2.4 },
        { y: 0.545, rx: 0.24, rz: 0.14, frontScale: 1.02, backScale: 1.1, power: 2.5 },
        { y: 0.625, rx: 0.168, rz: 0.114, backScale: 1.08, power: 2.2 },
        { y: 0.67, rx: 0.098, rz: 0.09, power: 2.0 },
      ],
      { radialSegments: 22 },
    ),
    jacketMat,
  );
  torsoGroup.add(torsoMesh);

  // Leather belt + brass buckle + utility vest flaps
  const belt = new THREE.Mesh(
    createSculptedLoft(
      [
        { y: 0.085, rx: 0.218, rz: 0.14, backScale: 1.14, power: 2.3 },
        { y: 0.128, rx: 0.21, rz: 0.137, backScale: 1.12, power: 2.3 },
      ],
      { radialSegments: 18 },
    ),
    leatherMat,
  );
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.04, 0.014), brassMat);
  buckle.position.set(0, 0.106, 0.142);
  torsoGroup.add(belt, buckle);

  [-1, 1].forEach((side) => {
    const vestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.34, 0.048), vestMat);
    vestPanel.position.set(side * 0.105, 0.33, 0.132);
    vestPanel.rotation.y = side * -0.18;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.092, 0.024), leatherMat);
    pocket.position.set(side * 0.112, 0.24, 0.156);
    pocket.rotation.y = side * -0.18;
    torsoGroup.add(vestPanel, pocket);
  });
  // High folded parka collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.024, 8, 18), jacketMat);
  collar.rotation.x = Math.PI / 2 - 0.12;
  collar.position.set(0, 0.635, -0.004);
  torsoGroup.add(collar);

  // Small weathered canvas daypack on back
  const daypack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.12), vestMat);
  daypack.position.set(0, 0.34, -0.185);
  torsoGroup.add(daypack);

  // Sculpted neck, detailed head with face texture, hair tufts, ears, peaked cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.64, 0.01);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 12), skinMat);
  neck.position.set(0, 0.035, -0.005);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.112, 18, 16), faceMat);
  head.scale.set(0.9, 1.08, 0.98);
  head.position.set(0, 0.155, 0.004);
  head.rotation.y = -Math.PI / 2;
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.108, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68),
    hairMat,
  );
  hairBack.scale.set(0.92, 1.04, 0.96);
  hairBack.position.set(0, 0.165, -0.016);
  hairBack.rotation.x = -0.35;
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skinMat);
    ear.scale.set(0.55, 1.15, 0.78);
    ear.position.set(side * 0.098, 0.155, -0.008);
    headGroup.add(ear);
  });
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.118, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capMat,
  );
  capCrown.scale.set(0.95, 0.92, 1.04);
  capCrown.position.set(0, 0.186, -0.002);
  const brimShape = new THREE.Shape();
  brimShape.moveTo(-0.088, 0);
  brimShape.quadraticCurveTo(0, 0.105, 0.088, 0);
  brimShape.quadraticCurveTo(0, 0.02, -0.088, 0);
  const brimGeo = new THREE.ExtrudeGeometry(brimShape, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 });
  brimGeo.rotateX(Math.PI / 2);
  const brim = new THREE.Mesh(brimGeo, capMat);
  brim.position.set(0, 0.194, 0.088);
  brim.rotation.x = 0.1;
  headGroup.add(neck, head, hairBack, capCrown, brim);
  torsoGroup.add(headGroup);

  // Articulated upper arms, elbows, forearms & hands
  const upperArmGeo = createSculptedLoft(
    [
      { y: -0.27, rx: 0.048, rz: 0.05 },
      { y: -0.14, rx: 0.056, rz: 0.06 },
      { y: 0.0, rx: 0.064, rz: 0.066 },
      { y: 0.045, rx: 0.046, rz: 0.048 },
    ],
    { radialSegments: 12 },
  );
  const forearmGeo = createSculptedLoft(
    [
      { y: -0.24, rx: 0.036, rz: 0.038 },
      { y: -0.11, rx: 0.046, rz: 0.048 },
      { y: 0.01, rx: 0.05, rz: 0.052 },
    ],
    { radialSegments: 12 },
  );
  const buildNpcArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.248, 0.515, 0.0);
    const upper = new THREE.Mesh(upperArmGeo, jacketMat);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.265, 0);
    const forearm = new THREE.Mesh(forearmGeo, jacketMat);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.043, 0.03, 10), leatherMat);
    cuff.position.set(0, -0.23, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.72);
    hand.position.set(0, -0.27, 0.008);
    elbow.add(forearm, cuff, hand);
    shoulder.add(upper, elbow);
    return { shoulder, elbow };
  };
  const rightNpcArm = buildNpcArm(1);
  const leftNpcArm = buildNpcArm(-1);
  const rightArm = rightNpcArm.shoulder;
  const leftArm = leftNpcArm.shoulder;
  const rightElbow = rightNpcArm.elbow;
  const leftElbow = leftNpcArm.elbow;
  torsoGroup.add(rightArm, leftArm);

  // Detailed 3.3m fishing rod with cork handle, spinning reel & brass guides
  const rodAnchor = new THREE.Group();
  rodAnchor.position.set(0.18, 0.26, 0.28);
  rodAnchor.rotation.x = -0.34;
  const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.017, 3.35, 8), blankMat);
  rodShaft.rotation.x = Math.PI / 2;
  rodShaft.position.set(0, 0, 1.65);
  const corkGrip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.46, 10),
    new THREE.MeshStandardMaterial({ color: 0xb9925a, roughness: 0.85 }),
  );
  corkGrip.rotation.x = Math.PI / 2;
  corkGrip.position.set(0, 0, 0.14);
  const reelSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 8), steelMat);
  reelSeat.rotation.x = Math.PI / 2;
  reelSeat.position.set(0, 0, 0.25);
  const reelSpool = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.052, 12), brassMat);
  reelSpool.rotation.z = Math.PI / 2;
  reelSpool.position.set(0, -0.068, 0.28);
  const reelCrank = new THREE.Group();
  reelCrank.position.set(-0.045, -0.068, 0.28);
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.055, 0.01), steelMat);
  crankArm.position.y = 0.025;
  reelCrank.add(crankArm);
  rodAnchor.add(rodShaft, corkGrip, reelSeat, reelSpool, reelCrank);
  torsoGroup.add(rodAnchor);

  const rodTipMarker = new THREE.Object3D();
  rodTipMarker.position.set(0, 0, 3.32);
  rodAnchor.add(rodTipMarker);

  // Tapered tackle bucket with handle resting on the bank
  const bucket = new THREE.Group();
  bucket.position.set(-0.62, 0.0, 0.15);
  const bucketBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.135, 0.31, 14),
    new THREE.MeshStandardMaterial({ color: 0x3b6e57, roughness: 0.62 }),
  );
  bucketBody.position.y = 0.155;
  const bucketRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.175, 0.012, 6, 16),
    new THREE.MeshStandardMaterial({ color: 0x264436, roughness: 0.5 }),
  );
  bucketRim.rotation.x = Math.PI / 2;
  bucketRim.position.y = 0.31;
  bucket.add(bucketBody, bucketRim);
  root.add(bucket);

  // Floating bobber + line out in front of the NPC (+Z local)
  const bobberWorldOffset = new THREE.Vector3(0, 0.06, 9.5);
  const bobber = new THREE.Group();
  const bBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe33a27, roughness: 0.25 }),
  );
  const bTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.014, 0.22, 6),
    new THREE.MeshStandardMaterial({ color: 0xffd242, emissive: 0x4a3400, roughness: 0.28 }),
  );
  bTip.position.y = 0.12;
  bobber.add(bBody, bTip);
  bobber.position.copy(bobberWorldOffset);
  root.add(bobber);

  const linePositions = new Float32Array(2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const line = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({ color: 0xd9e8dc, transparent: true, opacity: 0.55 }),
  );
  line.frustumCulled = false;
  root.add(line);

  // Sculpted caught fish prop held briefly when NPC lands a fish
  const heldFish = new THREE.Group();
  const hfBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x8fb5a3, roughness: 0.26, metalness: 0.32 }),
  );
  hfBody.scale.set(0.45, 0.85, 2.2);
  const hfTail = new THREE.Mesh(
    new THREE.ConeGeometry(0.065, 0.11, 4),
    new THREE.MeshStandardMaterial({ color: 0x6f8f7e, roughness: 0.4 }),
  );
  hfTail.rotation.x = Math.PI / 2;
  hfTail.position.z = -0.19;
  heldFish.add(hfBody, hfTail);
  heldFish.position.set(0.06, 0.32, 0.54);
  heldFish.visible = false;
  torsoGroup.add(heldFish);

  enableShadows(root, true, true);
  shadowDisc.castShadow = false;
  shadowDisc.receiveShadow = false;
  line.castShadow = false;

  const tmpTip = new THREE.Vector3();
  const basePos = new THREE.Vector3();
  let basePosCaptured = false;
  let baseRotY = 0;
  let currentYaw = 0;
  let talkTarget: THREE.Vector3 | null = null;

  const setTalkingTarget = (playerPos: THREE.Vector3 | null) => {
    if (playerPos) {
      if (!talkTarget) talkTarget = playerPos.clone();
      else talkTarget.copy(playerPos);
    } else {
      talkTarget = null;
    }
  };

  // Living angler physics: breathing, weight shifting, knee flexion, articulated reeling & head gaze
  const update = (elapsed: number, waterSurfaceY: number) => {
    if (!basePosCaptured) {
      basePos.copy(root.position);
      baseRotY = root.rotation.y;
      currentYaw = baseRotY;
      basePosCaptured = true;
    }

    const t = elapsed + phaseOffset;
    const cycle = ((t % 28) + 28) % 28;
    const isTalking = talkTarget !== null;
    const isReeling = !isTalking && cycle >= 10 && cycle < 13;
    const isLifting = !isTalking && cycle >= 13 && cycle < 16;
    const isWalking = !isTalking && cycle >= 16 && cycle < 20;
    const isCasting = !isTalking && cycle >= 20 && cycle < 22;

    const breathe = Math.sin(t * 1.75);
    const weightShift = Math.sin(t * 0.42);

    if (isTalking && talkTarget) {
      const dx = talkTarget.x - root.position.x;
      const dz = talkTarget.z - root.position.z;
      const faceYaw = Math.atan2(dx, dz);
      let dYaw = faceYaw - currentYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      currentYaw += dYaw * 0.14;
      root.rotation.y = currentYaw;

      leftLegPivot.rotation.x *= 0.85;
      rightLegPivot.rotation.x *= 0.85;
      leftNpcKnee.rotation.x = 0.06;
      rightNpcKnee.rotation.x = 0.06;
      leftNpcAnkle.rotation.x = -0.04;
      rightNpcAnkle.rotation.x = -0.04;
      pelvisGroup.position.y = 0.88 + breathe * 0.008;
      pelvisGroup.position.x = weightShift * 0.02;
      torsoGroup.rotation.x = 0.04 + breathe * 0.015;
      torsoGroup.rotation.y = Math.sin(t * 1.4) * 0.07;
      torsoGroup.rotation.z = -weightShift * 0.03;
      leftArm.rotation.x = -0.34 + Math.sin(t * 3.6) * 0.12;
      leftElbow.rotation.x = -0.65 - Math.sin(t * 3.6) * 0.1;
      rightArm.rotation.x = -0.28 + Math.cos(t * 2.4) * 0.06;
      rightElbow.rotation.x = -0.78;
      headGroup.rotation.y = Math.sin(t * 1.5) * 0.09;
      headGroup.rotation.x = breathe * 0.025;
      rodAnchor.rotation.x = -0.66;
      bobber.visible = false;
      line.visible = false;
      heldFish.visible = false;
      bucket.visible = true;
      return;
    }

    // Gentle shoreline stroll offset
    const strollOffset = Math.sin(t * 0.14) * 1.85;
    const walkingSpeed = isWalking ? Math.cos(t * 0.14) : 0;
    const rightX = Math.cos(baseRotY);
    const rightZ = -Math.sin(baseRotY);
    root.position.x = basePos.x + rightX * strollOffset;
    root.position.z = basePos.z + rightZ * strollOffset;

    if (isWalking) {
      const phase = t * 5.2;
      const stride = Math.sin(phase) * 0.34;
      leftLegPivot.rotation.x = stride;
      rightLegPivot.rotation.x = -stride;
      leftNpcKnee.rotation.x = Math.max(0.04, Math.sin(phase + 0.85)) * 0.56;
      rightNpcKnee.rotation.x = Math.max(0.04, Math.sin(phase + Math.PI + 0.85)) * 0.56;
      leftNpcAnkle.rotation.x = -stride * 0.32;
      rightNpcAnkle.rotation.x = stride * 0.32;
      pelvisGroup.position.y = 0.88 + Math.abs(Math.sin(phase)) * 0.028;
      pelvisGroup.position.x = Math.sin(phase) * 0.018;
      torsoGroup.rotation.y = -Math.sin(phase) * 0.12;
      torsoGroup.rotation.z = -Math.sin(phase) * 0.04;
      leftArm.rotation.x = stride * 0.55;
      leftElbow.rotation.x = -0.22 - Math.abs(stride) * 0.3;
      rightArm.rotation.x = -0.45 - stride * 0.12;
      rightElbow.rotation.x = -0.78;
      const targetYaw = baseRotY + walkingSpeed * 0.35;
      currentYaw += (targetYaw - currentYaw) * 0.12;
      root.rotation.y = currentYaw;
      rodAnchor.rotation.x = -0.58;
      bobber.visible = false;
      line.visible = false;
      heldFish.visible = false;
      bucket.visible = false;
    } else {
      leftLegPivot.rotation.x *= 0.86;
      rightLegPivot.rotation.x *= 0.86;
      leftNpcKnee.rotation.x = 0.05 + Math.max(0, weightShift) * 0.04;
      rightNpcKnee.rotation.x = 0.05 + Math.max(0, -weightShift) * 0.04;
      leftNpcAnkle.rotation.x = -0.02;
      rightNpcAnkle.rotation.x = -0.02;
      pelvisGroup.position.x = weightShift * 0.026;
      pelvisGroup.position.y = 0.88 + breathe * 0.009 - Math.abs(weightShift) * 0.008;
      const targetYaw = baseRotY + Math.sin(t * 0.22) * 0.11;
      currentYaw += (targetYaw - currentYaw) * 0.1;
      root.rotation.y = currentYaw;
      torsoGroup.rotation.y = Math.sin(t * 0.44) * 0.11;
      torsoGroup.rotation.z = -weightShift * 0.032;
      bucket.visible = true;
    }

    if (isCasting) {
      const castT = (cycle - 20) / 2;
      const whip = castT < 0.42 ? -0.98 - Math.sin(castT * 3) * 0.1 : -0.98 + (castT - 0.42) * 1.3;
      rodAnchor.rotation.x = whip;
      torsoGroup.rotation.x = castT < 0.42 ? -0.16 : 0.14;
      rightArm.rotation.x = castT < 0.42 ? -1.15 : -0.45;
      rightElbow.rotation.x = castT < 0.42 ? -0.95 : -0.42;
      leftArm.rotation.x = -0.42;
      leftElbow.rotation.x = -0.6;
      bobber.visible = castT > 0.65;
      line.visible = bobber.visible;
      heldFish.visible = false;
    } else if (isReeling) {
      torsoGroup.rotation.x = -0.05 + Math.sin(t * 7.5) * 0.035;
      rodAnchor.rotation.x = -0.56 + Math.sin(t * 9.5) * 0.075;
      rightArm.rotation.x = -0.52;
      rightElbow.rotation.x = -0.78;
      leftArm.rotation.x = -0.58 + Math.sin(t * 10.5) * 0.1;
      leftElbow.rotation.x = -0.95 + Math.cos(t * 10.5) * 0.16;
      reelCrank.rotation.x = t * 11.0;
      bobber.visible = true;
      line.visible = true;
      heldFish.visible = false;
    } else if (isLifting) {
      torsoGroup.rotation.x = -0.08 + breathe * 0.02;
      rodAnchor.rotation.x = -0.88;
      rightArm.rotation.x = -0.72;
      rightElbow.rotation.x = -0.62;
      leftArm.rotation.x = -0.62;
      leftElbow.rotation.x = -0.78;
      heldFish.visible = true;
      heldFish.rotation.y = Math.sin(t * 8.0) * 0.28;
      bobber.visible = false;
      line.visible = false;
    } else if (!isWalking) {
      const nibble = Math.sin(t * 0.42) > 0.86 ? Math.sin(t * 14) * 0.065 : 0;
      torsoGroup.rotation.x = 0.035 + breathe * 0.018;
      headGroup.rotation.y = Math.sin(t * 0.52) * 0.3;
      headGroup.rotation.x = Math.sin(t * 0.38) * 0.05 + breathe * 0.015;
      rightArm.rotation.x = -0.48 + breathe * 0.025;
      rightElbow.rotation.x = -0.84;
      leftArm.rotation.x = -0.46 - weightShift * 0.03;
      leftElbow.rotation.x = -0.78;
      rodAnchor.rotation.x = -0.34 + breathe * 0.018 + nibble * 0.45;
      bobber.visible = true;
      line.visible = true;
      heldFish.visible = false;
    }

    const localWaterY = waterSurfaceY - root.position.y;
    const retrieveDist = isReeling ? 9.4 - ((cycle - 10) / 3) * 5.2 : 9.4;
    const nibbleBob = !isWalking && !isReeling && !isLifting && Math.sin(t * 0.42) > 0.86 ? Math.sin(t * 14) * 0.055 : 0;
    bobber.position.set(
      Math.sin(t * 0.7) * 0.28,
      localWaterY + Math.sin(t * 2.4) * 0.03 + nibbleBob,
      retrieveDist,
    );

    if (line.visible) {
      root.updateMatrixWorld(true);
      rodTipMarker.getWorldPosition(tmpTip);
      root.worldToLocal(tmpTip);
      linePositions[0] = tmpTip.x;
      linePositions[1] = tmpTip.y;
      linePositions[2] = tmpTip.z;
      linePositions[3] = bobber.position.x;
      linePositions[4] = bobber.position.y + 0.04;
      linePositions[5] = bobber.position.z;
      lineGeo.attributes.position.needsUpdate = true;
    }
  };

  return { root, bobberWorldOffset, update, setTalkingTarget };
}

/**
 * High-contrast 3D Road Hazard Signpost & Red-White Striped Barrier Pole
 * marking impassable mud, deep swamp, or flooded water crossings.
 */
export function createRoadHazardSign(kind: 'mud' | 'swamp' | 'ice_water' | 'barrier'): THREE.Group {
  const g = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4045, roughness: 0.6, metalness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xd93829,
    emissive: 0x360804,
    roughness: 0.42,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f2,
    emissive: 0x202220,
    roughness: 0.42,
  });
  const warnMat = new THREE.MeshStandardMaterial({
    color: kind === 'ice_water' ? 0x3aa3d8 : kind === 'swamp' ? 0xe0522b : 0xf0a828,
    emissive: kind === 'ice_water' ? 0x0c2b3b : 0x3d1c08,
    roughness: 0.38,
  });

  // Striped red/white barrier bollard
  const bollardHeight = kind === 'barrier' ? 1.35 : 1.75;
  for (let s = 0; s < 4; s++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.115, bollardHeight / 4, 10),
      s % 2 === 0 ? redMat : whiteMat,
    );
    seg.position.y = (s + 0.5) * (bollardHeight / 4);
    seg.castShadow = true;
    g.add(seg);
  }

  // Tilted Warning Diamond Signboard on top
  if (kind !== 'barrier') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.3, 8), postMat);
    post.position.y = bollardHeight + 0.55;
    g.add(post);

    const diamond = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.82, 0.06), warnMat);
    diamond.rotation.z = Math.PI / 4;
    diamond.position.y = bollardHeight + 1.25;
    diamond.castShadow = true;
    g.add(diamond);

    const innerBorder = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.072), whiteMat);
    innerBorder.rotation.z = Math.PI / 4;
    innerBorder.position.y = bollardHeight + 1.25;
    g.add(innerBorder);

    const bangBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.085), redMat);
    bangBar.position.y = bollardHeight + 1.31;
    const bangDot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.085), redMat);
    bangDot.position.y = bollardHeight + 1.05;
    g.add(bangBar, bangDot);
  }

  return g;
}

/**
 * Builds an anatomically sculpted multi-part 3D underwater fish for spearfishing
 * (curved beveled body, belly shading, gill plates, glossy eyes with iris,
 * translucent dorsal/pelvic/anal/pectoral fins, and a pivoted forked tail fin).
 */
export function createDetailedUnderwaterFishGroup(spec: {
  color: number | string;
  bellyColor: number | string;
  finColor?: number | string;
  sizeScale?: number;
  elongation?: number;
  bodyShape?: 'fusiform' | 'deep' | 'elongated' | 'catfish' | 'perch' | 'sturgeon' | string;
  pattern?: 'scales' | 'stripes' | 'spots' | 'marbled' | 'plates' | 'plain' | string;
  hasBarbels?: boolean;
  hasAdiposeFin?: boolean;
  predator?: boolean;
}): THREE.Group {
  const fish = new THREE.Group();
  const shapeType = spec.bodyShape ?? 'fusiform';
  const stretch =
    spec.elongation ??
    (shapeType === 'sturgeon'
      ? 1.48
      : shapeType === 'elongated'
        ? 1.38
        : shapeType === 'catfish'
          ? 1.34
          : shapeType === 'deep'
            ? 0.84
            : shapeType === 'perch'
              ? 0.94
              : 1.04);
  const heightMult =
    shapeType === 'deep'
      ? 1.42
      : shapeType === 'perch'
        ? 1.18
        : shapeType === 'elongated'
          ? 0.78
          : shapeType === 'sturgeon'
            ? 0.72
            : shapeType === 'catfish'
              ? 0.82
              : 1.0;
  const widthMult =
    shapeType === 'catfish'
      ? 1.38
      : shapeType === 'sturgeon'
        ? 1.14
        : shapeType === 'deep'
          ? 0.74
          : 1.0;

  const baseColor = new THREE.Color(spec.color);
  const bellyColorObj = new THREE.Color(spec.bellyColor);
  const finColor = spec.finColor
    ? new THREE.Color(spec.finColor)
    : baseColor.clone().lerp(bellyColorObj, 0.36);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.24,
    metalness: 0.36,
  });
  const backStripeMat = new THREE.MeshStandardMaterial({
    color: baseColor.clone().multiplyScalar(0.55),
    roughness: 0.34,
    metalness: 0.2,
  });
  const markDarkMat = new THREE.MeshStandardMaterial({
    color: baseColor.clone().multiplyScalar(0.32),
    roughness: 0.42,
    metalness: 0.1,
  });
  const markLightMat = new THREE.MeshStandardMaterial({
    color: bellyColorObj.clone().lerp(new THREE.Color(0xf4e8c0), 0.35),
    roughness: 0.35,
    metalness: 0.2,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: bellyColorObj,
    roughness: 0.32,
    metalness: 0.22,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: finColor,
    roughness: 0.44,
    metalness: 0.08,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: shapeType === 'perch' || spec.predator ? 0xffcc4d : 0xe8e0ba,
    roughness: 0.16,
    metalness: 0.22,
  });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0a0d0f, roughness: 0.06, metalness: 0.35 });

  // Sculpted side profile along local Z (nose = -Z, tail base = +Z), tailored per bodyShape
  const bodyShape = new THREE.Shape();
  const halfLen = 0.43 * stretch;
  if (shapeType === 'sturgeon') {
    bodyShape.moveTo(halfLen + 0.13, -0.02); // long pointed rostrum snout
    bodyShape.quadraticCurveTo(halfLen * 0.68, 0.06, 0.04, 0.17 * heightMult);
    bodyShape.quadraticCurveTo(-halfLen * 0.62, 0.14 * heightMult, -halfLen, 0.055);
    bodyShape.lineTo(-halfLen, -0.045);
    bodyShape.quadraticCurveTo(-halfLen * 0.45, -0.11 * heightMult, 0.1, -0.13 * heightMult);
    bodyShape.quadraticCurveTo(halfLen * 0.62, -0.09, halfLen + 0.13, -0.02);
  } else if (shapeType === 'catfish') {
    bodyShape.moveTo(halfLen, -0.01); // wide flat spade head
    bodyShape.quadraticCurveTo(halfLen * 0.72, 0.13 * heightMult, 0.16 * stretch, 0.19 * heightMult);
    bodyShape.quadraticCurveTo(-halfLen * 0.52, 0.14 * heightMult, -halfLen, 0.05);
    bodyShape.lineTo(-halfLen, -0.06);
    bodyShape.quadraticCurveTo(-halfLen * 0.32, -0.17 * heightMult, 0.18 * stretch, -0.19 * heightMult);
    bodyShape.quadraticCurveTo(halfLen * 0.72, -0.14 * heightMult, halfLen, -0.01);
  } else if (shapeType === 'deep') {
    bodyShape.moveTo(halfLen, 0.0); // small mouth into tall humped rhomboid back
    bodyShape.quadraticCurveTo(halfLen * 0.55, 0.24 * heightMult, -0.02, 0.27 * heightMult);
    bodyShape.quadraticCurveTo(-halfLen * 0.58, 0.22 * heightMult, -halfLen, 0.06);
    bodyShape.lineTo(-halfLen, -0.055);
    bodyShape.quadraticCurveTo(-halfLen * 0.52, -0.22 * heightMult, 0.05, -0.23 * heightMult);
    bodyShape.quadraticCurveTo(halfLen * 0.62, -0.18 * heightMult, halfLen, 0.0);
  } else if (shapeType === 'elongated') {
    bodyShape.moveTo(halfLen + 0.05, -0.01); // duck-bill pike/zander jaw
    bodyShape.lineTo(halfLen * 0.58, 0.095 * heightMult);
    bodyShape.quadraticCurveTo(0.05, 0.175 * heightMult, -halfLen * 0.58, 0.145 * heightMult);
    bodyShape.lineTo(-halfLen, 0.065);
    bodyShape.lineTo(-halfLen, -0.055);
    bodyShape.quadraticCurveTo(-halfLen * 0.52, -0.145 * heightMult, 0.1, -0.155 * heightMult);
    bodyShape.quadraticCurveTo(halfLen * 0.65, -0.125 * heightMult, halfLen + 0.05, -0.01);
  } else {
    bodyShape.moveTo(halfLen, 0.02);
    bodyShape.quadraticCurveTo(halfLen * 0.66, 0.17 * heightMult, 0.02, 0.215 * heightMult);
    bodyShape.quadraticCurveTo(-halfLen * 0.58, 0.175 * heightMult, -halfLen, 0.06);
    bodyShape.lineTo(-halfLen, -0.05);
    bodyShape.quadraticCurveTo(-halfLen * 0.54, -0.17 * heightMult, 0.04, -0.195 * heightMult);
    bodyShape.quadraticCurveTo(halfLen * 0.65, -0.15 * heightMult, halfLen, 0.02);
  }

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.065 * widthMult,
    bevelEnabled: true,
    bevelThickness: 0.055 * widthMult,
    bevelSize: 0.024,
    bevelSegments: 4,
    curveSegments: 16,
  });
  bodyGeo.translate(0, 0, -0.0325 * widthMult);
  bodyGeo.rotateY(Math.PI / 2); // Align fish nose toward -Z
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  fish.add(bodyMesh);

  // Dorsal crest shading strip & bright belly counter-shading
  const dorsalBack = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), backStripeMat);
  dorsalBack.scale.set(0.56 * widthMult, 0.48 * heightMult, 3.25 * stretch);
  dorsalBack.position.set(0, 0.13 * heightMult, -0.02);
  fish.add(dorsalBack);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), bellyMat);
  belly.scale.set(0.6 * widthMult, 0.45 * heightMult, 2.85 * stretch);
  belly.position.set(0, -0.11 * heightMult, -0.04);
  fish.add(belly);

  const flankX = 0.072 * widthMult;

  // Species-specific surface markings so fish read immediately underwater
  if (spec.pattern === 'stripes' || shapeType === 'perch') {
    for (let s = 0; s < 5; s++) {
      const zPos = (-0.22 + s * 0.115) * stretch;
      const stripeH = (0.19 - Math.abs(s - 2) * 0.022) * heightMult;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, stripeH, 0.038 * stretch),
        markDarkMat,
      );
      stripe.position.set(flankX + 0.01, 0.04 * heightMult, zPos);
      stripe.rotation.x = 0.14;
      const stripeL = stripe.clone();
      stripeL.position.x = -(flankX + 0.01);
      fish.add(stripe, stripeL);
    }
  } else if (spec.pattern === 'spots' || spec.pattern === 'marbled' || shapeType === 'elongated') {
    const spotCount = 6;
    for (let s = 0; s < spotCount; s++) {
      const zPos = (-0.24 + s * 0.095) * stretch;
      const yPos = ((s % 2 === 0 ? 0.04 : -0.035) * heightMult);
      const rSpot = 0.026 + (s % 3) * 0.008;
      const spotR = new THREE.Mesh(new THREE.SphereGeometry(rSpot, 6, 6), markLightMat);
      spotR.scale.set(0.28, 0.85, 1.45);
      spotR.position.set(flankX + 0.008, yPos, zPos);
      const spotL = spotR.clone();
      spotL.position.x = -(flankX + 0.008);
      fish.add(spotR, spotL);
    }
  } else if (shapeType === 'sturgeon' || spec.pattern === 'plates') {
    // Iconic bony diamond scutes along dorsal ridge & both lateral rows
    for (let s = 0; s < 6; s++) {
      const zPos = (-0.26 + s * 0.105) * stretch;
      const scuteTop = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.06, 4), markLightMat);
      scuteTop.position.set(0, 0.165 * heightMult, zPos);
      scuteTop.rotation.y = Math.PI / 4;
      fish.add(scuteTop);

      for (const side of [-1, 1] as const) {
        const scuteSide = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), markLightMat);
        scuteSide.scale.set(0.45, 0.8, 1.4);
        scuteSide.position.set(side * (flankX + 0.014), 0.015, zPos);
        fish.add(scuteSide);
      }
    }
  } else {
    // Subtle contrasting lateral shimmer line for fusiform/deep fish
    for (const side of [-1, 1] as const) {
      const latLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.016, halfLen * 1.42),
        markLightMat,
      );
      latLine.position.set(side * (flankX + 0.01), 0.025 * heightMult, 0.02);
      fish.add(latLine);
    }
  }

  // Gill plates, glossy eyes & optional whiskers/barbels
  for (const side of [-1, 1] as const) {
    const gill = new THREE.Mesh(
      new THREE.TorusGeometry(0.08 * heightMult, 0.009, 6, 12, Math.PI * 0.72),
      backStripeMat,
    );
    gill.position.set(side * (flankX + 0.002), -0.005, -0.19 * stretch);
    gill.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    gill.rotation.z = side > 0 ? 2.4 : 0.75;
    fish.add(gill);

    const eyeSize = shapeType === 'catfish' ? 0.022 : 0.029;
    const iris = new THREE.Mesh(new THREE.SphereGeometry(eyeSize, 10, 8), eyeWhiteMat);
    iris.position.set(side * (flankX * 0.9), 0.052 * heightMult, -0.295 * stretch);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(eyeSize * 0.55, 8, 6), pupilMat);
    pupil.position.set(side * (flankX * 0.9 + 0.018), 0.052 * heightMult, -0.302 * stretch);
    fish.add(iris, pupil);

    if (spec.hasBarbels || shapeType === 'catfish' || shapeType === 'sturgeon') {
      const bLen = shapeType === 'catfish' ? 0.34 : 0.14;
      const barbel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.009, bLen, 5),
        markDarkMat,
      );
      barbel.position.set(
        side * (shapeType === 'catfish' ? 0.12 : 0.045),
        shapeType === 'catfish' ? -0.04 : -0.07,
        -(halfLen + (shapeType === 'sturgeon' ? 0.01 : -0.06)),
      );
      barbel.rotation.z = side * (shapeType === 'catfish' ? 1.1 : 0.4);
      barbel.rotation.x = 0.55;
      fish.add(barbel);
    }
  }

  // Species-specific dorsal fin(s)
  if (shapeType === 'perch') {
    // Bold spiny front dorsal crest + soft rear dorsal fin
    const spineShape = new THREE.Shape();
    spineShape.moveTo(0.18 * stretch, 0);
    spineShape.lineTo(0.12 * stretch, 0.21);
    spineShape.lineTo(0.08 * stretch, 0.15);
    spineShape.lineTo(0.04 * stretch, 0.23);
    spineShape.lineTo(0.0, 0.14);
    spineShape.lineTo(-0.04 * stretch, 0.19);
    spineShape.lineTo(-0.08 * stretch, 0);
    spineShape.closePath();
    const spGeo = new THREE.ShapeGeometry(spineShape, 4);
    spGeo.rotateY(Math.PI / 2);
    const spFin = new THREE.Mesh(spGeo, backStripeMat);
    spFin.position.set(0, 0.19 * heightMult, -0.03 * stretch);
    fish.add(spFin);

    const rearShape = new THREE.Shape();
    rearShape.moveTo(0.07 * stretch, 0);
    rearShape.lineTo(0.02 * stretch, 0.16);
    rearShape.lineTo(-0.12 * stretch, 0.11);
    rearShape.lineTo(-0.14 * stretch, 0);
    rearShape.closePath();
    const rrGeo = new THREE.ShapeGeometry(rearShape, 6);
    rrGeo.rotateY(Math.PI / 2);
    const rrFin = new THREE.Mesh(rrGeo, finMat);
    rrFin.position.set(0, 0.165 * heightMult, 0.17 * stretch);
    fish.add(rrFin);
  } else {
    const dorsalShape = new THREE.Shape();
    const dZ = shapeType === 'elongated' ? 0.21 * stretch : shapeType === 'sturgeon' ? 0.22 * stretch : 0.04 * stretch;
    const dLen = shapeType === 'deep' ? 0.24 : shapeType === 'elongated' ? 0.15 : 0.17;
    const dH = shapeType === 'deep' ? 0.25 : shapeType === 'catfish' ? 0.11 : 0.2;
    dorsalShape.moveTo(dLen * stretch, 0);
    dorsalShape.quadraticCurveTo(0.02, dH, -dLen * 1.15 * stretch, dH * 0.65);
    dorsalShape.lineTo(-dLen * 1.25 * stretch, 0);
    dorsalShape.closePath();
    const dorsalGeo = new THREE.ShapeGeometry(dorsalShape, 8);
    dorsalGeo.rotateY(Math.PI / 2);
    const dorsalFin = new THREE.Mesh(dorsalGeo, finMat);
    dorsalFin.position.set(0, 0.175 * heightMult, dZ);
    fish.add(dorsalFin);
  }

  // Optional adipose fin for salmon/trout/grayling
  if (spec.hasAdiposeFin) {
    const adGeo = new THREE.ConeGeometry(0.022, 0.068, 4);
    const adFin = new THREE.Mesh(adGeo, finMat);
    adFin.position.set(0, 0.14 * heightMult, 0.28 * stretch);
    adFin.rotation.x = -0.35;
    fish.add(adFin);
  }

  // Anal fin (catfish has ultra-long ribbon anal fin along belly)
  const analShape = new THREE.Shape();
  if (shapeType === 'catfish') {
    analShape.moveTo(0.22 * stretch, 0);
    analShape.lineTo(0.18 * stretch, -0.14);
    analShape.lineTo(-0.34 * stretch, -0.11);
    analShape.lineTo(-0.38 * stretch, 0);
    analShape.closePath();
  } else {
    analShape.moveTo(0.07 * stretch, 0);
    analShape.lineTo(-0.08 * stretch, -0.125);
    analShape.lineTo(-0.15 * stretch, -0.01);
    analShape.closePath();
  }
  const analGeo = new THREE.ShapeGeometry(analShape, 6);
  analGeo.rotateY(Math.PI / 2);
  const analFin = new THREE.Mesh(analGeo, finMat);
  analFin.position.set(0, -0.13 * heightMult, shapeType === 'catfish' ? 0.06 * stretch : 0.18 * stretch);
  fish.add(analFin);

  // Paired pectoral fins (pivoted for gentle rowing animation)
  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0);
  pecShape.quadraticCurveTo(-0.12, 0.055, -0.2, -0.02);
  pecShape.quadraticCurveTo(-0.12, -0.085, 0, -0.02);
  pecShape.closePath();
  const pecGeo = new THREE.ShapeGeometry(pecShape, 6);
  pecGeo.rotateY(Math.PI / 2);

  const pecLeft = new THREE.Mesh(pecGeo, finMat);
  pecLeft.position.set(-flankX, -0.058 * heightMult, -0.13 * stretch);
  pecLeft.rotation.set(0.2, -0.45, 0.3);
  const pecRight = new THREE.Mesh(pecGeo, finMat);
  pecRight.position.set(flankX, -0.058 * heightMult, -0.13 * stretch);
  pecRight.rotation.set(0.2, 0.45, -0.3);
  fish.add(pecLeft, pecRight);

  // Paired pelvic fins
  const pelvicGeo = new THREE.ShapeGeometry(pecShape, 4);
  pelvicGeo.scale(0.68, 0.68, 0.68);
  pelvicGeo.rotateY(Math.PI / 2);
  const pelLeft = new THREE.Mesh(pelvicGeo, finMat);
  pelLeft.position.set(-flankX * 0.56, -0.165 * heightMult, 0.02 * stretch);
  pelLeft.rotation.set(0.45, -0.3, 0.25);
  const pelRight = new THREE.Mesh(pelvicGeo, finMat);
  pelRight.position.set(flankX * 0.56, -0.165 * heightMult, 0.02 * stretch);
  pelRight.rotation.set(0.45, 0.3, -0.25);
  fish.add(pelLeft, pelRight);

  // Species-specific pivoted caudal tail fin
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.005, halfLen * 0.92);
  const tailShape = new THREE.Shape();
  if (shapeType === 'sturgeon') {
    // Asymmetric heterocercal shark-like tail
    tailShape.moveTo(0, 0.055);
    tailShape.quadraticCurveTo(-0.18, 0.22, -0.34, 0.32);
    tailShape.quadraticCurveTo(-0.22, 0.08, -0.12, -0.01);
    tailShape.quadraticCurveTo(-0.16, -0.09, -0.21, -0.14);
    tailShape.quadraticCurveTo(-0.11, -0.1, 0, -0.045);
    tailShape.closePath();
  } else if (shapeType === 'catfish') {
    // Broad rounded paddle tail
    tailShape.moveTo(0, 0.06);
    tailShape.quadraticCurveTo(-0.22, 0.14, -0.29, 0.04);
    tailShape.quadraticCurveTo(-0.31, -0.04, -0.25, -0.12);
    tailShape.quadraticCurveTo(-0.14, -0.12, 0, -0.055);
    tailShape.closePath();
  } else {
    // Crisp forked tail
    const tall = shapeType === 'deep' ? 0.26 : 0.22;
    tailShape.moveTo(0, 0.06);
    tailShape.quadraticCurveTo(-0.17, tall * 0.72, -0.31, tall);
    tailShape.quadraticCurveTo(-0.2, 0.04, -0.12, 0.0);
    tailShape.quadraticCurveTo(-0.2, -0.04, -0.3, -tall * 0.95);
    tailShape.quadraticCurveTo(-0.16, -tall * 0.65, 0, -0.05);
    tailShape.closePath();
  }
  const tailGeo = new THREE.ShapeGeometry(tailShape, 8);
  tailGeo.rotateY(Math.PI / 2);
  const tailMesh = new THREE.Mesh(tailGeo, finMat);
  tailPivot.add(tailMesh);
  fish.add(tailPivot);

  fish.userData.tailPivot = tailPivot;
  fish.userData.pecLeft = pecLeft;
  fish.userData.pecRight = pecRight;
  fish.scale.setScalar(spec.sizeScale ?? 1.0);
  return fish;
}

/**
 * Handcrafted lakeside campfire with stone ring, ash/ember mound, crossed charred logs,
 * hanging cast-iron kettle tripod, rustic sitting log, layered animated flame tongues,
 * crackling flicker logic, and warm night illumination. Pivoted flush at y = 0.
 */
export function createShoreCampfire(
  woodMap: THREE.Texture,
  woodNormal: THREE.Texture,
  rockMap: THREE.Texture,
  rockNormal: THREE.Texture,
  glowOrbMap: THREE.Texture,
): CampfireRig {
  const root = new THREE.Group();
  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposablesGeo.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposablesMat.push(m);
    return m;
  };

  // 1. Charred earth / ash pit disc
  const ashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b18,
      roughness: 0.96,
      metalness: 0.02,
    }),
  );
  const ashDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.62, 0.72, 0.08, 16)), ashMat);
  ashDisc.position.y = 0.03;
  ashDisc.receiveShadow = true;
  root.add(ashDisc);

  // 2. Ring of 11 varied river stones around the fire pit
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x625d56,
      map: rockMap,
      normalMap: rockNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.93,
      metalness: 0.03,
    }),
  );
  const baseStoneGeo = trackGeo(new THREE.DodecahedronGeometry(0.16, 1));
  for (let i = 0; i < 11; i++) {
    const ang = (i / 11) * Math.PI * 2 + Math.sin(i * 3.1) * 0.11;
    const rad = 0.66 + Math.cos(i * 2.3) * 0.05;
    const stone = new THREE.Mesh(baseStoneGeo, stoneMat);
    stone.position.set(Math.cos(ang) * rad, 0.08 + (i % 2) * 0.02, Math.sin(ang) * rad);
    stone.scale.set(1.12 + (i % 3) * 0.14, 0.62 + (i % 2) * 0.16, 0.92 + ((i + 1) % 3) * 0.1);
    stone.rotation.set(i * 0.5, ang, i * 0.35);
    stone.castShadow = true;
    stone.receiveShadow = true;
    root.add(stone);
  }

  // 3. Glowing hot ember coal bed inside ring
  const emberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b180b,
      emissive: 0xff5a12,
      emissiveIntensity: 1.6,
      roughness: 0.85,
      metalness: 0.04,
    }),
  );
  const emberGeo = trackGeo(new THREE.DodecahedronGeometry(0.065, 0));
  const emberMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + i * 0.3;
    const r = 0.08 + ((i * 7) % 10) * 0.028;
    const coal = new THREE.Mesh(emberGeo, emberMat);
    coal.position.set(Math.cos(a) * r, 0.085 + (i % 3) * 0.015, Math.sin(a) * r);
    coal.scale.set(1.3, 0.58, 1.05);
    coal.rotation.set(i, a, i * 0.7);
    root.add(coal);
    emberMeshes.push(coal);
  }

  // 4. Five crossed weathered firewood logs angled into the center
  const logMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b3525,
      map: woodMap,
      normalMap: woodNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.94,
    }),
  );
  const charTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241610,
      emissive: 0xff6b1c,
      emissiveIntensity: 1.25,
      roughness: 0.9,
    }),
  );
  const logGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.072, 0.88, 8));
  const tipGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.056, 0.16, 8));
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.25;
    const logGroup = new THREE.Group();
    logGroup.position.set(Math.cos(ang) * 0.22, 0.16 + (i % 2) * 0.04, Math.sin(ang) * 0.22);
    logGroup.rotation.y = -ang + Math.PI * 0.5;
    logGroup.rotation.x = 0.42 + (i % 2) * 0.12;
    const logMesh = new THREE.Mesh(logGeo, logMat);
    logMesh.castShadow = true;
    const tipMesh = new THREE.Mesh(tipGeo, charTipMat);
    tipMesh.position.y = 0.34;
    logGroup.add(logMesh, tipMesh);
    root.add(logGroup);
  }

  // 5. Iron kettle hanging on forked wooden sticks over the flames
  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x202224, roughness: 0.52, metalness: 0.78 }),
  );
  const stickGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.036, 1.48, 7));
  const leftStick = new THREE.Mesh(stickGeo, logMat);
  leftStick.position.set(-0.92, 0.7, 0);
  leftStick.rotation.z = -0.1;
  leftStick.castShadow = true;
  const rightStick = new THREE.Mesh(stickGeo, logMat);
  rightStick.position.set(0.92, 0.7, 0);
  rightStick.rotation.z = 0.1;
  rightStick.castShadow = true;
  const crossBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 1.92, 7)), ironMat);
  crossBar.rotation.z = Math.PI / 2;
  crossBar.position.set(0, 1.32, 0);
  crossBar.castShadow = true;
  const hook = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 6)), ironMat);
  hook.position.set(0, 1.13, 0);
  const kettle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.19, 0.25, 14)), ironMat);
  kettle.position.set(0, 0.88, 0);
  kettle.castShadow = true;
  const kettleRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.162, 0.012, 6, 14)), ironMat);
  kettleRim.rotation.x = Math.PI / 2;
  kettleRim.position.set(0, 1.0, 0);
  root.add(leftStick, rightStick, crossBar, hook, kettle, kettleRim);

  // 6. Rustic split-log bench beside the fire for cozy shoreline storytelling
  const benchGroup = new THREE.Group();
  benchGroup.position.set(0.32, 0, 1.38);
  benchGroup.rotation.y = -0.16;
  const benchLog = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.2, 1.45, 10)), logMat);
  benchLog.rotation.z = Math.PI / 2;
  benchLog.position.y = 0.34;
  benchLog.castShadow = true;
  benchLog.receiveShadow = true;
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.125, 0.26, 8));
  const benchLegL = new THREE.Mesh(legGeo, logMat);
  benchLegL.position.set(-0.48, 0.13, 0);
  benchLegL.castShadow = true;
  const benchLegR = new THREE.Mesh(legGeo, logMat);
  benchLegR.position.set(0.48, 0.13, 0);
  benchLegR.castShadow = true;
  benchGroup.add(benchLog, benchLegL, benchLegR);
  root.add(benchGroup);

  // 7. Layered animated 3D flame tongues (outer amber, middle orange, inner bright gold core)
  const makeFlameGeo = (radius: number, height: number): THREE.BufferGeometry => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(radius * 0.92, height * 0.14),
      new THREE.Vector2(radius, height * 0.3),
      new THREE.Vector2(radius * 0.62, height * 0.58),
      new THREE.Vector2(radius * 0.24, height * 0.84),
      new THREE.Vector2(0.0, height),
    ];
    return trackGeo(new THREE.LatheGeometry(pts, 10));
  };

  const outerFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff4d0f,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const midFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff9a24,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const coreFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe885,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const flameGroup = new THREE.Group();
  flameGroup.position.set(0, 0.14, 0);
  const outerFlames: THREE.Mesh[] = [];
  const outerGeo = makeFlameGeo(0.24, 0.66);
  const midGeo = makeFlameGeo(0.17, 0.54);
  const coreGeo = makeFlameGeo(0.1, 0.36);

  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(outerGeo, outerFlameMat);
    const a = (i / 4) * Math.PI * 2;
    f.position.set(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08);
    f.rotation.y = a;
    flameGroup.add(f);
    outerFlames.push(f);
  }
  const midFlame = new THREE.Mesh(midGeo, midFlameMat);
  midFlame.position.y = 0.03;
  const coreFlame = new THREE.Mesh(coreGeo, coreFlameMat);
  coreFlame.position.y = 0.04;
  flameGroup.add(midFlame, coreFlame);
  root.add(flameGroup);

  // Soft volumetric glow halo sprite surrounding the fire
  const haloMat = trackMat(
    new THREE.SpriteMaterial({
      map: glowOrbMap,
      color: 0xff9636,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const haloSprite = new THREE.Sprite(haloMat);
  haloSprite.position.set(0, 0.44, 0);
  haloSprite.scale.set(1.65, 1.5, 1);
  root.add(haloSprite);

  // Dynamic warm flickering PointLight illuminating stones, bench, cabin & shore
  const fireLight = new THREE.PointLight(0xff8a2c, 4.5, 22, 1.45);
  fireLight.position.set(0, 0.72, 0);
  root.add(fireLight);

  let nextPopTime = 1.6;
  let cracklePulse = 0;

  return {
    root,
    flameWorldOffset: new THREE.Vector3(0, 0.42, 0),
    update: (elapsed: number, nightFactor: number, windSpeed: number) => {
      // Layered organic non-harmonic flame flicker + sharp wood-crackle pops
      if (elapsed >= nextPopTime) {
        cracklePulse = 0.65 + 0.35 * Math.abs(Math.sin(elapsed * 19.7));
        nextPopTime = elapsed + 1.15 + ((Math.sin(elapsed * 12.9898) * 43758.5453) % 1 + 1) % 1 * 2.4;
      } else {
        cracklePulse = Math.max(0, cracklePulse - 0.06);
      }

      const slowBreath = 0.86 + Math.sin(elapsed * 3.7) * 0.1 + Math.sin(elapsed * 7.3) * 0.06;
      const fastJitter = Math.sin(elapsed * 15.9) * 0.08 + Math.cos(elapsed * 23.4) * 0.05;
      const flicker = THREE.MathUtils.clamp(slowBreath + fastJitter + cracklePulse * 0.45, 0.58, 1.55);

      const windTilt = Math.min(0.32, windSpeed * 0.032);
      const swayX = Math.sin(elapsed * 4.9) * 0.09 + windTilt * 0.7;
      const swayZ = Math.cos(elapsed * 4.1) * 0.08 + windTilt * 0.35;

      for (let i = 0; i < outerFlames.length; i++) {
        const f = outerFlames[i];
        const phase = i * 1.65;
        const hScale = 0.85 + Math.sin(elapsed * (6.8 + i) + phase) * 0.18 + cracklePulse * 0.36;
        const wScale = 0.92 + Math.cos(elapsed * (5.7 + i * 0.6) + phase) * 0.12;
        f.scale.set(wScale, hScale, wScale);
        f.rotation.x = swayZ + Math.sin(elapsed * 9.2 + phase) * 0.08;
        f.rotation.z = -swayX + Math.cos(elapsed * 8.4 + phase) * 0.08;
      }
      midFlame.scale.set(0.94 + fastJitter * 0.4, 0.92 + flicker * 0.16, 0.94 - fastJitter * 0.35);
      midFlame.rotation.set(swayZ * 0.85, elapsed * 0.9, -swayX * 0.85);
      coreFlame.scale.set(0.95, 0.86 + flicker * 0.2, 0.95);
      coreFlame.rotation.set(swayZ * 0.6, -elapsed * 1.4, -swayX * 0.6);

      emberMat.emissiveIntensity = 1.1 + flicker * 0.95;
      charTipMat.emissiveIntensity = 0.85 + flicker * 0.72;
      for (let i = 0; i < emberMeshes.length; i++) {
        const pulse = 0.92 + 0.14 * Math.sin(elapsed * 3.8 + i * 1.1);
        emberMeshes[i].scale.y = 0.56 * pulse;
      }

      const nightBoost = 0.45 + THREE.MathUtils.clamp(nightFactor, 0, 1) * 1.55;
      haloMat.opacity = THREE.MathUtils.clamp((0.26 + nightFactor * 0.34) * (0.8 + flicker * 0.25), 0.18, 0.78);
      const hs = (1.4 + nightFactor * 0.65) * (0.88 + flicker * 0.16);
      haloSprite.scale.set(hs * 1.08, hs * 0.96, 1);

      fireLight.intensity = (2.6 + nightBoost * 5.8) * flicker;
      fireLight.position.set(swayX * 0.45, 0.68 + cracklePulse * 0.12, swayZ * 0.45);

      return { flicker, cracklePop: cracklePulse };
    },
    dispose: () => {
      for (const g of disposablesGeo) g.dispose();
      for (const m of disposablesMat) m.dispose();
    },
  };
}




