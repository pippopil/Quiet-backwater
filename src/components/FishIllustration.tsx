import { useEffect, useRef, useState } from 'react';
import fishPhotoArcticChar from '../assets/fish/arctic_char.jpg';
import fishPhotoAsp from '../assets/fish/asp.jpg';
import fishPhotoBream from '../assets/fish/bream.jpg';
import fishPhotoBurbot from '../assets/fish/burbot.jpg';
import fishPhotoCarp from '../assets/fish/carp.jpg';
import fishPhotoChub from '../assets/fish/chub.jpg';
import fishPhotoDace from '../assets/fish/dace.jpg';
import fishPhotoGrayling from '../assets/fish/grayling.jpg';
import fishPhotoIde from '../assets/fish/ide.jpg';
import fishPhotoRareBeluga from '../assets/fish/rare_beluga.jpg';
import fishPhotoRareBersh from '../assets/fish/rare_bersh_ghost.jpg';
import fishPhotoRareGoldenKoi from '../assets/fish/rare_golden_koi.jpg';
import fishPhotoRareOnegaSalmon from '../assets/fish/rare_onega_salmon.jpg';
import fishPhotoRarePeatEel from '../assets/fish/rare_peat_eel.jpg';
import fishPhotoRarePolarSalmon from '../assets/fish/rare_polar_salmon.jpg';
import fishPhotoRareSterlet from '../assets/fish/rare_sterlet.jpg';
import fishPhotoRoach from '../assets/fish/roach.jpg';
import fishPhotoSleeper from '../assets/fish/sleeper.jpg';
import fishPhotoTench from '../assets/fish/tench.jpg';
import fishPhotoZander from '../assets/fish/zander.jpg';
import fishPhotoAlbinoCatfish from '../assets/images/fish_photo_albino_catfish_1797597332565.jpg';
import fishPhotoBlackPike from '../assets/images/fish_photo_black_pike_1797597332187.jpg';
import fishPhotoCatfish from '../assets/images/fish_photo_catfish_1797593435236.jpg';
import fishPhotoCrucian from '../assets/images/fish_photo_crucian_1797593438353.jpg';
import fishPhotoNelma from '../assets/images/fish_photo_nelma_1797597332422.jpg';
import fishPhotoPerch from '../assets/images/fish_photo_perch_1797593434802.jpg';
import fishPhotoPike from '../assets/images/fish_photo_pike_1797593443432.jpg';
import fishPhotoSturgeon from '../assets/images/fish_photo_sturgeon_1797593433574.jpg';
import fishPhotoTaimen from '../assets/images/fish_photo_taimen_1797597335117.jpg';
import fishPhotoTrout from '../assets/images/fish_photo_trout_1797593435517.jpg';
import fishPhotoRareRiverLamprey from '../assets/images/fish_rare_river_lamprey_1797958448796.jpg';
import fishPhotoRareVolgaVyrezub from '../assets/images/fish_rare_volga_vyrezub_1797958450519.jpg';
import fishPhotoRareLenokRuby from '../assets/images/fish_rare_lenok_ruby_1797958449901.jpg';
import fishPhotoRareSiberianMuksun from '../assets/images/fish_rare_siberian_muksun_1797958449292.jpg';
import fishPhotoRareCaspianShemaya from '../assets/images/fish_rare_caspian_shemaya_1797958451564.jpg';
import fishPhotoRudd from '../assets/images/fish_rudd_1797958450651.jpg';
import fishPhotoBleak from '../assets/images/fish_bleak_1797958473105.jpg';
import fishPhotoGudgeon from '../assets/images/fish_gudgeon_1797958473942.jpg';
import fishPhotoRuffe from '../assets/images/fish_ruffe_1797958473226.jpg';
import fishPhotoCrucianSilver from '../assets/images/fish_crucian_silver_1797958477221.jpg';
import fishPhotoSilverBream from '../assets/images/fish_silver_bream_1797958474356.jpg';
import fishPhotoBlueBream from '../assets/images/fish_blue_bream_1797958474112.jpg';
import fishPhotoSabrefish from '../assets/images/fish_sabrefish_1797958478179.jpg';
import fishPhotoNase from '../assets/images/fish_nase_1797958477027.jpg';
import fishPhotoBarbel from '../assets/images/fish_barbel_1797958537201.jpg';
import fishPhotoGrassCarp from '../assets/images/fish_grass_carp_1797958539233.jpg';
import fishPhotoSilverCarp from '../assets/images/fish_silver_carp_1797958536061.jpg';
import fishPhotoVobla from '../assets/images/fish_vobla_1797958537740.jpg';
import fishPhotoWhitefish from '../assets/images/fish_whitefish_1797958537675.jpg';
import fishPhotoVendace from '../assets/images/fish_vendace_1797958537518.jpg';
import fishPhotoOmul from '../assets/images/fish_omul_1797958538306.jpg';
import fishPhotoSmelt from '../assets/images/fish_smelt_1797958539608.jpg';
import type { FishSpecies } from '../game/types';

