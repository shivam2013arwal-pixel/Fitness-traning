import type { ControlId } from './types';

/**
 * Shared input state for the on-screen controls and the keyboard.
 *
 * - `held` is the live state of every control (read by the simulation and by
 *   the buttons to show their pressed state).
 * - Attack / jump presses are also latched until the next simulation step so a
 *   quick tap is never lost, even if it starts and ends between two frames.
 */
class InputStore {
  private held: Record<ControlId, boolean> = {
    left: false,
    right: false,
    punch: false,
    kick: false,
    jump: false,
    block: false,
  };

  private latched = { punch: false, kick: false, jump: false };

  private snapshot: Record<ControlId, boolean> = { ...this.held };

  private listeners = new Set<() => void>();

  getSnapshot = (): Record<ControlId, boolean> => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  isDown(id: ControlId): boolean {
    return this.held[id];
  }

  set(id: ControlId, down: boolean): void {
    if (this.held[id] === down) return;
    this.held[id] = down;
    if (down && (id === 'punch' || id === 'kick' || id === 'jump')) this.latched[id] = true;
    this.snapshot = { ...this.held };
    for (const l of this.listeners) l();
  }

  /** True once per press; consumed by the simulation. */
  takeLatch(id: 'punch' | 'kick' | 'jump'): boolean {
    const v = this.latched[id];
    this.latched[id] = false;
    return v;
  }

  clearLatches(): void {
    this.latched.punch = false;
    this.latched.kick = false;
    this.latched.jump = false;
  }

  /** Releases everything (used when pausing, leaving a match, or losing focus). */
  releaseAll(): void {
    let changed = false;
    for (const id of Object.keys(this.held) as ControlId[]) {
      if (this.held[id]) {
        this.held[id] = false;
        changed = true;
      }
    }
    this.clearLatches();
    if (changed) {
      this.snapshot = { ...this.held };
      for (const l of this.listeners) l();
    }
  }
}

export const inputStore = new InputStore();
