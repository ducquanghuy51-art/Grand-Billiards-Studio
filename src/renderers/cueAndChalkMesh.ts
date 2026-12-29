/**
 * Bespoke Handcrafted 3D Championship Cue Stick (5 Custom Maker Skins)
 * + Sculpted Master Pro Chalk Cube (paper label & worn concave tip crater)
 * + Zero-GC Soft-Sprite Chalk Dust Particle Pool
 *
 * Cue anatomy (tip sits at x = 0, butt extends backward along -X to x = -1.478m):
 *  1. Domed Kamui layered pigskin tip (live chalk-tint blending) + carbon fiber tip pad
 *  2. Translucent Juma/Ivory phenolic ferrule + dark fiber wafer
 *  3. True Pro-Taper LatheGeometry shaft (AAA Birdseye/Curly Maple or 3K Low-Deflection Carbon)
 *  4. Precision machined metallic joint collar + checkered silver/ebony railroad ringwork
 *  5. Mirror-lacquered custom-spliced forearm (4-point flame veneers / pearl inlays / 24K gold filigree / stealth carbon)
 *  6. Tactile textured grip wrap (woven Irish linen / pebbled leather / perforated sport grip)
 *  7. Matching inlaid butt sleeve + engraved championship butt cap + stepped rubber bumper
 */

import * as THREE from 'three';
import { CUE_SKINS, CueSkinId } from '../themes/venueThemes';

interface DustParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const MAX_DUST_PARTICLES = 48;

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Build a smooth LatheGeometry oriented along -X (profile y=0 -> x=0 tip, y=L -> x=-L butt) */
function buildCueLathe(points: Array<[number, number]>, radialSegs = 28): THREE.LatheGeometry {
  const vecs = points.map(([r, distFromTip]) => new THREE.Vector2(Math.max(0.0001, r), distFromTip));
  const geo = new THREE.LatheGeometry(vecs, radialSegs);
  // Rotate +PI/2 around Z: (x, y, z) -> (-y, x, z), preserving outward winding!
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Procedural layered pigskin leather texture for cue tip sidewall */
function createTipLeatherTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(0, 0, W, H);

  // Authentic 8-layer compressed Kamui pigskin horizontal laminations
  for (let i = 0; i < 8; i++) {
    const y = (i / 8) * H;
    const h = H / 8;
    ctx.fillStyle = i % 2 === 0 ? '#68442a' : '#4a2e1a';
    ctx.fillRect(0, y, W, h);
    ctx.fillStyle = 'rgba(20, 10, 4, 0.45)';
    ctx.fillRect(0, y, W, 1.5);
  }
  // Subtle powdery blue chalk dusting bleeding slightly onto upper layers
  const chalkFade = ctx.createLinearGradient(0, 0, 0, H * 0.55);
  chalkFade.addColorStop(0, 'rgba(42, 128, 224, 0.55)');
  chalkFade.addColorStop(1, 'rgba(42, 128, 224, 0)');
  ctx.fillStyle = chalkFade;
  ctx.fillRect(0, 0, W, H * 0.55);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural AAA Curly/Birdseye Canadian Maple OR 3K Twill Low-Deflection Carbon shaft textures */
function createShaftTextures(
  skinId: CueSkinId,
  maxAnisotropy: number
): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  const skin = CUE_SKINS[skinId];

  if (skinId === 'carbon_pro') {
    // Low-Deflection Carbon Fiber Shaft (Revo/Ignite style: ultra-fine 3K diagonal twill + vault ring near ferrule)
    ctx.fillStyle = '#171b22';
    ctx.fillRect(0, 0, W, H);
    const cell = 8;
    for (let y = 0; y < H; y += cell) {
      const r = Math.floor(y / cell);
      for (let x = 0; x < W; x += cell) {
        const c = Math.floor(x / cell);
        const horiz = (c + r) % 4 < 2;
        ctx.fillStyle = horiz ? 'rgba(255,255,255,0.085)' : 'rgba(0,0,0,0.28)';
        ctx.fillRect(x, y, cell - 0.8, cell - 0.8);
      }
    }
    for (let y = 0; y < 256; y += 4) {
      const r = Math.floor(y / 4);
      for (let x = 0; x < 256; x += 4) {
        const c = Math.floor(x / 4);
        bctx.fillStyle = (c + r) % 4 < 2 ? '#9c9c9c' : '#6c6c6c';
        bctx.fillRect(x, y, 3.5, 3.5);
      }
    }
    // Crisp cyan-silver precision vault ring near ferrule end (v=0 is tip end in LatheGeometry, y=H is v=0 on canvas)
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, H - 14, W, 6);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, H - 20, W, 3);
  } else {
    // AAA Hard Rock Canadian Maple with warm curly tiger-flame chatoyance & fine grain
    ctx.fillStyle = skin.shaftHex;
    ctx.fillRect(0, 0, W, H);

    // Longitudinal straight maple grain lines (running along Y = shaft length)
    for (let x = 0; x < W; x += 2) {
      const wave = Math.sin(x * 0.085) * 0.5 + 0.5;
      const fine = Math.sin(x * 0.31 + 1.4) * 0.5 + 0.5;
      const blend = wave * 0.65 + fine * 0.35;
      ctx.fillStyle =
        blend > 0.5
          ? `rgba(128, 86, 42, ${((blend - 0.5) * 0.16).toFixed(3)})`
          : `rgba(255, 246, 224, ${((0.5 - blend) * 0.14).toFixed(3)})`;
      ctx.fillRect(x, 0, 2, H);

      const bv = Math.floor(118 + blend * 22);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x * 0.5, 0, 1, 256);
    }

    // Subtle transverse curly maple "flame" shimmer bands
    for (let y = 0; y < H; y += 6) {
      const shimmer = Math.sin(y * 0.19) * 0.5 + 0.5;
      ctx.fillStyle = `rgba(255, 240, 200, ${(shimmer * 0.045).toFixed(3)})`;
      ctx.fillRect(0, y, W, 4);
    }

    // Authentic subtle pro blue chalk patina in the first ~10cm behind the ferrule (y near H)
    const patina = ctx.createLinearGradient(0, H, 0, H * 0.84);
    patina.addColorStop(0, 'rgba(65, 132, 205, 0.14)');
    patina.addColorStop(1, 'rgba(65, 132, 205, 0)');
    ctx.fillStyle = patina;
    ctx.fillRect(0, H * 0.84, W, H * 0.16);
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

