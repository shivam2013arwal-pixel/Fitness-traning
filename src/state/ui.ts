import { useSyncExternalStore } from 'react';
import type { Settings } from '../game/types';

export type Screen = 'menu' | 'loading' | 'fight' | 'result';

export interface MatchResult {
  won: boolean;
  wins: [number, number];
  rounds: number;
  time: number;
  hits: number;
  maxCombo: number;
  hpLeft: number;
}

export interface UiState {
  screen: Screen;
  paused: boolean;
  editor: boolean;
  loading: number;
  loadingLabel: string;
  result: MatchResult | null;
  fps: number;
  arenaName: string;
}

const initial: UiState = {
  screen: 'menu',
  paused: false,
  editor: false,
  loading: 0,
  loadingLabel: '',
  result: null,
  fps: 0,
  arenaName: '',
};

class UiStore {
  private state: UiState = initial;

  private listeners = new Set<() => void>();

  getSnapshot = (): UiState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(patch: Partial<UiState>): void {
    let changed = false;
    for (const k of Object.keys(patch) as (keyof UiState)[]) {
      if (this.state[k] !== patch[k]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }
}

export const uiStore = new UiStore();

export function useUi(): UiState {
  return useSyncExternalStore(uiStore.subscribe, uiStore.getSnapshot);
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

const SETTINGS_KEY = 'saanjh-arena.settings.v1';

export const DEFAULT_SETTINGS: Settings = {
  fps: 60,
  sound: true,
  difficulty: 'normal',
  roundTime: 60,
  quality: 'medium',
  showFps: false,
  autoFullscreen: true,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw) as Partial<Settings>;
    const s: Settings = { ...DEFAULT_SETTINGS };
    if (p.fps === 30 || p.fps === 60) s.fps = p.fps;
    if (typeof p.sound === 'boolean') s.sound = p.sound;
    if (p.difficulty === 'easy' || p.difficulty === 'normal' || p.difficulty === 'hard') s.difficulty = p.difficulty;
    if (typeof p.roundTime === 'number' && p.roundTime >= 20 && p.roundTime <= 99) s.roundTime = p.roundTime;
    if (p.quality === 'low' || p.quality === 'medium' || p.quality === 'high') s.quality = p.quality;
    if (typeof p.showFps === 'boolean') s.showFps = p.showFps;
    if (typeof p.autoFullscreen === 'boolean') s.autoFullscreen = p.autoFullscreen;
    return s;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
