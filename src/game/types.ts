export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherCondition = 'clear' | 'partly_cloudy' | 'overcast' | 'rain' | 'storm' | 'fog';
export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';

export type RigType = 'float' | 'feeder' | 'spinning' | 'ice';
export type SpinningRetrieveStyle = 'steady' | 'jig' | 'twitch';
export type FishTraitTag =
  | 'peaceful'
  | 'predator'
  | 'bottom'
  | 'surface_mid'
  | 'fast_current'
  | 'wary'
  | 'trophy_heavy';

export interface ItemFishSpecialization {
  tags: FishTraitTag[];
  targetSummary: string;
  preferredSpeciesIds?: string[];
  preferredLayers?: Array<'surface' | 'mid' | 'bottom'>;
  preferredCurrents?: Array<'still' | 'moderate' | 'fast'>;
  predatorAffinity?: 'predator' | 'peaceful';
  stealthBonus?: number; // 0..0.35 reduction to effective line visibility
  heavyFishBonus?: number; // 0..0.28 shock/overload damping for big fish
}

export type VehicleClass = 'sedan' | 'offroad' | 'swamp_buggy' | 'hovercraft';
export type TerrainType = 'asphalt' | 'dirt' | 'mud' | 'swamp' | 'ice_water';

export type GraphicsQuality = 'eco' | 'balanced' | 'high';
export type BobberAmpuleMode = 'off' | 'auto' | 'on';
export type CameraMode = 'first_person' | 'third_person';
export type SceneMode = 'home' | 'fishing' | 'driving' | 'spearfishing';
export type AppShellState = 'title' | 'playing' | 'paused';

export type FishingPhase =
  | 'idle'
  | 'charging'
  | 'casting'
  | 'waiting'
  | 'biting'
  | 'fighting';

export type FishBodyShape =
  | 'deep'        // карась, лещ, сазан, линь
  | 'fusiform'    // плотва, язь, голавль, елец, жерех, сиг, нельма
  | 'elongated'   // щука, судак, таймень, ленок, форель, голец, хариус
  | 'perch'       // окунь
  | 'catfish'     // сом, налим
  | 'sturgeon';   // осётр, белуга

export type FishBehaviorStyle =
  | 'acrobat_jumper'   // щука, форель, жерех, таймень, голец — свечки и быстрые боковые рывки
  | 'bottom_tank'      // сом, налим, осётр, сазан — тяжёлое давление ко дну
  | 'cautious_nibbler' // карась, лещ, линь, плотва — осторожные подъёмы и уход в камыш
  | 'jerky_striker';   // окунь, судак, голавль, язь, хариус — резкие короткие толчки и тряска головой

export type UniqueFishBehavior =
  | 'suction_anchor'   // речная минога — присасывается к камням на струе
  | 'phantom_sprinter' // вырезуб — сверхбыстрые броски по течению со сменой курса
  | 'boulder_acrobat'  // рубиновый ленок — серии свечек над водой подряд
  | 'current_glider'   // муксун — подставляет бок течению, экономя силы
  | 'surface_skitter'; // царская шемая — глиссирование у поверхности с частой тряской

