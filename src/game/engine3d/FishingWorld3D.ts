import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FISH_BY_ID } from '../data/fishCatalog';
import { VEHICLE_BY_ID } from '../data/catalog';
import type {
  ActiveFightState,
  AppShellState,
  BobberAmpuleMode,
  CameraMode,
  DeliveryStage,
  FishingPhase,
  GraphicsQuality,
  RigType,
  SceneMode,
  SpinningRetrieveStyle,
  TerrainType,
  TimeOfDay,
  VehicleClass,
  VehicleDamageState,
  WaterBody,
  WeatherState,
} from '../types';
import { evaluateWaterZoneBite, type WaterZoneEvaluation } from '../fishMigration';
import {
  pickSpearfishingTargets,
  type SpearfishingGearBonuses,
  type SpearfishingTargetSpec,
} from '../spearfishing';
import {
  createRodPhysicsState,
  stepRodPhysics,
  type RodPhysicsState,
} from '../rodPhysics';
import {
  computeBoatSprayPlan,
  createBoatSpringState,
  resetBoatSpringState,
  stepBoatWavePhysics,
  type BoatSpringState,
} from './boatPhysics';
import {
  createAnglerRig,
  createDetailedUnderwaterFishGroup,
  createLakesideCabin,
  createMooredRowboat,
  createNpcAnglerRig,
  createRoadHazardSign,
  createShoreCampfire,
  createVehicleRig,
  createWoodenPier,
  type AnglerRig,
  type CabinRig,
  type CampfireRig,
  type NpcAnglerRig,
  type PierRig,
  type VehicleRig,
} from './models';
import {
  applyWindSway,
  createAtmosphericSkyMaterial,
  createRealisticWaterMaterial,
  sampleWaterWaveHeight,
} from './shaders';
import { createTextureBundle, type TextureBundle } from './textures';
import {
  buildBirchCanopyGeometry,
  buildBirchTrunkGeometry,
  buildGrassBladeClumpGeometry,
  buildLayeredBushGeometry,
  buildSpruceCanopyGeometry,
  buildSpruceTrunkGeometry,
  grassDensityNoise,
} from './foliage';
import {
  MAX_LOOK_PITCH,
  MIN_LOOK_PITCH,
  computeLookForward,
  stepCharacterOrientation,
  wrapAngleTwoPi,
} from './characterControls';
import {
  AdaptiveResolutionController,
  FixedTimestepLoop,
  computeAdaptiveExposure,
  computeSpatialAudioPan,
  computeWindDriftOffset,
  getGraphicsQualityProfile,
  snapShadowTarget,
} from './renderTuning';
import {
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  PIER_DECK_Y,
  WORLD_ROAM_RADIUS,
  anglerGroundY,
  createBaseFishingObstacles,
  createHomeObstacles,
  directionTowardLakeWater,
  getRiverCurrentVector,
  homeGroundY,
  isPointOverWater,
  lakeRadiusAtAngle,
  lakeSignedLandDist,
  resolveAnglerMovement,
  setActiveBasinShape,
  shoreHeightAt,
  type CircleObstacle,
  type CurrentSample,
  type WorldObstacle,
} from './worldPhysics';
import {
  OPEN_DRIVE_HALF_WIDTH,
  createHealthyVehicleDamage,
  createInitialVehicleState,
  driveTerrainHeightAt,
  generateRouteHazards,
  roadCenterX,
  roadTangentAngle,
  stepVehiclePhysics,
  type RoadHazard,
  type VehiclePhysicsState,
} from './vehiclePhysics';
import {
  OPEN_WORLD_BOUNDS,
  OPEN_WORLD_NODE_BY_ID,
  OPEN_WORLD_ROAD_SEGMENTS,
  OPEN_WORLD_SIGNPOSTS,
  OPEN_WORLD_WATER_NODES,
  evaluateOpenWorldNavTargets,
  findArrivedWaterNode,
  generateOpenWorldHazards,
  sampleOpenWorldSurface,
  type OpenWorldNavTarget,
  type OpenWorldRoadSegment,
  type OpenWorldSignpost,
} from './openWorldMap';

export interface WorldInputState {
  moveX: number; // -1..1 (pure strafe left/right)
  moveY: number; // -1..1 (pure forward/back)
  lookX: number; // -1..1 (360° horizontal character/camera rotation)
  lookY: number; // -1..1 (vertical pitch look up/down)
  steer: number; // -1..1 (vehicle steering)
  throttle: number; // 0..1
  brake: number; // 0..1
  aimDeltaX: number;
  reeling: boolean;
}

export interface FishingVisualSync {
  phase: FishingPhase;
  rigType: RigType;
  castPower: number; // 0..1
  castDistanceM: number;
  lureDistanceM?: number;
  floatDepthM?: number;
  spinningStyle?: SpinningRetrieveStyle;
  biteIntensity: number; // 0..1
  fight: ActiveFightState | null;
}

export interface DrivingTelemetry {
  speedKmh: number;
  distanceRemainingM: number;
  progress: number;
  arrived: boolean;
  isStuck: boolean;
  canRockFree: boolean;
  stuckReason: string | null;
  bogLevel: number;
  activeHazardLabel: string | null;
  offRoad: boolean;
  compassBearingRad: number;
  openWorld: boolean;
  currentTerrainLabel: string;
  currentTerrain?: TerrainType;
  throttle?: number;
  navTargets: OpenWorldNavTarget[];
  bodyIntegrity: number;
}

export interface WorldCallbacks {
  onDrivingUpdate?: (telemetry: DrivingTelemetry) => void;
  onDrivingArrived?: (reachedWaterId?: string) => void;
  onVehicleDamageImpact?: (
    impactStrength: number,
    kind: 'tree' | 'rock' | 'log' | 'barrier' | 'ditch',
  ) => void;
  onAnglerPositionChange?: (castDepthM: number) => void;
  onWaterZoneChange?: (zone: WaterZoneEvaluation) => void;
  onDeliveryProgress?: (stage: DeliveryStage, progress: number) => void;
  onSpearfishingTelemetry?: (depthM: number, targetName: string | null, swimmingFast: boolean) => void;
  onSpearfishingHit?: (target: SpearfishingTargetSpec) => void;
  onTimeUpdate?: (timeHours: number, timeOfDay: TimeOfDay) => void;
  onHomeProximityChange?: (nearCar: boolean, nearBench: boolean) => void;
  onNearbyNpcChange?: (npcSlotIndex: number | null, distanceM: number) => void;
  onFootstep?: (surface: 'grass' | 'snow' | 'wood' | 'gravel' | 'ice', speedNorm: number) => void;
  onCampfireCrackle?: (intensity: number, pan: number) => void;
}

export interface PerfStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  pixelRatio: number;
  jsHeapMb: number | null;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function timeOfDayToDefaultHour(tod: TimeOfDay): number {
  if (tod === 'dawn') return 7.55;
  if (tod === 'day') return 13.0;
  if (tod === 'dusk') return 19.35;
  return 23.0;
}

export function hourToTimeOfDay(hour: number): TimeOfDay {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.0 && h < 8.5) return 'dawn';
  if (h >= 8.5 && h < 17.5) return 'day';
  if (h >= 17.5 && h < 21.0) return 'dusk';
  return 'night';
}

/**
 * Generates an outdoor HDR-style sky+sun+earth IBL environment map via PMREMGenerator
 * so metallic car paint, chrome, glass, and wet rocks reflect blue sky & warm sunlight
 * rather than a flat grey indoor box.
 */
function createOutdoorSkyEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 skyTop = vec3(0.22, 0.52, 0.92);
        vec3 skyHor = vec3(0.88, 0.92, 0.95);
        vec3 ground = vec3(0.18, 0.24, 0.16);
        vec3 col = d.y >= 0.0
          ? mix(skyHor, skyTop, pow(clamp(d.y, 0.0, 1.0), 0.55))
          : mix(skyHor * 0.52, ground, pow(clamp(-d.y, 0.0, 1.0), 0.45));
        vec3 sunDir = normalize(vec3(0.45, 0.48, -0.75));
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.93, 0.78) * (pow(sunDot, 10.0) * 0.65 + pow(sunDot, 96.0) * 4.5);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const envRT = pmrem.fromScene(envScene, 0.025);
  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Sculpted irregular natural granite boulder geometry (deterministic vertex displacement).
 */
function buildBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.05, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      0.86 +
      0.18 * Math.sin(vx * 3.1 + vy * 2.4) +
      0.12 * Math.cos(vz * 4.2 - vx * 2.7) +
      0.08 * Math.sin((vx + vy + vz) * 5.3);
    pos.setXYZ(i, vx * n * 1.15, vy * n * 0.72, vz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

// Reusable scratch math objects (zero per-frame GC)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _cSkyTop = new THREE.Color();
const _cSkyMid = new THREE.Color();
const _cSkyHor = new THREE.Color();
const _cFog = new THREE.Color();
const _cSun = new THREE.Color();
const _cCloud = new THREE.Color();
const _cCloudShadow = new THREE.Color();
const _cHemiSky = new THREE.Color();
const _cHemiGround = new THREE.Color();
const _cDeepWater = new THREE.Color();
const _cShallowWater = new THREE.Color();
const _cTmp = new THREE.Color();

export class FishingWorld3D {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private smaaPass: SMAAPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bokehPass: BokehPass | null = null;
  private envMapTex: THREE.Texture | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private graphicsQuality: GraphicsQuality = 'high';
  private usePostProcessing = true;
  private minFrameMs = 0;
  private lastRenderMs = 0;
  private renderPaused = false;
  private tabHidden = false;
  private visibilityHandler: (() => void) | null = null;
  private shadowMapSize: number;
  private textures: TextureBundle;
  private callbacks: WorldCallbacks;
  private fixedLoop = new FixedTimestepLoop();
  private drs: AdaptiveResolutionController;
  private photoMode = false;
  private photoFocusM = 12;
  private photoAperture = 0.0016;

  // Rented Boat state
  private inBoat = false;
  private boatAnchored = false;
  private boatHeading = -2.45;
  private boatSpeed = 0;
  private boatTurnRate = 0;
  private boatSpring: BoatSpringState = createBoatSpringState(0.04);
  private boatWakeTimer = 0;
  private boatBowSprayAccum = 0;
  private boatSternSprayAccum = 0;
  private boatSidePortAccum = 0;
  private boatSideStarboardAccum = 0;
  private boatWakeFoamAccum = 0;
  private lastBoatSlamIntensity = 0;
  private lastZoneEmitTime = 0;

  // 2-step Cargo Delivery checkpoint state
  private deliveryJobActive = false;
  private deliveryStage: DeliveryStage = 'to_pickup';
  private deliveryProgress = 0;
  private deliveryCargoMassFactor = 1.0;
  private pickupZoneArch: THREE.Group | null = null;

  // 3D Spearfishing Underwater Mode
  private spearfishingGroup: THREE.Group;
  private spearGunGroup: THREE.Group;
  private harpoonMesh: THREE.Mesh;
  private harpoonActive = false;
  private harpoonPos = new THREE.Vector3();
  private harpoonVel = new THREE.Vector3();
  private harpoonLife = 0;
  private spearPos = new THREE.Vector3(0, -1.8, 0);
  private spearYaw = 0;
  private spearPitch = -0.05;
  private spearAimedTargetId: string | null = null;
  private tmpSpearVec = new THREE.Vector3();
  private spearFishActors: Array<{
    spec: SpearfishingTargetSpec;
    mesh: THREE.Group;
    angle: number;
    radiusX: number;
    radiusZ: number;
    dir: number;
    alive: boolean;
  }> = [];
  private spearKelpClusters: Array<{ mesh: THREE.Object3D; phase: number; baseZ: number }> = [];
  private spearPlankton: THREE.Points | null = null;
  private readonly _boatSeatLocal = new THREE.Vector3(0, 0.095, -0.72);
  private readonly _boatSeatWorld = new THREE.Vector3();
  private lastSpearEmitTime = 0;
  private spearGearStats: SpearfishingGearBonuses = {
    gun: null,
    wetsuit: null,
    maskFins: null,
    flashlight: null,
    hasAnyGunOrBundle: false,
    swimSpeedMult: 1,
    visibilityBoost: 0,
    harpoonSpeedMult: 1,
    harpoonHitRadiusBonus: 0,
    oxygenBonusPct: 0,
  };

  // 3D Winter Ice Fishing Overlay (ice sheet, drilled holes, portable winter tent, auger & tip-ups)
  private iceModeActive = false;
  private iceHasTent = false;
  private iceTentVisible = false;
  private iceHoleDrilled = false;
  private iceHolePos = new THREE.Vector3(0, 0.03, -13.2);
  private iceOverlayGroup: THREE.Group;
  private iceSheetMesh: THREE.Mesh;
  private iceHoleGroup: THREE.Group;
  private iceExtraHolesGroup: THREE.Group;
  private iceTipUpsGroup: THREE.Group;
  private iceTentGroup: THREE.Group;
  private iceAugerGroup: THREE.Group;
  private iceAugerSpinPivot: THREE.Group;
  private iceAugerChips: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }> = [];
  private iceAugerActive = false;
  private iceAugerSpinning = false;
  private iceAugerProgress = 0;
  private iceAugerTargetPos = new THREE.Vector3(0, 0, -13.2);
  private iceHoleRecords: Array<{ id: string; x: number; z: number }> = [];
  private iceTipUpMeshes = new Map<
    string,
    { group: THREE.Group; flagPivot: THREE.Group; status: 'armed' | 'flag_up'; phase: number }
  >();

  // 3D Crayfish Trap Floating Buoy Markers («раколовки»)
  private crayfishTrapsGroup: THREE.Group;
  private crayfishTrapMeshes = new Map<
    string,
    {
      group: THREE.Group;
      buoyMat: THREE.MeshStandardMaterial;
      flagMesh: THREE.Mesh;
      readyRing: THREE.Mesh;
      status: 'soaking' | 'ready';
      phase: number;
    }
  >();

  // Direct touch/mouse swipe-to-turn state on WebGL canvas
  private dragPointerId: number | null = null;
  private dragLastX = 0;
  private dragLastY = 0;
  private boundPointerDown: ((e: PointerEvent) => void) | null = null;
  private boundPointerMove: ((e: PointerEvent) => void) | null = null;
  private boundPointerUp: ((e: PointerEvent) => void) | null = null;

  // River current drift offset accumulated while bobber/lure floats in water
  private currentDriftX = 0;
  private currentDriftZ = 0;

  // Dynamic Lighting & Atmospheric Sky
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private headlampMode: 'off' | 'flood' | 'beam' = 'off';
  private headlampPower = 0.85;
  private headlampLight!: THREE.SpotLight;
  private headlampTarget!: THREE.Object3D;
  private headlampBeamMesh!: THREE.Mesh;
  private headlampBeamMat!: THREE.MeshBasicMaterial;
  private skyMat: THREE.ShaderMaterial;
  private skyMesh: THREE.Mesh;
  private windTimeUniform = { value: 0 };
  private windStrengthUniform = { value: 1.0 };
  private lastFootstepCycle = -1;

  // Secondary bottom/feeder rod with clip-on brass bell (dual-rod fishing)
  private secondaryFeederGroup!: THREE.Group;
  private secondaryRodPivot!: THREE.Group;
  private secondaryBellPivot!: THREE.Group;
  private secondaryBellLedMat!: THREE.MeshStandardMaterial;
  private secondaryBiteHalo!: THREE.Mesh;
  private secondaryBiteBeacon!: THREE.Mesh;
  private secondaryLastSplashElapsed = -10;
  private secondaryLine!: THREE.Line;
  private secondaryLinePositions!: Float32Array;
  private secondaryTipWorld = new THREE.Vector3();
  private secondaryRodState: {
    deployed: boolean;
    phase: 'idle' | 'waiting' | 'biting';
    castX: number;
    castZ: number;
  } = { deployed: false, phase: 'idle', castX: 5, castZ: -18 };

  // World Groups
  private homeGroup: THREE.Group;
  private fishingGroup: THREE.Group;
  private drivingGroup: THREE.Group;
  private lakePropsGroup: THREE.Group;
  private roadPropsGroup: THREE.Group;

  // Home Courtyard Scene Actors («Дом рыбака»)
  private homeCabinRig!: CabinRig;
  private homeVehicleContainer!: THREE.Group;
  private homeVehicleRig: VehicleRig | null = null;
  private homeObstacles: WorldObstacle[] = createHomeObstacles();
  private lastNearCar = false;
  private lastNearBench = false;

  // Fishing Scene Actors & Custom GLSL Water
  private waterMesh: THREE.Mesh;
  private waterMat: THREE.ShaderMaterial;
  private shoreMesh: THREE.Mesh;
  private shoreMat: THREE.MeshStandardMaterial;
  private pierRig: PierRig;
  private cabinRig: CabinRig;
  private shoreCampfire: CampfireRig;
  private campfirePos = new THREE.Vector3(-7.6, 0.2, 8.2);
  private campfireSparkPoints: THREE.Points;
  private campfireSparkPositions: Float32Array;
  private campfireSparkVelocities: Float32Array;
  private campfireSparkLife: Float32Array;
  private campfireSparkCount = 48;
  private campfireSparkCursor = 0;
  private campfireSparkAccum = 0;
  private campfireSmokeGeo: THREE.PlaneGeometry;
  private campfireSmokePuffs: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    maxAge: number;
    vx: number;
    vy: number;
    vz: number;
    baseScale: number;
    maxScale: number;
  }> = [];
  private campfireSmokeCursor = 0;
  private campfireSmokeAccum = 0;
  private lastCampfireCrackleSec = 0;
  private tackleFireLight: THREE.PointLight;
  private mooredBoat: THREE.Group;
  private angler: AnglerRig;
  private parkedVehicleContainer: THREE.Group;
  private parkedVehicleRig: VehicleRig | null = null;
  private npcAnglers: NpcAnglerRig[] = [];
  private lastNearNpcSlot: number | null = null;
  private lastNpcCheckTime = 0;
  private talkingNpcSlot: number | null = null;
  private fishingLine: THREE.Line;
  private fishingLinePositions: Float32Array;
  private rippleRing: THREE.Mesh;

  // Ambient Wildlife & Morning Atmospheric Mist
  private birdsGroup: THREE.Group;
  private birdMeshes: THREE.Group[] = [];
  private firefliesPoints: THREE.Points;
  private fireflyPositions: Float32Array;
  private fireflyCount = 46;
  private shoreMistPoints: THREE.Points;
  private shoreMistPositions: Float32Array;
  private shoreMistCount = 26;

  // Open-World Driving Scene Actors
  private activeVehicle: VehicleRig | null = null;
  private activeVehicleClass: VehicleClass = 'sedan';
  private roadMesh: THREE.Mesh;
  private roadGeo: THREE.PlaneGeometry;
  private roadMat: THREE.MeshStandardMaterial;
  private roadSideGround: THREE.Mesh;
  private roadSideGroundGeo: THREE.PlaneGeometry;
  private finishArch: THREE.Group;
  private openWorldGround!: THREE.Mesh;
  private openWorldGroundGeo!: THREE.PlaneGeometry;
  private openWorldRoadsGroup!: THREE.Group;
  private openWorldSignTextures: THREE.CanvasTexture[] = [];
  private driveOpenWorld = false;
  private driveTargetWaterId = 'zarechye_pond';
  private driveUnlockedWaterIds: string[] = ['zarechye_pond'];
  private driveHazards: RoadHazard[] = [];
  private driveTreeObstacles: CircleObstacle[] = [];
  private vehState: VehiclePhysicsState = createInitialVehicleState();
  private driveMudSprayTimer = 0;

  // Weather Particles (Rain / Snow) & Pooled Water Splash Droplets
  private weatherPoints: THREE.Points;
  private weatherPositions: Float32Array;
  private weatherCount = 320;
  private splashPoints: THREE.Points;
  private splashPositions: Float32Array;
  private splashVelocities: Float32Array;
  private splashLife: Float32Array;
  private splashCount = 64;
  private splashCursor = 0;
  private lastFightSplashSec = 0;

  // Dedicated Boat Spray Droplet Pool & V-Wake Surface Foam Trail
  private boatSprayPoints: THREE.Points;
  private boatSprayPositions: Float32Array;
  private boatSprayVelocities: Float32Array;
  private boatSprayLife: Float32Array;
  private boatSprayMaxLife: Float32Array;
  private boatSprayCount = 160;
  private boatSprayCursor = 0;
  private boatWakePuffGeo: THREE.PlaneGeometry;
  private boatWakePuffs: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    maxAge: number;
    vx: number;
    vz: number;
    baseScale: number;
    maxScale: number;
  }> = [];
  private boatWakeCursor = 0;

  // Pooled Ambient Surface Rings (Migrating Fish Rings & Predator Hunting Boils)
  private ambientRings: Array<{
    mesh: THREE.Mesh;
    age: number;
    maxAge: number;
    maxScale: number;
    baseOpacity: number;
  }> = [];
  private ambientRingCursor = 0;
  private ambientRingGeo!: THREE.RingGeometry;

  // Shared Procedural Geometries
  private pineTrunkGeo: THREE.BufferGeometry;
  private birchTrunkGeo: THREE.BufferGeometry;
  private pineCanopyGeo: THREE.BufferGeometry;
  private birchCanopyGeo: THREE.BufferGeometry;
  private bushGeo: THREE.BufferGeometry;
  private grassShortGeo: THREE.BufferGeometry;
  private grassMedGeo: THREE.BufferGeometry;
  private grassTallGeo: THREE.BufferGeometry;
  private boulderGeo: THREE.BufferGeometry;

  // Solid collision obstacles for angler walking on pier & shore
  private fishingObstacles: WorldObstacle[] = createBaseFishingObstacles();

  // Simulation & Continuous Day-Night State
  private shellState: AppShellState = 'title';
  private sceneMode: SceneMode = 'fishing';
  private cameraMode: CameraMode = 'first_person';
  private driveCameraSnap = true;
  private currentWater: WaterBody;
  private currentWeather: WeatherState;
  private timeHours = 6.2; // 0..24 continuous clock
  private lastTimeEmitSec = 0;

  // Angler position & full 3D spatial orientation on pier/shore
  private anglerPos = new THREE.Vector3(0, PIER_DECK_Y, -7.8);
  private anglerVelX = 0; // Smooth human walking velocity inertia
  private anglerVelZ = 0;
  private anglerYaw = Math.PI; // facing -Z out over lake (full 360° unclamped)
  private anglerYawVel = 0; // Smooth angular turning velocity
  private anglerPitch = -0.05; // vertical look pitch (radians)
  private walkBobPhase = 0; // Natural human stride phase for subtle 1st-person head-bob
  private landingNetAnim = 0; // 1 -> 0 scoop animation timer
  private castYaw = Math.PI; // yaw locked for the active cast line/bobber
  private lookYawOffset = 0; // free 360° look-around offset while line is in water
  private strikeKick = 0; // sharp rod kick on bite strike (especially spinning)
  private falseStrikeKick = 0; // snappy upward rod twitch on early hook-set
  private cameraShake = 0; // subtle camera micro-tremor for spinning strike feedback
  private rodEquipped = true;
  private bobberAmpuleMode: BobberAmpuleMode = 'auto';
  private touchSensitivity = 0.65;
  private fishingSync: FishingVisualSync = {
    phase: 'idle',
    rigType: 'float',
    castPower: 0,
    castDistanceM: 12,
    lureDistanceM: 12,
    floatDepthM: 1.6,
    spinningStyle: 'steady',
    biteIntensity: 0,
    fight: null,
  };
  private lurePos = new THREE.Vector3(0, 0.05, -20);
  private castAnimT = 0;
  private rodPhysics: RodPhysicsState = createRodPhysicsState();

  // Driving state
  private drivePos = new THREE.Vector3(0, 0, 0);
  private driveHeading = 0;
  private driveSpeedMs = 0;
  private driveLateralVel = 0;
  private driveTargetDistM = 800;
  private driveTerrain: TerrainType = 'asphalt';
  private driveArrived = false;
  private lastDriveEmitTime = 0;
  private lastDepthEmitTime = 0;
  private currentVehicleDamage: VehicleDamageState = createHealthyVehicleDamage();
  private lastImpactEmitSec = -10;

  // Input & Loop
  private input: WorldInputState = {
    moveX: 0,
    moveY: 0,
    lookX: 0,
    lookY: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    aimDeltaX: 0,
    reeling: false,
  };
  private lastFrameMs = performance.now();
  private perfAccumSec = 0;
  private perfFrames = 0;
  private perfFps = 0;
  private perfLastFrameMs = 0;
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private camPosCurrent = new THREE.Vector3(-6.2, 3.1, -1.8);
  private camLookCurrent = new THREE.Vector3(0.4, 1.45, -14);

  constructor(
    container: HTMLElement,
    initialWater: WaterBody,
    initialWeather: WeatherState,
    initialVehicle: VehicleClass,
    callbacks: WorldCallbacks = {},
  ) {
    this.container = container;
    this.container.dataset.rodEquipped = '1';
    this.currentWater = initialWater;
    this.currentWeather = initialWeather;
    this.activeVehicleClass = initialVehicle;
    this.callbacks = callbacks;
    this.timeHours = initialWeather.timeHours ?? timeOfDayToDefaultHour(initialWeather.timeOfDay);
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobile =
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        (typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false)));
    this.graphicsQuality = this.isMobile ? 'balanced' : 'high';
    const initialProfile = getGraphicsQualityProfile(this.graphicsQuality, this.isSoftwareGl);
    this.usePostProcessing = initialProfile.usePostProcessing;
    this.minFrameMs = this.isSoftwareGl ? 0 : initialProfile.minFrameMs;
    const maxDpr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, initialProfile.maxDpr);
    this.drs = new AdaptiveResolutionController(maxDpr);

    // Renderer with AgX Tone Mapping, disabled unused alpha/stencil buffers & optimized soft shadows
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = computeAdaptiveExposure(this.timeHours, initialWeather.condition);
    this.renderer.setPixelRatio(this.drs.getCurrentPixelRatio());
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type =
      this.isSoftwareGl || this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.cursor = 'grab';
    container.appendChild(this.renderer.domElement);
    this.attachSwipeLookListeners();

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(initialWater.palette.fogColor, initialWater.palette.fogDensity);
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.12, 460);
    this.camera.position.copy(this.camPosCurrent);

    // Real Outdoor Sky+Sun HDR IBL Environment Map for cars, chrome, glass, wet rocks & reels
    this.envMapTex = createOutdoorSkyEnvironment(this.renderer);
    this.scene.environment = this.envMapTex;
    this.scene.environmentIntensity = 0.78;

    // Cinematic Post-Processing Pipeline (skipped in Eco mode / software WebGL to save mobile battery & heat!)
    if (!this.isSoftwareGl) {
      const pr = this.renderer.getPixelRatio();
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // SMAA restores crisp anti-aliased edges on foliage, rod, and line inside EffectComposer
      this.smaaPass = new SMAAPass();
      this.smaaPass.setSize(Math.floor(w * pr), Math.floor(h * pr));
      this.composer.addPass(this.smaaPass);

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(w / 2), Math.floor(h / 2)),
        0.26, // subtle natural sun/water/lantern glow
        0.52,
        1.08, // HDR threshold — only sun disc, sparkling water highlights & lamps bloom!
      );
      this.bloomPass.enabled = initialProfile.enableBloom;
      this.composer.addPass(this.bloomPass);

      // Depth-of-Field Bokeh pass stays disabled during normal gameplay and activates ONLY in Photo Mode
      this.bokehPass = new BokehPass(this.scene, this.camera, {
        focus: this.photoFocusM,
        aperture: this.photoAperture,
        maxblur: 0.012,
      });
      this.bokehPass.enabled = false;
      this.composer.addPass(this.bokehPass);

      this.composer.addPass(new OutputPass());
    }

    // Dedicated underwater spearfishing scene group
    this.spearfishingGroup = new THREE.Group();
    this.spearfishingGroup.visible = false;
    this.scene.add(this.spearfishingGroup);
    const sg = new THREE.Group();
    const sgBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.78, 8),
      new THREE.MeshStandardMaterial({ color: 0x22292d, roughness: 0.45, metalness: 0.6 }),
    );
    sgBody.rotation.x = Math.PI / 2;
    const sgTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.016, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: 0xd0d8de, roughness: 0.2, metalness: 0.92 }),
    );
    sgTip.rotation.x = -Math.PI / 2;
    sgTip.position.z = -0.46;
    const sgGrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.12, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xd49a38, roughness: 0.5 }),
    );
    sgGrip.position.set(0, -0.06, 0.26);
    sg.add(sgBody, sgTip, sgGrip);
    this.spearGunGroup = sg;
    this.spearfishingGroup.add(this.spearGunGroup);

    this.harpoonMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.01, 0.65, 6),
      new THREE.MeshStandardMaterial({ color: 0xe6edf2, roughness: 0.15, metalness: 0.95 }),
    );
    this.harpoonMesh.visible = false;
    this.spearfishingGroup.add(this.harpoonMesh);

    if (typeof document !== 'undefined') {
      this.tabHidden = document.hidden;
      this.visibilityHandler = () => {
        this.tabHidden = document.hidden;
        if (!this.tabHidden) {
          this.lastFrameMs = performance.now();
          this.fixedLoop.reset();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    // High-Fidelity Procedural Texture Suite
    this.textures = createTextureBundle(this.renderer);

    // Shared organic nature geometries (branching trunks, tiered boughs, curved 3D grass blades)
    this.pineTrunkGeo = buildSpruceTrunkGeometry();
    this.birchTrunkGeo = buildBirchTrunkGeometry();
    this.pineCanopyGeo = buildSpruceCanopyGeometry();
    this.birchCanopyGeo = buildBirchCanopyGeometry();
    this.bushGeo = buildLayeredBushGeometry();
    this.grassShortGeo = buildGrassBladeClumpGeometry('short');
    this.grassMedGeo = buildGrassBladeClumpGeometry('medium');
    this.grassTallGeo = buildGrassBladeClumpGeometry('tall');
    this.boulderGeo = buildBoulderGeometry();

    // Dynamic Outdoor Lighting Rig (Warm/Cool Sun-Moon Directional + Sky/Ground Hemisphere)
    this.hemiLight = new THREE.HemisphereLight(0xbcd8f0, 0x3b4834, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b5, 2.2);
    this.sunLight.position.set(35, 28, -42);
    this.sunLight.castShadow = true;
    this.shadowMapSize = initialProfile.shadowMapSize;
    this.sunLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 36;
    this.sunLight.shadow.camera.bottom = -36;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2.5;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Atmospheric Sky Dome with Sun, Moon, Stars & Drifting Clouds
    this.skyMat = createAtmosphericSkyMaterial();
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(360, 28, 18), this.skyMat);
    this.scene.add(this.skyMesh);

    // Build Fisherman's Home Yard Group («Дом рыбака»)
    this.homeGroup = new THREE.Group();
    this.homeGroup.visible = false;
    this.scene.add(this.homeGroup);
    this.buildHomeCourtyard();

    // Build Fishing World Group (Full 360° Open-World Lake / River Basin)
    setActiveBasinShape(initialWater.shapeType);
    this.fishingGroup = new THREE.Group();
    this.scene.add(this.fishingGroup);
    this.lakePropsGroup = new THREE.Group();
    this.fishingGroup.add(this.lakePropsGroup);
    this.crayfishTrapsGroup = new THREE.Group();
    this.fishingGroup.add(this.crayfishTrapsGroup);

    // Adjustable Night Headlamp (real SpotLight + subtle volumetric cone)
    this.headlampLight = new THREE.SpotLight(0xffe6b3, 0, 38, Math.PI / 4.2, 0.72, 1.4);
    this.headlampLight.castShadow = false;
    this.headlampTarget = new THREE.Object3D();
    this.scene.add(this.headlampLight, this.headlampTarget);
    this.headlampLight.target = this.headlampTarget;
    const beamConeGeo = new THREE.ConeGeometry(4.2, 16, 18, 1, true);
    beamConeGeo.translate(0, -8, 0);
    beamConeGeo.rotateX(Math.PI / 2);
    this.headlampBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c8,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.headlampBeamMesh = new THREE.Mesh(beamConeGeo, this.headlampBeamMat);
    this.headlampBeamMesh.visible = false;
    this.scene.add(this.headlampBeamMesh);

    // Secondary Feeder Rod on Forked Stand with Clip-On Brass Bell (Dual-Rod Fishing)
    this.secondaryFeederGroup = new THREE.Group();
    this.secondaryFeederGroup.position.set(2.35, 0.92, -0.55);
    this.secondaryFeederGroup.visible = false;

    const standMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.82 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a841, roughness: 0.25, metalness: 0.88 });
    const graphiteMat = new THREE.MeshStandardMaterial({ color: 0x22292d, roughness: 0.36, metalness: 0.45 });

    const frontStand = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.98, 6), standMat);
    frontStand.position.set(0, 0.42, -0.78);
    const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.18, 5), standMat);
    forkL.position.set(-0.055, 0.94, -0.78);
    forkL.rotation.z = 0.45;
    const forkR = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.18, 5), standMat);
    forkR.position.set(0.055, 0.94, -0.78);
    forkR.rotation.z = -0.45;
    const rearButtRest = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 0.56, 6), standMat);
    rearButtRest.position.set(0, 0.22, 0.48);

    this.secondaryRodPivot = new THREE.Group();
    this.secondaryRodPivot.position.set(0, 0.52, 0.48);
    this.secondaryRodPivot.rotation.x = 0.34;
    const rodButt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.58, 8), new THREE.MeshStandardMaterial({ color: 0x8e6b43, roughness: 0.85 }));
    rodButt.rotation.x = Math.PI / 2;
    rodButt.position.z = -0.18;
    const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.022, 3.15, 8), graphiteMat);
    rodShaft.rotation.x = Math.PI / 2;
    rodShaft.position.z = -1.95;
    const rodReel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 12), brassMat);
    rodReel.rotation.z = Math.PI / 2;
    rodReel.position.set(0, -0.075, -0.58);

    this.secondaryBellPivot = new THREE.Group();
    this.secondaryBellPivot.position.set(0, 0.0, -3.4);
    const bellCupL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), brassMat);
    bellCupL.position.set(-0.045, -0.075, 0);
    const bellCupR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), brassMat);
    bellCupR.position.set(0.045, -0.075, 0);
    const bellSpring = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), brassMat);
    bellSpring.position.set(0, -0.035, 0);
    this.secondaryBellLedMat = new THREE.MeshStandardMaterial({
      color: 0x7eff4b,
      emissive: 0x52ff1f,
      emissiveIntensity: 0.25,
      roughness: 0.16,
    });
    const bellLed = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), this.secondaryBellLedMat);
    bellLed.position.set(0, 0.044, 0);

    // High-visibility pulsing bite halo ring & vertical signal beacon above rod tip
    this.secondaryBiteHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.02, 8, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.secondaryBiteHalo.position.set(0, 0.06, 0);
    this.secondaryBiteHalo.visible = false;

    this.secondaryBiteBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.055, 1.35, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff8c2b,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.secondaryBiteBeacon.position.set(0, 0.72, 0);
    this.secondaryBiteBeacon.visible = false;

    this.secondaryBellPivot.add(
      bellSpring,
      bellCupL,
      bellCupR,
      bellLed,
      this.secondaryBiteHalo,
      this.secondaryBiteBeacon,
    );

    this.secondaryRodPivot.add(rodButt, rodShaft, rodReel, this.secondaryBellPivot);
    this.secondaryFeederGroup.add(frontStand, forkL, forkR, rearButtRest, this.secondaryRodPivot);
    this.fishingGroup.add(this.secondaryFeederGroup);

    this.secondaryLinePositions = new Float32Array(8 * 3);
    const secLineGeo = new THREE.BufferGeometry();
    const secLineAttr = new THREE.BufferAttribute(this.secondaryLinePositions, 3);
    secLineAttr.setUsage(THREE.DynamicDrawUsage);
    secLineGeo.setAttribute('position', secLineAttr);
    this.secondaryLine = new THREE.Line(
      secLineGeo,
      new THREE.LineBasicMaterial({ color: 0xe6f2dc, transparent: true, opacity: 0.65 }),
    );
    this.secondaryLine.frustumCulled = false;
    this.secondaryLine.visible = false;
    this.fishingGroup.add(this.secondaryLine);

    // Realistic GLSL Gerstner-Wave + Normal-Mapped Fresnel Water covering the entire 360° lake
    const waterSegs = this.isSoftwareGl ? 64 : 104;
    const waterGeo = new THREE.PlaneGeometry(176, 176, waterSegs, waterSegs);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = createRealisticWaterMaterial(this.textures.waterNormal);
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.set(LAKE_CENTER_X, 0, LAKE_CENTER_Z);
    this.fishingGroup.add(this.waterMesh);

    // High-Res 360° Vertex-Colored Sculpted Shoreline Terrain encircling the ENTIRE lake!
    const shoreSegs = this.isSoftwareGl ? 68 : 96;
    const shoreGeo = new THREE.PlaneGeometry(310, 310, shoreSegs, shoreSegs);
    shoreGeo.rotateX(-Math.PI / 2);
    const posAttr = shoreGeo.attributes.position as THREE.BufferAttribute;
    const shoreColors = new Float32Array(posAttr.count * 3);
    const lakeBedCol = new THREE.Color(0x3a372c);
    const wetBankCol = new THREE.Color(0x6e624c);
    const grassBankCol = new THREE.Color(0xc4d4b0);
    const forestFloorCol = new THREE.Color(0x889978);

    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const lz = posAttr.getZ(i);
      const worldX = lx + LAKE_CENTER_X;
      const worldZ = lz + LAKE_CENTER_Z;
      const y = shoreHeightAt(worldX, worldZ);
      posAttr.setY(i, y);

      if (y < -0.15) {
        _color.copy(lakeBedCol).lerp(wetBankCol, THREE.MathUtils.clamp((y + 1.4) / 1.25, 0, 1));
      } else if (y < 0.42) {
        _color.copy(wetBankCol).lerp(grassBankCol, THREE.MathUtils.clamp((y + 0.15) / 0.57, 0, 1));
      } else if (y < 2.2) {
        _color.copy(grassBankCol).lerp(forestFloorCol, THREE.MathUtils.clamp((y - 0.42) / 1.78, 0, 1));
      } else {
        _color.copy(forestFloorCol);
      }
      shoreColors[i * 3] = _color.r;
      shoreColors[i * 3 + 1] = _color.g;
      shoreColors[i * 3 + 2] = _color.b;
    }
    shoreGeo.setAttribute('color', new THREE.BufferAttribute(shoreColors, 3));
    shoreGeo.computeVertexNormals();

    this.shoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.textures.grassMap,
      normalMap: this.textures.grassNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.9,
      metalness: 0.02,
    });
    this.shoreMesh = new THREE.Mesh(shoreGeo, this.shoreMat);
    this.shoreMesh.position.set(LAKE_CENTER_X, 0, LAKE_CENTER_Z);
    this.shoreMesh.receiveShadow = true;
    this.fishingGroup.add(this.shoreMesh);

    // Photorealistic Craggy Forested Taiga Hills & Slate Mountain Ridges across the Lake
    const farShoreGeo = new THREE.PlaneGeometry(460, 140, 96, 32);
    farShoreGeo.rotateX(-Math.PI / 2);
    const farPos = farShoreGeo.attributes.position as THREE.BufferAttribute;
    const farCols = new Float32Array(farPos.count * 3);
    const cBank = new THREE.Color(0x102216);
    const cTaiga = new THREE.Color(0x1a3320);
    const cGranite = new THREE.Color(0x364148);
    const cMistPeak = new THREE.Color(0x61727d);
    for (let i = 0; i < farPos.count; i++) {
      const x = farPos.getX(i);
      const z = farPos.getZ(i);
      const depthBack = Math.max(0, -z + 52);
      // Multi-octave ridged mountain profile (natural craggy ridges, zero smooth plaster domes)
      const r1 = 1.0 - Math.abs(Math.sin(x * 0.017 + 0.55 + z * 0.006));
      const r2 = 1.0 - Math.abs(Math.sin(x * 0.043 - 1.15 - z * 0.014));
      const r3 = 1.0 - Math.abs(Math.sin(x * 0.095 + z * 0.032));
      const crag = Math.pow(r1, 1.65) * 20.5 + Math.pow(r2, 1.45) * 9.5 + r3 * 3.4;
      const macroValley = 0.62 + 0.38 * Math.sin(x * 0.009 + 1.2);
      const peakEnvelope = THREE.MathUtils.smoothstep(depthBack, 6, 98);
      const y = -1.2 + peakEnvelope * (6.5 + crag * macroValley) + depthBack * 0.065;
      farPos.setY(i, y);

      if (y < 4.5) {
        _color.copy(cBank).lerp(cTaiga, THREE.MathUtils.clamp((y + 0.5) / 5.0, 0, 1));
      } else if (y < 16.5) {
        _color.copy(cTaiga).lerp(cGranite, THREE.MathUtils.clamp((y - 9.5) / 7.5, 0, 1));
      } else {
        _color.copy(cGranite).lerp(cMistPeak, THREE.MathUtils.clamp((y - 16.5) / 14.0, 0, 1));
      }
      // Subtle sunlit slope shading variation for organic depth
      const microVar = (Math.sin(x * 0.17 + z * 0.13) * 0.045);
      _color.offsetHSL(0, 0, microVar);
      farCols[i * 3] = _color.r;
      farCols[i * 3 + 1] = _color.g;
      farCols[i * 3 + 2] = _color.b;
    }
    farShoreGeo.setAttribute('color', new THREE.BufferAttribute(farCols, 3));
    farShoreGeo.computeVertexNormals();
    const farShoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.textures.mountainMap,
      normalMap: this.textures.mountainNormal,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughness: 0.95,
      metalness: 0.02,
    });
    const farShore = new THREE.Mesh(farShoreGeo, farShoreMat);
    farShore.position.set(0, 0, -214);
    this.fishingGroup.add(farShore);

    // Handcrafted Wooden Pier with Real Sobel Normal Map + Galvanized Bucket + Slatted Crate + Lantern
    this.pierRig = createWoodenPier(
      this.textures.woodMap,
      this.textures.woodNormal,
      this.textures.galvanizedMap,
    );
    this.fishingGroup.add(this.pierRig.root);
    this.waterMat.uniforms.uLanternPos.value.copy(this.pierRig.lanternPosition);

    this.cabinRig = createLakesideCabin(
      this.textures.woodMap,
      this.textures.contactShadowMap,
      this.textures.woodNormal,
      this.textures.roofMap,
      this.textures.roofNormal,
      this.textures.rockMap,
      this.textures.rockNormal,
    );
    this.cabinRig.root.position.set(-14.5, shoreHeightAt(-14.5, 11.8), 11.8);
    this.cabinRig.root.rotation.y = 0.28;
    this.fishingGroup.add(this.cabinRig.root);

    // Cozy crackling shoreline campfire between pier entrance, NPC angler & log cabin
    const fireGroundY = Math.max(0.18, shoreHeightAt(-7.6, 8.2));
    this.campfirePos.set(-7.6, fireGroundY, 8.2);
    this.shoreCampfire = createShoreCampfire(
      this.textures.woodMap,
      this.textures.woodNormal,
      this.textures.rockMap,
      this.textures.rockNormal,
      this.textures.glowOrbMap,
    );
    this.shoreCampfire.root.position.copy(this.campfirePos);
    this.fishingGroup.add(this.shoreCampfire.root);

    // Pooled glowing campfire sparks/embers rising with corkscrew wind drift
    this.campfireSparkPositions = new Float32Array(this.campfireSparkCount * 3);
    this.campfireSparkVelocities = new Float32Array(this.campfireSparkCount * 3);
    this.campfireSparkLife = new Float32Array(this.campfireSparkCount);
    for (let i = 0; i < this.campfireSparkCount; i++) {
      this.campfireSparkPositions[i * 3 + 1] = -30;
      this.campfireSparkLife[i] = 0;
    }
    const sparkGeo = new THREE.BufferGeometry();
    const sparkAttr = new THREE.BufferAttribute(this.campfireSparkPositions, 3);
    sparkAttr.setUsage(THREE.DynamicDrawUsage);
    sparkGeo.setAttribute('position', sparkAttr);
    const sparkMat = new THREE.PointsMaterial({
      color: 0xffb347,
      map: this.textures.glowOrbMap,
      size: 0.16,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.campfireSparkPoints = new THREE.Points(sparkGeo, sparkMat);
    this.campfireSparkPoints.frustumCulled = false;
    this.fishingGroup.add(this.campfireSparkPoints);

    // Pooled soft campfire smoke wisps rising gently above the hanging kettle
    this.campfireSmokeGeo = new THREE.PlaneGeometry(0.85, 0.85);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xaab0b5,
        map: this.textures.mistPuffMap,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.campfireSmokeGeo, mat);
      mesh.visible = false;
      this.fishingGroup.add(mesh);
      this.campfireSmokePuffs.push({
        mesh,
        mat,
        age: 99,
        maxAge: 3.4,
        vx: 0,
        vy: 0.7,
        vz: 0,
        baseScale: 0.45,
        maxScale: 2.4,
      });
    }

    // Soft warm flickering rim light near rod & reel for night firelight reflections on tackle
    this.tackleFireLight = new THREE.PointLight(0xff8e34, 0, 4.2, 1.8);
    this.fishingGroup.add(this.tackleFireLight);

    // Lifelike moored wooden clinker rowboat («лодка-плоскодонка») floating in left cove off the pier head
    this.mooredBoat = createMooredRowboat(this.textures.woodMap, this.textures.woodNormal);
    this.mooredBoat.rotation.order = 'YXZ';
    this.mooredBoat.position.set(-5.2, 0.1, -13.4);
    this.mooredBoat.rotation.y = -2.45;
    this.fishingGroup.add(this.mooredBoat);

    // Sagging hemp mooring line tying the rowboat bow ring to the pier left bollard
    const mooringCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.84, 0.45, -11.75),
      new THREE.Vector3(-3.58, 0.34, -11.2),
      new THREE.Vector3(-3.32, 0.56, -10.65),
      new THREE.Vector3(-3.14, PIER_DECK_Y + 0.26, -10.18),
    ]);
    const mooringRope = new THREE.Mesh(
      new THREE.TubeGeometry(mooringCurve, 12, 0.018, 6, false),
      new THREE.MeshStandardMaterial({ color: 0x8a7554, roughness: 0.96 }),
    );
    mooringRope.castShadow = true;
    this.fishingGroup.add(mooringRope);

    // 3D Winter Ice Fishing Layer (hidden unless current water body is frozen)
    this.iceOverlayGroup = new THREE.Group();
    this.iceOverlayGroup.visible = false;
    this.iceSheetMesh = new THREE.Mesh(
      new THREE.CircleGeometry(130, 56),
      new THREE.MeshStandardMaterial({
        color: 0xdff1fc,
        roughness: 0.25,
        metalness: 0.06,
        transparent: true,
        opacity: 0.96,
      }),
    );
    this.iceSheetMesh.rotation.x = -Math.PI / 2;
    this.iceSheetMesh.position.set(0, 0.085, -24);
    this.iceSheetMesh.receiveShadow = true;
    this.iceOverlayGroup.add(this.iceSheetMesh);

    // Crisp snow-drift patches across the frozen lake surface
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9fd, roughness: 0.9 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + 0.18;
      const r = 8 + (i % 5) * 9.2;
      const drift = new THREE.Mesh(new THREE.CircleGeometry(2.8 + (i % 3) * 1.6, 14), snowMat);
      drift.rotation.x = -Math.PI / 2;
      drift.position.set(Math.cos(a) * r, 0.095, -24 + Math.sin(a) * r * 0.72);
      drift.scale.set(1.45, 0.72, 1);
      this.iceOverlayGroup.add(drift);
    }

    // Drilled ice hole («лунка») with dark icy water & natural flat slush snow collar
    this.iceHoleGroup = new THREE.Group();
    this.iceHoleGroup.visible = false;
    const holeWater = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 24),
      new THREE.MeshStandardMaterial({
        color: 0x061a24,
        roughness: 0.1,
        metalness: 0.32,
      }),
    );
    holeWater.rotation.x = -Math.PI / 2;
    holeWater.position.y = 0.115;
    const holeRim = new THREE.Mesh(
      new THREE.RingGeometry(0.44, 0.72, 24),
      new THREE.MeshStandardMaterial({ color: 0xbfdced, roughness: 0.65 }),
    );
    holeRim.rotation.x = -Math.PI / 2;
    holeRim.position.y = 0.108;
    const slushCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.08, 6, 24),
      snowMat,
    );
    slushCollar.rotation.x = Math.PI / 2;
    slushCollar.scale.set(1, 1, 0.28);
    slushCollar.position.y = 0.102;
    this.iceHoleGroup.add(holeWater, holeRim, slushCollar);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + (i % 2) * 0.2;
      const r = 0.68 + (i % 3) * 0.16;
      const chip = new THREE.Mesh(
        new THREE.CircleGeometry(0.08 + (i % 3) * 0.045, 7),
        snowMat,
      );
      chip.rotation.x = -Math.PI / 2;
      chip.position.set(Math.cos(a) * r, 0.104, Math.sin(a) * r);
      this.iceHoleGroup.add(chip);
    }
    this.iceOverlayGroup.add(this.iceHoleGroup);

    // Insulated winter cube fishing tent («зимняя палатка-куб»)
    this.iceTentGroup = new THREE.Group();
    this.iceTentGroup.visible = false;
    const tentBodyMat = new THREE.MeshStandardMaterial({ color: 0x1a567a, roughness: 0.68 });
    const tentStripeMat = new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.62 });
    const tentBox = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.95, 2.35), tentBodyMat);
    tentBox.position.y = 1.02;
    tentBox.castShadow = true;
    tentBox.receiveShadow = true;
    const tentRoof = new THREE.Mesh(new THREE.ConeGeometry(1.72, 0.44, 4), tentStripeMat);
    tentRoof.rotation.y = Math.PI / 4;
    tentRoof.position.y = 2.2;
    tentRoof.castShadow = true;
    const tentSkirt = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 2.6), snowMat);
    tentSkirt.position.y = 0.09;
    const tentDoor = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 1.48),
      new THREE.MeshStandardMaterial({ color: 0x0b1b24, roughness: 0.9 }),
    );
    tentDoor.position.set(0, 0.84, 1.19);
    const tentStripeFront = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.22, 2.38), tentStripeMat);
    tentStripeFront.position.y = 1.56;
    this.iceTentGroup.add(tentBox, tentRoof, tentSkirt, tentDoor, tentStripeFront);
    this.iceOverlayGroup.add(this.iceTentGroup);

    // Extra drilled holes container (for multiple tip-ups / holes)
    this.iceExtraHolesGroup = new THREE.Group();
    this.iceOverlayGroup.add(this.iceExtraHolesGroup);

    // Active 3D tip-ups («жерлицы») container
    this.iceTipUpsGroup = new THREE.Group();
    this.iceOverlayGroup.add(this.iceTipUpsGroup);

    // 3D Real-Time Spinning Ice Auger («ледобур»)
    this.iceAugerGroup = new THREE.Group();
    this.iceAugerGroup.visible = false;
    this.iceAugerSpinPivot = new THREE.Group();

    const augerMetalMat = new THREE.MeshStandardMaterial({
      color: 0x206f9e,
      roughness: 0.35,
      metalness: 0.65,
    });
    const augerSteelMat = new THREE.MeshStandardMaterial({
      color: 0xd0dce2,
      roughness: 0.22,
      metalness: 0.85,
    });
    const augerGripMat = new THREE.MeshStandardMaterial({
      color: 0xe66824,
      roughness: 0.72,
    });

    const augerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.55, 10), augerMetalMat);
    augerShaft.position.y = 0.78;
    augerShaft.castShadow = true;
    this.iceAugerSpinPivot.add(augerShaft);

    // Spiral flighting discs simulating helical auger screw
    for (let i = 0; i < 9; i++) {
      const blade = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.018, 6, 16, Math.PI * 1.45),
        augerMetalMat,
      );
      blade.rotation.x = Math.PI / 2 - 0.26;
      blade.rotation.z = i * 1.35;
      blade.position.y = 0.14 + i * 0.09;
      blade.castShadow = true;
      this.iceAugerSpinPivot.add(blade);
    }

    // Steel cutting blades at bottom tip
    const cutHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.075), augerSteelMat);
    cutHead.position.y = 0.04;
    const cutHead2 = cutHead.clone();
    cutHead2.rotation.y = Math.PI / 2;
    this.iceAugerSpinPivot.add(cutHead, cutHead2);

    // Ergonomic crank arms & orange rubber grips
    const armBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8), augerSteelMat);
    armBar.rotation.z = Math.PI / 2;
    armBar.position.set(0, 1.56, 0);
    const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.18, 10), augerGripMat);
    gripL.rotation.z = Math.PI / 2;
    gripL.position.set(-0.27, 1.56, 0);
    const gripR = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.18, 10), augerGripMat);
    gripR.rotation.z = Math.PI / 2;
    gripR.position.set(0.27, 1.56, 0);
    this.iceAugerSpinPivot.add(armBar, gripL, gripR);

    this.iceAugerGroup.add(this.iceAugerSpinPivot);
    // Flying ice-chip spray particles
    const chipMat = new THREE.MeshStandardMaterial({
      color: 0xf4fbff,
      roughness: 0.4,
      emissive: 0x3b657a,
      emissiveIntensity: 0.18,
    });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045 + (i % 3) * 0.015, 0), chipMat);
      mesh.visible = false;
      this.iceAugerGroup.add(mesh);
      this.iceAugerChips.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0 });
    }
    this.iceOverlayGroup.add(this.iceAugerGroup);
    this.fishingGroup.add(this.iceOverlayGroup);

    // Parked Player Vehicle grounded cleanly on lakeshore turnout
    this.parkedVehicleContainer = new THREE.Group();
    this.parkedVehicleContainer.position.set(11.0, shoreHeightAt(11.0, 9.2), 9.2);
    this.parkedVehicleContainer.rotation.y = -0.68;
    this.fishingGroup.add(this.parkedVehicleContainer);

    // Lifelike Human Angler + Rod + Bobber/Lure/Fish
    this.angler = createAnglerRig(this.textures);
    this.angler.root.position.copy(this.anglerPos);
    this.angler.root.rotation.y = this.anglerYaw;
    this.fishingGroup.add(this.angler.root);
    this.fishingGroup.add(
      this.angler.bobberMesh,
      this.angler.lureMesh,
      this.angler.feederMesh,
      this.angler.fishMesh,
    );

    // Dynamic 3D Fishing Line (DynamicDrawUsage for zero-stall per-frame VBO uploads)
    this.fishingLinePositions = new Float32Array(12 * 3);
    const lineGeo = new THREE.BufferGeometry();
    const linePosAttr = new THREE.BufferAttribute(this.fishingLinePositions, 3);
    linePosAttr.setUsage(THREE.DynamicDrawUsage);
    lineGeo.setAttribute('position', linePosAttr);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xeaf2ee, transparent: true, opacity: 0.72 });
    this.fishingLine = new THREE.Line(lineGeo, lineMat);
    this.fishingLine.frustumCulled = false;
    this.fishingGroup.add(this.fishingLine);

    // Expanding surface splash ring under bobber / fighting fish
    this.rippleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.28, 24),
      new THREE.MeshBasicMaterial({
        color: 0xeef8f8,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.rippleRing.rotation.x = -Math.PI / 2;
    this.rippleRing.position.y = 0.06;
    this.rippleRing.visible = false;
    this.fishingGroup.add(this.rippleRing);

    // Pooled GPU Water Splash Droplets (Cast Plop, Bite Strike, Fighting Fish Jumps)
    this.splashPositions = new Float32Array(this.splashCount * 3);
    this.splashVelocities = new Float32Array(this.splashCount * 3);
    this.splashLife = new Float32Array(this.splashCount);
    for (let i = 0; i < this.splashCount; i++) {
      this.splashPositions[i * 3 + 1] = -20; // parked below water when inactive
      this.splashLife[i] = 0;
    }
    const splashGeo = new THREE.BufferGeometry();
    const splashAttr = new THREE.BufferAttribute(this.splashPositions, 3);
    splashAttr.setUsage(THREE.DynamicDrawUsage);
    splashGeo.setAttribute('position', splashAttr);
    const splashMat = new THREE.PointsMaterial({
      color: 0xf0f8fc,
      map: this.textures.mistPuffMap,
      size: 0.26,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.splashPoints = new THREE.Points(splashGeo, splashMat);
    this.splashPoints.frustumCulled = false;
    this.scene.add(this.splashPoints);

    // Dedicated GPU Boat Water Spray Particles (Bow V-Spray, Chine Turn Spray, Stern Wake & Wave Slams)
    this.boatSprayPositions = new Float32Array(this.boatSprayCount * 3);
    this.boatSprayVelocities = new Float32Array(this.boatSprayCount * 3);
    this.boatSprayLife = new Float32Array(this.boatSprayCount);
    this.boatSprayMaxLife = new Float32Array(this.boatSprayCount);
    for (let i = 0; i < this.boatSprayCount; i++) {
      this.boatSprayPositions[i * 3 + 1] = -25;
      this.boatSprayLife[i] = 0;
      this.boatSprayMaxLife[i] = 0.6;
    }
    const boatSprayGeo = new THREE.BufferGeometry();
    const boatSprayAttr = new THREE.BufferAttribute(this.boatSprayPositions, 3);
    boatSprayAttr.setUsage(THREE.DynamicDrawUsage);
    boatSprayGeo.setAttribute('position', boatSprayAttr);
    const boatSprayMat = new THREE.PointsMaterial({
      color: 0xf4fbff,
      map: this.textures.mistPuffMap,
      size: 0.3,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    this.boatSprayPoints = new THREE.Points(boatSprayGeo, boatSprayMat);
    this.boatSprayPoints.frustumCulled = false;
    this.fishingGroup.add(this.boatSprayPoints);

    // Pooled Soft V-Wake Foam Puffs trailing behind the moving hull on the water surface
    this.boatWakePuffGeo = new THREE.PlaneGeometry(0.95, 1.45);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xeff8fc,
        map: this.textures.mistPuffMap,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.boatWakePuffGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.05;
      mesh.visible = false;
      this.fishingGroup.add(mesh);
      this.boatWakePuffs.push({
        mesh,
        mat,
        age: 99,
        maxAge: 1.5,
        vx: 0,
        vz: 0,
        baseScale: 0.55,
        maxScale: 2.3,
      });
    }

    // Pooled Ambient Water Surface Rings for Migrating Fish & Predator Hunting Splashes
    this.ambientRingGeo = new THREE.RingGeometry(0.18, 0.255, 28);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xeaf6f8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ambientRingGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, 0.068, -22);
      mesh.visible = false;
      this.fishingGroup.add(mesh);
      this.ambientRings.push({
        mesh,
        age: 99,
        maxAge: 2.2,
        maxScale: 5.5,
        baseOpacity: 0.48,
      });
    }

    // Ambient Wildlife: Soaring Lake Birds (Day) + Warm Fireflies over Reeds (Dusk/Night)
    this.birdsGroup = new THREE.Group();
    const birdMat = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.7, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(0.55, 0.16);
    wingGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const bird = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.position.x = -0.26;
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.position.x = 0.26;
      bird.add(leftWing, rightWing);
      bird.userData = {
        radius: 18 + i * 7.5,
        speed: 0.18 + (i % 3) * 0.055,
        height: 11 + (i % 4) * 3.2,
        phase: i * 1.15,
      };
      this.birdMeshes.push(bird);
      this.birdsGroup.add(bird);
    }
    this.fishingGroup.add(this.birdsGroup);

    this.fireflyPositions = new Float32Array(this.fireflyCount * 3);
    for (let i = 0; i < this.fireflyCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.fireflyPositions[i * 3] = side * (4 + Math.random() * 24);
      this.fireflyPositions[i * 3 + 1] = 0.7 + Math.random() * 2.4;
      this.fireflyPositions[i * 3 + 2] = 4 - Math.random() * 20;
    }
    const ffGeo = new THREE.BufferGeometry();
    const ffAttr = new THREE.BufferAttribute(this.fireflyPositions, 3);
    ffAttr.setUsage(THREE.DynamicDrawUsage);
    ffGeo.setAttribute('position', ffAttr);
    const ffMat = new THREE.PointsMaterial({
      color: 0xffe478,
      map: this.textures.glowOrbMap,
      size: 0.42,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.firefliesPoints = new THREE.Points(ffGeo, ffMat);
    this.firefliesPoints.frustumCulled = false;
    this.fishingGroup.add(this.firefliesPoints);

    // Subtle drifting morning/dusk mist puffs hovering gently above the distant cove water
    this.shoreMistPositions = new Float32Array(this.shoreMistCount * 3);
    for (let i = 0; i < this.shoreMistCount; i++) {
      this.shoreMistPositions[i * 3] = (Math.random() - 0.5) * 110;
      this.shoreMistPositions[i * 3 + 1] = 1.6 + Math.random() * 2.4;
      this.shoreMistPositions[i * 3 + 2] = -26 - Math.random() * 75;
    }
    const mistGeo = new THREE.BufferGeometry();
    const mistAttr = new THREE.BufferAttribute(this.shoreMistPositions, 3);
    mistAttr.setUsage(THREE.DynamicDrawUsage);
    mistGeo.setAttribute('position', mistAttr);
    const mistMat = new THREE.PointsMaterial({
      color: 0xf4f8fa,
      map: this.textures.mistPuffMap,
      size: 16.5,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.shoreMistPoints = new THREE.Points(mistGeo, mistMat);
    this.shoreMistPoints.frustumCulled = false;
    this.fishingGroup.add(this.shoreMistPoints);

    // Build Open-World Off-Road Driving Group
    this.drivingGroup = new THREE.Group();
    this.drivingGroup.visible = false;
    this.scene.add(this.drivingGroup);
    this.roadPropsGroup = new THREE.Group();
    this.drivingGroup.add(this.roadPropsGroup);

    // Subdivided winding road strip dynamically sculpted to roadCenterX(z) & driveTerrainHeightAt
    this.roadGeo = new THREE.PlaneGeometry(11.6, 860, 12, 160);
    this.roadGeo.rotateX(-Math.PI / 2);
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.roadMaps.asphalt,
      normalMap: this.textures.roadNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.85,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.roadMesh = new THREE.Mesh(this.roadGeo, this.roadMat);
    this.roadMesh.position.set(0, 0, -390);
    this.roadMesh.receiveShadow = true;
    this.drivingGroup.add(this.roadMesh);

    // Wide open-world countryside/forest ground dynamically sculpted with ditches, ruts & hills
    const sgSegX = this.isSoftwareGl ? 36 : 52;
    const sgSegZ = this.isSoftwareGl ? 88 : 132;
    this.roadSideGroundGeo = new THREE.PlaneGeometry(210, 920, sgSegX, sgSegZ);
    this.roadSideGroundGeo.rotateX(-Math.PI / 2);
    const sgColors = new Float32Array(this.roadSideGroundGeo.attributes.position.count * 3);
    sgColors.fill(1);
    this.roadSideGroundGeo.setAttribute('color', new THREE.BufferAttribute(sgColors, 3));
    const sideGroundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.textures.grassMap,
      normalMap: this.textures.grassNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.92,
    });
    this.roadSideGround = new THREE.Mesh(this.roadSideGroundGeo, sideGroundMat);
    this.roadSideGround.position.set(0, 0, -390);
    this.roadSideGround.receiveShadow = true;
    this.drivingGroup.add(this.roadSideGround);

    // Rustic Rounded Log Camp Gate Arch at Destination (non-boxy!)
    this.finishArch = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x6b4d31,
      map: this.textures.woodMap,
      roughness: 0.88,
    });
    const roofTimberMat = new THREE.MeshStandardMaterial({ color: 0x354a3a, roughness: 0.78 });
    const signMat = new THREE.MeshStandardMaterial({ color: 0xc98f32, roughness: 0.55 });
    [-7.6, 7.6].forEach((px) => {
      const logPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 6.4, 10), pillarMat);
      logPillar.position.set(px, 3.2, 0);
      logPillar.castShadow = true;
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 8), pillarMat);
      brace.position.set(px - Math.sign(px) * 0.9, 5.1, 0);
      brace.rotation.z = Math.sign(px) * 0.78;
      this.finishArch.add(logPillar, brace);
    });
    const crossLog = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 16.8, 10), pillarMat);
    crossLog.rotation.z = Math.PI / 2;
    crossLog.position.set(0, 6.1, 0);
    crossLog.castShadow = true;
    const gableRoofL = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.14, 1.35), roofTimberMat);
    gableRoofL.position.set(0, 6.65, 0.55);
    gableRoofL.rotation.x = 0.42;
    const gableRoofR = gableRoofL.clone();
    gableRoofR.position.z = -0.55;
    gableRoofR.rotation.x = -0.42;
    const banner = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 8.2, 4, 8), signMat);
    banner.rotation.z = Math.PI / 2;
    banner.scale.set(1, 1, 0.35);
    banner.position.set(0, 5.45, 0);
    this.finishArch.add(crossLog, gableRoofL, gableRoofR, banner);
    this.drivingGroup.add(this.finishArch);

    // Full Open-World Multi-Water Countryside Ground + Branching Road Network + 3D Signposts
    this.buildOpenWorldGround();
    this.openWorldRoadsGroup = new THREE.Group();
    this.openWorldRoadsGroup.visible = false;
    this.drivingGroup.add(this.openWorldRoadsGroup);

    // Weather Precipitation Particles (Rain / Snow)
    this.weatherPositions = new Float32Array(this.weatherCount * 3);
    for (let i = 0; i < this.weatherCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 70;
      this.weatherPositions[i * 3 + 1] = Math.random() * 28;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const wGeo = new THREE.BufferGeometry();
    const wAttr = new THREE.BufferAttribute(this.weatherPositions, 3);
    wAttr.setUsage(THREE.DynamicDrawUsage);
    wGeo.setAttribute('position', wAttr);
    const wMat = new THREE.PointsMaterial({
      color: 0xd8e6f2,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
    });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.weatherPoints.frustumCulled = false;
    this.scene.add(this.weatherPoints);

    // Initial environment, vehicle & dynamic day-night lighting
    this.rebuildWaterEnvironment(initialWater);
    this.setVehicleClass(initialVehicle);
    this.updateDynamicAtmosphere();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastFrameMs = performance.now();
    this.tick();
  }

  /**
   * Builds the Fisherman's Home Courtyard («Дом рыбака») where every expedition begins:
   * timber cottage, tackle workbench, woodpile, wooden yard fence with open driveway gate,
   * dirt lane leading out into the forest, birch/pine village grove, and parked player vehicle.
   */
  private buildHomeCourtyard(): void {
    this.homeObstacles = createHomeObstacles();

    // Sculpted village meadow & sandy gravel courtyard with dirt lane leading north (z < -6)
    const groundGeo = new THREE.PlaneGeometry(124, 124, 48, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position as THREE.BufferAttribute;
    const gCols = new Float32Array(gPos.count * 3);
    const yardDirtCol = new THREE.Color(0xb8a383);
    const meadowCol = new THREE.Color(0xc5d6ae);
    const outerWoodCol = new THREE.Color(0x8ea07c);

    for (let i = 0; i < gPos.count; i++) {
      const x = gPos.getX(i);
      const z = gPos.getZ(i);
      gPos.setY(i, homeGroundY(x, z));
      const inCourtyard = Math.hypot(x - 1.5, z + 0.5) < 11.5;
      const onDirtLane = z < -5 && Math.abs(x - 2.2) < 4.6;
      const dist = Math.hypot(x, z);
      if (inCourtyard || onDirtLane) {
        _color.copy(yardDirtCol);
      } else if (dist < 24) {
        _color.copy(meadowCol);
      } else {
        _color.copy(meadowCol).lerp(outerWoodCol, THREE.MathUtils.clamp((dist - 24) / 28, 0, 1));
      }
      gCols[i * 3] = _color.r;
      gCols[i * 3 + 1] = _color.g;
      gCols[i * 3 + 2] = _color.b;
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(gCols, 3));
    groundGeo.computeVertexNormals();
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.textures.grassMap,
      normalMap: this.textures.grassNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.92,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = true;
    this.homeGroup.add(groundMesh);

    // Packed dirt village road leading out from the courtyard gate into the wild forest
    const laneGeo = new THREE.PlaneGeometry(7.2, 62, 4, 24);
    laneGeo.rotateX(-Math.PI / 2);
    const lPos = laneGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < lPos.count; i++) {
      const wx = lPos.getX(i) + 2.2;
      const wz = lPos.getZ(i) - 34;
      lPos.setY(i, homeGroundY(wx, wz) + 0.04);
    }
    laneGeo.computeVertexNormals();
    const laneMesh = new THREE.Mesh(
      laneGeo,
      new THREE.MeshStandardMaterial({
        color: 0xd4c5ad,
        map: this.textures.roadMaps.dirt,
        normalMap: this.textures.roadNormal,
        roughness: 0.92,
      }),
    );
    laneMesh.position.set(2.2, 0, -34);
    laneMesh.receiveShadow = true;
    this.homeGroup.add(laneMesh);

    // Fisherman's Cozy Timber House (reuses handcrafted log cabin rig with porch lantern!)
    this.homeCabinRig = createLakesideCabin(
      this.textures.woodMap,
      this.textures.contactShadowMap,
      this.textures.woodNormal,
      this.textures.roofMap,
      this.textures.roofNormal,
      this.textures.rockMap,
      this.textures.rockNormal,
    );
    this.homeCabinRig.root.position.set(-8.5, homeGroundY(-8.5, 4.5), 4.5);
    this.homeCabinRig.root.rotation.y = 0.14;
    this.homeGroup.add(this.homeCabinRig.root);

    // Wooden Tackle Workbench & Crate beside the porch (-3.2, 6.2)
    const benchGroup = new THREE.Group();
    const woodBenchMat = new THREE.MeshStandardMaterial({
      color: 0x8b6743,
      map: this.textures.woodMap,
      normalMap: this.textures.woodNormal,
      roughness: 0.86,
    });
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.85), woodBenchMat);
    tableTop.position.set(0, 0.86, 0);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    benchGroup.add(tableTop);
    for (const [lx, lz] of [
      [-0.74, -0.32],
      [0.74, -0.32],
      [-0.74, 0.32],
      [0.74, 0.32],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.86, 0.1), woodBenchMat);
      leg.position.set(lx, 0.43, lz);
      leg.castShadow = true;
      benchGroup.add(leg);
    }
    const tackleBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.28, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x2f5f4f, roughness: 0.55, metalness: 0.2 }),
    );
    tackleBox.position.set(-0.28, 1.05, 0.04);
    tackleBox.castShadow = true;
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.15, 0.34, 12),
      new THREE.MeshStandardMaterial({ color: 0xc2c8cc, map: this.textures.galvanizedMap, roughness: 0.45, metalness: 0.55 }),
    );
    bucket.position.set(0.42, 1.08, -0.05);
    bucket.castShadow = true;
    benchGroup.add(tackleBox, bucket);
    benchGroup.position.set(-3.2, homeGroundY(-3.2, 6.2), 6.2);
    benchGroup.rotation.y = 0.22;
    this.homeGroup.add(benchGroup);

    // Stacked Birch/Pine Firewood Shed (-11.8, -4.8)
    const shedGroup = new THREE.Group();
    const logMat = new THREE.MeshStandardMaterial({ color: 0x7b5c3e, map: this.textures.pineBarkMap, roughness: 0.94 });
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 1.25, 7), logMat);
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 0.16 + row * 0.25, -0.8 + col * 0.36);
        log.castShadow = true;
        shedGroup.add(log);
      }
    }
    const shedRoof = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.12, 2.7),
      new THREE.MeshStandardMaterial({ color: 0x4b3c30, map: this.textures.roofMap, roughness: 0.88 }),
    );
    shedRoof.position.set(0, 1.68, 0);
    shedRoof.rotation.z = 0.18;
    shedRoof.castShadow = true;
    shedGroup.add(shedRoof);
    shedGroup.position.set(-11.8, homeGroundY(-11.8, -4.8), -4.8);
    this.homeGroup.add(shedGroup);

    // Rustic Wooden Yard Fence with Wide Open Driveway Gate leading North
    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0x795d40,
      map: this.textures.woodMap,
      roughness: 0.9,
    });
    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const midX = (x1 + x2) * 0.5;
      const midZ = (z1 + z2) * 0.5;
      const yaw = Math.atan2(x2 - x1, z2 - z1);
      const y = homeGroundY(midX, midZ);
      for (const railY of [0.45, 0.96]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, len), fenceMat);
        rail.position.set(midX, y + railY, midZ);
        rail.rotation.y = yaw;
        rail.castShadow = true;
        this.homeGroup.add(rail);
      }
      const posts = Math.max(2, Math.round(len / 2.6) + 1);
      for (let p = 0; p < posts; p++) {
        const t = p / (posts - 1);
        const px = THREE.MathUtils.lerp(x1, x2, t);
        const pz = THREE.MathUtils.lerp(z1, z2, t);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.25, 7), fenceMat);
        post.position.set(px, homeGroundY(px, pz) + 0.6, pz);
        post.castShadow = true;
        this.homeGroup.add(post);
      }
    };
    addFenceSpan(-15, -11.5, -2.5, -11.5); // North-west wing (gate opens x in [-2.5, 10.5])
    addFenceSpan(10.5, -11.5, 15.5, -11.5); // North-east wing
    addFenceSpan(15.5, -11.5, 15.5, 13.5); // East fence
    addFenceSpan(-15, 13.5, 15.5, 13.5); // South fence
    addFenceSpan(-15, -11.5, -15, 13.5); // West fence

    // Parked Player Vehicle right in the home driveway facing the open forest road!
    this.homeVehicleContainer = new THREE.Group();
    this.homeVehicleContainer.position.set(6.8, homeGroundY(6.8, -4.2), -4.2);
    this.homeVehicleContainer.rotation.y = Math.PI - 0.35;
    this.homeGroup.add(this.homeVehicleContainer);

    // Steel 200L Expedition Fuel Drum & Hand Rotary Pump beside firewood shed (-9.8, -5.4)
    const drumGroup = new THREE.Group();
    const drumMat = new THREE.MeshStandardMaterial({ color: 0x2f533c, roughness: 0.48, metalness: 0.52 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xbcc4c9,
      map: this.textures.galvanizedMap,
      roughness: 0.38,
      metalness: 0.78,
    });
    const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 16), drumMat);
    drumBody.position.y = 0.44;
    drumBody.castShadow = true;
    drumGroup.add(drumBody);
    [0.24, 0.64].forEach((ry) => {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.302, 0.014, 6, 16), drumMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      drumGroup.add(rib);
    });
    const pumpPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8), steelMat);
    pumpPipe.position.set(0.1, 1.06, 0);
    const pumpSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), steelMat);
    pumpSpout.rotation.z = Math.PI / 2.6;
    pumpSpout.position.set(0.2, 1.24, 0);
    drumGroup.add(pumpPipe, pumpSpout);
    drumGroup.position.set(-9.8, homeGroundY(-9.8, -5.4), -5.4);
    this.homeGroup.add(drumGroup);

    // Single-Axle Galvanized Utility & Boat-Gear Trailer parked neatly along east fence (12.4, 4.8)
    const trailer = new THREE.Group();
    const trBedMat = new THREE.MeshStandardMaterial({ color: 0x3b4045, roughness: 0.65, metalness: 0.45 });
    const trTireMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.tireTreadMap,
      normalMap: this.textures.tireTreadNormal,
      roughness: 0.9,
    });
    const trSideWallMat = new THREE.MeshStandardMaterial({ color: 0x181a1b, roughness: 0.9 });
    const trFloor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 2.35), trBedMat);
    trFloor.position.set(0, 0.42, 0);
    trFloor.castShadow = true;
    trailer.add(trFloor);
    [-0.69, 0.69].forEach((sx) => {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 2.35), steelMat);
      sidePanel.position.set(sx, 0.6, 0);
      sidePanel.castShadow = true;
      trailer.add(sidePanel);
      // Trailer wheel + fender
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.19, 18), trTireMat);
      tw.rotation.z = Math.PI / 2;
      tw.position.set(sx + Math.sign(sx) * 0.12, 0.28, 0.05);
      tw.castShadow = true;
      const trRim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 12), steelMat);
      trRim.rotation.z = Math.PI / 2;
      trRim.position.copy(tw.position);
      const trArch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 12, Math.PI), steelMat);
      trArch.rotation.y = Math.PI / 2;
      trArch.position.set(sx + Math.sign(sx) * 0.12, 0.3, 0.05);
      trailer.add(tw, trRim, trArch);
    });
    [1.15, -1.15].forEach((ez) => {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.34, 0.05), steelMat);
      gate.position.set(0, 0.6, ez);
      trailer.add(gate);
    });
    // A-frame drawbar tongue & jockey wheel
    [-1, 1].forEach((s) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.15), steelMat);
      bar.position.set(s * 0.26, 0.38, -1.62);
      bar.rotation.y = s * 0.24;
      trailer.add(bar);
    });
    const jockeyPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), steelMat);
    jockeyPost.position.set(0, 0.26, -1.96);
    const jockeyWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), trSideWallMat);
    jockeyWheel.rotation.z = Math.PI / 2;
    jockeyWheel.position.set(0, 0.09, -1.96);
    trailer.add(jockeyPost, jockeyWheel);
    trailer.position.set(12.4, homeGroundY(12.4, 4.8), 4.8);
    trailer.rotation.y = -0.18;
    this.homeGroup.add(trailer);

    // Village Birch & Pine Grove surrounding the homestead
    const hash01 = (n: number) => {
      const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
      return s - Math.floor(s);
    };
    const addHomeTrees = (broadleaf: boolean, count: number, seed: number) => {
      const trunkMat = new THREE.MeshStandardMaterial({
        color: broadleaf ? 0xdad9d0 : 0xded8ce,
        map: broadleaf ? this.textures.birchBarkMap : this.textures.pineBarkMap,
        normalMap: broadleaf ? null : this.textures.pineBarkNormal,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughness: 0.93,
      });
      const canopyMat = new THREE.MeshStandardMaterial({
        color: broadleaf ? 0xc2d4aa : 0x9ab08e,
        map: broadleaf ? this.textures.birchTwigClusterMap : this.textures.pineBoughSprayMap,
        vertexColors: true,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
        roughness: 0.91,
        envMapIntensity: 0.22,
      });
      applyWindSway(canopyMat, this.windTimeUniform, 0.04, 1.5, this.windStrengthUniform);
      const trunks = new THREE.InstancedMesh(
        broadleaf ? this.birchTrunkGeo : this.pineTrunkGeo,
        trunkMat,
        count,
      );
      const canopies = new THREE.InstancedMesh(
        broadleaf ? this.birchCanopyGeo : this.pineCanopyGeo,
        canopyMat,
        count,
      );
      trunks.castShadow = true;
      trunks.receiveShadow = true;
      canopies.castShadow = true;
      canopies.receiveShadow = true;
      let idx = 0;
      for (let i = 0; i < count; i++) {
        const k = i + seed;
        const angle = hash01(k * 2.17) * Math.PI * 2;
        const r = 17.5 + hash01(k * 3.71) * 38;
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        // Keep north dirt road clear!
        if (z < -8 && Math.abs(x - 2.2) < 6.8) continue;
        const s = 0.88 + hash01(k * 5.3) * 0.68;
        const sx = s * (0.88 + hash01(k * 6.1) * 0.26);
        const sy = s * (0.84 + hash01(k * 6.7) * 0.36);
        const y = homeGroundY(x, z) - 0.1;
        _v1.set(x, y, z);
        _euler.set(
          (hash01(k * 10.3) - 0.5) * 0.06,
          hash01(k * 7.1) * Math.PI * 2,
          (hash01(k * 11.7) - 0.5) * 0.06,
        );
        _quat.setFromEuler(_euler);
        _scale.set(sx, sy, sx);
        _mat.compose(_v1, _quat, _scale);
        canopies.setMatrixAt(idx, _mat);
        trunks.setMatrixAt(idx, _mat);
        _color.setHex(0xffffff).offsetHSL(
          (hash01(k * 8.3) - 0.5) * 0.035,
          (hash01(k * 9.3) - 0.5) * 0.08,
          (hash01(k * 8.9) - 0.5) * 0.11,
        );
        canopies.setColorAt(idx, _color);
        idx++;
        if (r < 45) {
          this.homeObstacles.push({ kind: 'circle', x, z, radius: 0.36 * sx });
        }
      }
      trunks.count = idx;
      canopies.count = idx;
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      canopies.computeBoundingSphere();
      this.homeGroup.add(trunks, canopies);
    };
    addHomeTrees(true, 46, 701);
    addHomeTrees(false, 64, 901);

    // Multi-height 3D curved grass clumps around the fence & meadow edge
    const hGrassSpecs: Array<{
      geo: THREE.BufferGeometry;
      count: number;
      seed: number;
      sway: number;
      minR: number;
      spanR: number;
      scaleMin: number;
      scaleSpan: number;
      hStretch: number;
    }> = [
      { geo: this.grassShortGeo, count: 190, seed: 1101, sway: 0.09, minR: 9.2, spanR: 28, scaleMin: 0.85, scaleSpan: 0.55, hStretch: 1.0 },
      { geo: this.grassMedGeo, count: 150, seed: 1301, sway: 0.14, minR: 11.0, spanR: 26, scaleMin: 0.82, scaleSpan: 0.62, hStretch: 1.05 },
      { geo: this.grassTallGeo, count: 72, seed: 1501, sway: 0.19, minR: 13.5, spanR: 23, scaleMin: 0.78, scaleSpan: 0.58, hStretch: 1.12 },
    ];
    for (const tier of hGrassSpecs) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xf4f2e8,
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.76,
        envMapIntensity: 0.3,
      });
      applyWindSway(mat, this.windTimeUniform, tier.sway, 0.02, this.windStrengthUniform, 1.55);
      const mesh = new THREE.InstancedMesh(tier.geo, mat, tier.count);
      mesh.receiveShadow = true;
      let gi = 0;
      for (let i = 0; i < tier.count * 2 && gi < tier.count; i++) {
        const k = tier.seed + i * 3.17;
        const a = hash01(k * 4.3) * Math.PI * 2;
        const r = tier.minR + hash01(k * 6.1) * tier.spanR;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (z < -6 && Math.abs(x - 2.2) < 5.2) continue;
        if (Math.hypot(x - -8.5, z - 4.5) < 5.2) continue;
        const patch = grassDensityNoise(x, z, tier.seed * 0.01);
        if (patch < 0.24 && hash01(k * 9.1) > 0.35) continue;
        const sw = (tier.scaleMin + hash01(k * 8.7) * tier.scaleSpan) * (0.85 + patch * 0.3);
        const sh = sw * (0.76 + hash01(k * 5.9) * 0.65) * tier.hStretch * (0.82 + patch * 0.38);
        _v1.set(x, homeGroundY(x, z) - 0.03, z);
        _euler.set(
          (hash01(k * 2.1) - 0.5) * 0.14,
          hash01(k * 3.1) * Math.PI * 2,
          (hash01(k * 2.7) - 0.5) * 0.14,
        );
        _quat.setFromEuler(_euler);
        _scale.set(sw, sh, sw);
        _mat.compose(_v1, _quat, _scale);
        mesh.setMatrixAt(gi, _mat);
        _color.setHex(0xffffff).offsetHSL(
          (hash01(k * 7.1) - 0.5) * 0.045,
          (hash01(k * 7.7) - 0.5) * 0.1,
          (hash01(k * 5.1) - 0.5) * 0.16,
        );
        mesh.setColorAt(gi++, _color);
      }
      mesh.count = gi;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.homeGroup.add(mesh);
    }
  }

  private applyPixelRatio(dpr: number): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
    if (this.smaaPass) {
      this.smaaPass.setSize(Math.floor(w * dpr), Math.floor(h * dpr));
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w / 2), Math.floor(h / 2));
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const pr = this.renderer.getPixelRatio();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.smaaPass) {
      this.smaaPass.setSize(Math.floor(w * pr), Math.floor(h * pr));
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w / 2), Math.floor(h / 2));
    }
  }

  public setShellState(state: AppShellState): void {
    this.shellState = state;
    if (state === 'playing') {
      this.fixedLoop.reset();
      this.lastFrameMs = performance.now();
    }
  }

  public setCameraMode(mode: CameraMode): void {
    if (this.cameraMode !== mode) {
      this.cameraMode = mode;
      this.driveCameraSnap = true;
    }
  }

  public setPhotoMode(enabled: boolean, focusM = 12, aperture = 0.0016): void {
    this.photoMode = enabled;
    this.photoFocusM = focusM;
    this.photoAperture = aperture;
    if (this.bokehPass) {
      this.bokehPass.enabled = enabled && aperture > 0.0001;
      const uniforms = this.bokehPass.uniforms as Record<string, { value: number }>;
      if (uniforms.focus) uniforms.focus.value = focusM;
      if (uniforms.aperture) uniforms.aperture.value = aperture;
    }
    this.container.dataset.photomode = enabled ? '1' : '0';
  }

  public updatePhotoFocus(focusM: number, aperture: number): void {
    this.photoFocusM = focusM;
    this.photoAperture = aperture;
    if (this.bokehPass) {
      this.bokehPass.enabled = this.photoMode && aperture > 0.0001;
      const uniforms = this.bokehPass.uniforms as Record<string, { value: number }>;
      if (uniforms.focus) uniforms.focus.value = focusM;
      if (uniforms.aperture) uniforms.aperture.value = aperture;
    }
  }

  /**
   * Renders one fresh frame synchronously and exports a crisp PNG data URL for Photo Mode
   * without needing preserveDrawingBuffer: true during normal gameplay.
   */
  public capturePhotoDataUrl(): string {
    this.skyMesh.position.copy(this.camera.position);
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return this.renderer.domElement.toDataURL('image/png');
  }

  public triggerWaterSplash(strength = 1.0): void {
    this.spawnSplashBurst(this.lurePos.x, 0.1, this.lurePos.z, strength);
  }

  public triggerStrikeImpulse(isSpinning: boolean): void {
    this.strikeKick = Math.max(this.strikeKick, isSpinning ? 1.0 : 0.45);
    this.cameraShake = Math.max(this.cameraShake, isSpinning ? 0.9 : 0.2);
    this.spawnSplashBurst(this.lurePos.x, 0.1, this.lurePos.z, isSpinning ? 1.15 : 0.85);
  }

  public triggerFalseStrike(): void {
    this.falseStrikeKick = 1.0;
    this.spawnSplashBurst(this.lurePos.x, 0.08, this.lurePos.z, 0.52);
  }

  public triggerLandingNetScoop(): void {
    this.landingNetAnim = 1.0;
    this.spawnSplashBurst(this.lurePos.x, 0.14, this.lurePos.z, 1.15);
  }

  public getLureWorldPosition(): { x: number; z: number } {
    return { x: this.lurePos.x, z: this.lurePos.z };
  }

  public getCurrentSampleAtLure(): CurrentSample {
    return getRiverCurrentVector(this.lurePos.x, this.lurePos.z, this.currentWater);
  }

  private attachSwipeLookListeners(): void {
    const dom = this.renderer.domElement;
    this.boundPointerDown = (e: PointerEvent) => {
      if (this.shellState !== 'playing') return;
      if (this.sceneMode === 'driving') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.dragPointerId = e.pointerId;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      dom.style.cursor = 'grabbing';
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
    };

    this.boundPointerMove = (e: PointerEvent) => {
      if (this.dragPointerId !== e.pointerId) return;
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      if (this.shellState !== 'playing' || this.sceneMode === 'driving') return;

      const yawScale = 0.0052 * this.touchSensitivity;
      const pitchScale = 0.0038 * this.touchSensitivity;

      if (this.sceneMode === 'spearfishing') {
        this.spearYaw -= dx * yawScale;
        this.spearPitch = THREE.MathUtils.clamp(this.spearPitch - dy * pitchScale, -0.85, 0.85);
      } else if (this.sceneMode === 'home') {
        this.anglerYaw = wrapAngleTwoPi(this.anglerYaw - dx * yawScale);
        this.anglerPitch = THREE.MathUtils.clamp(
          this.anglerPitch - dy * pitchScale,
          MIN_LOOK_PITCH,
          MAX_LOOK_PITCH,
        );
      } else {
        // Fishing mode: drag right => turn right (natural swipe-to-look)
        if (this.fishingSync.phase === 'idle') {
          this.anglerYaw = wrapAngleTwoPi(this.anglerYaw - dx * yawScale);
        } else {
          this.lookYawOffset = THREE.MathUtils.clamp(
            this.lookYawOffset - dx * yawScale,
            -Math.PI,
            Math.PI,
          );
        }
        this.anglerPitch = THREE.MathUtils.clamp(
          this.anglerPitch - dy * pitchScale,
          MIN_LOOK_PITCH,
          MAX_LOOK_PITCH,
        );
      }
    };

    this.boundPointerUp = (e: PointerEvent) => {
      if (this.dragPointerId !== e.pointerId) return;
      this.dragPointerId = null;
      dom.style.cursor = 'grab';
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };

    dom.addEventListener('pointerdown', this.boundPointerDown);
    dom.addEventListener('pointermove', this.boundPointerMove);
    dom.addEventListener('pointerup', this.boundPointerUp);
    dom.addEventListener('pointercancel', this.boundPointerUp);
  }

  public getAimedCastPosition(distanceM: number): { x: number; z: number } {
    const activeYaw =
      this.fishingSync.phase === 'idle' || this.fishingSync.phase === 'charging'
        ? this.anglerYaw
        : this.castYaw;
    const effDist = Math.max(6, distanceM * 0.85);
    const tx = this.anglerPos.x + Math.sin(activeYaw) * effDist;
    const tz = this.anglerPos.z + Math.cos(activeYaw) * effDist;
    if (isPointOverWater(tx, tz, 1.0)) {
      return { x: tx, z: tz };
    }
    const toWaterYaw = directionTowardLakeWater(this.anglerPos.x, this.anglerPos.z);
    return {
      x: this.anglerPos.x + Math.sin(toWaterYaw) * effDist,
      z: this.anglerPos.z + Math.cos(toWaterYaw) * effDist,
    };
  }

  public getPanForWorldPoint(x: number, z: number): number {
    this.camera.getWorldDirection(_v1);
    return computeSpatialAudioPan(
      this.camera.position.x,
      this.camera.position.z,
      _v1.x,
      _v1.z,
      x,
      z,
    );
  }

  /**
   * Renders live surface rings from rising peaceful fish schools or dramatic
   * hunting boils + water droplet sprays when a predator ambushes baitfish!
   */
  public spawnSurfaceActivity(
    kind: 'fish_ring' | 'predator_splash',
    x: number,
    z: number,
    intensity = 1.0,
  ): void {
    if (this.sceneMode !== 'fishing' || this.disposed) return;

    const ringCount = kind === 'predator_splash' ? 3 : 2;
    for (let r = 0; r < ringCount; r++) {
      const slot = this.ambientRings[this.ambientRingCursor];
      this.ambientRingCursor = (this.ambientRingCursor + 1) % this.ambientRings.length;
      slot.age = -r * (kind === 'predator_splash' ? 0.18 : 0.28);
      slot.maxAge = (kind === 'predator_splash' ? 2.4 : 2.8) * (0.9 + intensity * 0.2);
      slot.maxScale = (kind === 'predator_splash' ? 9.5 : 6.2) * (0.85 + intensity * 0.25);
      slot.baseOpacity = kind === 'predator_splash' ? 0.68 : 0.44;
      slot.mesh.position.set(x, 0.068 + r * 0.002, z);
      slot.mesh.scale.setScalar(0.5);
      (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(
        kind === 'predator_splash' ? 0xffffff : 0xdff2f5,
      );
      slot.mesh.visible = false;
    }

    if (kind === 'predator_splash') {
      this.spawnSplashBurst(x, 0.14, z, 1.45 * intensity);
      // Secondary chase boil slightly offset to look like baitfish scattering
      this.spawnSplashBurst(x + (Math.random() - 0.5) * 1.4, 0.1, z + (Math.random() - 0.5) * 1.2, 0.9 * intensity);
    } else {
      this.spawnSplashBurst(x, 0.07, z, 0.36 * intensity);
    }
  }

  private updateAmbientRings(dt: number): void {
    for (const slot of this.ambientRings) {
      if (slot.age >= slot.maxAge) continue;
      slot.age += dt;
      if (slot.age < 0) {
        slot.mesh.visible = false;
        continue;
      }
      if (slot.age >= slot.maxAge) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      const t = slot.age / slot.maxAge;
      const easeOut = 1 - Math.pow(1 - t, 2.2);
      slot.mesh.scale.setScalar(0.45 + easeOut * slot.maxScale);
      const fadeIn = Math.min(1, t * 6.0);
      const fadeOut = Math.pow(1 - t, 1.35);
      (slot.mesh.material as THREE.MeshBasicMaterial).opacity = slot.baseOpacity * fadeIn * fadeOut;
    }
  }

  public getLureStereoPan(): number {
    this.camera.getWorldDirection(_v1);
    return computeSpatialAudioPan(
      this.camera.position.x,
      this.camera.position.z,
      _v1.x,
      _v1.z,
      this.lurePos.x,
      this.lurePos.z,
    );
  }

  private spawnSplashBurst(x: number, y: number, z: number, strength = 1.0): void {
    const count = Math.min(24, Math.max(8, Math.round(14 * strength)));
    for (let n = 0; n < count; n++) {
      const idx = this.splashCursor;
      this.splashCursor = (this.splashCursor + 1) % this.splashCount;
      const angle = (n / count) * Math.PI * 2 + Math.random() * 0.45;
      const horizSpeed = (0.8 + Math.random() * 1.9) * strength;
      this.splashPositions[idx * 3] = x + (Math.random() - 0.5) * 0.16;
      this.splashPositions[idx * 3 + 1] = y + Math.random() * 0.08;
      this.splashPositions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.16;
      this.splashVelocities[idx * 3] = Math.cos(angle) * horizSpeed;
      this.splashVelocities[idx * 3 + 1] = (2.1 + Math.random() * 2.2) * Math.min(1.45, strength);
      this.splashVelocities[idx * 3 + 2] = Math.sin(angle) * horizSpeed;
      this.splashLife[idx] = 0.45 + Math.random() * 0.35;
    }
    this.splashPoints.geometry.attributes.position.needsUpdate = true;
  }

  private updateSplashParticles(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < this.splashCount; i++) {
      if (this.splashLife[i] <= 0) continue;
      anyActive = true;
      this.splashLife[i] -= dt;
      if (this.splashLife[i] <= 0) {
        this.splashPositions[i * 3 + 1] = -20;
        continue;
      }
      this.splashVelocities[i * 3 + 1] -= 9.6 * dt;
      this.splashPositions[i * 3] += this.splashVelocities[i * 3] * dt;
      this.splashPositions[i * 3 + 1] += this.splashVelocities[i * 3 + 1] * dt;
      this.splashPositions[i * 3 + 2] += this.splashVelocities[i * 3 + 2] * dt;
      if (this.sceneMode === 'fishing' && this.splashPositions[i * 3 + 1] < 0.02) {
        this.splashLife[i] = 0;
        this.splashPositions[i * 3 + 1] = -20;
      }
    }
    if (anyActive) {
      this.splashPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private sampleBoatLocalWaveY(
    bx: number,
    bz: number,
    cb: number,
    sb: number,
    uAmp: number,
    uWind: number,
    lx: number,
    lz: number,
  ): number {
    const wx = bx + lx * cb + lz * sb;
    const wz = bz - lx * sb + lz * cb;
    const shoreDist = Math.max(0, -lakeSignedLandDist(wx, wz));
    const shoreDamp = THREE.MathUtils.smoothstep(shoreDist, 0.35, 9.5);
    return sampleWaterWaveHeight(wx, wz, this.elapsed, uAmp, uWind, shoreDamp);
  }

  private spawnBoatSprayDrop(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
  ): void {
    const idx = this.boatSprayCursor;
    this.boatSprayCursor = (this.boatSprayCursor + 1) % this.boatSprayCount;
    this.boatSprayPositions[idx * 3] = x;
    this.boatSprayPositions[idx * 3 + 1] = y;
    this.boatSprayPositions[idx * 3 + 2] = z;
    this.boatSprayVelocities[idx * 3] = vx;
    this.boatSprayVelocities[idx * 3 + 1] = vy;
    this.boatSprayVelocities[idx * 3 + 2] = vz;
    this.boatSprayLife[idx] = life;
    this.boatSprayMaxLife[idx] = life;
  }

  private emitBoatSprayLocal(
    bx: number,
    by: number,
    bz: number,
    cb: number,
    sb: number,
    lx: number,
    ly: number,
    lz: number,
    lvx: number,
    lvy: number,
    lvz: number,
    spread: number,
    lifeBase: number,
  ): void {
    const jx = (Math.random() - 0.5) * 0.14;
    const jz = (Math.random() - 0.5) * 0.18;
    const wx = bx + (lx + jx) * cb + (lz + jz) * sb;
    const wz = bz - (lx + jx) * sb + (lz + jz) * cb;
    const wy = by + ly + Math.random() * 0.06;

    const svx = lvx + (Math.random() - 0.5) * spread;
    const svy = lvy + Math.random() * spread * 0.85;
    const svz = lvz + (Math.random() - 0.5) * spread;
    const wvx = svx * cb + svz * sb;
    const wvz = -svx * sb + svz * cb;
    this.spawnBoatSprayDrop(wx, wy, wz, wvx, svy, wvz, lifeBase + Math.random() * 0.28);
  }

  private spawnBoatWakeFoam(
    bx: number,
    bz: number,
    bYaw: number,
    cb: number,
    sb: number,
    sideSign: number,
    speedAbs: number,
  ): void {
    const slot = this.boatWakePuffs[this.boatWakeCursor];
    this.boatWakeCursor = (this.boatWakeCursor + 1) % this.boatWakePuffs.length;
    const lx = sideSign * 0.48;
    const lz = -1.78;
    const wx = bx + lx * cb + lz * sb;
    const wz = bz - lx * sb + lz * cb;
    const shoreDist = Math.max(0, -lakeSignedLandDist(wx, wz));
    const shoreDamp = THREE.MathUtils.smoothstep(shoreDist, 0.35, 9.5);
    const waveY = sampleWaterWaveHeight(
      wx,
      wz,
      this.elapsed,
      this.waterMat.uniforms.uWaveAmp.value,
      this.waterMat.uniforms.uWindSpeed.value,
      shoreDamp,
    );

    const speedNorm = THREE.MathUtils.clamp(speedAbs / 6.0, 0.2, 1.1);
    const outSpeed = (0.55 + speedNorm * 0.72) * sideSign;
    const backSpeed = -0.35 - speedNorm * 0.55;
    slot.vx = outSpeed * cb + backSpeed * sb;
    slot.vz = -outSpeed * sb + backSpeed * cb;
    slot.age = 0;
    slot.maxAge = 1.15 + speedNorm * 0.55;
    slot.baseScale = 0.52 + speedNorm * 0.25;
    slot.maxScale = 1.85 + speedNorm * 1.15;
    slot.mesh.position.set(wx, waveY + 0.052, wz);
    slot.mesh.rotation.z = bYaw + sideSign * 0.32 + (Math.random() - 0.5) * 0.2;
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mat.opacity = 0.38 + speedNorm * 0.16;
    slot.mesh.visible = true;
  }

  private emitBoatMovementSpray(
    dt: number,
    speed: number,
    turnRate: number,
    waveAmp: number,
    slamIntensity: number,
  ): void {
    const plan = computeBoatSprayPlan(speed, turnRate, waveAmp, slamIntensity, this.inBoat);
    const bx = this.mooredBoat.position.x;
    const by = this.mooredBoat.position.y;
    const bz = this.mooredBoat.position.z;
    const bYaw = this.mooredBoat.rotation.y;
    const cb = Math.cos(bYaw);
    const sb = Math.sin(bYaw);
    let dirty = false;

    // 1. Symmetrical bow V-spray sheets fanning outward from both shoulders
    if (plan.bowRate > 0) {
      this.boatBowSprayAccum += plan.bowRate * dt;
      while (this.boatBowSprayAccum >= 1) {
        this.boatBowSprayAccum -= 1;
        this.emitBoatSprayLocal(
          bx, by, bz, cb, sb,
          0.32, 0.14, 1.56,
          plan.bowSpeed * 1.05, 1.05 + plan.bowSpeed * 0.42, -0.35 * plan.bowSpeed,
          0.55, 0.36,
        );
        this.emitBoatSprayLocal(
          bx, by, bz, cb, sb,
          -0.32, 0.14, 1.56,
          -plan.bowSpeed * 1.05, 1.05 + plan.bowSpeed * 0.42, -0.35 * plan.bowSpeed,
          0.55, 0.36,
        );
        dirty = true;
      }
    } else {
      this.boatBowSprayAccum = 0;
    }

    // 2. Churning stern wake spray behind transom
    if (plan.sternRate > 0) {
      this.boatSternSprayAccum += plan.sternRate * dt;
      while (this.boatSternSprayAccum >= 1) {
        this.boatSternSprayAccum -= 1;
        const side = (Math.random() - 0.5) * 0.85;
        this.emitBoatSprayLocal(
          bx, by, bz, cb, sb,
          side, 0.08, -1.9,
          side * 0.85, 0.72 + plan.sternSpeed * 0.34, -plan.sternSpeed * 0.65,
          0.42, 0.34,
        );
        dirty = true;
      }
    } else {
      this.boatSternSprayAccum = 0;
    }

    // 3. Lateral chine spray when carving turns across waves
    if (plan.sideStarboardRate > 0) {
      this.boatSideStarboardAccum += plan.sideStarboardRate * dt;
      while (this.boatSideStarboardAccum >= 1) {
        this.boatSideStarboardAccum -= 1;
        this.emitBoatSprayLocal(
          bx, by, bz, cb, sb,
          0.74, 0.12, 0.25 + (Math.random() - 0.5) * 1.2,
          plan.sideSpeed * 1.15, 1.1 + plan.sideSpeed * 0.35, -0.22,
          0.48, 0.38,
        );
        dirty = true;
      }
    } else {
      this.boatSideStarboardAccum = 0;
    }
    if (plan.sidePortRate > 0) {
      this.boatSidePortAccum += plan.sidePortRate * dt;
      while (this.boatSidePortAccum >= 1) {
        this.boatSidePortAccum -= 1;
        this.emitBoatSprayLocal(
          bx, by, bz, cb, sb,
          -0.74, 0.12, 0.25 + (Math.random() - 0.5) * 1.2,
          -plan.sideSpeed * 1.15, 1.1 + plan.sideSpeed * 0.35, -0.22,
          0.48, 0.38,
        );
        dirty = true;
      }
    } else {
      this.boatSidePortAccum = 0;
    }

    // 4. Bow wave-slam burst when slamming down into a steep crest
    if (plan.slamBurst > 0) {
      const burstCount = Math.round(8 + plan.slamBurst * 16);
      for (let k = 0; k < burstCount; k++) {
        const sideSign = k % 2 === 0 ? 1 : -1;
        const speedMag = 1.4 + plan.slamBurst * 2.1;
        this.emitBoatSprayLocal(
          bx, by, bz, cb, sb,
          sideSign * (0.24 + Math.random() * 0.24),
          0.16,
          1.45 + (Math.random() - 0.5) * 0.35,
          sideSign * speedMag * (0.75 + Math.random() * 0.55),
          1.55 + plan.slamBurst * 1.65,
          (Math.random() - 0.35) * 0.9,
          0.7,
          0.45,
        );
      }
      this.spawnSurfaceActivity(
        'fish_ring',
        bx + 1.55 * sb,
        bz + 1.55 * cb,
        0.55 + plan.slamBurst * 0.65,
      );
      dirty = true;
    }

    // 5. Soft white V-wake foam puffs drifting outward behind transom
    if (plan.wakeFoamRate > 0) {
      this.boatWakeFoamAccum += plan.wakeFoamRate * dt;
      while (this.boatWakeFoamAccum >= 1) {
        this.boatWakeFoamAccum -= 1;
        this.spawnBoatWakeFoam(bx, bz, bYaw, cb, sb, 1, Math.abs(speed));
        this.spawnBoatWakeFoam(bx, bz, bYaw, cb, sb, -1, Math.abs(speed));
      }
    } else {
      this.boatWakeFoamAccum = 0;
    }

    if (dirty) {
      this.boatSprayPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private updateBoatSprayAndWake(dt: number): void {
    let anyActive = false;
    const windDriftX = Math.cos(this.elapsed * 0.25) * this.currentWeather.windSpeedMs * 0.08;
    const windDriftZ = Math.sin(this.elapsed * 0.25) * this.currentWeather.windSpeedMs * 0.08;
    for (let i = 0; i < this.boatSprayCount; i++) {
      if (this.boatSprayLife[i] <= 0) continue;
      anyActive = true;
      this.boatSprayLife[i] -= dt;
      if (this.boatSprayLife[i] <= 0) {
        this.boatSprayPositions[i * 3 + 1] = -25;
        continue;
      }
      // Gravity + gentle air drag + wind push for crisp arcing mist droplets
      const drag = Math.exp(-1.45 * dt);
      this.boatSprayVelocities[i * 3] = this.boatSprayVelocities[i * 3] * drag + windDriftX * dt;
      this.boatSprayVelocities[i * 3 + 1] -= 8.8 * dt;
      this.boatSprayVelocities[i * 3 + 2] = this.boatSprayVelocities[i * 3 + 2] * drag + windDriftZ * dt;
      this.boatSprayPositions[i * 3] += this.boatSprayVelocities[i * 3] * dt;
      this.boatSprayPositions[i * 3 + 1] += this.boatSprayVelocities[i * 3 + 1] * dt;
      this.boatSprayPositions[i * 3 + 2] += this.boatSprayVelocities[i * 3 + 2] * dt;
      if (this.boatSprayPositions[i * 3 + 1] < 0.01) {
        this.boatSprayLife[i] = 0;
        this.boatSprayPositions[i * 3 + 1] = -25;
      }
    }
    if (anyActive) {
      this.boatSprayPoints.geometry.attributes.position.needsUpdate = true;
    }

    for (let i = 0; i < this.boatWakePuffs.length; i++) {
      const slot = this.boatWakePuffs[i];
      if (slot.age >= slot.maxAge) continue;
      slot.age += dt;
      if (slot.age >= slot.maxAge) {
        slot.mesh.visible = false;
        continue;
      }
      const t = slot.age / slot.maxAge;
      const easeOut = 1 - Math.pow(1 - t, 2.0);
      slot.mesh.position.x += slot.vx * dt;
      slot.mesh.position.z += slot.vz * dt;
      slot.vx *= Math.exp(-1.1 * dt);
      slot.vz *= Math.exp(-1.1 * dt);
      slot.mesh.scale.setScalar(slot.baseScale + easeOut * (slot.maxScale - slot.baseScale));
      const fadeIn = Math.min(1, t * 5.0);
      const fadeOut = Math.pow(1 - t, 1.45);
      slot.mat.opacity = 0.42 * fadeIn * fadeOut;
    }
  }

  private spawnCampfireSpark(burstPower = 1.0): void {
    const idx = this.campfireSparkCursor;
    this.campfireSparkCursor = (this.campfireSparkCursor + 1) % this.campfireSparkCount;
    const fx = this.campfirePos.x;
    const fy = this.campfirePos.y + 0.34;
    const fz = this.campfirePos.z;
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * 0.16;
    this.campfireSparkPositions[idx * 3] = fx + Math.cos(ang) * rad;
    this.campfireSparkPositions[idx * 3 + 1] = fy + Math.random() * 0.18;
    this.campfireSparkPositions[idx * 3 + 2] = fz + Math.sin(ang) * rad;
    this.campfireSparkVelocities[idx * 3] = (Math.random() - 0.5) * 0.7 * burstPower;
    this.campfireSparkVelocities[idx * 3 + 1] = (1.1 + Math.random() * 1.4) * burstPower;
    this.campfireSparkVelocities[idx * 3 + 2] = (Math.random() - 0.5) * 0.7 * burstPower;
    this.campfireSparkLife[idx] = 0.85 + Math.random() * 1.25;
  }

  private spawnCampfireSmoke(nightFactor: number): void {
    const slot = this.campfireSmokePuffs[this.campfireSmokeCursor];
    this.campfireSmokeCursor = (this.campfireSmokeCursor + 1) % this.campfireSmokePuffs.length;
    slot.age = 0;
    slot.maxAge = 3.2 + Math.random() * 1.4;
    slot.baseScale = 0.45 + Math.random() * 0.18;
    slot.maxScale = 2.4 + Math.random() * 0.8;
    const wind = this.currentWeather.windSpeedMs;
    slot.vx = 0.18 + wind * 0.09 + (Math.random() - 0.5) * 0.15;
    slot.vy = 0.75 + Math.random() * 0.35;
    slot.vz = 0.08 + wind * 0.04 + (Math.random() - 0.5) * 0.15;
    slot.mesh.position.set(
      this.campfirePos.x + (Math.random() - 0.5) * 0.22,
      this.campfirePos.y + 0.92,
      this.campfirePos.z + (Math.random() - 0.5) * 0.22,
    );
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mat.color.setHex(nightFactor > 0.35 ? 0x6b5649 : 0xb2b8bc);
    slot.mat.opacity = 0;
    slot.mesh.visible = true;
  }

  private updateCampfire(dt: number): void {
    const hr = ((this.timeHours % 24) + 24) % 24;
    const nightFactor =
      hr >= 19.8 || hr <= 5.4
        ? 1.0
        : hr >= 18.2
          ? (hr - 18.2) / 1.6
          : hr <= 6.8
            ? (6.8 - hr) / 1.4
            : 0.0;
    const windSpeed = this.currentWeather.windSpeedMs;
    const { flicker, cracklePop } = this.shoreCampfire.update(this.elapsed, nightFactor, windSpeed);

    // Emit steady rising embers/sparks + burst on crackle pop
    const sparkRate = 6.5 + nightFactor * 5.0;
    this.campfireSparkAccum += sparkRate * dt;
    let sparksDirty = false;
    while (this.campfireSparkAccum >= 1) {
      this.campfireSparkAccum -= 1;
      this.spawnCampfireSpark(0.95);
      sparksDirty = true;
    }

    if (cracklePop > 0.62 && this.elapsed - this.lastCampfireCrackleSec > 0.85) {
      this.lastCampfireCrackleSec = this.elapsed;
      const burstCount = 5 + Math.floor(cracklePop * 6);
      for (let b = 0; b < burstCount; b++) {
        this.spawnCampfireSpark(1.25 + Math.random() * 0.45);
      }
      sparksDirty = true;

      const distToPlayer = Math.hypot(
        this.anglerPos.x - this.campfirePos.x,
        this.anglerPos.z - this.campfirePos.z,
      );
      if (distToPlayer < 26) {
        const proximity = THREE.MathUtils.clamp(1 - distToPlayer / 26, 0, 1);
        this.camera.getWorldDirection(_v1);
        const pan = computeSpatialAudioPan(
          this.camera.position.x,
          this.camera.position.z,
          _v1.x,
          _v1.z,
          this.campfirePos.x,
          this.campfirePos.z,
        );
        this.callbacks.onCampfireCrackle?.(proximity * cracklePop * 0.9, pan);
      }
    }

    let anySpark = sparksDirty;
    const windDriftX = windSpeed * 0.085;
    const windDriftZ = windSpeed * 0.04;
    for (let i = 0; i < this.campfireSparkCount; i++) {
      if (this.campfireSparkLife[i] <= 0) continue;
      anySpark = true;
      this.campfireSparkLife[i] -= dt;
      if (this.campfireSparkLife[i] <= 0) {
        this.campfireSparkPositions[i * 3 + 1] = -30;
        continue;
      }
      const swirl = Math.sin(this.elapsed * 5.2 + i * 1.9) * 0.65;
      this.campfireSparkVelocities[i * 3] += (swirl + windDriftX - this.campfireSparkVelocities[i * 3] * 1.1) * dt;
      this.campfireSparkVelocities[i * 3 + 2] += (Math.cos(this.elapsed * 4.4 + i) * 0.45 + windDriftZ - this.campfireSparkVelocities[i * 3 + 2] * 1.1) * dt;
      this.campfireSparkPositions[i * 3] += this.campfireSparkVelocities[i * 3] * dt;
      this.campfireSparkPositions[i * 3 + 1] += this.campfireSparkVelocities[i * 3 + 1] * dt;
      this.campfireSparkPositions[i * 3 + 2] += this.campfireSparkVelocities[i * 3 + 2] * dt;
    }
    if (anySpark) {
      this.campfireSparkPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Smoke wisps
    this.campfireSmokeAccum += 2.6 * dt;
    while (this.campfireSmokeAccum >= 1) {
      this.campfireSmokeAccum -= 1;
      this.spawnCampfireSmoke(nightFactor);
    }
    for (let i = 0; i < this.campfireSmokePuffs.length; i++) {
      const slot = this.campfireSmokePuffs[i];
      if (slot.age >= slot.maxAge) continue;
      slot.age += dt;
      if (slot.age >= slot.maxAge) {
        slot.mesh.visible = false;
        continue;
      }
      const t = slot.age / slot.maxAge;
      slot.mesh.position.x += slot.vx * dt;
      slot.mesh.position.y += slot.vy * dt;
      slot.mesh.position.z += slot.vz * dt;
      slot.mesh.lookAt(this.camera.position);
      const easeOut = 1 - Math.pow(1 - t, 1.8);
      slot.mesh.scale.setScalar(slot.baseScale + easeOut * (slot.maxScale - slot.baseScale));
      const fadeIn = Math.min(1, t * 4.5);
      const fadeOut = Math.pow(1 - t, 1.55);
      slot.mat.opacity = (nightFactor > 0.35 ? 0.14 : 0.22) * fadeIn * fadeOut;
    }

    // Soft dancing flame reflections on fishing rod, reel, metal spool & guides at night
    const showGlint = nightFactor > 0.04 && this.rodEquipped && this.sceneMode === 'fishing';
    if (showGlint) {
      const fireDist = Math.hypot(
        this.anglerPos.x - this.campfirePos.x,
        this.anglerPos.z - this.campfirePos.z,
      );
      const fireProx = THREE.MathUtils.clamp(1 - fireDist / 28, 0, 1);
      const lanternDist = Math.hypot(
        this.anglerPos.x - this.pierRig.lanternPosition.x,
        this.anglerPos.z - this.pierRig.lanternPosition.z,
      );
      const lanternProx = THREE.MathUtils.clamp(1 - lanternDist / 16, 0, 1);
      const combinedProx = Math.min(1, Math.max(fireProx * 1.1, lanternProx * 0.65));
      const glintIntensity = nightFactor * combinedProx * (0.45 + flicker * 0.42);

      this.angler.setWarmFireGlint(glintIntensity);
      this.angler.rodAnchor.getWorldPosition(_v1);
      const useFire = fireProx >= lanternProx * 0.8;
      const srcX = useFire ? this.campfirePos.x : this.pierRig.lanternPosition.x;
      const srcZ = useFire ? this.campfirePos.z : this.pierRig.lanternPosition.z;
      const dx = srcX - _v1.x;
      const dz = srcZ - _v1.z;
      const dLen = Math.hypot(dx, dz) || 1;
      this.tackleFireLight.position.set(
        _v1.x + (dx / dLen) * 0.62,
        _v1.y + 0.32,
        _v1.z + (dz / dLen) * 0.62,
      );
      this.tackleFireLight.color.setHex(useFire ? 0xff8628 : 0xffae4a);
      this.tackleFireLight.intensity = glintIntensity * 2.1;
    } else {
      this.angler.setWarmFireGlint(0);
      this.tackleFireLight.intensity = 0;
    }
  }

  public setInputState(partial: Partial<WorldInputState>): void {
    Object.assign(this.input, partial);
  }

  public setRodEquipped(equipped: boolean): void {
    this.rodEquipped = equipped;
    this.container.dataset.rodEquipped = equipped ? '1' : '0';
    if (this.sceneMode === 'fishing') {
      this.angler.rodAnchor.visible = equipped;
    }
  }

  public setTouchSensitivity(sens: number): void {
    this.touchSensitivity = THREE.MathUtils.clamp(sens, 0.25, 1.6);
    this.container.dataset.touchSensitivity = this.touchSensitivity.toFixed(2);
  }

  public setVehicleDamage(damage: VehicleDamageState): void {
    this.currentVehicleDamage = damage;
    this.container.dataset.driveIntegrity = String(Math.round(damage.bodyIntegrity));
    this.activeVehicle?.applyDamageVisuals(damage);
    this.homeVehicleRig?.applyDamageVisuals(damage);
    this.parkedVehicleRig?.applyDamageVisuals(damage);
  }

  public setFishingVisualState(sync: FishingVisualSync): void {
    const prevPhase = this.fishingSync.phase;
    this.fishingSync = sync;
    this.angler.setRigVisual(sync.rigType);

    if (sync.phase === 'casting' && prevPhase !== 'casting') {
      this.castAnimT = 0;
      this.currentDriftX = 0;
      this.currentDriftZ = 0;
      // Support casting into water from ANY bank around the 360° lake!
      const testDist = Math.max(8, sync.castDistanceM * 0.85);
      const testX = this.anglerPos.x + Math.sin(this.anglerYaw) * testDist;
      const testZ = this.anglerPos.z + Math.cos(this.anglerYaw) * testDist;
      if (isPointOverWater(testX, testZ, 1.2)) {
        this.castYaw = this.anglerYaw;
      } else {
        const towardWater = directionTowardLakeWater(this.anglerPos.x, this.anglerPos.z);
        this.castYaw = towardWater;
        this.anglerYaw = towardWater;
      }
      this.lookYawOffset = 0;
    }
    if (sync.phase === 'waiting' && prevPhase === 'casting') {
      this.spawnSplashBurst(this.lurePos.x, 0.1, this.lurePos.z, 0.95);
    }
    if (sync.phase === 'biting' && prevPhase !== 'biting') {
      this.spawnSplashBurst(this.lurePos.x, 0.08, this.lurePos.z, 0.72);
    }
    if (sync.phase === 'fighting' && prevPhase !== 'fighting') {
      this.spawnSplashBurst(this.lurePos.x, 0.12, this.lurePos.z, 1.35);
    }
    if (sync.phase === 'idle' && prevPhase !== 'idle') {
      this.lookYawOffset = 0;
      this.currentDriftX = 0;
      this.currentDriftZ = 0;
    }
    if (sync.fight) {
      const sp = FISH_BY_ID[sync.fight.speciesId];
      if (sp) {
        const visualScale = 0.65 + Math.pow(sync.fight.weightKg, 0.34) * 0.65;
        this.angler.setFishColors(sp.backColor, sp.flankColor, sp.finColor, visualScale);
      }
    }
  }

  public setVehicleClass(vehicleClass: VehicleClass): void {
    this.activeVehicleClass = vehicleClass;

    while (this.parkedVehicleContainer.children.length > 0) {
      this.parkedVehicleContainer.remove(this.parkedVehicleContainer.children[0]);
    }
    this.parkedVehicleRig = createVehicleRig(vehicleClass, this.textures);
    this.parkedVehicleRig.setDriverSeated(false);
    this.parkedVehicleRig.applyDamageVisuals(this.currentVehicleDamage);
    this.parkedVehicleContainer.add(this.parkedVehicleRig.root);

    while (this.homeVehicleContainer.children.length > 0) {
      this.homeVehicleContainer.remove(this.homeVehicleContainer.children[0]);
    }
    this.homeVehicleRig = createVehicleRig(vehicleClass, this.textures);
    this.homeVehicleRig.setDriverSeated(false);
    this.homeVehicleRig.applyDamageVisuals(this.currentVehicleDamage);
    this.homeVehicleContainer.add(this.homeVehicleRig.root);

    if (this.activeVehicle) {
      this.drivingGroup.remove(this.activeVehicle.root);
    }
    this.activeVehicle = createVehicleRig(vehicleClass, this.textures);
    this.activeVehicle.setDriverSeated(true);
    this.activeVehicle.applyDamageVisuals(this.currentVehicleDamage);
    this.drivingGroup.add(this.activeVehicle.root);
    this.updateDynamicAtmosphere();
  }

  public setWaterBody(water: WaterBody): void {
    if (this.currentWater.id === water.id) return;
    this.currentWater = water;
    this.rebuildWaterEnvironment(water);
    this.updateDynamicAtmosphere();
  }

  public setWeather(weather: WeatherState): void {
    const prevTod = this.currentWeather.timeOfDay;
    const prevDay = this.currentWeather.dayNumber;
    this.currentWeather = weather;
    // Sync continuous clock if user explicitly jumped time-of-day or day changed
    if (
      typeof weather.timeHours === 'number' &&
      Math.abs(weather.timeHours - this.timeHours) > 0.35
    ) {
      this.timeHours = weather.timeHours;
    } else if (weather.timeOfDay !== prevTod || weather.dayNumber !== prevDay) {
      this.timeHours = timeOfDayToDefaultHour(weather.timeOfDay);
    }
    this.updateDynamicAtmosphere();
  }

  public setTimeHours(hours: number): void {
    this.timeHours = ((hours % 24) + 24) % 24;
    this.updateDynamicAtmosphere();
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    const profile = getGraphicsQualityProfile(quality, this.isSoftwareGl);
    this.usePostProcessing = profile.usePostProcessing;
    this.minFrameMs = this.isSoftwareGl ? 0 : profile.minFrameMs;
    if (this.bloomPass) {
      this.bloomPass.enabled = profile.enableBloom;
    }
    if (this.shadowMapSize !== profile.shadowMapSize) {
      this.shadowMapSize = profile.shadowMapSize;
      this.sunLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    const maxDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, profile.maxDpr);
    this.drs = new AdaptiveResolutionController(maxDpr);
    this.applyPixelRatio(this.drs.getCurrentPixelRatio());
    this.container.dataset.graphicsQuality = quality;
  }

  public setBobberAmpuleMode(mode: BobberAmpuleMode): void {
    this.bobberAmpuleMode = mode;
    this.container.dataset.bobberAmpule = mode;
  }

  public setRenderPaused(paused: boolean): void {
    this.renderPaused = paused;
    if (!paused) {
      this.lastFrameMs = performance.now();
      this.fixedLoop.reset();
    }
  }

  public setBoatState(inBoat: boolean, anchored: boolean): void {
    const wasInBoat = this.inBoat;
    this.inBoat = inBoat;
    this.boatAnchored = anchored;
    this.container.dataset.inBoat = inBoat ? '1' : '0';
    if (inBoat && !wasInBoat) {
      // Board moored boat right beside the pier
      this.boatSpeed = 0;
      this.boatTurnRate = 0;
      this.boatHeading = Math.PI;
      this.lastBoatSlamIntensity = 0;
      this.mooredBoat.position.set(this.mooredBoat.position.x, 0.03, Math.min(-14.5, this.mooredBoat.position.z));
      resetBoatSpringState(this.boatSpring, 0.03);
      this.anglerPos.set(this.mooredBoat.position.x, 0.065, this.mooredBoat.position.z);
      this.anglerYaw = Math.PI;
      this.anglerVelX = 0;
      this.anglerVelZ = 0;
    } else if (!inBoat && wasInBoat) {
      // Step safely back onto the pier & moor the boat beside it
      this.boatSpeed = 0;
      this.boatTurnRate = 0;
      this.lastBoatSlamIntensity = 0;
      this.mooredBoat.position.set(-5.2, 0.04, -13.4);
      this.mooredBoat.rotation.y = -2.45;
      resetBoatSpringState(this.boatSpring, 0.04);
      this.anglerPos.set(0, PIER_DECK_Y, -7.8);
      this.anglerYaw = Math.PI;
      this.anglerVelX = 0;
      this.anglerVelZ = 0;
    }
  }

  public setDeliveryJob(active: boolean, cargoWeightKg = 0): void {
    this.deliveryJobActive = active;
    this.deliveryStage = 'to_pickup';
    this.deliveryProgress = 0;
    this.deliveryCargoMassFactor = active ? Math.max(0.76, 1.0 - cargoWeightKg / 3200) : 1.0;
    if (this.pickupZoneArch) {
      this.pickupZoneArch.visible = false;
    }
  }

  public buildSpearfishingScene(water: WaterBody): void {
    while (this.spearfishingGroup.children.length > 0) {
      this.spearfishingGroup.remove(this.spearfishingGroup.children[0]);
    }
    this.spearFishActors = [];
    this.spearKelpClusters = [];
    this.spearPlankton = null;
    this.harpoonActive = false;
    this.spearPos.set(0, -1.8, 0);
    this.spearYaw = 0;
    this.spearPitch = -0.05;

    // 1. Sculpted undulating sandy/silty lakebed (with depressions, ridges & depth-shaded vertex colors)
    const bedGeo = new THREE.PlaneGeometry(92, 92, 48, 48);
    bedGeo.rotateX(-Math.PI / 2);
    const posAttr = bedGeo.attributes.position as THREE.BufferAttribute;
    const colArr = new Float32Array(posAttr.count * 3);
    const shallowSand = new THREE.Color(0x526b5c);
    const midSilt = new THREE.Color(0x2c4b46);
    const deepTrench = new THREE.Color(0x162b2c);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const dist = Math.hypot(vx, vz);
      const ridge =
        Math.sin(vx * 0.14) * Math.cos(vz * 0.12) * 0.85 +
        Math.sin((vx + vz) * 0.31) * 0.24 +
        Math.cos(vx * 0.45 - vz * 0.38) * 0.14;
      const bowl = Math.max(0, (dist - 16) * 0.08);
      const vy = -6.15 + ridge - Math.min(2.4, Math.max(0, (dist - 8) * 0.04)) + bowl * 0.35;
      posAttr.setY(i, vy);
      const shadeT = THREE.MathUtils.clamp((vy + 6.9) / 2.2, 0, 1);
      tmpCol.copy(deepTrench).lerp(midSilt, Math.min(1, shadeT * 1.4)).lerp(shallowSand, Math.max(0, shadeT - 0.35) * 1.15);
      colArr[i * 3] = tmpCol.r;
      colArr[i * 3 + 1] = tmpCol.g;
      colArr[i * 3 + 2] = tmpCol.b;
    }
    bedGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    bedGeo.computeVertexNormals();
    const bed = new THREE.Mesh(
      bedGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.04,
      }),
    );
    this.spearfishingGroup.add(bed);

    const bedHeightAt = (x: number, z: number) => {
      const dist = Math.hypot(x, z);
      const ridge =
        Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.85 +
        Math.sin((x + z) * 0.31) * 0.24 +
        Math.cos(x * 0.45 - z * 0.38) * 0.14;
      const bowl = Math.max(0, (dist - 16) * 0.08);
      return -6.15 + ridge - Math.min(2.4, Math.max(0, (dist - 8) * 0.04)) + bowl * 0.35;
    };

    // 2. Layered underwater boulders, cobble instancing, sunken driftwood & swaying 3D kelp clusters
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x3b4d49, roughness: 0.92, metalness: 0.05 });
    const mossRockMat = new THREE.MeshStandardMaterial({ color: 0x2f5343, roughness: 0.9, metalness: 0.03 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.95, metalness: 0.02 });
    const kelpMatA = new THREE.MeshStandardMaterial({ color: 0x1e6b48, roughness: 0.78, side: THREE.DoubleSide });
    const kelpMatB = new THREE.MeshStandardMaterial({ color: 0x2d7f50, roughness: 0.74, side: THREE.DoubleSide });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x2e5838, roughness: 0.82 });

    // Instanced river cobbles / pebbles across seabed
    const cobbleGeo = new THREE.DodecahedronGeometry(0.28, 1);
    const cobbleCount = 64;
    const cobbles = new THREE.InstancedMesh(cobbleGeo, rockMat, cobbleCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < cobbleCount; i++) {
      const a = i * 2.39996;
      const r = 3.5 + Math.sqrt(i / cobbleCount) * 32;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const cy = bedHeightAt(cx, cz) + 0.05;
      const s = 0.45 + (i % 5) * 0.24;
      dummy.position.set(cx, cy, cz);
      dummy.scale.set(s * 1.35, s * 0.45, s);
      dummy.rotation.set((i % 7) * 0.2, a, (i % 3) * 0.15);
      dummy.updateMatrix();
      cobbles.setMatrixAt(i, dummy.matrix);
    }
    cobbles.computeBoundingSphere();
    this.spearfishingGroup.add(cobbles);

    // Hero boulders, mossy outcrops & multi-blade swaying pondweed clusters
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + (i % 3) * 0.24;
      const r = 6.5 + (i % 5) * 5.8;
      const rx = Math.cos(a) * r;
      const rz = Math.sin(a) * r;
      const ry = bedHeightAt(rx, rz);

      const rock = new THREE.Mesh(this.boulderGeo, i % 2 === 0 ? rockMat : mossRockMat);
      const s = 0.85 + (i % 4) * 0.55;
      rock.scale.set(s * 1.25, s * 0.72, s * 1.05);
      rock.position.set(rx, ry + s * 0.15, rz);
      rock.rotation.set((i % 3) * 0.15, a * 1.3, (i % 2) * 0.1);
      this.spearfishingGroup.add(rock);

      const cluster = new THREE.Group();
      const kx = Math.cos(a + 0.08) * (r - 1.15);
      const kz = Math.sin(a + 0.08) * (r - 1.15);
      cluster.position.set(kx, bedHeightAt(kx, kz) - 0.05, kz);
      const blades = 3 + (i % 3);
      for (let b = 0; b < blades; b++) {
        const bh = 2.0 + ((i + b) % 4) * 0.72;
        const blade = new THREE.Mesh(
          new THREE.PlaneGeometry(0.28 + (b % 2) * 0.12, bh, 1, 5),
          b % 2 === 0 ? kelpMatA : kelpMatB,
        );
        const bp = blade.geometry.attributes.position as THREE.BufferAttribute;
        for (let vi = 0; vi < bp.count; vi++) {
          const ly = bp.getY(vi) + bh * 0.5;
          bp.setY(vi, ly);
          bp.setX(vi, bp.getX(vi) + Math.sin(ly * 1.15 + b) * 0.14);
        }
        blade.geometry.computeVertexNormals();
        blade.rotation.y = (b / blades) * Math.PI * 2 + a;
        blade.position.set(Math.cos(b * 2.1) * 0.25, 0, Math.sin(b * 2.1) * 0.25);
        cluster.add(blade);
      }
      this.spearfishingGroup.add(cluster);
      this.spearKelpClusters.push({ mesh: cluster, phase: i * 0.73, baseZ: (i % 3 - 1) * 0.05 });
    }

    // Sunken driftwood snags («коряги»)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const r = 10 + (i % 2) * 8.5;
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      const ly = bedHeightAt(lx, lz);
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 4.4 + (i % 3), 9), woodMat);
      log.position.set(lx, ly + 0.32, lz);
      log.rotation.set(Math.PI / 2 - 0.14, a + 0.65, 0.18);
      this.spearfishingGroup.add(log);
    }

    // Overhead shimmering surface plane & descending lily-pad roots
    const surfaceDisc = new THREE.Mesh(
      new THREE.CircleGeometry(46, 32),
      new THREE.MeshBasicMaterial({
        color: 0x6dd6e2,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    surfaceDisc.rotation.x = Math.PI / 2;
    surfaceDisc.position.y = 0.02;
    this.spearfishingGroup.add(surfaceDisc);

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.18;
      const r = 8 + (i % 3) * 5.2;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      const bedY = bedHeightAt(sx, sz);
      const h = Math.max(2.5, -bedY);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, h, 6), stemMat);
      stem.position.set(sx, bedY + h * 0.5, sz);
      stem.rotation.z = Math.sin(a) * 0.08;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.62 + (i % 3) * 0.16, 12, 0, Math.PI * 1.85), kelpMatA);
      pad.rotation.x = Math.PI / 2;
      pad.position.set(sx, -0.04, sz);
      this.spearfishingGroup.add(stem, pad);
    }

    // 3. Sculpted realistic 3D underwater fish matching water body species
    const targets = pickSpearfishingTargets(water, 12);
    for (let i = 0; i < targets.length; i++) {
      const spec = targets[i];
      const elongation =
        spec.bodyShape === 'elongated'
          ? 1.28
          : spec.bodyShape === 'sturgeon'
            ? 1.42
            : spec.bodyShape === 'catfish'
              ? 1.32
              : spec.bodyShape === 'deep'
                ? 0.86
                : spec.bodyShape === 'perch'
                  ? 0.94
                  : 1.04;
      const fish = createDetailedUnderwaterFishGroup({
        color: spec.color,
        bellyColor: spec.bellyColor,
        finColor: spec.finColor,
        sizeScale: spec.sizeScale * 1.24,
        elongation,
        bodyShape: spec.bodyShape,
        pattern: spec.pattern,
        hasBarbels: spec.hasBarbels,
        hasAdiposeFin: spec.hasAdiposeFin,
        predator: spec.predator,
      });

      const angle = (i / targets.length) * Math.PI * 2;
      const radiusX = 7 + (i % 4) * 4.5;
      const radiusZ = 8 + ((i + 1) % 4) * 4.2;
      fish.position.set(Math.cos(angle) * radiusX, -Math.min(5.0, spec.depthM), Math.sin(angle) * radiusZ);
      this.spearfishingGroup.add(fish);

      this.spearFishActors.push({
        spec,
        mesh: fish,
        angle,
        radiusX,
        radiusZ,
        dir: i % 2 === 0 ? 1 : -1,
        alive: true,
      });
    }

    // Re-attach speargun and harpoon
    this.spearfishingGroup.add(this.spearGunGroup);
    this.harpoonMesh.visible = false;
    this.spearfishingGroup.add(this.harpoonMesh);

    // 4. Layered volumetric sun shafts («лучи света с поверхности»)
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0x8be4ec,
      transparent: true,
      opacity: 0.095,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 8; i++) {
      const shaft = new THREE.Mesh(new THREE.ConeGeometry(2.6 + (i % 3) * 0.7, 11.5, 10, 1, true), rayMat);
      shaft.position.set((i - 3.5) * 5.8, -1.6, -4 - (i % 3) * 7.5);
      shaft.rotation.z = 0.18 + (i % 2) * 0.06;
      this.spearfishingGroup.add(shaft);
    }

    // 5. Drifting suspended silt & rising micro-bubbles for true 3D water depth parallax
    const pCount = 180;
    const pPositions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 44;
      pPositions[i * 3 + 1] = -Math.random() * 6.2;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xbaf2f7,
      size: 0.12,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.spearPlankton = new THREE.Points(pGeo, pMat);
    this.spearfishingGroup.add(this.spearPlankton);

    // 6. Soft cyan/sandy underwater fill light so species stripes, spots & crimson fins pop clearly
    const uwFill = new THREE.HemisphereLight(0x88f2fa, 0x2d4a3f, 1.35);
    this.spearfishingGroup.add(uwFill);
  }

  public setSpearfishingGearStats(stats: SpearfishingGearBonuses): void {
    this.spearGearStats = stats;
    if (this.sceneMode === 'spearfishing' && this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = Math.max(0.022, 0.048 - stats.visibilityBoost * 0.028);
    }
  }

  public setIceFishingMode(active: boolean, hasTent: boolean): void {
    this.iceModeActive = active;
    this.iceHasTent = hasTent;
    this.iceOverlayGroup.visible = active;
    this.waterMesh.visible = !active;
    this.mooredBoat.visible = !active;
    this.container.dataset.iceMode = active ? '1' : '0';
    if (!active) {
      this.iceHoleDrilled = false;
      this.iceTentVisible = false;
      this.iceHoleGroup.visible = false;
      this.iceTentGroup.visible = false;
      this.iceAugerGroup.visible = false;
      this.iceAugerActive = false;
      this.iceAugerSpinning = false;
      this.syncIceHoles([]);
      this.syncTipUps([]);
    } else if (!hasTent) {
      this.iceTentVisible = false;
      this.iceTentGroup.visible = false;
    }
  }

  public getNewIceHoleTarget(): { x: number; z: number } {
    const fwdX = Math.sin(this.anglerYaw);
    const fwdZ = Math.cos(this.anglerYaw);
    const rightX = Math.cos(this.anglerYaw);
    const rightZ = -Math.sin(this.anglerYaw);
    const offsets = [
      { f: 6.8, r: -0.4 },
      { f: 7.8, r: -2.8 },
      { f: 8.1, r: 2.5 },
      { f: 9.8, r: -1.6 },
      { f: 10.2, r: 1.9 },
    ];
    for (const off of offsets) {
      const cx = this.anglerPos.x + fwdX * off.f + rightX * off.r;
      const cz = this.anglerPos.z + fwdZ * off.f + rightZ * off.r;
      const tooClose = this.iceHoleRecords.some((h) => Math.hypot(h.x - cx, h.z - cz) < 1.9);
      if (!tooClose && isPointOverWater(cx, cz, 0.8)) {
        return { x: cx, z: cz };
      }
    }
    const baseIdx = this.iceHoleRecords.length;
    const angle = (baseIdx * 1.15) - 0.8;
    const hx = this.anglerPos.x + Math.sin(this.anglerYaw + angle * 0.45) * (5.2 + baseIdx * 1.0);
    const hz = this.anglerPos.z + Math.cos(this.anglerYaw + angle * 0.45) * (5.2 + baseIdx * 1.0);
    return isPointOverWater(hx, hz, 0.8) ? { x: hx, z: hz } : { x: (baseIdx - 1) * 2.2, z: -14.2 };
  }

  public setAugerDrillingState(
    active: boolean,
    progress: number,
    spinning: boolean,
    targetX?: number,
    targetZ?: number,
  ): void {
    this.iceAugerActive = active;
    this.iceAugerSpinning = spinning;
    this.iceAugerProgress = Math.max(0, Math.min(1, progress));
    if (typeof targetX === 'number' && typeof targetZ === 'number') {
      this.iceAugerTargetPos.set(targetX, 0, targetZ);
    }
    this.iceAugerGroup.visible = this.iceModeActive && active;
    this.iceAugerGroup.position.set(this.iceAugerTargetPos.x, 0, this.iceAugerTargetPos.z);
    // Descend spiral shaft smoothly into the ice sheet as user drills 0 → 1
    this.iceAugerSpinPivot.position.y = 0.24 - this.iceAugerProgress * 0.56;
    this.container.dataset.augerActive = active ? '1' : '0';
    if (!active) {
      for (const c of this.iceAugerChips) {
        c.mesh.visible = false;
        c.life = 0;
      }
    }
  }

  public drillIceHoleAtPlayer(targetX?: number, targetZ?: number): { x: number; z: number } {
    const fwdX = Math.sin(this.anglerYaw);
    const fwdZ = Math.cos(this.anglerYaw);
    let hx = typeof targetX === 'number' ? targetX : this.anglerPos.x + fwdX * 5.2;
    let hz = typeof targetZ === 'number' ? targetZ : this.anglerPos.z + fwdZ * 5.2;
    if (!isPointOverWater(hx, hz, 0.8)) {
      hx = 0;
      hz = -14.0;
    }
    this.iceHolePos.set(hx, 0.12, hz);
    this.iceHoleDrilled = true;
    this.iceHoleGroup.position.set(hx, 0, hz);
    this.iceHoleGroup.visible = true;
    // Place tent neatly to the right/behind the hole so the drilled hole stays clearly visible!
    const rightX = Math.cos(this.anglerYaw);
    const rightZ = -Math.sin(this.anglerYaw);
    this.iceTentGroup.position.set(
      hx + rightX * 2.15 + fwdX * 0.65,
      0.08,
      hz + rightZ * 2.15 + fwdZ * 0.65,
    );
    this.iceTentGroup.rotation.y = this.anglerYaw + Math.PI * 0.72;
    this.iceTentGroup.visible = this.iceHasTent && this.iceTentVisible;
    this.spawnSplashBurst(hx, 0.16, hz, 0.75);
    return { x: hx, z: hz };
  }

  public syncIceHoles(holes: Array<{ id: string; x: number; z: number }>): void {
    this.iceHoleRecords = holes;
    while (this.iceExtraHolesGroup.children.length > 0) {
      this.iceExtraHolesGroup.remove(this.iceExtraHolesGroup.children[0]);
    }
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9fd, roughness: 0.9 });
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x061a24, roughness: 0.1, metalness: 0.32 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xbfdced, roughness: 0.65 });
    for (let i = 0; i < holes.length; i++) {
      const h = holes[i];
      if (i === 0) {
        this.iceHolePos.set(h.x, 0.12, h.z);
        this.iceHoleDrilled = true;
        this.iceHoleGroup.position.set(h.x, 0, h.z);
        this.iceHoleGroup.visible = this.iceModeActive;
        continue;
      }
      const g = new THREE.Group();
      g.position.set(h.x, 0, h.z);
      const hw = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), waterMat);
      hw.rotation.x = -Math.PI / 2;
      hw.position.y = 0.115;
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.64, 20), rimMat);
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.108;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.065, 6, 20), snowMat);
      collar.rotation.x = Math.PI / 2;
      collar.scale.set(1, 1, 0.28);
      collar.position.y = 0.102;
      g.add(hw, rim, collar);
      this.iceExtraHolesGroup.add(g);
    }
    if (holes.length === 0) {
      this.iceHoleDrilled = false;
      this.iceHoleGroup.visible = false;
    }
    this.container.dataset.iceHoleCount = String(holes.length);
  }

  public syncTipUps(
    tipUps: Array<{ id: string; x: number; z: number; status: 'armed' | 'flag_up' }>,
  ): void {
    const activeIds = new Set(tipUps.map((t) => t.id));
    for (const [id, entry] of this.iceTipUpMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.iceTipUpsGroup.remove(entry.group);
        this.iceTipUpMeshes.delete(id);
      }
    }

    for (let i = 0; i < tipUps.length; i++) {
      const tu = tipUps[i];
      const existing = this.iceTipUpMeshes.get(tu.id);
      if (existing) {
        existing.group.position.set(tu.x, 0.11, tu.z);
        existing.status = tu.status;
        continue;
      }

      const group = new THREE.Group();
      group.position.set(tu.x, 0.11, tu.z);

      // Insulated bright blue round plate covering the hole
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.5, 0.04, 20),
        new THREE.MeshStandardMaterial({ color: 0x1b6ca8, roughness: 0.52 }),
      );
      plate.position.y = 0.02;
      plate.castShadow = true;

      // Orange rim ring for high visibility on white snow
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.47, 0.025, 6, 20),
        new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.5 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.04;

      // Vertical reel stand & black tip-up spool
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.38, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x22292d, roughness: 0.6 }),
      );
      stand.position.set(-0.12, 0.21, 0);
      const spool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16),
        new THREE.MeshStandardMaterial({ color: 0x1a1e20, roughness: 0.4 }),
      );
      spool.rotation.z = Math.PI / 2;
      spool.position.set(-0.07, 0.3, 0);

      // Flexible steel spring wire & bright red cloth flag
      const flagPivot = new THREE.Group();
      flagPivot.position.set(0.28, 0.05, 0);
      const wire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6),
        new THREE.MeshStandardMaterial({ color: 0xd9e1e6, metalness: 0.85, roughness: 0.2 }),
      );
      wire.position.y = 0.42;
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.16, 0.016),
        new THREE.MeshStandardMaterial({
          color: 0xe62e24,
          emissive: 0x8f110b,
          emissiveIntensity: 0.35,
          roughness: 0.65,
        }),
      );
      flag.position.set(0.13, 0.77, 0);
      flagPivot.add(wire, flag);
      flagPivot.rotation.z = tu.status === 'flag_up' ? 0 : Math.PI * 0.48;

      group.add(plate, ring, stand, spool, flagPivot);
      this.iceTipUpsGroup.add(group);
      this.iceTipUpMeshes.set(tu.id, { group, flagPivot, status: tu.status, phase: i * 1.3 });
    }
    this.container.dataset.tipUpCount = String(tipUps.length);
  }

  public setHeadlampState(mode: 'off' | 'flood' | 'beam', power = 0.85): void {
    this.headlampMode = mode;
    this.headlampPower = Math.max(0.3, Math.min(1.5, power));
    if (mode === 'off') {
      this.headlampLight.intensity = 0;
      this.headlampBeamMesh.visible = false;
    } else if (mode === 'flood') {
      this.headlampLight.color.setHex(0xffe6b3);
      this.headlampLight.angle = Math.PI / 4.0;
      this.headlampLight.penumbra = 0.72;
      this.headlampLight.distance = 34;
      this.headlampBeamMat.color.setHex(0xffeac2);
      this.headlampBeamMesh.scale.set(1.28, 0.85, 0.78);
    } else {
      this.headlampLight.color.setHex(0xebf4ff);
      this.headlampLight.angle = Math.PI / 9.2;
      this.headlampLight.penumbra = 0.42;
      this.headlampLight.distance = 62;
      this.headlampBeamMat.color.setHex(0xd9ecff);
      this.headlampBeamMesh.scale.set(0.48, 0.48, 1.38);
    }
  }

  public syncSecondaryFeederRod(state: {
    deployed: boolean;
    phase: 'idle' | 'waiting' | 'biting';
    castX: number;
    castZ: number;
  }): void {
    this.secondaryRodState = { ...state };
    const show = state.deployed && !this.iceModeActive && this.sceneMode === 'fishing';
    this.secondaryFeederGroup.visible = show;
    this.secondaryLine.visible = show;
  }

  public syncCrayfishTraps(
    traps: Array<{ id: string; x: number; z: number; status: 'soaking' | 'ready' }>,
  ): void {
    const activeIds = new Set(traps.map((t) => t.id));
    for (const [id, entry] of this.crayfishTrapMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.crayfishTrapsGroup.remove(entry.group);
        entry.buoyMat.dispose();
        this.crayfishTrapMeshes.delete(id);
      }
    }

    for (let i = 0; i < traps.length; i++) {
      const tr = traps[i];
      const existing = this.crayfishTrapMeshes.get(tr.id);
      if (existing) {
        existing.group.position.set(tr.x, 0.04, tr.z);
        existing.status = tr.status;
        continue;
      }

      const group = new THREE.Group();
      group.position.set(tr.x, 0.04, tr.z);

      const buoyMat = new THREE.MeshStandardMaterial({
        color: tr.status === 'ready' ? 0xf59e0b : 0xe0522b,
        emissive: tr.status === 'ready' ? 0xb45309 : 0x220c05,
        emissiveIntensity: tr.status === 'ready' ? 0.9 : 0.15,
        roughness: 0.35,
      });
      const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.36, 12), buoyMat);
      buoy.position.y = 0.08;
      buoy.castShadow = true;

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.165, 0.07, 12),
        new THREE.MeshStandardMaterial({ color: 0xf4f7f5, roughness: 0.45 }),
      );
      stripe.position.y = 0.13;

      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.56, 6),
        new THREE.MeshStandardMaterial({ color: 0x3b444b, roughness: 0.6 }),
      );
      stick.position.y = 0.42;

      const flagMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.16),
        new THREE.MeshStandardMaterial({
          color: 0xffc83b,
          emissive: 0xff8c00,
          emissiveIntensity: 0.9,
          side: THREE.DoubleSide,
          roughness: 0.35,
        }),
      );
      flagMesh.position.set(0.14, 0.62, 0);
      flagMesh.visible = tr.status === 'ready';

      const readyRing = new THREE.Mesh(
        new THREE.RingGeometry(0.26, 0.35, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffb830,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      readyRing.rotation.x = -Math.PI / 2;
      readyRing.position.y = 0.02;
      readyRing.visible = tr.status === 'ready';

      group.add(buoy, stripe, stick, flagMesh, readyRing);
      this.crayfishTrapsGroup.add(group);
      this.crayfishTrapMeshes.set(tr.id, {
        group,
        buoyMat,
        flagMesh,
        readyRing,
        status: tr.status,
        phase: i * 1.7,
      });
    }
    this.container.dataset.crayfishTrapCount = String(traps.length);
  }

  public clearIceHole(): void {
    this.iceHoleDrilled = false;
    this.iceTentVisible = false;
    this.iceHoleGroup.visible = false;
    this.iceTentGroup.visible = false;
    this.iceAugerGroup.visible = false;
    this.syncIceHoles([]);
    this.syncTipUps([]);
  }

  public setIceTentVisible(visible: boolean): void {
    this.iceTentVisible = visible && this.iceHasTent;
    this.iceTentGroup.visible = this.iceModeActive && this.iceHoleDrilled && this.iceTentVisible;
  }

  public getIceHolePosition(): { x: number; z: number } | null {
    return this.iceHoleDrilled ? { x: this.iceHolePos.x, z: this.iceHolePos.z } : null;
  }

  public shootSpeargun(): boolean {
    if (this.sceneMode !== 'spearfishing' || this.harpoonActive) return false;
    this.harpoonActive = true;
    const speedMult = Math.max(1, this.spearGearStats.harpoonSpeedMult);
    this.harpoonLife = 1.1 + (speedMult - 1) * 0.45;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.harpoonPos.copy(this.camera.position).addScaledVector(dir, 0.8);
    this.harpoonVel.copy(dir).multiplyScalar(22 * speedMult);
    this.harpoonMesh.position.copy(this.harpoonPos);
    this.harpoonMesh.visible = true;
    this.harpoonMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    return true;
  }

  public setSceneMode(mode: SceneMode): void {
    this.sceneMode = mode;
    this.homeGroup.visible = mode === 'home';
    this.fishingGroup.visible = mode === 'fishing';
    this.drivingGroup.visible = mode === 'driving';
    this.spearfishingGroup.visible = mode === 'spearfishing';
    this.skyMesh.visible = mode !== 'spearfishing';
    this.container.dataset.scene = mode;

    if (mode === 'spearfishing') {
      this.buildSpearfishingScene(this.currentWater);
      this.scene.background = new THREE.Color(0x0d3c47);
      const fogDensity = Math.max(0.022, 0.048 - this.spearGearStats.visibilityBoost * 0.028);
      this.scene.fog = new THREE.FogExp2(0x0f4957, fogDensity);
      this.camera.position.copy(this.spearPos);
      this.camPosCurrent.copy(this.spearPos);
      return;
    }

    this.scene.background = null;
    this.scene.fog = new THREE.FogExp2(
      this.currentWater.palette.fogColor,
      this.currentWater.palette.fogDensity,
    );

    if (mode === 'home') {
      this.inBoat = false;
      this.boatAnchored = false;
      this.container.dataset.inBoat = '0';
      if (this.angler.root.parent !== this.homeGroup) {
        this.homeGroup.add(this.angler.root);
      }
      // Pack away the rod & landing net while walking around your home yard
      this.angler.rodAnchor.visible = false;
      this.angler.landingNetGroup.visible = false;
      this.anglerPos.set(2.4, homeGroundY(2.4, 10.6), 10.6);
      this.anglerVelX = 0;
      this.anglerVelZ = 0;
      // Frame the cozy timber house & workbench on the left, parked car on the right, and open forest gate ahead!
      this.anglerYaw = Math.atan2(-1.2 - 2.4, -2.5 - 10.6);
      this.anglerPitch = -0.02;
      this.lookYawOffset = 0;
      this.lastNearCar = false;
      this.lastNearBench = false;
      this.angler.root.position.copy(this.anglerPos);
      this.angler.root.rotation.y = this.anglerYaw;
      this.camPosCurrent.set(2.4, this.anglerPos.y + 1.66, 10.6);
      this.camLookCurrent.set(-1.2, 1.5, -2.5);
    } else if (mode === 'fishing') {
      if (this.angler.root.parent !== this.fishingGroup) {
        this.fishingGroup.add(this.angler.root);
      }
      this.angler.rodAnchor.visible = this.rodEquipped;
      if (!this.inBoat) {
        this.anglerPos.set(0, PIER_DECK_Y, -7.8);
      }
      this.anglerVelX = 0;
      this.anglerVelZ = 0;
      this.anglerYaw = Math.PI;
      this.anglerPitch = -0.05;
      this.castYaw = Math.PI;
      this.lookYawOffset = 0;
      this.angler.root.position.copy(this.anglerPos);
      this.angler.root.rotation.y = this.anglerYaw;
      this.snapFishingCamera();
    }
  }

  public snapFishingCamera(): void {
    const viewYaw = this.anglerYaw + this.lookYawOffset;
    if (this.cameraMode === 'first_person') {
      const lookDir = computeLookForward(viewYaw, this.anglerPitch);
      this.camPosCurrent.set(this.anglerPos.x, this.anglerPos.y + 1.66, this.anglerPos.z);
      this.camLookCurrent.set(
        this.camPosCurrent.x + lookDir.x * 16,
        this.camPosCurrent.y + lookDir.y * 16,
        this.camPosCurrent.z + lookDir.z * 16,
      );
    } else {
      const viewFwdX = Math.sin(viewYaw);
      const viewFwdZ = Math.cos(viewYaw);
      const camDist = 4.05;
      const horizDist = camDist * Math.cos(this.anglerPitch * 0.72);
      const vertOffset = 2.15 - Math.sin(this.anglerPitch * 0.88) * 1.85;
      const camX = this.anglerPos.x - viewFwdX * horizDist + viewFwdZ * 0.92;
      const camZ = this.anglerPos.z - viewFwdZ * horizDist - viewFwdX * 0.92;
      const camMinY = Math.max(0.95, anglerGroundY(camX, camZ) + 0.78);
      this.camPosCurrent.set(camX, Math.max(camMinY, this.anglerPos.y + vertOffset), camZ);
      const lookDir = computeLookForward(viewYaw, this.anglerPitch * 0.85);
      this.camLookCurrent.set(
        this.anglerPos.x + lookDir.x * 10,
        this.anglerPos.y + 1.35 + lookDir.y * 6.5,
        this.anglerPos.z + lookDir.z * 10,
      );
    }
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);
    this.angler.bodyGroup.visible = this.cameraMode !== 'first_person';
    this.angler.fpHandsGroup.visible = this.cameraMode === 'first_person' && this.rodEquipped;
  }

  public startDrivingRoute(
    distanceM: number,
    terrain: TerrainType,
    vehicleClass: VehicleClass,
    openWorld = false,
    targetWaterId = 'zarechye_pond',
    unlockedWaterIds: string[] = ['zarechye_pond'],
  ): void {
    this.setVehicleClass(vehicleClass);
    this.driveOpenWorld = openWorld;
    this.driveTargetWaterId = targetWaterId;
    this.driveUnlockedWaterIds = unlockedWaterIds.slice();
    this.driveTerrain = terrain;
    this.vehState = createInitialVehicleState();
    this.drivePos.set(this.vehState.x, this.vehState.y, this.vehState.z);
    this.driveHeading = 0;
    this.driveSpeedMs = 0;
    this.driveLateralVel = 0;
    this.driveArrived = false;
    this.driveMudSprayTimer = 0;

    if (openWorld) {
      const targetNode = OPEN_WORLD_NODE_BY_ID[targetWaterId] ?? OPEN_WORLD_WATER_NODES[0];
      this.driveTargetDistM = Math.max(120, Math.round(Math.hypot(targetNode.x, targetNode.z)));
      this.driveHazards = generateOpenWorldHazards();
      this.vehState.y = driveTerrainHeightAt(0, 0, 'asphalt', this.driveHazards, true);
      this.drivePos.set(this.vehState.x, this.vehState.y, this.vehState.z);

      this.roadMesh.visible = false;
      this.roadSideGround.visible = false;
      this.finishArch.visible = false;
      this.openWorldGround.visible = true;
      this.openWorldRoadsGroup.visible = true;

      this.rebuildOpenWorldNetwork();
      this.rebuildOpenWorldProps();
    } else {
      this.driveTargetDistM = Math.max(240, Math.min(720, Math.round(distanceM * 0.36)));
      this.driveHazards = generateRouteHazards(terrain, this.driveTargetDistM);
      this.vehState.y = driveTerrainHeightAt(0, 0, terrain, this.driveHazards, false);
      this.drivePos.set(this.vehState.x, this.vehState.y, this.vehState.z);

      this.roadMesh.visible = true;
      this.roadSideGround.visible = true;
      this.finishArch.visible = true;
      this.openWorldGround.visible = false;
      this.openWorldRoadsGroup.visible = false;

      this.roadMat.map = this.textures.roadMaps[terrain];
      this.roadMat.needsUpdate = true;
      this.sculptDrivingTerrain(terrain, this.driveTargetDistM);

      const finishX = roadCenterX(-this.driveTargetDistM, terrain);
      const finishY = driveTerrainHeightAt(finishX, -this.driveTargetDistM, terrain, this.driveHazards, false);
      this.finishArch.position.set(finishX, finishY, -this.driveTargetDistM);
      this.finishArch.rotation.y = roadTangentAngle(-this.driveTargetDistM, terrain);

      // Build or place amber Cargo Loading Zone arch at ~38% distance for 2-step delivery contracts
      if (this.deliveryJobActive) {
        if (!this.pickupZoneArch) {
          const pArch = new THREE.Group();
          const postMat = new THREE.MeshStandardMaterial({ color: 0xe6a12e, roughness: 0.42, emissive: 0x3b2400 });
          const crateMat = new THREE.MeshStandardMaterial({ color: 0x9b6d3f, roughness: 0.88 });
          [-4.2, 4.2].forEach((px) => {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.2, 0.42), postMat);
            post.position.set(px, 2.1, 0);
            pArch.add(post);
          });
          const beam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.48, 0.48), postMat);
          beam.position.set(0, 4.1, 0);
          pArch.add(beam);
          const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.4), crateMat);
          crate.position.set(5.4, 0.5, 0.8);
          pArch.add(crate);
          this.pickupZoneArch = pArch;
          this.drivingGroup.add(pArch);
        }
        const pickupZ = -Math.round(this.driveTargetDistM * 0.38);
        const pickupX = roadCenterX(pickupZ, terrain);
        const pickupY = driveTerrainHeightAt(pickupX, pickupZ, terrain, this.driveHazards, false);
        this.pickupZoneArch.position.set(pickupX, pickupY, pickupZ);
        this.pickupZoneArch.rotation.y = roadTangentAngle(pickupZ, terrain);
        this.pickupZoneArch.visible = true;
      } else if (this.pickupZoneArch) {
        this.pickupZoneArch.visible = false;
      }

      this.rebuildRoadsideProps(terrain, this.driveTargetDistM);
    }

    this.setSceneMode('driving');
    this.driveCameraSnap = true;

    const initChaseDist = vehicleClass === 'hovercraft' ? 8.6 : vehicleClass === 'swamp_buggy' ? 7.8 : 7.0;
    const initChaseH = vehicleClass === 'swamp_buggy' ? 3.25 : 2.35;
    this.camPosCurrent.set(0, this.vehState.y + initChaseH, initChaseDist);
    this.camLookCurrent.set(0, this.vehState.y + 0.95, -3.2);
  }

  private buildOpenWorldGround(): void {
    const spanX = OPEN_WORLD_BOUNDS.maxX - OPEN_WORLD_BOUNDS.minX + 60;
    const spanZ = OPEN_WORLD_BOUNDS.maxZ - OPEN_WORLD_BOUNDS.minZ + 60;
    const centerZ = (OPEN_WORLD_BOUNDS.minZ + OPEN_WORLD_BOUNDS.maxZ) * 0.5;
    const segX = this.isSoftwareGl ? 64 : 112;
    const segZ = this.isSoftwareGl ? 80 : 140;

    this.openWorldGroundGeo = new THREE.PlaneGeometry(spanX, spanZ, segX, segZ);
    this.openWorldGroundGeo.rotateX(-Math.PI / 2);
    const pos = this.openWorldGroundGeo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);

    const colAsphaltEdge = new THREE.Color(0x6e736e);
    const colDirtEdge = new THREE.Color(0x7c684d);
    const colMudEdge = new THREE.Color(0x564331);
    const colSwamp = new THREE.Color(0x5e6e48);
    const colIceWater = new THREE.Color(0x688ba0);
    const colMeadow = new THREE.Color(0xb2c897);
    const colTaiga = new THREE.Color(0x6b825d);

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i) + centerZ;
      const sample = sampleOpenWorldSurface(wx, wz);
      pos.setY(i, sample.baseHeightY);

      if (sample.distFromRoadM < sample.roadWidthM * 0.72) {
        if (sample.terrain === 'asphalt') _color.copy(colAsphaltEdge);
        else if (sample.terrain === 'dirt') _color.copy(colDirtEdge);
        else if (sample.terrain === 'mud') _color.copy(colMudEdge);
        else if (sample.terrain === 'swamp') _color.copy(colSwamp);
        else _color.copy(colIceWater);
      } else {
        const edgeBase =
          sample.terrain === 'swamp'
            ? colSwamp
            : sample.terrain === 'ice_water'
              ? colIceWater
              : colMeadow;
        _color.copy(edgeBase).lerp(
          colTaiga,
          THREE.MathUtils.clamp((sample.distFromRoadM - 16) / 56, 0, 1),
        );
      }
      cols[i * 3] = _color.r;
      cols[i * 3 + 1] = _color.g;
      cols[i * 3 + 2] = _color.b;
    }

    this.openWorldGroundGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.openWorldGroundGeo.computeVertexNormals();
    this.openWorldGroundGeo.computeBoundingSphere();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.textures.grassMap,
      normalMap: this.textures.grassNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.92,
    });
    this.openWorldGround = new THREE.Mesh(this.openWorldGroundGeo, mat);
    this.openWorldGround.position.set(0, 0, centerZ);
    this.openWorldGround.receiveShadow = true;
    this.openWorldGround.visible = false;
    this.drivingGroup.add(this.openWorldGround);
  }

  private buildOpenWorldRoadRibbon(seg: OpenWorldRoadSegment): THREE.Mesh {
    const samples: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < seg.points.length - 1; i++) {
      const a = seg.points[i];
      const b = seg.points[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(3, Math.ceil(len / 3.0));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        samples.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    }
    const lastPt = seg.points[seg.points.length - 1];
    samples.push({ x: lastPt.x, z: lastPt.z });

    const colsAcross = 5;
    const vertCount = samples.length * colsAcross;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    let cumDist = 0;
    for (let r = 0; r < samples.length; r++) {
      const cur = samples[r];
      const prev = samples[Math.max(0, r - 1)];
      const next = samples[Math.min(samples.length - 1, r + 1)];
      if (r > 0) cumDist += Math.hypot(cur.x - prev.x, cur.z - prev.z);

      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen;
      tz /= tLen;
      const rx = -tz;
      const rz = tx;

      for (let c = 0; c < colsAcross; c++) {
        const frac = c / (colsAcross - 1) - 0.5; // -0.5 .. 0 .. +0.5
        const wx = cur.x + rx * frac * seg.widthM;
        const wz = cur.z + rz * frac * seg.widthM;
        const crown = (1 - Math.abs(frac) * 1.75) * 0.08 + 0.085;
        const wy = driveTerrainHeightAt(wx, wz, seg.terrain, this.driveHazards, true) + crown;
        const vIdx = r * colsAcross + c;
        positions[vIdx * 3] = wx;
        positions[vIdx * 3 + 1] = wy;
        positions[vIdx * 3 + 2] = wz;
        uvs[vIdx * 2] = c / (colsAcross - 1);
        uvs[vIdx * 2 + 1] = cumDist / 9.5;
      }

      if (r < samples.length - 1) {
        for (let c = 0; c < colsAcross - 1; c++) {
          const a = r * colsAcross + c;
          const b = a + 1;
          const d = (r + 1) * colsAcross + c;
          const e = d + 1;
          // Counter-clockwise from above (+Y): (a -> b -> d) and (b -> e -> d)
          indices.push(a, b, d, b, e, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: seg.terrain === 'ice_water' ? 0xcde2ef : 0xffffff,
      map: this.textures.roadMaps[seg.terrain],
      normalMap: this.textures.roadNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: seg.terrain === 'ice_water' ? 0.34 : 0.88,
      metalness: seg.terrain === 'ice_water' ? 0.16 : 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  private createSignPlankTexture(
    title: string,
    distanceM: number,
    terrain: TerrainType,
    arrowChar: string,
    isTarget: boolean,
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;

    // Painted timber signpost board with reflective metal border
    ctx.fillStyle = isTarget ? '#2c4a35' : '#242e28';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = isTarget ? '#f0c464' : '#cbd9ce';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 118);

    // Arrow direction badge on left
    ctx.fillStyle = isTarget ? '#d49a38' : '#36473d';
    ctx.fillRect(14, 14, 86, 100);
    ctx.fillStyle = isTarget ? '#121a15' : '#f2f7f3';
    ctx.font = 'bold 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(arrowChar, 57, 66);

    // Water destination name + distance
    ctx.fillStyle = '#f4f8f3';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 114, 46);

    const badgeMap: Record<TerrainType, { text: string; bg: string; fg: string }> = {
      asphalt: { text: 'АСФАЛЬТ · СЕДАН', bg: '#2f7a4d', fg: '#ecfff3' },
      dirt: { text: 'ГРУНТ · ОСТОРОЖНО', bg: '#8a6d29', fg: '#fff8de' },
      mud: { text: 'ГРЯЗЬ · 4x4', bg: '#9e4d23', fg: '#fff1e6' },
      swamp: { text: 'БОЛОТО · ШЕРП', bg: '#8f2924', fg: '#ffecea' },
      ice_water: { text: 'ВОДА/ЛЁД · СВП', bg: '#236c8a', fg: '#e8f8ff' },
    };
    const b = badgeMap[terrain];

    ctx.fillStyle = '#d9e5dc';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(`${distanceM} м`, 114, 92);

    ctx.fillStyle = b.bg;
    ctx.fillRect(236, 70, 256, 38);
    ctx.fillStyle = b.fg;
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.text, 364, 90);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy() || 4);
    this.openWorldSignTextures.push(tex);
    return tex;
  }

  private buildOpenWorldSignpostGroup(sign: OpenWorldSignpost): THREE.Group {
    const g = new THREE.Group();
    const groundY = driveTerrainHeightAt(sign.x, sign.z, 'dirt', this.driveHazards, true);
    g.position.set(sign.x, groundY, sign.z);
    g.rotation.y = sign.yaw;

    const postMat = new THREE.MeshStandardMaterial({
      color: 0x5c422a,
      map: this.textures.woodMap,
      roughness: 0.9,
    });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.6, 8), postMat);
    post.position.y = 1.8;
    post.castShadow = true;
    g.add(post);

    // Finial cap
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.22, 8), postMat);
    cap.position.y = 3.68;
    g.add(cap);

    sign.entries.forEach((entry, idx) => {
      const node = OPEN_WORLD_NODE_BY_ID[entry.waterId];
      const dx = node.x - sign.x;
      const dz = node.z - sign.z;
      const localAngle = Math.atan2(dx, -dz); // negative Z is ahead; dx<0 left, dx>0 right
      let arrowChar = '↑';
      if (localAngle < -0.75) arrowChar = '←';
      else if (localAngle < -0.25) arrowChar = '↖';
      else if (localAngle > 0.75) arrowChar = '→';
      else if (localAngle > 0.25) arrowChar = '↗';

      const isTarget = entry.waterId === this.driveTargetWaterId;
      const tex = this.createSignPlankTexture(
        entry.label,
        entry.distanceM,
        entry.terrain,
        arrowChar,
        isTarget,
      );
      const boardFaceMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.52,
        emissive: new THREE.Color(isTarget ? 0x3b2c12 : 0x101812),
        emissiveIntensity: isTarget ? 0.35 : 0.12,
      });
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.54, 0.08), [
        postMat,
        postMat,
        postMat,
        postMat,
        boardFaceMat,
        boardFaceMat,
      ]);
      board.position.set(0, 3.15 - idx * 0.62, 0);
      board.rotation.y = THREE.MathUtils.clamp(-localAngle * 0.28, -0.42, 0.42);
      board.castShadow = true;
      g.add(board);
    });

    return g;
  }

  private rebuildOpenWorldNetwork(): void {
    // Clear previous network & textures
    for (const tex of this.openWorldSignTextures) tex.dispose();
    this.openWorldSignTextures = [];
    while (this.openWorldRoadsGroup.children.length > 0) {
      const ch = this.openWorldRoadsGroup.children[0];
      ch.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
      this.openWorldRoadsGroup.remove(ch);
    }

    // 1. All 10 branching open-world road corridors
    for (const seg of OPEN_WORLD_ROAD_SEGMENTS) {
      this.openWorldRoadsGroup.add(this.buildOpenWorldRoadRibbon(seg));
    }

    // 2. 3D Wooden Multi-Arrow Signposts at all road intersections
    for (const sign of OPEN_WORLD_SIGNPOSTS) {
      this.openWorldRoadsGroup.add(this.buildOpenWorldSignpostGroup(sign));
    }

    // 3. Lake / River Camp Arrival Arches + Water Cove Previews at all 10 water nodes
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x6b4d31,
      map: this.textures.woodMap,
      roughness: 0.88,
    });
    const coveWaterMat = new THREE.MeshStandardMaterial({
      color: 0x1e5c6b,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.9,
    });

    for (const node of OPEN_WORLD_WATER_NODES) {
      const gy = driveTerrainHeightAt(node.x, node.z, node.terrain, this.driveHazards, true);
      const isTarget = node.waterId === this.driveTargetWaterId;
      const camp = new THREE.Group();
      camp.position.set(node.x, gy, node.z);
      camp.rotation.y = node.campYaw;

      [-6.2, 6.2].forEach((px) => {
        const logPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 5.6, 8), pillarMat);
        logPillar.position.set(px, 2.8, 0);
        logPillar.castShadow = true;
        camp.add(logPillar);
      });
      const crossLog = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 13.8, 8), pillarMat);
      crossLog.rotation.z = Math.PI / 2;
      crossLog.position.set(0, 5.4, 0);
      camp.add(crossLog);

      const signTex = this.createSignPlankTexture(
        node.shortName,
        Math.round(Math.hypot(node.x, node.z)),
        node.terrain,
        '⚓',
        isTarget,
      );
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.45,
        emissive: new THREE.Color(isTarget ? 0x5c4116 : 0x14241c),
        emissiveIntensity: isTarget ? 0.55 : 0.2,
      });
      const signboard = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.35, 0.18), signMat);
      signboard.position.set(0, 4.7, 0);
      camp.add(signboard);

      // Shimmering lake bay just past the camp gate so each destination looks like a real shoreline!
      const lakeBay = new THREE.Mesh(new THREE.CircleGeometry(18, 22), coveWaterMat);
      lakeBay.rotation.x = -Math.PI / 2;
      lakeBay.position.set(0, 0.08, -24);
      camp.add(lakeBay);

      if (isTarget) {
        const beaconRing = new THREE.Mesh(
          new THREE.RingGeometry(4.6, 5.4, 28),
          new THREE.MeshBasicMaterial({
            color: 0xf4be52,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
          }),
        );
        beaconRing.rotation.x = -Math.PI / 2;
        beaconRing.position.set(0, 0.12, 0);
        camp.add(beaconRing);
      }

      this.openWorldRoadsGroup.add(camp);
    }
  }

  private rebuildOpenWorldProps(): void {
    while (this.roadPropsGroup.children.length > 0) {
      this.roadPropsGroup.remove(this.roadPropsGroup.children[0]);
    }
    this.driveTreeObstacles = [];

    // 1. Visible 3D Mud Puddles, Ruts, Washout Ditches & Bogs along branching off-road tracks
    const puddleWaterMat = new THREE.MeshStandardMaterial({
      color: 0x383124,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    });
    const darkMudMat = new THREE.MeshStandardMaterial({
      color: 0x3f2d1e,
      roughness: 0.96,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const roadRockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.rockMap,
      normalMap: this.textures.rockNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.86,
      metalness: 0.06,
    });
    const roadLogMat = new THREE.MeshStandardMaterial({
      color: 0x5c4632,
      map: this.textures.pineBarkMap,
      roughness: 0.94,
    });

    // High-contrast warning signs & barrier bollards at entrances to Mud / Swamp / Ice-Water branches
    for (const seg of OPEN_WORLD_ROAD_SEGMENTS) {
      if (seg.terrain === 'asphalt' || seg.terrain === 'dirt' || seg.points.length < 2) continue;
      const p0 = seg.points[0];
      const p1 = seg.points[1];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz) || 1;
      const fx = dx / len;
      const fz = dz / len;
      const rx = -fz;
      const rz = fx;
      const distAlong = Math.min(13, len * 0.32);
      const cx = p0.x + fx * distAlong;
      const cz = p0.z + fz * distAlong;
      const yaw = Math.atan2(fx, fz);

      for (const side of [-1, 1]) {
        const sx = cx + rx * side * (seg.widthM * 0.44);
        const sz = cz + rz * side * (seg.widthM * 0.44);
        const sy = driveTerrainHeightAt(sx, sz, seg.terrain, this.driveHazards, true);
        const sign = createRoadHazardSign(side === -1 ? seg.terrain : 'barrier');
        sign.position.set(sx, sy, sz);
        sign.rotation.y = yaw + Math.PI;
        this.roadPropsGroup.add(sign);
        this.driveTreeObstacles.push({
          kind: 'circle',
          x: sx,
          z: sz,
          radius: 0.42,
          obstacleKind: 'barrier',
        });
      }
    }

    for (let hi = 0; hi < this.driveHazards.length; hi++) {
      const haz = this.driveHazards[hi];
      const centerY = driveTerrainHeightAt(haz.x, haz.z, 'mud', this.driveHazards, true);
      const rimY = driveTerrainHeightAt(haz.x + haz.radiusX * 0.95, haz.z, 'mud', this.driveHazards, true);

      if (haz.kind === 'puddle' || haz.kind === 'bog') {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 18), puddleWaterMat);
        disc.rotation.x = -Math.PI / 2;
        disc.scale.set(haz.radiusX * 0.92, haz.radiusZ * 0.92, 1);
        disc.position.set(haz.x, Math.max(centerY + 0.07, rimY - 0.06), haz.z);
        this.roadPropsGroup.add(disc);

        const rim = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.12, 18), darkMudMat);
        rim.rotation.x = -Math.PI / 2;
        rim.scale.set(haz.radiusX, haz.radiusZ, 1);
        rim.position.set(haz.x, rimY + 0.04, haz.z);
        this.roadPropsGroup.add(rim);

        if (haz.kind === 'bog') {
          const rockX = haz.x + (hi % 2 === 0 ? -1 : 1) * (haz.radiusX * 0.88);
          const rockZ = haz.z - haz.radiusZ * 0.45;
          const rockY = driveTerrainHeightAt(rockX, rockZ, 'mud', this.driveHazards, true);
          const boulder = new THREE.Mesh(this.boulderGeo, roadRockMat);
          boulder.scale.set(0.85, 0.58, 0.78);
          boulder.position.set(rockX, rockY - 0.08, rockZ);
          boulder.rotation.y = hi * 1.1;
          boulder.castShadow = true;
          this.roadPropsGroup.add(boulder);
          this.driveTreeObstacles.push({
            kind: 'circle',
            x: rockX,
            z: rockZ,
            radius: 0.72,
            obstacleKind: 'rock',
          });
        }
      } else if (haz.kind === 'rut') {
        for (const side of [-1.15, 1.15]) {
          const track = new THREE.Mesh(new THREE.PlaneGeometry(0.95, haz.radiusZ * 1.8), darkMudMat);
          track.rotation.x = -Math.PI / 2;
          track.rotation.z = -haz.rotationY;
          track.position.set(haz.x + side, centerY + 0.08, haz.z);
          this.roadPropsGroup.add(track);
        }
      } else {
        const trench = new THREE.Mesh(
          new THREE.PlaneGeometry(haz.radiusX * 1.8, haz.radiusZ * 1.55),
          darkMudMat,
        );
        trench.rotation.x = -Math.PI / 2;
        trench.rotation.z = -haz.rotationY;
        trench.position.set(haz.x, centerY + 0.085, haz.z);
        this.roadPropsGroup.add(trench);

        const logSide = hi % 2 === 0 ? 1 : -1;
        const logX = haz.x + logSide * (haz.radiusX * 0.76);
        const logZ = haz.z - 0.4;
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.5, 8), roadLogMat);
        log.rotation.z = Math.PI / 2 + 0.08;
        log.position.set(logX, rimY + 0.16, logZ);
        log.castShadow = true;
        this.roadPropsGroup.add(log);
        this.driveTreeObstacles.push({
          kind: 'circle',
          x: logX,
          z: logZ,
          radius: 0.85,
          obstacleKind: 'log',
        });
      }
    }

    // 2. Forest Trees & Roadside Shrubs across the open world, clearing all roads & lake camps
    const hash01 = (n: number) => {
      const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
      return s - Math.floor(s);
    };
    const count = 260;
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.pineBarkMap,
      normalMap: this.textures.pineBarkNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.92,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x9ab28e,
      map: this.textures.pineBoughSprayMap,
      vertexColors: true,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.91,
      envMapIntensity: 0.22,
    });
    applyWindSway(canopyMat, this.windTimeUniform, 0.04, 1.4, this.windStrengthUniform);

    const trunks = new THREE.InstancedMesh(this.pineTrunkGeo, trunkMat, count);
    const canopies = new THREE.InstancedMesh(this.pineCanopyGeo, canopyMat, count);
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    canopies.castShadow = true;
    canopies.receiveShadow = true;

    let tIdx = 0;
    for (let i = 0; i < count * 2 && tIdx < count; i++) {
      const x =
        OPEN_WORLD_BOUNDS.minX +
        14 +
        hash01(i * 19.3) * (OPEN_WORLD_BOUNDS.maxX - OPEN_WORLD_BOUNDS.minX - 28);
      const z =
        OPEN_WORLD_BOUNDS.maxZ -
        18 -
        hash01(i * 31.7) * (OPEN_WORLD_BOUNDS.maxZ - OPEN_WORLD_BOUNDS.minZ - 28);
      if (Math.hypot(x, z) < 22) continue;
      if (OPEN_WORLD_WATER_NODES.some((n) => Math.hypot(x - n.x, z - n.z) < 20)) continue;
      const surf = sampleOpenWorldSurface(x, z);
      if (surf.distFromRoadM < surf.roadWidthM * 0.85 + 2.4) continue;

      const s = 0.88 + hash01(i * 37.1) * 0.78;
      const sx = s * (0.86 + hash01(i * 17.3) * 0.26);
      const sy = s * (0.86 + hash01(i * 23.7) * 0.34);
      const baseY = surf.baseHeightY - 0.1;
      _v1.set(x, baseY, z);
      _euler.set(
        (hash01(i * 41.3) - 0.5) * 0.055,
        i * 1.17,
        (hash01(i * 43.9) - 0.5) * 0.055,
      );
      _quat.setFromEuler(_euler);
      _scale.set(sx, sy, sx);
      _mat.compose(_v1, _quat, _scale);
      canopies.setMatrixAt(tIdx, _mat);
      trunks.setMatrixAt(tIdx, _mat);
      _color.setHex(0xffffff).offsetHSL(
        (hash01(i * 13.7) - 0.5) * 0.03,
        0,
        ((i % 7) - 3) * 0.032,
      );
      canopies.setColorAt(tIdx, _color);
      tIdx++;
      this.driveTreeObstacles.push({ kind: 'circle', x, z, radius: 0.44 * sx });
    }
    trunks.count = tIdx;
    canopies.count = tIdx;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.roadPropsGroup.add(trunks, canopies);
  }

  private sculptDrivingTerrain(terrain: TerrainType, trackLen: number): void {
    const zOffset = -Math.round(trackLen * 0.5) + 12;
    this.roadMesh.position.set(0, 0, zOffset);
    this.roadSideGround.position.set(0, 0, zOffset);

    // 1. Sculpt winding road ribbon along roadCenterX(wz, terrain)
    const rPos = this.roadGeo.attributes.position as THREE.BufferAttribute;
    const roadHalfW = 5.8;
    const cols = 13;
    for (let i = 0; i < rPos.count; i++) {
      const colIdx = i % cols;
      const fracX = colIdx / (cols - 1) - 0.5; // -0.5..0.5
      const localZ = rPos.getZ(i);
      const wz = localZ + zOffset;
      const cx = roadCenterX(wz, terrain);
      const wx = cx + fracX * (roadHalfW * 2);
      const wy = driveTerrainHeightAt(wx, wz, terrain, this.driveHazards) + 0.045;
      rPos.setXYZ(i, wx, wy, localZ);
    }
    rPos.needsUpdate = true;
    this.roadGeo.computeVertexNormals();
    this.roadGeo.computeBoundingSphere();

    // 2. Sculpt wide open-world terrain (210m wide) with vertex coloring for mud ruts, ditches & meadows
    const sgPos = this.roadSideGroundGeo.attributes.position as THREE.BufferAttribute;
    const sgCol = this.roadSideGroundGeo.attributes.color as THREE.BufferAttribute;
    const grassCol = new THREE.Color(terrain === 'ice_water' ? 0xd2e1ea : terrain === 'swamp' ? 0x6f7f56 : 0xb8cc9d);
    const forestCol = new THREE.Color(terrain === 'ice_water' ? 0xaec2cf : 0x7a8f6a);
    const mudCol = new THREE.Color(terrain === 'ice_water' ? 0x456072 : 0x5c4734);

    for (let i = 0; i < sgPos.count; i++) {
      const wx = sgPos.getX(i);
      const localZ = sgPos.getZ(i);
      const wz = localZ + zOffset;
      const wy = driveTerrainHeightAt(wx, wz, terrain, this.driveHazards);
      sgPos.setY(i, wy);

      const dRoad = Math.abs(wx - roadCenterX(wz, terrain));
      if (dRoad < 6.4) {
        _color.copy(mudCol);
      } else if (dRoad < 24) {
        _color.copy(grassCol);
      } else {
        _color.copy(grassCol).lerp(forestCol, THREE.MathUtils.clamp((dRoad - 24) / 48, 0, 1));
      }
      sgCol.setXYZ(i, _color.r, _color.g, _color.b);
    }
    sgPos.needsUpdate = true;
    sgCol.needsUpdate = true;
    this.roadSideGroundGeo.computeVertexNormals();
    this.roadSideGroundGeo.computeBoundingSphere();
  }

  private rebuildRoadsideProps(terrain: TerrainType, trackLen: number): void {
    while (this.roadPropsGroup.children.length > 0) {
      this.roadPropsGroup.remove(this.roadPropsGroup.children[0]);
    }
    this.driveTreeObstacles = [];

    // 1. Render Visible 3D Forest Road Hazards: Deep Puddles, Muddy Ruts, Washout Ditches & Bogs!
    const puddleWaterMat = new THREE.MeshStandardMaterial({
      color: terrain === 'ice_water' ? 0x26485e : terrain === 'swamp' ? 0x2c3620 : 0x3b3224,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    });
    const darkMudMat = new THREE.MeshStandardMaterial({
      color: terrain === 'ice_water' ? 0x4d5e6b : 0x3f2d1e,
      roughness: 0.96,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const fallenLogMat = new THREE.MeshStandardMaterial({
      color: 0x5c4632,
      map: this.textures.pineBarkMap,
      roughness: 0.94,
    });

    for (const haz of this.driveHazards) {
      const rimY = driveTerrainHeightAt(
        haz.x + haz.radiusX * 0.95,
        haz.z,
        terrain,
        this.driveHazards,
      );
      const centerY = driveTerrainHeightAt(haz.x, haz.z, terrain, this.driveHazards);

      if (haz.kind === 'puddle' || haz.kind === 'bog') {
        // Glossy reflective muddy water sheet filling the depression
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddleWaterMat);
        disc.rotation.x = -Math.PI / 2;
        disc.scale.set(haz.radiusX * 0.92, haz.radiusZ * 0.92, 1);
        disc.position.set(haz.x, Math.max(centerY + 0.06, rimY - 0.07), haz.z);
        disc.receiveShadow = true;
        this.roadPropsGroup.add(disc);

        // Wet dark mud shoreline ring around the puddle
        const rim = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.12, 20), darkMudMat);
        rim.rotation.x = -Math.PI / 2;
        rim.scale.set(haz.radiusX, haz.radiusZ, 1);
        rim.position.set(haz.x, rimY + 0.03, haz.z);
        this.roadPropsGroup.add(rim);
      } else if (haz.kind === 'rut') {
        // Twin deeply churned muddy tractor/truck wheel tracks («колея»)
        for (const side of [-1.15, 1.15]) {
          const track = new THREE.Mesh(
            new THREE.PlaneGeometry(0.95, haz.radiusZ * 1.85),
            darkMudMat,
          );
          track.rotation.x = -Math.PI / 2;
          track.rotation.z = -haz.rotationY;
          track.position.set(haz.x + side, centerY + 0.07, haz.z);
          this.roadPropsGroup.add(track);
        }
        // Standing murky water inside the deepest rut trough
        const rutWater = new THREE.Mesh(
          new THREE.PlaneGeometry(0.62, haz.radiusZ * 1.45),
          puddleWaterMat,
        );
        rutWater.rotation.x = -Math.PI / 2;
        rutWater.position.set(haz.x + 1.15, centerY + 0.085, haz.z);
        this.roadPropsGroup.add(rutWater);
      } else if (haz.kind === 'ditch') {
        // Transverse rain-eroded ditch / washout («ров») with muddy trough and wet water seam
        const trench = new THREE.Mesh(
          new THREE.PlaneGeometry(haz.radiusX * 1.9, haz.radiusZ * 1.65),
          darkMudMat,
        );
        trench.rotation.x = -Math.PI / 2;
        trench.position.set(haz.x, centerY + 0.08, haz.z);
        this.roadPropsGroup.add(trench);

        const waterSeam = new THREE.Mesh(
          new THREE.PlaneGeometry(haz.radiusX * 1.55, haz.radiusZ * 0.72),
          puddleWaterMat,
        );
        waterSeam.rotation.x = -Math.PI / 2;
        waterSeam.position.set(haz.x, Math.max(centerY + 0.09, rimY - 0.14), haz.z);
        this.roadPropsGroup.add(waterSeam);

        // Eroded branch/log on edge of ditch as visual & physical hazard cue
        const branchX = haz.x + haz.radiusX * 0.78;
        const branchZ = haz.z - 0.5;
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.5, 8), fallenLogMat);
        branch.rotation.z = Math.PI / 2 + 0.12;
        branch.position.set(branchX, rimY + 0.14, branchZ);
        branch.castShadow = true;
        this.roadPropsGroup.add(branch);
        this.driveTreeObstacles.push({
          kind: 'circle',
          x: branchX,
          z: branchZ,
          radius: 0.85,
          obstacleKind: 'log',
        });

        if (terrain === 'mud' || terrain === 'swamp' || terrain === 'ice_water') {
          const signX = haz.x - haz.radiusX * 0.92;
          const signZ = haz.z + 1.8;
          const signY = driveTerrainHeightAt(signX, signZ, terrain, this.driveHazards);
          const sign = createRoadHazardSign(terrain);
          sign.position.set(signX, signY, signZ);
          this.roadPropsGroup.add(sign);
          this.driveTreeObstacles.push({
            kind: 'circle',
            x: signX,
            z: signZ,
            radius: 0.42,
            obstacleKind: 'barrier',
          });
        }
      }
    }

    // 2. Open-World Forest Trees scattered across the wide ±76m woods (leaves driveable detours!)
    const hash01 = (n: number) => {
      const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
      return s - Math.floor(s);
    };
    const count = 160;
    const isBirch = terrain === 'dirt';
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: isBirch ? this.textures.birchBarkMap : this.textures.pineBarkMap,
      normalMap: isBirch ? null : this.textures.pineBarkNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.92,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: terrain === 'ice_water' ? 0x9ab2b6 : isBirch ? 0xc0d4a8 : 0x98b28c,
      map: isBirch ? this.textures.birchTwigClusterMap : this.textures.pineBoughSprayMap,
      vertexColors: true,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.91,
      envMapIntensity: 0.22,
    });
    applyWindSway(canopyMat, this.windTimeUniform, 0.04, 1.4, this.windStrengthUniform);

    const trunks = new THREE.InstancedMesh(
      isBirch ? this.birchTrunkGeo : this.pineTrunkGeo,
      trunkMat,
      count,
    );
    const canopies = new THREE.InstancedMesh(
      isBirch ? this.birchCanopyGeo : this.pineCanopyGeo,
      canopyMat,
      count,
    );
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    canopies.castShadow = true;
    canopies.receiveShadow = true;

    let tIdx = 0;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 14 - (i / count) * (trackLen + 68);
      const roadX = roadCenterX(z, terrain);
      // Wide open clearings (10m..74m from centerline) so player can veer off-road between trees!
      const lateralOffset = 10.5 + hash01(i * 19.3) * 62;
      const x = THREE.MathUtils.clamp(
        roadX + side * lateralOffset,
        -OPEN_DRIVE_HALF_WIDTH + 6,
        OPEN_DRIVE_HALF_WIDTH - 6,
      );
      if (Math.abs(x - roadX) < 8.5) continue;
      const s = 0.88 + hash01(i * 37.1) * 0.78;
      const sx = s * (0.86 + hash01(i * 13.3) * 0.26);
      const sy = s * (0.84 + hash01(i * 17.7) * 0.36);
      const baseY = driveTerrainHeightAt(x, z, terrain, this.driveHazards) - 0.1;

      _v1.set(x, baseY, z);
      _euler.set(
        (hash01(i * 29.1) - 0.5) * 0.055,
        i * 1.17,
        (hash01(i * 31.3) - 0.5) * 0.055,
      );
      _quat.setFromEuler(_euler);
      _scale.set(sx, sy, sx);
      _mat.compose(_v1, _quat, _scale);
      canopies.setMatrixAt(tIdx, _mat);
      trunks.setMatrixAt(tIdx, _mat);

      _color.setHex(0xffffff).offsetHSL(
        (hash01(i * 11.7) - 0.5) * 0.032,
        0,
        ((i % 7) - 3) * 0.035,
      );
      canopies.setColorAt(tIdx, _color);
      tIdx++;

      this.driveTreeObstacles.push({ kind: 'circle', x, z, radius: 0.44 * sx });
    }
    trunks.count = tIdx;
    canopies.count = tIdx;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.roadPropsGroup.add(trunks, canopies);

    // 3. Roadside shrubs along the curved trail edges (curved dome foliage)
    const roadBushCount = 84;
    const roadBushMat = new THREE.MeshStandardMaterial({
      color: terrain === 'ice_water' ? 0x99b2ac : 0xadc49a,
      map: this.textures.shrubLeafMap,
      vertexColors: true,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.92,
      envMapIntensity: 0.22,
    });
    applyWindSway(roadBushMat, this.windTimeUniform, 0.075, 0.14, this.windStrengthUniform, 1.3);
    const roadBushes = new THREE.InstancedMesh(this.bushGeo, roadBushMat, roadBushCount);
    roadBushes.castShadow = true;
    roadBushes.receiveShadow = true;
    for (let i = 0; i < roadBushCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 8 - (i / roadBushCount) * (trackLen + 38);
      const roadX = roadCenterX(z, terrain);
      const x = roadX + side * (7.8 + hash01(i * 13.7) * 22);
      const s = 0.85 + hash01(i * 23.1) * 0.9;
      const by = driveTerrainHeightAt(x, z, terrain, this.driveHazards) - 0.05;
      _v1.set(x, by, z);
      _quat.setFromAxisAngle(_v2.set(0, 1, 0), i * 2.1);
      _scale.set(s * 1.1, s, s * 1.1);
      _mat.compose(_v1, _quat, _scale);
      roadBushes.setMatrixAt(i, _mat);
      _color.setHex(0xffffff).offsetHSL(0, 0, ((i % 5) - 2) * 0.045);
      roadBushes.setColorAt(i, _color);
    }
    roadBushes.computeBoundingSphere();
    this.roadPropsGroup.add(roadBushes);
  }

  private syncBasinUniforms(water: WaterBody): void {
    const shape = setActiveBasinShape(water.shapeType);
    this.waterMat.uniforms.uBasinA.value.set(
      shape.baseRadius,
      shape.ellipseX,
      shape.ellipseZ,
      shape.mouthWidening,
    );
    this.waterMat.uniforms.uBasinB.value.set(
      shape.h2Amp,
      shape.h2Phase,
      shape.h3Amp,
      shape.h3Phase,
    );
    this.waterMat.uniforms.uBasinC.value.set(
      shape.h4Amp,
      shape.h4Phase,
      shape.h5Amp,
      shape.h5Phase,
    );
    this.waterMat.uniforms.uBasinD.value.set(
      shape.pinchAmp,
      shape.pinchFreq,
      shape.pinchPhase,
      0.0,
    );
    this.waterMat.uniforms.uCurrentVec.value.set(
      shape.currentDirX,
      shape.currentDirZ,
      water.currentStrength,
    );
    this.container.dataset.waterShape = water.shapeType ?? 'pond_coves';
    this.container.dataset.waterCurrent = water.currentStrength.toFixed(2);
  }

  private rebuildShoreMesh(): void {
    const geo = this.shoreMesh.geometry as THREE.PlaneGeometry;
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const colAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
    const lakeBedCol = new THREE.Color(0x3a372c);
    const wetBankCol = new THREE.Color(0x6e624c);
    const grassBankCol = new THREE.Color(0xc4d4b0);
    const forestFloorCol = new THREE.Color(0x889978);

    for (let i = 0; i < posAttr.count; i++) {
      const worldX = posAttr.getX(i) + LAKE_CENTER_X;
      const worldZ = posAttr.getZ(i) + LAKE_CENTER_Z;
      const y = shoreHeightAt(worldX, worldZ);
      posAttr.setY(i, y);

      if (colAttr) {
        if (y < -0.15) {
          _color.copy(lakeBedCol).lerp(wetBankCol, THREE.MathUtils.clamp((y + 1.4) / 1.25, 0, 1));
        } else if (y < 0.42) {
          _color.copy(wetBankCol).lerp(grassBankCol, THREE.MathUtils.clamp((y + 0.15) / 0.57, 0, 1));
        } else if (y < 2.2) {
          _color.copy(grassBankCol).lerp(forestFloorCol, THREE.MathUtils.clamp((y - 0.42) / 1.78, 0, 1));
        } else {
          _color.copy(forestFloorCol);
        }
        colAttr.setXYZ(i, _color.r, _color.g, _color.b);
      }
    }
    posAttr.needsUpdate = true;
    if (colAttr) colAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }

  private rebuildWaterEnvironment(water: WaterBody): void {
    this.syncBasinUniforms(water);
    this.rebuildShoreMesh();

    // Snap angler back to pier if shore moved over their old standing position
    if (this.anglerPos.z < -10.5 && !this.inBoat && lakeSignedLandDist(this.anglerPos.x, this.anglerPos.z) < 0.75) {
      this.anglerPos.set(0, PIER_DECK_Y, -7.8);
      this.anglerYaw = Math.PI;
    }

    while (this.lakePropsGroup.children.length > 0) {
      this.lakePropsGroup.remove(this.lakePropsGroup.children[0]);
    }
    this.npcAnglers = [];
    // Reset dynamic collision obstacles to base pier/cabin/vehicle colliders
    this.fishingObstacles = createBaseFishingObstacles();

    const pal = water.palette;
    const hash01 = (n: number) => {
      const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
      return s - Math.floor(s);
    };

    const isBirch = pal.treeType === 'birch';
    const isMixed = pal.treeType === 'mixed';
    const isArctic = pal.treeType === 'arctic';

    // 1. Realistic Layered Pine & Silver Birch Forests with Root-Flared Trunks & Trunk Colliders
    const addForestSpecies = (
      broadleaf: boolean,
      totalTrees: number,
      seedOffset: number,
      nearRatio: number,
    ) => {
      const trunkMat = new THREE.MeshStandardMaterial({
        color: broadleaf ? 0xcfd1c9 : 0xded8ce,
        map: broadleaf ? this.textures.birchBarkMap : this.textures.pineBarkMap,
        normalMap: broadleaf ? null : this.textures.pineBarkNormal,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughness: 0.93,
      });

      const canopyTint =
        this.currentWeather.season === 'autumn' && broadleaf
          ? 0xd2a44c
          : isArctic
            ? 0x8ea6a2
            : broadleaf
              ? 0xc0d4aa
              : 0x9ab08e;

      const canopyMat = new THREE.MeshStandardMaterial({
        color: canopyTint,
        map: broadleaf ? this.textures.birchTwigClusterMap : this.textures.pineBoughSprayMap,
        vertexColors: true,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
        roughness: 0.91,
        envMapIntensity: 0.22,
      });
      applyWindSway(canopyMat, this.windTimeUniform, 0.042, 1.5, this.windStrengthUniform);

      const trunks = new THREE.InstancedMesh(
        broadleaf ? this.birchTrunkGeo : this.pineTrunkGeo,
        trunkMat,
        totalTrees,
      );
      const canopies = new THREE.InstancedMesh(
        broadleaf ? this.birchCanopyGeo : this.pineCanopyGeo,
        canopyMat,
        totalTrees,
      );
      trunks.castShadow = true;
      trunks.receiveShadow = true;
      canopies.castShadow = true;
      canopies.receiveShadow = true;

      let idx = 0;
      for (let i = 0; i < totalTrees; i++) {
        const k = i + seedOffset;
        // Distribute organic woodland all around ALL 360° of the open-world lake!
        const theta = hash01(k * 1.73) * Math.PI * 2;
        const ringBand = i < Math.floor(totalTrees * nearRatio)
          ? 5.5 + hash01(k * 2.31) * 32
          : 34 + hash01(k * 5.71) * 52;
        const r = lakeRadiusAtAngle(theta) + ringBand;
        const x = LAKE_CENTER_X + Math.cos(theta) * r;
        const z = LAKE_CENTER_Z + Math.sin(theta) * r;

        // Keep pier clearing, cabin terrace, and car turnout open
        if (Math.abs(x) < 14.5 && z > -14 && z < 16.5) continue;
        if (Math.hypot(x - -14.5, z - 11.8) < 6.8) continue;
        if (Math.hypot(x - 11.0, z - 9.2) < 5.6) continue;
        if (lakeSignedLandDist(x, z) < 3.6) continue;

        const s = 0.88 + hash01(k * 3.1) * 0.88;
        const sx = s * (0.85 + hash01(k * 4.3) * 0.28);
        const sy = s * (0.82 + hash01(k * 4.9) * 0.42);
        const baseY = shoreHeightAt(x, z) - 0.12;

        // Register solid trunk collider anywhere inside the 360° walkable territory!
        if (Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z) < WORLD_ROAM_RADIUS) {
          this.fishingObstacles.push({ kind: 'circle', x, z, radius: 0.34 * sx });
        }

        _v1.set(x, baseY, z);
        _euler.set(
          (hash01(k * 6.7) - 0.5) * 0.06,
          hash01(k * 7.7) * Math.PI * 2,
          (hash01(k * 7.3) - 0.5) * 0.06,
        );
        _quat.setFromEuler(_euler);
        _scale.set(sx, sy, sx);
        _mat.compose(_v1, _quat, _scale);
        canopies.setMatrixAt(idx, _mat);
        trunks.setMatrixAt(idx, _mat);

        const hueShift =
          this.currentWeather.season === 'autumn' && broadleaf
            ? (hash01(k * 8.3) - 0.5) * 0.085
            : (hash01(k * 8.3) - 0.5) * 0.036;
        _color.setHex(0xffffff).offsetHSL(
          hueShift,
          (hash01(k * 8.7) - 0.5) * 0.09,
          (hash01(k * 9.1) - 0.5) * 0.12,
        );
        canopies.setColorAt(idx, _color);
        idx++;
      }

      trunks.count = idx;
      canopies.count = idx;
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      canopies.computeBoundingSphere();
      this.lakePropsGroup.add(trunks, canopies);
    };

    if (isMixed) {
      addForestSpecies(false, 150, 11, 0.52);
      addForestSpecies(true, 92, 211, 0.62);
    } else if (isBirch) {
      addForestSpecies(true, 148, 311, 0.58);
      addForestSpecies(false, 68, 411, 0.42);
    } else {
      addForestSpecies(false, 195, 511, 0.52);
    }

    // 1b. Lush Airy Botanical Alpha-Cutout Shoreline Shrubs encircling the 360° lake
    const bushCount = 108;
    const bushMat = new THREE.MeshStandardMaterial({
      color: this.currentWeather.season === 'autumn' ? 0xcda054 : isArctic ? 0x94aca6 : 0xaac296,
      map: this.textures.shrubLeafMap,
      vertexColors: true,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.01,
      envMapIntensity: 0.22,
    });
    applyWindSway(bushMat, this.windTimeUniform, 0.07, 0.14, this.windStrengthUniform, 1.3);
    const bushes = new THREE.InstancedMesh(this.bushGeo, bushMat, bushCount);
    bushes.castShadow = true;
    bushes.receiveShadow = true;
    let bIdx = 0;
    for (let i = 0; i < bushCount; i++) {
      const theta = hash01(i * 12.7) * Math.PI * 2;
      const r = lakeRadiusAtAngle(theta) + 3.4 + hash01(i * 8.9) * 20;
      const x = LAKE_CENTER_X + Math.cos(theta) * r;
      const z = LAKE_CENTER_Z + Math.sin(theta) * r;
      if (Math.abs(x) < 6.5 && z > -12 && z < 8) continue;
      if (Math.hypot(x - -14.5, z - 11.8) < 5.4) continue;
      if (Math.hypot(x - 11.0, z - 9.2) < 4.6) continue;
      const s = 0.82 + hash01(i * 6.3) * 0.92;
      const by = shoreHeightAt(x, z) - 0.06;
      _v1.set(x, by, z);
      _quat.setFromAxisAngle(_v2.set(0, 1, 0), hash01(i * 4.9) * Math.PI * 2);
      _scale.set(s * (0.95 + hash01(i * 5.7) * 0.28), s * (0.85 + hash01(i * 5.1) * 0.35), s * (0.95 + hash01(i * 5.7) * 0.28));
      _mat.compose(_v1, _quat, _scale);
      bushes.setMatrixAt(bIdx, _mat);
      _color.setHex(0xffffff).offsetHSL((hash01(i * 3.1) - 0.5) * 0.04, 0, (hash01(i * 7.3) - 0.5) * 0.14);
      bushes.setColorAt(bIdx, _color);
      bIdx++;
    }
    bushes.count = bIdx;
    bushes.instanceMatrix.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
    bushes.computeBoundingSphere();
    this.lakePropsGroup.add(bushes);

    // 2. Realistic Multi-Height 3D Curved Grass Blades (Short Turf, Meadow Tussocks, Tall Sedge)
    const grassSeasonTint =
      this.currentWeather.season === 'winter'
        ? 0xbec2b4
        : this.currentWeather.season === 'autumn'
          ? 0xd6b06c
          : this.currentWeather.season === 'spring'
            ? 0xdeeac4
            : 0xf4f2e8;
    const gQuality = this.graphicsQuality === 'eco' ? 0.55 : this.graphicsQuality === 'balanced' ? 1.0 : 1.42;
    const grassTiers: Array<{
      geo: THREE.BufferGeometry;
      count: number;
      seed: number;
      sway: number;
      nearBand: number;
      farBand: number;
      nearRatio: number;
      scaleMin: number;
      scaleSpan: number;
      heightMul: number;
    }> = [
      {
        geo: this.grassShortGeo,
        count: Math.round(760 * gQuality),
        seed: 201,
        sway: 0.1,
        nearBand: 12.5,
        farBand: 24,
        nearRatio: 0.72,
        scaleMin: 0.85,
        scaleSpan: 0.65,
        heightMul: 1.0,
      },
      {
        geo: this.grassMedGeo,
        count: Math.round(540 * gQuality),
        seed: 503,
        sway: 0.16,
        nearBand: 11.5,
        farBand: 22,
        nearRatio: 0.68,
        scaleMin: 0.82,
        scaleSpan: 0.72,
        heightMul: 1.05,
      },
      {
        geo: this.grassTallGeo,
        count: Math.round(280 * gQuality),
        seed: 907,
        sway: 0.22,
        nearBand: 7.5,
        farBand: 18,
        nearRatio: 0.74,
        scaleMin: 0.78,
        scaleSpan: 0.68,
        heightMul: 1.12,
      },
    ];

    for (const tier of grassTiers) {
      const grassMat = new THREE.MeshStandardMaterial({
        color: grassSeasonTint,
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.74,
        envMapIntensity: 0.32,
      });
      applyWindSway(grassMat, this.windTimeUniform, tier.sway, 0.02, this.windStrengthUniform, 1.6);
      const grassMesh = new THREE.InstancedMesh(tier.geo, grassMat, tier.count);
      grassMesh.receiveShadow = true;
      let gIdx = 0;
      for (let i = 0; i < tier.count * 2 && gIdx < tier.count; i++) {
        const k = tier.seed + i * 2.13;
        const theta = hash01(k * 4.1) * Math.PI * 2;
        const spread =
          i < tier.count * tier.nearRatio * 2
            ? 0.45 + hash01(k * 6.7) * tier.nearBand
            : 6.5 + hash01(k * 6.7) * tier.farBand;
        const r = lakeRadiusAtAngle(theta) + spread;
        const x = LAKE_CENTER_X + Math.cos(theta) * r;
        const z = LAKE_CENTER_Z + Math.sin(theta) * r;
        if (Math.abs(x) < 3.4 && z > -10 && z < 5.5) continue;
        if (Math.hypot(x - -14.5, z - 11.8) < 4.5) continue;
        if (Math.hypot(x - 11.0, z - 9.2) < 3.4) continue;
        if (Math.hypot(x - -7.6, z - 8.2) < 1.5) continue; // Keep campfire ash ring bare!
        // Organic patch clumping: thicker lush tufts near water edge, sparser patches inland
        const patch = grassDensityNoise(x, z, tier.seed * 0.01);
        const shoreBoost = spread < 4.5 ? 0.25 : 0;
        if (patch + shoreBoost < 0.28 && hash01(k * 9.3) > 0.3) continue;

        const sw = (tier.scaleMin + hash01(k * 8.3) * tier.scaleSpan) * (0.82 + patch * 0.34);
        const sh = sw * (0.72 + hash01(k * 3.3) * 0.72) * tier.heightMul * (0.8 + patch * 0.42);
        const baseY = shoreHeightAt(x, z) - 0.03;
        _v1.set(x, baseY, z);
        _euler.set(
          (hash01(k * 1.9) - 0.5) * 0.16,
          hash01(k * 2.9) * Math.PI * 2,
          (hash01(k * 2.3) - 0.5) * 0.16,
        );
        _quat.setFromEuler(_euler);
        _scale.set(sw, sh, sw);
        _mat.compose(_v1, _quat, _scale);
        grassMesh.setMatrixAt(gIdx, _mat);
        _color.setHex(0xffffff).offsetHSL(
          (hash01(k * 7.1) - 0.5) * 0.055,
          (hash01(k * 7.9) - 0.5) * 0.12,
          (hash01(k * 5.1) - 0.5) * 0.18,
        );
        grassMesh.setColorAt(gIdx, _color);
        gIdx++;
      }
      grassMesh.count = gIdx;
      grassMesh.instanceMatrix.needsUpdate = true;
      if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
      grassMesh.computeBoundingSphere();
      this.lakePropsGroup.add(grassMesh);
    }

    // 3. Cattail Reeds with Dark Velvety Seed Heads clustered in shallow bays around all 360°
    if (pal.hasReeds) {
      const reedCount = 190;
      const stalkGeo = new THREE.CylinderGeometry(0.016, 0.032, 2.05, 6);
      stalkGeo.translate(0, 1.0, 0);
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0x526b32, roughness: 0.84 });
      applyWindSway(stalkMat, this.windTimeUniform, 0.11, 0.25);

      const headGeo = new THREE.CapsuleGeometry(0.04, 0.22, 4, 6);
      headGeo.translate(0, 1.82, 0);
      const headMat = new THREE.MeshStandardMaterial({ color: 0x452c1b, roughness: 0.92 });
      applyWindSway(headMat, this.windTimeUniform, 0.11, 0.25);

      const stalks = new THREE.InstancedMesh(stalkGeo, stalkMat, reedCount);
      const heads = new THREE.InstancedMesh(headGeo, headMat, Math.floor(reedCount * 0.45));
      stalks.castShadow = true;

      let headIdx = 0;
      let rCount = 0;
      for (let i = 0; i < reedCount; i++) {
        const cluster = i % 14;
        const cTheta = hash01(cluster * 13.1) * Math.PI * 2;
        const cR = lakeRadiusAtAngle(cTheta) - 0.8 - hash01(cluster * 7.9) * 3.8;
        const cx = LAKE_CENTER_X + Math.cos(cTheta) * cR;
        const cz = LAKE_CENTER_Z + Math.sin(cTheta) * cR;
        const x = cx + (hash01(i * 3.7) - 0.5) * 3.2;
        const z = cz + (hash01(i * 5.3) - 0.5) * 2.8;
        if (Math.abs(x) < 5.5 && z > -14 && z < 4) continue;
        if (!isPointOverWater(x, z, 0.25)) continue;
        const s = 0.72 + hash01(i * 9.7) * 0.62;
        _v1.set(x, -0.22, z);
        _quat.setFromEuler(
          new THREE.Euler(
            (hash01(i * 2.1) - 0.5) * 0.16,
            hash01(i * 4.1) * 6.28,
            (hash01(i * 6.3) - 0.5) * 0.16,
          ),
        );
        _scale.set(s, s, s);
        _mat.compose(_v1, _quat, _scale);
        stalks.setMatrixAt(rCount, _mat);
        _color.setHex(0x5b7638).offsetHSL(0, 0, (hash01(i * 8.9) - 0.5) * 0.1);
        stalks.setColorAt(rCount, _color);

        if (rCount % 2 === 0 && headIdx < heads.count) {
          heads.setMatrixAt(headIdx++, _mat);
        }
        rCount++;
      }
      stalks.count = rCount;
      heads.count = headIdx;
      stalks.computeBoundingSphere();
      heads.computeBoundingSphere();
      this.lakePropsGroup.add(stalks, heads);
    }

    // 4. Notched Floating Lily Pads + Blossoms in calm shallow coves around all 360°
    if (pal.hasLilyPads) {
      const padCount = 78;
      const padGeo = new THREE.PlaneGeometry(0.75, 0.75);
      padGeo.rotateX(-Math.PI / 2);
      const padMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.lilyPadMap,
        alphaTest: 0.45,
        roughness: 0.58,
      });
      const pads = new THREE.InstancedMesh(padGeo, padMat, padCount);

      const flowerGeo = new THREE.ConeGeometry(0.11, 0.1, 7);
      const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf9e5ea, roughness: 0.45 });
      const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, 16);
      let fIdx = 0;
      let pIdx = 0;

      for (let i = 0; i < padCount; i++) {
        const cluster = i % 9;
        const cTheta = hash01(cluster * 19.3) * Math.PI * 2;
        const cR = lakeRadiusAtAngle(cTheta) - 2.6 - hash01(cluster * 11.7) * 5.2;
        const cx = LAKE_CENTER_X + Math.cos(cTheta) * cR;
        const cz = LAKE_CENTER_Z + Math.sin(cTheta) * cR;
        const x = cx + (hash01(i * 4.7) - 0.5) * 4.0;
        const z = cz + (hash01(i * 6.9) - 0.5) * 3.6;
        if (!isPointOverWater(x, z, 1.4)) continue;
        if (Math.abs(x) < 5.2 && z > -15) continue;
        const s = 0.65 + hash01(i * 8.1) * 0.72;
        _v1.set(x, 0.045, z);
        _quat.setFromAxisAngle(_v2.set(0, 1, 0), hash01(i * 3.3) * 6.28);
        _scale.set(s, 1, s);
        _mat.compose(_v1, _quat, _scale);
        pads.setMatrixAt(pIdx, _mat);

        if (pIdx % 5 === 0 && fIdx < flowers.count) {
          _v1.set(x, 0.09, z);
          _scale.set(1, 1, 1);
          _mat.compose(_v1, _quat, _scale);
          flowers.setMatrixAt(fIdx++, _mat);
        }
        pIdx++;
      }
      pads.count = pIdx;
      flowers.count = fIdx;
      pads.computeBoundingSphere();
      flowers.computeBoundingSphere();
      this.lakePropsGroup.add(pads, flowers);
    }

    // 5. Sculpted Mossy Granite Boulders around the full 360° shoreline
    const rockCount = pal.hasRocks ? 56 : 28;
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.rockMap,
      normalMap: this.textures.rockNormal,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughness: 0.84,
      metalness: 0.06,
    });
    const rocks = new THREE.InstancedMesh(this.boulderGeo, rockMat, rockCount);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    let rIdx = 0;
    for (let i = 0; i < rockCount; i++) {
      const theta = hash01(i * 11.3) * Math.PI * 2;
      const r = lakeRadiusAtAngle(theta) + 2.2 - hash01(i * 7.1) * 3.4;
      const x = LAKE_CENTER_X + Math.cos(theta) * r;
      const z = LAKE_CENTER_Z + Math.sin(theta) * r;
      if (Math.abs(x) < 5.5 && z > -12 && z < 7.5) continue;
      if (Math.hypot(x - -14.5, z - 11.8) < 5.2) continue;
      if (Math.hypot(x - 11.0, z - 9.2) < 4.5) continue;
      const s = 0.55 + hash01(i * 5.9) * 1.1;
      const rockY = Math.max(-0.18, shoreHeightAt(x, z) - 0.14 * s);
      _v1.set(x, rockY, z);
      _quat.setFromEuler(new THREE.Euler(hash01(i * 2.3) * 0.4, hash01(i * 3.9) * 6, hash01(i * 1.7) * 0.4));
      _scale.set(s * 1.25, s * 0.78, s);
      _mat.compose(_v1, _quat, _scale);
      rocks.setMatrixAt(rIdx++, _mat);

      if (lakeSignedLandDist(x, z) >= -0.4 && Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z) < WORLD_ROAM_RADIUS) {
        this.fishingObstacles.push({ kind: 'circle', x, z, radius: s * 0.95 });
      }
    }
    rocks.count = rIdx;
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.lakePropsGroup.add(rocks);

    // 6. Drifting Arctic Ice Floes on Polar Fjord
    if (pal.hasIceFloes) {
      const iceCount = 26;
      const iceGeo = new THREE.CylinderGeometry(2.4, 2.9, 0.36, 7);
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0xe2f0fa,
        roughness: 0.32,
        metalness: 0.08,
      });
      const ice = new THREE.InstancedMesh(iceGeo, iceMat, iceCount);
      let iIdx = 0;
      for (let i = 0; i < iceCount; i++) {
        const theta = hash01(i * 17.1) * Math.PI * 2;
        const r = 8 + hash01(i * 13.7) * 34;
        const x = LAKE_CENTER_X + Math.cos(theta) * r;
        const z = LAKE_CENTER_Z + Math.sin(theta) * r;
        if (!isPointOverWater(x, z, 4.0)) continue;
        const s = 0.65 + hash01(i * 9.3) * 1.2;
        _v1.set(x, 0.08, z);
        _quat.setFromAxisAngle(_v2.set(0, 1, 0), i * 0.8);
        _scale.set(s * 1.3, 1, s);
        _mat.compose(_v1, _quat, _scale);
        ice.setMatrixAt(iIdx++, _mat);
      }
      ice.count = iIdx;
      ice.computeBoundingSphere();
      this.lakePropsGroup.add(ice);
    }

    // 7. Fellow NPC Anglers fishing along the shoreline (including near pier entrance so players can converse)
    const npcConfigs = [
      { x: -5.2, z: 4.8, jacket: 0x3b5842, cap: 0x8f552d, phase: 0.0 },
      { x: 6.1, z: 4.6, jacket: 0x2d4a5c, cap: 0xb68a3b, phase: 2.1 },
      { theta: 2.55, jacket: 0x5c4734, cap: 0x3b634a, phase: 4.3 },
    ];
    for (const cfg of npcConfigs) {
      let nx: number;
      let nz: number;
      if ('theta' in cfg && typeof cfg.theta === 'number') {
        const r = lakeRadiusAtAngle(cfg.theta) + 1.45;
        nx = LAKE_CENTER_X + Math.cos(cfg.theta) * r;
        nz = LAKE_CENTER_Z + Math.sin(cfg.theta) * r;
      } else {
        nx = cfg.x ?? -5.2;
        nz = cfg.z ?? 4.8;
      }
      const ny = Math.max(0.18, shoreHeightAt(nx, nz));
      const npc = createNpcAnglerRig(this.textures, cfg.jacket, cfg.cap, cfg.phase);
      npc.root.position.set(nx, ny, nz);
      npc.root.rotation.y = directionTowardLakeWater(nx, nz);
      npc.update(this.elapsed, 0.06);
      this.lakePropsGroup.add(npc.root);
      this.npcAnglers.push(npc);
      this.fishingObstacles.push({ kind: 'circle', x: nx, z: nz, radius: 0.72 });
    }
    this.container.dataset.npcCount = String(this.npcAnglers.length);
  }

  public setTalkingNpcSlot(slotIndex: number | null): void {
    this.talkingNpcSlot = slotIndex;
    for (let i = 0; i < this.npcAnglers.length; i++) {
      this.npcAnglers[i].setTalkingTarget(slotIndex === i ? this.anglerPos : null);
    }
  }

  /**
   * Computes smooth continuous 24-hour solar/lunar orbit, shadows, sky scattering,
   * cloud lighting, water Fresnel colors, night pier lantern, cabin windows & headlights.
   */
  private updateDynamicAtmosphere(): void {
    const pal = this.currentWater.palette;
    const weather = this.currentWeather;
    const h = ((this.timeHours % 24) + 24) % 24;

    // Solar orbital angle: 06:00 = sunrise, 12:00 = bright angled midday sun, 18:00 = sunset
    const sunAngle = ((h - 6.0) / 24.0) * Math.PI * 2.0;
    const sunY = Math.sin(sunAngle) * 0.68;
    // Offset solar azimuth slightly so midday casts crisp diagonal shadows across the pier & shore!
    const sunX = Math.cos(sunAngle) * 0.85 + 0.34;
    const sunZ = -0.68 - Math.sin(sunAngle) * 0.28;
    _v1.set(sunX, sunY, sunZ).normalize(); // sun direction

    // Moon rises opposite the sun
    _v2.set(-sunX * 0.8, -sunY * 0.68 + 0.22, -0.72).normalize();

    // Crisp atmospheric blend factors (golden hour stays luminous and airy, never muddy brown!)
    const dayFactor = THREE.MathUtils.smoothstep(sunY, -0.06, 0.24);
    const goldenFactor =
      Math.exp(-Math.pow((sunY - 0.1) / 0.17, 2.0)) * THREE.MathUtils.smoothstep(sunY, -0.1, 0.04);
    const nightFactor = 1.0 - THREE.MathUtils.smoothstep(sunY, -0.1, 0.08);

    // Vivid sky palette interpolated cleanly across Dawn -> Crisp Day -> Golden Dusk -> Starlit Night
    _cTmp.setHex(pal.skyTop);
    _cSkyTop.setHex(0x0a1628).lerp(_color.setHex(0x1f5ca8).lerp(_cTmp, 0.45), dayFactor);
    _cSkyMid.setHex(0x162b44).lerp(_color.setHex(0x64a4db), dayFactor);
    _cTmp.setHex(0xdbe8f0);
    _cSkyHor.setHex(0x1d3247).lerp(_color.setHex(pal.skyHorizon).lerp(_cTmp, 0.35), dayFactor);
    _cTmp.setHex(0xc8dae2);
    _cFog.setHex(0x162535).lerp(_color.setHex(pal.fogColor).lerp(_cTmp, 0.3), dayFactor);

    // Subtle luminous golden-hour horizon warmth (keeps azure sky above so scene looks crisp & photoreal!)
    _cSkyHor.lerp(_color.setHex(0xf7c994), goldenFactor * 0.45);
    _cSkyMid.lerp(_color.setHex(0xa8bdd6), goldenFactor * 0.22);
    _cFog.lerp(_color.setHex(0xdecaa8), goldenFactor * 0.34);

    // Sun vs Moon key light direction & high-contrast shadow-friendly outdoor lighting
    let keyIntensity = 0.82;
    let hemiIntensity = 0.34;
    if (sunY > -0.04) {
      _cSun.setHex(0xfff5e0).lerp(_color.setHex(0xffc074), goldenFactor * 0.52);
      keyIntensity = 1.45 + dayFactor * 1.75 + goldenFactor * 0.45;
      hemiIntensity = 0.44 + dayFactor * 0.42;
      _cHemiSky.setHex(0xa6d2f5).lerp(_color.setHex(0xf4cfa4), goldenFactor * 0.32);
      _cHemiGround.setHex(0x3a4a35);
    } else {
      // Silvery-blue moonlight casts soft night shadows!
      _cSun.setHex(0x88b4e4);
      keyIntensity = 0.88;
      hemiIntensity = 0.32;
      _cHemiSky.setHex(0x2c4a72);
      _cHemiGround.setHex(0x131d17);
    }

    // Cloud palette & coverage based on weather condition
    _cCloud.setHex(0x3c4e66).lerp(_color.setHex(0xffffff), dayFactor);
    _cCloud.lerp(_color.setHex(0xffe0b8), goldenFactor * 0.55);
    _cCloudShadow.setHex(0x1e2c3e).lerp(_color.setHex(0x7c95b0), dayFactor);
    _cCloudShadow.lerp(_color.setHex(0x917c82), goldenFactor * 0.38);

    let cloudCoverage = 0.42;
    let fogDensity = pal.fogDensity * 0.5;

    if (weather.condition === 'clear') {
      cloudCoverage = 0.24;
    } else if (weather.condition === 'partly_cloudy') {
      cloudCoverage = 0.48;
    } else if (weather.condition === 'overcast' || weather.condition === 'rain') {
      cloudCoverage = 0.78;
      _cSkyTop.lerp(_color.setHex(0x526470), 0.55 * dayFactor);
      _cSkyHor.lerp(_color.setHex(0x8c9ca4), 0.52 * dayFactor);
      _cFog.lerp(_color.setHex(0x809098), 0.52 * dayFactor);
      _cCloud.lerp(_color.setHex(0x82909a), 0.55);
      keyIntensity *= 0.64;
      fogDensity *= 1.32;
    } else if (weather.condition === 'storm') {
      cloudCoverage = 0.9;
      _cSkyTop.lerp(_color.setHex(0x28353e), 0.75);
      _cSkyHor.lerp(_color.setHex(0x4c5b66), 0.7);
      _cFog.lerp(_color.setHex(0x42505a), 0.72);
      _cCloud.lerp(_color.setHex(0x505f68), 0.75);
      keyIntensity *= 0.48;
      fogDensity *= 1.65;
    } else if (weather.condition === 'fog') {
      cloudCoverage = 0.55;
      fogDensity *= 2.05;
      _cSkyHor.lerp(_color.setHex(0xd2ddd8), 0.55 * dayFactor);
      _cFog.lerp(_color.setHex(0xc8d4cf), 0.6 * dayFactor);
    }

    // Seasonal shore tinting
    if (weather.season === 'winter') {
      _cFog.lerp(_color.setHex(0xd8e6f0), 0.32 * dayFactor);
      this.shoreMat.color.setHex(0xe5edf4);
    } else if (weather.season === 'autumn') {
      this.shoreMat.color.setHex(0xebd8b7);
    } else {
      this.shoreMat.color.setHex(0xffffff);
    }

    // Push uniforms to Atmospheric Sky Dome
    this.skyMat.uniforms.uTopColor.value.copy(_cSkyTop);
    this.skyMat.uniforms.uMidColor.value.copy(_cSkyMid);
    this.skyMat.uniforms.uHorizonColor.value.copy(_cSkyHor);
    this.skyMat.uniforms.uSunDir.value.copy(_v1);
    this.skyMat.uniforms.uMoonDir.value.copy(_v2);
    this.skyMat.uniforms.uSunColor.value.copy(_cSun);
    this.skyMat.uniforms.uCloudColor.value.copy(_cCloud);
    this.skyMat.uniforms.uCloudShadowColor.value.copy(_cCloudShadow);
    this.skyMat.uniforms.uCloudCoverage.value = cloudCoverage;
    this.skyMat.uniforms.uNightFactor.value = nightFactor;
    this.windStrengthUniform.value = 0.48 + Math.min(1.8, (weather.windSpeedMs ?? 3.0) * 0.18);

    // Position texel-snapped dynamic shadow frustum around active actor (prevents shadow swimming!)
    const activeLightDir = sunY > -0.04 ? _v1 : _v2;
    const shadowElevY = Math.max(0.28, activeLightDir.y);
    const rawFocusX = this.sceneMode === 'driving' ? this.drivePos.x : this.anglerPos.x;
    const rawFocusZ = this.sceneMode === 'driving' ? this.drivePos.z - 12 : this.anglerPos.z;
    const snapped = snapShadowTarget(rawFocusX, rawFocusZ, 72, this.shadowMapSize);
    this.sunLight.target.position.set(snapped.x, 0, snapped.z);
    this.sunLight.position.set(
      snapped.x + activeLightDir.x * 58,
      shadowElevY * 58,
      snapped.z + activeLightDir.z * 58,
    );
    this.sunLight.color.copy(_cSun);
    this.sunLight.intensity = keyIntensity;

    // Adaptive AgX camera exposure across dawn / bright noon / dusk / night & overcast weather
    this.renderer.toneMappingExposure = computeAdaptiveExposure(this.timeHours, weather.condition);

    this.hemiLight.color.copy(_cHemiSky);
    this.hemiLight.groundColor.copy(_cHemiGround);
    this.hemiLight.intensity = hemiIntensity;
    this.scene.environmentIntensity = 0.28 + dayFactor * 0.64;

    // Mutate FogExp2 in-place (zero per-frame heap allocation)
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_cFog);
      this.scene.fog.density = fogDensity;
    } else {
      this.scene.fog = new THREE.FogExp2(_cFog.getHex(), fogDensity);
    }

    // Push synchronized lighting, Fresnel sky + cloud reflection colors & wind wave energy into GLSL Water Shader
    _cDeepWater.setHex(pal.waterDeep).lerp(_color.setHex(0x0b2a3c), 0.24);
    _cShallowWater.setHex(pal.waterShallow).lerp(_color.setHex(0x1f5a5e), 0.18);
    this.waterMat.uniforms.uDeepColor.value.copy(_cDeepWater);
    this.waterMat.uniforms.uShallowColor.value.copy(_cShallowWater);
    this.waterMat.uniforms.uSkyTopColor.value.copy(_cSkyTop);
    this.waterMat.uniforms.uSkyMidColor.value.copy(_cSkyMid);
    this.waterMat.uniforms.uSkyHorizonColor.value.copy(_cSkyHor);
    this.waterMat.uniforms.uCloudColor.value.copy(_cCloud);
    this.waterMat.uniforms.uCloudShadowColor.value.copy(_cCloudShadow);
    this.waterMat.uniforms.uCloudCoverage.value = cloudCoverage;
    this.waterMat.uniforms.uSunDir.value.copy(activeLightDir);
    this.waterMat.uniforms.uSunColor.value.copy(_cSun);
    this.waterMat.uniforms.uSunIntensity.value = keyIntensity;
    this.waterMat.uniforms.uFogColor.value.copy(_cFog);
    this.waterMat.uniforms.uFogDensity.value = fogDensity;
    this.waterMat.uniforms.uWindSpeed.value = weather.windSpeedMs;
    this.waterMat.uniforms.uWaveAmp.value =
      0.08 + Math.min(0.3, weather.windSpeedMs * 0.025) + (weather.condition === 'storm' ? 0.14 : 0);

    // Dusk & Night Practical Lights (Pier Lantern + Water Reflection + Cabin Windows + Home + Vehicle Headlights)
    const nightGlow = THREE.MathUtils.clamp(nightFactor + goldenFactor * 0.28, 0, 1);
    this.pierRig.setNightGlow(nightGlow);
    this.cabinRig.setNightGlow(nightGlow);
    this.homeCabinRig.setNightGlow(nightGlow);
    this.waterMat.uniforms.uLanternIntensity.value = nightGlow;
    this.parkedVehicleRig?.setNightLights(nightFactor * 0.55);
    this.homeVehicleRig?.setNightLights(nightFactor * 0.48);
    this.activeVehicle?.setNightLights(nightGlow);

    // Ambient wildlife & subtle morning mist visibility
    this.birdsGroup.visible = dayFactor > 0.2 && weather.condition !== 'storm';
    (this.firefliesPoints.material as THREE.PointsMaterial).opacity =
      weather.season === 'winter' ? 0 : THREE.MathUtils.smoothstep(nightFactor, 0.25, 0.75) * 0.92;
    (this.shoreMistPoints.material as THREE.PointsMaterial).opacity =
      weather.condition === 'fog' ? 0.28 : goldenFactor * 0.16 + (weather.condition === 'rain' ? 0.08 : 0.03);

    // Rain / Snow particles
    const showPrecip =
      weather.condition === 'rain' || weather.condition === 'storm' || weather.season === 'winter';
    this.weatherPoints.visible = showPrecip;
    const pMat = this.weatherPoints.material as THREE.PointsMaterial;
    if (weather.season === 'winter') {
      pMat.color.setHex(0xf2f7fc);
      pMat.size = 0.32;
    } else {
      pMat.color.setHex(0xb8cde0);
      pMat.size = 0.2;
    }
  }

  private updateFishingScene(dt: number): void {
    const sync = this.fishingSync;

    // Second-order spring buoyancy driven by 7-point Gerstner wave sampling across hull footprint
    const bx = this.mooredBoat.position.x;
    const bz = this.mooredBoat.position.z;
    const bYaw = this.mooredBoat.rotation.y;
    const cb = Math.cos(bYaw);
    const sb = Math.sin(bYaw);
    const uAmp = this.waterMat.uniforms.uWaveAmp.value;
    const uWind = this.waterMat.uniforms.uWindSpeed.value;
    const boatPhys = stepBoatWavePhysics(
      this.boatSpring,
      {
        centerY: this.sampleBoatLocalWaveY(bx, bz, cb, sb, uAmp, uWind, 0, 0),
        bowY: this.sampleBoatLocalWaveY(bx, bz, cb, sb, uAmp, uWind, 0, 1.68),
        sternY: this.sampleBoatLocalWaveY(bx, bz, cb, sb, uAmp, uWind, 0, -1.68),
        bowPortY: this.sampleBoatLocalWaveY(bx, bz, cb, sb, uAmp, uWind, -0.5, 1.05),
        bowStarboardY: this.sampleBoatLocalWaveY(bx, bz, cb, sb, uAmp, uWind, 0.5, 1.05),
        sternPortY: this.sampleBoatLocalWaveY(bx, bz, cb, sb, uAmp, uWind, -0.58, -1.25),
        sternStarboardY: this.sampleBoatLocalWaveY(bx, bz, cb, sb, uAmp, uWind, 0.58, -1.25),
      },
      {
        dt,
        elapsed: this.elapsed,
        speed: this.inBoat && !this.boatAnchored ? this.boatSpeed : 0,
        turnRate: this.inBoat && !this.boatAnchored ? this.boatTurnRate : 0,
        waveAmp: uAmp,
        windSpeed: uWind,
        inBoat: this.inBoat,
      },
    );
    this.lastBoatSlamIntensity = boatPhys.slamIntensity;
    this.mooredBoat.position.y = boatPhys.heave;
    this.mooredBoat.rotation.x = boatPhys.pitch;
    this.mooredBoat.rotation.z = boatPhys.roll;
    this.mooredBoat.updateMatrixWorld(true);
    if (!this.inBoat && boatPhys.slamIntensity > 0.28 && this.mooredBoat.visible) {
      this.emitBoatMovementSpray(dt, 0, 0, uAmp, boatPhys.slamIntensity * 0.55);
    }

    // Sync exact boat footprint mask so water shader never bleeds into the wooden bilge interior
    this.waterMat.uniforms.uBoatPos.value.set(bx, bz);
    this.waterMat.uniforms.uBoatYaw.value = bYaw;
    this.waterMat.uniforms.uBoatActive.value = this.mooredBoat.visible ? 1.0 : 0.0;

    for (let i = 0; i < this.npcAnglers.length; i++) {
      if (this.talkingNpcSlot === i) {
        this.npcAnglers[i].setTalkingTarget(this.anglerPos);
      }
      this.npcAnglers[i].update(this.elapsed, 0.06);
    }

    if (this.sceneMode === 'fishing' && this.elapsed - this.lastNpcCheckTime > 0.22) {
      this.lastNpcCheckTime = this.elapsed;
      let bestSlot: number | null = null;
      let bestDist = Infinity;
      for (let i = 0; i < this.npcAnglers.length; i++) {
        const p = this.npcAnglers[i].root.position;
        const d = Math.hypot(this.anglerPos.x - p.x, this.anglerPos.z - p.z);
        if (d < 8.5 && d < bestDist) {
          bestDist = d;
          bestSlot = i;
        }
      }
      if (bestSlot !== this.lastNearNpcSlot) {
        this.lastNearNpcSlot = bestSlot;
        this.callbacks.onNearbyNpcChange?.(bestSlot, Number.isFinite(bestDist) ? bestDist : 999);
      }
    }

    // Animate real-time spinning ice auger & ice-chip spray
    if (this.iceModeActive && this.iceAugerActive) {
      if (this.iceAugerSpinning) {
        this.iceAugerSpinPivot.rotation.y += dt * 11.5;
        this.iceAugerGroup.position.x =
          this.iceAugerTargetPos.x + Math.sin(this.elapsed * 32) * 0.015;
        this.iceAugerGroup.position.z =
          this.iceAugerTargetPos.z + Math.cos(this.elapsed * 29) * 0.015;
      }
      for (const c of this.iceAugerChips) {
        if (c.life <= 0) {
          if (this.iceAugerSpinning && Math.random() < 0.65) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 0.8 + Math.random() * 1.4;
            c.mesh.position.set(Math.cos(ang) * 0.14, 0.16, Math.sin(ang) * 0.14);
            c.vx = Math.cos(ang) * spd;
            c.vy = 1.1 + Math.random() * 1.4;
            c.vz = Math.sin(ang) * spd;
            c.life = 0.35 + Math.random() * 0.28;
            c.mesh.visible = true;
          }
        } else {
          c.life -= dt;
          c.vy -= 5.8 * dt;
          c.mesh.position.x += c.vx * dt;
          c.mesh.position.y += c.vy * dt;
          c.mesh.position.z += c.vz * dt;
          c.mesh.rotation.x += dt * 7;
          if (c.life <= 0 || c.mesh.position.y < 0.08) {
            c.life = 0;
            c.mesh.visible = false;
          }
        }
      }
    }

    // Animate 3D winter tip-up flags popping straight up and fluttering on bite
    if (this.iceModeActive && this.iceTipUpMeshes.size > 0) {
      for (const entry of this.iceTipUpMeshes.values()) {
        const targetRot =
          entry.status === 'flag_up'
            ? Math.sin(this.elapsed * 8.5 + entry.phase) * 0.09
            : Math.PI * 0.48;
        entry.flagPivot.rotation.z = THREE.MathUtils.damp(
          entry.flagPivot.rotation.z,
          targetRot,
          entry.status === 'flag_up' ? 16 : 8,
          dt,
        );
      }
    }

    // Animate 3D floating crayfish trap buoys (calm bob when soaking, raised glowing flag & water ring when ready)
    if (this.crayfishTrapMeshes.size > 0) {
      for (const entry of this.crayfishTrapMeshes.values()) {
        const isReady = entry.status === 'ready';
        const bob = Math.sin(this.elapsed * (isReady ? 5.2 : 1.8) + entry.phase) * (isReady ? 0.07 : 0.045);
        entry.group.position.y = 0.04 + bob;
        entry.group.rotation.z = Math.sin(this.elapsed * (isReady ? 3.2 : 1.4) + entry.phase) * (isReady ? 0.16 : 0.1);
        entry.flagMesh.visible = isReady;
        entry.readyRing.visible = isReady;
        if (isReady) {
          entry.buoyMat.color.setHex(0x63f092);
          entry.buoyMat.emissive.setHex(0x28b85a);
          entry.buoyMat.emissiveIntensity = 0.9 + 0.55 * Math.sin(this.elapsed * 6.5 + entry.phase);
          entry.flagMesh.rotation.y = Math.sin(this.elapsed * 4.5 + entry.phase) * 0.35;
          const ringScale = 1.0 + ((this.elapsed * 1.3 + entry.phase) % 1) * 2.2;
          entry.readyRing.scale.setScalar(ringScale);
          (entry.readyRing.material as THREE.MeshBasicMaterial).opacity = Math.max(
            0,
            0.85 * (1 - ((this.elapsed * 1.3 + entry.phase) % 1)),
          );
        } else {
          entry.buoyMat.color.setHex(0xe0522b);
          entry.buoyMat.emissive.setHex(0x220c05);
          entry.buoyMat.emissiveIntensity = 0.15;
        }
      }
    }

    // 1. Title screen scenic composition framing pier, lifelike human angler, shimmering water & forest
    if (this.shellState === 'title') {
      const a = this.elapsed * 0.14;
      this.camera.position.set(
        -5.6 + Math.sin(a) * 2.8,
        2.65 + Math.sin(a * 1.1) * 0.25,
        -2.2 + Math.cos(a) * 2.2,
      );
      this.camera.lookAt(0.4, 1.45, -16);
      this.angler.bodyGroup.visible = true;
      this.angler.fpHandsGroup.visible = false;
      this.angler.updateHumanPose(
        dt,
        this.elapsed,
        0,
        'idle',
        0,
        false,
        0,
        0,
        0,
        0,
        this.rodEquipped,
      );
      if (this.rodEquipped) {
        this.angler.syncRodToHand(true, 0.04);
      }
      this.angler.bobberMesh.visible = false;
      this.angler.lureMesh.visible = false;
      this.angler.feederMesh.visible = false;
      this.angler.fishMesh.visible = false;
      this.fishingLine.visible = false;
      this.rippleRing.visible = false;
      this.secondaryFeederGroup.visible = false;
      this.secondaryLine.visible = false;
      this.headlampLight.intensity = 0;
      this.headlampBeamMesh.visible = false;
      this.waterMat.uniforms.uRippleStrength.value = 0;
      return;
    }

    // 2. Smooth Human Locomotion with Natural Acceleration/Deceleration Inertia & Turning
    let walkSpeed = 0;
    let strafeSpeed = 0;
    const prevYaw = this.anglerYaw;

    if (Math.abs(this.input.aimDeltaX) > 0.0001) {
      if (sync.phase === 'idle') {
        const nextOrient = stepCharacterOrientation(
          this.anglerYaw,
          this.anglerPitch,
          this.input.aimDeltaX * 0.08,
          0,
          0.03,
          this.touchSensitivity,
        );
        this.anglerYaw = nextOrient.yaw;
      } else {
        this.lookYawOffset -= this.input.aimDeltaX * 0.0042 * this.touchSensitivity;
      }
      this.input.aimDeltaX = 0;
    }

    if (sync.phase === 'idle') {
      // Smoothly damped angular velocity for human turning feel
      const targetYawRate = Math.abs(this.input.lookX) > 0.001 ? this.input.lookX : 0;
      this.anglerYawVel = THREE.MathUtils.damp(this.anglerYawVel, targetYawRate, 11, dt);
      if (Math.abs(this.anglerYawVel) > 0.001 || Math.abs(this.input.lookY) > 0.001) {
        const nextOrient = stepCharacterOrientation(
          this.anglerYaw,
          this.anglerPitch,
          this.anglerYawVel,
          this.input.lookY,
          dt,
          this.touchSensitivity,
        );
        this.anglerYaw = nextOrient.yaw;
        this.anglerPitch = nextOrient.pitch;
      }
      this.lookYawOffset = THREE.MathUtils.damp(this.lookYawOffset, 0, 8, dt);

      if (this.inBoat && !this.boatAnchored) {
        // Row/pilot the rented fishing boat smoothly across the lake with inertia, heel, and bow/stern spray
        const maxBoatSpeed = 6.4;
        const turnInput = Math.abs(this.input.moveX) > 0.05 ? this.input.moveX : 0;
        const thrustInput = Math.abs(this.input.moveY) > 0.05 ? this.input.moveY : 0;
        this.boatTurnRate = THREE.MathUtils.damp(this.boatTurnRate, turnInput * 1.48, 6.8, dt);
        this.boatHeading -= this.boatTurnRate * dt;
        const targetSpeed = thrustInput * maxBoatSpeed;
        const speedDamp = Math.abs(thrustInput) > 0.05 ? 2.25 : 1.75;
        this.boatSpeed = THREE.MathUtils.damp(this.boatSpeed, targetSpeed, speedDamp, dt);

        const nextBX = this.mooredBoat.position.x + Math.sin(this.boatHeading) * this.boatSpeed * dt;
        const nextBZ = this.mooredBoat.position.z + Math.cos(this.boatHeading) * this.boatSpeed * dt;
        if (isPointOverWater(nextBX, nextBZ, 3.2)) {
          this.mooredBoat.position.x = nextBX;
          this.mooredBoat.position.z = nextBZ;
        } else {
          this.boatSpeed *= 0.2;
        }
        // Boat bow points along local +Z, matching (+sin(boatHeading), +cos(boatHeading)) forward vector!
        this.mooredBoat.rotation.y = this.boatHeading;
        this.mooredBoat.updateMatrixWorld(true);
        this.waterMat.uniforms.uBoatPos.value.set(this.mooredBoat.position.x, this.mooredBoat.position.z);
        this.waterMat.uniforms.uBoatYaw.value = this.mooredBoat.rotation.y;
        this._boatSeatWorld.copy(this._boatSeatLocal);
        this.mooredBoat.localToWorld(this._boatSeatWorld);
        this.anglerPos.copy(this._boatSeatWorld);
        this.anglerYaw = this.boatHeading;
        walkSpeed = 0;
        strafeSpeed = 0;

        this.emitBoatMovementSpray(
          dt,
          this.boatSpeed,
          this.boatTurnRate,
          this.waterMat.uniforms.uWaveAmp.value,
          this.lastBoatSlamIntensity,
        );
        this.boatWakeTimer -= dt;
        if (Math.abs(this.boatSpeed) > 0.85 && this.boatWakeTimer <= 0) {
          this.boatWakeTimer = 0.28;
          this.spawnSurfaceActivity(
            'fish_ring',
            this.mooredBoat.position.x - Math.sin(this.boatHeading) * 2.05,
            this.mooredBoat.position.z - Math.cos(this.boatHeading) * 2.05,
            0.65 + Math.min(0.6, Math.abs(this.boatSpeed) * 0.08),
          );
        }
      } else if (this.inBoat && this.boatAnchored) {
        // Seated & anchored in boat: track exact world bench position so rocking hull never clips angler!
        this.boatTurnRate = THREE.MathUtils.damp(this.boatTurnRate, 0, 8, dt);
        this.mooredBoat.updateMatrixWorld(true);
        this._boatSeatWorld.copy(this._boatSeatLocal);
        this.mooredBoat.localToWorld(this._boatSeatWorld);
        this.anglerPos.copy(this._boatSeatWorld);
        this.anglerVelX = 0;
        this.anglerVelZ = 0;
        walkSpeed = 0;
        strafeSpeed = 0;
        if (this.lastBoatSlamIntensity > 0.16) {
          this.emitBoatMovementSpray(
            dt,
            0,
            0,
            this.waterMat.uniforms.uWaveAmp.value,
            this.lastBoatSlamIntensity,
          );
        }
      } else {
        // Smooth human walking inertia (natural start acceleration & gentle foot-plant deceleration)
        const moveSpeed = 3.75;
        const prevX = this.anglerPos.x;
        const prevZ = this.anglerPos.z;
        const fX = Math.sin(this.anglerYaw);
        const fZ = Math.cos(this.anglerYaw);
        const rX = -fZ;
        const rZ = fX;

        let desiredVelX = 0;
        let desiredVelZ = 0;
        if (Math.abs(this.input.moveX) > 0.05 || Math.abs(this.input.moveY) > 0.05) {
          const mag = Math.hypot(this.input.moveX, this.input.moveY);
          const mx = mag > 1 ? this.input.moveX / mag : this.input.moveX;
          const my = mag > 1 ? this.input.moveY / mag : this.input.moveY;
          // Real people walk slightly slower when side-stepping or backing up
          const speedMod = my < -0.1 ? 0.72 : Math.abs(mx) > 0.5 && Math.abs(my) < 0.2 ? 0.82 : 1.0;
          desiredVelX = (rX * mx + fX * my) * moveSpeed * speedMod;
          desiredVelZ = (rZ * mx + fZ * my) * moveSpeed * speedMod;
        }

        const accelK = desiredVelX === 0 && desiredVelZ === 0 ? 9.2 : 6.8;
        this.anglerVelX = THREE.MathUtils.damp(this.anglerVelX, desiredVelX, accelK, dt);
        this.anglerVelZ = THREE.MathUtils.damp(this.anglerVelZ, desiredVelZ, accelK, dt);
        if (Math.hypot(this.anglerVelX, this.anglerVelZ) < 0.025 && desiredVelX === 0 && desiredVelZ === 0) {
          this.anglerVelX = 0;
          this.anglerVelZ = 0;
        }

        const targetX = prevX + this.anglerVelX * dt;
        const targetZ = prevZ + this.anglerVelZ * dt;
        const resolved = resolveAnglerMovement(prevX, prevZ, targetX, targetZ, this.fishingObstacles);
        this.anglerPos.set(resolved.x, resolved.y, resolved.z);

        const actualDx = this.anglerPos.x - prevX;
        const actualDz = this.anglerPos.z - prevZ;
        walkSpeed = Math.hypot(actualDx, actualDz) / Math.max(0.001, dt);
        strafeSpeed = (actualDx * rX + actualDz * rZ) / Math.max(0.001, dt);
        if (walkSpeed > 0.12) {
          const normSp = THREE.MathUtils.clamp(walkSpeed / moveSpeed, 0, 1);
          this.walkBobPhase += dt * (2.6 + normSp * 5.8);
          const stepCycle = Math.floor(this.walkBobPhase / Math.PI);
          if (stepCycle !== this.lastFootstepCycle) {
            this.lastFootstepCycle = stepCycle;
            const onPier = Math.abs(this.anglerPos.x) < 3.2 && this.anglerPos.z >= -10.6 && this.anglerPos.z <= 4.6;
            const onIce = this.iceModeActive && lakeSignedLandDist(this.anglerPos.x, this.anglerPos.z) < -0.5;
            const surface: 'grass' | 'snow' | 'wood' | 'gravel' | 'ice' = onIce
              ? this.currentWeather.season === 'winter' ? 'snow' : 'ice'
              : onPier
                ? 'wood'
                : this.currentWeather.season === 'winter'
                  ? 'snow'
                  : 'grass';
            this.callbacks.onFootstep?.(surface, normSp);
          }
        }
      }

      if (this.lastZoneEmitTime === 0 || this.elapsed - this.lastZoneEmitTime > 0.65) {
        this.lastZoneEmitTime = this.elapsed || 0.001;
        const zone = evaluateWaterZoneBite(this.anglerPos.x, this.anglerPos.z);
        this.container.dataset.zoneName = zone.name;
        this.callbacks.onWaterZoneChange?.(zone);
      }
    } else {
      this.anglerVelX = 0;
      this.anglerVelZ = 0;
      this.anglerYawVel = 0;
      // While line is cast, the right joystick still rotates the player's view in 3D space!
      if (Math.abs(this.input.lookX) > 0.001 || Math.abs(this.input.lookY) > 0.001) {
        const nextOrient = stepCharacterOrientation(
          this.lookYawOffset,
          this.anglerPitch,
          this.input.lookX,
          this.input.lookY,
          dt,
          this.touchSensitivity,
        );
        let deltaYaw = nextOrient.yaw - this.lookYawOffset;
        if (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
        if (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
        this.lookYawOffset = THREE.MathUtils.clamp(this.lookYawOffset + deltaYaw, -Math.PI, Math.PI);
        this.anglerPitch = nextOrient.pitch;
      }
    }

    if (this.landingNetAnim > 0) {
      this.landingNetAnim = Math.max(0, this.landingNetAnim - dt * 1.45);
    }

    // Compute smooth turn rate for human head/torso anticipation
    let rawYawDiff = this.anglerYaw - prevYaw;
    if (rawYawDiff > Math.PI) rawYawDiff -= Math.PI * 2;
    if (rawYawDiff < -Math.PI) rawYawDiff += Math.PI * 2;
    const turnRate = THREE.MathUtils.clamp(rawYawDiff / Math.max(0.001, dt), -3.5, 3.5);

    // Mirror orientation & position to non-visual container data attributes for deterministic verification
    this.container.dataset.yaw = this.anglerYaw.toFixed(3);
    this.container.dataset.pitch = this.anglerPitch.toFixed(3);
    this.container.dataset.pos = `${this.anglerPos.x.toFixed(2)},${this.anglerPos.z.toFixed(2)}`;

    this.angler.root.rotation.order = 'YXZ';
    this.angler.root.position.copy(this.anglerPos);
    this.angler.root.rotation.y = this.anglerYaw;
    if (this.inBoat) {
      // Lock angler strictly to the rocking hull plane (exact local deck normal!) so boots NEVER clip through floorboards or benches
      this.mooredBoat.updateMatrixWorld(true);
      this._boatSeatWorld.copy(this._boatSeatLocal);
      this.mooredBoat.localToWorld(this._boatSeatWorld);
      this.anglerPos.copy(this._boatSeatWorld);
      this.angler.root.position.copy(this.anglerPos);

      const yawDiff = this.anglerYaw - this.mooredBoat.rotation.y;
      const cosD = Math.cos(yawDiff);
      const sinD = Math.sin(yawDiff);
      const localBoatPitch = this.mooredBoat.rotation.x * cosD - this.mooredBoat.rotation.z * sinD;
      const localBoatRoll = this.mooredBoat.rotation.x * sinD + this.mooredBoat.rotation.z * cosD;
      this.angler.root.rotation.x = localBoatPitch;
      this.angler.root.rotation.z = localBoatRoll;
    } else {
      this.angler.root.rotation.x = THREE.MathUtils.damp(this.angler.root.rotation.x, 0, 10, dt);
      this.angler.root.rotation.z = THREE.MathUtils.damp(this.angler.root.rotation.z, 0, 10, dt);
    }
    this.angler.rodAnchor.visible = this.rodEquipped;

    const fightTensionNorm = sync.fight ? sync.fight.lineTension / 100 : 0;
    this.angler.updateHumanPose(
      dt,
      this.elapsed,
      walkSpeed,
      sync.phase,
      sync.castPower,
      this.input.reeling,
      fightTensionNorm,
      turnRate,
      strafeSpeed,
      this.landingNetAnim,
      this.rodEquipped,
    );

    if (this.elapsed - this.lastDepthEmitTime > 0.45) {
      this.lastDepthEmitTime = this.elapsed;
      const shoreBonus = this.anglerPos.z < -6 ? 0.65 : 0.45;
      const depth = Math.round(this.currentWater.maxDepthM * shoreBonus * 10) / 10;
      this.callbacks.onAnglerPositionChange?.(depth);
    }

    const activeCastYaw = sync.phase === 'idle' || sync.phase === 'charging' ? this.anglerYaw : this.castYaw;
    const fwdX = Math.sin(activeCastYaw);
    const fwdZ = Math.cos(activeCastYaw);

    // 3. Rod pose, bending, bobber/lure & 3D fighting fish
    this.strikeKick *= Math.exp(-5.8 * dt);
    this.falseStrikeKick *= Math.exp(-7.5 * dt);
    this.cameraShake *= Math.exp(-6.2 * dt);

    let rodPitch = -0.3;

    if (sync.phase === 'charging') {
      rodPitch = -0.35 - sync.castPower * 0.72;
    } else if (sync.phase === 'casting') {
      this.castAnimT = Math.min(1, this.castAnimT + dt * 2.4);
      // Fast snap-through curve so the rod accelerates cleanly into the cast follow-through
      const castEase = this.castAnimT < 0.5
        ? 2 * this.castAnimT * this.castAnimT
        : 1 - Math.pow(-2 * this.castAnimT + 2, 2) / 2;
      rodPitch = -1.08 + castEase * 1.18;
    } else if (sync.phase === 'waiting') {
      rodPitch = -0.22 + Math.sin(this.elapsed * 1.6) * 0.018;
      if (this.input.reeling) {
        this.angler.reelHandle.rotation.x += dt * 11;
      }
    } else if (sync.phase === 'biting') {
      if (sync.rigType === 'feeder') {
        const knock = Math.exp(-Math.pow((((this.elapsed * 0.92) % 1) - 0.34) * 14, 2));
        rodPitch = -0.16 + knock * 0.065 + Math.sin(this.elapsed * 27.3) * 0.035;
      } else if (sync.rigType === 'spinning') {
        rodPitch = -0.07 + Math.sin(this.elapsed * 33.1) * 0.072;
        if (this.input.reeling) {
          this.angler.reelHandle.rotation.x += dt * 7;
        }
      } else {
        rodPitch = -0.19 + Math.sin(this.elapsed * 14.5) * 0.035;
      }
    } else if (sync.phase === 'fighting' && sync.fight) {
      const weightLoad = Math.min(1.0, Math.log10(Math.max(0.2, sync.fight.weightKg) + 1) / Math.log10(28));
      rodPitch = -0.62 + fightTensionNorm * 0.24 - weightLoad * 0.08 + (sync.fight.isJumping ? -0.12 : 0);
      if (this.input.reeling) {
        this.angler.reelHandle.rotation.x += dt * 15;
      }
    }

    stepRodPhysics(this.rodPhysics, {
      phase: sync.phase,
      rigType: sync.rigType,
      castPower: sync.castPower,
      castAnimT: this.castAnimT,
      reeling: this.input.reeling,
      fight: sync.fight,
      windSpeedMs: this.currentWeather.windSpeedMs,
      strikeKick: this.strikeKick,
      falseStrikeKick: this.falseStrikeKick,
      elapsed: this.elapsed,
      dt,
    });

    // Apply snappy rod kick impulses & elastic tip recoil into wrist pitch
    rodPitch += this.strikeKick * 0.24 - this.falseStrikeKick * 0.42 + this.rodPhysics.tipOsc * 0.08;

    const biteWristImpulse =
      sync.phase === 'biting'
        ? this.rodPhysics.tipOsc * 0.28
        : sync.phase === 'fighting' && sync.fight?.fishRunning
          ? this.rodPhysics.tipOsc * 0.14
          : 0;
    const extraWristPitch =
      biteWristImpulse + this.strikeKick * 0.24 - this.falseStrikeKick * 0.42;

    const useThirdPersonRodLock = this.angler.bodyGroup.visible;
    if (useThirdPersonRodLock) {
      this.angler.syncRodToHand(true, extraWristPitch, rodPitch);
      // True 2-bone IK: glue left palm directly to the spinning reel handle knob when cranking/fighting!
      const lockLeftToReel =
        this.rodEquipped &&
        (sync.phase === 'fighting' ||
          ((sync.phase === 'waiting' || sync.phase === 'biting') && this.input.reeling));
      this.angler.syncLeftHandToReelHandle(lockLeftToReel);
    } else {
      const nextFpPitch = THREE.MathUtils.damp(
        this.angler.rodAnchor.rotation.x,
        rodPitch,
        12,
        dt,
      );
      this.angler.syncRodToHand(false, 0, nextFpPitch);
    }
    this.angler.setRodBend(
      this.rodPhysics.bend,
      this.rodPhysics.side,
      this.rodPhysics.tipOsc,
      sync.rigType,
      this.rodPhysics.tipSide,
    );

    this.angler.root.updateMatrixWorld(true);
    this.angler.rodTipMarker.getWorldPosition(_v1);

    const visualCastDist =
      sync.rigType === 'spinning' && (sync.phase === 'waiting' || sync.phase === 'biting')
        ? (sync.lureDistanceM ?? sync.castDistanceM)
        : sync.castDistanceM;
    const activeDist =
      sync.phase === 'fighting' && sync.fight
        ? Math.max(2.2, sync.fight.distanceM * 0.85)
        : Math.max(2.4, visualCastDist * 0.85);

    const lateralOffset =
      sync.phase === 'fighting' && sync.fight
        ? sync.fight.fishDirection * Math.min(5.5, activeDist * 0.32)
        : computeWindDriftOffset(
            this.currentWeather.windSpeedMs,
            this.currentWater.currentStrength,
            sync.rigType,
            this.elapsed,
          );

    // Accumulate gentle river current drift on floating bobber / slow lure in rivers
    if (
      (sync.phase === 'waiting' || sync.phase === 'biting') &&
      sync.rigType !== 'ice' &&
      this.currentWater.currentStrength > 0.08
    ) {
      const sample = getRiverCurrentVector(this.lurePos.x, this.lurePos.z, this.currentWater);
      const rigDriftFactor =
        sync.rigType === 'float' ? 1.15 : sync.rigType === 'spinning' ? 0.55 : 0.18;
      const stepX = sample.vx * rigDriftFactor * 0.55 * dt;
      const stepZ = sample.vz * rigDriftFactor * 0.55 * dt;
      const maxDrift = sync.rigType === 'float' ? 9.5 : 4.2;
      const candX = this.currentDriftX + stepX;
      const candZ = this.currentDriftZ + stepZ;
      if (Math.hypot(candX, candZ) < maxDrift) {
        const testWX = this.anglerPos.x + fwdX * activeDist + fwdZ * lateralOffset + candX;
        const testWZ = this.anglerPos.z + fwdZ * activeDist - fwdX * lateralOffset + candZ;
        if (isPointOverWater(testWX, testWZ, 1.4)) {
          this.currentDriftX = candX;
          this.currentDriftZ = candZ;
        }
      }
    }

    const driftApplyX = sync.phase === 'waiting' || sync.phase === 'biting' ? this.currentDriftX : 0;
    const driftApplyZ = sync.phase === 'waiting' || sync.phase === 'biting' ? this.currentDriftZ : 0;
    const targetLureX = this.anglerPos.x + fwdX * activeDist + fwdZ * lateralOffset + driftApplyX;
    const targetLureZ = this.anglerPos.z + fwdZ * activeDist - fwdX * lateralOffset + driftApplyZ;

    const showRigInWater =
      sync.phase === 'casting' ||
      sync.phase === 'waiting' ||
      sync.phase === 'biting' ||
      sync.phase === 'fighting';

    if (showRigInWater) {
      if (sync.phase === 'casting') {
        const arcY = Math.sin(this.castAnimT * Math.PI) * 5.2;
        this.lurePos.set(
          THREE.MathUtils.lerp(_v1.x, targetLureX, this.castAnimT),
          THREE.MathUtils.lerp(_v1.y, 0.08, this.castAnimT) + arcY,
          THREE.MathUtils.lerp(_v1.z, targetLureZ, this.castAnimT),
        );
        this.waterMat.uniforms.uRippleStrength.value = 0;
      } else {
        const waveBob = Math.sin(this.elapsed * 2.4 + targetLureX * 0.3) * 0.05;
        // Realistic bobber bite: sharp pre-nibbles followed by decisive plunge underwater
        const bitePlunge =
          -0.16 - Math.pow(Math.abs(Math.sin(this.elapsed * 8.2)), 0.65) * 0.26;
        const floatWeightSit =
          sync.rigType === 'float'
            ? -THREE.MathUtils.clamp(((sync.floatDepthM ?? 1.6) - 0.6) * 0.012, 0, 0.045)
            : 0;
        const spinRetrieveMotion =
          sync.rigType === 'spinning' && sync.phase === 'waiting' && this.input.reeling
            ? sync.spinningStyle === 'jig'
              ? Math.sin(this.elapsed * 5.8) * 0.07 - 0.06
              : sync.spinningStyle === 'twitch'
                ? Math.sin(this.elapsed * 14) * 0.04
                : Math.sin(this.elapsed * 4.2) * 0.025
            : 0;
        const bobDip =
          sync.phase === 'biting'
            ? bitePlunge
            : waveBob + floatWeightSit + spinRetrieveMotion;
        const biteDriftX =
          sync.phase === 'biting' && sync.rigType === 'float'
            ? Math.sin(this.elapsed * 6.5) * 0.22
            : sync.rigType === 'spinning' &&
                sync.phase === 'waiting' &&
                this.input.reeling &&
                sync.spinningStyle === 'twitch'
              ? Math.sin(this.elapsed * 11) * 0.16
              : 0;
        const biteDriftZ =
          sync.phase === 'biting' && sync.rigType === 'float'
            ? Math.cos(this.elapsed * 5.2) * 0.18
            : 0;

        const goalX =
          this.iceHoleDrilled && sync.rigType === 'ice'
            ? this.iceHolePos.x
            : targetLureX + biteDriftX;
        const goalZ =
          this.iceHoleDrilled && sync.rigType === 'ice'
            ? this.iceHolePos.z
            : targetLureZ + biteDriftZ;
        this.lurePos.x = THREE.MathUtils.damp(this.lurePos.x, goalX, 6, dt);
        this.lurePos.z = THREE.MathUtils.damp(this.lurePos.z, goalZ, 6, dt);
        this.lurePos.y = sync.phase === 'fighting' ? 0.05 : 0.08 + bobDip;

        // Pass live bobber/fish coordinates directly into GLSL water ripple shader!
        this.waterMat.uniforms.uRippleCenter.value.set(this.lurePos.x, this.lurePos.z);
        this.waterMat.uniforms.uRippleStrength.value =
          sync.phase === 'fighting' ? 1.0 : sync.phase === 'biting' ? 0.92 : 0.32;
      }

      const activeEndMesh =
        sync.rigType === 'float'
          ? this.angler.bobberMesh
          : sync.rigType === 'spinning' || sync.rigType === 'ice'
            ? this.angler.lureMesh
            : this.angler.feederMesh;
      this.angler.bobberMesh.visible = sync.rigType === 'float' && sync.phase !== 'fighting';
      this.angler.lureMesh.visible =
        (sync.rigType === 'spinning' || sync.rigType === 'ice') && sync.phase !== 'fighting';
      this.angler.feederMesh.visible = sync.rigType === 'feeder' && sync.phase !== 'fighting';
      activeEndMesh.position.copy(this.lurePos);

      // Authentic bobber tilt when fish pulls sideways/down vs gentle upright wave sway
      if (sync.rigType === 'float') {
        const targetTiltZ =
          sync.phase === 'biting'
            ? Math.sin(this.elapsed * 14) * 0.56
            : Math.sin(this.elapsed * 1.9) * 0.06;
        const targetTiltX =
          sync.phase === 'biting'
            ? 0.32 + Math.cos(this.elapsed * 11) * 0.26
            : Math.cos(this.elapsed * 1.5) * 0.05;
        this.angler.bobberMesh.rotation.z = THREE.MathUtils.damp(
          this.angler.bobberMesh.rotation.z,
          targetTiltZ,
          14,
          dt,
        );
        this.angler.bobberMesh.rotation.x = THREE.MathUtils.damp(
          this.angler.bobberMesh.rotation.x,
          targetTiltX,
          14,
          dt,
        );
        // Night firefly ampule («светлячок») controlled by weather/time setting (off / auto / on)
        const firefly = this.angler.bobberMesh.userData.firefly as
          | {
              tip?: THREE.Mesh;
              mat: THREE.MeshStandardMaterial;
              haloMat: THREE.MeshBasicMaterial;
              halo: THREE.Mesh;
              light: THREE.PointLight;
            }
          | undefined;
        if (firefly) {
          const hr = ((this.timeHours % 24) + 24) % 24;
          const nightFactor =
            hr >= 19.8 || hr <= 5.4
              ? 1.0
              : hr >= 18.2
                ? (hr - 18.2) / 1.6
                : hr <= 6.8
                  ? (6.8 - hr) / 1.4
                  : 0.0;
          const activeFactor =
            this.bobberAmpuleMode === 'off'
              ? 0.0
              : this.bobberAmpuleMode === 'on'
                ? Math.max(0.88, nightFactor)
                : nightFactor;
          const isLit = activeFactor > 0.02;
          const isBiting = sync.phase === 'biting';
          if (firefly.tip) firefly.tip.visible = true;
          firefly.halo.visible = isLit;
          if (isLit) {
            const flicker = isBiting
              ? 0.65 + 0.35 * Math.abs(Math.sin(this.elapsed * 16))
              : 0.78 + 0.14 * Math.sin(this.elapsed * 4.1) + 0.08 * Math.sin(this.elapsed * 9.7);
            const glow = activeFactor * flicker * (isBiting ? 1.85 : 1.05);
            const hex = isBiting ? 0xffae2b : 0x7cff38;
            firefly.mat.color.setHex(isBiting ? 0xffd07a : 0xa8ff6e);
            firefly.mat.emissive.setHex(hex);
            firefly.mat.emissiveIntensity = glow * 2.4;
            firefly.haloMat.color.setHex(isBiting ? 0xffae2b : 0x8dff4f);
            firefly.haloMat.opacity = Math.min(0.88, glow * 0.48);
            const hs = 0.88 + glow * 0.48;
            firefly.halo.scale.set(hs, hs, hs);
            firefly.light.color.setHex(isBiting ? 0xffae2b : 0x88ff45);
            firefly.light.intensity = glow * 1.35;
          } else {
            firefly.mat.color.setHex(0x4b5f4a);
            firefly.mat.emissiveIntensity = 0.0;
            firefly.haloMat.opacity = 0.0;
            firefly.light.intensity = 0.0;
          }
        }
      }

      if (sync.phase === 'fighting' && sync.fight && !sync.fight.artifactId) {
        this.angler.fishMesh.visible = true;
        let jumpY = -0.04;
        let jumpPitch = 0;
        if (sync.fight.isJumping) {
          // Authentic predator leap («свечка»): jumps high out of the water!
          const jumpWave = Math.max(0, Math.sin(this.elapsed * 10.2));
          jumpY = -0.04 + jumpWave * 0.88;
          jumpPitch = -Math.cos(this.elapsed * 10.2) * 0.55;
        } else if (sync.fight.behaviorStyle === 'bottom_tank') {
          jumpY = -0.18 + Math.sin(this.elapsed * 4.5) * 0.04;
        } else if (sync.fight.fishRunning) {
          jumpY = Math.max(0, Math.sin(this.elapsed * 9) * 0.42);
        }
        this.angler.fishMesh.position.set(this.lurePos.x, 0.06 + jumpY, this.lurePos.z);
        this.angler.fishMesh.rotation.x = jumpPitch;
        this.angler.fishMesh.rotation.y =
          this.anglerYaw + sync.fight.fishDirection * 1.1 + Math.sin(this.elapsed * 12) * 0.25;
        this.angler.fishTail.rotation.y = Math.sin(this.elapsed * (sync.fight.isJumping ? 34 : 24)) * 0.58;
        const splashInterval = sync.fight.isJumping ? 0.35 : 0.65;
        if ((sync.fight.fishRunning || sync.fight.isJumping) && this.elapsed - this.lastFightSplashSec > splashInterval) {
          this.lastFightSplashSec = this.elapsed;
          this.spawnSplashBurst(this.lurePos.x, 0.14, this.lurePos.z, sync.fight.isJumping ? 1.45 : 1.05);
        }
      } else {
        this.angler.fishMesh.visible = false;
      }

      this.rippleRing.visible = sync.phase !== 'casting';
      this.rippleRing.position.set(this.lurePos.x, 0.06, this.lurePos.z);
      const ripPeriod = sync.phase === 'biting' || sync.phase === 'fighting' ? 2.8 : 0.85;
      const ripPhase = (this.elapsed * ripPeriod) % 1;
      const ripScale = 0.7 + ripPhase * (sync.phase === 'fighting' ? 5.2 : sync.phase === 'biting' ? 3.4 : 1.8);
      this.rippleRing.scale.setScalar(ripScale);
      (this.rippleRing.material as THREE.MeshBasicMaterial).opacity = (1 - ripPhase) * 0.55;

      this.fishingLine.visible = true;
      const sag = sync.phase === 'fighting' ? 0.06 : 0.42;
      const windBow =
        sync.phase === 'waiting'
          ? Math.min(0.65, this.currentWeather.windSpeedMs * 0.065) * (sync.rigType === 'float' ? 1 : 0.4)
          : 0;
      for (let i = 0; i < 12; i++) {
        const t = i / 11;
        const arc = Math.sin(t * Math.PI);
        this.fishingLinePositions[i * 3] =
          THREE.MathUtils.lerp(_v1.x, this.lurePos.x, t) + fwdZ * windBow * arc;
        this.fishingLinePositions[i * 3 + 1] =
          THREE.MathUtils.lerp(_v1.y, this.lurePos.y, t) - arc * sag;
        this.fishingLinePositions[i * 3 + 2] =
          THREE.MathUtils.lerp(_v1.z, this.lurePos.z, t) - fwdX * windBow * arc;
      }
      this.fishingLine.geometry.attributes.position.needsUpdate = true;
    } else {
      this.angler.bobberMesh.visible = false;
      this.angler.lureMesh.visible = false;
      this.angler.feederMesh.visible = false;
      this.angler.fishMesh.visible = false;
      this.fishingLine.visible = false;
      this.rippleRing.visible = false;
      this.waterMat.uniforms.uRippleStrength.value = 0;
    }

    // 4. First-Person (with hands on rod!) vs Third-Person 360° Spatial Orbit Camera Rig
    const viewYaw = this.anglerYaw + this.lookYawOffset;
    const dampK = 10.5;
    if (this.cameraMode === 'first_person') {
      const lookDir = computeLookForward(viewYaw, this.anglerPitch);
      const speedFrac = THREE.MathUtils.clamp(walkSpeed / 3.75, 0, 1);
      const headBobY = Math.sin(this.walkBobPhase * 2) * 0.024 * speedFrac;
      const headSway = Math.sin(this.walkBobPhase) * 0.012 * speedFrac;
      const rightX = -Math.cos(viewYaw);
      const rightZ = Math.sin(viewYaw);
      _v2.set(
        this.anglerPos.x + rightX * headSway,
        this.anglerPos.y + 1.66 + headBobY,
        this.anglerPos.z + rightZ * headSway,
      );
      _v3.set(
        _v2.x + lookDir.x * 16,
        _v2.y + lookDir.y * 16 + (showRigInWater ? -0.45 : 0),
        _v2.z + lookDir.z * 16,
      );
      const nearEye = this.camPosCurrent.distanceTo(_v2) < 0.85;
      this.angler.bodyGroup.visible = !nearEye;
      this.angler.fpHandsGroup.visible = nearEye && this.rodEquipped;
      this.angler.fpHandsGroup.rotation.x = THREE.MathUtils.damp(
        this.angler.fpHandsGroup.rotation.x,
        -this.anglerPitch * 0.42,
        10,
        dt,
      );
    } else {
      this.angler.bodyGroup.visible = true;
      this.angler.fpHandsGroup.visible = false;
      const viewFwdX = Math.sin(viewYaw);
      const viewFwdZ = Math.cos(viewYaw);
      const camDist = 4.05;
      const horizDist = camDist * Math.cos(this.anglerPitch * 0.72);
      const vertOffset = 2.15 - Math.sin(this.anglerPitch * 0.88) * 1.85;
      const camX = this.anglerPos.x - viewFwdX * horizDist + viewFwdZ * 0.92;
      const camZ = this.anglerPos.z - viewFwdZ * horizDist - viewFwdX * 0.92;
      const camMinY = Math.max(0.95, anglerGroundY(camX, camZ) + 0.78);
      _v2.set(camX, Math.max(camMinY, this.anglerPos.y + vertOffset), camZ);
      const lookDir = computeLookForward(viewYaw, this.anglerPitch * 0.85);
      _v3.set(
        this.anglerPos.x + lookDir.x * 10,
        this.anglerPos.y + 1.35 + lookDir.y * 6.5,
        this.anglerPos.z + lookDir.z * 10,
      );
    }

    const alpha = 1 - Math.exp(-dampK * dt);
    this.camPosCurrent.lerp(_v2, alpha);
    this.camLookCurrent.lerp(_v3, alpha);
    this.camera.position.copy(this.camPosCurrent);
    if (this.cameraShake > 0.01) {
      const shakeAmp = this.cameraShake * 0.026;
      this.camera.position.x += Math.sin(this.elapsed * 54) * shakeAmp;
      this.camera.position.y += Math.cos(this.elapsed * 63) * shakeAmp * 0.85;
    }
    this.camera.lookAt(this.camLookCurrent);
  }

  private updateHomeScene(dt: number): void {
    // 1. Title screen scenic framing of the fisherman's cozy house, yard & parked vehicle
    if (this.shellState === 'title') {
      const a = this.elapsed * 0.14;
      this.camera.position.set(
        2.5 + Math.sin(a) * 3.5,
        3.2 + Math.sin(a * 1.1) * 0.25,
        9.8 + Math.cos(a) * 2.5,
      );
      this.camera.lookAt(-1.5, 1.8, -1.5);
      this.angler.bodyGroup.visible = true;
      this.angler.fpHandsGroup.visible = false;
      this.angler.updateHumanPose(dt, this.elapsed, 0, 'idle', 0, false, 0, 0, 0, 0, false);
      return;
    }

    // 2. Natural Human Walking & 360° Free Look around the Home Yard & Village Road
    const prevYaw = this.anglerYaw;
    if (Math.abs(this.input.aimDeltaX) > 0.0001) {
      const nextOrient = stepCharacterOrientation(
        this.anglerYaw,
        this.anglerPitch,
        this.input.aimDeltaX * 0.08,
        0,
        0.03,
        this.touchSensitivity,
      );
      this.anglerYaw = nextOrient.yaw;
      this.input.aimDeltaX = 0;
    }

    const targetYawRate = Math.abs(this.input.lookX) > 0.001 ? this.input.lookX : 0;
    this.anglerYawVel = THREE.MathUtils.damp(this.anglerYawVel, targetYawRate, 11, dt);
    if (Math.abs(this.anglerYawVel) > 0.001 || Math.abs(this.input.lookY) > 0.001) {
      const nextOrient = stepCharacterOrientation(
        this.anglerYaw,
        this.anglerPitch,
        this.anglerYawVel,
        this.input.lookY,
        dt,
        this.touchSensitivity,
      );
      this.anglerYaw = nextOrient.yaw;
      this.anglerPitch = nextOrient.pitch;
    }

    const moveSpeed = 3.8;
    const prevX = this.anglerPos.x;
    const prevZ = this.anglerPos.z;
    const fX = Math.sin(this.anglerYaw);
    const fZ = Math.cos(this.anglerYaw);
    const rX = -fZ;
    const rZ = fX;

    let desiredVelX = 0;
    let desiredVelZ = 0;
    if (Math.abs(this.input.moveX) > 0.05 || Math.abs(this.input.moveY) > 0.05) {
      const mag = Math.hypot(this.input.moveX, this.input.moveY);
      const mx = mag > 1 ? this.input.moveX / mag : this.input.moveX;
      const my = mag > 1 ? this.input.moveY / mag : this.input.moveY;
      const speedMod = my < -0.1 ? 0.72 : Math.abs(mx) > 0.5 && Math.abs(my) < 0.2 ? 0.82 : 1.0;
      desiredVelX = (rX * mx + fX * my) * moveSpeed * speedMod;
      desiredVelZ = (rZ * mx + fZ * my) * moveSpeed * speedMod;
    }

    const accelK = desiredVelX === 0 && desiredVelZ === 0 ? 9.2 : 6.8;
    this.anglerVelX = THREE.MathUtils.damp(this.anglerVelX, desiredVelX, accelK, dt);
    this.anglerVelZ = THREE.MathUtils.damp(this.anglerVelZ, desiredVelZ, accelK, dt);
    if (Math.hypot(this.anglerVelX, this.anglerVelZ) < 0.025 && desiredVelX === 0 && desiredVelZ === 0) {
      this.anglerVelX = 0;
      this.anglerVelZ = 0;
    }

    const resolved = resolveAnglerMovement(
      prevX,
      prevZ,
      prevX + this.anglerVelX * dt,
      prevZ + this.anglerVelZ * dt,
      this.homeObstacles,
      'home',
    );
    this.anglerPos.set(resolved.x, resolved.y, resolved.z);

    const actualDx = this.anglerPos.x - prevX;
    const actualDz = this.anglerPos.z - prevZ;
    const walkSpeed = Math.hypot(actualDx, actualDz) / Math.max(0.001, dt);
    const strafeSpeed = (actualDx * rX + actualDz * rZ) / Math.max(0.001, dt);
    if (walkSpeed > 0.12) {
      this.walkBobPhase += dt * (2.6 + THREE.MathUtils.clamp(walkSpeed / moveSpeed, 0, 1) * 5.8);
    }

    let rawYawDiff = this.anglerYaw - prevYaw;
    if (rawYawDiff > Math.PI) rawYawDiff -= Math.PI * 2;
    if (rawYawDiff < -Math.PI) rawYawDiff += Math.PI * 2;
    const turnRate = THREE.MathUtils.clamp(rawYawDiff / Math.max(0.001, dt), -3.5, 3.5);

    this.container.dataset.scene = 'home';
    this.container.dataset.yaw = this.anglerYaw.toFixed(3);
    this.container.dataset.pitch = this.anglerPitch.toFixed(3);
    this.container.dataset.pos = `${this.anglerPos.x.toFixed(2)},${this.anglerPos.z.toFixed(2)}`;

    this.angler.root.position.copy(this.anglerPos);
    this.angler.root.rotation.y = this.anglerYaw;
    this.angler.updateHumanPose(dt, this.elapsed, walkSpeed, 'idle', 0, false, 0, turnRate, strafeSpeed, 0, false);

    // Emit car & workbench proximity so Home HUD highlights contextual actions
    const nearCar = Math.hypot(this.anglerPos.x - 6.8, this.anglerPos.z - -4.2) < 5.8;
    const nearBench = Math.hypot(this.anglerPos.x - -3.2, this.anglerPos.z - 6.2) < 3.5;
    if (nearCar !== this.lastNearCar || nearBench !== this.lastNearBench) {
      this.lastNearCar = nearCar;
      this.lastNearBench = nearBench;
      this.callbacks.onHomeProximityChange?.(nearCar, nearBench);
    }

    // 3. Natural First-Person or Third-Person Camera
    const dampK = 10.5;
    if (this.cameraMode === 'first_person') {
      const lookDir = computeLookForward(this.anglerYaw, this.anglerPitch);
      const speedFrac = THREE.MathUtils.clamp(walkSpeed / moveSpeed, 0, 1);
      const headBobY = Math.sin(this.walkBobPhase * 2) * 0.024 * speedFrac;
      const headSway = Math.sin(this.walkBobPhase) * 0.012 * speedFrac;
      const rightX = -Math.cos(this.anglerYaw);
      const rightZ = Math.sin(this.anglerYaw);
      _v2.set(
        this.anglerPos.x + rightX * headSway,
        this.anglerPos.y + 1.66 + headBobY,
        this.anglerPos.z + rightZ * headSway,
      );
      _v3.set(_v2.x + lookDir.x * 16, _v2.y + lookDir.y * 16, _v2.z + lookDir.z * 16);
      const nearEye = this.camPosCurrent.distanceTo(_v2) < 0.85;
      this.angler.bodyGroup.visible = !nearEye;
      this.angler.fpHandsGroup.visible = false;
    } else {
      this.angler.bodyGroup.visible = true;
      this.angler.fpHandsGroup.visible = false;
      const viewFwdX = Math.sin(this.anglerYaw);
      const viewFwdZ = Math.cos(this.anglerYaw);
      const camDist = 4.25;
      const horizDist = camDist * Math.cos(this.anglerPitch * 0.72);
      const vertOffset = 2.2 - Math.sin(this.anglerPitch * 0.88) * 1.85;
      const camX = this.anglerPos.x - viewFwdX * horizDist + viewFwdZ * 0.92;
      const camZ = this.anglerPos.z - viewFwdZ * horizDist - viewFwdX * 0.92;
      const camMinY = Math.max(0.85, homeGroundY(camX, camZ) + 0.75);
      _v2.set(camX, Math.max(camMinY, this.anglerPos.y + vertOffset), camZ);
      const lookDir = computeLookForward(this.anglerYaw, this.anglerPitch * 0.85);
      _v3.set(
        this.anglerPos.x + lookDir.x * 10,
        this.anglerPos.y + 1.38 + lookDir.y * 6.5,
        this.anglerPos.z + lookDir.z * 10,
      );
    }

    const alpha = 1 - Math.exp(-dampK * dt);
    this.camPosCurrent.lerp(_v2, alpha);
    this.camLookCurrent.lerp(_v3, alpha);
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);
  }

  private updateDrivingScene(dt: number): void {
    if (!this.activeVehicle) return;
    const spec = VEHICLE_BY_ID[this.activeVehicleClass];

    const loadedThrottleScale =
      this.deliveryJobActive &&
      (this.deliveryStage === 'to_dropoff' || this.deliveryStage === 'unloading')
        ? this.deliveryCargoMassFactor
        : 1.0;

    this.vehState = stepVehiclePhysics(
      this.vehState,
      {
        steer: this.input.steer,
        throttle: this.input.throttle * loadedThrottleScale,
        brake: this.input.brake,
      },
      spec,
      this.driveTerrain,
      this.driveHazards,
      this.driveTreeObstacles,
      dt,
      this.driveOpenWorld,
      this.currentVehicleDamage,
    );

    const veh = this.vehState;
    this.drivePos.set(veh.x, veh.y, veh.z);
    this.driveHeading = veh.heading;
    this.driveSpeedMs = veh.speedMs;

    if (veh.lastImpactStrength > 0.2 && this.elapsed - this.lastImpactEmitSec >= 0.48) {
      this.lastImpactEmitSec = this.elapsed;
      this.cameraShake = Math.max(this.cameraShake, veh.lastImpactStrength * 1.4);
      this.callbacks.onVehicleDamageImpact?.(veh.lastImpactStrength, veh.lastImpactKind ?? 'rock');
    }

    const forwardX = -Math.sin(veh.heading);
    const forwardZ = -Math.cos(veh.heading);
    const maxSpeedMs = Math.max(1, spec.maxSpeedKmh / 3.6);
    const speedFrac = Math.min(1, Math.abs(veh.speedMs) / maxSpeedMs);

    // Apply natural 4-wheel suspension height, heading, pitch, roll & damage tilt!
    const { damageTilt, wheelFlatDrop } = this.activeVehicle;
    this.activeVehicle.root.position.set(veh.x, veh.y + 0.04, veh.z);
    this.activeVehicle.root.rotation.y = Math.PI + veh.heading;
    this.activeVehicle.chassis.position.y =
      veh.heave * 0.35 + damageTilt.dropY + (this.activeVehicleClass === 'hovercraft' ? 0.08 : 0);
    this.activeVehicle.chassis.rotation.x = veh.pitch + damageTilt.pitch;
    this.activeVehicle.chassis.rotation.z = veh.roll + damageTilt.roll;

    // Spin wheels naturally, turn front steering knuckles into curves, and track suspension heave & flat-tire drop!
    const spinAngular = veh.isStuck && veh.wheelSpin > 0.1
      ? veh.wheelSpin * 16.5 * dt
      : (veh.speedMs * 2.2 + veh.wheelSpin * 6.5) * dt;
    for (const w of this.activeVehicle.wheels) {
      w.rotation.x += spinAngular;
    }
    const { wheelKnuckles, wheelRestY, rudders } = this.activeVehicle;
    for (let i = 0; i < wheelKnuckles.length; i++) {
      // Front axle wheels (indices 0 & 1) pivot with steering angle
      if (i < 2) {
        wheelKnuckles[i].rotation.y = veh.steerAngle * 0.92;
      }
      const suspOffset = THREE.MathUtils.clamp(-veh.heave * 0.35, -0.09, 0.12);
      wheelKnuckles[i].position.y = wheelRestY[i] + suspOffset - (wheelFlatDrop[i] ?? 0);
    }
    for (const rudder of rudders) {
      rudder.rotation.y = -veh.steerAngle * 0.95;
    }
    if (this.activeVehicle.propeller) {
      this.activeVehicle.propeller.rotation.z += (8 + speedFrac * 24) * dt;
    }
    this.activeVehicle.steeringWheel.rotation.z = THREE.MathUtils.damp(
      this.activeVehicle.steeringWheel.rotation.z,
      -this.input.steer * 0.95,
      10,
      dt,
    );
    this.activeVehicle.setDriverSeated(true);
    this.activeVehicle.setFirstPersonDriverHidden(this.cameraMode === 'first_person');
    this.activeVehicle.setDriverSteer(-this.input.steer);
    this.activeVehicle.setBraking?.(this.input.brake > 0.1);

    // Mud & water splash bursts from rear tires in deep puddles or when spinning in mud
    this.driveMudSprayTimer -= dt;
    if (
      this.driveMudSprayTimer <= 0 &&
      (veh.wheelSpin > 0.28 || (veh.inPuddle && Math.abs(veh.speedMs) > 2.2))
    ) {
      this.driveMudSprayTimer = 0.14;
      const rearX = veh.x - forwardX * 1.4;
      const rearZ = veh.z - forwardZ * 1.4;
      this.spawnSplashBurst(rearX, veh.y + 0.25, rearZ, 0.72 + veh.wheelSpin * 0.65);
    }

    this.activeVehicle.root.updateMatrixWorld(true);
    if (this.cameraMode === 'first_person') {
      _v2.copy(this.activeVehicle.cockpitCameraPos).applyMatrix4(this.activeVehicle.root.matrixWorld);
      _v3.set(
        veh.x + forwardX * 26,
        veh.y + this.activeVehicle.cockpitCameraPos.y - 2.05 + Math.sin(veh.pitch) * 6,
        veh.z + forwardZ * 26,
      );
      this.camera.position.copy(_v2);
      this.camera.lookAt(_v3);
      this.camPosCurrent.copy(_v2);
      this.camLookCurrent.copy(_v3);
      this.driveCameraSnap = false;
    } else {
      const chaseDist =
        this.activeVehicleClass === 'hovercraft'
          ? 8.6
          : this.activeVehicleClass === 'swamp_buggy'
            ? 7.8
            : 7.0;
      const chaseHeight = this.activeVehicleClass === 'swamp_buggy' ? 3.25 : 2.35;
      const camX = veh.x - forwardX * chaseDist;
      const camZ = veh.z - forwardZ * chaseDist;
      const groundUnderCam = driveTerrainHeightAt(
        camX,
        camZ,
        this.driveTerrain,
        this.driveHazards,
        this.driveOpenWorld,
      );
      _v2.set(camX, Math.max(groundUnderCam + 1.25, veh.y + chaseHeight), camZ);
      _v3.set(veh.x + forwardX * 3.2, veh.y + 0.95, veh.z + forwardZ * 3.2);
      if (this.driveCameraSnap) {
        this.camPosCurrent.copy(_v2);
        this.camLookCurrent.copy(_v3);
        this.driveCameraSnap = false;
      } else {
        const alpha = 1 - Math.exp(-9.0 * dt);
        this.camPosCurrent.lerp(_v2, alpha);
        this.camLookCurrent.lerp(_v3, alpha);
      }
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camLookCurrent);
    }

    this.container.dataset.scene = 'driving';
    this.container.dataset.drivePos = `${veh.x.toFixed(1)},${veh.z.toFixed(1)}`;
    this.container.dataset.driveStuck = veh.isStuck ? '1' : '0';
    this.container.dataset.driveBog = veh.bogLevel.toFixed(2);
    this.container.dataset.driveIntegrity = String(Math.round(this.currentVehicleDamage.bodyIntegrity));

    if (this.driveOpenWorld) {
      const navTargets = evaluateOpenWorldNavTargets(
        veh.x,
        veh.z,
        veh.heading,
        this.activeVehicleClass,
        this.driveUnlockedWaterIds,
        this.driveTargetWaterId,
      );
      const primary = navTargets.find((t) => t.isPrimaryTarget) ?? navTargets[0];
      const distRem = primary?.distanceM ?? 0;
      const progress = Math.min(1, Math.max(0, 1 - distRem / Math.max(1, this.driveTargetDistM)));
      const bearing = primary?.relativeBearingRad ?? 0;

      const arrivedNode =
        !this.driveArrived && !veh.isStuck ? findArrivedWaterNode(veh.x, veh.z, 16) : null;
      if (arrivedNode) {
        this.driveArrived = true;
        this.vehState.speedMs = 0;
        this.callbacks.onDrivingArrived?.(arrivedNode.waterId);
      }

      if (this.elapsed - this.lastDriveEmitTime > 0.1) {
        this.lastDriveEmitTime = this.elapsed;
        const surf = sampleOpenWorldSurface(veh.x, veh.z);
        const surfLabelMap: Record<TerrainType, string> = {
          asphalt: 'Асфальт',
          dirt: 'Грунтовка',
          mud: 'Лесная грязь',
          swamp: 'Болото и топь',
          ice_water: 'Вода / лёд',
        };
        this.callbacks.onDrivingUpdate?.({
          speedKmh: Math.round(Math.abs(veh.speedMs) * 3.6),
          distanceRemainingM: distRem,
          progress,
          arrived: this.driveArrived,
          isStuck: veh.isStuck,
          canRockFree: veh.canRockFree,
          stuckReason: veh.stuckReason,
          bogLevel: veh.bogLevel,
          activeHazardLabel: veh.activeHazardLabel,
          offRoad: veh.offRoad,
          compassBearingRad: bearing,
          openWorld: true,
          currentTerrainLabel: surfLabelMap[surf.terrain],
          currentTerrain: surf.terrain,
          throttle: Math.abs(this.input.moveY),
          navTargets,
          bodyIntegrity: Math.round(this.currentVehicleDamage.bodyIntegrity),
        });
      }
      return;
    }

    // Linear Route mode (Work / Shop / Market)
    const finishX = this.finishArch.position.x;
    const finishZ = this.finishArch.position.z;
    const dxToFinish = finishX - veh.x;
    const dzToFinish = finishZ - veh.z;
    const distRem = Math.max(0, Math.round(Math.hypot(dxToFinish, dzToFinish)));
    const progress = Math.min(1, Math.max(0, 1 - distRem / Math.max(1, this.driveTargetDistM)));

    // Compass bearing relative to vehicle forward heading (0 = straight ahead, + = right, - = left)
    const targetHeading = Math.atan2(-dxToFinish, -dzToFinish);
    let bearing = veh.heading - targetHeading;
    while (bearing > Math.PI) bearing -= Math.PI * 2;
    while (bearing < -Math.PI) bearing += Math.PI * 2;

    if (this.deliveryJobActive) {
      if (
        (this.deliveryStage === 'to_pickup' || this.deliveryStage === 'loading') &&
        this.pickupZoneArch
      ) {
        const dPickup = Math.hypot(
          this.pickupZoneArch.position.x - veh.x,
          this.pickupZoneArch.position.z - veh.z,
        );
        if (dPickup <= 14 && Math.abs(veh.speedMs) < 6.5) {
          this.deliveryStage = 'loading';
          this.deliveryProgress = Math.min(1, this.deliveryProgress + dt / 1.8);
          this.callbacks.onDeliveryProgress?.('loading', this.deliveryProgress);
          if (this.deliveryProgress >= 1) {
            this.deliveryStage = 'to_dropoff';
            this.deliveryProgress = 0;
            this.pickupZoneArch.visible = false;
            this.callbacks.onDeliveryProgress?.('to_dropoff', 0);
          }
        }
      } else if (
        (this.deliveryStage === 'to_dropoff' || this.deliveryStage === 'unloading') &&
        distRem <= 14
      ) {
        this.deliveryStage = 'unloading';
        this.vehState.speedMs *= 0.85;
        this.deliveryProgress = Math.min(1, this.deliveryProgress + dt / 1.8);
        this.callbacks.onDeliveryProgress?.('unloading', this.deliveryProgress);
        if (this.deliveryProgress >= 1 && !this.driveArrived) {
          this.deliveryStage = 'completed';
          this.driveArrived = true;
          this.vehState.speedMs = 0;
          this.callbacks.onDeliveryProgress?.('completed', 1);
          this.callbacks.onDrivingArrived?.();
        }
      }
    } else if (distRem <= 12 && !this.driveArrived && !veh.isStuck) {
      this.driveArrived = true;
      this.vehState.speedMs = 0;
      this.callbacks.onDrivingArrived?.();
    }

    if (this.elapsed - this.lastDriveEmitTime > 0.1) {
      this.lastDriveEmitTime = this.elapsed;
      this.callbacks.onDrivingUpdate?.({
        speedKmh: Math.round(Math.abs(veh.speedMs) * 3.6),
        distanceRemainingM: distRem,
        progress,
        arrived: this.driveArrived,
        isStuck: veh.isStuck,
        canRockFree: veh.canRockFree,
        stuckReason: veh.stuckReason,
        bogLevel: veh.bogLevel,
        activeHazardLabel: veh.activeHazardLabel,
        offRoad: veh.offRoad,
        compassBearingRad: bearing,
        openWorld: false,
        currentTerrainLabel: '',
        currentTerrain: this.driveTerrain,
        throttle: Math.abs(this.input.moveY),
        navTargets: [],
        bodyIntegrity: Math.round(this.currentVehicleDamage.bodyIntegrity),
      });
    }
  }

  private updateAmbientWildlife(dt: number): void {
    // Soaring daytime swallows
    if (this.birdsGroup.visible) {
      for (const bird of this.birdMeshes) {
        const { radius, speed, height, phase } = bird.userData;
        const a = this.elapsed * speed + phase;
        const bx = Math.cos(a) * radius;
        const bz = -36 + Math.sin(a) * radius * 0.72;
        bird.position.set(bx, height + Math.sin(a * 2.1) * 1.1, bz);
        bird.rotation.y = -a;
        const flap = Math.sin(this.elapsed * 9.5 + phase * 3) * 0.45;
        bird.children[0].rotation.z = flap;
        bird.children[1].rotation.z = -flap;
      }
    }

    // Gentle floating fireflies at dusk/night
    const ffMat = this.firefliesPoints.material as THREE.PointsMaterial;
    if (ffMat.opacity > 0.02) {
      for (let i = 0; i < this.fireflyCount; i++) {
        this.fireflyPositions[i * 3] += Math.sin(this.elapsed * 0.8 + i * 1.7) * 0.32 * dt;
        this.fireflyPositions[i * 3 + 1] += Math.cos(this.elapsed * 1.3 + i * 2.3) * 0.22 * dt;
      }
      this.firefliesPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Slow drifting morning/fog mist over distant water
    const mistMat = this.shoreMistPoints.material as THREE.PointsMaterial;
    if (mistMat.opacity > 0.02) {
      for (let i = 0; i < this.shoreMistCount; i++) {
        let mx = this.shoreMistPositions[i * 3] + (0.45 + (i % 3) * 0.18) * dt;
        if (mx > 60) mx = -60;
        this.shoreMistPositions[i * 3] = mx;
      }
      this.shoreMistPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private updateWeatherParticles(dt: number): void {
    if (!this.weatherPoints.visible) return;
    const isSnow = this.currentWeather.season === 'winter';
    const fallSpeed = isSnow ? 2.6 : 18.5;
    const center = this.camera.position;

    for (let i = 0; i < this.weatherCount; i++) {
      let y = this.weatherPositions[i * 3 + 1] - fallSpeed * dt;
      let x = this.weatherPositions[i * 3] + (isSnow ? Math.sin(this.elapsed + i) * 0.9 : 1.5) * dt;
      let z = this.weatherPositions[i * 3 + 2];

      if (y < 0) {
        y = 22 + Math.random() * 8;
        x = center.x + (Math.random() - 0.5) * 60;
        z = center.z + (Math.random() - 0.5) * 60;
      }
      this.weatherPositions[i * 3] = x;
      this.weatherPositions[i * 3 + 1] = y;
      this.weatherPositions[i * 3 + 2] = z;
    }
    this.weatherPoints.geometry.attributes.position.needsUpdate = true;
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateSpearfishingScene(dt: number): void {
    // Camera orientation from joystick/drag look
    this.spearYaw -= this.input.lookX * 1.45 * dt * this.touchSensitivity;
    this.spearPitch = THREE.MathUtils.clamp(
      this.spearPitch + this.input.lookY * 1.15 * dt * this.touchSensitivity,
      -0.85,
      0.85,
    );
    if (Math.abs(this.input.aimDeltaX) > 0.0001) {
      this.spearYaw -= this.input.aimDeltaX * 0.0045 * this.touchSensitivity;
      this.input.aimDeltaX = 0;
    }

    const swimmingFast = Math.hypot(this.input.moveX, this.input.moveY) > 0.55;
    const speed = (swimmingFast ? 4.4 : 2.8) * Math.max(1, this.spearGearStats.swimSpeedMult);
    const fwd = new THREE.Vector3(-Math.sin(this.spearYaw), 0, -Math.cos(this.spearYaw));
    const right = new THREE.Vector3(Math.cos(this.spearYaw), 0, -Math.sin(this.spearYaw));
    this.spearPos.addScaledVector(fwd, this.input.moveY * speed * dt);
    this.spearPos.addScaledVector(right, this.input.moveX * speed * dt);
    const maxR = 26;
    const dist = Math.hypot(this.spearPos.x, this.spearPos.z);
    if (dist > maxR) {
      this.spearPos.x = (this.spearPos.x / dist) * maxR;
      this.spearPos.z = (this.spearPos.z / dist) * maxR;
    }
    this.spearPos.y = THREE.MathUtils.clamp(-1.8 + Math.sin(this.elapsed * 1.2) * 0.06, -5.2, -0.7);

    this.camera.position.copy(this.spearPos);
    const euler = new THREE.Euler(this.spearPitch, this.spearYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    // Keep speargun mounted slightly lower-right in front of camera
    const gunOffset = new THREE.Vector3(0.24, -0.18, -0.45).applyQuaternion(this.camera.quaternion);
    this.spearGunGroup.position.copy(this.camera.position).add(gunOffset);
    this.spearGunGroup.quaternion.copy(this.camera.quaternion);

    // Swim targets & find centered fish in reticle
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    let bestTarget: { id: string; name: string; dot: number } | null = null;
    for (const actor of this.spearFishActors) {
      if (!actor.alive) {
        actor.mesh.visible = false;
        continue;
      }
      actor.angle += (actor.spec.speed / Math.max(6, actor.radiusX)) * actor.dir * dt;
      const nx = Math.cos(actor.angle) * actor.radiusX;
      const nz = Math.sin(actor.angle) * actor.radiusZ;
      const ny = -Math.min(5.2, actor.spec.depthM) + Math.sin(this.elapsed * 1.7 + actor.angle * 2) * 0.25;
      const tx = nx - actor.mesh.position.x;
      const tz = nz - actor.mesh.position.z;
      actor.mesh.position.set(nx, ny, nz);
      if (Math.hypot(tx, tz) > 0.001) {
        actor.mesh.rotation.y = Math.atan2(-tx, -tz);
      }
      // Realistic swimming motion: caudal tail wag & delicate pectoral fin rowing
      const tailPivot = actor.mesh.userData.tailPivot as THREE.Object3D | undefined;
      const pecLeft = actor.mesh.userData.pecLeft as THREE.Object3D | undefined;
      const pecRight = actor.mesh.userData.pecRight as THREE.Object3D | undefined;
      const swimPhase = this.elapsed * (4.2 + actor.spec.speed * 1.4) + actor.angle * 3;
      if (tailPivot) {
        tailPivot.rotation.y = Math.sin(swimPhase) * 0.34;
      }
      if (pecLeft && pecRight) {
        const row = Math.sin(swimPhase * 0.7) * 0.24;
        pecLeft.rotation.y = -0.45 + row;
        pecRight.rotation.y = 0.45 - row;
      }

      this.tmpSpearVec.subVectors(actor.mesh.position, this.camera.position);
      const dFish = this.tmpSpearVec.length();
      if (dFish < 16 && dFish > 0.001) {
        this.tmpSpearVec.multiplyScalar(1 / dFish);
        const dot = this.tmpSpearVec.dot(camDir);
        if (dot > 0.965 && (!bestTarget || dot > bestTarget.dot)) {
          bestTarget = { id: actor.spec.id, name: actor.spec.name, dot };
        }
      }
    }
    this.spearAimedTargetId = bestTarget?.id ?? null;

    // Gentle underwater kelp sway & drifting plankton/bubbles
    for (const kelp of this.spearKelpClusters) {
      kelp.mesh.rotation.z = kelp.baseZ + Math.sin(this.elapsed * 0.95 + kelp.phase) * 0.085;
      kelp.mesh.rotation.x = Math.cos(this.elapsed * 0.72 + kelp.phase) * 0.045;
    }
    if (this.spearPlankton) {
      const pAttr = this.spearPlankton.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pAttr.count; i++) {
        let py = pAttr.getY(i) + dt * (0.06 + (i % 5) * 0.015);
        if (py > -0.15) py = -6.1;
        pAttr.setY(i, py);
      }
      pAttr.needsUpdate = true;
    }

    // Step active harpoon projectile & hit check
    if (this.harpoonActive) {
      this.harpoonLife -= dt;
      this.harpoonPos.addScaledVector(this.harpoonVel, dt);
      this.harpoonMesh.position.copy(this.harpoonPos);

      for (const actor of this.spearFishActors) {
        if (!actor.alive) continue;
        const hitRadius = (0.85 + this.spearGearStats.harpoonHitRadiusBonus) * actor.spec.sizeScale;
        if (this.harpoonPos.distanceTo(actor.mesh.position) <= hitRadius) {
          actor.alive = false;
          actor.mesh.visible = false;
          this.harpoonActive = false;
          this.harpoonMesh.visible = false;
          this.callbacks.onSpearfishingHit?.(actor.spec);
          break;
        }
      }
      if (this.harpoonLife <= 0) {
        this.harpoonActive = false;
        this.harpoonMesh.visible = false;
      }
    }

    if (this.elapsed - this.lastSpearEmitTime > 0.14) {
      this.lastSpearEmitTime = this.elapsed;
      this.callbacks.onSpearfishingTelemetry?.(
        Math.abs(this.spearPos.y),
        bestTarget?.name ?? null,
        swimmingFast,
      );
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    // Pause GPU/CPU work completely when tab is hidden or modal overlay paused rendering (keeps phones cool!)
    if (this.tabHidden || this.renderPaused) {
      if (this.isSoftwareGl) {
        this.frameId = window.setTimeout(this.tick, 220);
      } else {
        this.frameId = requestAnimationFrame(this.tick);
      }
      return;
    }

    const nowMs = performance.now();
    // Respect Eco / Balanced frame-pacing cap to prevent mobile overheating on 90-120 Hz screens
    if (this.minFrameMs > 0 && nowMs - this.lastRenderMs < this.minFrameMs) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }
    this.lastRenderMs = nowMs;

    const rawDt = Math.max(0.0005, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    this.perfLastFrameMs = rawDt * 1000;
    this.perfAccumSec += rawDt;
    this.perfFrames += 1;
    if (this.perfAccumSec >= 0.45) {
      this.perfFps = Math.round(this.perfFrames / this.perfAccumSec);
      this.perfAccumSec = 0;
      this.perfFrames = 0;
    }

    // Silent Dynamic Resolution Scaling on real GPUs (never triggered on software WebGL or Photo Mode)
    if (!this.isSoftwareGl && !this.photoMode && this.shellState === 'playing' && this.graphicsQuality !== 'eco') {
      const nextDpr = this.drs.recordFrame(rawDt);
      if (nextDpr !== null) {
        this.applyPixelRatio(nextDpr);
      }
    }

    if (this.shellState !== 'paused') {
      // Fixed 60 Hz simulation step prevents jitter on 90/120 Hz screens and lag-spike teleportation
      const { clampedDt } = this.fixedLoop.advance(rawDt, (fixedDt) => {
        this.elapsed += fixedDt;
        this.windTimeUniform.value = this.elapsed;
        this.skyMat.uniforms.uTime.value = this.elapsed;
        this.waterMat.uniforms.uTime.value = this.elapsed;

        // Smooth unhurried real-time Day-Night progression (~1 in-game hour per 3 real minutes while playing)
        if (this.shellState === 'playing' && !this.photoMode) {
          this.timeHours = (this.timeHours + fixedDt / 180.0) % 24.0;
          if (this.elapsed - this.lastTimeEmitSec >= 1.2) {
            this.lastTimeEmitSec = this.elapsed;
            this.callbacks.onTimeUpdate?.(this.timeHours, hourToTimeOfDay(this.timeHours));
          }
        }

        if (this.sceneMode === 'home') {
          this.updateHomeScene(fixedDt);
        } else if (this.sceneMode === 'fishing') {
          this.updateFishingScene(fixedDt);
          this.updateCampfire(fixedDt);
          this.updateAmbientWildlife(fixedDt);
          this.updateSplashParticles(fixedDt);
          this.updateBoatSprayAndWake(fixedDt);
          this.updateAmbientRings(fixedDt);
        } else if (this.sceneMode === 'spearfishing') {
          this.updateSpearfishingScene(fixedDt);
        } else {
          this.updateDrivingScene(fixedDt);
          this.updateSplashParticles(fixedDt);
        }
        this.updateWeatherParticles(fixedDt);
      });

      // Keep atmosphere lighting, adaptive AgX exposure & snapped shadow frustum synced once per render frame
      if (clampedDt > 0 && this.sceneMode !== 'spearfishing') {
        this.updateDynamicAtmosphere();
      }
    }

      this.skyMesh.position.copy(this.camera.position);

    // Track adjustable headlamp beam & volumetric cone along player gaze
    if (
      this.headlampMode !== 'off' &&
      this.shellState === 'playing' &&
      (this.sceneMode === 'fishing' || this.sceneMode === 'home')
    ) {
      this.camera.getWorldDirection(_v1);
      const hr = ((this.timeHours % 24) + 24) % 24;
      const darkness = hr >= 19.6 || hr <= 5.6 ? 1.0 : hr >= 18.0 ? (hr - 18.0) / 1.6 : hr <= 7.0 ? (7.0 - hr) / 1.4 : 0.28;
      this.headlampLight.position.copy(this.camera.position).addScaledVector(_v1, 0.25);
      this.headlampLight.position.y += 0.14;
      this.headlampTarget.position.copy(this.camera.position).addScaledVector(_v1, 18);
      this.headlampTarget.updateMatrixWorld();
      const baseIntensity = this.headlampMode === 'beam' ? 14.0 : 8.5;
      this.headlampLight.intensity = baseIntensity * this.headlampPower * (0.45 + darkness * 0.75);
      this.headlampBeamMesh.visible = darkness > 0.3;
      this.headlampBeamMesh.position.copy(this.headlampLight.position);
      this.headlampBeamMesh.lookAt(this.headlampTarget.position);
      this.headlampBeamMat.opacity = Math.min(0.085, 0.032 * this.headlampPower * darkness);
    } else {
      this.headlampLight.intensity = 0;
      this.headlampBeamMesh.visible = false;
    }

    // Animate secondary bottom/feeder rod, swinging brass bell & taut line
    const showSecRod =
      this.secondaryRodState.deployed &&
      !this.iceModeActive &&
      this.sceneMode === 'fishing' &&
      this.shellState === 'playing';
    this.secondaryFeederGroup.visible = showSecRod;
    this.secondaryLine.visible = showSecRod;
    if (showSecRod) {
      if (this.inBoat) {
        const rightX = Math.cos(this.mooredBoat.rotation.y);
        const rightZ = -Math.sin(this.mooredBoat.rotation.y);
        this.secondaryFeederGroup.position.set(
          this.mooredBoat.position.x + rightX * 0.62,
          this.mooredBoat.position.y + 0.14,
          this.mooredBoat.position.z + rightZ * 0.62,
        );
        this.secondaryFeederGroup.rotation.y = this.mooredBoat.rotation.y + Math.PI;
      } else {
        this.secondaryFeederGroup.position.set(2.35, 0.92, -0.55);
        this.secondaryFeederGroup.rotation.y = 0;
      }
      const biting = this.secondaryRodState.phase === 'biting';
      const secCycle = (this.elapsed * 0.95) % 1;
      const secKnock =
        Math.exp(-Math.pow((secCycle - 0.16) * 15, 2)) * 0.11 +
        Math.exp(-Math.pow((secCycle - 0.36) * 14, 2)) * 0.16;
      const tipNod = biting
        ? -(secKnock + Math.sin(this.elapsed * 27.5) * 0.055 + Math.sin(this.elapsed * 41.2) * 0.025)
        : Math.sin(this.elapsed * 1.6) * 0.009 + Math.sin(this.elapsed * 4.3) * 0.004;
      this.secondaryRodPivot.rotation.x = 0.34 + tipNod;
      this.secondaryBellPivot.rotation.z = biting
        ? Math.sin(this.elapsed * 28.4) * 0.78 + Math.sin(this.elapsed * 17.1) * 0.25
        : Math.sin(this.elapsed * 2.1) * 0.04;
      const hr = ((this.timeHours % 24) + 24) % 24;
      const isDark = hr >= 19.2 || hr <= 6.2;
      this.secondaryBellLedMat.color.setHex(biting ? 0xff4d1c : 0x7eff4b);
      this.secondaryBellLedMat.emissive.setHex(biting ? 0xff3b00 : 0x52ff1f);
      this.secondaryBellLedMat.emissiveIntensity = biting
        ? 2.4 + 1.4 * Math.abs(Math.sin(this.elapsed * 16))
        : isDark
          ? 0.95
          : 0.25;

      this.secondaryBiteHalo.visible = biting;
      this.secondaryBiteBeacon.visible = biting;
      if (biting) {
        const pulse = (this.elapsed * 2.2) % 1;
        this.secondaryBiteHalo.scale.setScalar(0.85 + pulse * 1.9);
        this.secondaryBiteHalo.lookAt(this.camera.position);
        (this.secondaryBiteHalo.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - pulse);
        (this.secondaryBiteBeacon.material as THREE.MeshBasicMaterial).opacity =
          0.25 + 0.35 * Math.abs(Math.sin(this.elapsed * 12));
        if (this.elapsed - this.secondaryLastSplashElapsed > 0.65) {
          this.secondaryLastSplashElapsed = this.elapsed;
          this.spawnSurfaceActivity(
            'fish_ring',
            this.secondaryRodState.castX,
            this.secondaryRodState.castZ,
            1.25,
          );
        }
      }

      this.secondaryBellPivot.getWorldPosition(this.secondaryTipWorld);
      const sx = this.secondaryTipWorld.x;
      const sy = this.secondaryTipWorld.y;
      const sz = this.secondaryTipWorld.z;
      const ex = this.secondaryRodState.castX;
      const ez = this.secondaryRodState.castZ;
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        const sag = Math.sin(t * Math.PI) * (biting ? 0.12 : 0.42);
        this.secondaryLinePositions[i * 3] = sx + (ex - sx) * t;
        this.secondaryLinePositions[i * 3 + 1] = sy + (0.04 - sy) * t - sag;
        this.secondaryLinePositions[i * 3 + 2] = sz + (ez - sz) * t;
      }
      this.secondaryLine.geometry.attributes.position.needsUpdate = true;
    }
    if (this.composer && !this.isSoftwareGl && this.usePostProcessing) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public getPerfStats(): PerfStats {
    const info = this.renderer.info;
    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize?: number };
    };
    const heapBytes = perfWithMem.memory?.usedJSHeapSize;
    return {
      fps: this.perfFps,
      frameMs: this.perfLastFrameMs,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs ? info.programs.length : 0,
      pixelRatio: this.renderer.getPixelRatio(),
      jsHeapMb: typeof heapBytes === 'number' ? heapBytes / (1024 * 1024) : null,
    };
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    const dom = this.renderer.domElement;
    if (this.boundPointerDown) dom.removeEventListener('pointerdown', this.boundPointerDown);
    if (this.boundPointerMove) dom.removeEventListener('pointermove', this.boundPointerMove);
    if (this.boundPointerUp) {
      dom.removeEventListener('pointerup', this.boundPointerUp);
      dom.removeEventListener('pointercancel', this.boundPointerUp);
    }
    for (const entry of this.crayfishTrapMeshes.values()) {
      entry.buoyMat.dispose();
    }
    this.crayfishTrapMeshes.clear();
    this.resizeObserver.disconnect();
    this.pineTrunkGeo.dispose();
    this.birchTrunkGeo.dispose();
    this.pineCanopyGeo.dispose();
    this.birchCanopyGeo.dispose();
    this.bushGeo.dispose();
    this.grassShortGeo.dispose();
    this.grassMedGeo.dispose();
    this.grassTallGeo.dispose();
    this.boulderGeo.dispose();
    this.openWorldGroundGeo?.dispose();
    for (const tex of this.openWorldSignTextures) {
      tex.dispose();
    }
    this.openWorldSignTextures = [];
    this.ambientRingGeo.dispose();
    for (const slot of this.ambientRings) {
      (slot.mesh.material as THREE.Material).dispose();
    }
    this.splashPoints.geometry.dispose();
    (this.splashPoints.material as THREE.Material).dispose();
    this.boatSprayPoints.geometry.dispose();
    (this.boatSprayPoints.material as THREE.Material).dispose();
    this.boatWakePuffGeo.dispose();
    for (const slot of this.boatWakePuffs) {
      slot.mat.dispose();
    }
    this.boatWakePuffs = [];
    this.shoreCampfire.dispose();
    this.campfireSparkPoints.geometry.dispose();
    (this.campfireSparkPoints.material as THREE.Material).dispose();
    this.campfireSmokeGeo.dispose();
    for (const slot of this.campfireSmokePuffs) {
      slot.mat.dispose();
    }
    this.campfireSmokePuffs = [];
    this.headlampBeamMesh.geometry.dispose();
    this.headlampBeamMat.dispose();
    this.secondaryLine.geometry.dispose();
    (this.secondaryLine.material as THREE.Material).dispose();
    this.envMapTex?.dispose();
    this.composer?.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
