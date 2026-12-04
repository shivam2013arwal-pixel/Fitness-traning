import { TapButton } from './TapButton';

interface Props {
  onFight: () => void;
  onControls: () => void;
  onSettings: () => void;
  onHow: () => void;
  onSource: () => void;
  onFullscreen: () => void;
  fullscreen: boolean;
}

export function MainMenu({ onFight, onControls, onSettings, onHow, onSource, onFullscreen, fullscreen }: Props) {
  const btn = { fontSize: '1.45em', width: '10.5em' } as const;
  return (
    <div
      className="absolute inset-0 flex"
      style={{ background: 'linear-gradient(90deg, rgba(10,4,24,0.94) 0%, rgba(10,4,24,0.6) 42%, rgba(10,4,24,0.05) 100%)' }}
    >
      <div className="flex flex-col justify-center" style={{ paddingLeft: '2.4em', gap: '0.42em' }}>
        <div style={{ fontSize: '0.95em', letterSpacing: '0.42em', color: '#fdba74' }}>DUSK FIGHTING LEAGUE</div>
        <h1
          style={{
            fontSize: '4em',
            lineHeight: 0.84,
            fontWeight: 700,
            fontStyle: 'italic',
            margin: '0.05em 0 0.3em',
            background: 'linear-gradient(180deg,#fff3c4,#ffb347 55%,#f97316)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
            filter: 'drop-shadow(0 0.04em 0.08em rgba(0,0,0,0.7))',
          }}
        >
          SAANJH
          <br />
          ARENA
        </h1>
        <TapButton className="menu-btn primary" style={{ fontSize: '2em', width: '7.6em' }} onTap={onFight}>
          FIGHT
        </TapButton>
        <TapButton className="menu-btn" style={btn} onTap={onControls}>
          CONTROLS
        </TapButton>
        <TapButton className="menu-btn" style={btn} onTap={onSettings}>
          SETTINGS
        </TapButton>
        <TapButton className="menu-btn" style={btn} onTap={onHow}>
          HOW TO PLAY
        </TapButton>
      </div>

      <div className="ml-auto flex flex-col justify-between items-end" style={{ padding: '0.9em 1.1em' }}>
        <div className="flex" style={{ gap: '0.5em' }}>
          <TapButton className="menu-btn" style={{ fontSize: '1em', height: '3.2em', padding: '0 0.9em' }} onTap={onSource}>
            ANDROID SOURCE
          </TapButton>
          <TapButton className="menu-btn" style={{ fontSize: '1em', height: '3.2em', padding: '0 0.9em' }} onTap={onFullscreen}>
            {fullscreen ? 'EXIT FULLSCREEN' : 'FULLSCREEN'}
          </TapButton>
        </div>
        <div className="font-ui text-right" style={{ fontSize: '0.8em', color: 'rgba(255,255,255,0.7)', textShadow: '0 1px 3px #000' }}>
          Landscape · 16:9 – 20:9 · 30 / 60 FPS
        </div>
      </div>
    </div>
  );
}
