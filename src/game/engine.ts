import { DEFAULT_SETTINGS, uiStore } from '../state/ui';
import { AIController, AI_PROFILES } from './ai';
import { ARENAS, createArenaLayers, drawFar, drawMid, drawNear } from './arena';
import { sfx } from './audio';
import { ARENA_PAD, CAMERA_MARGIN, MIN_DIST, MIN_ZOOM, STEP, WORLD_W, clamp } from './constants';
import { CPU_STYLE, Fighter, MOVES, PLAYER_STYLE, createFighterInput, type FighterInput, type Move, type WorldHooks } from './fighter';
import { inputStore } from './input';
import { Bursts, P_DUST, P_EMBER, P_SPARK, Particles } from './particles';
import { Renderer, type Announce, type FrameState } from './renderer';
import type { Settings } from './types';

type Phase = 'attract' | 'intro' | 'fight' | 'ko' | 'roundEnd' | 'matchEnd';

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Owns the simulation, the fixed-step game loop and the match flow.
 *
 * - Simulation runs at a fixed 60 Hz step; rendering is throttled to the
 *   selected 30 or 60 FPS. Movement is therefore identical at any frame rate.
 * - All per-frame state is preallocated (no allocations in the loop).
 */
export class GameEngine implements WorldHooks {
  private readonly renderer: Renderer;
  readonly p1 = new Fighter('ARJUN', PLAYER_STYLE);
  readonly p2 = new Fighter('RAKA', CPU_STYLE);
  private readonly ai1 = new AIController();
  private readonly ai2 = new AIController();
  private readonly particles = new Particles();
  private readonly bursts = new Bursts();
  private readonly in1 = createFighterInput();
  private readonly idle = createFighterInput();
  private readonly ann: Announce = { text: '', sub: '', t: 0, dur: 1 };
  private readonly frame: FrameState;

  private raf = 0;
  private running = false;
  private last = 0;
  private acc = 0;
  private sinceRender = 0;
  private dirty = true;
  private fpsCount = 0;
  private fpsClock = 0;
  private fpsValue = 0;

  private settings: Settings = { ...DEFAULT_SETTINGS };
  private paused = false;

  private phase: Phase = 'attract';
  private phaseT = 0;
  private round = 1;
  private timer = 60;
  private readonly wins: [number, number] = [0, 0];
  private winner: Fighter | null = null;

  private freeze = 0;
  private slow = 0;
  private shake = 0;
  private flash = 0;
  private camX = WORLD_W / 2;
  private zoom = 1;
  private time = 0;
  private emberT = 0;

  private hits = 0;
  private maxCombo = 0;
  private matchTime = 0;

