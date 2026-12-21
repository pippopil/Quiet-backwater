import * as THREE from 'three';

export interface AnglerTextureSet {
  jacketMap: THREE.CanvasTexture;
  jacketNormal: THREE.CanvasTexture;
  vestMap: THREE.CanvasTexture;
  vestNormal: THREE.CanvasTexture;
  pantsMap: THREE.CanvasTexture;
  pantsNormal: THREE.CanvasTexture;
  packMap: THREE.CanvasTexture;
  packNormal: THREE.CanvasTexture;
  leatherMap: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  bootMap: THREE.CanvasTexture;
  bootNormal: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  hairMap: THREE.CanvasTexture;
  watchDialMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function bakeNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const tl = height[ym * size + xm];
      const tc = height[ym * size + x];
      const tr = height[ym * size + xp];
      const ml = height[y * size + xm];
      const mr = height[y * size + xp];
      const bl = height[yp * size + xm];
      const bc = height[yp * size + x];
      const br = height[yp * size + xp];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * size + x) * 4;
      d[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function finalizeColorTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function drawDashedSeam(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  dash = 5,
  gap = 4,
  width = 1.6,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash([dash, gap]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

function makeFabricTexturePair(
  baseRgb: [number, number, number],
  opts: {
    size?: number;
    seed: number;
    ripstop?: boolean;
    twill?: boolean;
    yokeDarken?: boolean;
    centerSeam?: boolean;
    stitchColor?: string;
    foldStrength?: number;
    normalStrength?: number;
    repeatX?: number;
    repeatY?: number;
  },
): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = opts.size ?? 512;
  const rand = seededRand(opts.seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const h = new Float32Array(size * size);

  const fStr = opts.foldStrength ?? 0.25;
  for (let y = 0; y < size; y++) {
    const yn = y / size;
    for (let x = 0; x < size; x++) {
      const xn = x / size;
      // Weave micro-pattern (ripstop or diagonal twill)
      let weave = 0;
      if (opts.twill) {
        weave = Math.sin((x + y) * 1.15) * 0.22 + Math.sin((x - y) * 0.55) * 0.08;
      } else {
        weave = Math.sin(x * 1.55) * 0.14 + Math.sin(y * 1.55) * 0.14;
      }
      if (opts.ripstop && (x % 16 === 0 || y % 16 === 0)) {
        weave += 0.34;
      }

      // Soft organic cloth crease waves (horizontal gather folds + diagonal drape)
      const fold =
        Math.sin(yn * Math.PI * 6 + Math.sin(xn * Math.PI * 4) * 1.3) * fStr +
        Math.sin((yn * 5 - xn * 3) * Math.PI) * fStr * 0.45 +
        Math.sin(yn * Math.PI * 14 + xn * Math.PI * 2) * fStr * 0.18;

      const grain = (rand() - 0.5) * 0.14;
      let lumMod = 1 + weave * 0.09 + fold * 0.18 + grain * 0.16;

      // Subtle rain-darkened upper shoulder yoke (great readability from behind!)
      if (opts.yokeDarken && yn > 0.7) {
        const t = Math.min(1, (yn - 0.7) / 0.12);
        lumMod *= 1 - t * 0.14;
      }
      // Subtle ambient crease darkening at bottom hem / waist
      if (opts.yokeDarken && yn < 0.16) {
        const t = 1 - yn / 0.16;
        lumMod *= 1 - t * 0.18;
      }

      const idx = y * size + x;
      h[idx] = 0.5 + weave * 0.28 + fold * 0.45 + grain * 0.18;

      const p = idx * 4;
      d[p] = Math.max(0, Math.min(255, Math.round(baseRgb[0] * lumMod)));
      d[p + 1] = Math.max(0, Math.min(255, Math.round(baseRgb[1] * lumMod)));
      d[p + 2] = Math.max(0, Math.min(255, Math.round(baseRgb[2] * lumMod)));
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle double-stitched garment seams & back yoke detailing
  const stitch = opts.stitchColor ?? 'rgba(215,205,175,0.42)';
  if (opts.yokeDarken) {
    // Upper shoulder yoke panel seam across back & shoulders
    ctx.strokeStyle = 'rgba(24,28,22,0.48)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.28);
    ctx.lineTo(size, size * 0.28);
    ctx.stroke();
    drawDashedSeam(ctx, 0, size * 0.28 - 4, size, size * 0.28 - 4, stitch, 5, 4, 1.4);
    drawDashedSeam(ctx, 0, size * 0.28 + 5, size, size * 0.28 + 5, stitch, 5, 4, 1.4);

    // Subtle rain-flap vents & lower hem double stitch
    drawDashedSeam(ctx, 0, size * 0.94, size, size * 0.94, stitch, 6, 4, 1.5);
    drawDashedSeam(ctx, 0, size * 0.955, size, size * 0.955, stitch, 6, 4, 1.2);
  }
  if (opts.centerSeam) {
    // Center back/front & side tailored vertical panel seams
    [0.0, 0.25, 0.5, 0.75].forEach((xf) => {
      const sx = xf * size;
      ctx.fillStyle = 'rgba(18,22,16,0.22)';
      ctx.fillRect(sx - 2, 0, 4, size);
      drawDashedSeam(ctx, sx + 4, 0, sx + 4, size, stitch, 5, 4, 1.2);
    });
  }

  return {
    map: finalizeColorTex(canvas, opts.repeatX ?? 1, opts.repeatY ?? 1),
    normal: bakeNormalFromHeight(h, size, opts.normalStrength ?? 2.2, opts.repeatX ?? 1, opts.repeatY ?? 1),
  };
}

function makeLeatherTexturePair(seed: number): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const rand = seededRand(seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const h = new Float32Array(size * size);

  ctx.fillStyle = '#5c3923';
  ctx.fillRect(0, 0, size, size);

  // Rich distressed full-grain pebble pores & warm edge burnishing
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.4 + rand() * 3.8;
    const bright = rand() > 0.48;
    ctx.fillStyle = bright ? 'rgba(130,86,52,0.18)' : 'rgba(38,20,11,0.24)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle pull-up leather scuffs
  for (let i = 0; i < 90; i++) {
    ctx.strokeStyle = rand() > 0.4 ? 'rgba(155,104,64,0.16)' : 'rgba(32,16,8,0.18)';
    ctx.lineWidth = 1 + rand() * 1.5;
    const x = rand() * size;
    const y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 34, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  const data = ctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    h[i] = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.55 + data[i * 4 + 2] * 0.15) / 255;
  }

  return {
    map: finalizeColorTex(canvas, 2, 2),
    normal: bakeNormalFromHeight(h, size, 2.8, 2, 2),
  };
}

function makeBootTexturePair(seed: number): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const rand = seededRand(seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const h = new Float32Array(size * size);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#303932'); // clean matte dark olive rubber near knee
  grad.addColorStop(0.55, '#262d28');
  grad.addColorStop(0.84, '#36332c'); // subtle outdoor shoreline dust/mud patina
  grad.addColorStop(1, '#463f33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle ankle flex ripples & micro-pebbled rubber finish
  for (let y = 0; y < size; y++) {
    const yn = y / size;
    const ripple = yn > 0.55 && yn < 0.85 ? Math.sin(yn * Math.PI * 18) * 0.08 : 0;
    for (let x = 0; x < size; x++) {
      h[y * size + x] = 0.5 + ripple + (rand() - 0.5) * 0.1;
    }
  }
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = (0.68 + rand() * 0.32) * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(92,82,64,0.18)' : 'rgba(28,32,26,0.2)';
    ctx.fillRect(x, y, 2 + rand() * 4, 1 + rand() * 2);
  }

  return {
    map: finalizeColorTex(canvas, 1, 1),
    normal: bakeNormalFromHeight(h, size, 2.4, 1, 1),
  };
}

function makeRealisticFaceTexture(): THREE.CanvasTexture {
  const size = 512;
  const rand = seededRand(8831);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm sun-weathered adult Slavic outdoorsman skin base
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#c79272');
  grad.addColorStop(0.28, '#dba786');
  grad.addColorStop(0.58, '#d49d7b');
  grad.addColorStop(0.84, '#c28c6c');
  grad.addColorStop(1, '#ae795b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic skin pores & tonal variation (prevents flat plastic doll look!)
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.2;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(248,215,190,0.065)' : 'rgba(128,74,52,0.06)';
    ctx.fillRect(x, y, r, r);
  }

  // Sun-weathered warm flush on cheekbones & bridge of nose
  const paintBlush = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
    g.addColorStop(0, `rgba(182,98,74,${alpha})`);
    g.addColorStop(1, 'rgba(182,98,74,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  paintBlush(206, 286, 48, 30, 0.24);
  paintBlush(306, 286, 48, 30, 0.24);
  paintBlush(256, 266, 22, 34, 0.14);

  // Natural hair wrap around back, sides, temples & nape (UV centered at x=256 for front +Z)
  ctx.fillStyle = '#33251a';
  ctx.fillRect(0, 0, 146, 360);
  ctx.fillRect(366, 0, 146, 360);
  ctx.fillRect(0, 0, size, 128);
  // Soft temple hair fades / sideburns
  ctx.fillRect(138, 178, 22, 108);
  ctx.fillRect(352, 178, 22, 108);
  // Fine salt-and-pepper hair strands around nape & sides
  for (let i = 0; i < 650; i++) {
    const x = rand() < 0.5 ? rand() * 148 : 364 + rand() * 148;
    const y = rand() * 355;
    ctx.strokeStyle = rand() < 0.18 ? 'rgba(155,148,136,0.34)' : 'rgba(28,18,12,0.42)';
    ctx.lineWidth = 1.2 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 4, y + 12 + rand() * 18);
    ctx.stroke();
  }

  // Soft brow bone shadow & weathered forehead lines
  const browShadow = ctx.createLinearGradient(0, 200, 0, 248);
  browShadow.addColorStop(0, 'rgba(92,56,38,0.0)');
  browShadow.addColorStop(0.55, 'rgba(92,56,38,0.22)');
  browShadow.addColorStop(1, 'rgba(92,56,38,0.0)');
  ctx.fillStyle = browShadow;
  ctx.fillRect(172, 200, 168, 48);

  // Subtle forehead expression lines
  ctx.strokeStyle = 'rgba(116,72,52,0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(208, 178);
  ctx.quadraticCurveTo(256, 172, 304, 178);
  ctx.moveTo(216, 192);
  ctx.quadraticCurveTo(256, 187, 296, 192);
  ctx.stroke();

  // Realistic coarse fisherman eyebrows (multi-stroke hairs, not thick cartoon markers)
  const drawBrow = (x0: number, x1: number, cy: number, slope: number) => {
    for (let i = 0; i < 34; i++) {
      const t = i / 33;
      const bx = THREE.MathUtils.lerp(x0, x1, t);
      const by = cy + Math.sin(t * Math.PI) * -5 + (t - 0.5) * slope;
      ctx.strokeStyle = rand() < 0.16 ? '#766d62' : '#2d2016';
      ctx.lineWidth = 1.6 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(bx, by + 2);
      ctx.lineTo(bx + (slope > 0 ? 5 : -5), by - 4 + rand() * 2);
      ctx.stroke();
    }
  };
  drawBrow(188, 238, 224, -4);
  drawBrow(274, 324, 224, 4);

  // Realistic recessed eyes (soft sclera, muted grey-hazel iris, hooded eyelid fold, crow's feet)
  const drawEye = (cx: number, cy: number, side: -1 | 1) => {
    // Eye socket AO shadow
    const ao = ctx.createRadialGradient(cx, cy, 4, cx, cy, 26);
    ao.addColorStop(0, 'rgba(72,40,28,0.42)');
    ao.addColorStop(1, 'rgba(72,40,28,0)');
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 26, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slightly shaded realistic sclera (never harsh glowing white)
    ctx.fillStyle = '#ddd4c8';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 1, 13.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris + pupil + subtle catchlight
    ctx.fillStyle = '#4e5d56';
    ctx.beginPath();
    ctx.arc(cx, cy + 1, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#121514';
    ctx.beginPath();
    ctx.arc(cx, cy + 1, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,250,242,0.75)';
    ctx.beginPath();
    ctx.arc(cx + 1.8, cy - 0.8, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash & hooded eyelid crease
    ctx.strokeStyle = '#33221a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy + 2);
    ctx.quadraticCurveTo(cx, cy - 8.5, cx + 14, cy + 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(84,48,32,0.48)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 4);
    ctx.quadraticCurveTo(cx, cy - 12, cx + 15, cy - 4);
    ctx.stroke();

    // Subtle crow's feet lines
    ctx.strokeStyle = 'rgba(110,68,48,0.28)';
    ctx.lineWidth = 1.2;
    const corner = cx + side * 16;
    ctx.beginPath();
    ctx.moveTo(corner, cy + 1);
    ctx.lineTo(corner + side * 10, cy - 4);
    ctx.moveTo(corner, cy + 2);
    ctx.lineTo(corner + side * 11, cy + 2);
    ctx.stroke();
  };
  drawEye(215, 245, -1);
  drawEye(297, 245, 1);

  // Subtle nasolabial folds & nose bridge contour shadow
  ctx.strokeStyle = 'rgba(112,68,48,0.26)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(222, 294);
  ctx.quadraticCurveTo(202, 318, 200, 344);
  ctx.moveTo(290, 294);
  ctx.quadraticCurveTo(310, 318, 312, 344);
  ctx.stroke();

  // Rugged short trimmed salt-and-pepper fisherman beard / stubble across jaw, chin & upper lip
  const beardGrad = ctx.createRadialGradient(256, 368, 14, 256, 358, 96);
  beardGrad.addColorStop(0, 'rgba(48,36,26,0.68)');
  beardGrad.addColorStop(0.6, 'rgba(48,36,26,0.46)');
  beardGrad.addColorStop(1, 'rgba(48,36,26,0)');
  ctx.fillStyle = beardGrad;
  ctx.beginPath();
  ctx.ellipse(256, 366, 86, 62, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 1600; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand());
    const x = 256 + Math.cos(ang) * rad * 76;
    const y = 358 + Math.sin(ang) * rad * 54;
    if (y > 316 && y < 414) {
      ctx.strokeStyle = rand() < 0.2 ? 'rgba(155,148,136,0.4)' : 'rgba(38,26,18,0.48)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 2.5, y + 3.5 + rand() * 3.5);
      ctx.stroke();
    }
  }

  // Natural muted weathered lips peeking beneath mustache
  ctx.fillStyle = '#9c5f4e';
  ctx.beginPath();
  ctx.ellipse(256, 336, 22, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#573127';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(234, 336);
  ctx.quadraticCurveTo(256, 340, 278, 336);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHairTexture(): THREE.CanvasTexture {
  const size = 256;
  const rand = seededRand(4419);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#332419';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1100; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = rand() < 0.18 ? 'rgba(142,135,124,0.45)' : rand() < 0.5 ? 'rgba(20,14,10,0.55)' : 'rgba(78,54,36,0.45)';
    ctx.lineWidth = 1.2 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 4, y + 14 + rand() * 22);
    ctx.stroke();
  }
  return finalizeColorTex(canvas, 2, 1);
}

function makeWatchDialTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#121817';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#9aa8a0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = i % 3 === 0 ? '#a9f0c2' : '#cfd6d2';
    ctx.lineWidth = i % 3 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
    ctx.lineTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d9e6de';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 34);
  ctx.moveTo(64, 64);
  ctx.lineTo(88, 72);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAnglerTextures(maxAniso = 8): AnglerTextureSet {
  const jacket = makeFabricTexturePair([102, 122, 86], {
    size: 512,
    seed: 1207,
    ripstop: true,
    yokeDarken: true,
    centerSeam: true,
    stitchColor: 'rgba(206,196,158,0.44)',
    foldStrength: 0.28,
    normalStrength: 2.5,
  });
  const vest = makeFabricTexturePair([184, 158, 114], {
    size: 512,
    seed: 2311,
    ripstop: true,
    centerSeam: true,
    stitchColor: 'rgba(92,72,46,0.46)',
    foldStrength: 0.22,
    normalStrength: 2.3,
  });
  const pants = makeFabricTexturePair([92, 102, 90], {
    size: 512,
    seed: 3509,
    twill: true,
    centerSeam: true,
    stitchColor: 'rgba(176,178,162,0.34)',
    foldStrength: 0.3,
    normalStrength: 2.4,
  });
  const pack = makeFabricTexturePair([142, 112, 76], {
    size: 512,
    seed: 4723,
    ripstop: false,
    yokeDarken: true,
    centerSeam: false,
    stitchColor: 'rgba(222,202,162,0.46)',
    foldStrength: 0.24,
    normalStrength: 2.8,
  });
  const leather = makeLeatherTexturePair(5813);
  const boot = makeBootTexturePair(6947);
  const faceMap = makeRealisticFaceTexture();
  const hairMap = makeHairTexture();
  const watchDialMap = makeWatchDialTexture();

  const all = [
    jacket.map,
    jacket.normal,
    vest.map,
    vest.normal,
    pants.map,
    pants.normal,
    pack.map,
    pack.normal,
    leather.map,
    leather.normal,
    boot.map,
    boot.normal,
    faceMap,
    hairMap,
    watchDialMap,
  ];
  for (const t of all) {
    t.anisotropy = Math.min(16, maxAniso);
  }

  return {
    jacketMap: jacket.map,
    jacketNormal: jacket.normal,
    vestMap: vest.map,
    vestNormal: vest.normal,
    pantsMap: pants.map,
    pantsNormal: pants.normal,
    packMap: pack.map,
    packNormal: pack.normal,
    leatherMap: leather.map,
    leatherNormal: leather.normal,
    bootMap: boot.map,
    bootNormal: boot.normal,
    faceMap,
    hairMap,
    watchDialMap,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
