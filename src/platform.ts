import { MAX_ASPECT, MIN_ASPECT, clamp } from './game/constants';
import type { Quality } from './game/types';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface StageRect {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Stage width / stage height, always within 16:9 .. 20:9. */
  aspect: number;
}

let probe: HTMLDivElement | null = null;

/** Reads the display cutout / notch insets (CSS env(safe-area-inset-*)). */
export function readSafeInsets(): Insets {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
}

/**
 * Fits the stage inside the safe area. The aspect ratio is clamped to the
 * supported range, so unusual screens get pillarbox / letterbox bars instead
 * of a stretched picture.
 */
export function computeStage(vw: number, vh: number, ins: Insets): StageRect {
  const availW = Math.max(1, vw - ins.left - ins.right);
  const availH = Math.max(1, vh - ins.top - ins.bottom);
  const aspect = clamp(availW / availH, MIN_ASPECT, MAX_ASPECT);
  let width = availW;
  let height = availW / aspect;
  if (height > availH) {
    height = availH;
    width = height * aspect;
  }
  return {
    left: ins.left + (availW - width) / 2,
    top: ins.top + (availH - height) / 2,
    width,
    height,
    aspect,
  };
}

/** Backing-store resolution cap per graphics quality. */
export function dprFor(quality: Quality): number {
  const cap = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2.25;
  return Math.min(window.devicePixelRatio || 1, cap);
}

type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
type LockableOrientation = ScreenOrientation & { lock?: (mode: string) => Promise<void> };

export function isFullscreen(): boolean {
  return !!document.fullscreenElement;
}

/**
 * Goes fullscreen (status bar + navigation bar hidden) and asks the platform
 * to lock the screen to landscape. Must be called from a user gesture.
 */
export async function enterImmersive(): Promise<void> {
  const el = document.documentElement as FullscreenElement;
  try {
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    }
  } catch {
    /* fullscreen refused: the game still runs, just with browser UI */
  }
  try {
    const o = screen.orientation as LockableOrientation;
    if (o && typeof o.lock === 'function') await o.lock('landscape');
  } catch {
    /* orientation lock not supported here: the rotate overlay takes over */
  }
}

export async function exitImmersive(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
  } catch {
    /* ignore */
  }
  try {
    screen.orientation.unlock();
  } catch {
    /* ignore */
  }
}