export interface FishSpecies {
  id: string;
  name: string;
  latinName: string;
  family: string;
  description: string;
  habitatNote: string;
  // Realistic ichthyological parameters
  minWeightKg: number;
  avgWeightKg: number;
  trophyWeightKg: number;
  maxWeightKg: number;
  // Allometry: lengthCm = lengthCoeff * (weightKg ^ lengthExp)
  lengthCoeff: number;
  lengthExp: number;
  // Ecological preferences (ichthyology handbook model)
  preferredSeasons: Season[];
  preferredWeather: WeatherCondition[];
  preferredTime: TimeOfDay[];
  optimalPressureMin: number; // mmHg
  optimalPressureMax: number; // mmHg
  optimalWaterTempMin: number; // °C water temperature
  optimalWaterTempMax: number; // °C water temperature
  preferredCurrent: 'still' | 'moderate' | 'fast';
  feedingLayer: 'surface' | 'mid' | 'bottom';
  wariness: number; // 0.15 (bold) .. 0.95 (very cautious, demands stealth line)
  groundbaitAffinity: number; // 0.0 (predator ignores) .. 1.4 (strong schooling response)
  predator: boolean;
  preferredRigs: RigType[];
  preferredBaits: string[];
  minDepthM: number;
  maxDepthM: number;
  // Gameplay & economy
  basePricePerKg: number;
  baseXp: number;
  fightPower: number; // 0.3 to 1.8
  staminaBase: number; // 30 to 260
  isRareSpecial?: boolean; // Exclusive ultra-rare high-value fish for a specific water body
  rarityWeight?: number; // Selection weight multiplier (e.g. 0.045..0.075)
  exclusiveWaterId?: string;
  uniqueBehavior?: UniqueFishBehavior;
  behaviorDescription?: string;
  // Visual anatomy for realistic SVG & 3D mesh
  bodyShape: FishBodyShape;
  backColor: string;
  flankColor: string;
  bellyColor: string;
  finColor: string;
  pattern: 'scales' | 'stripes' | 'spots' | 'marbled' | 'plates' | 'plain';
  hasAdiposeFin?: boolean;
  hasBarbels?: boolean;
}

export type ArtifactRarity = 'common' | 'uncommon' | 'rare' | 'relic';

export type ArtifactIconType =
  | 'anchor'
  | 'lure'
  | 'coin'
  | 'bottle'
  | 'pipe'
  | 'compass'
  | 'horseshoe'
  | 'watch'
  | 'samovar'
  | 'pendant'
  | 'spearhead'
  | 'goblet'
  | 'ivory'
  | 'astrolabe';

export interface ArtifactSpec {
  id: string;
  name: string;
  era: string;
  rarity: ArtifactRarity;
  description: string;
  baseValue: number;
  weightKg: number;
  xpReward: number;
  waterIds?: string[]; // If omitted, can be found in any water body
  iconType: ArtifactIconType;
  accentColor: string;
}

export interface CaughtArtifact {
  uid: string;
  artifactId: string;
  name: string;
  era: string;
  rarity: ArtifactRarity;
  weightKg: number;
  marketPrice: number;
  xpEarned: number;
  waterId: string;
  waterName: string;
  foundAt: string;
  isFirstDiscovery: boolean;
}

export interface WaterBiomePalette {
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  waterDeep: number;
  waterShallow: number;
  shoreTint: number;
  treeType: 'mixed' | 'pine' | 'birch' | 'swamp' | 'rocky_pine' | 'arctic';
  hasReeds: boolean;
  hasRocks: boolean;
  hasIceFloes: boolean;
  hasLilyPads: boolean;
}

export type WaterShapeType =
  | 'pond_coves'
  | 'river_bend'
  | 'peat_bays'
  | 'reservoir_arms'
  | 'river_wide'
  | 'swamp_lagoon'
  | 'rocky_cove'
  | 'taiga_rapids'
  | 'delta_mouth'
  | 'fjord_inlet';

export interface WaterBody {
  id: string;
  order: number;
  name: string;
  region: string;
  featureTitle: string;
  featureDescription: string;
  unlockLevel: number;
  unlockCost: number;
  requiredVehicle: VehicleClass;
  travelDistanceM: number;
  roadTerrain: TerrainType;
  maxDepthM: number;
  currentStrength: number; // 0 = still, 1 = rapid
  shapeType?: WaterShapeType;
  speciesIds: string[];
  rareSpeciesId: string; // Ultra-rare valuable fish exclusive to this water body
  // Mechanical bonus from this water's unique feature
  featureRigBonus?: RigType;
  featurePredatorBoost?: number;
  featureTrophyBoost?: number;
  featureMorningBoost?: number;
  iceFishing?: {
    enabled: boolean;
    iceThicknessCm: number;
    alwaysFrozen?: boolean;
    description: string;
  };
  palette: WaterBiomePalette;
}

