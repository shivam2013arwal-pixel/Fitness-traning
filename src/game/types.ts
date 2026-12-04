export type ControlId = 'left' | 'right' | 'punch' | 'kick' | 'jump' | 'block';
export const CONTROL_IDS: ControlId[] = ['left', 'right', 'punch', 'kick', 'jump', 'block'];
export type Side = 'left' | 'right';

/**
 * A control's placement, expressed in units of the stage height so the layout
 * is resolution independent:
 *  - ox: distance of the button centre from its anchor edge (left or right)
 *  - oy: distance of the button centre from the bottom edge
 *  - size: button diameter
 *  - opacity: 0.2 .. 1
 */
export interface ControlPos {
  ox: number;
  oy: number;
  size: number;
  opacity: number;
}

export type ControlLayout = Record<ControlId, ControlPos>;

export type Difficulty = 'easy' | 'normal' | 'hard';
export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  fps: 30 | 60;
  sound: boolean;
  difficulty: Difficulty;
  roundTime: number;
  quality: Quality;
  showFps: boolean;
  autoFullscreen: boolean;
}

export interface ControlMeta {
  id: ControlId;
  label: string;
  side: Side;
  color: string;
}

export const CONTROL_META: Record<ControlId, ControlMeta> = {
  left: { id: 'left', label: 'LEFT', side: 'left', color: '#7dd3fc' },
  right: { id: 'right', label: 'RIGHT', side: 'left', color: '#7dd3fc' },
  punch: { id: 'punch', label: 'PUNCH', side: 'right', color: '#fbbf24' },
  kick: { id: 'kick', label: 'KICK', side: 'right', color: '#fb7185' },
  jump: { id: 'jump', label: 'JUMP', side: 'right', color: '#86efac' },
  block: { id: 'block', label: 'BLOCK', side: 'right', color: '#c4b5fd' },
};
