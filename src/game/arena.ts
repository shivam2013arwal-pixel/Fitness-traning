import { ARENA_SHIFT, LAYER_H, VH, WORLD_W, seeded } from './constants';

/**
 * Arena art is drawn procedurally into three pre-rendered layers
 * (far / mid / near) at device resolution. Each layer is exactly one arena
 * wide and one virtual screen tall, so it can be blitted with a parallax
 * offset every frame without stretching and without per-frame path work.
 */
export interface ArenaPalette {
  name: string;
  sky: [number, string][];
  orbX: number;
  orbY: number;
  orbR: number;
  orbColor0: string;
  orbColor1: string;
  orbGlow: string;
  starAlpha: number;
  cloud: string;
  mountFar: string;
  mountNear: string;
  palace: string;
  rim: string;
  window: string;
  wall: string;
  wallTop: string;
  crowd: string;
  crowdLight: string;
  bannerA: string;
  bannerB: string;
  pillar: string;
  lantern: string;
  floorTop: string;
  floorBottom: string;
  tile: string;
  floorGlow: string;
}

const DUSK: ArenaPalette = {
  name: 'Dusk Courtyard',
  sky: [
    [0, '#140b33'],
    [0.3, '#3a1a5e'],
    [0.55, '#8a2f6b'],
    [0.75, '#e2553f'],
    [0.9, '#fba94a'],
    [1, '#ffe2a0'],
  ],
  orbX: 1200,
  orbY: 640,
  orbR: 150,
  orbColor0: '#fff6d0',
  orbColor1: '#ffb347',
  orbGlow: 'rgba(255,170,70,0.6)',
  starAlpha: 0.8,
  cloud: '#ffb38a',
  mountFar: '#4b2467',
  mountNear: '#33184f',
  palace: '#22103a',
  rim: '#ff9a52',
  window: '#ffc857',
  wall: '#2a1442',
  wallTop: '#4a2568',
  crowd: '#160a29',
  crowdLight: '#2b1648',
  bannerA: '#f97316',
  bannerB: '#e11d48',
  pillar: '#1c0d30',
  lantern: '#ffb347',
  floorTop: '#6b3f63',
  floorBottom: '#1d1030',
  tile: 'rgba(20,8,35,0.55)',
  floorGlow: 'rgba(255,150,70,0.38)',
};

const NIGHT: ArenaPalette = {
  name: 'Chandni Ghat',
  sky: [
    [0, '#050818'],
    [0.4, '#0d1b3d'],
    [0.7, '#1c3a6b'],
    [0.9, '#3b5d8f'],
    [1, '#7fa0c9'],
  ],
  orbX: 1200,
  orbY: 250,
  orbR: 92,
  orbColor0: '#ffffff',
  orbColor1: '#dbeafe',
  orbGlow: 'rgba(180,210,255,0.4)',
  starAlpha: 1,
  cloud: '#9db8e8',
  mountFar: '#12264a',
  mountNear: '#0c1b38',
  palace: '#0a1430',
  rim: '#8fb6ff',
  window: '#ffd27a',
  wall: '#101c3d',
  wallTop: '#22366a',
  crowd: '#070d20',
  crowdLight: '#12204a',
  bannerA: '#38bdf8',
  bannerB: '#f43f5e',
  pillar: '#0a1228',
  lantern: '#ffcf70',
  floorTop: '#2b3f6b',
  floorBottom: '#080e22',
  tile: 'rgba(5,10,25,0.6)',
  floorGlow: 'rgba(170,200,255,0.28)',
};

export const ARENAS: ArenaPalette[] = [DUSK, NIGHT];

const TAU = Math.PI * 2;

export interface ArenaLayers {
  palette: ArenaPalette;
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  near: HTMLCanvasElement;
}

function makeLayer(pxScale: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(WORLD_W * pxScale));
  c.height = Math.max(1, Math.round(LAYER_H * pxScale));
  const ctx = c.getContext('2d')!;
  ctx.scale(pxScale, pxScale);
  return [c, ctx];
}

