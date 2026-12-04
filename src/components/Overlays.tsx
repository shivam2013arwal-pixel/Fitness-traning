import type { MatchResult } from '../state/ui';
import type { Settings } from '../game/types';
import { TapButton } from './TapButton';

/* ------------------------------- loading ------------------------------- */

export function LoadingScreen({ progress, label, arenaName }: { progress: number; label: string; arenaName: string }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ background: 'rgba(10,4,24,0.84)' }}>
      <div style={{ fontSize: '0.95em', letterSpacing: '0.4em', color: '#fdba74' }}>ENTERING</div>
      <div style={{ fontSize: '3.2em', fontWeight: 700, fontStyle: 'italic', lineHeight: 1, color: '#ffd166' }}>
        {arenaName || 'SAANJH ARENA'}
      </div>
      <div
        style={{
          width: '18em',
          height: '0.75em',
          borderRadius: '999px',
          background: 'rgba(255,255,255,0.15)',
          marginTop: '1.1em',
          overflow: 'hidden',
          border: '0.06em solid rgba(255,255,255,0.3)',
        }}
      >
        <div
          style={{
            width: `${Math.round(progress * 100)}%`,
            height: '100%',
            background: 'linear-gradient(90deg,#fde047,#f97316)',
            transition: 'width 0.15s ease-out',
          }}
        />
      </div>
      <div className="font-ui" style={{ fontSize: '0.9em', marginTop: '0.6em', color: 'rgba(255,255,255,0.75)' }}>
        {label}…
      </div>
    </div>
  );
}

/* -------------------------------- pause -------------------------------- */

export function PauseMenu({
  onResume,
  onRestart,
  onControls,
  onSettings,
  onQuit,
}: {
  onResume: () => void;
  onRestart: () => void;
  onControls: () => void;
  onSettings: () => void;
  onQuit: () => void;
}) {
  const btn = { fontSize: '1.45em', width: '11em' } as const;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ background: 'rgba(6,3,14,0.7)' }}>
      <div style={{ fontSize: '3.2em', fontWeight: 700, fontStyle: 'italic', lineHeight: 1, color: '#ffd166', marginBottom: '0.3em' }}>
        PAUSED
      </div>
      <div className="flex flex-col items-center" style={{ gap: '0.42em' }}>
        <TapButton className="menu-btn primary" style={btn} onTap={onResume}>
          RESUME
        </TapButton>
        <TapButton className="menu-btn" style={btn} onTap={onRestart}>
          RESTART MATCH
        </TapButton>
        <TapButton className="menu-btn" style={btn} onTap={onControls}>
          EDIT CONTROLS
        </TapButton>
        <TapButton className="menu-btn" style={btn} onTap={onSettings}>
          SETTINGS
        </TapButton>
        <TapButton className="menu-btn danger" style={btn} onTap={onQuit}>
          QUIT TO MENU
        </TapButton>
      </div>
    </div>
  );
}

/* -------------------------------- result ------------------------------- */

function formatTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ResultScreen({ result, onRematch, onMenu }: { result: MatchResult; onRematch: () => void; onMenu: () => void }) {
  const stats: [string, string][] = [
    ['TIME', formatTime(result.time)],
    ['HITS LANDED', String(result.hits)],
    ['BEST COMBO', String(result.maxCombo)],
    ['HEALTH LEFT', `${result.hpLeft}%`],
  ];
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center"
      style={{ background: 'radial-gradient(ellipse at center, rgba(10,4,24,0.5), rgba(10,4,24,0.92))' }}
    >
      <div
        style={{
          fontSize: '5em',
          fontWeight: 700,
          fontStyle: 'italic',
          lineHeight: 0.9,
          color: result.won ? '#ffd166' : '#f87171',
          textShadow: '0 0.05em 0 #1a0b2e, 0 0 0.5em rgba(0,0,0,0.6)',
        }}
      >
        {result.won ? 'VICTORY' : 'DEFEAT'}
      </div>
      <div style={{ fontSize: '1.45em', letterSpacing: '0.12em', color: '#ffe9c4', marginTop: '0.25em' }}>
        ARJUN {result.wins[0]} – {result.wins[1]} RAKA
      </div>
      <div className="flex" style={{ gap: '1.8em', margin: '0.9em 0 1.1em' }}>
        {stats.map(([k, v]) => (
          <div key={k} className="flex flex-col items-center">
            <span style={{ fontSize: '1.7em', fontWeight: 700, color: '#fff', lineHeight: 1 }}>{v}</span>
            <span style={{ fontSize: '0.85em', letterSpacing: '0.12em', color: 'rgba(255,255,255,0.65)' }}>{k}</span>
          </div>
        ))}
      </div>
      <div className="flex" style={{ gap: '0.9em' }}>
        <TapButton className="menu-btn primary" style={{ fontSize: '1.6em', minWidth: '7em' }} onTap={onRematch}>
          REMATCH
        </TapButton>
        <TapButton className="menu-btn" style={{ fontSize: '1.6em', minWidth: '7em' }} onTap={onMenu}>
          MAIN MENU
        </TapButton>
      </div>
    </div>
  );
}

/* ------------------------------- settings ------------------------------ */