interface FishIllustrationProps {
  species: FishSpecies;
  className?: string;
}

const REAL_FISH_PHOTOS: Record<string, string> = {
  crucian: fishPhotoCrucian,
  crucian_silver: fishPhotoCrucianSilver,
  sleeper: fishPhotoSleeper,
  roach: fishPhotoRoach,
  rudd: fishPhotoRudd,
  bleak: fishPhotoBleak,
  gudgeon: fishPhotoGudgeon,
  ruffe: fishPhotoRuffe,
  perch: fishPhotoPerch,
  chub: fishPhotoChub,
  dace: fishPhotoDace,
  tench: fishPhotoTench,
  pike: fishPhotoPike,
  bream: fishPhotoBream,
  silver_bream: fishPhotoSilverBream,
  blue_bream: fishPhotoBlueBream,
  sabrefish: fishPhotoSabrefish,
  nase: fishPhotoNase,
  barbel: fishPhotoBarbel,
  vobla: fishPhotoVobla,
  zander: fishPhotoZander,
  carp: fishPhotoCarp,
  grass_carp: fishPhotoGrassCarp,
  silver_carp: fishPhotoSilverCarp,
  catfish: fishPhotoCatfish,
  asp: fishPhotoAsp,
  ide: fishPhotoIde,
  burbot: fishPhotoBurbot,
  trout: fishPhotoTrout,
  grayling: fishPhotoGrayling,
  whitefish: fishPhotoWhitefish,
  vendace: fishPhotoVendace,
  omul: fishPhotoOmul,
  smelt: fishPhotoSmelt,
  taimen: fishPhotoTaimen,
  sturgeon: fishPhotoSturgeon,
  arctic_char: fishPhotoArcticChar,
  rare_golden_koi: fishPhotoRareGoldenKoi,
  rare_sterlet: fishPhotoRareSterlet,
  rare_peat_eel: fishPhotoRarePeatEel,
  rare_bersh_ghost: fishPhotoRareBersh,
  rare_albino_catfish: fishPhotoAlbinoCatfish,
  rare_black_pike: fishPhotoBlackPike,
  rare_onega_salmon: fishPhotoRareOnegaSalmon,
  rare_nelma: fishPhotoNelma,
  rare_beluga: fishPhotoRareBeluga,
  rare_polar_salmon: fishPhotoRarePolarSalmon,
  rare_river_lamprey: fishPhotoRareRiverLamprey,
  rare_volga_vyrezub: fishPhotoRareVolgaVyrezub,
  rare_lenok_ruby: fishPhotoRareLenokRuby,
  rare_siberian_muksun: fishPhotoRareSiberianMuksun,
  rare_caspian_shemaya: fishPhotoRareCaspianShemaya,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16) || 120;
  const g = parseInt(full.slice(2, 4), 16) || 120;
  const b = parseInt(full.slice(4, 6), 16) || 120;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Draws a rayed translucent fin polygon with organic spine lines and soft dark webbing.
 */
