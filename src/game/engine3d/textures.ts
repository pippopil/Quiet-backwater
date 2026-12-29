import * as THREE from 'three';
import type { TerrainType } from '../types';

const GRASS_TEX_URL = '/src/assets/images/pbr_forest_meadow_ground_1797104263142.webp';
const WOOD_TEX_URL = '/src/assets/images/pbr_weathered_timber_planks_1797104265845.webp';
const ASPHALT_TEX_URL = '/src/assets/images/pbr_country_asphalt_road_1797104262836.webp';
const MOUNTAIN_TEX_URL = '/src/assets/images/pbr_alpine_mountain_rock_1797104265300.webp';
const SPRUCE_TEX_URL = '/src/assets/images/real_spruce_tree_1797108948999.webp';
const BIRCH_TEX_URL = '/src/assets/images/real_birch_tree_1797108949881.webp';
const SHRUB_TEX_URL = '/src/assets/images/real_wild_shrub_1797108974364.webp';
const FABRIC_TEX_URL = '/src/assets/images/pbr_outdoor_canvas_fabric_1797108956042.webp';
const PINE_BARK_TEX_URL = '/src/assets/images/pbr_pine_bark_real_1797110409677.webp';
const ROOF_SHINGLES_TEX_URL = '/src/assets/images/pbr_cabin_roof_shingles_1797110408941.webp';

export interface TextureBundle {
  grassMap: THREE.Texture;
  grassNormal: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  woodMap: THREE.Texture;
  woodNormal: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  mountainMap: THREE.Texture;
  mountainNormal: THREE.CanvasTexture;
  roadNormal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  pineBarkMap: THREE.Texture;
  pineBarkNormal: THREE.CanvasTexture;
  birchBarkMap: THREE.CanvasTexture;
  pineBranchMap: THREE.CanvasTexture;
  pineBoughSprayMap: THREE.CanvasTexture;
  birchLeafMap: THREE.CanvasTexture;
  birchTwigClusterMap: THREE.CanvasTexture;
  shrubLeafMap: THREE.CanvasTexture;
  grassClusterMap: THREE.CanvasTexture;
  lilyPadMap: THREE.CanvasTexture;
  rockMap: THREE.Texture;
  rockNormal: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  roofMap: THREE.Texture;
  roofNormal: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  fabricMap: THREE.Texture;
  fabricNormal: THREE.CanvasTexture;
  galvanizedMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  tireTreadNormal: THREE.CanvasTexture;
  vehicleGrilleMap: THREE.CanvasTexture;
  vehicleGrilleNormal: THREE.CanvasTexture;
  headlightLensMap: THREE.CanvasTexture;
  taillightLensMap: THREE.CanvasTexture;
  licensePlateMap: THREE.CanvasTexture;
  dashboardClusterMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  glowOrbMap: THREE.CanvasTexture;
  mistPuffMap: THREE.CanvasTexture;
  roadMaps: Record<TerrainType, THREE.CanvasTexture>;
  dispose: () => void;
}

function createSeededRand(initialSeed: number): () => number {
  let seed = initialSeed;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Computes a real GPU tangent-space normal map from any loaded HTMLImageElement
 * using a periodic Sobel gradient filter on perceived luminance.
 */
function bakeNormalMapFromImage(
  img: CanvasImageSource,
  targetCanvas: HTMLCanvasElement,
  strength: number,
  targetTex: THREE.CanvasTexture,
): void {
  const size = targetCanvas.width;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = size;
  srcCanvas.height = size;
  const sctx = srcCanvas.getContext('2d');
  const dctx = targetCanvas.getContext('2d');
  if (!sctx || !dctx) return;

  sctx.drawImage(img, 0, 0, size, size);
  const srcData = sctx.getImageData(0, 0, size, size).data;
  const lum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    lum[i] = (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
  }

  const out = dctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const tl = lum[ym * size + xm];
      const tc = lum[ym * size + x];
      const tr = lum[ym * size + xp];
      const ml = lum[y * size + xm];
      const mr = lum[y * size + xp];
      const bl = lum[yp * size + xm];
      const bc = lum[yp * size + x];
      const br = lum[yp * size + xp];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;

      const idx = (y * size + x) * 4;
      out.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out.data[idx + 3] = 255;
    }
  }
  dctx.putImageData(out, 0, 0);
  targetTex.needsUpdate = true;
}

function makePlaceholderNormalTexture(size = 256, repeatX = 1, repeatY = 1): {
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return { canvas, tex };
}

/**
 * Loads a real botanical photograph isolated on pure white (#FFFFFF) and converts it into a
 * razor-clean, halo-free RGBA alpha-cutout texture with color defringing & foliage-bleed padding
 * so mipmaps never produce white edges against the sky!
 */
function upgradeTextureWithWhiteKeyedPhoto(
  url: string,
  targetTex: THREE.CanvasTexture,
  defringeFillRgb: [number, number, number] = [34, 58, 26],
): void {
  const img = new Image();
  img.onload = () => {
    const canvas = targetTex.image as HTMLCanvasElement;
    if (!canvas || !canvas.getContext) return;
    const size = canvas.width;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const frame = ctx.getImageData(0, 0, size, size);
    const d = frame.data;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const minC = Math.min(r, g, b) / 255;
      const maxC = Math.max(r, g, b) / 255;
      const chroma = maxC - minC;

      // Pure white background has high min channel & near-zero chroma
      const whiteMetric = minC - chroma * 1.25;
      let alpha = 1;
      if (whiteMetric >= 0.90) {
        alpha = 0;
      } else if (whiteMetric > 0.72) {
        const t = (whiteMetric - 0.72) / (0.90 - 0.72);
        alpha = 1 - t * t * (3 - 2 * t);
      }

      if (alpha <= 0.06) {
        // Fill fully transparent pixels with dark foliage green so mipmap interpolation never halos white!
        d[i] = defringeFillRgb[0];
        d[i + 1] = defringeFillRgb[1];
        d[i + 2] = defringeFillRgb[2];
        d[i + 3] = 0;
      } else if (alpha < 0.97) {
        // Un-premultiply anti-aliased edge against white studio background
        const invA = 1 / Math.max(0.28, alpha);
        const bg = (1 - alpha) * 255;
        d[i] = Math.max(0, Math.min(255, Math.round((r - bg) * invA)));
        d[i + 1] = Math.max(0, Math.min(255, Math.round((g - bg) * invA)));
        d[i + 2] = Math.max(0, Math.min(255, Math.round((b - bg) * invA)));
        d[i + 3] = Math.round(alpha * 255);
      } else {
        d[i + 3] = 255;
      }
    }

    ctx.putImageData(frame, 0, 0);
    targetTex.needsUpdate = true;
  };
  img.src = url;
}

/**
 * Generates realistic weathered galvanized zinc sheet metal texture (spangle crystals + subtle water stains)
 * for fishing buckets, tackle hardware, and metal dock accents.
 */
function makeGalvanizedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(6123);

  ctx.fillStyle = '#8b9396';
  ctx.fillRect(0, 0, size, size);

  // Crystallized galvanized zinc spangle facets
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 18;
    const v = 114 + Math.floor(rand() * 58);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 6},0.46)`;
    ctx.beginPath();
    const sides = 4 + Math.floor(rand() * 3);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + rand() * 0.4;
      const rad = r * (0.65 + rand() * 0.45);
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Subtle horizontal brushed lathe marks & outdoor patina streaks
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(220,230,235,0.12)' : 'rgba(42,48,50,0.16)';
    ctx.fillRect(0, rand() * size, size, 1 + rand() * 2);
  }
  const bottomPatina = ctx.createLinearGradient(0, size * 0.65, 0, size);
  bottomPatina.addColorStop(0, 'rgba(65, 58, 44, 0)');
  bottomPatina.addColorStop(1, 'rgba(58, 50, 38, 0.36)');
  ctx.fillStyle = bottomPatina;
  ctx.fillRect(0, size * 0.65, size, size * 0.35);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates realistic vulcanized rubber tire tread texture + baked Sobel normal map
 * (circumferential rain grooves, shoulder lugs, and fine rubber grain).
 */
function makeTireTreadTextures(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(8801);

  ctx.fillStyle = '#151718';
  ctx.fillRect(0, 0, size, size);

  // Micro rubber grain
  for (let i = 0; i < 1800; i++) {
    const v = 18 + Math.floor(rand() * 20);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  // Deep circumferential water channels (Y = cylinder axis, X = circumference)
  ctx.fillStyle = '#090a0b';
  [54, 108, 148, 202].forEach((gy) => {
    ctx.fillRect(0, gy - 4, size, 8);
  });

  // Angled shoulder tread blocks + herringbone center ribs
  const step = 32;
  for (let x = 0; x < size; x += step) {
    // Outer left & right shoulder lugs
    ctx.fillStyle = '#242729';
    ctx.fillRect(x + 3, 6, step - 7, 42);
    ctx.fillRect(x + 3, size - 48, step - 7, 42);
    ctx.fillStyle = '#0a0b0c';
    ctx.fillRect(x + step - 4, 0, 5, 52);
    ctx.fillRect(x + step - 4, size - 52, 5, 52);

    // Center angled sipes
    ctx.strokeStyle = '#08090a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 2, 60);
    ctx.lineTo(x + 16, 104);
    ctx.moveTo(x + 16, 152);
    ctx.lineTo(x + 2, 196);
    ctx.stroke();

    ctx.fillStyle = '#212426';
    ctx.fillRect(x + 4, 116, step - 9, 24);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 1);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const normal = new THREE.CanvasTexture(normCanvas);
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(4, 1);
  bakeNormalMapFromImage(canvas, normCanvas, 3.8, normal);

  return { map, normal };
}

/**
 * Generates dark perforated honeycomb / slatted automotive radiator grille map + Sobel normal map.
 */
function makeVehicleGrilleTextures(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b0d0e';
  ctx.fillRect(0, 0, w, h);

  // Horizontal brushed metallic ribs + vertical mesh backing
  for (let x = 0; x < w; x += 12) {
    ctx.fillStyle = '#262b2e';
    ctx.fillRect(x, 0, 3, h);
  }
  for (let y = 6; y < h; y += 16) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 6);
    grad.addColorStop(0, '#4f565b');
    grad.addColorStop(0.5, '#2b3033');
    grad.addColorStop(1, '#121517');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, w, 6);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const normal = new THREE.CanvasTexture(normCanvas);
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;
  bakeNormalMapFromImage(canvas, normCanvas, 3.4, normal);

  return { map, normal };
}

/**
 * Generates realistic fluted glass & parabolic chrome reflector texture for automotive headlights.
 */
function makeHeadlightLensTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const rad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
  rad.addColorStop(0, '#fffef2');
  rad.addColorStop(0.28, '#f0f2ea');
  rad.addColorStop(0.68, '#b8c3ca');
  rad.addColorStop(0.92, '#7d8890');
  rad.addColorStop(1, '#32383d');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Concentric fresnel rings
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 2;
  for (let r = 24; r <= 112; r += 18) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Vertical glass lens fluting ribs
  for (let x = 8; x < size; x += 12) {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = 'rgba(30,40,48,0.16)';
    ctx.fillRect(x + 4, 0, 2, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates segmented multi-chamber taillight lens (ruby brake/tail, amber turn, white reverse).
 */
function makeTaillightLensTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141517';
  ctx.fillRect(0, 0, w, h);

  // Upper ruby-red tail/brake chamber
  const redGrad = ctx.createLinearGradient(0, 6, 0, 68);
  redGrad.addColorStop(0, '#c81d18');
  redGrad.addColorStop(0.5, '#ef3428');
  redGrad.addColorStop(1, '#8c110e');
  ctx.fillStyle = redGrad;
  ctx.fillRect(6, 6, w - 12, 60);

  // Lower-left amber turn signal chamber
  const ambGrad = ctx.createLinearGradient(0, 72, 0, 122);
  ambGrad.addColorStop(0, '#f2991b');
  ambGrad.addColorStop(1, '#b86209');
  ctx.fillStyle = ambGrad;
  ctx.fillRect(6, 72, 118, 50);

  // Lower-right white reverse lamp chamber
  ctx.fillStyle = '#dde4e8';
  ctx.fillRect(130, 72, 120, 50);

  // Prismatic micro-grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  for (let x = 12; x < w - 6; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, h - 6);
    ctx.stroke();
  }
  for (let y = 16; y < h - 6; y += 14) {
    ctx.beginPath();
    ctx.moveTo(6, y);
    ctx.lineTo(w - 6, y);
    ctx.stroke();
  }

  // Crisp black chamber divider
  ctx.fillStyle = '#141517';
  ctx.fillRect(0, 66, w, 6);
  ctx.fillRect(124, 66, 6, 62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates authentic Russian license plate («Р 418 КТ | 76 RUS»).
 */
function makeLicensePlateTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eff2f4';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#181b1d';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  // Divider before region code
  ctx.fillStyle = '#181b1d';
  ctx.fillRect(188, 3, 3, h - 6);

  // Registration alphanumeric
  ctx.font = 'bold 36px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#15181a';
  ctx.fillText('Р418КТ', 96, 35);

  // Region code 76 + RUS + miniature flag
  ctx.font = 'bold 24px monospace';
  ctx.fillText('76', 220, 22);
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('RUS', 210, 48);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(228, 41, 16, 4);
  ctx.fillStyle = '#1f5cc9';
  ctx.fillRect(228, 45, 16, 4);
  ctx.fillStyle = '#d12a24';
  ctx.fillRect(228, 49, 16, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates detailed automotive instrument cluster & center fascia texture for cockpit view.
 */
function makeDashboardClusterTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark textured matte vinyl base
  ctx.fillStyle = '#171a1c';
  ctx.fillRect(0, 0, w, h);

  const drawDial = (cx: number, cy: number, r: number, label: string, needleAngle: number, redline = false) => {
    ctx.fillStyle = '#0c0e10';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#606870';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Tick marks around arc
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
      const isRed = redline && i >= 8;
      ctx.strokeStyle = isRed ? '#e64234' : '#d8e0e6';
      ctx.lineWidth = i % 2 === 0 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
      ctx.lineTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
      ctx.stroke();
    }

    ctx.fillStyle = '#9aa6b0';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.56);

    // Orange dial needle
    ctx.strokeStyle = '#f26a2e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleAngle) * (r - 10), cy + Math.sin(needleAngle) * (r - 10));
    ctx.stroke();
    ctx.fillStyle = '#2c3135';
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
  };

  // Left: Tachometer, Center-left: Fuel & Temp, Right: Speedometer (in driver's RHD/LHD view)
  drawDial(108, 80, 56, 'ОБ/МИН', Math.PI * 1.05, true);
  drawDial(236, 80, 56, 'КМ/Ч', Math.PI * 0.88, false);
  drawDial(322, 54, 24, 'Т°', Math.PI * 1.45, false);
  drawDial(322, 108, 24, 'БЕНЗ', Math.PI * 1.65, false);

  // Center air vents + radio display
  ctx.fillStyle = '#0e1012';
  ctx.fillRect(368, 22, 120, 42);
  ctx.fillStyle = '#252a2e';
  for (let y = 28; y <= 56; y += 7) {
    ctx.fillRect(374, y, 50, 3);
    ctx.fillRect(432, y, 50, 3);
  }
  ctx.fillStyle = '#12221c';
  ctx.fillRect(376, 82, 104, 34);
  ctx.fillStyle = '#62d18f';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FM 102.4', 428, 104);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a high-resolution tileable tangent-space water normal map with
 * isotropic multi-directional capillary wavelets (zero directional banding).
 */
function makeSeamlessWaterNormalTexture(size = 384): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const waves = [
    { fx: 1, fy: 2, amp: 0.34, phase: 0.4 },
    { fx: -2, fy: 1, amp: 0.30, phase: 1.9 },
    { fx: 3, fy: -2, amp: 0.23, phase: 3.2 },
    { fx: -3, fy: -3, amp: 0.19, phase: 0.7 },
    { fx: 5, fy: 2, amp: 0.14, phase: 4.5 },
    { fx: -4, fy: 5, amp: 0.12, phase: 2.3 },
    { fx: 6, fy: -5, amp: 0.095, phase: 1.1 },
    { fx: -7, fy: -3, amp: 0.08, phase: 5.2 },
    { fx: 8, fy: 7, amp: 0.06, phase: 2.8 },
    { fx: -9, fy: 6, amp: 0.05, phase: 4.0 },
    { fx: 12, fy: -8, amp: 0.038, phase: 1.6 },
    { fx: -11, fy: -12, amp: 0.032, phase: 3.7 },
    { fx: 15, fy: 11, amp: 0.024, phase: 0.9 },
  ];

  const heights = new Float32Array(size * size);
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0;
      for (let w = 0; w < waves.length; w++) {
        const wave = waves[w];
        const arg = twoPi * (u * wave.fx + v * wave.fy) + wave.phase;
        h += Math.sin(arg) * wave.amp;
        h += Math.cos(arg * 2.0 + 0.55) * wave.amp * 0.14;
      }
      heights[y * size + x] = h;
    }
  }

  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSmoothBumpTexture(size: number, contrast: number, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(seed);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 8;
    const shade = Math.max(0, Math.min(255, Math.round(128 + (rand() - 0.5) * contrast)));
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.36)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates deeply fissured pine / spruce bark texture with subtle mossy highlights.
 */
function makePineBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(4041);

  ctx.fillStyle = '#473324';
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const w = 4 + rand() * 14;
    const h = 24 + rand() * 72;
    const light = rand() > 0.44;
    ctx.fillStyle = light
      ? `rgba(${94 + Math.floor(rand() * 28)}, ${68 + Math.floor(rand() * 20)}, ${48 + Math.floor(rand() * 14)}, 0.58)`
      : `rgba(${30 + Math.floor(rand() * 14)}, ${20 + Math.floor(rand() * 10)}, ${14 + Math.floor(rand() * 8)}, 0.78)`;
    ctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = 'rgba(72, 98, 52, 0.28)';
    ctx.beginPath();
    ctx.ellipse(rand() * 256, rand() * 512, 4 + rand() * 9, 8 + rand() * 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

/**
 * Generates authentic Russian silver birch bark texture with crisp lenticels and fissures.
 */
function makeBirchBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(5052);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#ebeae2');
  grad.addColorStop(0.72, '#d8d4c8');
  grad.addColorStop(0.92, '#5c5348');
  grad.addColorStop(1, '#3b342c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = `rgba(176, 168, 152, ${0.16 + rand() * 0.22})`;
    ctx.fillRect(rand() * 256, rand() * 512, 18 + rand() * 48, 2 + rand() * 4);
  }
  for (let i = 0; i < 130; i++) {
    const x = rand() * 256;
    const y = rand() * 480;
    const w = 10 + rand() * 44;
    const h = 2 + rand() * 7;
    ctx.fillStyle = `rgba(34, 30, 26, ${0.58 + rand() * 0.36})`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates a crisp 512x512 botanical spruce/pine bough texture with layered
 * organic needles, warm sunlit outer tips, shadowed deep-pine interior, and air gaps.
 */
function makePineBranchTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(7079);

  ctx.clearRect(0, 0, size, size);

  // Tapered woody trunk spine
  ctx.strokeStyle = '#3b291b';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(256, 500);
  ctx.lineTo(256, 26);
  ctx.stroke();

  const drawNeedleSpray = (cx: number, cy: number, radius: number, lightBias: number) => {
    const needles = 24 + Math.floor(radius * 0.72);
    for (let n = 0; n < needles; n++) {
      const a = rand() * Math.PI * 2;
      const len = radius * (0.48 + rand() * 0.72);
      const heightLight = Math.max(0, 1 - cy / 490) * 0.28;
      const tipTone = Math.max(0.42, Math.min(1.42, lightBias + heightLight + (rand() - 0.38) * 0.28));
      const r = Math.min(255, Math.round(28 * tipTone + (tipTone > 1.05 ? 14 : 0)));
      const g = Math.min(255, Math.round(68 * tipTone + (tipTone > 1.05 ? 18 : 0)));
      const b = Math.min(255, Math.round(33 * tipTone));
      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = 2.8 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.stroke();
    }
  };

  // Organic tiered drooping spruce boughs with irregular jagged branch reach
  const tiers = 11;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = 474 - f * 412;
    const baseSpan = (1 - Math.pow(f, 0.82) * 0.84) * 204 + 26;

    for (const side of [-1, 1]) {
      const span = baseSpan * (0.7 + rand() * 0.48);
      const droop = (1 - f) * 44 + rand() * 18;
      const tipX = 256 + side * span;
      const tipY = y + droop;

      // Woody bough arm
      ctx.strokeStyle = '#362417';
      ctx.lineWidth = Math.max(2.5, 6.2 - f * 3.2);
      ctx.beginPath();
      ctx.moveTo(256, y);
      ctx.quadraticCurveTo(256 + side * span * 0.52, y + droop * 0.24, tipX, tipY);
      ctx.stroke();

      // Secondary shoots along bough
      const knots = Math.max(4, Math.floor(span / 26));
      for (let k = 0; k <= knots; k++) {
        const kt = k / knots;
        const bx = 256 + side * span * kt + (rand() - 0.5) * 14;
        const by = y + droop * kt * kt + (rand() - 0.5) * 14;
        const tuftRad = (22 + (1 - kt * 0.35) * 26) * (1 - f * 0.3);
        drawNeedleSpray(bx, by, tuftRad, 0.58 + kt * 0.52);
      }
    }
    drawNeedleSpray(256 + (rand() - 0.5) * 18, y + 4, 30 * (1 - f * 0.36), 0.72);
  }
  drawNeedleSpray(256, 40, 22, 1.15);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a crisp 512x512 sunlit birch / alder foliage cluster with fine twigs,
 * serrated leaves, sunlit golden-green outer crown, and cool deep inner leaves.
 */
function makeBirchLeafTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(8082);

  ctx.clearRect(0, 0, size, size);

  // Fine branching woody twigs
  ctx.strokeStyle = '#5a4a38';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const ang = -Math.PI * 0.88 + (i / 8) * Math.PI * 0.76;
    ctx.beginPath();
    ctx.moveTo(256, 456);
    ctx.quadraticCurveTo(256 + Math.cos(ang) * 105, 290, 256 + Math.cos(ang) * 185, 240 + Math.sin(ang) * 150);
    ctx.stroke();
  }

  for (let i = 0; i < 460; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.64) * 212;
    const x = 256 + Math.cos(a) * rad;
    const y = 252 + Math.sin(a) * rad * 0.92;
    const rot = rand() * Math.PI * 2;
    const lw = 11 + rand() * 14;
    const lh = 17 + rand() * 20;

    const sunBoost = Math.max(0, 1 - y / 440) * 0.42 + (rand() - 0.42) * 0.26;
    const r = Math.min(255, Math.max(24, Math.round(70 + sunBoost * 98)));
    const g = Math.min(255, Math.max(48, Math.round(124 + sunBoost * 102)));
    const b = Math.min(255, Math.max(18, Math.round(40 + sunBoost * 38)));

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.moveTo(0, -lh * 0.55);
    ctx.quadraticCurveTo(lw * 0.62, 0, 0, lh * 0.55);
    ctx.quadraticCurveTo(-lw * 0.62, 0, 0, -lh * 0.55);
    ctx.fill();
    // Fine leaf central vein
    ctx.strokeStyle = `rgba(${Math.min(255, r + 28)},${Math.min(255, g + 30)},${Math.min(255, b + 14)},0.42)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -lh * 0.42);
    ctx.lineTo(0, lh * 0.42);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a 512x512 alpha-cutout wild riverside alder/fern shrub cluster texture
 * (replaces lumpy solid-mesh bushes with realistic airy botanical foliage!).
 */
function makeShrubFoliageTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(9145);

  ctx.clearRect(0, 0, size, size);

  // Arching woody shrub stems radiating from bottom-center
  for (let i = 0; i < 14; i++) {
    const spread = (i / 13 - 0.5) * 380 + (rand() - 0.5) * 28;
    const h = 210 + rand() * 210;
    ctx.strokeStyle = '#3f3425';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(256, 502);
    ctx.quadraticCurveTo(256 + spread * 0.45, 502 - h * 0.68, 256 + spread, 502 - h);
    ctx.stroke();

    // Paired botanical leaves along each arching stem
    const pairs = 10 + Math.floor(rand() * 6);
    for (let p = 1; p <= pairs; p++) {
      const t = p / pairs;
      const sx = 256 + spread * (0.45 * 2 * (1 - t) * t + t * t);
      const sy = 502 - h * (0.68 * 2 * (1 - t) * t + t * t);
      for (const side of [-1, 1]) {
        const lx = sx + side * (10 + rand() * 18);
        const ly = sy + (rand() - 0.5) * 14;
        const rot = side * (0.5 + rand() * 0.8);
        const lw = 14 + rand() * 12;
        const lh = 22 + rand() * 18;
        const sun = t * 0.55 + (rand() - 0.35) * 0.25;
        const r = Math.min(255, Math.max(22, Math.round(46 + sun * 76)));
        const g = Math.min(255, Math.max(42, Math.round(84 + sun * 92)));
        const b = Math.min(255, Math.max(18, Math.round(30 + sun * 36)));
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.moveTo(0, -lh * 0.55);
        ctx.quadraticCurveTo(lw * 0.65, 0, 0, lh * 0.55);
        ctx.quadraticCurveTo(-lw * 0.65, 0, 0, -lh * 0.55);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Dense core undergrowth leaves near base so bush looks anchored and full
  for (let i = 0; i < 160; i++) {
    const x = 96 + rand() * 320;
    const y = 260 + rand() * 235;
    const rot = rand() * Math.PI * 2;
    const shade = 0.55 + (1 - (y - 240) / 260) * 0.55 + (rand() - 0.4) * 0.2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = `rgb(${Math.round(40 * shade)},${Math.round(78 * shade)},${Math.round(28 * shade)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12 + rand() * 10, 18 + rand() * 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a dedicated 512x512 horizontal/radial spruce bough spray alpha cutout
 * (v=0 trunk side, v=1 outer needle tip). Never overwritten by a whole-tree photo!
 */
function makePineBoughSprayTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(17071);

  ctx.clearRect(0, 0, size, size);

  const drawNeedlesAlong = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    count: number,
    needleLen: number,
    shadeBias: number,
  ) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const segAng = Math.atan2(dy, dx);
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const px = x0 + dx * t;
      const py = y0 + dy * t;
      for (const side of [-1, 1]) {
        const ang = segAng + side * (0.48 + rand() * 0.56);
        const len = needleLen * (0.68 + rand() * 0.56) * (1 - t * 0.25);
        const tipLight = shadeBias + (1 - py / size) * 0.24 + t * 0.22 + (rand() - 0.42) * 0.22;
        const r = Math.min(255, Math.max(14, Math.round(30 * tipLight + (tipLight > 1.02 ? 12 : 0))));
        const g = Math.min(255, Math.max(24, Math.round(62 * tipLight + (tipLight > 1.02 ? 16 : 0))));
        const b = Math.min(255, Math.max(12, Math.round(34 * tipLight)));
        ctx.strokeStyle = `rgb(${r},${g},${b})`;
        ctx.lineWidth = 2.6 + rand() * 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
        ctx.stroke();
      }
    }
  };

  // Main woody bough spine extending from bottom (trunk, y=506) toward top (outer tip, y=28)
  ctx.strokeStyle = '#3c2a1c';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(256, 506);
  ctx.quadraticCurveTo(252, 270, 256, 36);
  ctx.stroke();

  // Secondary lateral branchlets fanning outward like a real Norway spruce bough
  const pairs = 9;
  for (let p = 0; p < pairs; p++) {
    const f = p / (pairs - 1);
    const yBase = 472 - f * 392;
    const reach = (1 - Math.pow(f, 0.92) * 0.78) * 195 + 24;
    for (const side of [-1, 1]) {
      const rLen = reach * (0.76 + rand() * 0.34);
      const tipX = 256 + side * rLen;
      const tipY = yBase - (44 + f * 38) * (0.75 + rand() * 0.4);
      ctx.strokeStyle = '#3d2c1e';
      ctx.lineWidth = Math.max(2.2, 5.4 - f * 2.8);
      ctx.beginPath();
      ctx.moveTo(256, yBase);
      ctx.quadraticCurveTo(256 + side * rLen * 0.48, yBase - 14, tipX, tipY);
      ctx.stroke();

      // Tertiary sub-twigs packed with dense fine needles
      const subCount = Math.max(2, Math.floor((1 - f * 0.5) * 4));
      for (let s = 1; s <= subCount; s++) {
        const st = s / (subCount + 0.6);
        const sx = 256 + side * rLen * st;
        const sy = yBase - (44 + f * 38) * st * 0.88;
        const sr = (34 + (1 - f) * 24) * (0.65 + rand() * 0.4);
        const ang = Math.atan2(tipY - yBase, tipX - 256) + side * (0.52 + rand() * 0.34);
        drawNeedlesAlong(
          sx,
          sy,
          sx + Math.cos(ang) * sr,
          sy + Math.sin(ang) * sr,
          11,
          20 + (1 - f) * 8,
          0.62 + st * 0.45,
        );
      }

      drawNeedlesAlong(256, yBase, tipX, tipY, Math.floor(rLen / 9), 22 + (1 - f) * 8, 0.72 + f * 0.34);
    }
  }
  drawNeedlesAlong(256, 480, 256, 26, 44, 24, 0.82);

  // Defringe transparent pixels with dark pine green so mipmaps never halo
  const frame = ctx.getImageData(0, 0, size, size);
  const d = frame.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 12) {
      d[i] = 28;
      d[i + 1] = 48;
      d[i + 2] = 26;
    }
  }
  ctx.putImageData(frame, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a dedicated 512x512 airy birch/alder leafy twig cluster alpha cutout.
 * Used across ~24 angled curved cluster cards per tree so sky peeks through real leaves.
 */
function makeBirchTwigClusterTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(18191);

  ctx.clearRect(0, 0, size, size);

  // Fine branching woody twigs radiating from center-bottom
  ctx.lineCap = 'round';
  const branchTips: Array<[number, number]> = [];
  for (let i = 0; i < 11; i++) {
    const spread = ((i / 10) - 0.5) * 350 + (rand() - 0.5) * 32;
    const h = 190 + rand() * 235;
    const tx = 256 + spread;
    const ty = 465 - h;
    ctx.strokeStyle = '#4b3b2c';
    ctx.lineWidth = 4.2 + rand() * 1.8;
    ctx.beginPath();
    ctx.moveTo(256, 470);
    ctx.quadraticCurveTo(256 + spread * 0.42, 465 - h * 0.56, tx, ty);
    ctx.stroke();
    branchTips.push([tx, ty]);
  }

  // Serrated birch-like ovate-diamond leaves clustered organically along the twigs
  for (let i = 0; i < 165; i++) {
    let lx: number;
    let ly: number;
    if (i < 110) {
      const tip = branchTips[i % branchTips.length];
      const t = 0.25 + rand() * 0.85;
      lx = THREE.MathUtils.lerp(256, tip[0], t) + (rand() - 0.5) * 86;
      ly = THREE.MathUtils.lerp(450, tip[1], t) + (rand() - 0.5) * 86;
    } else {
      const a = rand() * Math.PI * 2;
      const rad = Math.pow(rand(), 0.7) * 195;
      lx = 256 + Math.cos(a) * rad;
      ly = 246 + Math.sin(a) * rad * 0.88;
    }

    const rot = rand() * Math.PI * 2;
    const lw = 15 + rand() * 14;
    const lh = 22 + rand() * 19;
    const sunBoost = Math.max(0, 1 - ly / 460) * 0.44 + (rand() - 0.36) * 0.26;
    const r = Math.min(255, Math.max(28, Math.round(74 + sunBoost * 82)));
    const g = Math.min(255, Math.max(48, Math.round(118 + sunBoost * 88)));
    const b = Math.min(255, Math.max(20, Math.round(42 + sunBoost * 34)));

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.moveTo(0, -lh * 0.62);
    ctx.quadraticCurveTo(lw * 0.68, -lh * 0.12, lw * 0.48, lh * 0.32);
    ctx.quadraticCurveTo(0, lh * 0.58, -lw * 0.48, lh * 0.32);
    ctx.quadraticCurveTo(-lw * 0.68, -lh * 0.12, 0, -lh * 0.62);
    ctx.fill();

    // Fine leaf central vein
    ctx.strokeStyle = `rgba(${Math.min(255, r + 30)},${Math.min(255, g + 34)},${Math.min(255, b + 14)},0.45)`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -lh * 0.45);
    ctx.lineTo(0, lh * 0.44);
    ctx.stroke();
    ctx.restore();
  }

  // Defringe transparent pixels with leaf olive so mipmaps never halo
  const frame = ctx.getImageData(0, 0, size, size);
  const d = frame.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 12) {
      d[i] = 54;
      d[i + 1] = 82;
      d[i + 2] = 32;
    }
  }
  ctx.putImageData(frame, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a natural muted alpha-cutout grass & sedge tuft card (no cartoon dots).
 */
function makeGrassClusterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(9093);

  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 68; i++) {
    const baseX = 18 + rand() * 220;
    const height = 78 + rand() * 168;
    const lean = (rand() - 0.5) * 96;
    const width = 2.6 + rand() * 3.0;
    const isDry = rand() > 0.78;

    const grad = ctx.createLinearGradient(baseX, 256, baseX + lean, 256 - height);
    grad.addColorStop(0, isDry ? '#2f2b16' : '#1f2e14');
    grad.addColorStop(0.55, isDry ? '#6f6632' : '#456129');
    grad.addColorStop(1, isDry ? '#a49552' : '#738e42');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - width * 0.5, 256);
    ctx.quadraticCurveTo(baseX + lean * 0.35, 256 - height * 0.58, baseX + lean, 256 - height);
    ctx.quadraticCurveTo(baseX + lean * 0.45 + width * 0.5, 256 - height * 0.54, baseX + width * 0.5, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLilyPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, '#649242');
  grad.addColorStop(0.75, '#3b6a2c');
  grad.addColorStop(1, '#26491d');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.arc(64, 64, 58, 0.28, Math.PI * 2 - 0.28);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(138, 180, 92, 0.42)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 12; i++) {
    const a = 0.42 + (i / 11) * (Math.PI * 2 - 0.84);
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHumanFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const skinGrad = ctx.createLinearGradient(0, 0, 0, 256);
  skinGrad.addColorStop(0, '#c89474');
  skinGrad.addColorStop(0.35, '#dba886');
  skinGrad.addColorStop(0.72, '#cf9978');
  skinGrad.addColorStop(1, '#b68162');
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#3b2b1f';
  ctx.fillRect(0, 0, 72, 165);
  ctx.fillRect(184, 0, 72, 165);
  ctx.fillRect(0, 0, 256, 66);
  ctx.fillRect(68, 92, 12, 52);
  ctx.fillRect(176, 92, 12, 52);

  const cheekL = ctx.createRadialGradient(104, 146, 3, 104, 146, 20);
  cheekL.addColorStop(0, 'rgba(195, 110, 86, 0.25)');
  cheekL.addColorStop(1, 'rgba(195, 110, 86, 0)');
  ctx.fillStyle = cheekL;
  ctx.fillRect(80, 124, 48, 44);

  const cheekR = ctx.createRadialGradient(152, 146, 3, 152, 146, 20);
  cheekR.addColorStop(0, 'rgba(195, 110, 86, 0.25)');
  cheekR.addColorStop(1, 'rgba(195, 110, 86, 0)');
  ctx.fillStyle = cheekR;
  ctx.fillRect(128, 124, 48, 44);

  ctx.strokeStyle = '#38271b';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(96, 112);
  ctx.quadraticCurveTo(108, 107, 119, 112);
  ctx.moveTo(137, 112);
  ctx.quadraticCurveTo(148, 107, 160, 112);
  ctx.stroke();

  const drawEye = (cx: number, cy: number) => {
    ctx.fillStyle = '#f2ede6';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 8.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#476670';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#15191a';
    ctx.beginPath();
    ctx.arc(cx, cy, 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + 1.4, cy - 1.3, 1.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#4d3325';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 8.5, cy);
    ctx.quadraticCurveTo(cx, cy - 6.5, cx + 8.5, cy);
    ctx.stroke();
  };
  drawEye(108, 124);
  drawEye(148, 124);

  ctx.strokeStyle = 'rgba(128, 80, 56, 0.42)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(128, 120);
  ctx.lineTo(126, 146);
  ctx.lineTo(132, 149);
  ctx.stroke();

  const beardGrad = ctx.createRadialGradient(128, 184, 8, 128, 182, 46);
  beardGrad.addColorStop(0, 'rgba(66, 48, 34, 0.56)');
  beardGrad.addColorStop(0.75, 'rgba(66, 48, 34, 0.34)');
  beardGrad.addColorStop(1, 'rgba(66, 48, 34, 0)');
  ctx.fillStyle = beardGrad;
  ctx.beginPath();
  ctx.ellipse(128, 184, 42, 32, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#a86754';
  ctx.beginPath();
  ctx.ellipse(128, 168, 12, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6e3f32';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(116, 168);
  ctx.quadraticCurveTo(128, 170.5, 140, 168);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFabricTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cfcfcb';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, 0, 2, 128);
  }
  const foldGrad = ctx.createLinearGradient(0, 0, 128, 128);
  foldGrad.addColorStop(0, 'rgba(0,0,0,0.08)');
  foldGrad.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  foldGrad.addColorStop(1, 'rgba(0,0,0,0.1)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.36)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowOrbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,250,210,1)');
  grad.addColorStop(0.35, 'rgba(255,220,110,0.72)');
  grad.addColorStop(1, 'rgba(255,200,80,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMistPuffTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(242,248,252,0.45)');
  grad.addColorStop(0.45, 'rgba(235,244,250,0.18)');
  grad.addColorStop(1, 'rgba(230,242,250,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawAsphaltMarkings(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Subtle gravel/dust shoulder blend on outer edges so road merges organically with embankments
  const leftEdge = ctx.createLinearGradient(0, 0, w * 0.08, 0);
  leftEdge.addColorStop(0, 'rgba(72, 66, 52, 0.72)');
  leftEdge.addColorStop(1, 'rgba(72, 66, 52, 0)');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, w * 0.08, h);

  const rightEdge = ctx.createLinearGradient(w, 0, w * 0.92, 0);
  rightEdge.addColorStop(0, 'rgba(72, 66, 52, 0.72)');
  rightEdge.addColorStop(1, 'rgba(72, 66, 52, 0)');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(w * 0.92, 0, w * 0.08, h);

  // Subtle dark wheel-track patina
  ctx.fillStyle = 'rgba(18, 20, 22, 0.22)';
  ctx.fillRect(w * 0.19, 0, w * 0.14, h);
  ctx.fillRect(w * 0.67, 0, w * 0.14, h);

  // Slightly weathered white shoulder stripes
  ctx.fillStyle = 'rgba(218, 222, 218, 0.78)';
  ctx.fillRect(w * 0.055, 0, w * 0.018, h);
  ctx.fillRect(w * 0.927, 0, w * 0.018, h);

  // Worn dashed centerline
  ctx.fillStyle = 'rgba(226, 212, 160, 0.82)';
  const dashStep = h / 5;
  for (let y = dashStep * 0.15; y < h; y += dashStep) {
    ctx.fillRect(w * 0.491, y, w * 0.018, dashStep * 0.48);
  }
}

function makeRoadTexture(terrain: TerrainType): { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRand(terrain.length * 913 + 77);

  if (terrain === 'asphalt') {
    ctx.fillStyle = '#3a3e42';
    ctx.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 6500; i++) {
      const shade = 46 + Math.floor(rand() * 34);
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
      ctx.fillRect(rand() * 512, rand() * 1024, 2, 2);
    }
    drawAsphaltMarkings(ctx, 512, 1024);
  } else if (terrain === 'dirt') {
    ctx.fillStyle = '#6b5941';
    ctx.fillRect(0, 0, 512, 1024);
    ctx.fillStyle = '#51412d';
    ctx.fillRect(84, 0, 108, 1024);
    ctx.fillRect(320, 0, 108, 1024);
    ctx.fillStyle = '#536839';
    ctx.fillRect(216, 0, 80, 1024);
    for (let i = 0; i < 4800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(38,28,18,0.34)' : 'rgba(148,132,96,0.28)';
      ctx.fillRect(rand() * 512, rand() * 1024, 4, 5);
    }
  } else if (terrain === 'mud') {
    ctx.fillStyle = '#47392b';
    ctx.fillRect(0, 0, 512, 1024);
    ctx.fillStyle = '#2d231a';
    ctx.fillRect(72, 0, 128, 1024);
    ctx.fillRect(312, 0, 128, 1024);
    ctx.fillStyle = 'rgba(72, 98, 106, 0.58)';
    ctx.beginPath();
    ctx.ellipse(136, 280, 52, 110, 0, 0, Math.PI * 2);
    ctx.ellipse(372, 720, 56, 130, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (terrain === 'swamp') {
    ctx.fillStyle = '#2c3b28';
    ctx.fillRect(0, 0, 512, 1024);
    ctx.fillStyle = '#1e2c26';
    ctx.fillRect(56, 0, 400, 1024);
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(66, 88, 52, 0.55)' : 'rgba(24, 48, 46, 0.65)';
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 1024, 18 + rand() * 44, 24 + rand() * 64, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#3b677d';
    ctx.fillRect(0, 0, 512, 1024);
    ctx.fillStyle = 'rgba(195, 224, 240, 0.55)';
    for (let i = 0; i < 90; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 1024, 26 + rand() * 58, 20 + rand() * 42, rand(), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 36);
  return { canvas, tex };
}

export function createTextureBundle(renderer: THREE.WebGLRenderer): TextureBundle {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());

  // Placeholder tangent-space normal maps that auto-upgrade to real Sobel normals as soon as images load!
  const grassNormHolder = makePlaceholderNormalTexture(256, 20, 20);
  const woodNormHolder = makePlaceholderNormalTexture(256, 1, 1);
  const mountainNormHolder = makePlaceholderNormalTexture(256, 6, 3);
  const rockNormHolder = makePlaceholderNormalTexture(256, 2, 2);
  const roadNormHolder = makePlaceholderNormalTexture(256, 1, 36);

  const grassMap = loader.load(GRASS_TEX_URL, (loaded) => {
    if (loaded.image) {
      bakeNormalMapFromImage(loaded.image, grassNormHolder.canvas, 2.2, grassNormHolder.tex);
    }
  });
  grassMap.colorSpace = THREE.SRGBColorSpace;
  grassMap.wrapS = THREE.RepeatWrapping;
  grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.repeat.set(20, 20);
  grassMap.anisotropy = maxAniso;
  grassNormHolder.tex.anisotropy = maxAniso;

  const woodMap = loader.load(WOOD_TEX_URL, (loaded) => {
    if (loaded.image) {
      bakeNormalMapFromImage(loaded.image, woodNormHolder.canvas, 3.0, woodNormHolder.tex);
    }
  });
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = THREE.RepeatWrapping;
  woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.repeat.set(1, 1);
  woodMap.anisotropy = maxAniso;
  woodNormHolder.tex.anisotropy = maxAniso;

  const mountainMap = loader.load(MOUNTAIN_TEX_URL, (loaded) => {
    if (loaded.image) {
      bakeNormalMapFromImage(loaded.image, mountainNormHolder.canvas, 3.4, mountainNormHolder.tex);
      bakeNormalMapFromImage(loaded.image, rockNormHolder.canvas, 3.6, rockNormHolder.tex);
    }
  });
  mountainMap.colorSpace = THREE.SRGBColorSpace;
  mountainMap.wrapS = THREE.RepeatWrapping;
  mountainMap.wrapT = THREE.RepeatWrapping;
  mountainMap.repeat.set(6, 3);
  mountainMap.anisotropy = maxAniso;
  mountainNormHolder.tex.anisotropy = maxAniso;

  // Reuse photorealistic granite rock texture for shoreline boulders with closer UV repeat!
  const rockMap = loader.load(MOUNTAIN_TEX_URL);
  rockMap.colorSpace = THREE.SRGBColorSpace;
  rockMap.wrapS = THREE.RepeatWrapping;
  rockMap.wrapT = THREE.RepeatWrapping;
  rockMap.repeat.set(2, 2);
  rockMap.anisotropy = maxAniso;
  rockNormHolder.tex.anisotropy = maxAniso;

  const grassBump = makeSmoothBumpTexture(128, 70, 101);
  grassBump.repeat.set(20, 20);
  grassBump.anisotropy = maxAniso;

  const woodBump = makeSmoothBumpTexture(128, 55, 202);
  woodBump.repeat.set(1, 1);
  woodBump.anisotropy = maxAniso;

  const rockBump = makeSmoothBumpTexture(128, 110, 303);
  rockBump.anisotropy = maxAniso;

  const waterNormal = makeSeamlessWaterNormalTexture(384);
  waterNormal.anisotropy = maxAniso;

  const pineBarkNormHolder = makePlaceholderNormalTexture(256, 2, 3);
  const pineBarkMap = loader.load(PINE_BARK_TEX_URL, (loaded) => {
    if (loaded.image) {
      bakeNormalMapFromImage(loaded.image, pineBarkNormHolder.canvas, 3.0, pineBarkNormHolder.tex);
    }
  });
  pineBarkMap.colorSpace = THREE.SRGBColorSpace;
  pineBarkMap.wrapS = THREE.RepeatWrapping;
  pineBarkMap.wrapT = THREE.RepeatWrapping;
  pineBarkMap.repeat.set(2, 3);
  pineBarkMap.anisotropy = maxAniso;
  pineBarkNormHolder.tex.anisotropy = maxAniso;

  const roofNormHolder = makePlaceholderNormalTexture(256, 3, 3);
  const roofMap = loader.load(ROOF_SHINGLES_TEX_URL, (loaded) => {
    if (loaded.image) {
      bakeNormalMapFromImage(loaded.image, roofNormHolder.canvas, 3.2, roofNormHolder.tex);
    }
  });
  roofMap.colorSpace = THREE.SRGBColorSpace;
  roofMap.wrapS = THREE.RepeatWrapping;
  roofMap.wrapT = THREE.RepeatWrapping;
  roofMap.repeat.set(3, 3);
  roofMap.anisotropy = maxAniso;
  roofNormHolder.tex.anisotropy = maxAniso;

  const birchBarkMap = makeBirchBarkTexture();
  birchBarkMap.anisotropy = maxAniso;

  const pineBranchMap = makePineBranchTexture();
  pineBranchMap.anisotropy = maxAniso;
  upgradeTextureWithWhiteKeyedPhoto(SPRUCE_TEX_URL, pineBranchMap, [24, 46, 20]);

  const pineBoughSprayMap = makePineBoughSprayTexture();
  pineBoughSprayMap.anisotropy = maxAniso;

  const birchLeafMap = makeBirchLeafTexture();
  birchLeafMap.anisotropy = maxAniso;
  upgradeTextureWithWhiteKeyedPhoto(BIRCH_TEX_URL, birchLeafMap, [44, 72, 26]);

  const birchTwigClusterMap = makeBirchTwigClusterTexture();
  birchTwigClusterMap.anisotropy = maxAniso;

  const shrubLeafMap = makeShrubFoliageTexture();
  shrubLeafMap.anisotropy = maxAniso;
  upgradeTextureWithWhiteKeyedPhoto(SHRUB_TEX_URL, shrubLeafMap, [32, 56, 22]);

  const grassClusterMap = makeGrassClusterTexture();
  grassClusterMap.anisotropy = maxAniso;

  const lilyPadMap = makeLilyPadTexture();
  lilyPadMap.anisotropy = maxAniso;

  const faceMap = makeHumanFaceTexture();
  faceMap.anisotropy = maxAniso;

  // Photorealistic waxed ripstop outdoor canvas albedo + Sobel woven fabric normal map
  const fabricNormHolder = makePlaceholderNormalTexture(256, 3, 3);
  const fabricMap = loader.load(FABRIC_TEX_URL, (loaded) => {
    if (loaded.image) {
      bakeNormalMapFromImage(loaded.image, fabricNormHolder.canvas, 2.6, fabricNormHolder.tex);
    }
  });
  fabricMap.colorSpace = THREE.SRGBColorSpace;
  fabricMap.wrapS = THREE.RepeatWrapping;
  fabricMap.wrapT = THREE.RepeatWrapping;
  fabricMap.repeat.set(3, 3);
  fabricMap.anisotropy = maxAniso;
  fabricNormHolder.tex.anisotropy = maxAniso;

  const galvanizedMap = makeGalvanizedMetalTexture();
  galvanizedMap.anisotropy = maxAniso;

  const { map: tireTreadMap, normal: tireTreadNormal } = makeTireTreadTextures();
  tireTreadMap.anisotropy = maxAniso;
  tireTreadNormal.anisotropy = maxAniso;

  const { map: vehicleGrilleMap, normal: vehicleGrilleNormal } = makeVehicleGrilleTextures();
  vehicleGrilleMap.anisotropy = maxAniso;
  vehicleGrilleNormal.anisotropy = maxAniso;

  const headlightLensMap = makeHeadlightLensTexture();
  headlightLensMap.anisotropy = maxAniso;

  const taillightLensMap = makeTaillightLensTexture();
  taillightLensMap.anisotropy = maxAniso;

  const licensePlateMap = makeLicensePlateTexture();
  licensePlateMap.anisotropy = maxAniso;

  const dashboardClusterMap = makeDashboardClusterTexture();
  dashboardClusterMap.anisotropy = maxAniso;

  const contactShadowMap = makeContactShadowTexture();
  const glowOrbMap = makeGlowOrbTexture();
  const mistPuffMap = makeMistPuffTexture();

  const asphaltRoad = makeRoadTexture('asphalt');
  const dirtRoad = makeRoadTexture('dirt');
  const mudRoad = makeRoadTexture('mud');
  const swampRoad = makeRoadTexture('swamp');
  const iceRoad = makeRoadTexture('ice_water');

  // Composite real photorealistic aggregate asphalt texture underneath the road markings & bake road normal map!
  const asphaltImg = new Image();
  asphaltImg.onload = () => {
    const ctx = asphaltRoad.canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(asphaltImg, 0, 0, 512, 512);
      ctx.drawImage(asphaltImg, 0, 512, 512, 512);
      drawAsphaltMarkings(ctx, 512, 1024);
      asphaltRoad.tex.needsUpdate = true;
    }
    bakeNormalMapFromImage(asphaltImg, roadNormHolder.canvas, 2.8, roadNormHolder.tex);
  };
  asphaltImg.src = ASPHALT_TEX_URL;
  roadNormHolder.tex.anisotropy = maxAniso;

  const roadMaps: Record<TerrainType, THREE.CanvasTexture> = {
    asphalt: asphaltRoad.tex,
    dirt: dirtRoad.tex,
    mud: mudRoad.tex,
    swamp: swampRoad.tex,
    ice_water: iceRoad.tex,
  };
  Object.values(roadMaps).forEach((t) => {
    t.anisotropy = maxAniso;
  });

  return {
    grassMap,
    grassNormal: grassNormHolder.tex,
    grassBump,
    woodMap,
    woodNormal: woodNormHolder.tex,
    woodBump,
    mountainMap,
    mountainNormal: mountainNormHolder.tex,
    roadNormal: roadNormHolder.tex,
    waterNormal,
    pineBarkMap,
    pineBarkNormal: pineBarkNormHolder.tex,
    birchBarkMap,
    pineBranchMap,
    pineBoughSprayMap,
    birchLeafMap,
    birchTwigClusterMap,
    shrubLeafMap,
    grassClusterMap,
    lilyPadMap,
    rockMap,
    rockNormal: rockNormHolder.tex,
    rockBump,
    roofMap,
    roofNormal: roofNormHolder.tex,
    faceMap,
    fabricMap,
    fabricNormal: fabricNormHolder.tex,
    galvanizedMap,
    tireTreadMap,
    tireTreadNormal,
    vehicleGrilleMap,
    vehicleGrilleNormal,
    headlightLensMap,
    taillightLensMap,
    licensePlateMap,
    dashboardClusterMap,
    contactShadowMap,
    glowOrbMap,
    mistPuffMap,
    roadMaps,
    dispose: () => {
      grassMap.dispose();
      grassNormHolder.tex.dispose();
      grassBump.dispose();
      woodMap.dispose();
      woodNormHolder.tex.dispose();
      woodBump.dispose();
      mountainMap.dispose();
      mountainNormHolder.tex.dispose();
      roadNormHolder.tex.dispose();
      waterNormal.dispose();
      pineBarkMap.dispose();
      pineBarkNormHolder.tex.dispose();
      birchBarkMap.dispose();
      pineBranchMap.dispose();
      pineBoughSprayMap.dispose();
      birchLeafMap.dispose();
      birchTwigClusterMap.dispose();
      shrubLeafMap.dispose();
      grassClusterMap.dispose();
      lilyPadMap.dispose();
      rockMap.dispose();
      rockNormHolder.tex.dispose();
      rockBump.dispose();
      roofMap.dispose();
      roofNormHolder.tex.dispose();
      faceMap.dispose();
      fabricMap.dispose();
      fabricNormHolder.tex.dispose();
      galvanizedMap.dispose();
      tireTreadMap.dispose();
      tireTreadNormal.dispose();
      vehicleGrilleMap.dispose();
      vehicleGrilleNormal.dispose();
      headlightLensMap.dispose();
      taillightLensMap.dispose();
      licensePlateMap.dispose();
      dashboardClusterMap.dispose();
      contactShadowMap.dispose();
      glowOrbMap.dispose();
      mistPuffMap.dispose();
      Object.values(roadMaps).forEach((t) => t.dispose());
    },
  };
}
