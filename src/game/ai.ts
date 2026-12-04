import type { Fighter, FighterInput } from './fighter';
import { createFighterInput, MOVES } from './fighter';
import type { Difficulty } from './types';

export interface AiProfile {
  /** Chance to block an attack that is coming. */
  block: number;
  /** Reaction time before the block can start (seconds). */
  react: number;
  /** Chance to attack when in range and off cooldown. */
  attack: number;
  minCd: number;
  varCd: number;
}

export const AI_PROFILES: Record<Difficulty, AiProfile> = {
  easy: { block: 0.18, react: 0.22, attack: 0.3, minCd: 0.7, varCd: 1.0 },
  normal: { block: 0.45, react: 0.12, attack: 0.55, minCd: 0.4, varCd: 0.7 },
  hard: { block: 0.75, react: 0.04, attack: 0.85, minCd: 0.2, varCd: 0.4 },
};

/**
 * A small state machine that drives a fighter through the same input struct
 * the touch controls use, so CPU and player obey identical rules.
 */
export class AIController {
  private cooldown = 0.6;
  private blockT = 0;
  private moveDir = 0;
  private moveT = 0;
  private rolled = false;
  private blockRoll = false;
  private readonly out: FighterInput = createFighterInput();

  reset(): void {
    this.cooldown = 0.6;
    this.blockT = 0;
    this.moveDir = 0;
    this.moveT = 0;
    this.rolled = false;
    this.blockRoll = false;
  }

  /**
   * @param passive when true the CPU only stands down (used once the round is over)
   */
  think(dt: number, me: Fighter, opp: Fighter, profile: AiProfile, passive: boolean): FighterInput {
    const o = this.out;
    o.left = o.right = o.punch = o.kick = o.jump = o.block = false;
    o.punchPressed = o.kickPressed = o.jumpPressed = false;

    this.cooldown -= dt;
    const dist = Math.abs(opp.x - me.x);
    const toward = opp.x >= me.x ? 1 : -1;

    if (passive || me.state === 'ko' || me.state === 'win' || me.state === 'hit') return o;

    // Defence: notice an attack after a reaction delay and maybe block it.
    if (opp.attacking) {
      const m = MOVES[opp.state as 'punch' | 'kick'];
      if (!this.rolled && opp.t >= profile.react) {
        this.rolled = true;
        this.blockRoll = Math.random() < profile.block;
      }
      if (this.blockRoll && opp.t < m.startup + m.active && dist < 360) {
        this.blockT = 0.22;
      }
    } else {
      this.rolled = false;
    }

    if (this.blockT > 0) {
      this.blockT -= dt;
      o.block = true;
      return o;
    }

    // Footwork.
    this.moveT -= dt;
    if (this.moveT <= 0) {
      this.moveT = 0.18 + Math.random() * 0.45;
      if (dist > 250) this.moveDir = Math.random() < 0.9 ? toward : 0;
      else if (dist < 120) this.moveDir = Math.random() < 0.5 ? -toward : 0;
      else this.moveDir = Math.random() < 0.3 ? toward : 0;
    }
    if (this.moveDir > 0) o.right = true;
    else if (this.moveDir < 0) o.left = true;

    // Offence.
    const free = me.state === 'idle' || me.state === 'walk';
    if (free && me.grounded && this.cooldown <= 0 && dist < 245) {
      const r = Math.random();
      if (r < profile.attack) {
        if (Math.random() < 0.6) o.punchPressed = true;
        else o.kickPressed = true;
        this.cooldown = profile.minCd + Math.random() * profile.varCd;
        this.moveT = 0;
      } else if (r < profile.attack + 0.03) {
        o.jumpPressed = true;
        this.cooldown = 0.3;
      }
    }
    // Occasionally hop in from range.
    if (free && me.grounded && dist > 420 && dist < 800 && Math.random() < 0.25 * dt) {
      o.jumpPressed = true;
    }
    return o;
  }
}
