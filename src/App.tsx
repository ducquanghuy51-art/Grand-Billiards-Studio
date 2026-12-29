import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_MATCH_CONFIG, HudSnapshot, MatchConfig } from './core/gameSession';
import { GameModeId } from './core/tableGeometry';
import { AimAssistLevel } from './renderers/aimGuide3D';
import { CameraModeId } from './renderers/cameraDirector';
import { StudioScene } from './renderers/studioScene';
import { CustomAppearanceState, VENUE_THEMES } from './themes/venueThemes';
import { BroadcastHUD } from './ui/BroadcastHUD';
import { OfflineIndicator } from './ui/PWAInstallButton';
import { ProControlsOverlay } from './ui/ProControlsOverlay';
import {
  MatchConfigModal,
  ShotLogDrawer,
  SpinControlModal,
  StatusModal,
  VenueCustomizerModal,
} from './ui/StudioModals';
import { TitleScreen } from './ui/TitleScreen';

import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

const native = Capacitor.isNativePlatform();
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem('gbs.' + key) || 'null') ?? fallback; }
  catch { return fallback; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem('gbs.' + key, JSON.stringify(value)); } catch { /* storage unavailable */ }
}
let lastImpact = -Infinity;
function pulse(kind: string) {
  if (!native) return;
  const now = performance.now();
  if (kind === 'ball_ball' && now - lastImpact < 150) return;
  lastImpact = now;
  void Haptics.impact({style: kind === 'finish' ? ImpactStyle.Medium : ImpactStyle.Light}).catch(() => {});
}
const saved = read('config', DEFAULT_MATCH_CONFIG);
const preferences = read('options', {muted:false, sensitivity:1, direct:true});

type AppLifecycle = 'title' | 'playing' | 'paused' | 'gameover';
type ActiveModal = 'match' | 'venue' | 'shotlog' | 'spin' | null;

