import type { ArenaLayers } from './arena';
import { ARENA_SHIFT, FLOOR_Y, FONT, LAYER_H, MAX_HP, VH, WORLD_W, clamp } from './constants';
import type { Fighter } from './fighter';
import type { Bursts, Particles } from './particles';
import { HEAD_R, createJoints, solveJoints } from './poses';

export interface Announce {
  text: string;
  sub: string;
  t: number;
  dur: number;
}

/** Everything the renderer needs for one frame (reused, never reallocated). */
export interface FrameState {
  p1: Fighter;
  p2: Fighter;
  /** Camera centre in world units. */
  camX: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
  particles: Particles;
  bursts: Bursts;
  hud: boolean;
  timer: number;
  round: number;
  wins: [number, number];
  announce: Announce | null;
  flash: number;
  fps: number;
  showFps: boolean;
}

const TAU = Math.PI * 2;
/** How much each background layer moves relative to the camera. */
const PARALLAX = [0.35, 0.7, 1];

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private layers: ArenaLayers | null = null;
  private readonly joints = createJoints();
  private topColor = '#140b33';
  private bottomColor = '#1d1030';
  private hudKey = '';
  private gradP1: CanvasGradient | null = null;
  private gradP2: CanvasGradient | null = null;

  /** Pixels per virtual unit. */
  scale = 1;
  /** Virtual width of the visible stage (VH * aspect). */
  vw = VH * (16 / 9);

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
  }

  get arenaName(): string {
    return this.layers?.palette.name ?? '';
  }

  setArena(layers: ArenaLayers): void {
    this.layers = layers;
    this.topColor = layers.palette.sky[0][1];
    this.bottomColor = layers.palette.floorBottom;
    this.hudKey = '';
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    const c = this.ctx.canvas;
    const w = Math.max(2, Math.round(cssW * dpr));
    const h = Math.max(2, Math.round(cssH * dpr));
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    this.scale = h / VH;
    this.vw = (w / h) * VH;
    this.hudKey = '';
  }

  render(fr: FrameState): void {
    const ctx = this.ctx;
    const s = this.scale;
    const vw = this.vw;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.globalAlpha = 1;

    const L = this.layers;
    if (!L) {
      ctx.fillStyle = '#140b33';
      ctx.fillRect(0, 0, vw, VH);
    } else {
      // Zoom in a touch while the screen shakes so the edges never show.
      const z = fr.zoom * (1 + fr.shakeX * 0.004);
      ctx.save();
      ctx.translate(fr.shakeX, fr.shakeY);
      ctx.translate(vw / 2, FLOOR_Y);
      ctx.scale(z, z);
      ctx.translate(-vw / 2, -FLOOR_Y);

      if (z < 1) {
        ctx.fillStyle = this.topColor;
        ctx.fillRect(-400, -4000, vw + 800, 4000 - ARENA_SHIFT);
        ctx.fillStyle = this.bottomColor;
        ctx.fillRect(-400, VH, vw + 800, 4000);
      }

      const left = fr.camX - vw / (2 * z);
      ctx.drawImage(L.far, -left * PARALLAX[0], -ARENA_SHIFT, WORLD_W, LAYER_H);
      ctx.drawImage(L.mid, -left * PARALLAX[1], -ARENA_SHIFT, WORLD_W, LAYER_H);
      ctx.drawImage(L.near, -left, -ARENA_SHIFT, WORLD_W, LAYER_H);

      this.shadow(ctx, fr.p1);
      this.shadow(ctx, fr.p2);
      // The fighter who is attacking is drawn on top.
      if (fr.p1.attacking && !fr.p2.attacking) {
        this.fighter(ctx, fr.p2);
        this.fighter(ctx, fr.p1);
      } else {
        this.fighter(ctx, fr.p1);
        this.fighter(ctx, fr.p2);
      }
      fr.particles.draw(ctx);
      fr.bursts.draw(ctx);
      ctx.restore();
    }

    if (fr.flash > 0) {
      ctx.globalAlpha = Math.min(1, fr.flash);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, vw, VH);
      ctx.globalAlpha = 1;
    }

    if (fr.hud) this.hud(ctx, fr);
    if (fr.showFps) {
      ctx.font = `600 30px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(`${fr.fps} FPS`, 16, 36);
    }
  }

  /* ----------------------------- fighters ----------------------------- */

  private shadow(ctx: CanvasRenderingContext2D, f: Fighter): void {
    const h = clamp((FLOOR_Y - f.y) / 420, 0, 1);
    const lying = f.state === 'ko' && f.grounded;
    const rx = (lying ? 150 : 96) * (1 - h * 0.45);
    ctx.globalAlpha = 0.4 * (1 - h * 0.5);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(f.x, FLOOR_Y + 4, rx, 17 * (1 - h * 0.3), 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private limb(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    w: number,
    color: string,
    outline: string,
  ): void {
    ctx.lineCap = 'round';
    ctx.strokeStyle = outline;
    ctx.lineWidth = w + 8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  private disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, outline: string): void {
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  private fighter(ctx: CanvasRenderingContext2D, f: Fighter): void {
    solveJoints(f.pose, f.facing, f.x, f.y, f.grounded, this.joints);
    const j = this.joints;
    const st = f.style;
    const fl = f.flash > 0;
    const O = st.outline;
    const skin = fl ? '#ffffff' : st.skin;
    const skinD = fl ? '#ffffff' : st.skinDark;
    const top = fl ? '#ffffff' : st.top;
    const topD = fl ? '#ffffff' : st.topDark;
    const pants = fl ? '#ffffff' : st.pants;
    const pantsD = fl ? '#ffffff' : st.pantsDark;
    const band = fl ? '#ffffff' : st.band;
    const hair = fl ? '#ffffff' : st.hair;
    const d = f.facing;

    // Back arm and leg (shaded).
    this.limb(ctx, j.shX, j.shY, j.bElbowX, j.bElbowY, 27, topD, O);
    this.limb(ctx, j.bElbowX, j.bElbowY, j.bHandX, j.bHandY, 22, skinD, O);
    this.disc(ctx, j.bHandX, j.bHandY, 16, skinD, O);
    this.limb(ctx, j.hipX, j.hipY, j.bKneeX, j.bKneeY, 37, pantsD, O);
    this.limb(ctx, j.bKneeX, j.bKneeY, j.bFootX, j.bFootY, 30, pantsD, O);
    this.limb(ctx, j.bFootX - 8 * d, j.bFootY + 4, j.bFootX + 30 * d, j.bFootY + 6, 20, skinD, O);

    // Neck, torso, sash.
    this.limb(ctx, j.shX, j.shY, j.headX, j.headY, 20, skin, O);
    this.limb(ctx, j.hipX, j.hipY, j.shX, j.shY, 64, top, O);
    this.limb(ctx, j.hipX - 26, j.hipY - 8, j.hipX + 26, j.hipY - 8, 18, band, O);

    // Front leg.
    this.limb(ctx, j.hipX, j.hipY, j.fKneeX, j.fKneeY, 37, pants, O);
    this.limb(ctx, j.fKneeX, j.fKneeY, j.fFootX, j.fFootY, 30, pants, O);
    this.limb(ctx, j.fFootX - 8 * d, j.fFootY + 4, j.fFootX + 30 * d, j.fFootY + 6, 20, skin, O);

    // Head, drawn in a mirrored local space so +x is always "forward".
    ctx.save();
    ctx.translate(j.headX, j.headY);
    ctx.scale(d, 1);
    ctx.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.moveTo(-HEAD_R + 2, -14);
      for (let i = 1; i <= 5; i++) {
        const px = -HEAD_R + 2 - i * 17;
        const py = -14 + i * 5 + Math.sin(f.clock * 9 + i * 0.9 + k * 1.7) * (4 + i * 1.2) + k * 8;
        ctx.lineTo(px, py);
      }
      ctx.strokeStyle = O;
      ctx.lineWidth = 13 - k * 2;
      ctx.stroke();
      ctx.strokeStyle = band;
      ctx.lineWidth = 9 - k * 2;
      ctx.stroke();
    }
    this.disc(ctx, 0, 0, HEAD_R, skin, O);
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, 0, HEAD_R + 3, -0.82, 2.64 - TAU, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = band;
    ctx.lineWidth = 11;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(-HEAD_R + 1, -13);
    ctx.lineTo(HEAD_R - 2, -17);
    ctx.stroke();
    ctx.fillStyle = '#120a0a';
    ctx.beginPath();
    ctx.ellipse(HEAD_R * 0.5, -2, 4.5, 6, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = hair;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(HEAD_R * 0.2, -8);
    ctx.lineTo(HEAD_R * 0.82, -5);
    ctx.stroke();
    ctx.restore();

    // Front arm on top.
    this.limb(ctx, j.shX, j.shY, j.fElbowX, j.fElbowY, 28, top, O);
    this.limb(ctx, j.fElbowX, j.fElbowY, j.fHandX, j.fHandY, 23, skin, O);
    this.disc(ctx, j.fHandX, j.fHandY, 18, skin, O);
  }

  /* -------------------------------- HUD -------------------------------- */

  private para(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, h: number): void {
    const sk = 12;
    ctx.beginPath();
    ctx.moveTo(x0 + sk, y);
    ctx.lineTo(x1 + sk, y);
    ctx.lineTo(x1 - sk, y + h);
    ctx.lineTo(x0 - sk, y + h);
    ctx.closePath();
  }

  private bar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frac: number,
    ghost: number,
    anchorRight: boolean,
    grad: CanvasGradient | null,
    low: boolean,
    pulse: boolean,
  ): void {
    this.para(ctx, x, x + w, y, h);
    ctx.fillStyle = 'rgba(8,4,18,0.8)';
    ctx.fill();
    if (ghost > frac + 0.002) {
      const g0 = anchorRight ? x + w * (1 - ghost) : x;
      const g1 = anchorRight ? x + w : x + w * ghost;
      this.para(ctx, g0, g1, y, h);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
    }
    if (frac > 0.001) {
      const h0 = anchorRight ? x + w * (1 - frac) : x;
      const h1 = anchorRight ? x + w : x + w * frac;
      this.para(ctx, h0, h1, y, h);
      ctx.fillStyle = low ? (pulse ? '#fca5a5' : '#ef4444') : (grad ?? '#fbbf24');
      ctx.fill();
    }
    // Gloss line.
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 4, y + 7, w - 8, 7);
    this.para(ctx, x, x + w, y, h);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  private hud(ctx: CanvasRenderingContext2D, fr: FrameState): void {
    const vw = this.vw;
    const cx = vw / 2;
    const margin = 215;
    const gap = 98;
    const y = 44;
    const h = 46;
    const barW = cx - gap - margin;

    const key = `${vw}|${barW}`;
    if (key !== this.hudKey) {
      this.hudKey = key;
      const g1 = ctx.createLinearGradient(margin, 0, margin + barW, 0);
      g1.addColorStop(0, '#fde047');
      g1.addColorStop(1, '#f97316');
      this.gradP1 = g1;
      const g2 = ctx.createLinearGradient(vw - margin - barW, 0, vw - margin, 0);
      g2.addColorStop(0, '#2563eb');
      g2.addColorStop(1, '#67e8f9');
      this.gradP2 = g2;
    }

    const pulse = Math.sin(performance.now() * 0.014) > 0;
    this.bar(ctx, margin, y, barW, h, fr.p1.hp / MAX_HP, fr.p1.ghost / MAX_HP, true, this.gradP1, fr.p1.hp <= 25, pulse);
    this.bar(ctx, vw - margin - barW, y, barW, h, fr.p2.hp / MAX_HP, fr.p2.ghost / MAX_HP, false, this.gradP2, fr.p2.hp <= 25, pulse);

    ctx.textBaseline = 'alphabetic';
    ctx.font = `600 38px ${FONT}`;
    ctx.fillStyle = '#ffe9c4';
    ctx.textAlign = 'left';
    ctx.fillText(fr.p1.name, margin + 2, y + h + 42);
    ctx.textAlign = 'right';
    ctx.fillText(fr.p2.name, vw - margin - 2, y + h + 42);

    // Round win pips next to the timer.
    for (let i = 0; i < 2; i++) {
      const py = y + h + 30;
      const lx = cx - gap - 14 - i * 38;
      const rx = cx + gap + 14 + i * 38;
      for (const [px, on] of [
        [lx, fr.wins[0] > i],
        [rx, fr.wins[1] > i],
      ] as [number, boolean][]) {
        ctx.beginPath();
        ctx.moveTo(px, py - 12);
        ctx.lineTo(px + 12, py);
        ctx.lineTo(px, py + 12);
        ctx.lineTo(px - 12, py);
        ctx.closePath();
        ctx.fillStyle = on ? '#fbbf24' : 'rgba(8,4,18,0.7)';
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    // Timer, top centre.
    ctx.beginPath();
    ctx.arc(cx, 92, 60, 0, TAU);
    ctx.fillStyle = 'rgba(12,6,26,0.92)';
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.font = `700 76px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = fr.timer <= 10 ? '#ff6b6b' : '#ffffff';
    ctx.fillText(String(Math.ceil(fr.timer)), cx, 119);

    // Combo counters.
    if (fr.p1.combo >= 2) {
      ctx.font = `700 72px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#1a0b2e';
      const text = `${fr.p1.combo} HITS!`;
      ctx.strokeText(text, margin + 4, 262);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(text, margin + 4, 262);
    }
    if (fr.p2.combo >= 2) {
      ctx.font = `700 72px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#1a0b2e';
      const text = `${fr.p2.combo} HITS!`;
      ctx.strokeText(text, vw - margin - 4, 262);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(text, vw - margin - 4, 262);
    }

    // Announcer banner.
    const a = fr.announce;
    if (a) {
      const k = a.t / a.dur;
      const inK = Math.min(1, a.t / 0.16);
      const ease = 1 - (1 - inK) * (1 - inK);
      const scale = 1 + (1 - ease) * 1.5;
      const alpha = k > 0.78 ? Math.max(0, (1 - k) / 0.22) : Math.min(1, a.t / 0.06);
      ctx.save();
      ctx.translate(cx, 300);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.font = `700 170px ${FONT}`;
      ctx.lineWidth = 20;
      ctx.strokeStyle = '#1a0b2e';
      ctx.strokeText(a.text, 0, 0);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(a.text, 0, 0);
      if (a.sub) {
        ctx.font = `600 64px ${FONT}`;
        ctx.lineWidth = 10;
        ctx.strokeText(a.sub, 0, 96);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(a.sub, 0, 96);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}
