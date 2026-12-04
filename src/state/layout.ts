import { clamp } from '../game/constants';
import { CONTROL_IDS, type ControlId, type ControlLayout, type ControlPos, type Side } from '../game/types';

/**
 * Default layout, in units of stage height (H).
 *  - LEFT / RIGHT movement buttons: bottom-left, 0.30H in diameter.
 *  - PUNCH / KICK (bottom row) and BLOCK / JUMP (top row): 2x2 thumb grid
 *    bottom-right, 0.27H each.
 * The two clusters are anchored to opposite edges, so on the narrowest
 * supported screen (16:9 = 1.78H) they still leave a gap of about 0.17H
 * between them, and they never reach the health bars at the top.
 */
export const DEFAULT_LAYOUT: ControlLayout = {
  left: { ox: 0.31, oy: 0.3, size: 0.3, opacity: 0.8 },
  right: { ox: 0.69, oy: 0.3, size: 0.3, opacity: 0.8 },
  punch: { ox: 0.63, oy: 0.28, size: 0.27, opacity: 0.8 },
  kick: { ox: 0.27, oy: 0.28, size: 0.27, opacity: 0.8 },
  block: { ox: 0.63, oy: 0.64, size: 0.27, opacity: 0.8 },
  jump: { ox: 0.27, oy: 0.64, size: 0.27, opacity: 0.8 },
};

export const MIN_SIZE = 0.16;
export const MAX_SIZE = 0.62;
export const MIN_OPACITY = 0.2;
/** Small gap kept between a button and the stage edge. */
export const EDGE = 0.02;

const LAYOUT_KEY = 'saanjh-arena.layout.v1';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function cloneLayout(l: ControlLayout): ControlLayout {
  const out = {} as ControlLayout;
  for (const id of CONTROL_IDS) out[id] = { ...l[id] };
  return out;
}

/**
 * Keeps a button fully inside the playable stage for the given aspect ratio
 * (stage width / stage height). `ox` is measured from the button's anchor edge,
 * so the same clamp works for left- and right-anchored buttons.
 */
export function clampPos(p: ControlPos, aspect: number): ControlPos {
  p.size = clamp(p.size, MIN_SIZE, MAX_SIZE);
  p.opacity = clamp(p.opacity, MIN_OPACITY, 1);
  const r = p.size / 2 + EDGE;
  p.ox = clamp(p.ox, r, aspect - r);
  p.oy = clamp(p.oy, r, 1 - r);
  return p;
}

export function clampLayout(l: ControlLayout, aspect: number): ControlLayout {
  for (const id of CONTROL_IDS) clampPos(l[id], aspect);
  return l;
}

/** Pixel rectangle of a button inside a stage of W x H CSS pixels. */
export function controlRect(p: ControlPos, side: Side, W: number, H: number, out: Rect): Rect {
  const d = p.size * H;
  const cx = side === 'left' ? p.ox * H : W - p.ox * H;
  const cy = H - p.oy * H;
  out.x = cx - d / 2;
  out.y = cy - d / 2;
  out.w = d;
  out.h = d;
  return out;
}

/** True when two buttons overlap enough to be hard to tell apart. */
export function overlaps(a: ControlPos, sideA: Side, b: ControlPos, sideB: Side, aspect: number): boolean {
  const ax = sideA === 'left' ? a.ox : aspect - a.ox;
  const bx = sideB === 'left' ? b.ox : aspect - b.ox;
  const dx = ax - bx;
  const dy = a.oy - b.oy;
  const min = ((a.size + b.size) / 2) * 0.94;
  return dx * dx + dy * dy < min * min;
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Reads the saved layout, falling back to defaults for anything missing. */
export function loadLayout(): ControlLayout {
  const out = cloneLayout(DEFAULT_LAYOUT);
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return out;
    const parsed = JSON.parse(raw) as Partial<Record<ControlId, Partial<ControlPos>>>;
    for (const id of CONTROL_IDS) {
      const src = parsed?.[id];
      if (!src || typeof src !== 'object') continue;
      out[id] = {
        ox: num(src.ox, out[id].ox),
        oy: num(src.oy, out[id].oy),
        size: num(src.size, out[id].size),
        opacity: num(src.opacity, out[id].opacity),
      };
    }
  } catch {
    /* storage unavailable or corrupt: use defaults */
  }
  return out;
}

export function saveLayout(l: ControlLayout): void {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(l));
  } catch {
    /* ignore quota / privacy mode errors */
  }
}

export function isDefaultLayout(l: ControlLayout): boolean {
  return CONTROL_IDS.every((id) => {
    const a = l[id];
    const b = DEFAULT_LAYOUT[id];
    return a.ox === b.ox && a.oy === b.oy && a.size === b.size && a.opacity === b.opacity;
  });
}