export interface RodItem {
  id: string;
  name: string;
  rigType: RigType;
  maxLoadKg: number;
  castRangeM: number;
  sensitivity: number; // 0.5 - 1.5
  price: number;
  description: string;
  specialization?: ItemFishSpecialization;
  questOnly?: boolean;
}

export interface ReelItem {
  id: string;
  name: string;
  dragPowerKg: number;
  retrieveSpeed: number; // 0.8 - 2.2
  price: number;
  description: string;
  specialization?: ItemFishSpecialization;
}

export interface LineItem {
  id: string;
  name: string;
  strengthKg: number;
  visibility: number; // 0.1 (stealth fluorocarbon) - 0.5 (thick braid)
  price: number;
  description: string;
  specialization?: ItemFishSpecialization;
}

export interface FloatItem {
  id: string;
  name: string;
  sensitivity: number; // 0.8..1.35 higher notices lighter bites
  windStability: number; // 0.8..1.35
  price: number;
  description: string;
}

export interface BaitItem {
  id: string;
  name: string;
  rigTypes: RigType[];
  isLure: boolean; // lures don't consume per cast
  isLiveBait?: boolean; // live baitfish for winter tip-ups (жерлицы)
  price: number;
  packSize: number;
  description: string;
  specialization?: ItemFishSpecialization;
}

export interface KeepnetItem {
  id: string;
  name: string;
  maxWeightKg: number;
  maxFishCount?: number;
  price: number;
  description: string;
}

export interface LandingNetItem {
  id: string;
  name: string;
  reachM: number; // Distance from shore/pier where fish can be netted
  maxSafeWeightKg: number; // Big fish safety bonus
  price: number;
  description: string;
}

export interface EchoSounderItem {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
  maxDepthM: number;
  scanRangeM: number;
  price: number;
  showRelief: boolean;
  showFishDots: boolean;
  showFishArcs: boolean;
  showDeepPits: boolean;
  showThermocline: boolean;
  showSpeciesHint: boolean;
  showSideScan?: boolean;
  acousticPing?: boolean;
  description: string;
}

export interface WaterDeepPit {
  id: string;
  waterId: string;
  name: string;
  x: number;
  z: number;
  radiusM: number;
  depthBoostM: number;
  catfishBonus: number;
}

export type SpearfishingGearSlot = 'gun' | 'wetsuit' | 'mask_fins' | 'flashlight';

export interface SpearfishingGearItem {
  id: string;
  name: string;
  slot: SpearfishingGearSlot;
  price: number;
  unlockLevel?: number;
  description: string;
  statsSummary: string;
  oxygenBonusPct?: number; // extra breath time / slower O2 drain %
  swimSpeedMult?: number; // underwater swim speed multiplier bonus (e.g. 0.25 => +25%)
  visibilityBoost?: number; // fog distance boost under water (e.g. 0.75 => +75%)
  harpoonSpeedMult?: number; // harpoon velocity bonus
  harpoonHitRadius?: number; // effective hit radius bonus in meters
}

export interface EquippedSpearfishingGear {
  gunId?: string;
  wetsuitId?: string;
  maskFinsId?: string;
  flashlightId?: string;
}

export type IceGearSlot = 'auger' | 'suit' | 'tent' | 'tipup';

export interface IceGearItem {
  id: string;
  name: string;
  slot: IceGearSlot;
  price: number;
  description: string;
  statsSummary: string;
  maxIceThicknessCm?: number; // max ice thickness this auger can drill through
  drillSpeedMult?: number; // drilling speed multiplier
  warmthProtection?: number; // 0..0.85 reduction in cold drain
  warmthRegenBonus?: number; // warmth recovery per second inside tent
  tipUpCount?: number; // max simultaneously armed tip-ups (жерлицы)
  tipUpBiteSpeedPct?: number; // % faster predator strike on tip-up
}

export interface EquippedIceGear {
  augerId?: string;
  suitId?: string;
  tentId?: string;
  tipUpId?: string;
}

export interface IceHoleState {
  id: string;
  x: number;
  z: number;
  depthCm: number;
  maxDepthCm: number;
  completed: boolean;
}

