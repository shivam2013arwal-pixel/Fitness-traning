/**
 * Procedural fighter skeleton.
 *
 * Angles are measured from "straight down", positive towards the direction the
 * fighter is facing. Arms use forward kinematics (upper arm + forearm angle).
 * Legs use a 2-bone IK so the feet are planted on the ground exactly.
 */
export interface Pose {
  lean: number;
  head: number;
  fA1: number; // front (lead) upper arm
  fA2: number; // front forearm
  bA1: number; // back upper arm
  bA2: number; // back forearm
  fFx: number; // front foot target relative to hip
  fFy: number;
  bFx: number; // back foot target relative to hip
  bFy: number;
}

export const POSE_KEYS: (keyof Pose)[] = [
  'lean',
  'head',
  'fA1',
  'fA2',
  'bA1',
  'bA2',
  'fFx',
  'fFy',
  'bFx',
  'bFy',
];

export const POSES: Record<'idle' | 'punch' | 'kick' | 'jump' | 'block' | 'hit' | 'ko' | 'win', Pose> = {
  idle: { lean: 0.14, head: 0.0, fA1: 0.95, fA2: 2.35, bA1: 0.35, bA2: 2.15, fFx: 62, fFy: 180, bFx: -72, bFy: 180 },
  punch: { lean: 0.36, head: 0.1, fA1: 1.5, fA2: 1.56, bA1: 0.25, bA2: 2.3, fFx: 98, fFy: 172, bFx: -88, bFy: 176 },
  kick: { lean: -0.44, head: -0.12, fA1: 0.7, fA2: 1.9, bA1: -0.7, bA2: 0.3, fFx: 188, fFy: 45, bFx: -8, bFy: 188 },
  jump: { lean: 0.06, head: 0.0, fA1: 1.2, fA2: 2.4, bA1: 0.2, bA2: 1.8, fFx: 58, fFy: 118, bFx: -48, bFy: 150 },
  block: { lean: -0.06, head: 0.16, fA1: 1.25, fA2: 2.95, bA1: 1.0, bA2: 2.85, fFx: 50, fFy: 168, bFx: -78, bFy: 168 },
  hit: { lean: -0.5, head: -0.35, fA1: 0.5, fA2: 1.2, bA1: -0.7, bA2: -0.4, fFx: 70, fFy: 176, bFx: -60, bFy: 186 },
  ko: { lean: -1.5, head: -0.15, fA1: -1.3, fA2: -1.7, bA1: -1.0, bA2: -1.4, fFx: 150, fFy: 22, bFx: 118, bFy: 34 },
  win: { lean: -0.08, head: -0.18, fA1: 2.7, fA2: 3.0, bA1: 2.45, bA2: 2.85, fFx: 45, fFy: 185, bFx: -50, bFy: 185 },
};

export function copyPose(dst: Pose, src: Pose): void {
  for (const k of POSE_KEYS) dst[k] = src[k];
}

export function approachPose(cur: Pose, target: Pose, k: number): void {
  for (const key of POSE_KEYS) {
    const t = target[key];
    cur[key] += (t - cur[key]) * k;
  }
}

export const THIGH = 100;
export const SHIN = 100;
export const TORSO = 150;
export const UPPER_ARM = 72;
export const FOREARM = 68;
export const HEAD_R = 36;

/** World-space joint positions for one frame of drawing. */
export interface Joints {
  hipX: number;
  hipY: number;
  shX: number;
  shY: number;
  headX: number;
  headY: number;
  fElbowX: number;
  fElbowY: number;
  fHandX: number;
  fHandY: number;
  bElbowX: number;
  bElbowY: number;
  bHandX: number;
  bHandY: number;
  fKneeX: number;
  fKneeY: number;
  fFootX: number;
  fFootY: number;
  bKneeX: number;
  bKneeY: number;
  bFootX: number;
  bFootY: number;
}

export function createJoints(): Joints {
  return {
    hipX: 0,
    hipY: 0,
    shX: 0,
    shY: 0,
    headX: 0,
    headY: 0,
    fElbowX: 0,
    fElbowY: 0,
    fHandX: 0,
    fHandY: 0,
    bElbowX: 0,
    bElbowY: 0,
    bHandX: 0,
    bHandY: 0,
    fKneeX: 0,
    fKneeY: 0,
    fFootX: 0,
    fFootY: 0,
    bKneeX: 0,
    bKneeY: 0,
    bFootX: 0,
    bFootY: 0,
  };
}

