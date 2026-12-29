/**
 * 100% Procedural PBR Texture & Environment Generator (Zero External Images)
 *
 * Generates:
 * - 2K Simonis diagonal-twill & directional-nap cloth CanvasTexture + bumpMap + dynamic chalk/burn marks
 * - 1024px Phenolic Aramith numbered ball textures + iconic 6-Red-Dot Measle Cue Ball
 * - Procedural Cathedral Mahogany / Smoked Walnut / 2x2 Twill Carbon Fiber / Brushed Silver rail color, bump & roughness maps
 * - Pebbled dark saddle-leather textures for luxury pocket liners & drop baskets
 * - Engraved Championship Brass / Chrome apron nameplate texture
 * - Luxury woven arena floor carpet textures & baked table ground contact shadow
 * - Multi-bay Overhead Championship Softbox PMREM Environment Map for crisp reflections
 */

import * as THREE from 'three';
import { BallState } from '../core/physicsEngine';
import { TableGeometrySpec } from '../core/tableGeometry';
import { VenueThemeSpec, hslToCss } from '../themes/venueThemes';

export interface ClothTextureBundle {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  stampMark: (worldX: number, worldZ: number, kind: 'chalk' | 'burn', intensity: number) => void;
  dispose: () => void;
}

export interface RailTextureBundle {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface LeatherTextureBundle {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface ArenaFloorTextureBundle {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic fast pseudo-random helper for repeatable procedural textures */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Generate 2048x1024 Simonis worsted wool cloth texture with directional nap, pocket AO & live chalk stamping */
export function createClothTextures(
  table: TableGeometrySpec,
  theme: VenueThemeSpec,
  maxAnisotropy: number,
  showBalklineZones = false
): ClothTextureBundle {
  const W = 2048;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 1. Base overhead studio light pool across cloth (luminous broadcast center, rich deeper rail perimeter)
  const baseCenter = hslToCss(theme.feltHsl, 6, 3);
  const baseMid = hslToCss(theme.feltHsl, 1, 1);
  const baseOuter = hslToCss(theme.feltHsl, -9, -3);
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.08, W * 0.5, H * 0.5, W * 0.64);
  grad.addColorStop(0, baseCenter);
  grad.addColorStop(0.58, baseMid);
  grad.addColorStop(1, baseOuter);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle ironed directional worsted-wool nap streaks along X (authentic Simonis/Strachan nap)
  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * H;
    const h = 3 + hash2(i, 7) * 9;
    const bright = hash2(i, 19) > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)';
    ctx.fillRect(0, y, W, h);
  }

  // 3. Fine Simonis diagonal worsted twill micro-weave pattern
  const tile = document.createElement('canvas');
  tile.width = 16;
  tile.height = 16;
  const tctx = tile.getContext('2d')!;
  tctx.clearRect(0, 0, 16, 16);
  tctx.strokeStyle = 'rgba(255,255,255,0.036)';
  tctx.lineWidth = 1;
  for (let i = -16; i < 32; i += 4) {
    tctx.beginPath();
    tctx.moveTo(i, 0);
    tctx.lineTo(i + 16, 16);
    tctx.stroke();
  }
  tctx.strokeStyle = 'rgba(0,0,0,0.048)';
  for (let i = -16; i < 32; i += 4) {
    tctx.beginPath();
    tctx.moveTo(i + 2, 0);
    tctx.lineTo(i + 18, 16);
    tctx.stroke();
  }
  const weavePat = ctx.createPattern(tile, 'repeat');
  if (weavePat) {
    ctx.fillStyle = weavePat;
    ctx.fillRect(0, 0, W, H);
  }

