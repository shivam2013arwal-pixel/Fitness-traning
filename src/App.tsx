import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlEditor, defaultLayoutFor } from './components/ControlEditor';
import { MainMenu } from './components/MainMenu';
import { HowToPlay, LoadingScreen, PauseMenu, ResultScreen, RotateOverlay, SettingsPanel } from './components/Overlays';
import { SourceViewer } from './components/SourceViewer';
import { TouchControls } from './components/TouchControls';
import { sfx } from './game/audio';
import { GameEngine } from './game/engine';
import { inputStore } from './game/input';
import type { ControlId, ControlLayout, Settings } from './game/types';
import { computeStage, dprFor, enterImmersive, exitImmersive, isFullscreen, readSafeInsets, type StageRect } from './platform';
import { clampLayout, cloneLayout, loadLayout, saveLayout } from './state/layout';
import { loadSettings, saveSettings, uiStore, useUi } from './state/ui';

type Modal = 'settings' | 'how' | 'source' | null;

const KEY_MAP: Record<string, ControlId> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyJ: 'punch',
  KeyZ: 'punch',
  KeyK: 'kick',
  KeyX: 'kick',
  Space: 'jump',
  KeyW: 'jump',
  ArrowUp: 'jump',
  KeyL: 'block',
  KeyC: 'block',
  ShiftLeft: 'block',
  ShiftRight: 'block',
};