function Seg<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center justify-between" style={{ gap: '0.6em' }}>
      <span style={{ fontSize: '1.05em', fontWeight: 600, letterSpacing: '0.06em', color: '#ffe9c4' }}>{label}</span>
      <div className="flex" style={{ gap: '0.35em' }}>
        {options.map(([v, text]) => (
          <TapButton
            key={String(v)}
            className={`menu-btn${v === value ? ' primary' : ''}`}
            style={{ height: '3.1em', padding: '0 0.7em', fontSize: '1em', minWidth: '4em' }}
            onTap={() => onChange(v)}
          >
            {text}
          </TapButton>
        ))}
      </div>
    </div>
  );
}

export function SettingsPanel({
  settings,
  onChange,
  onClose,
}: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
}) {
  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: 'rgba(6,3,14,0.78)' }} onPointerDown={onClose}>
      <div className="panel" style={{ padding: '0.9em 1.2em', maxWidth: '97%' }} onPointerDown={(e) => e.stopPropagation()}>
        <div style={{ fontSize: '1.9em', fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.06em', color: '#ffd166', lineHeight: 1, marginBottom: '0.45em' }}>
          SETTINGS
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: '1.8em', rowGap: '0.5em' }}>
          <Seg label="FRAME RATE" value={settings.fps} options={[[30, '30 FPS'], [60, '60 FPS']]} onChange={(v) => onChange({ fps: v })} />
          <Seg label="ROUND TIME" value={settings.roundTime} options={[[45, '45s'], [60, '60s'], [99, '99s']]} onChange={(v) => onChange({ roundTime: v })} />
          <Seg label="DIFFICULTY" value={settings.difficulty} options={[['easy', 'EASY'], ['normal', 'NORMAL'], ['hard', 'HARD']]} onChange={(v) => onChange({ difficulty: v })} />
          <Seg label="GRAPHICS" value={settings.quality} options={[['low', 'LOW'], ['medium', 'MED'], ['high', 'HIGH']]} onChange={(v) => onChange({ quality: v })} />
          <Seg label="SOUND" value={settings.sound} options={[[true, 'ON'], [false, 'OFF']]} onChange={(v) => onChange({ sound: v })} />
          <Seg label="SHOW FPS" value={settings.showFps} options={[[true, 'ON'], [false, 'OFF']]} onChange={(v) => onChange({ showFps: v })} />
          <Seg label="FULLSCREEN" value={settings.autoFullscreen} options={[[true, 'AUTO'], [false, 'MANUAL']]} onChange={(v) => onChange({ autoFullscreen: v })} />
        </div>
        <div className="flex justify-end" style={{ marginTop: '0.7em' }}>
          <TapButton className="menu-btn primary" style={{ fontSize: '1.35em', minWidth: '7em' }} onTap={onClose}>
            DONE
          </TapButton>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ how to play ---------------------------- */

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ['LEFT / RIGHT', 'Walk towards or away from your opponent'],
    ['PUNCH', 'Fast jab: short reach, quick recovery'],
    ['KICK', 'Slower, reaches further, hits harder'],
    ['JUMP', 'Leap to reposition or dodge'],
    ['BLOCK', 'Hold to reduce damage to a small chip'],
    ['KEYBOARD', '← → move · J punch · K kick · Space jump · L block · Esc pause'],
  ];
  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: 'rgba(6,3,14,0.78)' }} onPointerDown={onClose}>
      <div className="panel" style={{ padding: '0.9em 1.3em', width: '38em', maxWidth: '97%' }} onPointerDown={(e) => e.stopPropagation()}>
        <div style={{ fontSize: '1.9em', fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.06em', color: '#ffd166', lineHeight: 1, marginBottom: '0.35em' }}>
          HOW TO PLAY
        </div>
        <div
          className="font-ui"
          style={{ fontSize: '0.95em', lineHeight: 1.4, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: '1.2em', rowGap: '0.2em' }}
        >
          {rows.map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <b style={{ color: '#fdba74' }}>{k}</b>
              <span>{v}</span>
            </div>
          ))}
        </div>
        <div className="font-ui" style={{ fontSize: '0.9em', lineHeight: 1.4, color: 'rgba(255,255,255,0.8)', marginTop: '0.6em' }}>
          First to win two rounds takes the match. When the timer runs out, the fighter with more health wins the round. You can move, resize and fade
          every button under CONTROLS.
        </div>
        <div className="flex justify-end" style={{ marginTop: '0.6em' }}>
          <TapButton className="menu-btn primary" style={{ fontSize: '1.35em', minWidth: '7em' }} onTap={onClose}>
            GOT IT
          </TapButton>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------- rotate overlay --------------------------- */

export function RotateOverlay() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black text-center" style={{ padding: '2rem' }}>
      <svg viewBox="0 0 120 120" style={{ width: '8rem', height: '8rem', animation: 'saanjh-rotate 2.4s ease-in-out infinite' }} aria-hidden="true">
        <rect x="38" y="14" width="44" height="82" rx="9" fill="none" stroke="#ffd166" strokeWidth="5" />
        <rect x="52" y="84" width="16" height="4" rx="2" fill="#ffd166" />
        <path d="M92 34a44 44 0 0 1 8 46" fill="none" stroke="#f97316" strokeWidth="5" strokeLinecap="round" />
        <path d="M90 76l10 8 6-12" fill="none" stroke="#f97316" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div style={{ fontSize: '2rem', fontWeight: 700, color: '#ffd166', lineHeight: 1.1 }}>ROTATE YOUR PHONE</div>
      <div className="font-ui" style={{ fontSize: '1rem', color: 'rgba(255,255,255,0.75)', marginTop: '0.6rem', maxWidth: '22rem' }}>
        Saanjh Arena plays in landscape. Turn your device sideways to continue.
      </div>
    </div>
  );
}