/** Procedural Checkered Silver / Gold / Ebony Railroad Ringwork Texture */
function createRingworkTexture(accentHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const W = 512;
  const H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f1014';
  ctx.fillRect(0, 0, W, H);

  // Top & bottom thin gleaming metal rails
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 6, W, 7);
  ctx.fillRect(0, H - 13, W, 7);

  // 16 precision inlaid railroad dashes around the circumference
  const dashes = 16;
  const slotW = W / dashes;
  for (let i = 0; i < dashes; i++) {
    ctx.fillStyle = i % 2 === 0 ? accentHex : '#f5eedc';
    ctx.fillRect(i * slotW + 5, 19, slotW - 10, H - 38);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural 1024x512 Bespoke Custom Cue Maker Forearm & Butt Sleeve Texture!
 * NOTE on LatheGeometry UV orientation:
 *   v = 0 (canvas bottom y = H) -> front end (toward tip/joint)
 *   v = 1 (canvas top y = 0) -> rear end (toward wrap/butt)
 */
function createForearmAndButtTexture(
  skinId: CueSkinId,
  isButtSleeve: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const skin = CUE_SKINS[skinId];

  // 1. Rich wood / lacquer / carbon base
  ctx.fillStyle = skin.forearmHex;
  ctx.fillRect(0, 0, W, H);

  if (skinId === 'carbon_pro') {
    // 2x2 diagonal twill carbon fiber forearm base
    const cell = 12;
    for (let y = 0; y < H; y += cell) {
      const r = Math.floor(y / cell);
      for (let x = 0; x < W; x += cell) {
        const c = Math.floor(x / cell);
        ctx.fillStyle = (c + r) % 4 < 2 ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.24)';
        ctx.fillRect(x, y, cell - 1, cell - 1);
      }
    }
    // 4 machined electric-cyan & brushed-titanium stealth chevrons
    const count = 4;
    const seg = W / count;
    for (let i = 0; i < count; i++) {
      const cx = (i + 0.5) * seg;
      ctx.save();
      if (!isButtSleeve) {
        // Sharp pointing metallic stealth spear pointing toward joint (y = H)
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.88);
        ctx.lineTo(cx + 46, H * 0.14);
        ctx.lineTo(cx, H * 0.24);
        ctx.lineTo(cx - 46, H * 0.14);
        ctx.closePath();
        ctx.fillStyle = '#242b36';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();

        // Inner titanium dart
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.74);
        ctx.lineTo(cx + 16, H * 0.28);
        ctx.lineTo(cx, H * 0.34);
        ctx.lineTo(cx - 16, H * 0.28);
        ctx.closePath();
        ctx.fillStyle = '#94a3b8';
        ctx.fill();
      } else {
        // Matching butt sleeve cyan-titanium geometric window
        ctx.fillStyle = '#1e2530';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.fillRect(cx - 44, H * 0.22, 88, H * 0.56);
        ctx.strokeRect(cx - 44, H * 0.22, 88, H * 0.56);

        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.30);
        ctx.lineTo(cx + 18, H * 0.5);
        ctx.lineTo(cx, H * 0.70);
        ctx.lineTo(cx - 18, H * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  } else if (skinId === 'classic_maple') {
    // Hand-rubbed Cocobolo / Rosewood grain + 4 classic spliced maple points with triple flame veneers!
    for (let x = 0; x < W; x += 2) {
      const g = Math.sin(x * 0.09 + Math.sin(x * 0.025) * 4) * 0.5 + 0.5;
      ctx.fillStyle = g > 0.5 ? `rgba(18, 4, 2, ${(g - 0.5) * 0.42})` : `rgba(218, 128, 72, ${(0.5 - g) * 0.16})`;
      ctx.fillRect(x, 0, 2, H);
    }

    const points = 4;
    const seg = W / points;
    for (let i = 0; i < points; i++) {
      const cx = (i + 0.5) * seg;
      if (!isButtSleeve) {
        // Layered 4-veneer classic spliced point pointing toward joint (y = H)
        const veneers: Array<{ w: number; tipY: number; color: string }> = [
          { w: 72, tipY: H * 0.90, color: '#141110' }, // Ebony outer veneer
          { w: 62, tipY: H * 0.85, color: '#b42318' }, // Crimson flame veneer
          { w: 52, tipY: H * 0.80, color: '#d9a441' }, // Gold veneer
          { w: 42, tipY: H * 0.74, color: '#f0dec0' }, // Birdseye Maple core
        ];
        for (const v of veneers) {
          ctx.beginPath();
          ctx.moveTo(cx, v.tipY);
          ctx.lineTo(cx + v.w, 0);
          ctx.lineTo(cx - v.w, 0);
          ctx.closePath();
          ctx.fillStyle = v.color;
          ctx.fill();
        }
        // Inlaid mother-of-pearl diamond inside each maple point
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.48);
        ctx.lineTo(cx + 16, H * 0.30);
        ctx.lineTo(cx, H * 0.12);
        ctx.lineTo(cx - 16, H * 0.30);
        ctx.closePath();
        ctx.fillStyle = '#fdf9ee';
        ctx.fill();
        ctx.strokeStyle = '#d4ab59';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        // Matching Cocobolo butt windows framed in ivory & gold with pearl diamonds
        ctx.fillStyle = '#f0dec0';
        ctx.fillRect(cx - 46, H * 0.20, 92, H * 0.60);
        ctx.strokeStyle = '#d4ab59';
        ctx.lineWidth = 4;
        ctx.strokeRect(cx - 46, H * 0.20, 92, H * 0.60);

        ctx.fillStyle = '#5a2b18';
        ctx.fillRect(cx - 34, H * 0.28, 68, H * 0.44);

        ctx.beginPath();
        ctx.moveTo(cx, H * 0.34);
        ctx.lineTo(cx + 16, H * 0.50);
        ctx.lineTo(cx, H * 0.66);
        ctx.lineTo(cx - 16, H * 0.50);
        ctx.closePath();
        ctx.fillStyle = '#fdf9ee';
        ctx.fill();
      }
    }
  } else if (skinId === 'pearl_inlay') {
    // Jet-black Gaboon Ebony with 6 ornate iridescent Mother-of-Pearl & Turquoise spear inlays
    for (let x = 0; x < W; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.18)';
      ctx.fillRect(x, 0, 2, H);
    }
    const count = 6;
    const seg = W / count;
    for (let i = 0; i < count; i++) {
      const cx = (i + 0.5) * seg;
      const pearlGrad = ctx.createLinearGradient(cx - 24, 0, cx + 24, H);
      pearlGrad.addColorStop(0, '#e0f2fe');
      pearlGrad.addColorStop(0.45, '#f8fafc');
      pearlGrad.addColorStop(0.75, '#bae6fd');
      pearlGrad.addColorStop(1, '#e2e8f0');

      if (!isButtSleeve) {
        // Long floating mother-of-pearl spear with silver outline
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.88);
        ctx.lineTo(cx + 22, H * 0.36);
        ctx.lineTo(cx, H * 0.14);
        ctx.lineTo(cx - 22, H * 0.36);
        ctx.closePath();
        ctx.fillStyle = pearlGrad;
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Inner turquoise-abalone jewel
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.58);
        ctx.lineTo(cx + 9, H * 0.38);
        ctx.lineTo(cx, H * 0.24);
        ctx.lineTo(cx - 9, H * 0.38);
        ctx.closePath();
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      } else {
        // Matching floating pearl diamond rosette on butt sleeve
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.18);
        ctx.lineTo(cx + 28, H * 0.50);
        ctx.lineTo(cx, H * 0.82);
        ctx.lineTo(cx - 28, H * 0.50);
        ctx.closePath();
        ctx.fillStyle = pearlGrad;
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, H * 0.50, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }
    }
  } else if (skinId === 'golden_dragon') {
    // Imperial Crimson Urushi Lacquer with 24K Gold-Leaf Filigree & Imperial Scale Medallions
    const lacqGrad = ctx.createLinearGradient(0, 0, 0, H);
    lacqGrad.addColorStop(0, '#3b0a0e');
    lacqGrad.addColorStop(0.5, '#66141b');
    lacqGrad.addColorStop(1, '#3b0a0e');
    ctx.fillStyle = lacqGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle gilded imperial scale trellis across the lacquer
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.20)';
    ctx.lineWidth = 2;
    for (let y = 0; y < H + 32; y += 28) {
      for (let x = 0; x < W + 48; x += 48) {
        const ox = ((y / 28) | 0) % 2 === 0 ? 0 : 24;
        ctx.beginPath();
        ctx.arc(x + ox, y, 22, 0, Math.PI);
        ctx.stroke();
      }
    }

    // 4 blazing 24K Gold-Leaf Imperial Spears & Cloud Filigree
    const count = 4;
    const seg = W / count;
    for (let i = 0; i < count; i++) {
      const cx = (i + 0.5) * seg;
      const goldGrad = ctx.createLinearGradient(cx - 30, 0, cx + 30, H);
      goldGrad.addColorStop(0, '#b8861e');
      goldGrad.addColorStop(0.5, '#ffe07d');
      goldGrad.addColorStop(1, '#c79325');

      if (!isButtSleeve) {
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.90);
        ctx.lineTo(cx + 38, H * 0.10);
        ctx.lineTo(cx, H * 0.22);
        ctx.lineTo(cx - 38, H * 0.10);
        ctx.closePath();
        ctx.fillStyle = '#190b0c';
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = goldGrad;
        ctx.stroke();

        // Inner golden flame dart
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.76);
        ctx.lineTo(cx + 14, H * 0.26);
        ctx.lineTo(cx, H * 0.34);
        ctx.lineTo(cx - 14, H * 0.26);
        ctx.closePath();
        ctx.fillStyle = goldGrad;
        ctx.fill();
      } else {
        ctx.strokeStyle = goldGrad;
        ctx.lineWidth = 5;
        ctx.strokeRect(cx - 46, H * 0.20, 92, H * 0.60);
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.28);
        ctx.lineTo(cx + 22, H * 0.50);
        ctx.lineTo(cx, H * 0.72);
        ctx.lineTo(cx - 22, H * 0.50);
        ctx.closePath();
        ctx.fillStyle = goldGrad;
        ctx.fill();
      }
    }
  } else {
    // Minimal Ivory Gallery Edition: Satin Pearl Ivory + Charcoal & Champagne Gold Architectural Inlays
    const ivGrad = ctx.createLinearGradient(0, 0, 0, H);
    ivGrad.addColorStop(0, '#ddd6c7');
    ivGrad.addColorStop(0.5, '#f2ede3');
    ivGrad.addColorStop(1, '#ddd6c7');
    ctx.fillStyle = ivGrad;
    ctx.fillRect(0, 0, W, H);

    const count = 4;
    const seg = W / count;
    for (let i = 0; i < count; i++) {
      const cx = (i + 0.5) * seg;
      if (!isButtSleeve) {
        ctx.beginPath();
        ctx.moveTo(cx, H * 0.86);
        ctx.lineTo(cx + 22, H * 0.14);
        ctx.lineTo(cx - 22, H * 0.14);
        ctx.closePath();
        ctx.fillStyle = '#242a35';
        ctx.fill();
        ctx.strokeStyle = '#d4af64';
        ctx.lineWidth = 4;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#242a35';
        ctx.fillRect(cx - 32, H * 0.24, 64, H * 0.52);
        ctx.strokeStyle = '#d4af64';
        ctx.lineWidth = 4;
        ctx.strokeRect(cx - 32, H * 0.24, 64, H * 0.52);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural Tactile Grip Wrap Textures: Irish Linen Cord / Pebbled Leather / Perforated Sport Wrap */
function createGripWrapTextures(
  skinId: CueSkinId,
  maxAnisotropy: number
): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  const skin = CUE_SKINS[skinId];
  ctx.fillStyle = skin.wrapHex;
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  if (skinId === 'carbon_pro') {
    // Micro-perforated matte pro sport grip with sleek hex channel grooves
    for (let y = 0; y < H; y += 12) {
      for (let x = 0; x < W; x += 12) {
        const ox = ((y / 12) | 0) % 2 === 0 ? 0 : 6;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.arc(x + ox, y, 2.2, 0, Math.PI * 2);
        ctx.fill();

        bctx.fillStyle = '#383838';
        bctx.beginPath();
        bctx.arc((x + ox) * 0.5, y * 0.5, 1.3, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  } else if (skinId === 'golden_dragon') {
    // Pebbled luxury black saddle-leather grip wrap
    const step = 10;
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        const jx = (hash2(x, y) - 0.5) * 3;
        const jy = (hash2(y, x + 7) - 0.5) * 3;
        const v = 24 + Math.floor(hash2(x + 13, y + 5) * 14);
        ctx.fillStyle = `rgb(${v + 2},${v},${v})`;
        ctx.beginPath();
        ctx.arc(x + 5 + jx, y + 5 + jy, 4.2, 0, Math.PI * 2);
        ctx.fill();

        bctx.fillStyle = '#b4b4b4';
        bctx.beginPath();
        bctx.arc((x + 5 + jx) * 0.5, (y + 5 + jy) * 0.5, 2.1, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  } else {
    // Authentic tightly wound double-pressed speckled Irish Linen wrap!
    const isLight = skinId === 'minimal_ivory';
    for (let y = 0; y < H; y += 3) {
      const shade = isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.09)';
      ctx.fillStyle = y % 6 === 0 ? shade : 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, y, W, 1.5);

      bctx.fillStyle = y % 6 === 0 ? '#a8a8a8' : '#585858';
      bctx.fillRect(0, y * 0.5, 256, 1);
    }
    // Signature Irish Linen contrasting white/gold micro-speckles woven into the cord
    for (let i = 0; i < 900; i++) {
      const x = hash2(i, 3) * W;
      const y = Math.floor(hash2(i, 9) * (H / 3)) * 3;
      ctx.fillStyle = isLight ? 'rgba(42, 48, 58, 0.35)' : 'rgba(235, 228, 212, 0.30)';
      ctx.fillRect(x, y, 4 + hash2(i, 15) * 8, 2);
    }
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

/** Procedural Vintage Championship Master Pro Chalk Paper Wrapper Texture */
function createChalkPaperTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  // Royal navy wrapped chalk paper base
  ctx.fillStyle = '#133a75';
  ctx.fillRect(0, 0, S, S);

  // Subtle matte paper fiber grain
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(hash2(i, 2) * S, hash2(i, 7) * S, 8, 1.5);
  }

  // Crisp gold & cream championship label frame
  ctx.strokeStyle = '#e8c468';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, S - 28, S - 28);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(22, 22, S - 44, S - 44);

  // Crest emblem
  ctx.fillStyle = '#f6e7bd';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 38px "Barlow Condensed", sans-serif';
  ctx.fillText('MASTER', S * 0.5, S * 0.43);

  ctx.fillStyle = '#e8c468';
  ctx.font = '700 20px "Barlow Condensed", sans-serif';
  ctx.fillText('PRO CHALK', S * 0.5, S * 0.65);

  // Top edge subtle blue chalk powder smudge
  const g = ctx.createLinearGradient(0, 0, 0, 32);
  g.addColorStop(0, 'rgba(92, 174, 245, 0.55)');
  g.addColorStop(1, 'rgba(92, 174, 245, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural worn matte blue chalk top face with concave circular tip-wear depression shading */
function createChalkTopTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f6ec9';
  ctx.fillRect(0, 0, S, S);

  // Powdery matte mineral speckles
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(210, 236, 255, 0.14)' : 'rgba(10, 35, 80, 0.18)';
    ctx.fillRect(hash2(i, 4) * S, hash2(i, 11) * S, 2.5, 2.5);
  }

  // Authentic concave circular scooped chalk crater in center from repeated tip chalking!
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 6, S * 0.5, S * 0.5, S * 0.36);
  g.addColorStop(0, '#0d3670');
  g.addColorStop(0.58, '#1754a3');
  g.addColorStop(0.84, '#3a8be6');
  g.addColorStop(1, 'rgba(31, 110, 201, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, S * 0.36, 0, Math.PI * 2);
  ctx.fill();

  // Crisp paper wrapper rim around the top border
  ctx.strokeStyle = '#113061';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Soft circular radial chalk-dust particle sprite (replaces sharp square GL points) */
function createDustSpriteTexture(): THREE.CanvasTexture {
  const S = 64;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(200, 234, 255, 0.95)');
  g.addColorStop(0.42, 'rgba(92, 178, 255, 0.58)');
  g.addColorStop(1, 'rgba(92, 178, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class CueAndChalkRig {
  public readonly cuePivot = new THREE.Group();
  public readonly cueStickGroup = new THREE.Group();
  public readonly chalkCubeMesh = new THREE.Group();
  public readonly dustPoints: THREE.Points;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private chalkGeos: THREE.BufferGeometry[] = [];
  private chalkMats: THREE.Material[] = [];
  private chalkTextures: THREE.Texture[] = [];
  private tipCrownMaterial!: THREE.MeshStandardMaterial;

  // Zero-GC particle ring buffer
  private particles: DustParticle[] = [];
  private dustPositions = new Float32Array(MAX_DUST_PARTICLES * 3);
  private dustGeo: THREE.BufferGeometry;
  private dustMat: THREE.PointsMaterial;
  private dustTex: THREE.CanvasTexture;

  // Animation states
  private strokePhase: 'idle' | 'striking' | 'follow_through' = 'idle';
  private strokePullback = 0;
  private strokeTimer = 0;
  private chalkAnimTimer = 0;
  private currentSkinId: CueSkinId = 'classic_maple';
  private maxAnisotropy: number;

  constructor(skinId: CueSkinId = 'classic_maple', maxAnisotropy = 4) {
    this.currentSkinId = skinId;
    this.maxAnisotropy = maxAnisotropy;
    this.cuePivot.add(this.cueStickGroup);
    this.cuePivot.visible = false;
    this.buildCueGeometry(skinId);
    this.buildChalkCube();

    // Pooled Chalk Dust Particles with soft radial powder sprite
    for (let i = 0; i < MAX_DUST_PARTICLES; i++) {
      this.particles.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
      this.dustPositions[i * 3 + 1] = -10;
    }
    this.dustTex = createDustSpriteTexture();
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0x7ac5ff,
      map: this.dustTex,
      size: 0.018,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
  }

  private buildChalkCube(): void {
    const paperTex = createChalkPaperTexture(this.maxAnisotropy);
    const topTex = createChalkTopTexture(this.maxAnisotropy);
    this.chalkTextures.push(paperTex, topTex);

    const paperMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      roughness: 0.78,
      metalness: 0.04,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: topTex,
      roughness: 0.94,
      metalness: 0.0,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      color: 0x102d5c,
      roughness: 0.88,
    });
    this.chalkMats.push(paperMat, topMat, bottomMat);

    // Multi-material Master Pro Chalk cube (sides = paper label, top = worn blue chalk crater)
    const cubeGeo = new THREE.BoxGeometry(0.0235, 0.0235, 0.0235);
    this.chalkGeos.push(cubeGeo);
    const cubeMesh = new THREE.Mesh(cubeGeo, [
      paperMat,
      paperMat,
      topMat,
      bottomMat,
      paperMat,
      paperMat,
    ]);
    cubeMesh.castShadow = true;
    cubeMesh.receiveShadow = true;
    this.chalkCubeMesh.add(cubeMesh);

    // Subtle 3D recessed dark concave chalk scoop bowl seated cleanly on top face
    const scoopGeo = new THREE.SphereGeometry(0.0068, 16, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45);
    scoopGeo.scale(1, 0.45, 1);
    this.chalkGeos.push(scoopGeo);
    const scoopMat = new THREE.MeshStandardMaterial({
      color: 0x134b96,
      roughness: 0.96,
      side: THREE.BackSide,
    });
    this.chalkMats.push(scoopMat);
    const scoopMesh = new THREE.Mesh(scoopGeo, scoopMat);
    scoopMesh.position.y = 0.0119;
    this.chalkCubeMesh.add(scoopMesh);
  }

  public setSkin(skinId: CueSkinId): void {
    if (skinId === this.currentSkinId) return;
    this.currentSkinId = skinId;
    this.disposeCueParts();
    this.buildCueGeometry(skinId);
  }

  private disposeCueParts(): void {
    while (this.cueStickGroup.children.length > 0) {
      this.cueStickGroup.remove(this.cueStickGroup.children[0]);
    }
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometries = [];
    this.materials = [];
    this.textures = [];
  }

  private buildCueGeometry(skinId: CueSkinId): void {
    const skin = CUE_SKINS[skinId];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      this.textures.push(t);
      return t;
    };

    const addLathePart = (
      profile: Array<[number, number]>,
      mat: THREE.Material,
      radialSegs = 28
    ): THREE.Mesh => {
      const geo = trackGeo(buildCueLathe(profile, radialSegs));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.cueStickGroup.add(mesh);
      return mesh;
    };

    // ---- PROCEDURAL BESPOKE CUE TEXTURES ----
    const tipLeatherTex = trackTex(createTipLeatherTexture(this.maxAnisotropy));
    const shaftMaps = createShaftTextures(skinId, this.maxAnisotropy);
    trackTex(shaftMaps.colorMap);
    trackTex(shaftMaps.bumpMap);
    const ringworkTex = trackTex(createRingworkTexture(skin.metalRingHex, this.maxAnisotropy));
    const forearmTex = trackTex(createForearmAndButtTexture(skinId, false, this.maxAnisotropy));
    const buttSleeveTex = trackTex(createForearmAndButtTexture(skinId, true, this.maxAnisotropy));
    const wrapMaps = createGripWrapTextures(skinId, this.maxAnisotropy);
    trackTex(wrapMaps.colorMap);
    trackTex(wrapMaps.bumpMap);

    // ---- HIGH-CRAFT PBR MATERIALS ----
    this.tipCrownMaterial = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2472c8,
        roughness: 0.92,
        metalness: 0.0,
      })
    );

    const tipSideMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tipLeatherTex,
        roughness: 0.78,
        metalness: 0.02,
      })
    );

    const tipPadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: skinId === 'carbon_pro' ? 0x12151c : 0x7c161c,
        roughness: 0.42,
        metalness: 0.12,
      })
    );

    const ferruleMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: skinId === 'carbon_pro' ? 0xeef3f8 : 0xf7f1e3,
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 0.92,
        clearcoatRoughness: 0.06,
        ior: 1.54,
      })
    );

    const shaftMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: shaftMaps.colorMap,
        bumpMap: shaftMaps.bumpMap,
        bumpScale: skinId === 'carbon_pro' ? 0.0008 : 0.0006,
        roughness: skinId === 'carbon_pro' ? 0.30 : skin.shaftRoughness,
        metalness: skinId === 'carbon_pro' ? 0.16 : 0.01,
        clearcoat: skinId === 'carbon_pro' ? 0.25 : 0.32,
        clearcoatRoughness: 0.28,
      })
    );

    const metalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(skin.metalRingHex),
        roughness: 0.16,
        metalness: 0.95,
        clearcoat: 0.5,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.5,
      })
    );

    const ringworkMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: ringworkTex,
        roughness: 0.18,
        metalness: 0.55,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      })
    );

    const forearmMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: forearmTex,
        roughness: skinId === 'carbon_pro' ? 0.22 : 0.10,
        metalness: skinId === 'carbon_pro' ? 0.18 : 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: skinId === 'carbon_pro' ? 0.10 : 0.035,
        ior: 1.54,
        envMapIntensity: 1.38,
      })
    );

    const buttSleeveMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: buttSleeveTex,
        roughness: skinId === 'carbon_pro' ? 0.22 : 0.10,
        metalness: skinId === 'carbon_pro' ? 0.18 : 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: skinId === 'carbon_pro' ? 0.10 : 0.035,
        ior: 1.54,
        envMapIntensity: 1.38,
      })
    );

    const wrapMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: wrapMaps.colorMap,
        bumpMap: wrapMaps.bumpMap,
        bumpScale: 0.0024,
        roughness: 0.86,
        metalness: 0.02,
      })
    );

    const buttCapMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(skin.buttCapHex),
        roughness: 0.14,
        metalness: skinId === 'golden_dragon' ? 0.72 : 0.08,
        clearcoat: 0.95,
        clearcoatRoughness: 0.05,
      })
    );

    const bumperMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101114,
        roughness: 0.92,
        metalness: 0.02,
      })
    );

    // =========================================================================
    // 1. SCULPTED DOMED KAMUI LAYERED PIGSKIN TIP (x = 0 .. -0.0080m)
    // =========================================================================
    // Dime-radius spherical chalked crown (0 .. 0.0026m)
    addLathePart(
      [
        [0.0001, 0.0],
        [0.0026, 0.0004],
        [0.0046, 0.0012],
        [0.0058, 0.0024],
        [0.0061, 0.0028],
      ],
      this.tipCrownMaterial,
      20
    );
    // Multi-layered compressed pigskin sidewall (0.0028 .. 0.0068m)
    addLathePart(
      [
        [0.0061, 0.0028],
        [0.00625, 0.0068],
      ],
      tipSideMat,
      20
    );
    // Carbon / crimson fiber tip pad (0.0068 .. 0.0080m)
    addLathePart(
      [
        [0.00625, 0.0068],
        [0.0063, 0.0080],
      ],
      tipPadMat,
      20
    );

    // =========================================================================
    // 2. TRANSLUCENT JUMA / IVORY PHENOLIC FERRULE (0.0080 .. 0.030m)
    // =========================================================================
    addLathePart(
      [
        [0.0063, 0.0080],
        [0.00642, 0.0295],
      ],
      ferruleMat,
      22
    );
    // Razor-thin dark fiber wafer separating ferrule & shaft
    addLathePart(
      [
        [0.00642, 0.0295],
        [0.00644, 0.0310],
      ],
      tipPadMat,
      22
    );

    // =========================================================================
    // 3. TRUE PRO-TAPER SHAFT (0.0310 .. 0.720m)
    //    Ultra-slim parallel bridge zone -> smooth parabolic swell to joint!
    // =========================================================================
    addLathePart(
      [
        [0.00644, 0.0310],
        [0.00658, 0.180],
        [0.00688, 0.300],
        [0.00765, 0.440],
        [0.00895, 0.580],
        [0.01065, 0.720],
      ],
      shaftMat,
      28
    );

    // =========================================================================
    // 4. MACHINED JOINT COLLAR + CHECKERED RAILROAD RINGWORK (0.720 .. 0.752m)
    // =========================================================================
    // Shaft-side railroad ringwork collar
    addLathePart(
      [
        [0.01065, 0.720],
        [0.01078, 0.729],
      ],
      ringworkMat,
      28
    );
    // Gleaming solid machined joint collar (stainless / brushed brass)
    addLathePart(
      [
        [0.01078, 0.729],
        [0.01095, 0.731],
        [0.01105, 0.742],
        [0.01092, 0.744],
      ],
      metalMat,
      28
    );
    // Butt-side matching railroad ringwork collar
    addLathePart(
      [
        [0.01092, 0.744],
        [0.01108, 0.754],
      ],
      ringworkMat,
      28
    );

    // =========================================================================
    // 5. MIRROR-LACQUERED CUSTOM SPLICED FOREARM (0.754 .. 1.002m)
    // =========================================================================
    addLathePart(
      [
        [0.01108, 0.754],
        [0.01195, 0.878],
        [0.01285, 1.002],
      ],
      forearmMat,
      28
    );

    // B-Ring decorative checkered collar + hairline metallic trim above grip wrap
    addLathePart(
      [
        [0.01285, 1.002],
        [0.01296, 1.012],
      ],
      ringworkMat,
      28
    );
    addLathePart(
      [
        [0.01296, 1.012],
        [0.01305, 1.015],
      ],
      metalMat,
      28
    );

    // =========================================================================
    // 6. TACTILE IRISH LINEN / PEBBLED LEATHER / SPORT GRIP WRAP (1.015 .. 1.312m)
    // =========================================================================
    addLathePart(
      [
        [0.01296, 1.015],
        [0.01388, 1.164],
        [0.01476, 1.312],
      ],
      wrapMat,
      28
    );

    // C-Ring decorative checkered collar below grip wrap
    addLathePart(
      [
        [0.01476, 1.312],
        [0.01488, 1.315],
      ],
      metalMat,
      28
    );
    addLathePart(
      [
        [0.01488, 1.315],
        [0.01498, 1.325],
      ],
      ringworkMat,
      28
    );

    // =========================================================================
    // 7. MATCHING INLAID BUTT SLEEVE (1.325 .. 1.434m)
    // =========================================================================
    addLathePart(
      [
        [0.01498, 1.325],
        [0.01540, 1.380],
        [0.01578, 1.434],
      ],
      buttSleeveMat,
      28
    );

    // D-Ring hairline metallic collar + Engraved Butt Cap (1.434 .. 1.464m)
    addLathePart(
      [
        [0.01578, 1.434],
        [0.01588, 1.439],
      ],
      metalMat,
      28
    );
    addLathePart(
      [
        [0.01588, 1.439],
        [0.01602, 1.462],
        [0.01550, 1.465],
      ],
      buttCapMat,
      28
    );

    // =========================================================================
    // 8. STEPPED RIBBED RUBBER BUMPER (1.465 .. 1.480m)
    // =========================================================================
    addLathePart(
      [
        [0.0152, 1.465],
        [0.0152, 1.471],
        [0.0142, 1.473],
        [0.0140, 1.478],
        [0.0115, 1.480],
        [0.0001, 1.480],
      ],
      bumperMat,
      20
    );
  }

  public placeChalkOnTableCorner(halfLength: number, halfWidth: number, railWidth: number, railHeight: number): void {
    this.chalkCubeMesh.position.set(
      -(halfLength - 0.32),
      railHeight + 0.0118,
      -(halfWidth + railWidth * 0.66)
    );
    this.chalkCubeMesh.rotation.y = 0.42;
  }

  /** Trigger visual chalking animation + silky blue chalk dust burst around cue tip */
  public triggerChalkEffect(cueBallX: number, cueBallY: number, cueBallZ: number): void {
    this.chalkAnimTimer = 0.55;
    for (let i = 0; i < MAX_DUST_PARTICLES; i++) {
      const p = this.particles[i];
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.07 + Math.random() * 0.22;
      p.x = cueBallX + (Math.random() - 0.5) * 0.03;
      p.y = cueBallY + 0.01 + Math.random() * 0.025;
      p.z = cueBallZ + (Math.random() - 0.5) * 0.03;
      p.vx = Math.cos(ang) * spd;
      p.vy = 0.06 + Math.random() * 0.17;
      p.vz = Math.sin(ang) * spd;
      p.life = 0.48 + Math.random() * 0.48;
      p.maxLife = p.life;
    }
  }

  /** Trigger crisp forward strike follow-through animation on shot release */
  public triggerStrikeAnimation(pullbackNorm: number): void {
    this.strokePhase = 'striking';
    this.strokePullback = Math.max(0.08, pullbackNorm * 0.36);
    this.strokeTimer = 0;
  }

  /**
   * Synchronize cue stick pose with cue ball position, aim angle, spin offset, elevation, chalk level, and power pullback.
   */
  public update(
    dt: number,
    visible: boolean,
    ballX: number,
    ballY: number,
    ballZ: number,
    ballRadius: number,
    aimAngle: number,
    spinX: number,
    spinY: number,
    elevationDeg: number,
    pullbackNorm: number,
    chalkLevel: number
  ): void {
    // Update chalked tip crown tint (powdery Master blue when freshly chalked -> burnished brown pigskin when dry)
    if (this.tipCrownMaterial) {
      const c = Math.max(0, Math.min(1, chalkLevel));
      this.tipCrownMaterial.color.setRGB(
        0.38 * (1 - c) + 0.11 * c,
        0.25 * (1 - c) + 0.45 * c,
        0.16 * (1 - c) + 0.82 * c
      );
    }

    // Update chalk dust particle pool (zero GC)
    let anyDustAlive = false;
    for (let i = 0; i < MAX_DUST_PARTICLES; i++) {
      const p = this.particles[i];
      if (p.life > 0) {
        anyDustAlive = true;
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= 0.94;
        p.vz *= 0.94;
        p.vy -= 0.12 * dt;
        this.dustPositions[i * 3] = p.x;
        this.dustPositions[i * 3 + 1] = p.y;
        this.dustPositions[i * 3 + 2] = p.z;
      } else {
        this.dustPositions[i * 3 + 1] = -10;
      }
    }
    this.dustPoints.visible = anyDustAlive;
    if (anyDustAlive) {
      (this.dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Strike follow-through state machine + organic high-tension breathing micro-motion
    const tensionBreath =
      this.strokePhase === 'idle' && pullbackNorm > 0.65
        ? Math.sin(performance.now() * 0.018) * 0.004 * ((pullbackNorm - 0.65) / 0.35)
        : 0;
    let tipOffsetX = ballRadius + 0.016 + pullbackNorm * 0.36 + tensionBreath;
    if (this.strokePhase === 'striking') {
      this.strokeTimer += dt;
      const t = Math.min(1, this.strokeTimer / 0.075);
      tipOffsetX = (ballRadius + 0.016 + this.strokePullback) * (1 - t) - 0.055 * t;
      if (t >= 1) {
        this.strokePhase = 'follow_through';
        this.strokeTimer = 0;
      }
    } else if (this.strokePhase === 'follow_through') {
      this.strokeTimer += dt;
      tipOffsetX = -0.055;
      if (this.strokeTimer >= 0.24) {
        this.strokePhase = 'idle';
      }
    }

    const showCue = visible || this.strokePhase !== 'idle';
    this.cuePivot.visible = showCue;
    if (!showCue) return;

    this.cuePivot.position.set(ballX, ballY, ballZ);
    this.cuePivot.rotation.set(0, -aimAngle, 0);

    let chalkWiggleY = 0;
    let chalkWiggleZ = 0;
    if (this.chalkAnimTimer > 0) {
      this.chalkAnimTimer = Math.max(0, this.chalkAnimTimer - dt);
      chalkWiggleY = Math.sin(this.chalkAnimTimer * 36) * 0.008;
      chalkWiggleZ = Math.cos(this.chalkAnimTimer * 36) * 0.008;
    }

    const elevRad = -THREE.MathUtils.degToRad(Math.max(3.2, elevationDeg));
    this.cueStickGroup.rotation.set(0, 0, elevRad);

    const visualSpinOffsetZ = spinX * ballRadius * 0.68 + chalkWiggleZ;
    const visualSpinOffsetY = spinY * ballRadius * 0.68 + chalkWiggleY;
    this.cueStickGroup.position.set(-tipOffsetX, visualSpinOffsetY, visualSpinOffsetZ);
  }

  public dispose(): void {
    this.disposeCueParts();
    this.chalkGeos.forEach((g) => g.dispose());
    this.chalkMats.forEach((m) => m.dispose());
    this.chalkTextures.forEach((t) => t.dispose());
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.dustTex.dispose();
  }
}