export default function App() {
  const ui = useUi();
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [layout, setLayout] = useState<ControlLayout>(() => clampLayout(loadLayout(), 16 / 9));
  const [draft, setDraft] = useState<ControlLayout | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  const [stage, setStage] = useState<StageRect>(() =>
    computeStage(window.innerWidth, window.innerHeight, { top: 0, right: 0, bottom: 0, left: 0 }),
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const stageRef = useRef(stage);
  stageRef.current = stage;

  const playing = ui.screen === 'fight' && !ui.paused && !draft;
  const playingRef = useRef(playing);
  playingRef.current = playing;

  /* Engine lifecycle. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas);
    engineRef.current = engine;
    const s = loadSettings();
    engine.applySettings(s);
    const st = stageRef.current;
    engine.resize(st.width, st.height, dprFor(s.quality));
    engine.start();
    // Handle for automated tests (Playwright) to inspect the simulation.
    (window as unknown as { __saanjh?: GameEngine }).__saanjh = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
      delete (window as unknown as { __saanjh?: GameEngine }).__saanjh;
    };
  }, []);

  /* Stage geometry: safe area, aspect clamp, canvas resolution. */
  useEffect(() => {
    const update = (): void => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setPortrait(h > w);
      const s = computeStage(w, h, readSafeInsets());
      setStage((prev) =>
        prev.left === s.left && prev.top === s.top && prev.width === s.width && prev.height === s.height ? prev : s,
      );
      engineRef.current?.resize(s.width, s.height, dprFor(settings.quality));
      setLayout((l) => clampLayout(cloneLayout(l), s.aspect));
    };
    const onFs = (): void => {
      setFullscreen(isFullscreen());
      update();
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, [settings.quality]);

  /* Pause when the app goes to the background; resume only on request. */
  useEffect(() => {
    const engine = engineRef.current;
    const onHide = (): void => {
      if (document.hidden) {
        if (playingRef.current) engine?.setPaused(true);
        sfx.suspend();
      } else {
        sfx.resume();
      }
    };
    const onBlur = (): void => {
      inputStore.releaseAll();
      if (playingRef.current) engine?.setPaused(true);
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pagehide', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onBlur);
    };
  }, []);

  /* Rotating to portrait pauses the match. */
  useEffect(() => {
    if (portrait && playing) engineRef.current?.setPaused(true);
  }, [portrait, playing]);

  const togglePause = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine || uiStore.getSnapshot().screen !== 'fight') return;
    sfx.click();
    engine.setPaused(!engine.isPaused);
  }, []);

  /* Keyboard controls (desktop testing). */
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) togglePause();
        return;
      }
      const id = KEY_MAP[e.code];
      if (!id) return;
      e.preventDefault();
      if (!e.repeat && playingRef.current) inputStore.set(id, true);
    };
    const up = (e: KeyboardEvent): void => {
      const id = KEY_MAP[e.code];
      if (id) inputStore.set(id, false);
    };
    const noMenu = (e: Event): void => e.preventDefault();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('contextmenu', noMenu);
    window.addEventListener('gesturestart', noMenu);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('gesturestart', noMenu);
    };
  }, [togglePause]);

  const updateSettings = (patch: Partial<Settings>): void => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      engineRef.current?.applySettings(next);
      return next;
    });
  };

  const fight = async (): Promise<void> => {
    sfx.unlock();
    sfx.click();
    setModal(null);
    // Fullscreen + landscape lock must be requested inside the tap.
    if (settings.autoFullscreen && !isFullscreen()) await enterImmersive();
    void engineRef.current?.startMatch();
  };

  const openEditor = (): void => {
    sfx.unlock();
    sfx.click();
    setModal(null);
    setDraft(clampLayout(cloneLayout(layout), stage.aspect));
    uiStore.set({ editor: true });
  };

  const closeEditor = (): void => {
    setDraft(null);
    uiStore.set({ editor: false });
  };

  const saveEditor = (): void => {
    if (!draft) return;
    const next = clampLayout(cloneLayout(draft), stage.aspect);
    setLayout(next);
    saveLayout(next);
    sfx.click();
    closeEditor();
  };

  const inFight = ui.screen === 'fight';

  return (
    <>
      <div
        className="stage"
        style={{ left: stage.left, top: stage.top, width: stage.width, height: stage.height, fontSize: stage.height / 27 }}
      >
        <canvas ref={canvasRef} />

        {inFight && !draft && <TouchControls layout={layout} width={stage.width} height={stage.height} enabled={!ui.paused} />}

        {inFight && !ui.paused && !draft && (
          <button
            aria-label="Pause"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              togglePause();
            }}
            className="absolute flex items-center justify-center"
            style={{
              top: stage.height * 0.035,
              right: stage.height * 0.06,
              width: stage.height * 0.125,
              height: stage.height * 0.125,
              borderRadius: '22%',
              background: 'rgba(12,6,26,0.8)',
              border: '0.14em solid #fbbf24',
              touchAction: 'manipulation',
            }}
          >
            <svg viewBox="0 0 24 24" style={{ width: '52%', height: '52%', fill: '#fde68a' }} aria-hidden="true">
              <rect x="5" y="3" width="5" height="18" rx="1.5" />
              <rect x="14" y="3" width="5" height="18" rx="1.5" />
            </svg>
          </button>
        )}

        {ui.screen === 'menu' && !draft && (
          <MainMenu
            onFight={() => void fight()}
            onControls={openEditor}
            onSettings={() => setModal('settings')}
            onHow={() => setModal('how')}
            onSource={() => setModal('source')}
            onFullscreen={() => void (fullscreen ? exitImmersive() : enterImmersive())}
            fullscreen={fullscreen}
          />
        )}

        {ui.screen === 'loading' && <LoadingScreen progress={ui.loading} label={ui.loadingLabel} arenaName={ui.arenaName} />}

        {inFight && ui.paused && !draft && !modal && (
          <PauseMenu
            onResume={togglePause}
            onRestart={() => void fight()}
            onControls={openEditor}
            onSettings={() => setModal('settings')}
            onQuit={() => engineRef.current?.toMenu()}
          />
        )}

        {ui.screen === 'result' && ui.result && (
          <ResultScreen result={ui.result} onRematch={() => void fight()} onMenu={() => engineRef.current?.toMenu()} />
        )}

        {draft && (
          <ControlEditor
            draft={draft}
            onChange={setDraft}
            width={stage.width}
            height={stage.height}
            aspect={stage.aspect}
            onSave={saveEditor}
            onCancel={closeEditor}
            onDefaults={() => setDraft(defaultLayoutFor(stage.aspect))}
          />
        )}

        {modal === 'settings' && <SettingsPanel settings={settings} onChange={updateSettings} onClose={() => setModal(null)} />}
        {modal === 'how' && <HowToPlay onClose={() => setModal(null)} />}
        {modal === 'source' && <SourceViewer onClose={() => setModal(null)} />}
      </div>

      {portrait && <RotateOverlay />}
    </>
  );
}