const INITIAL_APPEARANCE: CustomAppearanceState = {
  venueId: 'crucible_classic',
  useCustomHsl: false,
  customFeltHsl: { ...VENUE_THEMES.crucible_classic.feltHsl },
  customRailHsl: { ...VENUE_THEMES.crucible_classic.railHsl },
  cueSkinId: 'classic_maple',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudioScene | null>(null);

  // High-frequency power bar & direct-stroke pill DOM refs (mutated imperatively — ZERO React re-renders!)
  const powerFillRef = useRef<HTMLDivElement | null>(null);
  const powerLabelRef = useRef<HTMLSpanElement | null>(null);
  const speedLabelRef = useRef<HTMLSpanElement | null>(null);
  const directBadgeRef = useRef<HTMLDivElement | null>(null);
  const directBadgeTextRef = useRef<HTMLSpanElement | null>(null);
  const directBadgeSubRef = useRef<HTMLSpanElement | null>(null);

  const [lifecycle, setLifecycle] = useState<AppLifecycle>('title');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [selectedTitleMode, setSelectedTitleMode] = useState<GameModeId>('pool_8ball');
  const [appearance, setAppearance] = useState<CustomAppearanceState>(INITIAL_APPEARANCE);
  const [cameraMode, setCameraMode] = useState<CameraModeId>('orbit_3d');
  const [aimAssist, setAimAssist] = useState<AimAssistLevel>('standard');
  const [directStrokeEnabled, setDirectStrokeEnabled] = useState(preferences.direct);
  const [spinState, setSpinState] = useState({ x: 0, y: 0, elev: 0 });
  const [showDiamondGrid, setShowDiamondGrid] = useState(false);
  const [showBalklineZones, setShowBalklineZones] = useState(false);
  const [muted, setMuted] = useState(preferences.muted);
  const [sensitivity, setSensitivity] = useState(preferences.sensitivity);
  const [failure, setFailure] = useState('');
  const [lost, setLost] = useState(false);
  const [archive, setArchive] = useState(false);
  const [results, setResults] = useState(() => read<string[]>('results', []));
  const finished = useRef(false);
  const playing = useRef(false);

  // Unified single-slot modal controller
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  // Mirror game lifecycle to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = lifecycle;
  }, [lifecycle]);

  // Mount Three.js StudioScene ONCE inside isolated container ref
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const modeParam = (params.get('mode') || saved.mode) as GameModeId;
    const initialMode: GameModeId =
      modeParam &&
      [
        'pool_8ball',
        'pool_9ball',
        'pool_10ball',
        'carom_3cushion',
        'carom_libre',
        'snooker_6red',
        'snooker_15red',
        'shot_lab',
      ].includes(modeParam)
        ? modeParam
        : DEFAULT_MATCH_CONFIG.mode;

    setSelectedTitleMode(initialMode);

    let engine: StudioScene;
    try {
      engine = new StudioScene({
      container,
      initialConfig: { ...saved, mode: initialMode },
      initialAppearance: INITIAL_APPEARANCE,
      onHudUpdate: (snap) => {
        setHud(snap);
        document.body.dataset.mode = snap.config.mode;
        // Sync spin UI indicator when session resets spin between turns
        if (engineRef.current) {
          setSpinState({
            x: engineRef.current.session.spinX,
            y: engineRef.current.session.spinY,
            elev: engineRef.current.session.elevationDeg,
          });
        }
        if (playing.current && snap.phase === 'match_over') {
          setLifecycle('gameover');
        }
      },
      onPullPowerPreview: (norm, kmh, meta) => {
        if (powerFillRef.current) {
          powerFillRef.current.style.transform = `scaleY(${norm.toFixed(3)})`;
        }
        if (powerLabelRef.current) {
          powerLabelRef.current.textContent = `${Math.round(norm * 100)}%`;
        }
        if (speedLabelRef.current) {
          speedLabelRef.current.textContent = `${Math.round(kmh)} km/h`;
        }
        if (directBadgeRef.current && directBadgeTextRef.current && directBadgeSubRef.current) {
          const showDirect = Boolean(
            meta && (meta.directMode === 'hold_ramp' || meta.directMode === 'pull_back' || meta.isCancelled)
          );
          directBadgeRef.current.style.opacity = showDirect ? '1' : '0';
          directBadgeRef.current.style.transform = showDirect ? 'translate(-50%, 0)' : 'translate(-50%, 6px)';
          if (showDirect && meta) {
            if (meta.isCancelled) {
              directBadgeRef.current.style.borderColor = 'rgba(248, 113, 113, 0.7)';
              directBadgeTextRef.current.textContent = 'ĐÃ HỦY CÚ ĐÁNH';
              directBadgeTextRef.current.style.color = '#fca5a5';
              directBadgeSubRef.current.textContent = 'Thả tay để ngắm lại · Kéo ngược để nạp lại';
            } else {
              const pct = Math.round(norm * 100);
              const color = pct < 42 ? '#6ee7b7' : pct < 78 ? '#fcd34d' : '#fca5a5';
              directBadgeRef.current.style.borderColor =
                pct < 42
                  ? 'rgba(52, 211, 153, 0.55)'
                  : pct < 78
                    ? 'rgba(251, 191, 36, 0.65)'
                    : 'rgba(248, 113, 113, 0.75)';
              const modeLabel = meta.directMode === 'pull_back' ? 'KÉO CƠ' : 'KHÓA GÓC';
              directBadgeTextRef.current.textContent = `${modeLabel} · ${pct}% · ${Math.round(kmh)} km/h`;
              directBadgeTextRef.current.style.color = color;
              directBadgeSubRef.current.textContent =
                'Thả để đánh · Đẩy tới / Chuột phải để hủy';
            }
          }
        }
      },
    });

    } catch (error) {
      setFailure('Không thể khởi tạo cảnh 3D. ' + String(error));
      return;
    }
    engineRef.current = engine;
    if (native) engine.onImpact = pulse;
    engine.foley.setMuted(preferences.muted);
    engine.sensitivity = preferences.sensitivity;
    engine.setDirectStrokeEnabled(preferences.direct);
    setHud(engine.session.getHudSnapshot());

    if (autostart) {
      engine.enterGameplay(false);
      setLifecycle('playing');
      document.body.dataset.state = 'playing';
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    playing.current = lifecycle !== 'title';
    if (engineRef.current) {
      engineRef.current.sensitivity = sensitivity;
      engineRef.current.setPaused(lifecycle === 'paused' || !!activeModal || lost);
    }
    save('options', {muted, sensitivity, direct:directStrokeEnabled});
  }, [lifecycle, activeModal, lost, muted, sensitivity, directStrokeEnabled]);

  useEffect(() => {
    if (!hud) return;
    save('config', hud.config);
    if (lifecycle === 'title') return;
    const score = hud.players.map(p => p.name + ' ' + p.framesWon + ' (' + p.frameScore + ')').join(' · ');
    save('score', score);
    if (hud.phase !== 'match_over') { finished.current = false; return; }
    if (finished.current) return;
    finished.current = true;
    pulse('finish');
    const rows = [new Date().toLocaleDateString('vi-VN') + ' · ' + hud.table.standard.toUpperCase() + ' · ' + score, ...read<string[]>('results', [])].slice(0,50);
    save('results', rows);
    setResults(rows);
  }, [hud, lifecycle]);

  useEffect(() => {
    let background = false;
    const suspend = (hidden: boolean) => {
      const scene = engineRef.current;
      if (hidden) {
        if (playing.current) {
          scene?.setPaused(true);
          setLifecycle(prev => prev === 'playing' ? 'paused' : prev);
        }
      }
      scene?.setHidden(hidden);
    };
    const visibility = () => suspend(document.hidden || background);
    const onLost = () => { setLost(true); setLifecycle(p => p === 'playing' ? 'paused' : p); };
    const restored = () => setLost(false);
    window.addEventListener('studio-lost', onLost);
    window.addEventListener('studio-restored', restored);
    document.addEventListener('visibilitychange', visibility);
    const listener = native && NativeApp.addListener('appStateChange', ({isActive}) => {
      background = !isActive;
      visibility();
    });
    return () => {
      if (listener) void listener.then(h => h.remove());
      window.removeEventListener('studio-lost', onLost);
      window.removeEventListener('studio-restored', restored);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  const handleStartFromTitle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (engine.session.phase === 'match_over' || engine.session.config.mode !== selectedTitleMode) {
      engine.startNewMatch({ mode: selectedTitleMode });
    }
    engine.enterGameplay();
    document.body.dataset.state = 'playing';
    setLifecycle('playing');
  }, [selectedTitleMode]);

  const handleSelectTitleMode = useCallback((mode: GameModeId) => {
    setSelectedTitleMode(mode);
    const engine = engineRef.current;
    if (!engine) return;
    // Live-morph the 3D table right behind the Title Screen so the user immediately sees Pool / Carom / Snooker!
    engine.startNewMatch({ mode });
    // Automatically pick fitting venue lighting accent if still on default
    if (mode === 'carom_3cushion' || mode === 'carom_libre') {
      const nextApp: CustomAppearanceState = {
        ...appearance,
        venueId: 'seoul_carom_gp',
        useCustomHsl: false,
        customFeltHsl: { ...VENUE_THEMES.seoul_carom_gp.feltHsl },
        customRailHsl: { ...VENUE_THEMES.seoul_carom_gp.railHsl },
      };
      setAppearance(nextApp);
      engine.applyAppearance(nextApp);
    } else if (mode === 'pool_9ball' || mode === 'pool_10ball') {
      const nextApp: CustomAppearanceState = {
        ...appearance,
        venueId: 'matchroom_championship',
        useCustomHsl: false,
        customFeltHsl: { ...VENUE_THEMES.matchroom_championship.feltHsl },
        customRailHsl: { ...VENUE_THEMES.matchroom_championship.railHsl },
      };
      setAppearance(nextApp);
      engine.applyAppearance(nextApp);
    } else {
      const nextApp: CustomAppearanceState = {
        ...appearance,
        venueId: 'crucible_classic',
        useCustomHsl: false,
        customFeltHsl: { ...VENUE_THEMES.crucible_classic.feltHsl },
        customRailHsl: { ...VENUE_THEMES.crucible_classic.railHsl },
      };
      setAppearance(nextApp);
      engine.applyAppearance(nextApp);
    }
  }, [appearance]);

  // Global keyboard shortcuts (Enter/Space on title, Esc/P for Pause, M for Mute, C for Camera)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (archive) { if (e.key === 'Escape') setArchive(false); return; }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (lifecycle === 'title' && activeModal === null) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartFromTitle();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (e.code === 'Escape' && engineRef.current?.cancelActiveDirectStroke()) {
          e.preventDefault();
          return;
        }
        if (activeModal !== null) {
          setActiveModal(null);
          return;
        }
        if (lifecycle === 'playing') {
          engineRef.current?.setPaused(true);
          setLifecycle('paused');
        } else if (lifecycle === 'paused') {
          engineRef.current?.setPaused(false);
          setLifecycle('playing');
        }
      } else if (e.code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          engineRef.current?.foley.setMuted(next);
          return next;
        });
      } else if (e.code === 'KeyC' && lifecycle === 'playing') {
        const order: CameraModeId[] = ['eye_level', 'orbit_3d', 'overhead', 'broadcast'];
        setCameraMode((prev) => {
          const next = order[(order.indexOf(prev) + 1) % order.length];
          engineRef.current?.setCameraMode(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lifecycle, activeModal, archive, handleStartFromTitle]);

  const handleApplyMatchConfig = (nextConfig: MatchConfig, balkline: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    setSelectedTitleMode(nextConfig.mode);
    setShowBalklineZones(balkline);
    engine.setBalklineVisible(balkline);
    engine.startNewMatch(nextConfig);
    engine.enterGameplay();
    setActiveModal(null);
    setLifecycle('playing');
  };

  const handleAppearanceChange = (next: CustomAppearanceState) => {
    setAppearance(next);
    engineRef.current?.applyAppearance(next);
  };

  const handleCameraChange = (mode: CameraModeId) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  };

  const handleAimAssistChange = (lvl: AimAssistLevel) => {
    setAimAssist(lvl);
    engineRef.current?.setAimAssistLevel(lvl);
  };

  const handleSpinChange = (x: number, y: number, elev: number) => {
    setSpinState({ x, y, elev });
    engineRef.current?.setSpinAndElevation(x, y, elev);
  };

  const handleToggleDiamondGrid = () => {
    setShowDiamondGrid((prev) => {
      const next = !prev;
      engineRef.current?.setDiamondGridVisible(next);
      return next;
    });
  };

  const statusModalKind =
    lifecycle === 'title' ? null : hud?.phase === 'match_over'
      ? 'match_over'
      : hud?.phase === 'frame_over'
        ? 'frame_over'
        : null;

  const handleTogglePause = () => {
    setLifecycle((prev) => {
      const nextPaused = prev !== 'paused';
      engineRef.current?.setPaused(nextPaused);
      return nextPaused ? 'paused' : 'playing';
    });
  };

  const handleRematch = () => {
    if (!hud) return;
    engineRef.current?.startNewMatch(hud.config);
    engineRef.current?.setPaused(false);
    setLifecycle('playing');
  };

  const handleReturnTitle = () => {
    engineRef.current?.returnToTitle();
    setLifecycle('title');
  };

  const back = useRef(() => {});
  back.current = () => {
    if (archive) setArchive(false);
    else if (activeModal) setActiveModal(null);
    else if (lifecycle === 'title') void NativeApp.minimizeApp();
    else if (lifecycle === 'playing' && !statusModalKind) handleTogglePause();
    else handleReturnTitle();
  };
  useEffect(() => {
    if (!native) return;
    const listener = NativeApp.addListener('backButton', () => back.current());
    return () => { void listener.then(h => h.remove()); };
  }, []);

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#080b10]">
      {/* Isolated WebGL Canvas Container (never re-rendered by HUD updates!) */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {!native && <OfflineIndicator />}
      {(failure || lost) && <div className="fixed inset-0 z-[100] grid place-content-center bg-slate-950 p-8 text-center" role="alert">
        {failure || 'Đang khôi phục hình ảnh WebGL2…'}
      </div>}
      {lifecycle === 'title' && <button className="results-link" onClick={()=>setArchive(true)}>Lịch sử</button>}
      {archive && <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
        <section role="dialog" aria-label="Lịch sử" className="max-h-[85dvh] overflow-y-auto studio-scroll rounded-xl bg-slate-900 p-5">
          <button className="float-right p-2 text-amber-300" onClick={()=>setArchive(false)}>Đóng</button>
          <h2 className="mb-4 text-lg font-bold">Lịch sử thi đấu</h2>
          <p>Tỷ số gần nhất · {read('score','Chưa có trận')}</p>
          <p className="mb-3 text-xs text-slate-400">Số ván thắng (điểm trong ván)</p>
          {results.map((r,i)=><p className="border-t border-white/10 py-2" key={i}>{r}</p>)}
        </section>
      </div>}

      {/* TITLE SCREEN OVERLAY */}
      {lifecycle === 'title' && hud && (
        <TitleScreen
          selectedMode={selectedTitleMode}
          careerStats={hud.careerStats}
          onSelectMode={handleSelectTitleMode}
          onStartPlay={handleStartFromTitle}
          onOpenMatchConfig={() => setActiveModal('match')}
        />
      )}

      {/* ACTIVE GAMEPLAY BROADCAST HUD & PRO CONTROLS */}
      {lifecycle !== 'title' && hud && (
        <>
          <BroadcastHUD
            hud={hud}
            isPaused={lifecycle === 'paused' || lost || !!activeModal}
            onUseExtension={() => engineRef.current?.session.useShotClockExtension()}
            onDeclarePushOut={() => engineRef.current?.session.declarePushOut()}
            onConfirmBallInHand={() => engineRef.current?.session.confirmBallInHand()}
            onStartReplay={() => engineRef.current?.session.startSlowMoReplay()}
            onStopReplay={() => engineRef.current?.session.stopReplay()}
          />

          <ProControlsOverlay
            hud={hud}
            isPaused={lifecycle === 'paused' || lost || !!activeModal}
            muted={muted}
            cameraMode={cameraMode}
            aimAssist={aimAssist}
            directStrokeEnabled={directStrokeEnabled}
            spinX={spinState.x}
            spinY={spinState.y}
            elevationDeg={spinState.elev}
            showDiamondGrid={showDiamondGrid}
            powerFillRef={powerFillRef}
            powerLabelRef={powerLabelRef}
            speedLabelRef={speedLabelRef}
            directBadgeRef={directBadgeRef}
            directBadgeTextRef={directBadgeTextRef}
            directBadgeSubRef={directBadgeSubRef}
            onTogglePause={handleTogglePause}
            onRematch={handleRematch}
            onReturnTitle={handleReturnTitle}
            onToggleMute={() => {
              const next = !muted;
              setMuted(next);
              engineRef.current?.foley.setMuted(next);
            }}
            onToggleDirectStroke={() => {
              setDirectStrokeEnabled((prev) => {
                const next = !prev;
                engineRef.current?.setDirectStrokeEnabled(next);
                return next;
              });
            }}
            onPullPreview={(p) => engineRef.current?.setPullPowerPreview(p)}
            onPullFire={(p) => engineRef.current?.firePullShot(p)}
            onFineAimDelta={(rad) => engineRef.current?.adjustAimFine(rad)}
            onOpenSpinModal={() => setActiveModal('spin')}
            onChalkCue={() => engineRef.current?.performChalkRitual()}
            onCameraChange={handleCameraChange}
            onAimAssistChange={handleAimAssistChange}
            onToggleDiamondGrid={handleToggleDiamondGrid}
            onUndo={() => engineRef.current?.session.undoLastShot()}
            onOpenShotLog={() => setActiveModal('shotlog')}
            onOpenVenueModal={() => setActiveModal('venue')}
            onOpenMatchModal={() => setActiveModal('match')}
            onShotLabDrill={(drill) => {
              engineRef.current?.setupShotLabDrill(drill);
              setSpinState({
                x: engineRef.current?.session.spinX ?? 0,
                y: engineRef.current?.session.spinY ?? 0,
                elev: engineRef.current?.session.elevationDeg ?? 0,
              });
            }}
          />
        </>
      )}

      {/* UNIFIED LUXURY STUDIO MODALS */}
      {hud && (
        <>
          <MatchConfigModal sensitivity={sensitivity} onSensitivity={setSensitivity}
            open={activeModal === 'match'}
            currentConfig={hud.config}
            showBalklineZones={showBalklineZones}
            careerStats={hud.careerStats}
            onClose={() => setActiveModal(null)}
            onApplyAndStart={handleApplyMatchConfig}
          />

          <VenueCustomizerModal
            open={activeModal === 'venue'}
            appearance={appearance}
            onClose={() => setActiveModal(null)}
            onChangeAppearance={handleAppearanceChange}
          />

          <ShotLogDrawer
            open={activeModal === 'shotlog'}
            records={hud.shotRecords}
            onClose={() => setActiveModal(null)}
            onTravelToShot={(id) => engineRef.current?.session.travelToShot(id)}
            onReplayLast={() => engineRef.current?.session.startSlowMoReplay()}
            canReplayLast={hud.canReplayLastShot}
          />

          <SpinControlModal
            open={activeModal === 'spin'}
            spinX={spinState.x}
            spinY={spinState.y}
            elevationDeg={spinState.elev}
            chalkLevel={hud.chalkLevel}
            miscueEnabled={hud.config.miscueEnabled}
            onSpinChange={handleSpinChange}
            onChalkCue={() => engineRef.current?.performChalkRitual()}
            onClose={() => setActiveModal(null)}
          />

          <StatusModal
            kind={statusModalKind}
            hud={hud}
            onResume={() => {
              engineRef.current?.setPaused(false);
              setLifecycle('playing');
            }}
            onNextFrame={() => {
              engineRef.current?.nextFrame();
              setLifecycle('playing');
            }}
            onRematch={handleRematch}
            onReturnTitle={handleReturnTitle}
          />
        </>
      )}
    </main>
  );
}
