import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FISH_BY_ID } from '../data/fishCatalog';
import { VEHICLE_BY_ID } from '../data/catalog';
import type {
  ActiveFightState,
  AppShellState,
  CameraMode,
  FishingPhase,
  RigType,
  SceneMode,
  TerrainType,
  TimeOfDay,
  VehicleClass,
  WaterBody,
  WeatherState,
} from '../types';
import {
  createAnglerRig,
  createLakesideCabin,
  createMooredRowboat,
  createVehicleRig,
  createWoodenPier,
  type AnglerRig,
  type CabinRig,
  type PierRig,
  type VehicleRig,
} from './models';
import {
  applyWindSway,
  createAtmosphericSkyMaterial,
  createRealisticWaterMaterial,
} from './shaders';
import { createTextureBundle, type TextureBundle } from './textures';
import {
  computeLookForward,
  stepCharacterOrientation,
} from './characterControls';
import {
  AdaptiveResolutionController,
  FixedTimestepLoop,
  computeAdaptiveExposure,
  computeSpatialAudioPan,
  computeWindDriftOffset,
  snapShadowTarget,
} from './renderTuning';
import {
  PIER_DECK_Y,
  anglerGroundY,
  createBaseFishingObstacles,
  resolveAnglerMovement,
  shoreHeightAt,
  shorelineZ,
  type WorldObstacle,
} from './worldPhysics';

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
  biteIntensity: number; // 0..1
  fight: ActiveFightState | null;
}

export interface DrivingTelemetry {
  speedKmh: number;
  distanceRemainingM: number;
  progress: number;
  arrived: boolean;
}

export interface WorldCallbacks {
  onDrivingUpdate?: (telemetry: DrivingTelemetry) => void;
  onDrivingArrived?: () => void;
  onAnglerPositionChange?: (castDepthM: number) => void;
  onTimeUpdate?: (timeHours: number, timeOfDay: TimeOfDay) => void;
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
 * Builds a rich 3D crossed-card canopy geometry for realistic alpha-tested pine/birch foliage.
 */
function applySphericalCanopyNormals(
  geo: THREE.BufferGeometry,
  centerY: number,
  upBias: number,
): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    tmp.set(pos.getX(i), (pos.getY(i) - centerY) * 0.65 + upBias, pos.getZ(i)).normalize();
    norm.setXYZ(i, tmp.x, tmp.y, tmp.z);
  }
  norm.needsUpdate = true;
  return geo;
}

function buildCrossedFoliageGeometry(isBroadleaf: boolean): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number, number]> = isBroadleaf
    ? [
        [0, 4.35, 0, 5.4, 5.1, 0],
        [0, 4.35, 0, 5.4, 5.1, Math.PI / 3],
        [0, 4.35, 0, 5.4, 5.1, (Math.PI * 2) / 3],
      ]
    : [
        [0, 3.62, 0, 7.2, 7.4, 0],
        [0, 3.62, 0, 7.2, 7.4, Math.PI / 3],
        [0, 3.62, 0, 7.2, 7.4, (Math.PI * 2) / 3],
      ];

  // Emit front + opposite-facing planes so FrontSide preserves smooth spherical normals without DoubleSide flipping!
  for (const [x, y, z, w, h, ry] of specs) {
    for (const faceOffset of [0, Math.PI]) {
      const p = new THREE.PlaneGeometry(w, h, 2, 2);
      p.rotateY(ry + faceOffset);
      p.translate(x, y, z);
      planes.push(p);
    }
  }
  const merged = mergeGeometries(planes, false);
  planes.forEach((p) => p.dispose());
  return applySphericalCanopyNormals(merged, isBroadleaf ? 4.1 : 3.2, 2.2);
}

/**
 * Builds a crossed-plane shoreline grass tuft geometry pivoted at bottom-center.
 */
function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(1.05, 0.85);
  p1.translate(0, 0.4, 0);
  const p2 = new THREE.PlaneGeometry(1.05, 0.85);
  p2.rotateY(Math.PI / 3);
  p2.translate(0, 0.4, 0);
  const p3 = new THREE.PlaneGeometry(1.05, 0.85);
  p3.rotateY((Math.PI * 2) / 3);
  p3.translate(0, 0.4, 0);
  const merged = mergeGeometries([p1, p2, p3], false);
  p1.dispose();
  p2.dispose();
  p3.dispose();
  return merged;
}

/**
 * Builds an organic root-flared tapered tree trunk (LatheGeometry) pivoted at bottom-center
 * so trees blend naturally into the forest floor instead of sticking out like straight poles.
 */
function buildOrganicTrunkGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.42, -0.15),
    new THREE.Vector2(0.32, 0.25),
    new THREE.Vector2(0.24, 0.9),
    new THREE.Vector2(0.2, 2.2),
    new THREE.Vector2(0.15, 3.6),
    new THREE.Vector2(0.08, 4.4),
  ];
  return new THREE.LatheGeometry(pts, 9);
}

/**
 * Builds a lush multi-plane alpha-cutout botanical shrub geometry (replaces lumpy solid spheres
 * with airy sunlit lakeside alder/fern bushes that sway gently in the breeze).
 */