export function createArenaLayers(index: number, pxScale: number): ArenaLayers {
  const palette = ARENAS[index % ARENAS.length];
  return { palette, far: makeLayer(pxScale)[0], mid: makeLayer(pxScale)[0], near: makeLayer(pxScale)[0] };
}

function layerCtx(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d')!;
  ctx.setTransform(c.width / WORLD_W, 0, 0, c.height / LAYER_H, 0, 0);
  return ctx;
}

function archPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y + h);
  ctx.lineTo(x - w / 2, y + w / 2);
  ctx.arc(x, y + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(x + w / 2, y + h);
  ctx.closePath();
}

/** Sky, stars, sun / moon and clouds. */
export function drawFar(layers: ArenaLayers): void {
  const pal = layers.palette;
  const ctx = layerCtx(layers.far);
  const rnd = seeded(11 + pal.orbY);

  // The strip above the scene (screen y < 0) continues the top sky colour.
  ctx.fillStyle = pal.sky[0][1];
  ctx.fillRect(0, 0, WORLD_W, LAYER_H);
  ctx.translate(0, ARENA_SHIFT);

  const g = ctx.createLinearGradient(0, 0, 0, 700);
  for (const [stop, color] of pal.sky) g.addColorStop(stop, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, VH);

  ctx.fillStyle = '#fff';
  for (let i = 0; i < 170; i++) {
    const x = rnd() * WORLD_W;
    const y = rnd() * rnd() * 470;
    const r = 0.7 + rnd() * 1.5;
    ctx.globalAlpha = pal.starAlpha * (0.3 + rnd() * 0.7);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const glow = ctx.createRadialGradient(pal.orbX, pal.orbY, pal.orbR * 0.5, pal.orbX, pal.orbY, pal.orbR * 3.6);
  glow.addColorStop(0, pal.orbGlow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WORLD_W, 780);

  const og = ctx.createRadialGradient(pal.orbX, pal.orbY - pal.orbR * 0.2, pal.orbR * 0.1, pal.orbX, pal.orbY, pal.orbR);
  og.addColorStop(0, pal.orbColor0);
  og.addColorStop(1, pal.orbColor1);
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(pal.orbX, pal.orbY, pal.orbR, 0, TAU);
  ctx.fill();

  ctx.fillStyle = pal.cloud;
  for (let i = 0; i < 10; i++) {
    const cx = rnd() * WORLD_W;
    const cy = 170 + rnd() * 420;
    const w = 220 + rnd() * 380;
    const h = 13 + rnd() * 22;
    ctx.globalAlpha = 0.14 + rnd() * 0.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w, h, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + w * 0.22, cy - h * 0.9, w * 0.55, h * 0.8, 0, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ridge(ctx, rnd, 640, 150, pal.mountFar, 0.0042);
  ridge(ctx, rnd, 690, 110, pal.mountNear, 0.0061);
}

function ridge(ctx: CanvasRenderingContext2D, rnd: () => number, baseY: number, amp: number, color: string, freq: number): void {
  const p1 = rnd() * TAU;
  const p2 = rnd() * TAU;
  const p3 = rnd() * TAU;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VH);
  for (let x = 0; x <= WORLD_W; x += 16) {
    const y = baseY - amp * (0.5 + 0.3 * Math.sin(x * freq + p1) + 0.18 * Math.sin(x * freq * 2.7 + p2) + 0.07 * Math.sin(x * freq * 7.3 + p3));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(WORLD_W, VH);
  ctx.closePath();
  ctx.fill();
}

/** Palace skyline, outer wall, palms. */
export function drawMid(layers: ArenaLayers): void {
  const pal = layers.palette;
  const ctx = layerCtx(layers.mid);
  ctx.translate(0, ARENA_SHIFT);
  const rnd = seeded(23);

  const path = new Path2D();
  // Outer wall with crenellations.
  path.rect(0, 650, WORLD_W, 90);
  for (let x = 0; x < WORLD_W; x += 44) path.rect(x, 632, 26, 20);
  // Main block.
  path.rect(720, 480, 960, 190);
  // Central onion dome.
  path.moveTo(1200 + 118, 430);
  path.arc(1200, 430, 118, 0, TAU);
  path.moveTo(1200, 246);
  path.lineTo(1166, 334);
  path.lineTo(1234, 334);
  path.closePath();
  path.rect(1196, 216, 8, 36);
  // Side domes.
  for (const cx of [900, 1500]) {
    path.moveTo(cx + 66, 470);
    path.arc(cx, 470, 66, 0, TAU);
    path.moveTo(cx, 372);
    path.lineTo(cx - 22, 420);
    path.lineTo(cx + 22, 420);
    path.closePath();
    path.rect(cx - 3, 350, 6, 26);
  }
  // Minarets.
  for (const cx of [610, 740, 1660, 1790]) {
    path.rect(cx - 20, 360, 40, 300);
    path.rect(cx - 28, 420, 56, 12);
    path.rect(cx - 28, 520, 56, 12);
    path.moveTo(cx + 28, 350);
    path.arc(cx, 350, 28, 0, TAU);
    path.moveTo(cx, 296);
    path.lineTo(cx - 12, 330);
    path.lineTo(cx + 12, 330);
    path.closePath();
  }
  ctx.fillStyle = pal.palace;
  ctx.fill(path);
  ctx.strokeStyle = pal.rim;
  ctx.globalAlpha = 0.32;
  ctx.lineWidth = 2.5;
  ctx.stroke(path);
  ctx.globalAlpha = 1;

  // Lit windows.
  ctx.fillStyle = pal.window;
  for (let x = 760; x <= 1640; x += 60) {
    if (Math.abs(x - 1200) < 80) continue;
    if (rnd() < 0.22) continue;
    ctx.globalAlpha = 0.5 + rnd() * 0.45;
    archPath(ctx, x, 520 + (rnd() < 0.5 ? 0 : 62), 22, 46);
    ctx.fill();
  }
  for (const cx of [610, 740, 1660, 1790]) {
    ctx.globalAlpha = 0.8;
    archPath(ctx, cx, 450, 14, 34);
    ctx.fill();
  }
  // Great gate.
  ctx.globalAlpha = 0.92;
  archPath(ctx, 1200, 540, 110, 130);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Palms.
  for (const [x, lean] of [
    [130, 40],
    [270, -30],
    [420, 26],
    [1990, -26],
    [2140, 34],
    [2280, -40],
  ]) {
    palm(ctx, x, 720, 250 + rnd() * 90, lean, pal.palace, rnd);
  }
}

function palm(ctx: CanvasRenderingContext2D, x: number, baseY: number, h: number, lean: number, color: string, rnd: () => number): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x + lean * 0.2, baseY - h * 0.55, x + lean, baseY - h);
  ctx.stroke();
  const tx = x + lean;
  const ty = baseY - h;
  ctx.lineWidth = 8;
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    const len = 95 + rnd() * 40;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len * 0.6 - 34, tx + Math.cos(a) * len, ty + Math.sin(a) * len * 0.45 + 46);
    ctx.stroke();
  }
}

