import { ARENA_PAD, FLOOR_Y, GRAVITY, JUMP_V, MAX_HP, WALK_SPEED, WORLD_W, clamp } from './constants';
import { POSES, approachPose, copyPose, type Pose } from './poses';

export type FState = 'idle' | 'walk' | 'jump' | 'punch' | 'kick' | 'block' | 'hit' | 'ko' | 'win';

export interface FighterInput {
  left: boolean;
  right: boolean;
  punch: boolean;
  kick: boolean;
  jump: boolean;
  block: boolean;
  punchPressed: boolean;
  kickPressed: boolean;
  jumpPressed: boolean;
}

export function createFighterInput(): FighterInput {
  return {
    left: false,
    right: false,
    punch: false,
    kick: false,
    jump: false,
    block: false,
    punchPressed: false,
    kickPressed: false,
    jumpPressed: false,
  };
}

export interface Move {
  startup: number;
  active: number;
  recovery: number;
  /** Horizontal reach measured from the attacker's centre. */
  range: number;
  damage: number;
  stun: number;
  knock: number;
  chip: number;
  lunge: number;
  freeze: number;
  /** Height of the impact point above the feet (for effects). */
  height: number;
}

export const MOVES: Record<'punch' | 'kick', Move> = {
  punch: { startup: 0.07, active: 0.09, recovery: 0.15, range: 215, damage: 7, stun: 0.24, knock: 380, chip: 1, lunge: 230, freeze: 0.06, height: 300 },
  kick: { startup: 0.13, active: 0.11, recovery: 0.24, range: 268, damage: 11, stun: 0.34, knock: 640, chip: 2, lunge: 170, freeze: 0.09, height: 210 },
};

export interface FighterStyle {
  skin: string;
  skinDark: string;
  top: string;
  topDark: string;
  pants: string;
  pantsDark: string;
  band: string;
  hair: string;
  outline: string;
}

/** Hooks the fighter uses to talk to the match (hit detection, sounds, FX). */
export interface WorldHooks {
  tryHit(attacker: Fighter, defender: Fighter, move: Move): void;
  onLand(fighter: Fighter): void;
  onAttack(fighter: Fighter, kind: 'punch' | 'kick'): void;
  onJump(fighter: Fighter): void;
}

export class Fighter {
  x = 0;
  y = FLOOR_Y;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = 1;
  hp = MAX_HP;
  /** Trailing "damage taken" bar. */
  ghost = MAX_HP;
  state: FState = 'idle';
  t = 0;
  stun = 0;
  blockStun = 0;
  grounded = true;
  hasHit = false;
  flash = 0;
  walkPhase = 0;
  clock = 0;
  /** Consecutive hits this fighter has landed. */
  combo = 0;
  comboT = 0;

  private bufP = 0;
  private bufK = 0;
  private bufJ = 0;
  private world: WorldHooks | null = null;

  readonly pose: Pose = { ...POSES.idle };
  private readonly target: Pose = { ...POSES.idle };

  constructor(
    public readonly name: string,
    public readonly style: FighterStyle,
  ) {}

  reset(x: number, facing: 1 | -1): void {
    this.x = x;
    this.y = FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = MAX_HP;
    this.ghost = MAX_HP;
    this.state = 'idle';
    this.t = 0;
    this.stun = 0;
    this.blockStun = 0;
    this.grounded = true;
    this.hasHit = false;
    this.flash = 0;
    this.walkPhase = 0;
    this.combo = 0;
    this.comboT = 0;
    this.bufP = this.bufK = this.bufJ = 0;
    copyPose(this.pose, POSES.idle);
  }

  get attacking(): boolean {
    return this.state === 'punch' || this.state === 'kick';
  }

  private startAttack(kind: 'punch' | 'kick'): void {
    this.state = kind;
    this.t = 0;
    this.hasHit = false;
    this.vx = this.facing * MOVES[kind].lunge;
    this.bufP = this.bufK = 0;
    this.world?.onAttack(this, kind);
  }

