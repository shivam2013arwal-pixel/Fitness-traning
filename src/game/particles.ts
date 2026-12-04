/**
 * Fixed-size particle pools. Everything is preallocated so the game loop never
 * allocates while fighting (no GC hitches during attacks / effects).
 */
export const MAX_PARTICLES = 240;
export const P_SPARK = 0;
export const P_DUST = 1;
export const P_EMBER = 2;

export const P_COLORS = ['#fff7d6', '#ffd166', '#ff9f43', '#ff6b6b', '#9bdcff', '#d9c8ff', '#e8d8c0', '#ffb347'];

export class Particles {
  readonly x = new Float32Array(MAX_PARTICLES);
  readonly y = new Float32Array(MAX_PARTICLES);
  readonly vx = new Float32Array(MAX_PARTICLES);
  readonly vy = new Float32Array(MAX_PARTICLES);
  readonly life = new Float32Array(MAX_PARTICLES);
  readonly maxLife = new Float32Array(MAX_PARTICLES);
  readonly size = new Float32Array(MAX_PARTICLES);
  readonly grav = new Float32Array(MAX_PARTICLES);
  readonly drag = new Float32Array(MAX_PARTICLES);
  readonly kind = new Uint8Array(MAX_PARTICLES);
  readonly color = new Uint8Array(MAX_PARTICLES);
  n = 0;

  clear(): void {
    this.n = 0;
  }

  spawn(
    kind: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: number,
    grav: number,
    drag: number,
  ): void {
    if (this.n >= MAX_PARTICLES) return;
    const i = this.n++;
    this.kind[i] = kind;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.color[i] = color;
    this.grav[i] = grav;
    this.drag[i] = drag;
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // Swap-remove: move the last live particle into this slot.
        const last = --this.n;
        if (i !== last) {
          this.kind[i] = this.kind[last];
          this.x[i] = this.x[last];
          this.y[i] = this.y[last];
          this.vx[i] = this.vx[last];
          this.vy[i] = this.vy[last];
          this.life[i] = this.life[last];
          this.maxLife[i] = this.maxLife[last];
          this.size[i] = this.size[last];
          this.color[i] = this.color[last];
          this.grav[i] = this.grav[last];
          this.drag[i] = this.drag[last];
        }
        continue;
      }
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] *= k;
      this.vy[i] = this.vy[i] * k + this.grav[i] * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      i++;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.lineCap = 'round';
    for (let i = 0; i < this.n; i++) {
      const a = this.life[i] / this.maxLife[i];
      const col = P_COLORS[this.color[i]];
      if (this.kind[i] === P_SPARK) {
        ctx.globalAlpha = a;
        ctx.strokeStyle = col;
        ctx.lineWidth = this.size[i] * (0.4 + 0.6 * a);
        ctx.beginPath();
        ctx.moveTo(this.x[i], this.y[i]);
        ctx.lineTo(this.x[i] - this.vx[i] * 0.035, this.y[i] - this.vy[i] * 0.035);
        ctx.stroke();
      } else if (this.kind[i] === P_DUST) {
        ctx.globalAlpha = a * 0.45;
        ctx.fillStyle = col;
        const r = this.size[i] * (1 + (1 - a) * 1.6);
        ctx.beginPath();
        ctx.arc(this.x[i], this.y[i], r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(this.x[i], this.y[i], this.size[i], 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

const MAX_BURSTS = 6;

/** Short impact flashes drawn at the hit point. */
export class Bursts {
  private readonly x = new Float32Array(MAX_BURSTS);
  private readonly y = new Float32Array(MAX_BURSTS);
  private readonly t = new Float32Array(MAX_BURSTS);
  private readonly dur = new Float32Array(MAX_BURSTS);
  private readonly size = new Float32Array(MAX_BURSTS);
  private readonly color = new Array<string>(MAX_BURSTS).fill('#fff');
  private next = 0;

  spawn(x: number, y: number, size: number, color: string, dur = 0.16): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX_BURSTS;
    this.x[i] = x;
    this.y[i] = y;
    this.t[i] = 0;
    this.dur[i] = dur;
    this.size[i] = size;
    this.color[i] = color;
  }

  clear(): void {
    for (let i = 0; i < MAX_BURSTS; i++) this.t[i] = this.dur[i];
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_BURSTS; i++) {
      if (this.t[i] < this.dur[i]) this.t[i] += dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_BURSTS; i++) {
      if (this.t[i] >= this.dur[i]) continue;
      const k = this.t[i] / this.dur[i];
      const r = this.size[i] * (0.45 + 0.75 * k);
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = this.color[i];
      ctx.beginPath();
      const spikes = 8;
      for (let s = 0; s < spikes * 2; s++) {
        const ang = (s / (spikes * 2)) * Math.PI * 2 + 0.3;
        const rad = s % 2 === 0 ? r : r * 0.38;
        const px = this.x[i] + Math.cos(ang) * rad;
        const py = this.y[i] + Math.sin(ang) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 5 * (1 - k);
      ctx.beginPath();
      ctx.arc(this.x[i], this.y[i], r * 1.05, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
