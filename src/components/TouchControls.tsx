import { useEffect, useRef, useSyncExternalStore } from 'react';
import { inputStore } from '../game/input';
import { CONTROL_IDS, CONTROL_META, type ControlId, type ControlLayout } from '../game/types';
import { controlRect, type Rect } from '../state/layout';

export function ControlIcon({ id }: { id: ControlId }) {
  switch (id) {
    case 'left':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M16.5 3.5 5 12l11.5 8.5z" />
        </svg>
      );
    case 'right':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7.5 3.5 19 12 7.5 20.5z" />
        </svg>
      );
    case 'punch':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 10a3.5 3.5 0 0 1 3.5-3.5h7A3.5 3.5 0 0 1 19 10v4.5a4.5 4.5 0 0 1-4.5 4.5h-5A4.5 4.5 0 0 1 5 14.5z" />
          <path d="M8.5 6.5v4M12 6.5v4M15.5 6.5v4" stroke="rgba(0,0,0,.55)" strokeWidth="1.2" fill="none" />
        </svg>
      );
    case 'kick':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 2.5h6.5v9.2l5.6 2.9a2.5 2.5 0 0 1 1.4 2.3v3.6H7z" />
        </svg>
      );
    case 'jump':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5 19.5 11h-4.7v6.2H9.2V11H4.5z" />
          <rect x="5" y="19" width="14" height="2.4" rx="1.2" />
        </svg>
      );
    case 'block':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2 20 5v6.2c0 5-3.4 9-8 10.8-4.6-1.8-8-5.8-8-10.8V5z" />
        </svg>
      );
  }
}

interface Props {
  layout: ControlLayout;
  width: number;
  height: number;
  enabled: boolean;
}

/**
 * On-screen controls. Every active pointer is tracked independently, so the
 * player can hold a direction with one thumb and attack / jump / block with
 * the other. A finger that slides from one button to another switches
 * cleanly, and a button stays down until the last finger leaves it.
 */
export function TouchControls({ layout, width, height, enabled }: Props) {
  const held = useSyncExternalStore(inputStore.subscribe, inputStore.getSnapshot);
  const layerRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const active = useRef(new Set<ControlId>());
  const latest = useRef({ layout, width, height, enabled, left: 0, top: 0 });
  latest.current.layout = layout;
  latest.current.width = width;
  latest.current.height = height;
  latest.current.enabled = enabled;

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;

    const scratch: Rect = { x: 0, y: 0, w: 0, h: 0 };
    const now = new Uint8Array(CONTROL_IDS.length);

    const hit = (x: number, y: number): ControlId | null => {
      const { layout: l, width: W, height: H } = latest.current;
      for (let k = 0; k < CONTROL_IDS.length; k++) {
        const id = CONTROL_IDS[k];
        controlRect(l[id], CONTROL_META[id].side, W, H, scratch);
        const cx = scratch.x + scratch.w / 2;
        const cy = scratch.y + scratch.h / 2;
        const r = (scratch.w / 2) * 1.12; // a little slop around the edge
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r * r) return id;
      }
      return null;
    };

    const sync = (): void => {
      now.fill(0);
      pointers.current.forEach((p) => {
        const id = hit(p.x, p.y);
        if (id) now[CONTROL_IDS.indexOf(id)] = 1;
      });
      for (let k = 0; k < CONTROL_IDS.length; k++) {
        const id = CONTROL_IDS[k];
        const down = now[k] === 1;
        if (down !== active.current.has(id)) {
          if (down) active.current.add(id);
          else active.current.delete(id);
          inputStore.set(id, down);
        }
      }
    };

    const down = (e: PointerEvent): void => {
      if (!latest.current.enabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      const r = layer.getBoundingClientRect();
      latest.current.left = r.left;
      latest.current.top = r.top;
      try {
        layer.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      pointers.current.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
      sync();
    };

    const move = (e: PointerEvent): void => {
      const p = pointers.current.get(e.pointerId);
      if (!p) return;
      const x = e.clientX - latest.current.left;
      const y = e.clientY - latest.current.top;
      if (Math.abs(x - p.x) + Math.abs(y - p.y) < 2) return;
      p.x = x;
      p.y = y;
      sync();
    };

    const up = (e: PointerEvent): void => {
      if (!pointers.current.delete(e.pointerId)) return;
      sync();
    };

    layer.addEventListener('pointerdown', down);
    layer.addEventListener('pointermove', move);
    layer.addEventListener('pointerup', up);
    layer.addEventListener('pointercancel', up);
    layer.addEventListener('lostpointercapture', up);
    return () => {
      layer.removeEventListener('pointerdown', down);
      layer.removeEventListener('pointermove', move);
      layer.removeEventListener('pointerup', up);
      layer.removeEventListener('pointercancel', up);
      layer.removeEventListener('lostpointercapture', up);
      pointers.current.clear();
      active.current.clear();
      inputStore.releaseAll();
    };
  }, []);

  // Pausing / leaving a match must not leave a button stuck down.
  useEffect(() => {
    if (enabled) return;
    pointers.current.clear();
    active.current.clear();
    inputStore.releaseAll();
  }, [enabled]);

  return (
    <div
      ref={layerRef}
      className="absolute inset-0"
      style={{ touchAction: 'none', pointerEvents: enabled ? 'auto' : 'none' }}
    >
      {CONTROL_IDS.map((id) => {
        const meta = CONTROL_META[id];
        const p = layout[id];
        const d = p.size * height;
        const cx = meta.side === 'left' ? p.ox * height : width - p.ox * height;
        const cy = height - p.oy * height;
        return (
          <div
            key={id}
            className={`tc${held[id] ? ' pressed' : ''}`}
            style={
              {
                left: cx - d / 2,
                top: cy - d / 2,
                width: d,
                height: d,
                fontSize: d,
                opacity: p.opacity,
                '--tc-color': meta.color,
              } as React.CSSProperties
            }
          >
            <div className="tc-inner">
              <ControlIcon id={id} />
              <span className="tc-label">{meta.label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
