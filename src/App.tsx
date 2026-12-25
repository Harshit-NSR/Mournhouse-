import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { KeypadModal } from './components/KeypadModal';
import { LoadingScreen } from './components/LoadingScreen';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { HorrorAudioEngine } from './game/audio';
import { MournhouseEngine3D, afterDraw } from './game/engine3d';
import { onAllGlbAssetsReady, preloadCriticalGlbAssets, preloadMansionGlbAssets } from './game/glbAssets';
import { hasLineOfSight } from './game/pathfinding';
import {
  buildHudSnapshot,
  createInitialWorldState,
  findNearestInteractable,
  resumeNextDay,
  startWakeCutscene,
  stepSimulation,
  submitExitKeypadCode,
  toggleDrawerSection,
} from './game/rules';
import {
  DEFAULT_SETTINGS,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InputState,
  WorldState,
} from './game/types';

const STORAGE_SETTINGS_KEY = 'mournhouse_settings_v2';
const STORAGE_BEST_TIME_KEY = 'mournhouse_best_time_v1';

function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function loadBestTime(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_BEST_TIME_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

function tryLockLandscape(): void {
  try {
    const o = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
    o?.lock?.('landscape')?.catch?.(() => {
      // Orientation lock requires fullscreen on some browsers; safe to ignore
    });
  } catch {
    // Ignore unsupported browsers
  }
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSavedSettings());
  const [bestTime, setBestTime] = useState<number | null>(() => loadBestTime());
  const [phase, setPhase] = useState<GamePhase>('loading');
  const [loadProgress, setLoadProgress] = useState(12);
  const [loadStage, setLoadStage] = useState('Building mansion layout');
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(() => detectTouchDevice());
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth + 40 : false
  );
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fps, setFps] = useState(0);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MournhouseEngine3D | null>(null);
  const audioRef = useRef<HorrorAudioEngine | null>(null);
  const worldRef = useRef<WorldState | null>(null);
  const settingsRef = useRef<GameSettings>(settings);
  const bestTimeRef = useRef<number | null>(bestTime);

  // Input buffers mutated directly without React re-renders
  const keysRef = useRef<Set<string>>(new Set());
  const pendingInputRef = useRef({
    crouchToggle: false,
    interactPressed: false,
    dropPressed: false,
    flashlightPressed: false,
    flarePressed: false,
    turnDelta: 0,
    pitchDelta: 0,
  });
  const touchMoveRef = useRef({ forward: 0, strafe: 0 });
  const pointerDragRef = useRef<{ active: boolean; pointerId: number | null; lastX: number; lastY: number }>({
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
  });

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initial = createInitialWorldState(settings, 1337);
    return buildHudSnapshot(initial);
  });

  useEffect(() => {
    settingsRef.current = settings;
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage failures
    }
    audioRef.current?.setVolume(settings.masterVolume, settings.muted);
    engineRef.current?.applyQuality(settings.graphicsQuality);
    engineRef.current?.applyDarkness(settings.darkness);
    if (worldRef.current) {
      worldRef.current.settings = { ...settings };
      if (!settings.entityEnabled) {
        worldRef.current.entity.mode = 'disabled';
      } else if (worldRef.current.entity.mode === 'disabled') {
        worldRef.current.entity.mode = 'patrol';
      }
    }
  }, [settings]);

  useEffect(() => {
    bestTimeRef.current = bestTime;
  }, [bestTime]);

  useEffect(() => {
    const mapped =
      phase === 'victory' || phase === 'gameover'
        ? 'gameover'
        : phase === 'caught'
        ? 'paused'
        : phase;
    document.body.dataset.state = mapped;
    if (phase !== 'playing') {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      keysRef.current.clear();
      touchMoveRef.current = { forward: 0, strafe: 0 };
      audioRef.current?.pauseAmbience(phase === 'paused');
    } else {
      audioRef.current?.pauseAmbience(false);
    }
  }, [phase]);

  // Responsive viewport resize + portrait detection
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsTouchViewport(detectTouchDevice() || w <= 900);
      setIsPortrait(h > w + 40);
      engineRef.current?.resize(w, h);
    };
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch?.(() => {});
      } else {
        const el = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        };
        if (el.requestFullscreen) {
          el.requestFullscreen().catch(() => {});
        } else {
          el.webkitRequestFullscreen?.();
        }
        tryLockLandscape();
      }
    } catch {
      // Safe fallback inside restricted iframes
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const startGame = useCallback((customSettings?: GameSettings) => {
    const s = customSettings ?? settingsRef.current;
    if (detectTouchDevice() && !document.fullscreenElement) {
      try {
        document.documentElement.requestFullscreen?.()?.catch?.(() => {});
      } catch {
        // Ignore
      }
    }
    tryLockLandscape();
    audioRef.current?.unlock();
    audioRef.current?.setVolume(s.masterVolume, s.muted);
    const seed = Date.now() & 0x7fffffff;
    const world = createInitialWorldState(s, seed);
    world.animateCutscenes = true;
    startWakeCutscene(world);
    worldRef.current = world;
    engineRef.current?.syncWorld(world);
    keysRef.current.clear();
    touchMoveRef.current = { forward: 0, strafe: 0 };
    pendingInputRef.current = {
      crouchToggle: false,
      interactPressed: false,
      dropPressed: false,
      flashlightPressed: false,
      flarePressed: false,
      turnDelta: 0,
      pitchDelta: 0,
    };
    setHud(buildHudSnapshot(world));
    setPhase('playing');
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.getCanvas().focus();
  }, []);

  const handleRestart = useCallback(() => {
    startGame(settingsRef.current);
  }, [startGame]);

  const handleResume = useCallback(() => {
    if (worldRef.current) {
      worldRef.current.phase = 'playing';
    }
    setPhase('playing');
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.getCanvas().focus();
  }, []);

  const handleNextDay = useCallback(() => {
    if (!worldRef.current) return;
    resumeNextDay(worldRef.current);
    setHud(buildHudSnapshot(worldRef.current));
    setPhase('playing');
    engineRef.current?.getCanvas().focus();
  }, []);

  const handleReturnTitle = useCallback(() => {
    if (worldRef.current) worldRef.current.phase = 'title';
    setPhase('title');
  }, []);

  // Boot Three.js 3D renderer & loading sequence
  useEffect(() => {
    let cancelled = false;
    const audio = new HorrorAudioEngine();
    audioRef.current = audio;

    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    let unsubAllReady: (() => void) | null = null;

    const boot = async () => {
      try {
        if (cancelled) return;
        setLoadProgress(26);
        setLoadStage('Loading 3D mansion models & textures');
        const allPromise = preloadMansionGlbAssets();
        await Promise.race([
          preloadCriticalGlbAssets(),
          new Promise<void>((r) => setTimeout(r, 18000)),
        ]);
        await Promise.race([
          allPromise,
          new Promise<void>((r) => setTimeout(r, 2500)),
        ]);

        if (cancelled || !mountRef.current) return;
        setLoadProgress(56);
        setLoadStage('Synthesizing 3D mansion surfaces');
        const engine = new MournhouseEngine3D(
          mountRef.current,
          settingsRef.current.graphicsQuality,
          settingsRef.current.darkness
        );
        engineRef.current = engine;
        const criticalRef = preloadCriticalGlbAssets().then(() => {
          if (!cancelled) engine.refreshGlbAssets();
        });
        void criticalRef;
        unsubAllReady = onAllGlbAssetsReady(() => {
          if (!cancelled) engine.refreshGlbAssets();
        });

        setLoadProgress(76);
        setLoadStage('Constructing ground & upper floors');
        await new Promise((r) => setTimeout(r, 50));

        if (cancelled) {
          engine.dispose();
          return;
        }
        const world = createInitialWorldState(
          settingsRef.current,
          autostart ? 1337 : Date.now() & 0x7fffffff
        );
        world.animateCutscenes = true;
        world.phase = autostart ? 'playing' : 'title';
        worldRef.current = world;
        engine.syncWorld(world);
        if (autostart) {
          engine.render(world, performance.now() / 1000);
        }

        setLoadProgress(92);
        setLoadStage('Tuning spatial horror acoustics');
        await new Promise((r) => setTimeout(r, 70));

        if (cancelled) return;
        setLoadProgress(100);
        setHud(buildHudSnapshot(world));

        if (autostart) {
          setPhase('playing');
        } else {
          await new Promise((r) => setTimeout(r, 100));
          if (!cancelled) setPhase('title');
        }
      } catch (err) {
        if (!cancelled) {
          setLoadProgress(100);
          setLoadStage(err instanceof Error ? err.message : 'Unable to start 3D renderer');
        }
      }
    };

    boot();

    return () => {
      cancelled = true;
      unsubAllReady?.();
      engineRef.current?.dispose();
      engineRef.current = null;
      audio.dispose();
    };
  }, []);

  // Main simulation + WebGL render loop (software-GL safe via afterDraw fence pacing)
  useEffect(() => {
    let rafId = 0;
    let cancelAfterDraw: (() => void) | null = null;
    let stopped = false;
    let lastTime = performance.now();
    let hudTimer = 0;
    let fpsFrames = 0;
    let fpsClock = 0;

    const scheduleNext = (didRenderWebGL: boolean) => {
      if (stopped) return;
      const engine = engineRef.current;
      if (didRenderWebGL && engine?.isSoftwareGl) {
        const gl = engine.getCanvas().getContext('webgl2') || engine.getCanvas().getContext('webgl');
        if (gl) {
          cancelAfterDraw = afterDraw(gl, () => {
            cancelAfterDraw = null;
            tick(performance.now());
          });
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    const tick = (now: number) => {
      if (stopped) return;
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0, rawDt));

      const world = worldRef.current;
      const engine = engineRef.current;
      let rendered = false;

      if (world && engine && world.phase === 'playing') {
        const keys = keysRef.current;
        const forward =
          (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
          (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) +
          touchMoveRef.current.forward;
        const strafe =
          (keys.has('KeyD') ? 1 : 0) -
          (keys.has('KeyA') ? 1 : 0) +
          touchMoveRef.current.strafe;
        const turn =
          (keys.has('ArrowRight') ? 1 : 0) -
          (keys.has('ArrowLeft') ? 1 : 0);

        const pIn = pendingInputRef.current;
        const input: InputState = {
          forward,
          strafe,
          turn,
          turnDelta: pIn.turnDelta,
          pitchDelta: pIn.pitchDelta,
          sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
          crouchToggle: pIn.crouchToggle,
          interactPressed: pIn.interactPressed,
          dropPressed: pIn.dropPressed,
          flashlightPressed: pIn.flashlightPressed,
          flarePressed: pIn.flarePressed,
        };

        pIn.crouchToggle = false;
        pIn.interactPressed = false;
        pIn.dropPressed = false;
        pIn.flashlightPressed = false;
        pIn.flarePressed = false;
        pIn.turnDelta = 0;
        pIn.pitchDelta = 0;

        stepSimulation(world, input, dt);

        if (world.pendingAudio.length > 0) {
          const cues = world.pendingAudio.splice(0);
          for (let i = 0; i < cues.length; i++) {
            audioRef.current?.playCue(cues[i]);
          }
        }
        audioRef.current?.updateTension(
          dt,
          world.entity.distToPlayer,
          true,
          world.settings.entityEnabled,
          world.entity.mode,
          world.entity.seesPlayer
        );

        if (world.phase !== 'playing') {
          if (world.phase === 'victory') {
            const t = Math.round(world.stats.elapsedSeconds);
            if (bestTimeRef.current === null || t < bestTimeRef.current) {
              setBestTime(t);
              try {
                localStorage.setItem(STORAGE_BEST_TIME_KEY, String(t));
              } catch {
                // Ignore
              }
            }
          }
          setHud(buildHudSnapshot(world));
          setPhase(world.phase);
        }

        engine.render(world, now / 1000);
        rendered = true;

        fpsFrames += 1;
        fpsClock += rawDt;
        if (fpsClock >= 0.6) {
          setFps(Math.round(fpsFrames / fpsClock));
          fpsFrames = 0;
          fpsClock = 0;
        }

        hudTimer += dt;
        const hudInterval = world.cutscene.kind !== 'none' ? 0.04 : 0.12;
        if (hudTimer >= hudInterval) {
          hudTimer = 0;
          setHud(buildHudSnapshot(world));
        }
      }

      scheduleNext(rendered);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      cancelAfterDraw?.();
    };
  }, []);

  // Global keyboard shortcuts (no map shortcut!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }

      if (phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startGame();
        return;
      }

      if (e.code === 'KeyM') {
        audioRef.current?.unlock();
        setSettings((prev) => ({ ...prev, muted: !prev.muted }));
        return;
      }

      if (phase === 'playing') {
        if (worldRef.current?.keypadOpen) {
          // Let KeypadModal handle digits, Backspace, Enter, and Escape cleanly
          return;
        }
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (worldRef.current) {
            worldRef.current.phase = 'paused';
            setHud(buildHudSnapshot(worldRef.current));
            setPhase('paused');
          }
          return;
        }
        if (!e.repeat) {
          if (e.code === 'KeyE' || e.code === 'Space') {
            const w = worldRef.current;
            const pr = w ? findNearestInteractable(w) : null;
            if (w && pr?.kind === 'exit' && pr.actionText === 'Enter Code') {
              w.keypadOpen = true;
              keysRef.current.clear();
              touchMoveRef.current = { forward: 0, strafe: 0 };
              try {
                if (document.pointerLockElement) document.exitPointerLock?.();
              } catch {
                // ignore
              }
              setHud(buildHudSnapshot(w));
              return;
            }
            pendingInputRef.current.interactPressed = true;
          }
          if (e.code === 'KeyQ') pendingInputRef.current.dropPressed = true;
          if (e.code === 'KeyC') pendingInputRef.current.crouchToggle = true;
          if (e.code === 'KeyF') pendingInputRef.current.flashlightPressed = true;
          if (e.code === 'KeyR') pendingInputRef.current.flarePressed = true;
          if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
            const w = worldRef.current;
            if (w && !w.player.hidingInFixtureUid && w.cutscene.kind === 'none') {
              const p = w.player;
              const sec = (e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : 2) as 0 | 1 | 2;
              const lookX = Math.cos(p.angle);
              const lookZ = Math.sin(p.angle);
              let bestUid: string | null = null;
              let bestScore = Infinity;
              for (const f of w.fixtures) {
                if (f.type !== 'drawer_cabinet' || f.floor !== p.floor) continue;
                const dx = f.x - p.x;
                const dz = f.z - p.z;
                const dist = Math.hypot(dx, dz);
                if (dist > 2.25) continue;
                const dot = dist < 0.01 ? 1 : (dx * lookX + dz * lookZ) / dist;
                if (dot < 0.35) continue;
                if (!hasLineOfSight(w.floors, w.doors, p.floor, p.x, p.z, f.floor, f.x, f.z, 3.2)) continue;
                const score = dist + (1 - dot) * 0.85;
                if (score < bestScore) {
                  bestScore = score;
                  bestUid = f.uid;
                }
              }
              if (bestUid && toggleDrawerSection(w, bestUid, sec)) {
                setHud(buildHudSnapshot(w));
              }
            }
          }
        }
        keysRef.current.add(e.code);
      } else if (phase === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        handleResume();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const clearHeld = () => {
      keysRef.current.clear();
      touchMoveRef.current = { forward: 0, strafe: 0 };
      pointerDragRef.current.active = false;
      pointerDragRef.current.pointerId = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
    };
  }, [phase, startGame, handleResume]);

  // Dual-axis mouse/pen look (ignores touch events handled cleanly by GameHud touch look zone)
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const canvas = engineRef.current?.getCanvas();
      if (!canvas || e.target !== canvas) return;
      audioRef.current?.unlock();
      if (phase !== 'playing') return;
      pointerDragRef.current = {
        active: true,
        pointerId: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
      };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || phase !== 'playing') return;
      const sens = settingsRef.current.lookSensitivity;
      const canvas = engineRef.current?.getCanvas();
      if (canvas && document.pointerLockElement === canvas) {
        const dx = Math.max(-64, Math.min(64, e.movementX));
        const dy = Math.max(-64, Math.min(64, e.movementY));
        pendingInputRef.current.turnDelta += dx * 0.0028 * sens;
        pendingInputRef.current.pitchDelta -= dy * 0.0022 * sens;
      } else if (pointerDragRef.current.active && pointerDragRef.current.pointerId === e.pointerId) {
        const rawDx = e.clientX - pointerDragRef.current.lastX;
        const rawDy = e.clientY - pointerDragRef.current.lastY;
        pointerDragRef.current.lastX = e.clientX;
        pointerDragRef.current.lastY = e.clientY;
        const dx = Math.max(-48, Math.min(48, rawDx));
        const dy = Math.max(-48, Math.min(48, rawDy));
        pendingInputRef.current.turnDelta += dx * 0.005 * sens;
        pendingInputRef.current.pitchDelta -= dy * 0.0038 * sens;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pointerDragRef.current.pointerId === e.pointerId || e.type === 'blur') {
        pointerDragRef.current.active = false;
        pointerDragRef.current.pointerId = null;
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [phase]);

  const showTouchControls =
    settings.touchControlsMode === 'always' ||
    (settings.touchControlsMode === 'auto' && isTouchViewport);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#07080a]">
      {/* Isolated WebGL mount container */}
      <div
        ref={mountRef}
        onContextMenu={(e) => e.preventDefault()}
        className="absolute inset-0 h-full w-full"
      />

      {/* Atmospheric peripheral vignette */}
      {phase === 'playing' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              settings.darkness === 'pitch'
                ? 'radial-gradient(circle at center, rgba(0,0,0,0) 26%, rgba(4,5,7,0.88) 100%)'
                : 'radial-gradient(circle at center, rgba(0,0,0,0) 44%, rgba(5,6,9,0.62) 100%)',
          }}
        />
      )}

      {phase === 'loading' && (
        <LoadingScreen progress={loadProgress} stageLabel={loadStage} />
      )}

      {phase === 'title' && (
        <TitleScreen
          settings={settings}
          bestTimeSeconds={bestTime}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onChangeSettings={setSettings}
          onStart={() => startGame()}
          onPreviewSound={() => audioRef.current?.unlock()}
        />
      )}

      {phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={settings.muted}
          showTouchControls={showTouchControls}
          batteryDrainEnabled={settings.batteryDrain}
          showFps={settings.showFps}
          fps={fps}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          lookSensitivity={settings.lookSensitivity}
          onToggleMute={() => {
            audioRef.current?.unlock();
            setSettings((prev) => ({ ...prev, muted: !prev.muted }));
          }}
          onPause={() => {
            if (worldRef.current) {
              worldRef.current.phase = 'paused';
              setHud(buildHudSnapshot(worldRef.current));
            }
            setPhase('paused');
          }}
          onInteract={() => {
            audioRef.current?.unlock();
            const w = worldRef.current;
            const pr = w ? findNearestInteractable(w) : null;
            if (w && pr?.kind === 'exit' && pr.actionText === 'Enter Code') {
              w.keypadOpen = true;
              keysRef.current.clear();
              touchMoveRef.current = { forward: 0, strafe: 0 };
              setHud(buildHudSnapshot(w));
              return;
            }
            pendingInputRef.current.interactPressed = true;
          }}
          onDrop={() => {
            audioRef.current?.unlock();
            pendingInputRef.current.dropPressed = true;
          }}
          onToggleCrouch={() => {
            const w = worldRef.current;
            if (w && w.phase === 'playing' && !w.player.hidingInFixtureUid && w.cutscene.kind === 'none') {
              const tx = Math.floor(w.player.x);
              const tz = Math.floor(w.player.z);
              const inCrawl = w.player.crouching && w.floors[w.player.floor]?.[tz]?.[tx] === 13;
              if (!inCrawl) {
                w.player.crouching = !w.player.crouching;
                audioRef.current?.playCue({ type: 'crouch_rustle', pan: 0, volume: 0.4 });
                setHud(buildHudSnapshot(w));
                return;
              }
            }
            pendingInputRef.current.crouchToggle = true;
          }}
          onToggleFlashlight={() => {
            const w = worldRef.current;
            if (w && w.phase === 'playing' && w.cutscene.kind === 'none') {
              w.player.flashlightOn = !w.player.flashlightOn;
              audioRef.current?.playCue({ type: 'flashlight_click', pan: 0, volume: 0.45 });
              setHud(buildHudSnapshot(w));
              return;
            }
            pendingInputRef.current.flashlightPressed = true;
          }}
          onUseUtility={() => {
            audioRef.current?.unlock();
            pendingInputRef.current.flarePressed = true;
          }}
          onTouchMove={(forward, strafe) => {
            touchMoveRef.current = { forward, strafe };
          }}
          onTouchLookDelta={(yawDelta, pitchDelta) => {
            pendingInputRef.current.turnDelta += yawDelta;
            pendingInputRef.current.pitchDelta += pitchDelta;
          }}
        />
      )}

      {phase === 'playing' && hud.keypadOpen && (
        <KeypadModal
          hasSeenCode={hud.hasSeenCode}
          knownCode={hud.exitDoorCode}
          onSubmit={(code) => {
            const w = worldRef.current;
            if (!w) return { ok: false, message: 'Unavailable' };
            const res = submitExitKeypadCode(w, code);
            if (w.pendingAudio.length > 0) {
              const cues = w.pendingAudio.splice(0);
              for (let i = 0; i < cues.length; i++) audioRef.current?.playCue(cues[i]);
            }
            setHud(buildHudSnapshot(w));
            return res;
          }}
          onClose={() => {
            if (worldRef.current) {
              worldRef.current.keypadOpen = false;
              setHud(buildHudSnapshot(worldRef.current));
            }
            engineRef.current?.getCanvas().focus();
          }}
        />
      )}

      {(phase === 'paused' || phase === 'caught' || phase === 'gameover' || phase === 'victory') && (
        <StatusModal
          hud={hud}
          bestTimeSeconds={bestTime}
          onResume={handleResume}
          onNextDay={handleNextDay}
          onRestart={handleRestart}
          onTitle={handleReturnTitle}
        />
      )}

      {/* Landscape recommendation overlay on portrait mobile screens (dismissible) */}
      {isPortrait && !portraitDismissed && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#07080a]/96 p-6 text-center space-y-5"
          role="dialog"
          aria-modal="true"
          aria-label="Rotate device to landscape"
        >
          <RotateCw className="h-10 w-10 text-[#b8914f]" />
          <div className="space-y-1.5 max-w-xs">
            <h2 className="font-display text-xl font-bold tracking-[0.12em] text-[#f0ebe1]">
              Best in Landscape
            </h2>
            <p className="text-xs text-[#c9bfae]/80 leading-relaxed">
              Rotate your device sideways for the full 3D mansion view and comfortable controls.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPortraitDismissed(true)}
            className="min-h-[42px] px-5 border border-[#c9bfae]/30 text-xs text-[#e7e2d9] hover:border-[#b8914f]"
          >
            Continue anyway
          </button>
        </div>
      )}
    </div>
  );
}