  // 4. Deep multi-stage cushion overhang ambient occlusion shadow along all 4 rails
  const drawEdgeAO = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    rx: number,
    ry: number,
    rw: number,
    rh: number
  ) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(0,0,0,0.44)');
    g.addColorStop(0.28, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  drawEdgeAO(0, 0, 0, 62, 0, 0, W, 62);
  drawEdgeAO(0, H, 0, H - 62, 0, H - 62, W, 62);
  drawEdgeAO(0, 0, 62, 0, 0, 0, 62, H);
  drawEdgeAO(W, 0, W - 62, 0, W - 62, 0, 62, H);

  // Helper to convert table world (x, z) to canvas pixel (u, v)
  const toPx = (wx: number, wz: number) => ({
    x: ((wx + table.halfLength) / table.playLength) * W,
    y: ((wz + table.halfWidth) / table.playWidth) * H,
  });

  // 5. Subtle radial pocket-mouth ambient darkening around each pocket entrance
  if (table.hasPockets) {
    for (const pocket of table.pockets) {
      const p = toPx(pocket.x, pocket.z);
      const rPx = (pocket.mouthRadius / table.playWidth) * H * 1.45;
      const pg = ctx.createRadialGradient(p.x, p.y, rPx * 0.15, p.x, p.y, rPx);
      pg.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
      pg.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
      pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 6. Official tournament chalk lines, spots & precision templates
  ctx.save();
  ctx.strokeStyle = 'rgba(248, 245, 236, 0.40)';
  ctx.fillStyle = 'rgba(248, 245, 236, 0.72)';
  ctx.lineWidth = 2.4;

  // Head string / Baulk line
  const hs = toPx(table.headStringX, 0);
  ctx.beginPath();
  ctx.moveTo(hs.x, 14);
  ctx.lineTo(hs.x, H - 14);
  ctx.stroke();

  if (table.standard === 'snooker') {
    // Official Baulk D-Zone semi-circle opening toward Head rail (-X)
    const dRadiusPx = (table.baulkDRadius / table.playWidth) * H;
    ctx.beginPath();
    ctx.arc(hs.x, hs.y, dRadiusPx, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();

    // Snooker spots (Yellow, Green, Brown, Blue, Pink, Black)
    const spots = [
      { x: table.headStringX, z: table.baulkDRadius },
      { x: table.headStringX, z: -table.baulkDRadius },
      { x: table.headStringX, z: 0 },
      { x: table.centerSpotX, z: 0 },
      { x: table.pinkSpotX, z: 0 },
      { x: table.blackSpotX, z: 0 },
    ];
    for (const s of spots) {
      const p = toPx(s.x, s.z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  } else if (table.standard === 'carom') {
    // Carom Head Spot, Center Spot, Foot Spot, and Break White offset crosses
    const caromSpots = [
      { x: table.headStringX, z: 0 },
      { x: table.headStringX, z: 0.18 },
      { x: table.headStringX, z: -0.18 },
      { x: 0, z: 0 },
      { x: table.footSpotX, z: 0 },
    ];
    for (const s of caromSpots) {
      const p = toPx(s.x, s.z);
      // Crisp tournament crosshair + center dot
      ctx.strokeStyle = 'rgba(248, 245, 236, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x - 10, p.y);
      ctx.lineTo(p.x + 10, p.y);
      ctx.moveTo(p.x, p.y - 10);
      ctx.lineTo(p.x, p.y + 10);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 248, 240, 0.78)';
      ctx.fill();
    }
    // Optional Libre Balkline corner triangles
    if (showBalklineZones) {
      ctx.strokeStyle = 'rgba(250, 224, 140, 0.46)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 8]);
      const cx = W * 0.125;
      const cz = H * 0.25;
      const corners = [
        [0, 0, cx, 0, 0, cz],
        [W, 0, W - cx, 0, W, cz],
        [0, H, cx, H, 0, H - cz],
        [W, H, W - cx, H, W, H - cz],
      ];
      for (const [, , x1, y1, x2, y2] of corners) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  } else {
    // Pool Foot Spot, Center Spot, subtle Break Box & Magic-Rack hairline outline
    const foot = toPx(table.footSpotX, 0);

    // Subtle WPA/Matchroom tournament break-box hairline in the kitchen
    const bbHalfZ = (0.34 / table.playWidth) * H;
    ctx.strokeStyle = 'rgba(248, 245, 236, 0.14)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, H * 0.5 - bbHalfZ);
    ctx.lineTo(hs.x, H * 0.5 - bbHalfZ);
    ctx.moveTo(18, H * 0.5 + bbHalfZ);
    ctx.lineTo(hs.x, H * 0.5 + bbHalfZ);
    ctx.stroke();

    // Subtle foot-string center reference line behind rack
    ctx.strokeStyle = 'rgba(248, 245, 236, 0.18)';
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);
    ctx.lineTo(W - 22, foot.y);
    ctx.stroke();

    // Foot Spot black cloth patch with crisp white center dot
    ctx.beginPath();
    ctx.arc(foot.x, foot.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 18, 22, 0.80)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(foot.x, foot.y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(252, 250, 244, 0.92)';
    ctx.fill();

    const center = toPx(0, 0);
    ctx.beginPath();
    ctx.arc(center.x, center.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(250, 248, 240, 0.58)';
    ctx.fill();
  }
  ctx.restore();

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  // Cloth micro-fiber bump map (512x512 tiled worsted twill)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  const imgData = bctx.createImageData(512, 512);
  const d = imgData.data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const twill = ((x + y) % 4 === 0 ? 20 : 0) + ((x - y + 512) % 6 === 0 ? -11 : 0);
      const nap = Math.sin(y * 0.45) * 4;
      const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const v = Math.max(0, Math.min(255, Math.floor(128 + twill + nap + (grain - 0.5) * 28)));
      const idx = (y * 512 + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  bctx.putImageData(imgData, 0, 0);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(7, 3.5);
  bumpMap.needsUpdate = true;

  const stampMark = (worldX: number, worldZ: number, kind: 'chalk' | 'burn', intensity: number) => {
    const p = toPx(worldX, worldZ);
    const r = kind === 'burn' ? 11 + intensity * 8 : 7 + intensity * 5;
    const g = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, r);
    if (kind === 'burn') {
      g.addColorStop(0, `rgba(240, 245, 250, ${Math.min(0.22, intensity * 0.18)})`);
      g.addColorStop(1, 'rgba(240, 245, 250, 0)');
    } else {
      g.addColorStop(0, `rgba(92, 174, 245, ${Math.min(0.24, intensity * 0.2)})`);
      g.addColorStop(1, 'rgba(92, 174, 245, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    colorMap.needsUpdate = true;
  };

  return {
    colorMap,
    bumpMap,
    canvas,
    ctx,
    stampMark,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Generate 1024x512 crisp Super Aramith Pro-Cup Phenolic Ball Texture (equirectangular UV) */
export function createBallTexture(ball: BallState, maxAnisotropy: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const drawPrecisionSpot = (cx: number, cy: number, r: number, fillHex: string, rimHex: string) => {
    const sg = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    sg.addColorStop(0, fillHex);
    sg.addColorStop(0.84, fillHex);
    sg.addColorStop(1, rimHex);
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawPolarSpotCap = (capHeight: number, fillHex: string, rimHex: string) => {
    // Top pole cap (matches equatorial angular radius exactly: r_px === capHeight!)
    const topG = ctx.createLinearGradient(0, 0, 0, capHeight);
    topG.addColorStop(0, fillHex);
    topG.addColorStop(0.84, fillHex);
    topG.addColorStop(1, rimHex);
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, W, capHeight);

    // Bottom pole cap
    const botG = ctx.createLinearGradient(0, H, 0, H - capHeight);
    botG.addColorStop(0, fillHex);
    botG.addColorStop(0.84, fillHex);
    botG.addColorStop(1, rimHex);
    ctx.fillStyle = botG;
    ctx.fillRect(0, H - capHeight, W, capHeight);
  };

  const fillPhenolicBase = (hex: string, ivoryTone = false) => {
    const base = new THREE.Color(hex);
    const bright = `#${base.clone().offsetHSL(0, 0.04, ivoryTone ? 0.03 : 0.06).getHexString()}`;
    const mid = `#${base.getHexString()}`;
    const deep = `#${base.clone().offsetHSL(0, 0.06, ivoryTone ? -0.05 : -0.09).getHexString()}`;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, deep);
    g.addColorStop(0.28, mid);
    g.addColorStop(0.5, bright);
    g.addColorStop(0.72, mid);
    g.addColorStop(1, deep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };

  if (ball.kind === 'cue' || ball.kind === 'carom_white') {
    // Iconic Super Aramith Pro-Cup 6-Red-Dot Measle Cue Ball (angularly calibrated 6 spots)
    fillPhenolicBase('#f7f1e1', true);

    const eqR = 29;
    const eqX = [0, W * 0.25, W * 0.5, W * 0.75, W];
    for (const x of eqX) {
      drawPrecisionSpot(x, H * 0.5, eqR, '#cc1822', '#8c0d14');
    }
    drawPolarSpotCap(eqR, '#cc1822', '#8c0d14');
  } else if (ball.kind === 'carom_yellow' || ball.kind === 'carom_red') {
    // Super Aramith Pro-Cup Prestige 61.5mm Carom Balls (6 precision spin-tracking dots!)
    fillPhenolicBase(ball.colorHex, false);

    if (ball.kind === 'carom_yellow') {
      const r = 24;
      const eqX = [0, W * 0.25, W * 0.5, W * 0.75, W];
      for (const x of eqX) {
        drawPrecisionSpot(x, H * 0.5, r, '#c61a20', '#870e12');
      }
      drawPolarSpotCap(r, '#c61a20', '#870e12');
    } else {
      // Subtle warm-ivory Prestige micro-spots on Carom Red so 3-cushion English spin reads clearly
      const r = 15;
      const eqX = [W * 0.25, W * 0.75];
      for (const x of eqX) {
        drawPrecisionSpot(x, H * 0.5, r, '#f8f2e2', '#c8bfa8');
      }
      drawPolarSpotCap(r, '#f8f2e2', '#c8bfa8');
    }
  } else if (ball.kind.startsWith('snooker_')) {
    // Aramith Tournament Champion 1G Solid Phenolic Snooker Ball
    fillPhenolicBase(ball.colorHex, false);
    // Subtle vitreous phenolic equatorial luster depth
    const luster = ctx.createRadialGradient(W * 0.5, H * 0.5, 20, W * 0.5, H * 0.5, W * 0.52);
    luster.addColorStop(0, 'rgba(255,255,255,0.065)');
    luster.addColorStop(0.65, 'rgba(255,255,255,0)');
    luster.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = luster;
    ctx.fillRect(0, 0, W, H);
  } else {
    // Pool Solids (1–8) & Stripes (9–15) — Super Aramith Tournament TV Pro-Cup Craft
    const isStripe = ball.kind === 'stripe';
    const isEightBall = ball.number === 8;

    if (isStripe) {
      fillPhenolicBase('#f7f1e1', true);
      // Rich phenolic colored equatorial stripe band
      const bandTop = H * 0.215;
      const bandH = H * 0.57;
      const bandCol = new THREE.Color(ball.colorHex);
      const bandGrad = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandH);
      bandGrad.addColorStop(0, `#${bandCol.clone().offsetHSL(0, 0.04, -0.06).getHexString()}`);
      bandGrad.addColorStop(0.5, `#${bandCol.clone().offsetHSL(0, 0.04, 0.04).getHexString()}`);
      bandGrad.addColorStop(1, `#${bandCol.clone().offsetHSL(0, 0.04, -0.06).getHexString()}`);
      ctx.fillStyle = bandGrad;
      ctx.fillRect(0, bandTop, W, bandH);

      // Crisp injection-molded phenolic double transition borders along stripe edges
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, bandTop, W, 3);
      ctx.fillRect(0, bandTop + bandH - 3, W, 3);
      ctx.fillStyle = 'rgba(255,248,232,0.45)';
      ctx.fillRect(0, bandTop + 4, W, 2);
      ctx.fillRect(0, bandTop + bandH - 6, W, 2);
    } else {
      fillPhenolicBase(isEightBall ? '#111419' : ball.colorHex, false);
    }

    // Two opposing recessed Super Aramith Tournament Pro-Cup Number Medallions (u=0.25 & u=0.75)
    const centers = [W * 0.25, W * 0.75];
    const numStr = String(ball.number);
    const ringAccent = isEightBall ? '#d4ab59' : ball.colorHex;

    for (const cx of centers) {
      ctx.save();
      const cy = H * 0.5;
      const medR = 85;

      // Subtle embedded resin rim shadow
      ctx.beginPath();
      ctx.arc(cx, cy, medR + 4, 0, Math.PI * 2);
      ctx.fillStyle = isEightBall ? 'rgba(212, 171, 89, 0.34)' : 'rgba(0, 0, 0, 0.28)';
      ctx.fill();

      // Warm translucent ivory medallion disk
      const mg = ctx.createRadialGradient(cx - 12, cy - 12, 10, cx, cy, medR);
      mg.addColorStop(0, '#fffdf7');
      mg.addColorStop(0.76, '#f6efe0');
      mg.addColorStop(1, '#e4dac4');
      ctx.beginPath();
      ctx.arc(cx, cy, medR, 0, Math.PI * 2);
      ctx.fillStyle = mg;
      ctx.fill();

      // Signature Aramith Tournament double curved inner accent arcs (top & bottom)
      ctx.strokeStyle = ringAccent;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(cx, cy, medR - 11, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, medR - 11, Math.PI * 0.22, Math.PI * 0.78);
      ctx.stroke();

      // Tiny horizontal diamond pips flanking the number at 9 & 3 o'clock
      ctx.fillStyle = ringAccent;
      for (const side of [-1, 1]) {
        const px = cx + side * (medR - 13);
        ctx.beginPath();
        ctx.moveTo(px, cy - 5);
        ctx.lineTo(px + 5, cy);
        ctx.lineTo(px, cy + 5);
        ctx.lineTo(px - 5, cy);
        ctx.closePath();
        ctx.fill();
      }

      // Crisp high-legibility championship numeral
      ctx.fillStyle = '#0e1014';
      ctx.font =
        numStr.length > 1
          ? '800 84px "Barlow Condensed", "Arial Narrow", sans-serif'
          : '800 100px "Barlow Condensed", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(numStr, cx, cy + 3);

      // Authentic underline bar under 6 and 9
      if (ball.number === 6 || ball.number === 9) {
        ctx.fillStyle = '#0e1014';
        ctx.fillRect(cx - 24, cy + 44, 48, 6.5);
      }

      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Shared subtle micro-polish phenolic roughness map (adds realistic optical sheen variation on balls) */
export function createBallMicroRoughnessMap(): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  // Base ultra-smooth phenolic polish (~0.04 roughness)
  ctx.fillStyle = 'rgb(10, 10, 10)';
  ctx.fillRect(0, 0, S, S);

  // Subtle fine buffing micro-swirls so reflections feel organic rather than sterile CG plastic
  for (let i = 0; i < 90; i++) {
    const cx = hash2(i, 3) * S;
    const cy = hash2(i, 11) * S;
    const r = 12 + hash2(i, 19) * 34;
    const a0 = hash2(i, 29) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(28, 28, 28, 0.35)' : 'rgba(6, 6, 6, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a0 + 1.4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Generate 1024x512 procedural Mahogany / Walnut / 2x2 Twill Carbon / Brushed Silver rail color, bump & roughness maps */
export function createRailTextures(
  theme: VenueThemeSpec,
  maxAnisotropy: number
): RailTextureBundle {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 256;
  const rctx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = hslToCss(theme.railHsl, 0, 0);
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 256);
  rctx.fillStyle = '#383838';
  rctx.fillRect(0, 0, 512, 256);

  if (theme.railStyle === 'matte_carbon') {
    // Authentic 2x2 diagonal twill carbon fiber weave with directional tow highlights
    const cell = 10;
    for (let y = 0; y < H; y += cell) {
      const row = Math.floor(y / cell);
      for (let x = 0; x < W; x += cell) {
        const col = Math.floor(x / cell);
        const phase = (col + row) % 4;
        const isHoriz = phase < 2;
        const g = isHoriz
          ? ctx.createLinearGradient(x, y, x + cell, y)
          : ctx.createLinearGradient(x, y, x, y + cell);
        if (isHoriz) {
          g.addColorStop(0, 'rgba(255,255,255,0.02)');
          g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
          g.addColorStop(1, 'rgba(0,0,0,0.18)');
        } else {
          g.addColorStop(0, 'rgba(0,0,0,0.22)');
          g.addColorStop(0.5, 'rgba(255,255,255,0.06)');
          g.addColorStop(1, 'rgba(0,0,0,0.24)');
        }
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cell - 0.8, cell - 0.8);
      }
    }
    for (let y = 0; y < 256; y += 5) {
      const row = Math.floor(y / 5);
      for (let x = 0; x < 512; x += 5) {
        const col = Math.floor(x / 5);
        const isHoriz = (col + row) % 4 < 2;
        bctx.fillStyle = isHoriz ? '#a4a4a4' : '#686868';
        bctx.fillRect(x, y, 4.5, 4.5);
        rctx.fillStyle = isHoriz ? '#484848' : '#767676';
        rctx.fillRect(x, y, 4.5, 4.5);
      }
    }
  } else if (theme.railStyle === 'brushed_silver') {
    // Precision machined brushed titanium / anodized aluminum streaks
    const sheenGrad = ctx.createLinearGradient(0, 0, 0, H);
    sheenGrad.addColorStop(0, 'rgba(255,255,255,0.08)');
    sheenGrad.addColorStop(0.35, 'rgba(0,0,0,0.06)');
    sheenGrad.addColorStop(0.7, 'rgba(255,255,255,0.10)');
    sheenGrad.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 900; i++) {
      const y = hash2(i, 3) * H;
      const w = 120 + hash2(i, 9) * (W - 120);
      const x = hash2(i, 15) * W - w * 0.3;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.065)';
      ctx.fillRect(x, y, w, 0.8 + hash2(i, 21) * 1.4);
    }
    rctx.fillStyle = '#424242';
    rctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 380; i++) {
      const y = hash2(i, 41) * 256;
      bctx.fillStyle = i % 2 === 0 ? 'rgba(205,205,205,0.22)' : 'rgba(65,65,65,0.22)';
      bctx.fillRect(0, y, 512, 1);
      rctx.fillStyle = i % 2 === 0 ? 'rgba(95,95,95,0.32)' : 'rgba(35,35,35,0.32)';
      rctx.fillRect(0, y, 512, 1);
    }
  } else {
    // Luxury quarter-sawn & cathedral burl Mahogany / Smoked Walnut grain
    const isMahogany = theme.railStyle === 'mahogany';
    const warmHighlight = isMahogany ? 'rgba(255, 178, 102,' : 'rgba(218, 178, 138,';
    const deepStreak = isMahogany ? 'rgba(22, 5, 2,' : 'rgba(12, 8, 5,';

    for (let y = 0; y < H; y += 2) {
      const ny = y / H;
      const cathedral =
        Math.sin(ny * Math.PI * 6.5) * 18 +
        Math.sin(ny * Math.PI * 19.0 + 1.2) * 7 +
        Math.cos(ny * Math.PI * 3.2) * 11;
      const ring = Math.sin((y + cathedral) * 0.145) * 0.5 + 0.5;
      const fine = Math.sin((y - cathedral * 0.4) * 0.42) * 0.5 + 0.5;
      const combined = ring * 0.7 + fine * 0.3;

      if (combined > 0.52) {
        ctx.fillStyle = `${deepStreak} ${((combined - 0.52) * 0.48).toFixed(3)})`;
      } else {
        ctx.fillStyle = `${warmHighlight} ${((0.52 - combined) * 0.19).toFixed(3)})`;
      }
      ctx.fillRect(0, y, W, 2);

      const bv = Math.floor(108 + combined * 44);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y * 0.5, 512, 1);

      const rv = Math.floor(38 + combined * 32);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(0, y * 0.5, 512, 1);
    }

    // Subtle organic wood knot/burl figure swirls
    for (let k = 0; k < 5; k++) {
      const kx = (0.14 + k * 0.21) * W;
      const ky = (0.25 + hash2(k, 8) * 0.5) * H;
      const rx = 70 + hash2(k, 11) * 90;
      const ry = 22 + hash2(k, 17) * 24;
      ctx.save();
      ctx.translate(kx, ky);
      ctx.scale(1, ry / rx);
      const kg = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      kg.addColorStop(0, `${deepStreak} 0.26)`);
      kg.addColorStop(0.55, `${warmHighlight} 0.09)`);
      kg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Fine elongated open wood vessel pores (color + bump + slightly rougher lacquer micro-valleys)
    for (let i = 0; i < 650; i++) {
      const x = hash2(i, 2) * W;
      const y = hash2(i, 5) * H;
      const len = 18 + hash2(i, 12) * 64;
      ctx.fillStyle = 'rgba(0,0,0,0.20)';
      ctx.fillRect(x, y, len, 1.3);
      bctx.fillStyle = 'rgba(40,40,40,0.45)';
      bctx.fillRect(x * 0.5, y * 0.5, len * 0.5, 1);
      rctx.fillStyle = 'rgba(110,110,110,0.5)';
      rctx.fillRect(x * 0.5, y * 0.5, len * 0.5, 1);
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

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;

  return {
    colorMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Generate 512x512 pebbled luxury saddle-leather textures for pocket mouth liners & drop shields */
export function createLeatherTextures(maxAnisotropy: number): LeatherTextureBundle {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = S;
  bumpCanvas.height = S;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = S;
  roughCanvas.height = S;
  const rctx = roughCanvas.getContext('2d')!;

  // Rich dark espresso/obsidian top-grain leather base
  ctx.fillStyle = '#1b1512';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#a8a8a8';
  rctx.fillRect(0, 0, S, S);

  // Organic pebble cells
  const step = 12;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const jx = (hash2(x, y) - 0.5) * 4.5;
      const jy = (hash2(y, x + 17) - 0.5) * 4.5;
      const r = 3.8 + hash2(x + 31, y + 7) * 2.2;
      const cx = x + step * 0.5 + jx;
      const cy = y + step * 0.5 + jy;

      const shade = 26 + Math.floor(hash2(x + 9, y + 41) * 14);
      ctx.fillStyle = `rgb(${shade + 4}, ${shade}, ${Math.max(10, shade - 3)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glossy crown on each leather pebble
      const bg = bctx.createRadialGradient(cx, cy, 0.4, cx, cy, r);
      bg.addColorStop(0, '#dcdcdc');
      bg.addColorStop(0.75, '#969696');
      bg.addColorStop(1, '#3c3c3c');
      bctx.fillStyle = bg;
      bctx.beginPath();
      bctx.arc(cx, cy, r, 0, Math.PI * 2);
      bctx.fill();

      rctx.fillStyle = '#7c7c7c';
      rctx.beginPath();
      rctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(3, 3);
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  roughnessMap.needsUpdate = true;

  return {
    colorMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Generate engraved brushed-brass / brushed-chrome championship nameplate for cabinet apron */
export function createBrassNameplateTexture(
  table: TableGeometrySpec,
  theme: VenueThemeSpec,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const W = 512;
  const H = 160;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const accent = new THREE.Color(theme.metalAccentHex);
  const brightHex = `#${accent.clone().offsetHSL(0, 0.06, 0.22).getHexString()}`;
  const midHex = `#${accent.clone().offsetHSL(0, 0.02, 0.06).getHexString()}`;
  const darkHex = `#${accent.clone().offsetHSL(0, 0.02, -0.14).getHexString()}`;

  // Metallic brushed sheen gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, darkHex);
  grad.addColorStop(0.28, brightHex);
  grad.addColorStop(0.55, midHex);
  grad.addColorStop(0.82, brightHex);
  grad.addColorStop(1, darkHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Horizontal brushed hairline texture
  for (let i = 0; i < 140; i++) {
    const y = hash2(i, 7) * H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, W, 1);
  }

  // Deep etched dark inset frame
  ctx.fillStyle = 'rgba(10, 9, 8, 0.90)';
  ctx.fillRect(14, 14, W - 28, H - 28);

  // Double engraved metallic hairline border inside dark field
  ctx.strokeStyle = brightHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(21, 21, W - 42, H - 42);
  ctx.strokeStyle = 'rgba(255,248,225,0.42)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(28, 28, W - 56, H - 56);

  // 4 corner brass rivet heads
  const rivets = [
    [38, 38],
    [W - 38, 38],
    [38, H - 38],
    [W - 38, H - 38],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = brightHex;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fill();
  }

  // Engraved brand & table edition typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff3cf';
  ctx.font = '700 36px "Barlow Condensed", "Georgia", serif';
  ctx.fillText('GRAND BILLIARDS', W * 0.5, H * 0.41);

  const subTitle =
    table.standard === 'carom'
      ? 'HEATED SLATE · UMB 10FT PRO'
      : table.standard === 'snooker'
        ? 'CRUCIBLE EDITION · CHAMPIONSHIP'
        : 'CHAMPIONSHIP · WPA 9FT PRO';
  ctx.fillStyle = brightHex;
  ctx.font = '600 18px "Barlow Condensed", sans-serif';
  ctx.fillText(subTitle, W * 0.5, H * 0.71);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Generate seamless 1024x1024 woven luxury championship arena carpet floor texture */
export function createArenaFloorTextures(
  theme: VenueThemeSpec,
  maxAnisotropy: number
): ArenaFloorTextureBundle {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = S;
  bumpCanvas.height = S;
  const bctx = bumpCanvas.getContext('2d')!;

  const base = new THREE.Color(theme.carpetHex);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // Subtle architectural herringbone / luxury woven carpet tiles
  const tile = 32;
  for (let y = 0; y < S; y += tile) {
    for (let x = 0; x < S; x += tile) {
      const alt = ((x / tile + y / tile) | 0) % 2 === 0;
      ctx.fillStyle = alt ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.032)';
      ctx.fillRect(x, y, tile, tile);

      // Fine directional woven ribs inside each tile
      ctx.strokeStyle = alt ? 'rgba(255,255,255,0.024)' : 'rgba(0,0,0,0.036)';
      ctx.lineWidth = 1;
      bctx.strokeStyle = alt ? '#969696' : '#6c6c6c';
      bctx.lineWidth = 1;
      for (let k = 0; k < tile; k += 4) {
        ctx.beginPath();
        bctx.beginPath();
        if (alt) {
          ctx.moveTo(x + k, y);
          ctx.lineTo(x + k, y + tile);
          bctx.moveTo(x + k, y);
          bctx.lineTo(x + k, y + tile);
        } else {
          ctx.moveTo(x, y + k);
          ctx.lineTo(x + tile, y + k);
          bctx.moveTo(x, y + k);
          bctx.lineTo(x + tile, y + k);
        }
        ctx.stroke();
        bctx.stroke();
      }
    }
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(16, 16);
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);
  bumpMap.needsUpdate = true;

  return {
    colorMap,
    bumpMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Soft rounded-rectangle ambient occlusion ground shadow under the entire billiards table */
export function createTableGroundShadowTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Layered blurred-style elliptical shadow pool directly beneath heavy slate cabinet
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const padX = 24 + t * 52;
    const padY = 16 + t * 34;
    const alpha = 0.045 + t * 0.032;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
    const r = 36 * (1 - t * 0.45);
    const x = padX;
    const y = padY;
    const rw = W - padX * 2;
    const rh = H - padY * 2;
    ctx.beginPath();
    ctx.roundRect(x, y, rw, rh, r);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial Ambient Occlusion Contact Shadow disc placed beneath every ball & leg foot */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.84)');
  g.addColorStop(0.28, 'rgba(0, 0, 0, 0.62)');
  g.addColorStop(0.58, 'rgba(0, 0, 0, 0.24)');
  g.addColorStop(0.84, 'rgba(0, 0, 0, 0.06)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Build custom Overhead Broadcast Softbox Studio PMREM Environment Map.
 * Produces rich multi-bay specular light bands on Aramith balls, high-gloss mahogany rails, and brushed brass castings.
 */
export function createOverheadSoftboxPMREM(
  renderer: THREE.WebGLRenderer,
  theme: VenueThemeSpec
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(theme.arenaBgHex);
  const tempGeos: THREE.BufferGeometry[] = [];
  const tempMats: THREE.Material[] = [];

  const addEnvBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: THREE.Color
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.MeshBasicMaterial({ color });
    tempGeos.push(g);
    tempMats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    envScene.add(mesh);
  };

  // 1. Primary 3-bay overhead broadcast light array directly above table (+Y)
  const keyBright = new THREE.Color(theme.keyLightHex).multiplyScalar(3.6);
  for (const bx of [-1.75, 0, 1.75]) {
    addEnvBox(1.45, 0.12, 1.35, bx, 4.4, 0, keyBright);
  }

  // 2. Twin long side broadcast rim tubes for gleaming beveled rail shoulders & brass castings
  const sideWarm = new THREE.Color(theme.keyLightHex).lerp(new THREE.Color(theme.hemiSkyHex), 0.35).multiplyScalar(1.65);
  addEnvBox(7.2, 0.24, 0.32, 0, 3.2, -4.5, sideWarm);
  addEnvBox(7.2, 0.24, 0.32, 0, 3.2, 4.5, sideWarm);

  // 3. End-wall studio architectural accent light strips (gives curved corner castings crisp wrap-around glints)
  const accentGlow = new THREE.Color(theme.metalAccentHex).multiplyScalar(0.95);
  addEnvBox(0.28, 0.45, 4.2, -5.2, 2.2, 0, accentGlow);
  addEnvBox(0.28, 0.45, 4.2, 5.2, 2.2, 0, accentGlow);

  // 4. Subtle warm bounce from table felt underneath
  const bounceGeo = new THREE.PlaneGeometry(8, 5);
  const bounceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(hslToCss(theme.feltHsl, -4, 0)),
  });
  tempGeos.push(bounceGeo);
  tempMats.push(bounceMat);
  const bouncePlane = new THREE.Mesh(bounceGeo, bounceMat);
  bouncePlane.rotation.x = -Math.PI / 2;
  bouncePlane.position.set(0, -2.4, 0);
  envScene.add(bouncePlane);

  const rt = pmrem.fromScene(envScene, 0.022);

  tempGeos.forEach((g) => g.dispose());
  tempMats.forEach((m) => m.dispose());
  pmrem.dispose();

  return rt.texture;
}
