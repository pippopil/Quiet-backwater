import * as THREE from 'three';
import type { FishingPhase, RigType } from '../types';
import type { TextureBundle } from './textures';
import { PIER_DECK_Y, shoreHeightAt } from './worldPhysics';
import { computeHumanGaitPose } from './gaitMath';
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
  setRodBend: (bendAmount: number, sidePull: number) => void;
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
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  bodyGroup.add(shadowDisc);

  // Calibrated PBR outdoor materials with real ripstop woven fabric normal maps
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x202421, roughness: 0.44, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x121413, roughness: 0.94, metalness: 0.02 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x626b5c,
    map: textures.fabricMap,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.88,
    metalness: 0.02,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x738468,
    map: textures.fabricMap,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.78,
    metalness: 0.04,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xb49f7b,
    map: textures.fabricMap,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.86,
    metalness: 0.02,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.54, metalness: 0.08 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a24c, roughness: 0.26, metalness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb6c0c6, roughness: 0.22, metalness: 0.92 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a584, roughness: 0.62, metalness: 0.0 });
  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.faceMap,
    roughness: 0.6,
    metalness: 0.0,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x465441,
    map: textures.fabricMap,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.82,
    metalness: 0.02,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x8a7558,
    map: textures.fabricMap,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.9,
    metalness: 0.02,
  });
  const packFlapMat = new THREE.MeshStandardMaterial({
    color: 0x6f5c43,
    map: textures.fabricMap,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.88,
    metalness: 0.02,
  });

  // 1. Articulated Legs (Hip -> Thigh -> Knee Pivot -> Calf -> Ankle Pivot -> Waterproof Wading Boot)
  const buildLeg = (
    side: -1 | 1,
  ): { root: THREE.Group; kneePivot: THREE.Group; anklePivot: THREE.Group } => {
    const legRoot = new THREE.Group();
    legRoot.position.set(side * 0.135, 0.88, 0);

    // Tapered thigh
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.42, 12), pantsMat);
    thigh.position.set(0, -0.2, 0);
    legRoot.add(thigh);

    // Articulated Knee Pivot (natural human flexion on swing & heel-strike loading!)
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.41, 0.005);
    legRoot.add(kneePivot);

    // Knee cap & pant fold
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.079, 10, 8), pantsMat);
    knee.position.set(0, 0, 0.005);
    kneePivot.add(knee);

    // Calf / rubber boot shaft
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.064, 0.34, 12), bootMat);
    calf.position.set(0, -0.17, -0.015);
    kneePivot.add(calf);

    // Boot cuff trim
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 14), leatherMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.02, -0.01);
    kneePivot.add(cuff);

    // Articulated Ankle Pivot (heel-strike dorsiflexion & toe-off push!)
    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -0.35, -0.01);
    kneePivot.add(anklePivot);

    // Sculpted boot foot & toe box
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.14, 6, 10), bootMat);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.05, 1.0, 0.78);
    foot.position.set(0, -0.05, 0.06);
    anklePivot.add(foot);

    // Rounded tread sole
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.145, 4, 8), soleMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.06, 1.0, 0.28);
    sole.position.set(0, -0.102, 0.06);
    anklePivot.add(sole);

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

  // 2. Pelvis / Hips & Sculpted Anatomical Torso (LatheGeometry + Utility Fishing Vest)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.88, 0);
  bodyGroup.add(torsoGroup);

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), pantsMat);
  pelvis.scale.set(1.22, 0.72, 0.82);
  pelvis.position.set(0, 0.02, 0);
  torsoGroup.add(pelvis);

  // Belt & brass buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.2, 0.055, 16), leatherMat);
  belt.scale.set(1.16, 1, 0.78);
  belt.position.set(0, 0.085, 0);
  torsoGroup.add(belt);
  const buckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.026, 4, 8), brassMat);
  buckle.rotation.z = Math.PI / 2;
  buckle.scale.set(1.0, 1.0, 0.45);
  buckle.position.set(0, 0.085, 0.16);
  torsoGroup.add(buckle);

  // Tapered human ribcage / torso via LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0.165, 0.08),
    new THREE.Vector2(0.175, 0.22),
    new THREE.Vector2(0.205, 0.42),
    new THREE.Vector2(0.225, 0.56),
    new THREE.Vector2(0.185, 0.63),
    new THREE.Vector2(0.08, 0.66),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  const torsoMesh = new THREE.Mesh(torsoGeo, jacketMat);
  torsoMesh.scale.set(1.16, 1.0, 0.74);
  torsoGroup.add(torsoMesh);

  // Layered Multi-Pocket Angler Utility Vest
  const vestPts = [
    new THREE.Vector2(0.18, 0.14),
    new THREE.Vector2(0.214, 0.36),
    new THREE.Vector2(0.232, 0.53),
    new THREE.Vector2(0.175, 0.60),
  ];
  const vestMesh = new THREE.Mesh(new THREE.LatheGeometry(vestPts, 16), vestMat);
  vestMesh.scale.set(1.17, 1.0, 0.77);
  torsoGroup.add(vestMesh);

  // Rounded vest pockets & center brass zipper strip
  const zipper = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.44, 6), brassMat);
  zipper.position.set(0, 0.36, 0.172);
  torsoGroup.add(zipper);
  [-0.105, 0.105].forEach((px) => {
    const chestPocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.036, 4, 8), vestMat);
    chestPocket.scale.set(1.1, 1.0, 0.45);
    chestPocket.position.set(px, 0.44, 0.162);
    const lowerPocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.045, 4, 8), vestMat);
    lowerPocket.scale.set(1.1, 1.0, 0.48);
    lowerPocket.position.set(px, 0.24, 0.156);
    torsoGroup.add(chestPocket, lowerPocket);
  });

  // Folded jacket collar + relaxed draped rain-hood behind shoulders (realistic outdoor jacket silhouette!)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.122, 0.112, 14), jacketMat);
  collar.position.set(0, 0.658, -0.005);
  torsoGroup.add(collar);

  const foldedHood = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.045, 10, 16, Math.PI * 1.2), jacketMat);
  foldedHood.rotation.x = Math.PI * 0.54;
  foldedHood.rotation.z = Math.PI * 0.9;
  foldedHood.scale.set(1.15, 1.0, 0.85);
  foldedHood.position.set(0, 0.618, -0.055);
  torsoGroup.add(foldedHood);

  // Flared parka jacket hem draping naturally over hips
  const jacketHem = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.228, 0.14, 16), jacketMat);
  jacketHem.scale.set(1.18, 1.0, 0.8);
  jacketHem.position.set(0, 0.09, 0);
  torsoGroup.add(jacketHem);

  // Smooth anatomical deltoid shoulders blended into torso
  [-0.225, 0.225].forEach((sx) => {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), jacketMat);
    shoulder.scale.set(0.95, 0.92, 0.95);
    shoulder.position.set(sx, 0.555, 0.0);
    torsoGroup.add(shoulder);
  });

  // Realistic Multi-Compartment Canvas Expedition Rucksack + Top Flap + Leather Straps + Steel Thermos + Bedroll
  const packBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.148, 0.21, 8, 14), packMat);
  packBody.scale.set(1.22, 1.0, 0.66);
  packBody.position.set(0, 0.35, -0.21);
  torsoGroup.add(packBody);

  // Overhanging canvas top lid flap with twin leather cinch straps & brass buckles
  const packFlap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), packFlapMat);
  packFlap.scale.set(1.16, 0.72, 0.72);
  packFlap.position.set(0, 0.45, -0.215);
  torsoGroup.add(packFlap);

  const rearPocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.075, 6, 10), packFlapMat);
  rearPocket.scale.set(1.3, 0.92, 0.55);
  rearPocket.position.set(0, 0.24, -0.305);
  torsoGroup.add(rearPocket);

  [-0.08, 0.08].forEach((bx) => {
    const cinchStrap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.25, 0.014), leatherMat);
    cinchStrap.position.set(bx, 0.39, -0.305);
    const cinchBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.02), brassMat);
    cinchBuckle.position.set(bx, 0.32, -0.31);
    torsoGroup.add(cinchStrap, cinchBuckle);
  });

  // Side mesh/canvas pocket holding a real brushed stainless steel thermos flask
  const sidePocket = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.14, 10), packFlapMat);
  sidePocket.position.set(0.195, 0.26, -0.21);
  const thermosBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.19, 12), steelMat);
  thermosBody.position.set(0.195, 0.34, -0.21);
  const thermosCap = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.048, 12), bootMat);
  thermosCap.position.set(0.195, 0.455, -0.21);
  torsoGroup.add(sidePocket, thermosBody, thermosCap);

  [-0.145, 0.145].forEach((sx) => {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.54, -0.14),
      new THREE.Vector3(sx, 0.59, 0.04),
      new THREE.Vector3(sx, 0.42, 0.15),
      new THREE.Vector3(sx, 0.18, 0.11),
      new THREE.Vector3(sx, 0.18, -0.15),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 12, 0.018, 6, false), leatherMat);
    torsoGroup.add(strap);
  });

  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.35, 14), capMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.585, -0.205);
  torsoGroup.add(bedroll);
  [-0.105, 0.105].forEach((rx) => {
    const rollBand = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 14), leatherMat);
    rollBand.rotation.y = Math.PI / 2;
    rollBand.position.set(rx, 0.585, -0.205);
    torsoGroup.add(rollBand);
  });

  // 3. Sculpted Human Head, Neck, Face, Back Hair, Ears, Nose & Snug Contoured Fishing Cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.655, 0.01);
  torsoGroup.add(headGroup);

  const hairMat = new THREE.MeshStandardMaterial({ color: 0x38281c, roughness: 0.9, metalness: 0.0 });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.085, 12), skinMat);
  neck.position.set(0, 0.025, 0);
  headGroup.add(neck);

  // Tapered hair nape curving naturally down back of cranium into collar
  const hairNape = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 8), hairMat);
  hairNape.scale.set(0.92, 0.85, 0.72);
  hairNape.position.set(0, 0.105, -0.042);
  headGroup.add(hairNape);

  // Sculpted human head silhouette (jaw -> cheeks -> forehead -> cranium)
  const headGeo = new THREE.SphereGeometry(0.122, 22, 18);
  headGeo.scale(0.87, 1.06, 0.96);
  headGeo.rotateY(-Math.PI / 2);
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.position.set(0, 0.155, 0.008);
  headGroup.add(headMesh);

  // Subtle jaw / chin contour and brow ridge for realistic human profile
  const beardMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2f, roughness: 0.94, metalness: 0.0 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf0f0ec, roughness: 0.25 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x3b4d3e, roughness: 0.2 });

  const chinJaw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), beardMat);
  chinJaw.scale.set(1.06, 0.72, 0.94);
  chinJaw.position.set(0, 0.088, 0.044);
  headGroup.add(chinJaw);

  const browRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.078, 4, 8), skinMat);
  browRidge.rotation.z = Math.PI / 2;
  browRidge.scale.set(0.8, 1.0, 0.65);
  browRidge.position.set(0, 0.184, 0.104);
  headGroup.add(browRidge);

  [-0.036, 0.036].forEach((ex) => {
    const eyebrow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.007, 0.012), hairMat);
    eyebrow.position.set(ex, 0.181, 0.111);
    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), eyeWhiteMat);
    eyeWhite.scale.set(1.2, 0.75, 0.55);
    eyeWhite.position.set(ex, 0.165, 0.109);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 6, 6), irisMat);
    iris.position.set(ex, 0.165, 0.114);
    headGroup.add(eyebrow, eyeWhite, iris);
  });

  // Outdoor neck gaiter / scarf rim at collar
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 8, 14), vestMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.045, 0.004);
  headGroup.add(scarf);

  // Side belt tackle pouch & leather sheath for realism from 3rd-person view
  const hipPouch = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.055, 4, 8), leatherMat);
  hipPouch.scale.set(0.75, 0.95, 1.15);
  hipPouch.position.set(0.22, 0.06, 0.05);
  torsoGroup.add(hipPouch);

  // Sculpted hair covering nape & back/sides of cranium snugly under the cap
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 14, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.22, Math.PI * 0.56),
    hairMat,
  );
  backHair.scale.set(0.9, 1.04, 0.98);
  backHair.rotation.y = Math.PI;
  backHair.position.set(0, 0.152, 0.004);
  headGroup.add(backHair);

  // Sculpted 3D nose bridge & ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.042, 6), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.145, 0.124);
  headGroup.add(nose);

  [-0.106, 0.106].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), skinMat);
    ear.scale.set(0.45, 1.15, 0.72);
    ear.position.set(ex, 0.152, 0.0);
    headGroup.add(ear);
  });

  // Snug Contoured Baseball / Angler Cap with Curved Peak + stitched emblem patch
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.127, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    capMat,
  );
  capCrown.scale.set(0.92, 0.92, 1.02);
  capCrown.position.set(0, 0.18, 0.005);
  capCrown.rotation.x = -0.1;
  headGroup.add(capCrown);

  const capPatch = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.028, 0.008), vestMat);
  capPatch.position.set(0, 0.228, 0.114);
  capPatch.rotation.x = -0.35;
  headGroup.add(capPatch);

  const brimGeo = new THREE.CylinderGeometry(0.114, 0.124, 0.012, 14, 1, false, -Math.PI * 0.44, Math.PI * 0.88);
  brimGeo.scale(1.0, 1.0, 1.4);
  const brim = new THREE.Mesh(brimGeo, capMat);
  brim.position.set(0, 0.194, 0.068);
  brim.rotation.x = 0.16;
  headGroup.add(brim);

  // 4. Articulated Human Arms + Elbow Pivots + Sculpted Hands
  const buildArm = (
    side: -1 | 1,
  ): { root: THREE.Group; elbowPivot: THREE.Group } => {
    const armRoot = new THREE.Group();
    armRoot.position.set(side * 0.26, 0.55, 0.01);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.29, 10), jacketMat);
    upperArm.position.set(0, -0.14, 0.0);
    armRoot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.28, 0.0);
    armRoot.add(elbowPivot);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), jacketMat);
    elbowPivot.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.27, 10), jacketMat);
    forearm.position.set(side * -0.015, -0.135, 0.01);
    forearm.rotation.z = side * -0.08;
    elbowPivot.add(forearm);

    // Sculpted human hand (palm + fingers curled gently)
    const hand = new THREE.Group();
    hand.position.set(side * -0.025, -0.285, 0.018);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    palm.scale.set(0.85, 1.05, 0.92);
    const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.045, 4, 8), skinMat);
    fingers.rotation.z = Math.PI / 2;
    fingers.position.set(0, -0.026, 0.018);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.03, 4, 6), skinMat);
    thumb.position.set(side * -0.028, 0.01, 0.016);
    thumb.rotation.z = side * 0.5;
    hand.add(palm, fingers, thumb);
    elbowPivot.add(hand);

    return { root: armRoot, elbowPivot };
  };

  const rightArmBuild = buildArm(1);
  const leftArmBuild = buildArm(-1);
  const rightArm = rightArmBuild.root;
  const leftArm = leftArmBuild.root;
  const rightElbow = rightArmBuild.elbowPivot;
  const leftElbow = leftArmBuild.elbowPivot;
  torsoGroup.add(rightArm, leftArm);

  // 5. Flexible Multi-Segment 3D Fishing Rod + 1st-Person Sculpted Hands
  const rodAnchor = new THREE.Group();
  rodAnchor.position.set(0.24, 1.22, 0.36);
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

  // 1st-person sleeve & hand gripping the cork handle (only visible in 1st-person mode!)
  const fpHandsGroup = new THREE.Group();
  const fpRightSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.36, 10), jacketMat);
  fpRightSleeve.rotation.x = Math.PI * 0.46;
  fpRightSleeve.rotation.z = -0.18;
  fpRightSleeve.position.set(0.06, -0.06, -0.16);
  const fpRightHand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
  fpRightHand.scale.set(0.9, 0.85, 1.25);
  fpRightHand.position.set(0.005, -0.005, 0.04);
  const fpRightThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.036, 4, 6), skinMat);
  fpRightThumb.rotation.x = Math.PI * 0.48;
  fpRightThumb.position.set(-0.024, 0.028, 0.065);
  fpHandsGroup.add(fpRightSleeve, fpRightHand, fpRightThumb);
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
  bobberMesh.add(bobberBody, bobberBellyBand, bobberAntenna);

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

  const setRodBend = (bendAmount: number, sidePull: number) => {
    const weights = [0.06, 0.14, 0.22, 0.3, 0.38];
    for (let i = 0; i < rodSegments.length; i++) {
      rodSegments[i].rotation.x = bendAmount * weights[i] * 0.95;
      rodSegments[i].rotation.y = sidePull * weights[i] * 0.55;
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
    // Smooth biomechanical gait blend (no abrupt start/stop snaps)
    const speedNorm = phase === 'idle' ? THREE.MathUtils.clamp(walkSpeed / 3.7, 0, 1) : 0;
    gaitBlend = THREE.MathUtils.damp(gaitBlend, speedNorm, 6.2, dt);

    if (gaitBlend > 0.015) {
      // Natural human cadence ~1.65–2.05 steps/sec proportional to ground speed
      walkCycle += dt * (2.4 + gaitBlend * 5.6);
    }

    const gait = computeHumanGaitPose(
      walkCycle,
      gaitBlend,
      elapsed,
      turnRate,
      strafeSpeed,
      rodEquipped,
    );

    const fightKneeBias = phase === 'fighting' ? 0.14 : 0;
    leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, gait.leftHipX - fightKneeBias * 0.6, 11, dt);
    rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, gait.rightHipX - fightKneeBias * 0.6, 11, dt);
    leftLeg.rotation.z = THREE.MathUtils.damp(leftLeg.rotation.z, gait.leftHipRollZ, 9, dt);
    rightLeg.rotation.z = THREE.MathUtils.damp(rightLeg.rotation.z, gait.rightHipRollZ, 9, dt);
    leftKnee.rotation.x = THREE.MathUtils.damp(leftKnee.rotation.x, gait.leftKneeX + fightKneeBias, 12.5, dt);
    rightKnee.rotation.x = THREE.MathUtils.damp(rightKnee.rotation.x, gait.rightKneeX + fightKneeBias * 1.15, 12.5, dt);
    leftAnkle.rotation.x = THREE.MathUtils.damp(leftAnkle.rotation.x, gait.leftAnkleX, 13, dt);
    rightAnkle.rotation.x = THREE.MathUtils.damp(rightAnkle.rotation.x, gait.rightAnkleX, 13, dt);

    let targetTorsoPitch = gait.torsoPitchX;
    let targetTorsoYaw = gait.torsoCounterYawY;
    let targetTorsoRoll = gait.torsoLeanRollZ;
    let targetRightArmX = gait.rightShoulderX;
    let targetLeftArmX = gait.leftShoulderX;
    let targetRightElbowX = gait.rightElbowX;
    let targetLeftElbowX = gait.leftElbowX;

    if (phase === 'charging') {
      targetTorsoPitch = -0.14 - castPower * 0.22;
      targetTorsoYaw = -0.18 - castPower * 0.26;
      targetTorsoRoll = -0.06 * castPower;
      targetRightArmX = -0.78 - castPower * 0.65;
      targetRightElbowX = -0.82;
      targetLeftArmX = -0.32;
      targetLeftElbowX = -0.65;
    } else if (phase === 'casting') {
      targetTorsoPitch = 0.22;
      targetTorsoYaw = 0.2;
      targetRightArmX = 0.36;
      targetRightElbowX = -0.32;
      targetLeftArmX = -0.14;
      targetLeftElbowX = -0.45;
    } else if (phase === 'fighting') {
      targetTorsoPitch = -0.16 - fightTension * 0.22;
      targetTorsoYaw = Math.sin(elapsed * 2.4) * 0.06 * fightTension;
      targetRightArmX = -0.48 - fightTension * 0.22;
      targetRightElbowX = -1.05;
      targetLeftArmX = reeling ? -0.32 + Math.sin(elapsed * 14) * 0.14 : -0.26;
      targetLeftElbowX = reeling ? -0.95 + Math.cos(elapsed * 14) * 0.18 : -0.88;
    } else if (phase === 'waiting' && reeling) {
      targetRightArmX = -0.24;
      targetRightElbowX = -1.02;
      targetLeftArmX = -0.26 + Math.sin(elapsed * 11) * 0.1;
      targetLeftElbowX = -0.94 + Math.cos(elapsed * 11) * 0.16;
    } else if (phase === 'waiting' && rodEquipped) {
      targetRightElbowX = -0.96;
      targetLeftElbowX = -0.62;
    }

    // Animated 3D Landing Net scoop extension
    if (landingNetDip > 0.01) {
      landingNetGroup.visible = true;
      const scoopArc = Math.sin(landingNetDip * Math.PI);
      landingNetGroup.rotation.x = 0.18 + scoopArc * 0.52;
      landingNetGroup.rotation.y = 0.28 - scoopArc * 0.32;
      landingNetGroup.position.set(-0.36 + scoopArc * 0.14, 1.06 - scoopArc * 0.28, 0.25 + scoopArc * 0.55);
      targetLeftArmX = -0.58 - scoopArc * 0.35;
      targetLeftElbowX = -0.42 - scoopArc * 0.25;
      targetTorsoPitch = 0.14 + scoopArc * 0.16;
    } else {
      landingNetGroup.visible = false;
    }

    torsoGroup.position.x = THREE.MathUtils.damp(torsoGroup.position.x, gait.pelvisSwayX, 8.5, dt);
    torsoGroup.position.y = THREE.MathUtils.damp(
      torsoGroup.position.y,
      0.88 + gait.pelvisBobY - (phase === 'fighting' ? 0.04 : 0),
      11,
      dt,
    );
    torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, targetTorsoPitch, 7.5, dt);
    torsoGroup.rotation.y = THREE.MathUtils.damp(torsoGroup.rotation.y, targetTorsoYaw, 8.2, dt);
    torsoGroup.rotation.z = THREE.MathUtils.damp(torsoGroup.rotation.z, targetTorsoRoll, 8, dt);

    rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, 9.5, dt);
    leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, 9.5, dt);
    rightElbow.rotation.x = THREE.MathUtils.damp(rightElbow.rotation.x, targetRightElbowX, 10.5, dt);
    leftElbow.rotation.x = THREE.MathUtils.damp(leftElbow.rotation.x, targetLeftElbowX, 10.5, dt);

    // Organic head anticipation: counter-stabilizes against torso yaw & looks into turns
    const targetHeadYaw =
      THREE.MathUtils.clamp(-turnRate * 0.18, -0.34, 0.34) -
      targetTorsoYaw * 0.45 +
      Math.sin(elapsed * 0.58) * 0.08;
    const targetHeadPitch = phase === 'idle' ? 0.04 - gait.pelvisBobY * 0.8 + Math.sin(elapsed * 1.1) * 0.025 : 0.14;
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadYaw, 7, dt);
    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadPitch, 7, dt);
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

  // Dark tarred waterproof keel strip + transom board at stern
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, hullLen * 0.92), tarHullMat);
  keel.position.set(0, -0.07, -0.06);
  const transom = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.48, 0.06), trimGreenMat);
  transom.position.set(0, 0.24, -hullLen * 0.49);
  boat.add(keel, transom);

  // 3 Wooden Bench Thwarts (bow deck, middle rowing seat, stern seat)
  [
    { z: -1.45, w: 1.05, d: 0.34, y: 0.34 },
    { z: -0.1, w: 1.38, d: 0.3, y: 0.33 },
    { z: 1.05, w: 0.92, d: 0.42, y: 0.38 },
  ].forEach((b) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.045, b.d), trimGreenMat);
    bench.position.set(0, b.y, b.z);
    bench.castShadow = true;
    bench.receiveShadow = true;
    boat.add(bench);
  });

  // Slatted wooden floorboards («слани») along the bilge bottom
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 2.45), hullWoodMat);
    slat.position.set(i * 0.145, 0.06, -0.08);
    slat.receiveShadow = true;
    boat.add(slat);
  }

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

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfb292, roughness: 0.62 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.84 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: 0x2d3830, roughness: 0.88 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1a1e1a, roughness: 0.72 });
  const capMat = new THREE.MeshStandardMaterial({ color: capHex, roughness: 0.82 });
  const blankMat = new THREE.MeshStandardMaterial({ color: 0x2b3626, roughness: 0.4, metalness: 0.28 });

  // Grounded articulated legs + knee pivots + boots (animated smoothly while strolling along shoreline!)
  const makeNpcLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, 0.88, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.072, 0.4, 10), trouserMat);
    thigh.position.set(0, -0.2, 0);
    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0.005);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.36, 10), bootMat);
    calf.position.set(0, -0.18, -0.01);
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.12, 4, 8), bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.scale.set(1.0, 1.0, 0.78);
    boot.position.set(0, -0.42, 0.05);
    knee.add(calf, boot);
    hip.add(thigh, knee);
    return { hip, knee };
  };
  const leftNpcLeg = makeNpcLeg(-1);
  const rightNpcLeg = makeNpcLeg(1);
  const leftLegPivot = leftNpcLeg.hip;
  const rightLegPivot = rightNpcLeg.hip;
  const leftNpcKnee = leftNpcLeg.knee;
  const rightNpcKnee = rightNpcLeg.knee;
  root.add(leftLegPivot, rightLegPivot);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.9, 0);
  root.add(torsoGroup);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 10), jacketMat);
  torso.position.y = 0.24;
  torso.scale.set(1.16, 1.0, 0.78);
  torsoGroup.add(torso);

  // Subtle utility vest collar
  const vestBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.215, 0.215, 0.22, 10),
    new THREE.MeshStandardMaterial({ color: 0x7c7056, roughness: 0.9 }),
  );
  vestBand.scale.set(1.12, 1.0, 0.8);
  vestBand.position.y = 0.26;
  torsoGroup.add(vestBand);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.6, 0.01);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), skinMat);
  head.scale.set(0.92, 1.08, 0.96);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.134, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capMat,
  );
  cap.position.y = 0.025;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.14, 0.02, 10, 1, false, -0.7, 1.4), capMat);
  brim.rotation.x = 0.12;
  brim.position.set(0, 0.04, 0.09);
  headGroup.add(head, cap, brim);
  torsoGroup.add(headGroup);

  // Arms holding fishing rod forward (+Z)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.24, 0.44, 0.02);
  const rArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), jacketMat);
  rArmMesh.rotation.x = -1.08;
  rArmMesh.position.set(-0.04, -0.1, 0.2);
  rightArm.add(rArmMesh);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.24, 0.44, 0.02);
  const lArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), jacketMat);
  lArmMesh.rotation.x = -1.16;
  lArmMesh.position.set(0.14, -0.12, 0.2);
  leftArm.add(lArmMesh);
  torsoGroup.add(rightArm, leftArm);

  const rodAnchor = new THREE.Group();
  rodAnchor.position.set(0.14, 0.28, 0.34);
  rodAnchor.rotation.x = -0.34;
  const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.018, 3.25, 8), blankMat);
  rodShaft.rotation.x = Math.PI / 2;
  rodShaft.position.set(0, 0, 1.6);
  const corkGrip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.44, 8),
    new THREE.MeshStandardMaterial({ color: 0xb9925a, roughness: 0.85 }),
  );
  corkGrip.rotation.x = Math.PI / 2;
  corkGrip.position.set(0, 0, 0.14);
  rodAnchor.add(rodShaft, corkGrip);
  torsoGroup.add(rodAnchor);

  const rodTipMarker = new THREE.Object3D();
  rodTipMarker.position.set(0, 0, 3.22);
  rodAnchor.add(rodTipMarker);

  // Small tackle bucket next to NPC angler
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.14, 0.32, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b6e57, roughness: 0.65 }),
  );
  bucket.position.set(-0.62, 0.16, 0.15);
  root.add(bucket);

  // Floating bobber + line out in front of the NPC (+Z local)
  const bobberWorldOffset = new THREE.Vector3(0, 0.06, 9.5);
  const bobber = new THREE.Group();
  const bBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xe33a27, roughness: 0.25 }),
  );
  const bTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.014, 0.22, 6),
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

  // Simple caught fish prop held briefly when NPC lands a fish
  const heldFish = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.055, 0.24, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x8fb5a3, roughness: 0.28, metalness: 0.25 }),
  );
  heldFish.position.set(0.05, 0.26, 0.58);
  heldFish.rotation.z = Math.PI / 2;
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
  let talkTarget: THREE.Vector3 | null = null;

  const setTalkingTarget = (playerPos: THREE.Vector3 | null) => {
    talkTarget = playerPos ? playerPos.clone() : null;
  };

  // 28-second living angler cycle with smooth knee flexion & natural conversation turn
  const update = (elapsed: number, waterSurfaceY: number) => {
    if (!basePosCaptured) {
      basePos.copy(root.position);
      baseRotY = root.rotation.y;
      basePosCaptured = true;
    }

    const t = elapsed + phaseOffset;
    const cycle = ((t % 28) + 28) % 28;
    const isTalking = talkTarget !== null;
    const isReeling = !isTalking && cycle >= 10 && cycle < 13;
    const isLifting = !isTalking && cycle >= 13 && cycle < 16;
    const isWalking = !isTalking && cycle >= 16 && cycle < 20;
    const isCasting = !isTalking && cycle >= 20 && cycle < 22;

    if (isTalking && talkTarget) {
      const dx = talkTarget.x - root.position.x;
      const dz = talkTarget.z - root.position.z;
      const faceYaw = Math.atan2(dx, dz);
      root.rotation.y = faceYaw;
      leftLegPivot.rotation.x *= 0.85;
      rightLegPivot.rotation.x *= 0.85;
      leftNpcKnee.rotation.x = 0.06;
      rightNpcKnee.rotation.x = 0.06;
      torsoGroup.position.y = 0.9 + Math.sin(t * 1.9) * 0.012;
      torsoGroup.rotation.x = 0.05;
      torsoGroup.rotation.y = Math.sin(t * 2.2) * 0.08;
      leftArm.rotation.x = -0.35 + Math.sin(t * 4.5) * 0.14;
      rightArm.rotation.x = -0.15 + Math.cos(t * 3.1) * 0.08;
      headGroup.rotation.y = Math.sin(t * 1.6) * 0.08;
      rodAnchor.rotation.x = -0.68;
      bobber.visible = false;
      line.visible = false;
      heldFish.visible = false;
      bucket.visible = true;
      return;
    }

    // Gentle shoreline stroll offset so NPCs genuinely relocate along the bank
    const strollOffset = Math.sin(t * 0.14) * 1.9;
    const walkingSpeed = isWalking ? Math.cos(t * 0.14) : 0;
    const rightX = Math.cos(baseRotY);
    const rightZ = -Math.sin(baseRotY);
    root.position.x = basePos.x + rightX * strollOffset;
    root.position.z = basePos.z + rightZ * strollOffset;

    if (isWalking) {
      const phase = t * 5.6;
      const stride = Math.sin(phase) * 0.36;
      leftLegPivot.rotation.x = stride;
      rightLegPivot.rotation.x = -stride;
      leftNpcKnee.rotation.x = Math.max(0, Math.sin(phase + 0.9)) * 0.58;
      rightNpcKnee.rotation.x = Math.max(0, Math.sin(phase + Math.PI + 0.9)) * 0.58;
      torsoGroup.position.y = 0.9 + Math.abs(Math.sin(phase)) * 0.028;
      torsoGroup.rotation.y = -Math.sin(phase) * 0.1 + walkingSpeed * 0.18;
      leftArm.rotation.x = stride * 0.65;
      rightArm.rotation.x = -stride * 0.25;
      root.rotation.y = baseRotY + walkingSpeed * 0.35;
      rodAnchor.rotation.x = -0.62;
      bobber.visible = false;
      line.visible = false;
      heldFish.visible = false;
      bucket.visible = false;
    } else {
      leftLegPivot.rotation.x *= 0.85;
      rightLegPivot.rotation.x *= 0.85;
      leftNpcKnee.rotation.x = 0.05;
      rightNpcKnee.rotation.x = 0.05;
      leftArm.rotation.x *= 0.88;
      root.rotation.y = baseRotY + Math.sin(t * 0.22) * 0.12;
      torsoGroup.rotation.y = Math.sin(t * 0.48) * 0.12;
      torsoGroup.position.y = 0.9 + Math.sin(t * 1.9) * 0.012;
      bucket.visible = true;
    }

    if (isCasting) {
      const castT = (cycle - 20) / 2;
      const whip = castT < 0.45 ? -0.95 : -0.95 + (castT - 0.45) * 1.3;
      rodAnchor.rotation.x = whip;
      torsoGroup.rotation.x = castT < 0.45 ? -0.14 : 0.12;
      bobber.visible = castT > 0.65;
      line.visible = bobber.visible;
      heldFish.visible = false;
    } else if (isReeling) {
      torsoGroup.rotation.x = -0.06 + Math.sin(t * 8.5) * 0.04;
      rodAnchor.rotation.x = -0.58 + Math.sin(t * 10.0) * 0.08;
      rightArm.rotation.x = Math.sin(t * 11.0) * 0.18;
      bobber.visible = true;
      line.visible = true;
      heldFish.visible = false;
    } else if (isLifting) {
      torsoGroup.rotation.x = -0.1;
      rodAnchor.rotation.x = -0.92;
      heldFish.visible = true;
      heldFish.rotation.y = Math.sin(t * 9.0) * 0.25;
      bobber.visible = false;
      line.visible = false;
    } else if (!isWalking) {
      const nibble = Math.sin(t * 0.42) > 0.86 ? Math.sin(t * 14) * 0.065 : 0;
      torsoGroup.rotation.x = 0.04 + Math.sin(t * 1.45) * 0.022;
      headGroup.rotation.y = Math.sin(t * 0.55) * 0.28;
      rightArm.rotation.x = Math.sin(t * 0.9) * 0.05;
      rodAnchor.rotation.x = -0.34 + Math.sin(t * 1.3) * 0.02 + nibble * 0.45;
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