export interface ActiveTipUp {
  id: string;
  holeId: string;
  x: number;
  z: number;
  liveBaitId: string;
  status: 'armed' | 'flag_up';
  biteTimerSec: number;
  hookedSpeciesId?: string;
  hookedWeightKg?: number;
  hookedLengthCm?: number;
  hookedTrophyRank?: 'common' | 'large' | 'trophy' | 'legendary';
}

export type AugerDiameterMm = 100 | 130 | 150 | 180;

export interface ActiveNodderRod {
  id: string;
  holeId: string;
  status: 'watching' | 'nibble' | 'bite_lift' | 'bite_dip';
  deflection: number; // -1 (deep dip) .. +1 (sharp lift)
  biteTimerSec: number;
  hookWindowSec: number;
  hookedSpeciesId?: string;
  hookedWeightKg?: number;
  hookedLengthCm?: number;
  hookedTrophyRank?: 'common' | 'large' | 'trophy' | 'legendary';
}

export interface VehicleSpec {
  id: VehicleClass;
  name: string;
  subtitle: string;
  price: number;
  maxSpeedKmh: number;
  acceleration: number;
  handling: number;
  allowedTerrains: TerrainType[];
  description: string;
  bodyColor: number;
  accentColor: number;
}

export interface GroundbaitIngredient {
  id: string;
  name: string;
  category: 'base' | 'aroma' | 'additive';
  cost: number;
  attractPower: number;
  marketAppeal: number;
  targetNote: string;
}

export interface GroundbaitBatch {
  id: string;
  name: string;
  baseId: string;
  aromaId: string;
  additiveId: string;
  quality: number; // 1 - 100
  attractBonus: number; // 0.15 - 0.85
  marketValue: number;
  portions: number;
}

export type WindDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface WeatherState {
  season: Season;
  condition: WeatherCondition;
  timeOfDay: TimeOfDay;
  timeHours?: number; // 0.0..24.0 continuous solar clock
  temperatureC: number;
  waterTempC: number;
  pressureMmHg: number;
  pressureTrend: 'rising' | 'steady' | 'falling';
  pressureDeltaMmHg?: number; // barometric jump vs previous weather shift
  windSpeedMs: number;
  windDirection?: WindDirection;
  dayNumber: number;
}

export interface CaughtFish {
  uid: string;
  speciesId: string;
  speciesName: string;
  weightKg: number;
  lengthCm: number;
  waterId: string;
  waterName: string;
  spotLabel?: string;
  depthM?: number;
  caughtAt: string;
  caughtDateIso?: string;
  trophyRank: 'common' | 'large' | 'trophy' | 'legendary';
  marketPrice: number;
  xpEarned: number;
  isNewRecord: boolean;
}

export interface DiaryCatchEntry {
  uid: string;
  weightKg: number;
  lengthCm: number;
  waterName: string;
  spotLabel?: string;
  depthM?: number;
  caughtAt: string;
  caughtDateIso?: string;
  trophyRank: 'common' | 'large' | 'trophy' | 'legendary';
}

export interface DiaryRecord {
  speciesId: string;
  caughtCount: number;
  maxWeightKg: number;
  maxLengthCm: number;
  bestWaterName: string;
  bestSpotLabel?: string;
  bestDepthM?: number;
  bestCaughtAt: string;
  bestDateIso?: string;
  bestTrophyRank: 'common' | 'large' | 'trophy' | 'legendary';
  topCatches?: DiaryCatchEntry[];
}

export interface JobSpec {
  id: string;
  title: string;
  employer: string;
  description: string;
  payRubles: number;
  xpReward: number;
  requiredVehicle: VehicleClass;
  terrain: TerrainType;
  distanceM: number;
  durationSec: number;
}

