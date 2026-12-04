/**
 * Virtual coordinate system.
 *
 * Everything in the game is simulated and drawn in "virtual units". The
 * virtual screen is always VH units tall; its width follows the device aspect
 * ratio and is clamped to the supported 16:9 .. 20:9 range (pillarbox /
 * letterbox outside that range). Nothing is ever stretched.
 */
export const VH = 1080;
export const MIN_ASPECT = 16 / 9;
export const MAX_ASPECT = 20 / 9;

/** Arena width in virtual units (the widest supported screen shows all of it). */
export const WORLD_W = 2400;
/** Y of the ground line the fighters stand on (above the touch controls). */
export const FLOOR_Y = 760;
/**
 * The arena art is painted this much lower inside its pre-rendered layers,
 * which leaves the bottom strip of the screen for the touch controls.
 */
export const ARENA_SHIFT = 140;
export const LAYER_H = VH + ARENA_SHIFT;
/** Fighters cannot walk past these world edges. */
export const ARENA_PAD = 150;

/** Fixed simulation step: all movement is frame-rate independent. */
export const STEP = 1 / 60;

export const GRAVITY = 4200;
export const JUMP_V = 1750;
export const WALK_SPEED = 560;
export const MIN_DIST = 135;
export const MAX_HP = 100;

/** Camera never zooms out further than this, so fighters stay readable. */
export const MIN_ZOOM = 0.78;
/** Extra world width kept around both fighters so neither is clipped. */
export const CAMERA_MARGIN = 620;

export const FONT = "'Teko', 'Roboto Condensed', 'Arial Narrow', sans-serif";

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Small deterministic PRNG (mulberry32) used for the procedural arena art. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
