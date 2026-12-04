import { useEffect, useRef, useState } from 'react';
import { CONTROL_IDS, CONTROL_META, type ControlId, type ControlLayout, type ControlPos } from '../game/types';
import { DEFAULT_LAYOUT, EDGE, MAX_SIZE, MIN_OPACITY, MIN_SIZE, clampLayout, clampPos, cloneLayout, overlaps } from '../state/layout';
import { TapButton } from './TapButton';
import { ControlIcon } from './TouchControls';

interface Props {
  draft: ControlLayout;
  onChange: (layout: ControlLayout) => void;
  width: number;
  height: number;
  aspect: number;
  onSave: () => void;
  onCancel: () => void;
  onDefaults: () => void;
}

interface Drag {
  id: ControlId;
  mode: 'move' | 'resize';
  pointerId: number;
  sx: number;
  sy: number;
  ox: number;
  oy: number;
}

/**
 * Custom control editor: drag a button to move it, drag the corner dot (or use
 * the sliders) to resize it, and change its transparency. Every change is
 * clamped so a button can never leave the playable stage.
 */
export function ControlEditor({ draft, onChange, width, height, aspect, onSave, onCancel, onDefaults }: Props) {
  const [selected, setSelected] = useState<ControlId>('punch');
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const work = useRef<ControlLayout>(draft);

  useEffect(() => {
    work.current = draft;
  }, [draft]);

  const apply = (id: ControlId, patch: Partial<ControlPos>): void => {
    const next = cloneLayout(work.current);
    Object.assign(next[id], patch);
    clampPos(next[id], aspect);
    work.current = next;
    onChange(next);
  };

  const begin = (e: React.PointerEvent, id: ControlId, mode: 'move' | 'resize'): void => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelected(id);
    drag.current = { id, mode, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, ox: work.current[id].ox, oy: work.current[id].oy };
  };

  const move = (e: React.PointerEvent): void => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const side = CONTROL_META[d.id].side;
    if (d.mode === 'move') {
      const dx = (e.clientX - d.sx) / height;
      const dy = (e.clientY - d.sy) / height;
      apply(d.id, { ox: d.ox + (side === 'left' ? dx : -dx), oy: d.oy - dy });
    } else {
      const r = stageRef.current?.getBoundingClientRect();
      if (!r) return;
      const cx = (side === 'left' ? d.ox : aspect - d.ox) * height + r.left;
      const cy = r.bottom - d.oy * height;
      apply(d.id, { size: (Math.hypot(e.clientX - cx, e.clientY - cy) * 2) / height });
    }
  };

  const end = (e: React.PointerEvent): void => {
    if (drag.current && drag.current.pointerId === e.pointerId) drag.current = null;
  };

  const meta = CONTROL_META[selected];
  const sel = draft[selected];
  const clash = CONTROL_IDS.some(
    (other) => other !== selected && overlaps(sel, meta.side, draft[other], CONTROL_META[other].side, aspect),
  );
  const resetSelected = (): void => apply(selected, { ...DEFAULT_LAYOUT[selected] });

  return (
    <div ref={stageRef} className="absolute inset-0" style={{ touchAction: 'none' }}>
      <div className="absolute inset-0 editor-grid" style={{ background: 'rgba(8,4,18,0.62)' }} />

      {/* HUD zone and safe boundary hints */}
      <div
        className="absolute left-0 right-0 top-0 flex items-end justify-center font-ui"
        style={{ height: height * 0.14, borderBottom: '1px dashed rgba(255,255,255,0.22)', color: 'rgba(255,255,255,0.4)', fontSize: '0.75em', paddingBottom: '0.2em', pointerEvents: 'none' }}
      >
        HEALTH BARS + TIMER
      </div>
      <div
        className="absolute"
        style={{ left: EDGE * height, top: EDGE * height, right: EDGE * height, bottom: EDGE * height, border: '1px dashed rgba(253,224,71,0.45)', borderRadius: '0.4em', pointerEvents: 'none' }}
      />

      {CONTROL_IDS.map((id) => {
        const m = CONTROL_META[id];
        const p = draft[id];
        const d = p.size * height;
        const cx = m.side === 'left' ? p.ox * height : width - p.ox * height;
        const cy = height - p.oy * height;
        const isSel = id === selected;
        return (
          <div
            key={id}
            className="tc"
            onPointerDown={(e) => begin(e, id, 'move')}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            style={
              {
                left: cx - d / 2,
                top: cy - d / 2,
                width: d,
                height: d,
                fontSize: d,
                opacity: isSel ? Math.max(p.opacity, 0.45) : Math.max(p.opacity, 0.5),
                pointerEvents: 'auto',
                cursor: 'move',
                touchAction: 'none',
                outline: isSel ? `0.07em dashed ${clash ? '#f87171' : '#fde047'}` : 'none',
                outlineOffset: '0.06em',
                '--tc-color': m.color,
              } as React.CSSProperties
            }
          >
            <div className="tc-inner">
              <ControlIcon id={id} />
              <span className="tc-label">{m.label}</span>
            </div>
            {isSel && (
              <div
                onPointerDown={(e) => begin(e, id, 'resize')}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                style={{
                  position: 'absolute',
                  left: 'calc(85.4% - 0.2em)',
                  top: 'calc(14.6% - 0.2em)',
                  width: '0.4em',
                  height: '0.4em',
                  borderRadius: '50%',
                  background: clash ? '#f87171' : '#fde047',
                  border: '0.04em solid #1a0b2e',
                  boxShadow: '0 0 0.3em rgba(0,0,0,0.7)',
                  cursor: 'nwse-resize',
                  touchAction: 'none',
                }}
              />
            )}
          </div>
        );
      })}

      {/* Toolbar */}
      <div className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center" style={{ top: '0.45em', maxWidth: '98%' }}>
        <div className="panel editor-panel flex items-center" style={{ padding: '0.4em 0.6em', gap: '0.55em', whiteSpace: 'nowrap' }}>
          <span style={{ fontWeight: 700, fontSize: '1.3em', color: meta.color, minWidth: '2.9em', textAlign: 'center' }}>{meta.label}</span>
          <label className="flex items-center" style={{ gap: '0.35em' }}>
            <span style={{ fontSize: '0.95em', letterSpacing: '0.05em' }}>
              SIZE {Math.round(sel.size * 100)}
            </span>
            <input
              type="range"
              min={MIN_SIZE}
              max={MAX_SIZE}
              step={0.01}
              value={sel.size}
              onChange={(e) => apply(selected, { size: parseFloat(e.target.value) })}
              style={{ width: '5.2em' }}
            />
          </label>
          <label className="flex items-center" style={{ gap: '0.35em' }}>
            <span style={{ fontSize: '0.95em', letterSpacing: '0.05em' }}>
              OPACITY {Math.round(sel.opacity * 100)}%
            </span>
            <input
              type="range"
              min={MIN_OPACITY}
              max={1}
              step={0.05}
              value={sel.opacity}
              onChange={(e) => apply(selected, { opacity: parseFloat(e.target.value) })}
              style={{ width: '5.2em' }}
            />
          </label>
          <TapButton className="menu-btn" style={{ height: '3.1em', padding: '0 0.7em', fontSize: '1em' }} onTap={resetSelected}>
            RESET
          </TapButton>
          <TapButton className="menu-btn" style={{ height: '3.1em', padding: '0 0.7em', fontSize: '1em' }} onTap={onDefaults}>
            DEFAULTS
          </TapButton>
          <TapButton className="menu-btn danger" style={{ height: '3.1em', padding: '0 0.7em', fontSize: '1em' }} onTap={onCancel}>
            CANCEL
          </TapButton>
          <TapButton className="menu-btn primary" style={{ height: '3.1em', padding: '0 0.9em', fontSize: '1em' }} onTap={onSave}>
            SAVE
          </TapButton>
        </div>
        <div
          className="font-ui"
          style={{ fontSize: '0.8em', marginTop: '0.25em', color: clash ? '#fca5a5' : 'rgba(255,255,255,0.7)', textShadow: '0 1px 3px #000' }}
        >
          {clash ? 'This button overlaps another one' : 'Drag a button to move it · drag its corner dot to resize · tap SAVE to keep the layout'}
        </div>
      </div>
    </div>
  );
}

export function defaultLayoutFor(aspect: number): ControlLayout {
  return clampLayout(cloneLayout(DEFAULT_LAYOUT), aspect);
}