function drawRayedFin(
  ctx: CanvasRenderingContext2D,
  basePts: Array<[number, number]>,
  rayOrigin: [number, number],
  rayTargets: Array<[number, number]>,
  finColor: string,
  alpha = 0.84,
) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(basePts[0][0], basePts[0][1]);
  for (let i = 1; i < basePts.length; i++) {
    ctx.lineTo(basePts[i][0], basePts[i][1]);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(
    rayOrigin[0],
    rayOrigin[1],
    rayTargets[Math.floor(rayTargets.length / 2)][0],
    rayTargets[Math.floor(rayTargets.length / 2)][1],
  );
  grad.addColorStop(0, hexToRgba(finColor, Math.min(1, alpha + 0.1)));
  grad.addColorStop(0.65, hexToRgba(finColor, alpha * 0.78));
  grad.addColorStop(1, 'rgba(22, 26, 22, 0.45)');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.clip();
  ctx.strokeStyle = 'rgba(18, 22, 18, 0.35)';
  ctx.lineWidth = 1.6;
  for (const [tx, ty] of rayTargets) {
    ctx.beginPath();
    ctx.moveTo(rayOrigin[0], rayOrigin[1]);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 250, 232, 0.18)';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < rayTargets.length; i += 2) {
    const [tx, ty] = rayTargets[i];
    ctx.beginPath();
    ctx.moveTo(rayOrigin[0], rayOrigin[1]);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }
  ctx.restore();
}

function buildFishBodyPath(ctx: CanvasRenderingContext2D, species: FishSpecies) {
  ctx.beginPath();
  if (species.bodyShape === 'deep') {
    ctx.moveTo(500, 124);
    ctx.bezierCurveTo(464, 60, 356, 32, 256, 40);
    ctx.bezierCurveTo(172, 48, 108, 88, 68, 124);
    ctx.bezierCurveTo(108, 168, 184, 208, 272, 210);
    ctx.bezierCurveTo(368, 212, 464, 180, 500, 124);
  } else if (species.bodyShape === 'fusiform') {
    ctx.moveTo(516, 124);
    ctx.bezierCurveTo(472, 76, 372, 56, 272, 60);
    ctx.bezierCurveTo(180, 64, 108, 94, 64, 124);
    ctx.bezierCurveTo(108, 156, 184, 184, 276, 188);
    ctx.bezierCurveTo(376, 192, 472, 168, 516, 124);
  } else if (species.bodyShape === 'elongated') {
    ctx.moveTo(536, 124);
    ctx.bezierCurveTo(484, 84, 396, 70, 292, 74);
    ctx.bezierCurveTo(192, 78, 116, 96, 60, 124);
    ctx.bezierCurveTo(116, 152, 196, 172, 296, 174);
    ctx.bezierCurveTo(400, 176, 488, 160, 536, 124);
  } else if (species.bodyShape === 'perch') {
    ctx.moveTo(508, 126);
    ctx.bezierCurveTo(460, 68, 372, 44, 288, 52);
    ctx.bezierCurveTo(192, 60, 112, 92, 68, 126);
    ctx.bezierCurveTo(112, 160, 192, 192, 284, 194);
    ctx.bezierCurveTo(380, 196, 468, 172, 508, 126);
  } else if (species.bodyShape === 'catfish') {
    ctx.moveTo(528, 120);
    ctx.bezierCurveTo(484, 72, 408, 68, 324, 80);
    ctx.bezierCurveTo(220, 94, 124, 104, 40, 124);
    ctx.bezierCurveTo(124, 148, 220, 168, 332, 172);
    ctx.bezierCurveTo(420, 176, 492, 164, 528, 120);
  } else {
    // sturgeon
    ctx.moveTo(548, 128);
    ctx.bezierCurveTo(508, 96, 428, 80, 328, 80);
    ctx.bezierCurveTo(220, 80, 124, 100, 48, 126);
    ctx.bezierCurveTo(124, 152, 224, 164, 336, 164);
    ctx.bezierCurveTo(436, 164, 508, 152, 548, 128);
  }
  ctx.closePath();
}