/** Crowd, arena wall, pillars with lanterns and the stone floor. */
export function drawNear(layers: ArenaLayers): void {
  const pal = layers.palette;
  const ctx = layerCtx(layers.near);
  ctx.translate(0, ARENA_SHIFT);
  const rnd = seeded(37);
  const bottom = LAYER_H; // the floor runs to the bottom of the layer

  // Crowd silhouettes behind the wall.
  ctx.lineCap = 'round';
  for (let row = 0; row < 2; row++) {
    const y = 678 + row * 26;
    for (let x = -10; x < WORLD_W + 20; x += 30 + rnd() * 10) {
      const r = 12 + rnd() * 4;
      ctx.fillStyle = rnd() < 0.25 ? pal.crowdLight : pal.crowd;
      ctx.beginPath();
      ctx.arc(x, y - r, r, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y + 14, r * 1.5, 20, 0, 0, TAU);
      ctx.fill();
      if (rnd() < 0.13) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(x + r, y + 4);
        ctx.lineTo(x + r + 10, y - 36);
        ctx.stroke();
      }
    }
  }

  // Arena wall.
  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 716, WORLD_W, 100);
  ctx.fillStyle = pal.wallTop;
  ctx.fillRect(0, 711, WORLD_W, 10);
  for (let x = 75, i = 0; x < WORLD_W; x += 150, i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    archPath(ctx, x, 742, 84, 66);
    ctx.fill();
    ctx.fillStyle = i % 2 === 0 ? pal.bannerA : pal.bannerB;
    ctx.beginPath();
    ctx.moveTo(x - 12, 716);
    ctx.lineTo(x + 12, 716);
    ctx.lineTo(x + 12, 758);
    ctx.lineTo(x, 778);
    ctx.lineTo(x - 12, 758);
    ctx.closePath();
    ctx.fill();
  }

  // Pillars with hanging lanterns.
  for (const px of [130, 2270]) {
    const inward = px < 1200 ? 1 : -1;
    ctx.fillStyle = pal.pillar;
    ctx.fillRect(px - 34, 300, 68, 520);
    ctx.fillRect(px - 52, 288, 104, 28);
    ctx.fillRect(px - 50, 790, 100, 26);
    ctx.fillStyle = pal.rim;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(px + inward * 26 - 3, 316, 6, 474);
    ctx.globalAlpha = 1;
    // Bracket + lantern.
    const lx = px + inward * 96;
    ctx.strokeStyle = pal.pillar;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(px, 372);
    ctx.lineTo(lx, 372);
    ctx.lineTo(lx, 398);
    ctx.stroke();
    const lg = ctx.createRadialGradient(lx, 424, 6, lx, 424, 170);
    lg.addColorStop(0, pal.lantern);
    lg.addColorStop(0.25, 'rgba(255,190,90,0.35)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, 424, 170, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.lantern;
    ctx.fillRect(lx - 15, 400, 30, 46);
    ctx.fillStyle = pal.pillar;
    ctx.fillRect(lx - 19, 396, 38, 7);
    ctx.fillRect(lx - 19, 444, 38, 7);
  }

  // Stone floor.
  const fg = ctx.createLinearGradient(0, 806, 0, bottom);
  fg.addColorStop(0, pal.floorTop);
  fg.addColorStop(1, pal.floorBottom);
  ctx.fillStyle = fg;
  ctx.fillRect(0, 806, WORLD_W, bottom - 806);

  ctx.save();
  ctx.translate(1200, 812);
  ctx.scale(1, 0.3);
  const rg = ctx.createRadialGradient(0, 0, 20, 0, 0, 820);
  rg.addColorStop(0, pal.floorGlow);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(0, 0, 820, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = pal.tile;
  ctx.lineWidth = 3;
  ctx.beginPath();
  const spread = 1 + (2.1 * (bottom - 806)) / 274;
  for (let i = -16; i <= 16; i++) {
    ctx.moveTo(1200 + i * 84, 806);
    ctx.lineTo(1200 + i * 84 * spread, bottom);
  }
  for (let k = 1; k <= 8; k++) {
    const y = 806 + (bottom - 806) * Math.pow(k / 8, 1.7);
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_W, y);
  }
  ctx.stroke();

  // Centre emblem.
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(1200, 930, 380, 62, 0, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(1200, 930, 320, 52, 0, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * TAU;
    const rr = i % 2 === 0 ? 300 : 150;
    const ex = 1200 + Math.cos(a) * rr;
    const ey = 930 + Math.sin(a) * rr * 0.165;
    if (i === 0) ctx.moveTo(ex, ey);
    else ctx.lineTo(ex, ey);
  }
  ctx.stroke();

  // Darken the lower part so the touch controls stay readable.
  const vg = ctx.createLinearGradient(0, 760, 0, bottom);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 760, WORLD_W, bottom - 760);
}