  private arenaIndex = -1;
  private arenaReady = false;
  private matchesPlayed = 0;
  private loadToken = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.frame = {
      p1: this.p1,
      p2: this.p2,
      camX: this.camX,
      zoom: 1,
      shakeX: 0,
      shakeY: 0,
      particles: this.particles,
      bursts: this.bursts,
      hud: false,
      timer: 60,
      round: 1,
      wins: this.wins,
      announce: null,
      flash: 0,
      fps: 0,
      showFps: false,
    };
    this.resetFighters();
  }

  /* ------------------------------ public ------------------------------ */

  /** Current UI screen, exposed for automated tests. */
  get debugScreen(): string {
    return uiStore.getSnapshot().screen;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    // Paint the first arena behind the main menu.
    void this.loadArena(0, this.loadToken);
  }

  destroy(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.renderer.resize(cssW, cssH, dpr);
    this.dirty = true;
  }

  applySettings(s: Settings): void {
    this.settings = { ...s };
    sfx.setEnabled(s.sound);
    this.dirty = true;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  setPaused(p: boolean): void {
    if (this.paused === p) return;
    this.paused = p;
    if (p) inputStore.releaseAll();
    this.last = performance.now();
    this.acc = 0;
    this.dirty = true;
    uiStore.set({ paused: p });
  }

  /** Loads the next arena (with a progress screen) and starts a fresh match. */
  async startMatch(): Promise<void> {
    const token = ++this.loadToken;
    this.setPaused(false);
    uiStore.set({ screen: 'loading', loading: 0, loadingLabel: 'Preparing arena', result: null, paused: false, editor: false });
    // The first match reuses the arena already painted for the menu; later matches alternate.
    const index = this.matchesPlayed === 0 && this.arenaReady ? this.arenaIndex : (this.arenaIndex + 1) % ARENAS.length;
    this.matchesPlayed++;
    await this.loadArena(index, token);
    if (token !== this.loadToken) return;
    this.round = 1;
    this.wins[0] = 0;
    this.wins[1] = 0;
    this.hits = 0;
    this.maxCombo = 0;
    this.matchTime = 0;
    uiStore.set({ screen: 'fight' });
    this.startRound();
  }

  toMenu(): void {
    this.loadToken++;
    this.setPaused(false);
    this.phase = 'attract';
    this.phaseT = 0;
    this.slow = 0;
    this.freeze = 0;
    this.resetFighters();
    this.particles.clear();
    this.bursts.clear();
    uiStore.set({ screen: 'menu', paused: false, editor: false, result: null });
  }

  /* ------------------------------ loading ----------------------------- */

  private async loadArena(index: number, token: number): Promise<void> {
    try {
      await Promise.race([document.fonts.load("700 64px Teko"), sleep(1200)]);
    } catch {
      /* font is optional */
    }
    if (token !== this.loadToken) return;
    if (this.arenaReady && this.arenaIndex === index) {
      // Already painted for the menu: only show the hand-over briefly.
      uiStore.set({ loading: 1, loadingLabel: 'Ready', arenaName: this.renderer.arenaName });
      await sleep(350);
      return;
    }
    const layers = createArenaLayers(index, Math.min(this.renderer.scale, 1.25));
    const steps: [string, () => void][] = [
      ['Painting the sky', () => drawFar(layers)],
      ['Raising the palace', () => drawMid(layers)],
      ['Lighting the lanterns', () => drawNear(layers)],
    ];
    for (let i = 0; i < steps.length; i++) {
      uiStore.set({ loadingLabel: steps[i][0], arenaName: layers.palette.name });
      await sleep(90);
      if (token !== this.loadToken) return;
      steps[i][1]();
      uiStore.set({ loading: (i + 1) / steps.length });
      await sleep(120);
      if (token !== this.loadToken) return;
    }
    this.renderer.setArena(layers);
    this.arenaIndex = index;
    this.arenaReady = true;
    this.dirty = true;
  }

  /* ------------------------------ match ------------------------------- */

  private resetFighters(): void {
    this.p1.reset(WORLD_W / 2 - 360, 1);
    this.p2.reset(WORLD_W / 2 + 360, -1);
    this.ai1.reset();
    this.ai2.reset();
    this.camX = WORLD_W / 2;
    this.zoom = 1;
  }

  private startRound(): void {
    this.resetFighters();
    this.timer = this.settings.roundTime;
    this.phase = 'intro';
    this.phaseT = 0;
    this.winner = null;
    this.freeze = 0;
    this.slow = 0;
    this.shake = 0;
    this.flash = 0;
    this.particles.clear();
    this.bursts.clear();
    inputStore.releaseAll();
    this.announce(`ROUND ${this.round}`, this.round > 1 ? `${this.wins[0]} - ${this.wins[1]}` : 'FIRST TO 2', 1.3);
    sfx.round();
  }

  private announce(text: string, sub: string, dur: number): void {
    this.ann.text = text;
    this.ann.sub = sub;
    this.ann.t = 0;
    this.ann.dur = dur;
  }

  private get quiet(): boolean {
    return this.phase === 'attract';
  }

  private nextRound(): void {
    if (this.wins[0] >= 2 || this.wins[1] >= 2) {
      this.phase = 'matchEnd';
      this.phaseT = 0;
      const won = this.wins[0] > this.wins[1];
      inputStore.releaseAll();
      uiStore.set({
        screen: 'result',
        result: {
          won,
          wins: [this.wins[0], this.wins[1]],
          rounds: this.round,
          time: this.matchTime,
          hits: this.hits,
          maxCombo: this.maxCombo,
          hpLeft: Math.round(this.p1.hp),
        },
      });
      if (won) sfx.win();
      else sfx.lose();
    } else {
      this.round++;
      this.startRound();
    }
  }

  private timeUp(): void {
    const p1 = this.p1;
    const p2 = this.p2;
    this.phase = 'roundEnd';
    this.phaseT = 0;
    this.winner = null;
    let sub = 'DRAW';
    if (p1.hp > p2.hp) {
      this.winner = p1;
      this.wins[0]++;
      sub = `${p1.name} WINS`;
    } else if (p2.hp > p1.hp) {
      this.winner = p2;
      this.wins[1]++;
      sub = `${p2.name} WINS`;
    }
    this.announce('TIME UP', sub, 2.6);
    sfx.bell();
    if (this.winner) {
      this.winner.state = 'win';
      this.winner.t = 0;
    }
  }

  private runPhase(real: number): void {
    switch (this.phase) {
      case 'attract':
        if ((this.p1.hp <= 0 || this.p2.hp <= 0) && this.phaseT > 2.6) {
          this.resetFighters();
          this.phaseT = 0;
          this.particles.clear();
        }
        break;
      case 'intro':
        if (this.phaseT >= 1.35) {
          this.phase = 'fight';
          this.phaseT = 0;
          this.announce('FIGHT!', '', 0.9);
          sfx.bell();
        }
        break;
      case 'fight':
        this.timer -= real;
        this.matchTime += real;
        if (this.timer <= 0) {
          this.timer = 0;
          this.timeUp();
        }
        break;
      case 'ko':
        if (this.phaseT > 1.25 && this.winner && this.winner.state !== 'win') {
          this.winner.state = 'win';
          this.winner.t = 0;
          this.announce(`${this.winner.name} WINS`, '', 1.9);
        }
        if (this.phaseT > 3.4) this.nextRound();
        break;
      case 'roundEnd':
        if (this.phaseT > 3.1) this.nextRound();
        break;
      case 'matchEnd':
        break;
    }
  }

  /* --------------------------- world hooks ---------------------------- */

  onAttack(_f: Fighter, kind: 'punch' | 'kick'): void {
    if (!this.quiet) sfx.whoosh();
    void kind;
  }

  onJump(_f: Fighter): void {
    if (!this.quiet) sfx.jump();
  }

  onLand(f: Fighter): void {
    for (let i = 0; i < 6; i++) {
      const dir = i < 3 ? -1 : 1;
      this.particles.spawn(
        P_DUST,
        f.x + dir * (10 + Math.random() * 30),
        f.y - 4,
        dir * (60 + Math.random() * 140),
        -20 - Math.random() * 50,
        0.35 + Math.random() * 0.25,
        12 + Math.random() * 10,
        6,
        -30,
        2.5,
      );
    }
    if (!this.quiet) sfx.land();
  }

  tryHit(a: Fighter, d: Fighter, m: Move): void {
    if (this.phase !== 'fight' && this.phase !== 'attract') return;
    if (d.state === 'ko') return;

    // Attack box in front of the attacker vs. the defender's body box.
    const reach = m.range;
    const hx0 = a.facing > 0 ? a.x + 20 : a.x - reach;
    const hx1 = a.facing > 0 ? a.x + reach : a.x - 20;
    if (hx1 < d.x - 58 || hx0 > d.x + 58) return;
    if (a.y - 40 < d.y - 430 || a.y - 410 > d.y) return;

    a.hasHit = true;
    const dir = a.facing;
    const kick = m === MOVES.kick;
    const ix = clamp(d.x - dir * 30, hx0, hx1);
    const iy = Math.min(d.y, a.y) - m.height;

    if (d.state === 'block') {
      d.hp = Math.max(1, d.hp - m.chip);
      d.blockStun = 0.16;
      d.vx = dir * 170;
      a.vx = -dir * 240;
      this.freeze = 0.04;
      this.shake = 5;
      this.bursts.spawn(ix, iy, 70, '#9bdcff', 0.14);
      this.sparks(ix, iy, 8, [4, 5], 620, dir);
      if (!this.quiet) sfx.block();
      return;
    }

    d.hp = Math.max(0, d.hp - m.damage);
    d.flash = 0.1;
    a.combo++;
    a.comboT = 1.1;
    if (a === this.p1 && !this.quiet) {
      this.hits++;
      if (a.combo > this.maxCombo) this.maxCombo = a.combo;
    }
    this.freeze = m.freeze;
    this.shake = kick ? 16 : 10;
    this.bursts.spawn(ix, iy, kick ? 110 : 86, '#fff7d6', 0.16);
    this.sparks(ix, iy, kick ? 16 : 11, [0, 1, 2, 3], 820, dir);
    if (!this.quiet) {
      if (kick) sfx.kick();
      else sfx.punch();
    }

    if (d.hp <= 0) {
      d.state = 'ko';
      d.t = 0;
      d.vx = dir * 720;
      d.vy = -760;
      d.grounded = false;
      const idx = a === this.p1 ? 0 : 1;
      if (this.phase === 'fight') {
        this.wins[idx]++;
        this.winner = a;
        this.phase = 'ko';
        this.phaseT = 0;
        this.slow = 0.9;
        this.flash = 0.55;
        this.shake = 24;
        this.announce('K.O.', '', 1.25);
        sfx.ko();
      } else {
        this.slow = 0.5;
      }
    } else {
      d.state = 'hit';
      d.t = 0;
      d.stun = m.stun;
      d.vx = dir * m.knock;
    }
  }

  private sparks(x: number, y: number, n: number, colors: number[], speed: number, dir: number): void {
    for (let i = 0; i < n; i++) {
      const ang = (Math.random() - 0.5) * Math.PI * 1.3;
      const v = speed * (0.35 + Math.random() * 0.85);
      this.particles.spawn(
        P_SPARK,
        x,
        y,
        Math.cos(ang) * v * dir,
        Math.sin(ang) * v - 120,
        0.16 + Math.random() * 0.24,
        5 + Math.random() * 6,
        colors[i % colors.length],
        1300,
        2.2,
      );
    }
  }

  /* ----------------------------- simulation --------------------------- */

  private readPlayer(): FighterInput {
    const i = this.in1;
    i.left = inputStore.isDown('left');
    i.right = inputStore.isDown('right');
    i.punch = inputStore.isDown('punch');
    i.kick = inputStore.isDown('kick');
    i.jump = inputStore.isDown('jump');
    i.block = inputStore.isDown('block');
    i.punchPressed = inputStore.takeLatch('punch');
    i.kickPressed = inputStore.takeLatch('kick');
    i.jumpPressed = inputStore.takeLatch('jump');
    return i;
  }

  private step(): void {
    const real = STEP;
    this.phaseT += real;
    this.ann.t += real;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - real * 2.5);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - real * 70);

    // Hit-stop: freeze the fighters for a few frames on impact.
    if (this.freeze > 0) {
      this.freeze -= real;
      this.bursts.update(real);
      this.particles.update(real * 0.25);
      return;
    }

    let dt = real;
    if (this.slow > 0) {
      this.slow -= real;
      dt = real * 0.35;
    }
    this.time += dt;

    let i1: FighterInput;
    let i2: FighterInput;
    if (this.phase === 'attract') {
      i1 = this.ai1.think(dt, this.p1, this.p2, AI_PROFILES.normal, false);
      i2 = this.ai2.think(dt, this.p2, this.p1, AI_PROFILES.normal, false);
    } else if (this.phase === 'intro' || this.phase === 'matchEnd') {
      i1 = this.idle;
      i2 = this.idle;
    } else {
      i1 = this.readPlayer();
      const passive = this.phase !== 'fight';
      i2 = this.ai2.think(dt, this.p2, this.p1, AI_PROFILES[this.settings.difficulty], passive);
    }

    this.runPhase(real);
    this.p1.update(dt, i1, this.p2, this);
    this.p2.update(dt, i2, this.p1, this);
    this.resolvePush();
    this.particles.update(dt);
    this.bursts.update(dt);
    this.ambient(dt);
    this.camera(real);
    inputStore.clearLatches();
  }

  /** Fighters never overlap, never leave the arena and never drift apart. */
  private resolvePush(): void {
    const a = this.p1;
    const b = this.p2;

    const maxSep = this.renderer.vw / MIN_ZOOM - 520;
    const mid = (a.x + b.x) / 2;
    a.x = clamp(a.x, mid - maxSep / 2, mid + maxSep / 2);
    b.x = clamp(b.x, mid - maxSep / 2, mid + maxSep / 2);

    const dx = b.x - a.x;
    const dist = Math.abs(dx);
    if (dist < MIN_DIST && Math.abs(a.y - b.y) < 230) {
      const sign = dx >= 0 ? 1 : -1;
      const push = (MIN_DIST - dist) / 2;
      a.x -= sign * push;
      b.x += sign * push;
    }
    if (a.x < ARENA_PAD) a.x = ARENA_PAD;
    if (b.x < ARENA_PAD) b.x = ARENA_PAD;
    if (a.x > WORLD_W - ARENA_PAD) a.x = WORLD_W - ARENA_PAD;
    if (b.x > WORLD_W - ARENA_PAD) b.x = WORLD_W - ARENA_PAD;
    // Cornered: the other fighter is pushed out instead.
    if (Math.abs(b.x - a.x) < MIN_DIST && Math.abs(a.y - b.y) < 230) {
      if (a.x <= ARENA_PAD + 0.5) b.x = a.x + MIN_DIST;
      else if (b.x >= WORLD_W - ARENA_PAD - 0.5) a.x = b.x - MIN_DIST;
      else if (b.x <= ARENA_PAD + 0.5) a.x = b.x + MIN_DIST;
      else if (a.x >= WORLD_W - ARENA_PAD - 0.5) b.x = a.x - MIN_DIST;
    }
  }

  private ambient(dt: number): void {
    this.emberT -= dt;
    if (this.emberT > 0) return;
    this.emberT = 0.13;
    const vw = this.renderer.vw / this.zoom;
    this.particles.spawn(
      P_EMBER,
      this.camX + (Math.random() - 0.5) * vw * 1.1,
      180 + Math.random() * 520,
      (Math.random() - 0.5) * 60,
      -30 - Math.random() * 70,
      2.5 + Math.random() * 2.5,
      2 + Math.random() * 2.5,
      Math.random() < 0.5 ? 7 : 1,
      -8,
      0.1,
    );
  }

  private camera(dt: number): void {
    const vw = this.renderer.vw;
    const need = Math.abs(this.p1.x - this.p2.x) + CAMERA_MARGIN;
    const zTarget = clamp(vw / need, MIN_ZOOM, 1);
    this.zoom += (zTarget - this.zoom) * (1 - Math.exp(-5 * dt));
    const half = vw / (2 * this.zoom);
    const c = half * 2 >= WORLD_W ? WORLD_W / 2 : clamp((this.p1.x + this.p2.x) / 2, half, WORLD_W - half);
    this.camX += (c - this.camX) * (1 - Math.exp(-7 * dt));
  }

  /* ------------------------------- loop ------------------------------- */

  private readonly loop = (ts: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);

    let dt = (ts - this.last) / 1000;
    this.last = ts;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;

    if (this.paused) {
      if (this.dirty) {
        this.dirty = false;
        this.draw();
      }
      return;
    }

    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP - 0.0005 && steps < 4) {
      this.step();
      this.acc -= STEP;
      steps++;
    }
    if (this.acc < 0) this.acc = 0;
    if (steps === 4 && this.acc > STEP) this.acc = 0; // drop backlog after a long stall

    this.sinceRender += steps;
    if (this.sinceRender >= (this.settings.fps === 30 ? 2 : 1)) {
      this.sinceRender = 0;
      this.dirty = false;
      this.draw();
      this.fpsCount++;
    }

    this.fpsClock += dt;
    if (this.fpsClock >= 0.5) {
      this.fpsValue = Math.round(this.fpsCount / this.fpsClock);
      this.fpsCount = 0;
      this.fpsClock = 0;
      if (this.settings.showFps) uiStore.set({ fps: this.fpsValue });
    }
  };

  private draw(): void {
    const fr = this.frame;
    fr.camX = this.camX;
    fr.zoom = this.zoom;
    fr.shakeX = this.shake > 0 ? (Math.random() * 2 - 1) * this.shake : 0;
    fr.shakeY = this.shake > 0 ? (Math.random() * 2 - 1) * this.shake * 0.6 : 0;
    fr.hud = this.phase !== 'attract' && this.phase !== 'matchEnd';
    fr.timer = this.timer;
    fr.round = this.round;
    fr.announce = this.ann.t < this.ann.dur ? this.ann : null;
    fr.flash = this.flash;
    fr.fps = this.fpsValue;
    fr.showFps = this.settings.showFps;
    this.renderer.render(fr);
  }
}