export interface ActiveFightState {
  speciesId: string;
  speciesName: string;
  artifactId?: string; // Present when reeling in a heavy sunken artifact instead of a fish
  weightKg: number;
  lengthCm: number;
  trophyRank: 'common' | 'large' | 'trophy' | 'legendary';
  distanceM: number;
  initialDistanceM: number;
  fishStamina: number;
  maxStamina: number;
  lineTension: number; // 0..100
  dragSetting: number; // 0.2..1.0
  fishRunTimer: number;
  fishRunning: boolean;
  fishDirection: number; // -1..1 lateral pull
  slackTimer: number;
  overTensionTimer: number;
  behaviorStyle?: FishBehaviorStyle;
  isJumping?: boolean;
  behaviorHint?: string;
  requiresLandingNet?: boolean;
  needsLandingNetNow?: boolean;
  nettingRiskTimer?: number;
  overloadWarning?: 'near_limit' | 'overloaded';
  weakestGearLabel?: string;
  overloadRatio?: number;
  status: 'active' | 'landed' | 'snapped' | 'escaped';
}

export interface ActiveGroundbaitEffect {
  name: string;
  bonus: number;
  remainingCasts: number;
}

export interface EquippedSetup {
  rodId: string;
  reelId: string;
  lineId: string;
  baitId: string;
  floatId?: string;
  keepnetId?: string;
  landingNetId?: string;
}

export type DeliveryStage = 'to_pickup' | 'loading' | 'to_dropoff' | 'unloading' | 'completed';

export interface DeliveryJobState {
  jobId: string;
  title: string;
  stage: DeliveryStage;
  progress: number; // 0..1 while loading/unloading
  cargoName: string;
  cargoWeightKg: number;
  payRubles: number;
  xpReward: number;
}

export interface DrivingDestination {
  type: 'water' | 'shop' | 'market' | 'work' | 'craft';
  id: string;
  title: string;
  subtitle: string;
  distanceM: number;
  terrain: TerrainType;
  requiredVehicle: VehicleClass;
  jobId?: string;
}

export interface VehicleDamageState {
  bodyIntegrity: number; // 0..100
  flatTires: [boolean, boolean, boolean, boolean]; // [FL, FR, RL, RR]
  detachedBumper: boolean;
  detachedMirror: boolean;
  hoodDented: boolean;
}

export type QuestTier = 'easy' | 'medium' | 'hard' | 'legendary_chain' | 'monthly_mega';

export type QuestCadence = 'daily' | 'weekly' | 'monthly' | 'permanent';

export type QuestObjectiveType =
  | 'catch_count'
  | 'catch_weight_kg'
  | 'catch_species'
  | 'catch_trophy_or_rare'
  | 'cross_water_catch';

export interface QuestRewardSpec {
  money?: number;
  xp?: number;
  rodId?: string;
  reelId?: string;
  lineId?: string;
  keepnetId?: string;
  landingNetId?: string;
  iceGearId?: string;
  spearfishingGearId?: string;
  echoSounderId?: string;
  baits?: Record<string, number>;
  label?: string;
}

export interface FishingQuestSpec {
  id: string;
  waterId: string | 'multi';
  tier: QuestTier;
  cadence?: QuestCadence;
  title: string;
  description: string;
  objectiveType: QuestObjectiveType;
  targetCount?: number;
  targetWeightKg?: number;
  targetSpeciesId?: string;
  requiredWaterIds?: string[];
  requirePredator?: boolean;
  requireTrophyOrRare?: boolean;
  minSingleWeightKg?: number;
  reward: QuestRewardSpec;
}

export interface QuestProgressState {
  currentCount: number;
  currentWeightKg: number;
  completedWaterIds?: string[];
  completed: boolean;
  claimed: boolean;
  periodKey?: string;
}

export interface QuestRotationKeys {
  daily: string;
  weekly: string;
  monthly: string;
  dailyCycle?: number;
  dailyRefreshAtMs?: number;
}

export type NpcMood = 'friendly' | 'grumpy' | 'secretive';

export interface NpcProfile {
  id: string;
  waterId: string;
  slotIndex: number;
  name: string;
  title: string;
  mood: NpcMood;
  bribeCostRubles: number;
  jacketColor: number;
  capColor: number;
  favoriteSpeciesId: string;
  favoriteBaitId: string;
  rumorWaterId: string;
}