function solveLeg(
  tx: number,
  ty: number,
  facing: number,
  hipX: number,
  hipY: number,
  out: Joints,
  front: boolean,
): void {
  // Work in facing-forward space.
  let fx = tx * facing;
  let fy = ty;
  let d = Math.hypot(fx, fy);
  const maxReach = THIGH + SHIN - 1;
  if (d > maxReach) {
    fx = (fx / d) * maxReach;
    fy = (fy / d) * maxReach;
    d = maxReach;
  } else if (d < 24) {
    fx = (fx / (d || 1)) * 24;
    fy = (fy / (d || 1)) * 24;
    d = 24;
  }
  const base = Math.atan2(fx, fy); // 0 = down, positive = forward
  const kneeBend = Math.acos(Math.min(1, d / (2 * THIGH))); // knee points forward
  const thighAngle = base + kneeBend;
  const kx = Math.sin(thighAngle) * THIGH;
  const ky = Math.cos(thighAngle) * THIGH;
  const footX = hipX + fx * facing;
  const footY = hipY + fy;
  if (front) {
    out.fKneeX = hipX + kx * facing;
    out.fKneeY = hipY + ky;
    out.fFootX = footX;
    out.fFootY = footY;
  } else {
    out.bKneeX = hipX + kx * facing;
    out.bKneeY = hipY + ky;
    out.bFootX = footX;
    out.bFootY = footY;
  }
}

/**
 * Resolves a pose into joint positions. `baseY` is the ground line (grounded)
 * or the feet line (airborne).
 */
export function solveJoints(p: Pose, facing: number, baseX: number, baseY: number, grounded: boolean, out: Joints): void {
  const hipX = baseX;
  // First pass with the hip at y = 0 to find the lowest point of the body.
  out.hipX = 0;
  out.hipY = 0;
  const s = Math.sin(p.lean) * facing;
  const c = -Math.cos(p.lean);
  out.shX = s * TORSO;
  out.shY = c * TORSO;
  const hs = Math.sin(p.lean + p.head) * facing;
  const hc = -Math.cos(p.lean + p.head);
  out.headX = out.shX + hs * (HEAD_R + 16);
  out.headY = out.shY + hc * (HEAD_R + 16);

  out.fElbowX = out.shX + Math.sin(p.fA1) * facing * UPPER_ARM;
  out.fElbowY = out.shY + Math.cos(p.fA1) * UPPER_ARM;
  out.fHandX = out.fElbowX + Math.sin(p.fA2) * facing * FOREARM;
  out.fHandY = out.fElbowY + Math.cos(p.fA2) * FOREARM;
  out.bElbowX = out.shX + Math.sin(p.bA1) * facing * UPPER_ARM;
  out.bElbowY = out.shY + Math.cos(p.bA1) * UPPER_ARM;
  out.bHandX = out.bElbowX + Math.sin(p.bA2) * facing * FOREARM;
  out.bHandY = out.bElbowY + Math.cos(p.bA2) * FOREARM;

  solveLeg(p.fFx, p.fFy, facing, 0, 0, out, true);
  solveLeg(p.bFx, p.bFy, facing, 0, 0, out, false);

  let hipY: number;
  if (grounded) {
    let lowest = Math.max(out.fFootY, out.bFootY);
    lowest = Math.max(lowest, out.headY + HEAD_R, out.shY + 30, 30, out.fHandY + 16, out.bHandY + 16);
    lowest = Math.max(lowest, out.fKneeY + 16, out.bKneeY + 16);
    hipY = baseY - lowest - 14; // 14 = sole thickness below the ankle
  } else {
    hipY = baseY - 150;
  }

  // Translate everything from hip-space into world space.
  out.hipX = hipX;
  out.hipY = hipY;
  out.shX += hipX;
  out.shY += hipY;
  out.headX += hipX;
  out.headY += hipY;
  out.fElbowX += hipX;
  out.fElbowY += hipY;
  out.fHandX += hipX;
  out.fHandY += hipY;
  out.bElbowX += hipX;
  out.bElbowY += hipY;
  out.bHandX += hipX;
  out.bHandY += hipY;
  out.fKneeX += hipX;
  out.fKneeY += hipY;
  out.fFootX += hipX;
  out.fFootY += hipY;
  out.bKneeX += hipX;
  out.bKneeY += hipY;
  out.bFootX += hipX;
  out.bFootY += hipY;
}
