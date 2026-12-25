import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Crosshair,
  EyeOff,
  Flame,
  Pause,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchControls: boolean;
  batteryDrainEnabled: boolean;
  showFps: boolean;
  fps: number;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onInteract: () => void;
  onDrop: () => void;
  onToggleCrouch: () => void;
  onToggleFlashlight: () => void;
  onUseUtility: () => void;
  onTouchMove: (forward: number, strafe: number) => void;
  onTouchLookDelta: (yawDelta: number, pitchDelta: number) => void;
  lookSensitivity: number;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  showTouchControls,
  batteryDrainEnabled,
  showFps,
  fps,
  isFullscreen,
  onToggleFullscreen,
  onToggleMute,
  onPause,
  onInteract,
  onDrop,
  onToggleCrouch,
  onToggleFlashlight,
  onUseUtility,
  onTouchMove,
  onTouchLookDelta,
  lookSensitivity,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const movePointerId = useRef<number | null>(null);
  const moveCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const dangerLevel =
    hud.entityMode === 'disabled'
      ? 0
      : hud.entityMode === 'chase' || hud.entityMode === 'telegraph'
      ? 1
      : Math.max(0, Math.min(0.85, 1 - hud.entityDist / 7.8));

  const heldIsUtility =
    hud.heldItem?.id === 'ward_flare' ||
    hud.heldItem?.id === 'battery' ||
    hud.heldItem?.id === 'gun';

  // Instant zero-latency multi-touch trigger: fires immediately on pointerdown even while joystick thumb is held!
  const instantTouch = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.blur();
      fn();
    },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      // Only handle keyboard activation (detail === 0); touch/mouse already fired on pointerdown
      if (e.detail === 0) {
        e.currentTarget.blur();
        fn();
      }
    },
  });

  const resetTouchPointers = useCallback(() => {
    if (movePointerId.current !== null) {
      movePointerId.current = null;
      setKnobOffset({ x: 0, y: 0 });
      onTouchMove(0, 0);
    }
    lookPointerId.current = null;
  }, [onTouchMove]);

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== null) return;
    movePointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    moveCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    e.currentTarget.setPointerCapture(e.pointerId);
    handleStickMove(e);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    const maxR = 38;
    const dx = e.clientX - moveCenter.current.x;
    const dy = e.clientY - moveCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR ? maxR / dist : 1;
    const ox = dx * scale;
    const oy = dy * scale;
    setKnobOffset({ x: ox, y: oy });
    onTouchMove(-oy / maxR, ox / maxR);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    movePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onTouchMove(0, 0);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const rawDx = e.clientX - lookLast.current.x;
    const rawDy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    const dx = Math.max(-48, Math.min(48, rawDx));
    const dy = Math.max(-48, Math.min(48, rawDy));
    onTouchLookDelta(dx * 0.0068 * lookSensitivity, -dy * 0.0048 * lookSensitivity);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const inCutscene = hud.cutsceneKind !== 'none';

  useEffect(() => {
    if (hud.hiding || inCutscene) {
      resetTouchPointers();
    }
  }, [hud.hiding, inCutscene, resetTouchPointers]);

  useEffect(() => {
    window.addEventListener('blur', resetTouchPointers);
    document.addEventListener('visibilitychange', resetTouchPointers);
    return () => {
      window.removeEventListener('blur', resetTouchPointers);
      document.removeEventListener('visibilitychange', resetTouchPointers);
    };
  }, [resetTouchPointers]);

  // Stark bone-white crouching / standing silhouette icon (Granny horror style)
  const renderStanceIcon = (crouched: boolean, className: string) =>
    crouched ? (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <circle cx="15" cy="5.5" r="2.3" />
        <path d="M13.5 9.2c-1.7 0-3.2.8-4.2 2l-2.9 3.5a1.25 1.25 0 0 0 1.9 1.6l2.4-2.8 1.6 1.5-2.5 3.8a1.25 1.25 0 1 0 2.1 1.3l3.3-5c.5-.8.4-1.8-.3-2.4l-1.3-1.2 1.7-.3 2 2.3a1.2 1.2 0 1 0 1.8-1.5l-2.5-3a3 3 0 0 0-2.3-1h-.8z" />
      </svg>
    ) : (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="4.2" r="2.2" />
        <path d="M10.5 7.8a2 2 0 0 0-1.9 1.5l-1.5 5.2a1.1 1.1 0 0 0 2.1.6l1-3.3v8.4a1.2 1.2 0 1 0 2.4 0v-5h.4v5a1.2 1.2 0 1 0 2.4 0v-8.4l1 3.3a1.1 1.1 0 0 0 2.1-.6l-1.5-5.2a2 2 0 0 0-1.9-1.5h-4.6z" />
      </svg>
    );

  // Ghostly thin-fingered reaching hand silhouette (replaces chunky cartoon palm)
  const renderHorrorHandIcon = (className: string, active: boolean) => (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill={active ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={active ? 0.6 : 1.35}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 11.2V6.8a1.2 1.2 0 0 0-2.4 0v3.4M15.6 10.2V4.5a1.2 1.2 0 0 0-2.4 0v5.7M13.2 10.2V3.8a1.2 1.2 0 0 0-2.4 0v6.6M10.8 10.4V5.6a1.2 1.2 0 0 0-2.4 0v7.8l-1.6-2a1.25 1.25 0 0 0-2 1.5l3.6 5.4A4.6 4.6 0 0 0 12.2 20.5h1.9a4.4 4.4 0 0 0 4.4-4.4v-4.9z" />
    </svg>
  );

  const renderSparkle = (className: string) => (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 2.5C12.7 8.1 15.9 11.3 21.5 12C15.9 12.7 12.7 15.9 12 21.5C11.3 15.9 8.1 12.7 2.5 12C8.1 11.3 11.3 8.1 12 2.5Z" />
    </svg>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between select-none">
      {/* Cinematic hit-flash on impact */}
      {hud.hitFlash > 0.02 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40"
          style={{
            background: `radial-gradient(circle at center, rgba(160,18,22,${(hud.hitFlash * 0.72).toFixed(
              2
            )}) 0%, rgba(110,8,12,${(hud.hitFlash * 0.94).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Cinematic blinking eyelid shutters during Wake / Caught / Die animations */}
      {hud.eyelidClose > 0.01 && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between">
          <div
            className="w-full bg-[#030304]"
            style={{
              height: `${Math.min(52, hud.eyelidClose * 52).toFixed(1)}%`,
              boxShadow: '0 14px 28px rgba(0,0,0,0.9)',
            }}
          />
          <div
            className="w-full bg-[#030304]"
            style={{
              height: `${Math.min(52, hud.eyelidClose * 52).toFixed(1)}%`,
              boxShadow: '0 -14px 28px rgba(0,0,0,0.9)',
            }}
          />
        </div>
      )}

      {/* Subtle cinema lens vignette framing the warm golden flashlight beam */}
      {!inCutscene && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0,0,0,0) 54%, rgba(5,4,3,0.48) 100%)',
          }}
        />
      )}

      {/* Peripheral crimson dread vignette when Granny is closing in */}
      {!inCutscene && dangerLevel > 0.12 && (
        <div
          className={`pointer-events-none absolute inset-0 ${
            hud.entityMode === 'chase' || hud.entityMode === 'telegraph' ? 'animate-danger' : ''
          }`}
          style={{
            background: `radial-gradient(circle at center, rgba(0,0,0,0) 44%, rgba(130,18,22,${(
              dangerLevel * 0.68
            ).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Clean Hiding Peripheral Vignette */}
      {!inCutscene && hud.hiding && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col justify-between transition-opacity duration-300"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0,0,0,0) 36%, rgba(4,3,3,0.72) 100%)',
          }}
        >
          <div className="h-[10%] w-full bg-gradient-to-b from-[#040303]/80 to-transparent" />
          <div className="h-[10%] w-full bg-gradient-to-t from-[#040303]/80 to-transparent" />
        </div>
      )}

      {/* Clear Center Drag-to-Look Zone */}
      {!inCutscene && showTouchControls && (
        <div
          className="pointer-events-auto absolute left-[18%] right-[16%] top-14 bottom-20 touch-none"
          aria-hidden="true"
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
          onLostPointerCapture={handleLookUp}
        />
      )}

      {/* TOP CENTER: Clean "Day 1" (exact reference typography) */}
      {!inCutscene && (
        <div className="pointer-events-none fixed left-1/2 top-3 sm:top-5 [@media(max-height:320px)]:top-2 -translate-x-1/2 z-10 text-center">
          <div
            className="font-mono-tabular text-2xl sm:text-4xl [@media(max-height:320px)]:text-lg font-bold tracking-[0.06em] text-[#eceae4] drop-shadow-[0_3px_10px_rgba(0,0,0,0.92)]"
            style={{ fontFamily: "'Courier New', 'Georgia', serif" }}
          >
            Day {hud.day}
          </div>
          {hud.hasSeenCode && (
            <div className="mt-0.5 text-[10px] font-mono-tabular tracking-widest text-[#e8cb8a] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              Code {hud.exitDoorCode}
            </div>
          )}
        </div>
      )}

      {/* TOP RIGHT: Single circular frosted Pause button (||) */}
      {!inCutscene && (
        <div className="pointer-events-auto fixed right-3 top-3 sm:right-5 sm:top-4 z-20 flex items-center gap-2">
          {showFps && (
            <div className="px-2 py-1 rounded border border-white/20 bg-black/30 text-[10px] font-mono-tabular text-white/80">
              {fps > 0 ? `${fps} FPS` : '-- FPS'}
            </div>
          )}
          <button
            type="button"
            tabIndex={-1}
            {...instantTouch(onPause)}
            aria-label="Pause game"
            className="touch-none flex h-11 w-11 sm:h-12 sm:w-12 [@media(max-height:320px)]:h-9 [@media(max-height:320px)]:w-9 items-center justify-center rounded-full border-2 border-white/45 bg-white/10 backdrop-blur-[2px] text-[#f0eee9] shadow-[0_2px_12px_rgba(0,0,0,0.5)] hover:bg-white/20 active:scale-90 transition-transform"
          >
            <Pause className="h-5 w-5 sm:h-6 sm:w-6 fill-current" />
          </button>
        </div>
      )}

      {/* UPPER LEFT: Large circular frosted Crouch button (kneeling silhouette) */}
      {!inCutscene && (
        <div className="pointer-events-auto fixed left-3 top-[30%] sm:left-5 sm:top-[30%] [@media(max-height:320px)]:top-[20%] z-20">
          <button
            type="button"
            tabIndex={-1}
            {...instantTouch(onToggleCrouch)}
            aria-label={hud.crouching ? 'Stand up' : 'Crouch down'}
            aria-pressed={hud.crouching}
            className={`touch-none flex h-16 w-16 sm:h-[78px] sm:w-[78px] [@media(max-height:320px)]:h-12 [@media(max-height:320px)]:w-12 items-center justify-center rounded-full border-2 backdrop-blur-[2px] shadow-[0_2px_14px_rgba(0,0,0,0.5)] transition-transform active:scale-90 ${
              hud.crouching
                ? 'border-white/85 bg-white/25 text-white'
                : 'border-white/45 bg-white/10 text-[#f0eee9]/90 hover:bg-white/18'
            }`}
          >
            {hud.hiding ? (
              <EyeOff className="h-8 w-8 sm:h-9 sm:w-9 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]" />
            ) : (
              renderStanceIcon(
                true,
                'h-9 w-9 sm:h-11 sm:w-11 [@media(max-height:320px)]:h-6 [@media(max-height:320px)]:w-6 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]'
              )
            )}
          </button>
        </div>
      )}

      {/* Transient quiet status toast */}
      {!inCutscene && hud.statusMessage && (
        <div className="pointer-events-none fixed top-14 sm:top-[68px] [@media(max-height:320px)]:top-10 left-1/2 z-10 -translate-x-1/2 bg-black/62 border border-white/20 px-3.5 py-1 text-center max-w-[82vw] rounded">
          <p className="text-xs tracking-wide text-[#f2ead9]">{hud.statusMessage}</p>
        </div>
      )}

      {/* Subtle Center Aim Dot */}
      {!inCutscene && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <div
            className={`flex items-center justify-center transition-all duration-150 ${
              hud.prompt
                ? 'h-4 w-4 rounded-full border border-[#f5f2eb]/75 bg-black/10'
                : 'h-1.5 w-1.5 rounded-full bg-[#f0ede6]/48'
            }`}
          >
            {hud.prompt && <div className="h-1 w-1 rounded-full bg-[#f5f2eb]" />}
          </div>
        </div>
      )}

      {/* Minimalist contextual prompt ONLY for hiding / getting out / escaping bear trap */}
      {!inCutscene &&
        hud.prompt &&
        (hud.prompt.kind === 'hide' ||
          hud.prompt.kind === 'unhide' ||
          (hud.prompt.kind === 'trap' && hud.trapped)) && (
          <div className="pointer-events-none fixed left-1/2 top-[56%] z-10 -translate-x-1/2 px-2.5 py-0.5 text-center">
            <span className="text-[11px] sm:text-xs font-medium tracking-[0.16em] uppercase text-[#f5f0e6]/92 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap">
              {hud.prompt.kind === 'hide'
                ? 'Hide'
                : hud.prompt.kind === 'unhide'
                ? 'Get Out'
                : 'Pull Free'}
            </span>
          </div>
        )}

      {/* BOTTOM LEFT: Frosted circular virtual movement thumbstick with 4 directional chevrons */}
      {!inCutscene && showTouchControls && (
        <div className="pointer-events-auto fixed left-3 bottom-4 sm:left-5 sm:bottom-6 [@media(max-height:320px)]:bottom-3 z-20">
          <div
            data-testid="touch-joystick"
            className={`relative flex h-24 w-24 sm:h-[112px] sm:w-[112px] [@media(max-height:320px)]:h-16 [@media(max-height:320px)]:w-16 items-center justify-center rounded-full border-2 border-white/45 bg-white/10 backdrop-blur-[2px] shadow-[0_2px_16px_rgba(0,0,0,0.45)] touch-none transition-opacity ${
              hud.hiding ? 'pointer-events-none opacity-35' : 'opacity-100'
            }`}
            onPointerDown={hud.hiding ? undefined : handleStickDown}
            onPointerMove={hud.hiding ? undefined : handleStickMove}
            onPointerUp={handleStickUp}
            onPointerCancel={handleStickUp}
            onLostPointerCapture={handleStickUp}
            aria-label="Movement joystick"
          >
            {/* Subtle 4-way directional chevrons matching exact reference thumbstick */}
            <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full text-white/65" fill="currentColor" aria-hidden="true">
              <polygon points="50,6 45,15 55,15" />
              <polygon points="50,94 45,85 55,85" />
              <polygon points="6,50 15,45 15,55" />
              <polygon points="94,50 85,45 85,55" />
            </svg>
            <div
              className="h-10 w-10 sm:h-12 sm:w-12 [@media(max-height:320px)]:h-7 [@media(max-height:320px)]:w-7 rounded-full border border-white/55 bg-white/22 shadow-[0_1px_8px_rgba(0,0,0,0.45)]"
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            />
          </div>
        </div>
      )}

      {/* BOTTOM CENTER: Frosted rounded-rectangle "↓ DROP" button along lower edge */}
      {!inCutscene && !hud.hiding && !hud.trapped && (
        <div className="pointer-events-auto fixed left-1/2 bottom-4 sm:bottom-5 [@media(max-height:320px)]:bottom-2.5 -translate-x-1/2 z-20 flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            disabled={!hud.heldItem}
            {...(hud.heldItem ? instantTouch(onDrop) : {})}
            aria-label={hud.heldItem ? `Drop ${hud.heldItem.name}` : 'Drop item'}
            data-testid="drop-action-btn"
            className={`touch-none flex items-center gap-2 min-h-[42px] sm:min-h-[46px] [@media(max-height:320px)]:min-h-[34px] px-5 sm:px-6 rounded-lg border-2 backdrop-blur-[2px] shadow-[0_2px_14px_rgba(0,0,0,0.5)] transition-all ${
              hud.heldItem
                ? 'border-white/55 bg-white/15 text-[#f4f1ec] hover:bg-white/25 active:scale-95'
                : 'border-white/30 bg-white/8 text-[#f0ede8]/55 cursor-default'
            }`}
          >
            <ArrowDownToLine className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="text-sm sm:text-base font-semibold tracking-[0.1em] uppercase whitespace-nowrap">
              Drop
            </span>
          </button>
          {heldIsUtility && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="use-utility-btn"
              {...instantTouch(onUseUtility)}
              aria-label={
                hud.heldItem?.id === 'gun'
                  ? `Shoot ${hud.heldItem.name} (${hud.gunAmmo} of 6 rounds)`
                  : `Use ${hud.heldItem?.name ?? 'item'}`
              }
              className="touch-none flex items-center gap-1.5 min-h-[42px] sm:min-h-[46px] [@media(max-height:320px)]:min-h-[34px] px-3.5 rounded-lg border-2 border-[#e8cb8a]/65 bg-black/38 text-[#f2e2b8] hover:bg-black/52 active:scale-95"
            >
              {hud.heldItem?.id === 'gun' ? (
                <Crosshair className="h-4 w-4" />
              ) : (
                <Flame className="h-4 w-4" />
              )}
              <span className="text-xs sm:text-sm font-semibold tracking-[0.08em] uppercase">
                {hud.heldItem?.id === 'gun' ? `Shoot ${hud.gunAmmo}/6` : 'Use'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* BOTTOM RIGHT: Circular Hand Interact button — dimmed gray when idle, lit up bright when target in reach */}
      {!inCutscene && (
        <div className="pointer-events-auto fixed right-3 bottom-4 sm:right-5 sm:bottom-6 [@media(max-height:320px)]:bottom-3 z-20">
          <button
            type="button"
            tabIndex={-1}
            data-testid="hand-interact-btn"
            {...instantTouch(onInteract)}
            aria-label={
              hud.prompt && (hud.prompt.kind === 'hide' || hud.prompt.kind === 'unhide')
                ? hud.prompt.kind === 'hide'
                  ? 'Hide'
                  : 'Get Out'
                : 'Interact'
            }
            className={`touch-none relative flex h-[74px] w-[74px] sm:h-[88px] sm:w-[88px] [@media(max-height:320px)]:h-14 [@media(max-height:320px)]:w-14 items-center justify-center rounded-full border-2 backdrop-blur-[2px] transition-all duration-150 active:scale-90 ${
              hud.prompt
                ? 'border-[#fff7e2] bg-[#fff5dc]/30 text-[#fffdf7] shadow-[0_0_24px_rgba(255,232,175,0.48),0_2px_16px_rgba(0,0,0,0.55)]'
                : 'border-[#6f7278]/40 bg-[#1a1b1f]/65 text-[#7a7c82]/45 shadow-[0_2px_12px_rgba(0,0,0,0.45)]'
            }`}
          >
            {renderHorrorHandIcon(
              'h-9 w-9 sm:h-11 sm:w-11 [@media(max-height:320px)]:h-7 [@media(max-height:320px)]:w-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)] -rotate-12',
              Boolean(hud.prompt)
            )}
            {/* Sparkle glint lights up only when an interactable target is in reach */}
            {renderSparkle(
              `pointer-events-none absolute -bottom-1.5 -right-1.5 h-6 w-6 sm:h-7 sm:w-7 drop-shadow-[0_1px_5px_rgba(0,0,0,0.85)] transition-opacity duration-150 ${
                hud.prompt ? 'text-[#fff7df] opacity-100' : 'text-[#6e7076] opacity-20'
              }`
            )}
          </button>
        </div>
      )}
    </div>
  );
};