export interface NpcSecretTip {
  id: string;
  npcName: string;
  waterId: string;
  waterName: string;
  speciesId: string;
  speciesName: string;
  recommendedBaitIds: string[];
  recommendedBaitNames: string[];
  bestTimeLabel: string;
  depthHint: string;
  unlockedAtDay: number;
  paidRubles: number;
}

export interface CrayfishTrapItem {
  id: string;
  name: string;
  maxTraps: number;
  speedMult: number; // catch speed multiplier
  weightBonus: number; // 0..0.35 bonus to average/trophy crayfish weight
  trophyChanceBonus: number; // 0..0.30
  price: number;
  description: string;
  statsSummary: string;
}

export interface CrayfishBaitItem {
  id: string;
  name: string;
  attractMult: number; // 1.0..1.75
  trophyBonus: number; // 0..0.25
  price: number;
  packSize: number;
  description: string;
}

export interface ActiveCrayfishTrap {
  id: string;
  trapItemId: string;
  baitId: string;
  waterId: string;
  x: number;
  z: number;
  status: 'soaking' | 'ready';
  timerSec: number;
  totalSec: number;
}

export interface CaughtCrayfish {
  uid: string;
  speciesName: string;
  variant: 'narrow' | 'broad' | 'trophy_volga' | 'blue_pearl';
  weightKg: number;
  lengthCm: number;
  count: number;
  waterId: string;
  waterName: string;
  caughtAt: string;
  marketPrice: number;
}

export interface PlayerSaveState {
  money: number;
  xp: number;
  level: number;
  currentWaterId: string;
  unlockedWaterIds: string[];
  ownedRodIds: string[];
  ownedReelIds: string[];
  ownedLineIds: string[];
  ownedFloatIds?: string[];
  ownedKeepnetIds?: string[];
  ownedLandingNetIds?: string[];
  ownedVehicleIds: VehicleClass[];
  selectedVehicleId: VehicleClass;
  vehicleDamage?: Partial<Record<VehicleClass, VehicleDamageState>>;
  baitInventory: Record<string, number>;
  ingredientInventory: Record<string, number>;
  groundbaitBatches: GroundbaitBatch[];
  activeGroundbait: ActiveGroundbaitEffect | null;
  equipped: EquippedSetup;
  keepnet: CaughtFish[];
  artifacts: CaughtArtifact[];
  foundArtifactIds: string[];
  diary: Record<string, DiaryRecord>;
  weather: WeatherState;
  totalFishCaught: number;
  totalMoneyEarned: number;
  shiftsCompleted: number;
  cameraMode: CameraMode;
  hardcoreMode: boolean;
  touchSensitivity: number;
  soundMuted?: boolean;
  graphicsQuality?: GraphicsQuality;
  spearfishingGearOwned?: boolean;
  ownedSpearfishingGearIds?: string[];
  equippedSpearfishingGear?: EquippedSpearfishingGear;
  ownedIceGearIds?: string[];
  equippedIceGear?: EquippedIceGear;
  ownedCrayfishTrapIds?: string[];
  equippedCrayfishTrapId?: string;
  crayfishBaitInventory?: Record<string, number>;
  crayfishCatch?: CaughtCrayfish[];
  rentedBoatWaterIds?: string[];
  boatRentalExpiresDay?: Record<string, number>;
  questProgress?: Record<string, QuestProgressState>;
  questRotationKeys?: QuestRotationKeys;
  npcTips?: Record<string, NpcSecretTip>;
  npcBribedIds?: string[];
  ownedEchoSounderIds?: string[];
  equippedEchoSounderId?: string;
  anglerVoiceEnabled?: boolean;
  bobberAmpuleMode?: BobberAmpuleMode;
  claimedAchievementIds?: string[];
  totalCrayfishCaught?: number;
  tournamentState?: TournamentSaveState;
  updateSchemaVersion?: number;
}

export interface TournamentSaveState {
  weekKey: string;
  totalWeightKg: number;
  bestWeightKg: number;
  predatorWeightKg: number;
  rareScore: number;
  fishCount: number;
  caughtSpeciesIds: string[];
  claimedMoneyRubles: number;
  claimedXp: number;
  claimedBestRank?: number;
}