function paintPhotorealFishCanvas(canvas: HTMLCanvasElement, species: FishSpecies) {
  const W = 572;
  const H = 248;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Dark wet slate river stone studio backdrop (matching macro photo specimens)
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 28, W * 0.5, H * 0.5, W * 0.65);
  bg.addColorStop(0, '#222d28');
  bg.addColorStop(0.55, '#131b18');
  bg.addColorStop(1, '#090f0c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Organic wet stone grain & subtle damp sheen patches
  for (let i = 0; i < 420; i++) {
    const s = Math.sin(i * 19.7 + species.id.length * 7.3) * 43758.54;
    const fx = (s - Math.floor(s)) * W;
    const fy = (Math.sin(i * 31.1) * 0.5 + 0.5) * H;
    const r = 1 + (i % 4) * 1.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(210, 230, 220, 0.045)' : 'rgba(4, 8, 6, 0.16)';
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground contact shadow beneath the wet fish
  ctx.save();
  const sh = ctx.createRadialGradient(W * 0.52, H * 0.72, 16, W * 0.52, H * 0.72, W * 0.44);
  sh.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  sh.addColorStop(0.7, 'rgba(0, 0, 0, 0.34)');
  sh.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(W * 0.52, H * 0.74, W * 0.4, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Caudal, Dorsal, Adipose, Anal & Pelvic rayed fins
  if (species.bodyShape === 'catfish') {
    drawRayedFin(
      ctx,
      [
        [68, 124],
        [32, 96],
        [14, 110],
        [12, 126],
        [24, 146],
        [68, 124],
      ],
      [64, 124],
      [
        [30, 100],
        [18, 112],
        [16, 125],
        [22, 138],
        [32, 144],
      ],
      species.finColor,
      0.9,
    );
    drawRayedFin(
      ctx,
      [
        [356, 78],
        [372, 52],
        [398, 56],
        [404, 76],
      ],
      [378, 78],
      [
        [374, 56],
        [386, 56],
        [398, 62],
      ],
      species.finColor,
    );
    drawRayedFin(
      ctx,
      [
        [84, 136],
        [164, 188],
        [292, 196],
        [364, 168],
      ],
      [220, 164],
      Array.from({ length: 12 }, (_, k) => [105 + k * 22, 188]),
      species.finColor,
      0.86,
    );
  } else if (species.bodyShape === 'sturgeon') {
    drawRayedFin(
      ctx,
      [
        [68, 126],
        [8, 48],
        [28, 96],
        [32, 128],
        [24, 168],
        [68, 126],
      ],
      [62, 126],
      [
        [16, 58],
        [22, 86],
        [28, 114],
        [30, 142],
        [26, 162],
      ],
      species.finColor,
      0.92,
    );
    drawRayedFin(
      ctx,
      [
        [144, 92],
        [168, 56],
        [204, 60],
        [216, 88],
      ],
      [176, 90],
      [
        [170, 58],
        [182, 58],
        [194, 60],
        [204, 64],
      ],
      species.finColor,
    );
    drawRayedFin(
      ctx,
      [
        [144, 164],
        [168, 208],
        [216, 208],
        [228, 172],
      ],
      [186, 168],
      [
        [170, 204],
        [188, 208],
        [208, 204],
      ],
      species.finColor,
    );
  } else {
    // Classic forked caudal fin
    drawRayedFin(
      ctx,
      [
        [76, 124],
        [16, 62],
        [32, 102],
        [34, 124],
        [32, 148],
        [16, 186],
      ],
      [72, 124],
      [
        [20, 68],
        [24, 86],
        [28, 104],
        [32, 124],
        [28, 144],
        [24, 162],
        [20, 180],
      ],
      species.finColor,
      0.88,
    );

    // Dorsal fin
    const dorsalPts: Array<[number, number]> =
      species.id === 'grayling'
        ? [
            [192, 76],
            [244, 10],
            [348, 10],
            [376, 74],
          ]
        : species.id === 'rare_black_pike' || species.id === 'pike'
          ? [
              [128, 92],
              [156, 56],
              [200, 56],
              [216, 84],
            ]
          : species.bodyShape === 'perch'
            ? [
                [204, 62],
                [240, 20],
                [300, 20],
                [328, 52],
                [348, 24],
                [380, 24],
                [416, 64],
              ]
            : [
                [240, 54],
                [276, 14],
                [338, 18],
                [362, 58],
              ];
    drawRayedFin(
      ctx,
      dorsalPts,
      [dorsalPts[0][0] + 60, dorsalPts[0][1] + 4],
      Array.from({ length: 8 }, (_, k) => [
        dorsalPts[1][0] + (k / 7) * (dorsalPts[dorsalPts.length - 1][0] - dorsalPts[1][0]),
        dorsalPts[1][1] + 6,
      ]),
      species.finColor,
      0.86,
    );

    if (species.hasAdiposeFin) {
      drawRayedFin(
        ctx,
        [
          [136, 90],
          [148, 68],
          [172, 70],
          [176, 90],
        ],
        [156, 90],
        [[154, 72], [164, 72]],
        species.backColor,
        0.92,
      );
    }

    // Anal & pelvic fins
    drawRayedFin(
      ctx,
      [
        [144, 164],
        [168, 208],
        [216, 208],
        [228, 172],
      ],
      [186, 168],
      [
        [170, 204],
        [188, 208],
        [208, 204],
      ],
      species.finColor,
      0.85,
    );
    drawRayedFin(
      ctx,
      [
        [284, 172],
        [304, 214],
        [348, 210],
        [356, 176],
      ],
      [320, 174],
      [
        [308, 210],
        [324, 212],
        [340, 208],
      ],
      species.finColor,
      0.86,
    );
  }

  // 3. Main 3D-shaded wet fish body
  ctx.save();
  buildFishBodyPath(ctx, species);
  const bodyGrad = ctx.createLinearGradient(0, 40, 0, 206);
  bodyGrad.addColorStop(0, species.backColor);
  bodyGrad.addColorStop(0.26, species.backColor);
  bodyGrad.addColorStop(0.52, species.flankColor);
  bodyGrad.addColorStop(0.82, species.bellyColor);
  bodyGrad.addColorStop(1, hexToRgba(species.bellyColor, 0.94));
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.clip();

  // Horizontal head-to-tail ambient volume shading & natural dorsal shadow falloff
  const horizShade = ctx.createLinearGradient(56, 0, 530, 0);
  horizShade.addColorStop(0, 'rgba(6, 10, 8, 0.28)');
  horizShade.addColorStop(0.2, 'rgba(0, 0, 0, 0.04)');
  horizShade.addColorStop(0.75, 'rgba(255, 250, 235, 0.06)');
  horizShade.addColorStop(1, 'rgba(8, 12, 10, 0.22)');
  ctx.fillStyle = horizShade;
  ctx.fillRect(40, 20, 520, 210);

  // Soft 3D cylindrical rib shading (upper highlight + lower belly shadow occlusion)
  const specBand = ctx.createLinearGradient(0, 54, 0, 175);
  specBand.addColorStop(0, 'rgba(0, 0, 0, 0.22)');
  specBand.addColorStop(0.32, 'rgba(255, 255, 255, 0.22)');
  specBand.addColorStop(0.52, 'rgba(255, 252, 240, 0.06)');
  specBand.addColorStop(0.82, 'rgba(0, 0, 0, 0.26)');
  specBand.addColorStop(1, 'rgba(0, 0, 0, 0.52)');
  ctx.fillStyle = specBand;
  ctx.fillRect(40, 20, 520, 210);

  // Subtle organic skin mottling / micro-grain so flank never looks flat or plastic
  for (let m = 0; m < 130; m++) {
    const s1 = Math.sin(m * 14.3 + species.id.length * 3.7) * 43758.54;
    const s2 = Math.sin(m * 29.1 + 4.2) * 43758.54;
    const mx = 75 + (s1 - Math.floor(s1)) * 395;
    const my = 48 + (s2 - Math.floor(s2)) * 124;
    const mr = 3 + (m % 6) * 2.2;
    ctx.fillStyle = m % 2 === 0 ? 'rgba(18, 22, 14, 0.07)' : 'rgba(255, 248, 225, 0.055)';
    ctx.beginPath();
    ctx.ellipse(mx, my, mr * 1.4, mr * 0.75, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Species markings: vertical bars, spots, marbling, bony scutes, or shimmering diamond scales!
  if (species.pattern === 'scales') {
    const scaleW = species.bodyShape === 'deep' ? 13 : 10.5;
    const scaleH = species.bodyShape === 'deep' ? 12 : 9.5;
    for (let row = 0; row < 16; row++) {
      const sy = 36 + row * scaleH;
      const xOffset = (row % 2) * (scaleW * 0.5);
      for (let col = 0; col < 36; col++) {
        const sx = 64 + col * scaleW + xOffset;
        if (sx > 428) continue;
        // Scale pocket shadow + pearlescent edge reflection
        ctx.beginPath();
        ctx.arc(sx, sy, scaleW * 0.54, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.strokeStyle = 'rgba(14, 18, 14, 0.34)';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx - 1.3, sy - 1.0, scaleW * 0.42, -Math.PI * 0.35, Math.PI * 0.28);
        ctx.strokeStyle = 'rgba(255, 248, 225, 0.32)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
    }
  } else if (species.pattern === 'stripes') {
    for (const bx of [164, 208, 252, 296, 340, 384, 420]) {
      ctx.beginPath();
      ctx.moveTo(bx, 34);
      ctx.quadraticCurveTo(bx - 10, 96, bx + 6, 152);
      ctx.strokeStyle = 'rgba(18, 24, 16, 0.44)';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  } else if (species.pattern === 'spots') {
    for (let i = 0; i < 56; i++) {
      const h1 = Math.sin(i * 12.7 + species.id.length * 5.1) * 43758.54;
      const h2 = Math.sin(i * 23.3 + 9.4) * 43758.54;
      const px = 86 + (h1 - Math.floor(h1)) * 348;
      const py = 54 + (h2 - Math.floor(h2)) * 88;
      const pr = 2.0 + (i % 4) * 1.1;
      if (species.id === 'trout' || species.id === 'rare_onega_salmon' || species.id === 'rare_polar_salmon') {
        if (i % 4 === 0 && py > 88) {
          ctx.fillStyle = 'rgba(255, 245, 235, 0.65)';
          ctx.beginPath();
          ctx.arc(px, py, pr + 1.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(218, 62, 42, 0.9)';
          ctx.beginPath();
          ctx.arc(px, py, pr * 0.95, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(24, 24, 22, 0.72)';
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (species.id === 'rare_black_pike' || species.id === 'pike') {
        ctx.fillStyle = species.id === 'rare_black_pike' ? 'rgba(232, 198, 92, 0.72)' : 'rgba(222, 230, 168, 0.66)';
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 1.5, pr * 0.85, 0.25, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = species.id === 'arctic_char' ? 'rgba(250, 214, 178, 0.78)' : 'rgba(28, 24, 22, 0.66)';
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (species.pattern === 'marbled') {
    for (let i = 0; i < 24; i++) {
      const mx = 88 + i * 16;
      const my = 96 + Math.sin(i * 1.9) * 28;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(14, 18, 12, 0.32)' : 'rgba(128, 118, 86, 0.22)';
      ctx.beginPath();
      ctx.ellipse(mx, my, 20, 11, 0.4 + (i % 3) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species.pattern === 'plates') {
    for (let x = 136; x <= 424; x += 26) {
      for (const [sy, size] of [
        [82, 8],
        [124, 9.5],
      ] as Array<[number, number]>) {
        ctx.beginPath();
        ctx.moveTo(x - size, sy);
        ctx.lineTo(x + 2, sy - size * 0.7);
        ctx.lineTo(x + size, sy);
        ctx.lineTo(x + 2, sy + size * 0.5);
        ctx.closePath();
        ctx.fillStyle = '#d4d8cc';
        ctx.fill();
        ctx.strokeStyle = 'rgba(24, 28, 24, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }

  // Wet glistening lateral mucus highlight + faint anatomical lateral line
  ctx.beginPath();
  ctx.moveTo(92, 124);
  ctx.quadraticCurveTo(272, 112, 420, 118);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const gloss = ctx.createLinearGradient(110, 68, 430, 95);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gloss.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.strokeStyle = gloss;
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(124, 84);
  ctx.quadraticCurveTo(300, 56, 456, 90);
  ctx.stroke();

  // Sharp studio rim-light along dorsal crest
  ctx.strokeStyle = 'rgba(245, 252, 245, 0.22)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(100, 98);
  ctx.quadraticCurveTo(275, 42, 465, 86);
  ctx.stroke();
  ctx.restore();

  // Soft natural body outline (avoid cartoon ink stroke)
  ctx.save();
  buildFishBodyPath(ctx, species);
  ctx.strokeStyle = 'rgba(8, 12, 10, 0.62)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // 4. Sculpted 3D Operculum (Gill Plate) + Cheek Shading + Pectoral Fin + Barbels + Glassy Eye
  const eyeX = species.bodyShape === 'sturgeon' ? 472 : species.bodyShape === 'elongated' ? 468 : 448;
  const eyeY = species.bodyShape === 'catfish' ? 112 : 110;

  ctx.save();
  const gillGrad = ctx.createRadialGradient(eyeX - 18, eyeY + 8, 4, eyeX - 18, eyeY + 8, 44);
  gillGrad.addColorStop(0, 'rgba(255, 250, 235, 0.16)');
  gillGrad.addColorStop(0.75, 'rgba(18, 24, 18, 0.12)');
  gillGrad.addColorStop(1, 'rgba(8, 12, 10, 0.42)');
  ctx.fillStyle = gillGrad;
  ctx.beginPath();
  ctx.ellipse(eyeX - 24, eyeY + 12, 24, 34, 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(eyeX - 36, 84);
  ctx.bezierCurveTo(eyeX - 56, 112, eyeX - 52, 144, eyeX - 28, 164);
  ctx.strokeStyle = 'rgba(12, 16, 14, 0.82)';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 250, 232, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Pectoral fin right behind gill cover
  drawRayedFin(
    ctx,
    [
      [eyeX - 44, 144],
      [eyeX - 88, 168],
      [eyeX - 86, 194],
      [eyeX - 38, 174],
    ],
    [eyeX - 44, 152],
    [
      [eyeX - 84, 172],
      [eyeX - 84, 182],
      [eyeX - 78, 190],
    ],
    species.finColor,
    0.9,
  );

  // Whiskers / barbels
  if (species.hasBarbels) {
    ctx.save();
    ctx.strokeStyle = species.id === 'rare_albino_catfish' ? '#e6cfc0' : '#3a3c32';
    ctx.lineWidth = species.bodyShape === 'catfish' ? 3.4 : 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (species.bodyShape === 'catfish') {
      ctx.moveTo(512, 128);
      ctx.bezierCurveTo(544, 156, 552, 192, 532, 224);
      ctx.moveTo(504, 136);
      ctx.bezierCurveTo(524, 164, 520, 188, 496, 204);
    } else {
      ctx.moveTo(496, 136);
      ctx.bezierCurveTo(508, 152, 512, 164, 500, 172);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Mouth jaw ridge
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(eyeX + 36, 128);
  ctx.quadraticCurveTo(eyeX + 16, 136, eyeX + 4, 132);
  ctx.strokeStyle = 'rgba(12, 16, 14, 0.85)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  // Multi-ring photographic glassy eye
  ctx.save();
  const irisGrad = ctx.createRadialGradient(eyeX - 2, eyeY - 2, 2, eyeX, eyeY, 11.5);
  irisGrad.addColorStop(0, species.id === 'roach' ? '#e86832' : '#f2df96');
  irisGrad.addColorStop(0.7, species.id === 'roach' ? '#a63318' : '#b29b4e');
  irisGrad.addColorStop(1, '#1a1e1c');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0e1210';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#0a0c0c';
  ctx.beginPath();
  ctx.arc(eyeX + 1.4, eyeY, 6.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.beginPath();
  ctx.arc(eyeX + 3.4, eyeY - 2.8, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.beginPath();
  ctx.arc(eyeX - 2.2, eyeY + 3.0, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Photorealistic Wildlife Specimen Renderer for all 30 Eurasian & rare fish species:
 * pairs real macro studio specimen photographs with a HiDPI procedural scale-shader canvas
 * so every catch reveal & diary card looks genuinely lifelike on wet dark river stone.
 */
export function FishIllustration({ species, className = 'w-full h-24' }: FishIllustrationProps) {
  const realPhoto = REAL_FISH_PHOTOS[species.id];
  const [imgFailed, setImgFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const showPhoto = Boolean(realPhoto && !imgFailed);

  useEffect(() => {
    if (showPhoto) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    paintPhotorealFishCanvas(canvas, species);
  }, [species, showPhoto]);

  if (showPhoto && realPhoto) {
    return (
      <div
        className={`relative overflow-hidden rounded-lg bg-[#0c1410] ${className}`}
        role="img"
        aria-label={`${species.name} (${species.latinName})`}
      >
        <img
          src={realPhoto}
          alt={species.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center select-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 shadow-[inset_0_0_22px_rgba(9,15,12,0.85)]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-lg bg-[#0c1410] ${className}`}
      role="img"
      aria-label={`${species.name} (${species.latinName})`}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full object-cover object-center block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 shadow-[inset_0_0_22px_rgba(9,15,12,0.85)]"
      />
    </div>
  );
}