  update(dt: number, inp: FighterInput, opp: Fighter, world: WorldHooks): void {
    this.world = world;
    this.t += dt;
    this.clock += dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    if (this.ghost > this.hp) this.ghost = Math.max(this.hp, this.ghost - 26 * dt);

    // Short input buffers so a tap during recovery still comes out.
    if (inp.punchPressed) this.bufP = 0.16;
    else if (this.bufP > 0) this.bufP -= dt;
    if (inp.kickPressed) this.bufK = 0.16;
    else if (this.bufK > 0) this.bufK -= dt;
    if (inp.jumpPressed) this.bufJ = 0.14;
    else if (this.bufJ > 0) this.bufJ -= dt;

    const move = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const dir: 1 | -1 = opp.x >= this.x ? 1 : -1;
    let rate = 14;

    switch (this.state) {
      case 'idle':
      case 'walk': {
        this.facing = dir;
        if (this.bufP > 0) {
          this.startAttack('punch');
          break;
        }
        if (this.bufK > 0) {
          this.startAttack('kick');
          break;
        }
        if (this.bufJ > 0) {
          this.bufJ = 0;
          this.state = 'jump';
          this.t = 0;
          this.grounded = false;
          this.vy = -JUMP_V;
          this.vx = move * WALK_SPEED * 0.85;
          world.onJump(this);
          break;
        }
        if (inp.block) {
          this.state = 'block';
          this.t = 0;
          this.blockStun = 0;
          break;
        }
        const back = move !== 0 && move !== this.facing;
        const speed = WALK_SPEED * (back ? 0.8 : 1);
        this.vx += (move * speed - this.vx) * Math.min(1, dt * 18);
        this.state = move !== 0 ? 'walk' : 'idle';
        if (move !== 0) this.walkPhase += dt * 11 * move * this.facing;
        break;
      }

      case 'jump': {
        this.vx += (move * WALK_SPEED * 0.85 - this.vx) * Math.min(1, dt * 4);
        this.vy += GRAVITY * dt;
        this.y += this.vy * dt;
        if (this.y >= FLOOR_Y && this.vy > 0) {
          this.y = FLOOR_Y;
          this.vy = 0;
          this.grounded = true;
          this.state = 'idle';
          this.t = 0;
          world.onLand(this);
        }
        rate = 16;
        break;
      }

      case 'punch':
      case 'kick': {
        const m = MOVES[this.state];
        this.vx -= this.vx * Math.min(1, dt * 12);
        const activeEnd = m.startup + m.active;
        if (!this.hasHit && this.t >= m.startup && this.t < activeEnd) world.tryHit(this, opp, m);
        if (this.t >= activeEnd + m.recovery) {
          this.state = 'idle';
          this.t = 0;
        }
        if (this.t < activeEnd) rate = this.state === 'punch' ? 40 : 28;
        else rate = 12;
        break;
      }

      case 'block': {
        this.facing = dir;
        this.vx -= this.vx * Math.min(1, dt * 14);
        if (this.blockStun > 0) this.blockStun -= dt;
        else if (!inp.block) {
          this.state = 'idle';
          this.t = 0;
        }
        rate = 32;
        break;
      }

      case 'hit': {
        this.vx -= this.vx * Math.min(1, dt * 7);
        if (this.t >= this.stun) {
          this.state = 'idle';
          this.t = 0;
        }
        rate = 30;
        break;
      }

      case 'ko': {
        if (!this.grounded) {
          this.vy += GRAVITY * dt;
          this.y += this.vy * dt;
          if (this.y >= FLOOR_Y && this.vy > 0) {
            this.y = FLOOR_Y;
            this.vy = 0;
            this.grounded = true;
            world.onLand(this);
          }
        } else {
          this.vx -= this.vx * Math.min(1, dt * 6);
        }
        rate = this.grounded ? 9 : 14;
        break;
      }

      case 'win': {
        this.vx -= this.vx * Math.min(1, dt * 10);
        rate = 7;
        break;
      }
    }

    // Knocked out of the air mid-jump: keep falling until the ground is hit.
    if (!this.grounded && this.state !== 'jump' && this.state !== 'ko') {
      this.vy += GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y >= FLOOR_Y && this.vy > 0) {
        this.y = FLOOR_Y;
        this.vy = 0;
        this.grounded = true;
      }
    }

    this.x += this.vx * dt;
    this.x = clamp(this.x, ARENA_PAD, WORLD_W - ARENA_PAD);

    this.pickTarget();
    approachPose(this.pose, this.target, 1 - Math.exp(-rate * dt));
  }

  private pickTarget(): void {
    const tg = this.target;
    switch (this.state) {
      case 'idle': {
        copyPose(tg, POSES.idle);
        const b = Math.sin(this.clock * 3.6);
        tg.lean += 0.02 * b;
        tg.fA1 += 0.06 * Math.sin(this.clock * 5.1);
        tg.bA2 += 0.05 * b;
        tg.fFy += 5 * b;
        tg.bFy += 5 * b;
        break;
      }
      case 'walk': {
        copyPose(tg, POSES.idle);
        const s = Math.sin(this.walkPhase);
        const c = Math.cos(this.walkPhase);
        tg.fFx = 12 + 62 * s;
        tg.bFx = -12 - 62 * s;
        tg.fFy = 180 - 18 * Math.max(0, c);
        tg.bFy = 180 - 18 * Math.max(0, -c);
        tg.lean = 0.2;
        break;
      }
      case 'punch':
      case 'kick': {
        const m = MOVES[this.state];
        copyPose(tg, this.t < m.startup + m.active ? POSES[this.state] : POSES.idle);
        break;
      }
      case 'jump':
        copyPose(tg, this.vy > 500 ? POSES.idle : POSES.jump);
        break;
      case 'block':
        copyPose(tg, POSES.block);
        break;
      case 'hit':
        copyPose(tg, POSES.hit);
        break;
      case 'ko':
        copyPose(tg, POSES.ko);
        break;
      case 'win':
        copyPose(tg, POSES.win);
        tg.fA2 += 0.12 * Math.sin(this.clock * 7);
        tg.bA2 += 0.12 * Math.sin(this.clock * 7 + 1);
        break;
    }
  }
}

export const PLAYER_STYLE: FighterStyle = {
  skin: '#d0945a',
  skinDark: '#a06a3c',
  top: '#f97316',
  topDark: '#b4460b',
  pants: '#f8ead0',
  pantsDark: '#c8b48a',
  band: '#fde047',
  hair: '#1c1010',
  outline: '#1a0b12',
};

export const CPU_STYLE: FighterStyle = {
  skin: '#b0744a',
  skinDark: '#84512f',
  top: '#0ea5e9',
  topDark: '#0369a1',
  pants: '#27364f',
  pantsDark: '#172236',
  band: '#fb7185',
  hair: '#0b0b12',
  outline: '#06101c',
};