function buildBushGeometry(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number, number]> = [
    [0, 0.72, 0, 1.85, 1.5, 0],
    [0, 0.7, 0, 1.8, 1.46, Math.PI / 3],
    [0, 0.72, 0, 1.82, 1.48, (Math.PI * 2) / 3],
  ];
  for (const [x, y, z, w, h, ry] of specs) {
    for (const faceOffset of [0, Math.PI]) {
      const p = new THREE.PlaneGeometry(w, h, 2, 2);
      p.rotateY(ry + faceOffset);
      p.translate(x, y, z);
      planes.push(p);
    }
  }
  const merged = mergeGeometries(planes, false);
  planes.forEach((g) => g.dispose());
  return applySphericalCanopyNormals(merged, 0.5, 1.1);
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
  private shadowMapSize: number;
  private textures: TextureBundle;
  private callbacks: WorldCallbacks;
  private fixedLoop = new FixedTimestepLoop();
  private drs: AdaptiveResolutionController;
  private photoMode = false;
  private photoFocusM = 12;
  private photoAperture = 0.0016;

  // Dynamic Lighting & Atmospheric Sky
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyMat: THREE.ShaderMaterial;
  private skyMesh: THREE.Mesh;
  private windTimeUniform = { value: 0 };

  // World Groups
  private fishingGroup: THREE.Group;
  private drivingGroup: THREE.Group;
  private lakePropsGroup: THREE.Group;
  private roadPropsGroup: THREE.Group;

  // Fishing Scene Actors & Custom GLSL Water
  private waterMesh: THREE.Mesh;
  private waterMat: THREE.ShaderMaterial;
  private shoreMesh: THREE.Mesh;
  private shoreMat: THREE.MeshStandardMaterial;
  private pierRig: PierRig;
  private cabinRig: CabinRig;
  private mooredBoat: THREE.Group;
  private angler: AnglerRig;
  private parkedVehicleContainer: THREE.Group;
  private parkedVehicleRig: VehicleRig | null = null;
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

  // Driving Scene Actors
  private activeVehicle: VehicleRig | null = null;
  private activeVehicleClass: VehicleClass = 'sedan';
  private roadMesh: THREE.Mesh;
  private roadMat: THREE.MeshStandardMaterial;
  private roadSideGround: THREE.Mesh;
  private finishArch: THREE.Group;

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
  private trunkGeo: THREE.BufferGeometry;
  private pineCanopyGeo: THREE.BufferGeometry;
  private birchCanopyGeo: THREE.BufferGeometry;
  private bushGeo: THREE.BufferGeometry;
  private grassTuftGeo: THREE.BufferGeometry;
  private boulderGeo: THREE.BufferGeometry;

  // Solid collision obstacles for angler walking on pier & shore
  private fishingObstacles: WorldObstacle[] = createBaseFishingObstacles();

  // Simulation & Continuous Day-Night State
  private shellState: AppShellState = 'title';
  private sceneMode: SceneMode = 'fishing';
  private cameraMode: CameraMode = 'first_person';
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
  private fishingSync: FishingVisualSync = {
    phase: 'idle',
    rigType: 'float',
    castPower: 0,
    castDistanceM: 12,
    biteIntensity: 0,
    fight: null,
  };
  private lurePos = new THREE.Vector3(0, 0.05, -20);
  private castAnimT = 0;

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
    this.currentWater = initialWater;
    this.currentWeather = initialWeather;
    this.activeVehicleClass = initialVehicle;
    this.callbacks = callbacks;
    this.timeHours = initialWeather.timeHours ?? timeOfDayToDefaultHour(initialWeather.timeOfDay);
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobile =
      typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const maxDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.75 : 2);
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
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(initialWater.palette.fogColor, initialWater.palette.fogDensity);
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.12, 460);
    this.camera.position.copy(this.camPosCurrent);

    // Real Outdoor Sky+Sun HDR IBL Environment Map for cars, chrome, glass, wet rocks & reels
    this.envMapTex = createOutdoorSkyEnvironment(this.renderer);
    this.scene.environment = this.envMapTex;
    this.scene.environmentIntensity = 0.78;

    // Cinematic Post-Processing Pipeline (RenderPass -> SMAAPass -> UnrealBloomPass -> BokehPass [Photo Mode] -> OutputPass)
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

    // High-Fidelity Procedural Texture Suite
    this.textures = createTextureBundle(this.renderer);

    // Shared organic nature geometries
    this.trunkGeo = buildOrganicTrunkGeometry();
    this.pineCanopyGeo = buildCrossedFoliageGeometry(false);
    this.birchCanopyGeo = buildCrossedFoliageGeometry(true);
    this.bushGeo = buildBushGeometry();
    this.grassTuftGeo = buildGrassTuftGeometry();
    this.boulderGeo = buildBoulderGeometry();

    // Dynamic Outdoor Lighting Rig (Warm/Cool Sun-Moon Directional + Sky/Ground Hemisphere)
    this.hemiLight = new THREE.HemisphereLight(0xbcd8f0, 0x3b4834, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b5, 2.2);
    this.sunLight.position.set(35, 28, -42);
    this.sunLight.castShadow = true;
    this.shadowMapSize = this.isSoftwareGl || this.isMobile ? 1024 : 2048;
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

    // Build Fishing World Group
    this.fishingGroup = new THREE.Group();
    this.scene.add(this.fishingGroup);
    this.lakePropsGroup = new THREE.Group();
    this.fishingGroup.add(this.lakePropsGroup);

    // Realistic GLSL Gerstner-Wave + Normal-Mapped Fresnel Water (matched to curved shorelineZ)
    const waterSegs = this.isSoftwareGl ? 60 : 96;
    const waterGeo = new THREE.PlaneGeometry(290, 224, waterSegs, waterSegs);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = createRealisticWaterMaterial(this.textures.waterNormal);
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.set(0, 0, -104);
    this.fishingGroup.add(this.waterMesh);

    // High-Res Vertex-Colored Sculpted Shoreline Terrain using unified shoreHeightAt(x, z)
    const shoreGeo = new THREE.PlaneGeometry(260, 150, 76, 52);
    shoreGeo.rotateX(-Math.PI / 2);
    const posAttr = shoreGeo.attributes.position as THREE.BufferAttribute;
    const shoreColors = new Float32Array(posAttr.count * 3);
    const lakeBedCol = new THREE.Color(0x3a372c);
    const wetBankCol = new THREE.Color(0x6e624c);
    const grassBankCol = new THREE.Color(0xc4d4b0);
    const forestFloorCol = new THREE.Color(0x889978);

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const worldZ = z + 51; // spans worldZ from -24 (lakebed) to +126 (backshore forest hills)
      const y = shoreHeightAt(x, worldZ);
      posAttr.setY(i, y);

      // Smooth natural biome & moisture gradient along curved bank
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
    this.shoreMesh.position.set(0, 0, 51);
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
    farShore.position.set(0, 0, -172);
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

    // Lifelike moored wooden clinker rowboat («лодка-плоскодонка») floating in left cove off the pier head
    this.mooredBoat = createMooredRowboat(this.textures.woodMap, this.textures.woodNormal);
    this.mooredBoat.position.set(-5.2, 0.04, -13.4);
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
    this.fishingGroup.add(this.splashPoints);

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

    // Build Driving World Group
    this.drivingGroup = new THREE.Group();
    this.drivingGroup.visible = false;
    this.scene.add(this.drivingGroup);
    this.roadPropsGroup = new THREE.Group();
    this.drivingGroup.add(this.roadPropsGroup);

    const roadGeo = new THREE.PlaneGeometry(14, 1600, 1, 1);
    roadGeo.rotateX(-Math.PI / 2);
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.roadMaps.asphalt,
      normalMap: this.textures.roadNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.82,
      metalness: 0.04,
    });
    this.roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    this.roadMesh.position.set(0, 0.03, -720);
    this.roadMesh.receiveShadow = true;
    this.drivingGroup.add(this.roadMesh);

    const sideGroundGeo = new THREE.PlaneGeometry(240, 1800, 32, 72);
    sideGroundGeo.rotateX(-Math.PI / 2);
    const sgPos = sideGroundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < sgPos.count; i++) {
      const x = sgPos.getX(i);
      const z = sgPos.getZ(i);
      const shoulder = Math.max(0, Math.abs(x) - 7.8);
      // Gentle sculpted roadside embankments & forest hills (never flat empty rectangles!)
      const rise = Math.min(7.5, Math.pow(shoulder * 0.14, 1.35) * 1.4);
      const undul =
        shoulder > 0.5
          ? (0.5 + 0.5 * Math.sin(z * 0.028 + x * 0.06)) * Math.min(2.6, shoulder * 0.16)
          : 0;
      sgPos.setY(i, rise + undul - 0.04);
    }
    sideGroundGeo.computeVertexNormals();
    const sideGroundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.grassMap,
      normalMap: this.textures.grassNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.92,
    });
    this.roadSideGround = new THREE.Mesh(sideGroundGeo, sideGroundMat);
    this.roadSideGround.position.set(0, 0, -720);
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
    this.cameraMode = mode;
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

  public getAimedCastPosition(distanceM: number): { x: number; z: number } {
    const activeYaw =
      this.fishingSync.phase === 'idle' || this.fishingSync.phase === 'charging'
        ? this.anglerYaw
        : this.castYaw;
    const effDist = Math.max(6, distanceM * 0.85);
    const tx = this.anglerPos.x + Math.sin(activeYaw) * effDist;
    const tz = this.anglerPos.z + Math.cos(activeYaw) * effDist;
    if (tz < shorelineZ(tx) - 1.0) {
      return { x: tx, z: tz };
    }
    return { x: this.anglerPos.x, z: this.anglerPos.z - effDist };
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
      if (this.splashPositions[i * 3 + 1] < 0.02) {
        this.splashLife[i] = 0;
        this.splashPositions[i * 3 + 1] = -20;
      }
    }
    if (anyActive) {
      this.splashPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  public setInputState(partial: Partial<WorldInputState>): void {
    Object.assign(this.input, partial);
  }

  public setFishingVisualState(sync: FishingVisualSync): void {
    const prevPhase = this.fishingSync.phase;
    this.fishingSync = sync;
    this.angler.setRigVisual(sync.rigType);

    if (sync.phase === 'casting' && prevPhase !== 'casting') {
      this.castAnimT = 0;
      // Ensure cast lands over open water if the angler was looking inland toward the cabin/trees
      const testDist = Math.max(8, sync.castDistanceM * 0.85);
      const testX = this.anglerPos.x + Math.sin(this.anglerYaw) * testDist;
      const testZ = this.anglerPos.z + Math.cos(this.anglerYaw) * testDist;
      if (testZ < shorelineZ(testX) - 1.0) {
        this.castYaw = this.anglerYaw;
      } else {
        this.castYaw = Math.PI;
        this.anglerYaw = Math.PI;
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
    this.parkedVehicleRig = createVehicleRig(vehicleClass, this.textures.contactShadowMap);
    this.parkedVehicleContainer.add(this.parkedVehicleRig.root);

    if (this.activeVehicle) {
      this.drivingGroup.remove(this.activeVehicle.root);
    }
    this.activeVehicle = createVehicleRig(vehicleClass, this.textures.contactShadowMap);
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

  public setSceneMode(mode: SceneMode): void {
    this.sceneMode = mode;
    this.fishingGroup.visible = mode === 'fishing';
    this.drivingGroup.visible = mode === 'driving';
    if (mode === 'fishing') {
      this.anglerPos.set(0, PIER_DECK_Y, -7.8);
      this.anglerYaw = Math.PI;
      this.anglerPitch = -0.05;
      this.castYaw = Math.PI;
      this.lookYawOffset = 0;
    }
  }

  public startDrivingRoute(distanceM: number, terrain: TerrainType, vehicleClass: VehicleClass): void {
    this.setVehicleClass(vehicleClass);
    this.driveTerrain = terrain;
    this.driveTargetDistM = Math.max(260, Math.min(950, distanceM * 0.42));
    this.drivePos.set(0, 0, 0);
    this.driveHeading = 0;
    this.driveSpeedMs = 0;
    this.driveLateralVel = 0;
    this.driveArrived = false;

    this.roadMat.map = this.textures.roadMaps[terrain];
    this.roadMat.needsUpdate = true;
    this.finishArch.position.set(0, 0, -this.driveTargetDistM);

    this.rebuildRoadsideProps(terrain, this.driveTargetDistM);
    this.setSceneMode('driving');

    this.camPosCurrent.set(0, 4.4, 9.2);
    this.camLookCurrent.set(0, 1.8, -10);
  }

  private rebuildRoadsideProps(terrain: TerrainType, trackLen: number): void {
    while (this.roadPropsGroup.children.length > 0) {
      this.roadPropsGroup.remove(this.roadPropsGroup.children[0]);
    }

    const count = 112;
    const isBirch = terrain === 'dirt';
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: isBirch ? this.textures.birchBarkMap : this.textures.pineBarkMap,
      normalMap: isBirch ? null : this.textures.pineBarkNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.92,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: terrain === 'ice_water' ? 0x8ea8ae : isBirch ? 0xb4ca9e : 0x8ca680,
      map: isBirch ? this.textures.birchLeafMap : this.textures.pineBranchMap,
      alphaTest: 0.3,
      side: THREE.FrontSide,
      roughness: 0.96,
      envMapIntensity: 0.22,
    });
    applyWindSway(canopyMat, this.windTimeUniform, 0.04, 1.4);

    const trunks = new THREE.InstancedMesh(this.trunkGeo, trunkMat, count);
    const canopies = new THREE.InstancedMesh(
      isBirch ? this.birchCanopyGeo : this.pineCanopyGeo,
      canopyMat,
      count,
    );
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    canopies.castShadow = true;
    canopies.receiveShadow = true;

    const roadHeightAt = (x: number, z: number) => {
      const shoulder = Math.max(0, Math.abs(x) - 7.8);
      const rise = Math.min(7.5, Math.pow(shoulder * 0.14, 1.35) * 1.4);
      const undul =
        shoulder > 0.5
          ? (0.5 + 0.5 * Math.sin((z + 720) * 0.028 + x * 0.06)) * Math.min(2.6, shoulder * 0.16)
          : 0;
      return rise + undul - 0.1;
    };

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (10.2 + ((i * 19) % 28));
      const z = -((i / count) * (trackLen + 60));
      const s = 0.85 + ((i * 37) % 100) / 145;
      const baseY = roadHeightAt(x, z);

      _v1.set(x, baseY, z);
      _quat.setFromAxisAngle(_v2.set(0, 1, 0), i * 1.17);
      _scale.set(s, s, s);
      _mat.compose(_v1, _quat, _scale);
      canopies.setMatrixAt(i, _mat);
      if (!isBirch) {
        _scale.set(s * 0.62, s * 0.68, s * 0.62);
        _mat.compose(_v1, _quat, _scale);
      }
      trunks.setMatrixAt(i, _mat);

      _color.setHex(0xffffff).offsetHSL(0, 0, ((i % 7) - 3) * 0.03);
      canopies.setColorAt(i, _color);
    }
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.roadPropsGroup.add(trunks, canopies);

    // Lush alpha-cutout botanical roadside shrubs lining the embankments (zero lumpy rock blobs!)
    const roadBushCount = 72;
    const roadBushMat = new THREE.MeshStandardMaterial({
      color: terrain === 'ice_water' ? 0x99b2ac : 0xa4bc92,
      map: this.textures.shrubLeafMap,
      alphaTest: 0.3,
      side: THREE.FrontSide,
      roughness: 0.95,
      envMapIntensity: 0.22,
    });
    applyWindSway(roadBushMat, this.windTimeUniform, 0.075, 0.14);
    const roadBushes = new THREE.InstancedMesh(this.bushGeo, roadBushMat, roadBushCount);
    roadBushes.castShadow = true;
    roadBushes.receiveShadow = true;
    for (let i = 0; i < roadBushCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (8.3 + ((i * 13) % 12));
      const z = -((i / roadBushCount) * (trackLen + 40));
      const s = 0.85 + ((i * 23) % 10) * 0.1;
      _v1.set(x, roadHeightAt(x, z) - 0.05, z);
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

  private rebuildWaterEnvironment(water: WaterBody): void {
    while (this.lakePropsGroup.children.length > 0) {
      this.lakePropsGroup.remove(this.lakePropsGroup.children[0]);
    }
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
          ? 0xc99a42
          : isArctic
            ? 0x7c9792
            : broadleaf
              ? 0xb2c99d
              : 0x84a079;

      const canopyMat = new THREE.MeshStandardMaterial({
        color: canopyTint,
        map: broadleaf ? this.textures.birchLeafMap : this.textures.pineBranchMap,
        alphaTest: 0.3,
        side: THREE.FrontSide,
        roughness: 0.96,
        envMapIntensity: 0.22,
      });
      applyWindSway(canopyMat, this.windTimeUniform, 0.045, 1.5);

      const trunks = new THREE.InstancedMesh(this.trunkGeo, trunkMat, totalTrees);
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
      const nearLimit = Math.floor(totalTrees * nearRatio);
      for (let i = 0; i < totalTrees; i++) {
        const k = i + seedOffset;
        let x = 0;
        let z = 0;
        let s = 0.88 + hash01(k * 3.1) * 0.72;
        let baseY = 0.35;

        if (i < nearLimit) {
          // Near shoreline & curved bay flanks — always strictly on dry ground!
          const angle = (hash01(k * 1.7) - 0.5) * Math.PI * 1.55;
          const dist = 17 + hash01(k * 2.3) * 46;
          x = Math.sin(angle) * dist * 1.38;
          z = 7 + Math.cos(angle) * dist * 0.76;
          // Keep pier clearing, cabin terrace, and car turnout open
          if (Math.abs(x) < 15.5 && z < 16.5) continue;
          if (Math.hypot(x - -14.5, z - 11.8) < 6.8) continue;
          if (Math.hypot(x - 11.0, z - 9.2) < 5.5) continue;
          if (z < shorelineZ(x) + 2.4) continue;
          baseY = shoreHeightAt(x, z) - 0.1;

          // Register solid trunk collider if within walkable meadow neighborhood
          if (Math.abs(x) <= 22 && z <= 18) {
            this.fishingObstacles.push({ kind: 'circle', x, z, radius: 0.34 * s });
          }
        } else {
          // Dense continuous taiga & birch forest wall along the far lake bank
          const t = (i - nearLimit) / Math.max(1, totalTrees - nearLimit);
          x = (t - 0.5) * 290 + (hash01(k * 4.3) - 0.5) * 8;
          z = -126 - hash01(k * 5.7) * 34;
          s = 1.75 + hash01(k * 6.1) * 1.45;
          baseY = -0.15;
        }

        _v1.set(x, baseY, z);
        _quat.setFromAxisAngle(_v2.set(0, 1, 0), hash01(k * 7.7) * Math.PI * 2);
        _scale.set(s, s, s);
        _mat.compose(_v1, _quat, _scale);
        canopies.setMatrixAt(idx, _mat);
        if (broadleaf) {
          // Slender graceful silver-birch trunks (natural proportions, never thick chalk pillars)
          _scale.set(s * 0.46, s * 0.96, s * 0.46);
          _mat.compose(_v1, _quat, _scale);
        } else {
          // Keep spruce 3D trunk tucked cleanly inside the photorealistic spruce base
          _scale.set(s * 0.52, s * 0.66, s * 0.52);
          _mat.compose(_v1, _quat, _scale);
        }
        trunks.setMatrixAt(idx, _mat);

        _color.setHex(0xffffff).offsetHSL(
          (hash01(k * 8.3) - 0.5) * 0.032,
          0,
          (hash01(k * 9.1) - 0.5) * 0.09,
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
      addForestSpecies(false, 125, 11, 0.44);
      addForestSpecies(true, 75, 211, 0.62);
    } else if (isBirch) {
      addForestSpecies(true, 125, 311, 0.54);
      addForestSpecies(false, 52, 411, 0.36);
    } else {
      addForestSpecies(false, 165, 511, 0.46);
    }

    // 1b. Lush Airy Botanical Alpha-Cutout Shoreline Shrubs & Undergrowth
    const bushCount = 62;
    const bushMat = new THREE.MeshStandardMaterial({
      color: this.currentWeather.season === 'autumn' ? 0xc89a4e : isArctic ? 0x8ea8a2 : 0xa0ba8e,
      map: this.textures.shrubLeafMap,
      alphaTest: 0.3,
      side: THREE.FrontSide,
      roughness: 0.95,
      metalness: 0.01,
      envMapIntensity: 0.22,
    });
    applyWindSway(bushMat, this.windTimeUniform, 0.07, 0.14);
    const bushes = new THREE.InstancedMesh(this.bushGeo, bushMat, bushCount);
    bushes.castShadow = true;
    bushes.receiveShadow = true;
    let bIdx = 0;
    for (let i = 0; i < bushCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (6.2 + hash01(i * 12.7) * 32);
      const z = shorelineZ(x) + 3.0 + hash01(i * 8.9) * 16;
      if (Math.hypot(x - -14.5, z - 11.8) < 5.4) continue;
      if (Math.hypot(x - 11.0, z - 9.2) < 4.4) continue;
      const s = 0.82 + hash01(i * 6.3) * 0.88;
      const by = shoreHeightAt(x, z) - 0.06;
      _v1.set(x, by, z);
      _quat.setFromAxisAngle(_v2.set(0, 1, 0), hash01(i * 4.9) * Math.PI * 2);
      _scale.set(s * 1.1, s, s * 1.1);
      _mat.compose(_v1, _quat, _scale);
      bushes.setMatrixAt(bIdx, _mat);
      _color.setHex(0xffffff).offsetHSL((hash01(i * 3.1) - 0.5) * 0.04, 0, (hash01(i * 7.3) - 0.5) * 0.12);
      bushes.setColorAt(bIdx, _color);
      bIdx++;
    }
    bushes.count = bIdx;
    bushes.instanceMatrix.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
    bushes.computeBoundingSphere();
    this.lakePropsGroup.add(bushes);

    // 2. Lush Swaying Shoreline Grass Tufts grounded strictly on exact shoreHeightAt(x, z)
    const grassCount = 210;
    const grassMat = new THREE.MeshStandardMaterial({
      color: this.currentWeather.season === 'autumn' ? 0xd9c282 : 0xffffff,
      map: this.textures.grassClusterMap,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    applyWindSway(grassMat, this.windTimeUniform, 0.09, 0.08);
    const grassMesh = new THREE.InstancedMesh(this.grassTuftGeo, grassMat, grassCount);
    grassMesh.receiveShadow = true;
    let gIdx = 0;
    for (let i = 0; i < grassCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (3.0 + hash01(i * 4.1) * 34);
      const z = shorelineZ(x) + 0.85 + hash01(i * 6.7) * 14.5;
      // Keep cabin interior & car pad free of tall grass poking through floors
      if (Math.hypot(x - -14.5, z - 11.8) < 4.3) continue;
      if (Math.hypot(x - 11.0, z - 9.2) < 3.1) continue;
      const s = 0.72 + hash01(i * 8.3) * 0.92;
      const baseY = shoreHeightAt(x, z) - 0.04;
      _v1.set(x, baseY, z);
      _quat.setFromAxisAngle(_v2.set(0, 1, 0), hash01(i * 2.9) * Math.PI * 2);
      _scale.set(s, s, s);
      _mat.compose(_v1, _quat, _scale);
      grassMesh.setMatrixAt(gIdx, _mat);
      _color.setHex(0xffffff).offsetHSL(0, 0, (hash01(i * 5.1) - 0.5) * 0.14);
      grassMesh.setColorAt(gIdx, _color);
      gIdx++;
    }
    grassMesh.count = gIdx;
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    grassMesh.computeBoundingSphere();
    this.lakePropsGroup.add(grassMesh);

    // 3. Cattail Reeds with Dark Velvety Seed Heads (Clustered Organically in Shallow Cove Water)
    if (pal.hasReeds) {
      const reedCount = 160;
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
      for (let i = 0; i < reedCount; i++) {
        const cluster = i % 10;
        const side = cluster % 2 === 0 ? -1 : 1;
        const cx = side * (5.6 + hash01(cluster * 13.1) * 24);
        const cz = shorelineZ(cx) - 0.6 - hash01(cluster * 7.9) * 4.5;
        const x = cx + (hash01(i * 3.7) - 0.5) * 3.2;
        const z = cz + (hash01(i * 5.3) - 0.5) * 2.4;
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
        stalks.setMatrixAt(i, _mat);
        _color.setHex(0x5b7638).offsetHSL(0, 0, (hash01(i * 8.9) - 0.5) * 0.1);
        stalks.setColorAt(i, _color);

        if (i % 2 === 0 && headIdx < heads.count) {
          heads.setMatrixAt(headIdx++, _mat);
        }
      }
      stalks.computeBoundingSphere();
      heads.computeBoundingSphere();
      this.lakePropsGroup.add(stalks, heads);
    }

    // 4. Notched Floating Lily Pads + Pale Pink/White Blossoms (placed in sheltered calm coves)
    if (pal.hasLilyPads) {
      const padCount = 64;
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
      const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, 14);
      let fIdx = 0;

      for (let i = 0; i < padCount; i++) {
        const cluster = i % 6;
        const side = cluster % 2 === 0 ? -1 : 1;
        const cx = side * (6.8 + hash01(cluster * 19.3) * 20);
        // Sheltered near-shore coves (1.6m..7.8m offshore) where water waves stay calm & never submerge pads
        const cz = shorelineZ(cx) - 2.2 - hash01(cluster * 11.7) * 5.2;
        const x = cx + (hash01(i * 4.7) - 0.5) * 3.8;
        const z = Math.min(shorelineZ(x) - 1.1, cz + (hash01(i * 6.9) - 0.5) * 3.2);
        const s = 0.65 + hash01(i * 8.1) * 0.72;
        _v1.set(x, 0.045, z);
        _quat.setFromAxisAngle(_v2.set(0, 1, 0), hash01(i * 3.3) * 6.28);
        _scale.set(s, 1, s);
        _mat.compose(_v1, _quat, _scale);
        pads.setMatrixAt(i, _mat);

        if (i % 5 === 0 && fIdx < flowers.count) {
          _v1.set(x, 0.09, z);
          _scale.set(1, 1, 1);
          _mat.compose(_v1, _quat, _scale);
          flowers.setMatrixAt(fIdx++, _mat);
        }
      }
      pads.computeBoundingSphere();
      flowers.computeBoundingSphere();
      this.lakePropsGroup.add(pads, flowers);
    }

    // 5. Sculpted Mossy Granite Boulders with photorealistic rock albedo + Sobel normal map
    const rockCount = pal.hasRocks ? 42 : 18;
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
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (5.2 + hash01(i * 11.3) * 32);
      const z = shorelineZ(x) + 1.8 - hash01(i * 7.1) * 3.6;
      if (Math.hypot(x - -14.5, z - 11.8) < 5.0) continue;
      if (Math.hypot(x - 11.0, z - 9.2) < 4.2) continue;
      const s = 0.55 + hash01(i * 5.9) * 1.1;
      const rockY = Math.max(-0.18, shoreHeightAt(x, z) - 0.14 * s);
      _v1.set(x, rockY, z);
      _quat.setFromEuler(new THREE.Euler(hash01(i * 2.3) * 0.4, hash01(i * 3.9) * 6, hash01(i * 1.7) * 0.4));
      _scale.set(s * 1.25, s * 0.78, s);
      _mat.compose(_v1, _quat, _scale);
      rocks.setMatrixAt(rIdx++, _mat);

      // Register solid boulder collider for angler walking on shore
      if (Math.abs(x) <= 21 && z >= shorelineZ(x) - 0.5 && z <= 17) {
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
      for (let i = 0; i < iceCount; i++) {
        const x = (hash01(i * 17.1) - 0.5) * 96;
        const z = -20 - hash01(i * 13.7) * 78;
        const s = 0.65 + hash01(i * 9.3) * 1.2;
        _v1.set(x, 0.08, z);
        _quat.setFromAxisAngle(_v2.set(0, 1, 0), i * 0.8);
        _scale.set(s * 1.3, 1, s);
        _mat.compose(_v1, _quat, _scale);
        ice.setMatrixAt(i, _mat);
      }
      ice.computeBoundingSphere();
      this.lakePropsGroup.add(ice);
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

    // Dusk & Night Practical Lights (Pier Lantern + Water Reflection + Cabin Windows + Vehicle Headlights + Fireflies)
    const nightGlow = THREE.MathUtils.clamp(nightFactor + goldenFactor * 0.28, 0, 1);
    this.pierRig.setNightGlow(nightGlow);
    this.cabinRig.setNightGlow(nightGlow);
    this.waterMat.uniforms.uLanternIntensity.value = nightGlow;
    this.parkedVehicleRig?.setNightLights(nightFactor * 0.55);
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

    // Gentle wave-driven buoyancy & pitch/roll on the moored wooden rowboat
    const waveEnergy = 0.75 + this.waterMat.uniforms.uWaveAmp.value * 2.4;
    this.mooredBoat.position.y = 0.04 + Math.sin(this.elapsed * 1.45) * 0.032 * waveEnergy;
    this.mooredBoat.rotation.z = Math.sin(this.elapsed * 1.15 + 0.6) * 0.034 * waveEnergy;
    this.mooredBoat.rotation.x = Math.cos(this.elapsed * 0.95) * 0.018 * waveEnergy;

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
      this.angler.updateHumanPose(dt, this.elapsed, 0, 'idle', 0, false, 0);
      this.angler.bobberMesh.visible = false;
      this.angler.lureMesh.visible = false;
      this.angler.feederMesh.visible = false;
      this.angler.fishMesh.visible = false;
      this.fishingLine.visible = false;
      this.rippleRing.visible = false;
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
        );
        this.anglerYaw = nextOrient.yaw;
      } else {
        this.lookYawOffset -= this.input.aimDeltaX * 0.005;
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
        );
        this.anglerYaw = nextOrient.yaw;
        this.anglerPitch = nextOrient.pitch;
      }
      this.lookYawOffset = THREE.MathUtils.damp(this.lookYawOffset, 0, 8, dt);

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
        this.walkBobPhase += dt * (2.6 + THREE.MathUtils.clamp(walkSpeed / moveSpeed, 0, 1) * 5.8);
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

    this.angler.root.position.copy(this.anglerPos);
    this.angler.root.rotation.y = this.anglerYaw;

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
    let rodBend = 0.08;
    let sidePull = 0;

    if (sync.phase === 'charging') {
      rodPitch = -0.35 - sync.castPower * 0.72;
      rodBend = -sync.castPower * 0.35;
    } else if (sync.phase === 'casting') {
      this.castAnimT = Math.min(1, this.castAnimT + dt * 2.4);
      rodPitch = -1.05 + this.castAnimT * 1.1;
      rodBend = 0.15;
    } else if (sync.phase === 'waiting') {
      rodPitch = -0.22 + Math.sin(this.elapsed * 1.6) * 0.02;
      rodBend = sync.rigType === 'feeder' ? 0.18 : 0.09;
      if (this.input.reeling) {
        this.angler.reelHandle.rotation.x += dt * 11;
      }
    } else if (sync.phase === 'biting') {
      if (sync.rigType === 'feeder') {
        // Distinct feeder quiver-tip pulsing & sideways shake
        rodPitch = -0.15 + Math.sin(this.elapsed * 26) * 0.075;
        rodBend = 0.36 + Math.sin(this.elapsed * 28) * 0.22;
        sidePull = Math.sin(this.elapsed * 21) * 0.26;
      } else if (sync.rigType === 'spinning') {
        // Sharp predatory strike tug felt through rod tip while retrieving
        rodPitch = -0.06 + Math.sin(this.elapsed * 30) * 0.095;
        rodBend = 0.48 + Math.sin(this.elapsed * 32) * 0.24;
        sidePull = Math.sin(this.elapsed * 24) * 0.3;
        if (this.input.reeling) {
          this.angler.reelHandle.rotation.x += dt * 7;
        }
      } else {
        rodPitch = -0.19 + Math.sin(this.elapsed * 20) * 0.045;
        rodBend = 0.24 + Math.sin(this.elapsed * 24) * 0.12;
      }
    } else if (sync.phase === 'fighting' && sync.fight) {
      rodPitch = -0.58 + fightTensionNorm * 0.25;
      rodBend = 0.35 + fightTensionNorm * 1.15;
      sidePull = sync.fight.fishDirection * 0.85;
      if (this.input.reeling) {
        this.angler.reelHandle.rotation.x += dt * 15;
      }
    }

    // Apply snappy rod kick impulses (spinning bite strike or early false hook-set twitch)
    rodPitch += this.strikeKick * 0.24 - this.falseStrikeKick * 0.42;
    rodBend += this.strikeKick * 0.48 + this.falseStrikeKick * 0.22;
    sidePull += this.strikeKick * Math.sin(this.elapsed * 42) * 0.28;

    this.angler.rodAnchor.rotation.x = THREE.MathUtils.damp(
      this.angler.rodAnchor.rotation.x,
      rodPitch,
      12,
      dt,
    );
    this.angler.setRodBend(rodBend, sidePull);

    this.angler.root.updateMatrixWorld(true);
    this.angler.rodTipMarker.getWorldPosition(_v1);

    const activeDist =
      sync.phase === 'fighting' && sync.fight
        ? Math.max(2.2, sync.fight.distanceM * 0.85)
        : Math.max(5, sync.castDistanceM * 0.85);

    const lateralOffset =
      sync.phase === 'fighting' && sync.fight
        ? sync.fight.fishDirection * Math.min(5.5, activeDist * 0.32)
        : computeWindDriftOffset(
            this.currentWeather.windSpeedMs,
            this.currentWater.currentStrength,
            sync.rigType,
            this.elapsed,
          );

    const targetLureX = this.anglerPos.x + fwdX * activeDist + fwdZ * lateralOffset;
    const targetLureZ = this.anglerPos.z + fwdZ * activeDist - fwdX * lateralOffset;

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
        const bobDip = sync.phase === 'biting' ? bitePlunge : waveBob;
        const biteDriftX =
          sync.phase === 'biting' && sync.rigType === 'float'
            ? Math.sin(this.elapsed * 6.5) * 0.22
            : 0;
        const biteDriftZ =
          sync.phase === 'biting' && sync.rigType === 'float'
            ? Math.cos(this.elapsed * 5.2) * 0.18
            : 0;

        this.lurePos.x = THREE.MathUtils.damp(this.lurePos.x, targetLureX + biteDriftX, 6, dt);
        this.lurePos.z = THREE.MathUtils.damp(this.lurePos.z, targetLureZ + biteDriftZ, 6, dt);
        this.lurePos.y = sync.phase === 'fighting' ? 0.05 : 0.08 + bobDip;

        // Pass live bobber/fish coordinates directly into GLSL water ripple shader!
        this.waterMat.uniforms.uRippleCenter.value.set(this.lurePos.x, this.lurePos.z);
        this.waterMat.uniforms.uRippleStrength.value =
          sync.phase === 'fighting' ? 1.0 : sync.phase === 'biting' ? 0.92 : 0.32;
      }

      const activeEndMesh =
        sync.rigType === 'float'
          ? this.angler.bobberMesh
          : sync.rigType === 'spinning'
            ? this.angler.lureMesh
            : this.angler.feederMesh;
      this.angler.bobberMesh.visible = sync.rigType === 'float' && sync.phase !== 'fighting';
      this.angler.lureMesh.visible = sync.rigType === 'spinning' && sync.phase !== 'fighting';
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
      this.angler.fpHandsGroup.visible = nearEye;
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

  private updateDrivingScene(dt: number): void {
    if (!this.activeVehicle) return;
    const spec = VEHICLE_BY_ID[this.activeVehicleClass];
    const maxSpeedMs = spec.maxSpeedKmh / 3.6;

    let terrainGrip = 1.0;
    if (this.driveTerrain === 'mud' && this.activeVehicleClass === 'sedan') terrainGrip = 0.55;
    if (
      this.driveTerrain === 'swamp' &&
      this.activeVehicleClass !== 'swamp_buggy' &&
      this.activeVehicleClass !== 'hovercraft'
    ) {
      terrainGrip = 0.42;
    }

    const accelInput = this.input.throttle - this.input.brake;
    const accelForce = accelInput * (spec.acceleration * 0.72) * terrainGrip;
    const dragForce = this.driveSpeedMs * (this.activeVehicleClass === 'hovercraft' ? 0.45 : 0.75);

    this.driveSpeedMs += (accelForce - dragForce) * dt;
    this.driveSpeedMs = THREE.MathUtils.clamp(this.driveSpeedMs, -maxSpeedMs * 0.3, maxSpeedMs * terrainGrip);
    if (Math.abs(accelInput) < 0.05 && Math.abs(this.driveSpeedMs) < 0.35) {
      this.driveSpeedMs = 0;
    }

    const steerEffectiveness = Math.min(1, Math.abs(this.driveSpeedMs) / 4.5 + 0.15);
    const turnDir = this.driveSpeedMs >= -0.1 ? 1 : -1;
    this.driveHeading -= this.input.steer * spec.handling * 0.85 * steerEffectiveness * turnDir * dt;
    this.driveHeading = THREE.MathUtils.clamp(this.driveHeading, -0.78, 0.78);

    const forwardX = -Math.sin(this.driveHeading);
    const forwardZ = -Math.cos(this.driveHeading);

    if (this.activeVehicleClass === 'hovercraft') {
      const targetLat = forwardX * this.driveSpeedMs;
      this.driveLateralVel = THREE.MathUtils.damp(this.driveLateralVel, targetLat, 2.6, dt);
      this.drivePos.x += this.driveLateralVel * dt;
    } else {
      this.drivePos.x += forwardX * this.driveSpeedMs * dt;
    }
    this.drivePos.z += forwardZ * this.driveSpeedMs * dt;
    this.drivePos.x = THREE.MathUtils.clamp(this.drivePos.x, -5.6, 5.6);
    this.drivePos.z = Math.min(10, this.drivePos.z);

    const speedFrac = Math.abs(this.driveSpeedMs) / Math.max(1, maxSpeedMs);
    const bumpFreq = this.driveTerrain === 'asphalt' ? 14 : 18;
    const bumpAmp =
      this.driveTerrain === 'asphalt' ? 0.015 : this.activeVehicleClass === 'hovercraft' ? 0.045 : 0.06;
    const bounce = Math.sin(this.elapsed * bumpFreq) * bumpAmp * speedFrac;

    this.activeVehicle.root.position.set(this.drivePos.x, 0.04, this.drivePos.z);
    this.activeVehicle.root.rotation.y = Math.PI + this.driveHeading;
    this.activeVehicle.chassis.position.y = bounce + (this.activeVehicleClass === 'hovercraft' ? 0.08 : 0);
    this.activeVehicle.chassis.rotation.z = THREE.MathUtils.damp(
      this.activeVehicle.chassis.rotation.z,
      this.input.steer * 0.065 * speedFrac,
      8,
      dt,
    );
    this.activeVehicle.chassis.rotation.x = THREE.MathUtils.damp(
      this.activeVehicle.chassis.rotation.x,
      -accelInput * 0.035,
      8,
      dt,
    );

    for (const w of this.activeVehicle.wheels) {
      w.rotation.x += this.driveSpeedMs * dt * 2.2;
    }
    if (this.activeVehicle.propeller) {
      this.activeVehicle.propeller.rotation.z += (8 + speedFrac * 24) * dt;
    }
    this.activeVehicle.steeringWheel.rotation.z = THREE.MathUtils.damp(
      this.activeVehicle.steeringWheel.rotation.z,
      -this.input.steer * 0.85,
      10,
      dt,
    );
    this.activeVehicle.setBraking?.(this.input.brake > 0.1);

    this.activeVehicle.root.updateMatrixWorld(true);
    if (this.cameraMode === 'first_person') {
      _v2.copy(this.activeVehicle.cockpitCameraPos).applyMatrix4(this.activeVehicle.root.matrixWorld);
      _v3.set(
        this.drivePos.x + forwardX * 26,
        this.activeVehicle.cockpitCameraPos.y - 0.15,
        this.drivePos.z + forwardZ * 26,
      );
      this.camera.position.copy(_v2);
      this.camera.lookAt(_v3);
      this.camPosCurrent.copy(_v2);
      this.camLookCurrent.copy(_v3);
    } else {
      const chaseDist = this.activeVehicleClass === 'hovercraft' ? 8.2 : 6.4;
      const chaseHeight = this.activeVehicleClass === 'swamp_buggy' ? 3.5 : 2.55;
      _v2.set(this.drivePos.x - forwardX * chaseDist, chaseHeight, this.drivePos.z - forwardZ * chaseDist);
      _v3.set(this.drivePos.x + forwardX * 12, 1.2, this.drivePos.z + forwardZ * 12);
      const alpha = 1 - Math.exp(-8.5 * dt);
      this.camPosCurrent.lerp(_v2, alpha);
      this.camLookCurrent.lerp(_v3, alpha);
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camLookCurrent);
    }

    const distRem = Math.max(0, Math.round(this.driveTargetDistM + this.drivePos.z));
    const progress = Math.min(1, Math.max(0, -this.drivePos.z / this.driveTargetDistM));
    if (distRem <= 6 && !this.driveArrived) {
      this.driveArrived = true;
      this.driveSpeedMs = 0;
      this.callbacks.onDrivingArrived?.();
    }

    if (this.elapsed - this.lastDriveEmitTime > 0.1) {
      this.lastDriveEmitTime = this.elapsed;
      this.callbacks.onDrivingUpdate?.({
        speedKmh: Math.round(Math.abs(this.driveSpeedMs) * 3.6),
        distanceRemainingM: distRem,
        progress,
        arrived: this.driveArrived,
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

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = Math.max(0.0005, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;

    // Silent Dynamic Resolution Scaling on real GPUs (never triggered on software WebGL or Photo Mode)
    if (!this.isSoftwareGl && !this.photoMode && this.shellState === 'playing') {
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

        // Smooth continuous real-time Day-Night progression (~1 in-game hour per 45s while playing)
        if (this.shellState === 'playing' && !this.photoMode) {
          this.timeHours = (this.timeHours + fixedDt / 45.0) % 24.0;
          if (this.elapsed - this.lastTimeEmitSec >= 1.2) {
            this.lastTimeEmitSec = this.elapsed;
            this.callbacks.onTimeUpdate?.(this.timeHours, hourToTimeOfDay(this.timeHours));
          }
        }

        if (this.sceneMode === 'fishing') {
          this.updateFishingScene(fixedDt);
          this.updateAmbientWildlife(fixedDt);
          this.updateSplashParticles(fixedDt);
          this.updateAmbientRings(fixedDt);
        } else {
          this.updateDrivingScene(fixedDt);
        }
        this.updateWeatherParticles(fixedDt);
      });

      // Keep atmosphere lighting, adaptive AgX exposure & snapped shadow frustum synced once per render frame
      if (clampedDt > 0) {
        this.updateDynamicAtmosphere();
      }
    }

    this.skyMesh.position.copy(this.camera.position);
    if (this.composer && !this.isSoftwareGl) {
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

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.trunkGeo.dispose();
    this.pineCanopyGeo.dispose();
    this.birchCanopyGeo.dispose();
    this.bushGeo.dispose();
    this.grassTuftGeo.dispose();
    this.boulderGeo.dispose();
    this.ambientRingGeo.dispose();
    for (const slot of this.ambientRings) {
      (slot.mesh.material as THREE.Material).dispose();
    }
    this.splashPoints.geometry.dispose();
    (this.splashPoints.material as THREE.Material).dispose();
    this.envMapTex?.dispose();
    this.composer?.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
