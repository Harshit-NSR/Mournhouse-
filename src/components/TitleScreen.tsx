import React, { useState } from 'react';
import { FolderSync, Maximize2, Minimize2, SlidersHorizontal, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import { DriveImportModal } from './DriveImportModal';
import { ApkExportModal } from './ApkExportModal';
import titleBg from '../assets/images/title_mansion_exterior_1797855363620.jpg';
import {
  DIFFICULTY_PRESETS,
  DifficultyPreset,
  GameSettings,
  GRAPHICS_PRESETS,
  GraphicsQuality,
  formatTimeClock,
} from '../game/types';

interface TitleScreenProps {
  settings: GameSettings;
  bestTimeSeconds: number | null;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onChangeSettings: (next: GameSettings) => void;
  onStart: () => void;
  onPreviewSound: () => void;
}

const PRESET_LIST: Array<{ id: Exclude<DifficultyPreset, 'custom'>; label: string }> = [
  { id: 'ghost', label: 'Ghost' },
  { id: 'easy', label: 'Easy' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Hard' },
  { id: 'nightmare', label: 'Nightmare' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  settings,
  bestTimeSeconds,
  isFullscreen,
  onToggleFullscreen,
  onChangeSettings,
  onStart,
  onPreviewSound,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  const [apkOpen, setApkOpen] = useState(false);

  const applyPreset = (preset: Exclude<DifficultyPreset, 'custom'>) => {
    const base = DIFFICULTY_PRESETS[preset];
    onChangeSettings({
      ...settings,
      ...base,
    });
  };

  const patchCustom = (partial: Partial<GameSettings>) => {
    onChangeSettings({
      ...settings,
      ...partial,
      preset: partial.preset ?? 'custom',
    });
  };

  const summaryLine = settings.entityEnabled
    ? `${settings.maxDays >= 99 ? 'Endless days' : `${settings.maxDays} ${settings.maxDays === 1 ? 'day' : 'days'}`} · ${settings.darkness === 'pitch' ? 'Pitch dark' : settings.darkness === 'bright' ? 'Lit halls' : 'Moody'} · ${GRAPHICS_PRESETS[settings.graphicsQuality].label} 3D`
    : `Entity off · Explore freely · ${GRAPHICS_PRESETS[settings.graphicsQuality].label} 3D`;

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto overflow-x-hidden bg-[#07080a]">
      {/* Key-art backdrop: stormy moonlit Victorian mansion exterior */}
      <img
        src={titleBg}
        alt="Stormy moonlit exterior of Mourn House mansion"
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[#070a0f]/90 via-[#070a0f]/58 to-[#070a0f]/24" />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-t from-[#06080b]/92 via-transparent to-[#06080b]/42" />

      {/* Top right utility bar */}
      <div className="relative z-10 flex items-center justify-end px-4 py-3 sm:p-6 [@media(max-height:460px)]:px-4 [@media(max-height:460px)]:py-2 gap-2">
        {bestTimeSeconds !== null && (
          <span className="text-xs text-[#c9bfae]/85 font-mono-tabular whitespace-nowrap shrink-0 mr-1">
            Best {formatTimeClock(bestTimeSeconds)}
          </span>
        )}
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          className="flex h-10 w-10 [@media(max-height:460px)]:h-8 [@media(max-height:460px)]:w-8 items-center justify-center border border-[#c9bfae]/25 bg-[#0d0f14]/82 text-[#e7e2d9] transition-colors hover:border-[#b8914f] hover:text-[#b8914f]"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => {
            onPreviewSound();
            onChangeSettings({ ...settings, muted: !settings.muted });
          }}
          aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-10 w-10 [@media(max-height:460px)]:h-8 [@media(max-height:460px)]:w-8 items-center justify-center border border-[#c9bfae]/25 bg-[#0d0f14]/82 text-[#e7e2d9] transition-colors hover:border-[#b8914f] hover:text-[#b8914f]"
        >
          {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Main Content: stacks cleanly on desktop, switches to ultra-compact 2-column row in short mobile landscape */}
      <main className="relative z-10 flex flex-1 items-center px-5 sm:px-14 lg:px-20 py-2 [@media(max-height:460px)]:px-5 [@media(max-height:460px)]:py-1">
        <div className="w-full max-w-4xl flex flex-col gap-6 [@media(max-height:460px)]:flex-row [@media(max-height:460px)]:items-center [@media(max-height:460px)]:justify-between [@media(max-height:460px)]:gap-5">
          {/* Left: Gothic MOURN HOUSE lockup */}
          <div className="space-y-2.5 max-w-lg [@media(max-height:460px)]:max-w-[44%] [@media(max-height:460px)]:space-y-1">
            <svg
              viewBox="0 0 420 132"
              className="w-full max-w-[400px] [@media(max-height:460px)]:max-w-[210px] [@media(max-height:280px)]:max-w-[165px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
              role="img"
              aria-label="Mourn House"
            >
              <defs>
                <linearGradient id="mhSteel" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#efe8db" />
                  <stop offset="68%" stopColor="#bfb5a3" />
                  <stop offset="100%" stopColor="#7a4c3f" />
                </linearGradient>
              </defs>
              <text
                x="0"
                y="56"
                fill="url(#mhSteel)"
                style={{
                  fontFamily: 'Cinzel, Georgia, serif',
                  fontSize: '62px',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                }}
              >
                MOURN
              </text>
              <text
                x="0"
                y="112"
                fill="url(#mhSteel)"
                style={{
                  fontFamily: 'Cinzel, Georgia, serif',
                  fontSize: '62px',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                }}
              >
                HOUSE
              </text>
              <line x1="2" y1="126" x2="318" y2="126" stroke="#b8914f" strokeOpacity="0.6" strokeWidth="1.2" />
            </svg>
            <p className="text-[11px] sm:text-xs tracking-[0.26em] uppercase text-[#d8cfbf]/88 [@media(max-height:280px)]:hidden">
              Sins of the past never sleep
            </p>
            <p className="text-xs sm:text-sm [@media(max-height:460px)]:hidden text-[#c9bfae]/76 max-w-md leading-relaxed">
              Four haunted floors. Hidden passages, falling traps, and she listens to every step.
            </p>
          </div>

          {/* Right / Lower: Difficulty Presets + Play & Custom Settings */}
          <div className="space-y-4 max-w-lg [@media(max-height:460px)]:space-y-2 [@media(max-height:460px)]:max-w-[54%]">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Difficulty preset">
                {PRESET_LIST.map((p) => {
                  const active = settings.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className={`min-h-[38px] [@media(max-height:460px)]:min-h-[30px] px-3 [@media(max-height:460px)]:px-2.5 text-xs [@media(max-height:460px)]:text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 border ${
                        active
                          ? 'border-[#b8914f] bg-[#b8914f]/22 text-[#f3ebd9]'
                          : 'border-[#c9bfae]/20 bg-[#0d0f14]/65 text-[#c9bfae]/80 hover:border-[#c9bfae]/45 hover:text-[#e7e2d9]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
                {settings.preset === 'custom' && (
                  <span className="min-h-[38px] [@media(max-height:460px)]:min-h-[30px] inline-flex items-center px-3 text-xs font-medium border border-[#b8914f] bg-[#b8914f]/22 text-[#f3ebd9] whitespace-nowrap shrink-0">
                    Custom
                  </span>
                )}
              </div>
              <p className="text-xs [@media(max-height:460px)]:text-[11px] [@media(max-height:240px)]:hidden text-[#c9bfae]/72">
                {summaryLine}
              </p>
            </div>

            {/* Primary Actions — always visible even on 190px-tall landscape mobile preview! */}
            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="min-h-[46px] [@media(max-height:460px)]:min-h-[36px] px-8 [@media(max-height:460px)]:px-6 bg-[#b8914f] text-[#090a0c] font-semibold text-sm [@media(max-height:460px)]:text-xs tracking-wide transition-colors hover:bg-[#cca35d] active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                Play
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-expanded={settingsOpen}
                className="min-h-[46px] [@media(max-height:460px)]:min-h-[36px] inline-flex items-center gap-2 px-4 [@media(max-height:460px)]:px-3.5 border border-[#c9bfae]/30 bg-[#0d0f14]/80 text-[#e7e2d9] text-sm [@media(max-height:460px)]:text-xs font-medium transition-colors hover:border-[#b8914f] hover:text-[#f3ebd9] whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Custom Settings</span>
              </button>
              <button
                type="button"
                onClick={() => setDriveOpen(true)}
                aria-expanded={driveOpen}
                className="min-h-[46px] [@media(max-height:460px)]:min-h-[36px] inline-flex items-center gap-2 px-4 [@media(max-height:460px)]:px-3.5 border border-[#b8914f]/45 bg-[#0d0f14]/80 text-[#f3ebd9] text-sm [@media(max-height:460px)]:text-xs font-medium transition-colors hover:border-[#b8914f] hover:bg-[#b8914f]/15 whitespace-nowrap shrink-0"
              >
                <FolderSync className="h-3.5 w-3.5 text-[#b8914f]" />
                <span>Drive Assets</span>
              </button>
              <button
                type="button"
                onClick={() => setApkOpen(true)}
                aria-expanded={apkOpen}
                className="min-h-[46px] [@media(max-height:460px)]:min-h-[36px] inline-flex items-center gap-2 px-4 [@media(max-height:460px)]:px-3.5 border border-emerald-500/50 bg-[#0d0f14]/80 text-emerald-200 text-sm [@media(max-height:460px)]:text-xs font-medium transition-colors hover:border-emerald-400 hover:bg-emerald-950/20 whitespace-nowrap shrink-0"
              >
                <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
                <span>Get APK / PWA</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom borderless control hint line (hidden on cramped mobile heights) */}
      <footer className="relative z-10 px-6 sm:px-14 lg:px-20 pb-5 pt-1 [@media(max-height:460px)]:hidden">
        <p className="text-xs text-[#c9bfae]/60">
          WASD Move · Mouse or Arrows Look · E Interact · C Crouch · Q Drop · F Flashlight · Esc Pause
        </p>
      </footer>

      {/* Custom Difficulty & Android Performance Drawer */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040507]/88 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-settings-title"
        >
          <div className="flex max-h-[94vh] w-full max-w-xl flex-col border border-[#c9bfae]/20 bg-[#101216] text-[#e7e2d9]">
            <div className="flex items-center justify-between border-b border-[#c9bfae]/12 px-4 py-2.5 sm:px-6 sm:py-4 shrink-0">
              <h2 id="custom-settings-title" className="font-display text-base sm:text-lg font-bold tracking-[0.12em]">
                Difficulty & Settings
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
                className="flex h-9 w-9 items-center justify-center border border-[#c9bfae]/20 text-[#c9bfae] hover:border-[#b8914f] hover:text-[#e7e2d9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-5 space-y-4 sm:space-y-5">
              {/* Entity Presence */}
              <div className="flex items-center justify-between gap-4 border-b border-[#c9bfae]/10 pb-3">
                <div>
                  <div className="text-sm font-medium text-[#e7e2d9]">Supernatural Entity</div>
                  <div className="text-xs text-[#c9bfae]/65">Turn off for Ghost mode exploration</div>
                </div>
                <button
                  type="button"
                  onClick={() => patchCustom({ entityEnabled: !settings.entityEnabled })}
                  className={`min-h-[38px] min-w-[72px] px-3 text-xs font-medium border transition-colors ${
                    settings.entityEnabled
                      ? 'border-[#b8914f] bg-[#b8914f]/20 text-[#f3ebd9]'
                      : 'border-[#c9bfae]/20 bg-[#181b21] text-[#c9bfae]/75'
                  }`}
                >
                  {settings.entityEnabled ? 'Active' : 'Off'}
                </button>
              </div>

              {/* Entity Speed & Hearing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs sm:text-sm">
                    <label htmlFor="speed-slider" className="font-medium">Entity Speed</label>
                    <span className="font-mono-tabular text-xs text-[#b8914f]">
                      {settings.entitySpeed.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    id="speed-slider"
                    type="range"
                    min={0.65}
                    max={1.45}
                    step={0.05}
                    value={settings.entitySpeed}
                    disabled={!settings.entityEnabled}
                    onChange={(e) => patchCustom({ entitySpeed: Number(e.target.value) })}
                    className="w-full accent-[#b8914f] disabled:opacity-40"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs sm:text-sm">
                    <label htmlFor="hearing-slider" className="font-medium">Hearing Sensitivity</label>
                    <span className="font-mono-tabular text-xs text-[#b8914f]">
                      {Math.round(settings.hearingMultiplier * 100)}%
                    </span>
                  </div>
                  <input
                    id="hearing-slider"
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.05}
                    value={settings.hearingMultiplier}
                    disabled={!settings.entityEnabled}
                    onChange={(e) => patchCustom({ hearingMultiplier: Number(e.target.value) })}
                    className="w-full accent-[#b8914f] disabled:opacity-40"
                  />
                </div>
              </div>

              {/* Days Allowed */}
              <div className="space-y-1.5">
                <div className="text-xs sm:text-sm font-medium">Days Allowed</div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { value: 1, label: '1 Day' },
                    { value: 3, label: '3 Days' },
                    { value: 5, label: '5 Days' },
                    { value: 99, label: 'Endless' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => patchCustom({ maxDays: opt.value })}
                      className={`min-h-[36px] text-xs font-medium border transition-colors ${
                        settings.maxDays === opt.value
                          ? 'border-[#b8914f] bg-[#b8914f]/20 text-[#f3ebd9]'
                          : 'border-[#c9bfae]/20 bg-[#15181e] text-[#c9bfae]/80 hover:border-[#c9bfae]/45'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mansion Darkness */}
              <div className="space-y-1.5">
                <div className="text-xs sm:text-sm font-medium">Lighting & Darkness</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { value: 'bright', label: 'Bright' },
                    { value: 'moody', label: 'Moody' },
                    { value: 'pitch', label: 'Pitch Black' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => patchCustom({ darkness: opt.value })}
                      className={`min-h-[36px] text-xs font-medium border transition-colors ${
                        settings.darkness === opt.value
                          ? 'border-[#b8914f] bg-[#b8914f]/20 text-[#f3ebd9]'
                          : 'border-[#c9bfae]/20 bg-[#15181e] text-[#c9bfae]/80 hover:border-[#c9bfae]/45'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles row: Creaking floors + Battery drain */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => patchCustom({ creakingFloors: !settings.creakingFloors })}
                  className={`min-h-[38px] flex items-center justify-between px-3 text-xs font-medium border transition-colors ${
                    settings.creakingFloors
                      ? 'border-[#b8914f] bg-[#b8914f]/15 text-[#f3ebd9]'
                      : 'border-[#c9bfae]/20 bg-[#15181e] text-[#c9bfae]/75'
                  }`}
                >
                  <span>Creaking Floors</span>
                  <span>{settings.creakingFloors ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => patchCustom({ batteryDrain: !settings.batteryDrain })}
                  className={`min-h-[38px] flex items-center justify-between px-3 text-xs font-medium border transition-colors ${
                    settings.batteryDrain
                      ? 'border-[#b8914f] bg-[#b8914f]/15 text-[#f3ebd9]'
                      : 'border-[#c9bfae]/20 bg-[#15181e] text-[#c9bfae]/75'
                  }`}
                >
                  <span>Battery Drain</span>
                  <span>{settings.batteryDrain ? 'On' : 'Off'}</span>
                </button>
              </div>

              {/* Low-End Android Graphics Quality */}
              <div className="space-y-2 border-t border-[#c9bfae]/10 pt-3">
                <div className="text-xs sm:text-sm font-medium">Graphics Quality</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, graphicsQuality: q })}
                      className={`min-h-[40px] flex flex-col items-center justify-center px-2 text-xs border transition-colors ${
                        settings.graphicsQuality === q
                          ? 'border-[#b8914f] bg-[#b8914f]/20 text-[#f3ebd9]'
                          : 'border-[#c9bfae]/20 bg-[#15181e] text-[#c9bfae]/80 hover:border-[#c9bfae]/45'
                      }`}
                    >
                      <span className="font-medium">{GRAPHICS_PRESETS[q].label}</span>
                      <span className="text-[10px] font-mono-tabular text-[#c9bfae]/65">
                        {GRAPHICS_PRESETS[q].shadows ? 'Shadows' : `${Math.round(GRAPHICS_PRESETS[q].dprCap * 100)}% scale`}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3 pt-0.5">
                  <p className="text-[11px] text-[#c9bfae]/65">
                    {GRAPHICS_PRESETS[settings.graphicsQuality].hint}
                  </p>
                  <button
                    type="button"
                    onClick={() => onChangeSettings({ ...settings, showFps: !settings.showFps })}
                    className={`min-h-[32px] shrink-0 px-3 text-[11px] font-medium border transition-colors ${
                      settings.showFps
                        ? 'border-[#b8914f] bg-[#b8914f]/15 text-[#f3ebd9]'
                        : 'border-[#c9bfae]/20 bg-[#15181e] text-[#c9bfae]/70'
                    }`}
                  >
                    FPS {settings.showFps ? 'On' : 'Off'}
                  </button>
                </div>
              </div>

              {/* Touch Controls Mode */}
              <div className="space-y-1.5">
                <div className="text-xs sm:text-sm font-medium">Touch Controls</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { value: 'auto', label: 'Auto' },
                    { value: 'always', label: 'Always On' },
                    { value: 'off', label: 'Off' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, touchControlsMode: opt.value })}
                      className={`min-h-[36px] text-xs font-medium border transition-colors ${
                        settings.touchControlsMode === opt.value
                          ? 'border-[#b8914f] bg-[#b8914f]/20 text-[#f3ebd9]'
                          : 'border-[#c9bfae]/20 bg-[#15181e] text-[#c9bfae]/80 hover:border-[#c9bfae]/45'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Master Volume & Sensitivity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="vol-slider" className="font-medium">Sound Volume</label>
                    <span className="font-mono-tabular text-[#b8914f]">
                      {settings.muted ? 'Muted' : `${Math.round(settings.masterVolume * 100)}%`}
                    </span>
                  </div>
                  <input
                    id="vol-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.masterVolume}
                    onChange={(e) => {
                      onPreviewSound();
                      onChangeSettings({ ...settings, muted: false, masterVolume: Number(e.target.value) });
                    }}
                    className="w-full accent-[#b8914f]"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="sens-slider" className="font-medium">Look Sensitivity</label>
                    <span className="font-mono-tabular text-[#b8914f]">
                      {settings.lookSensitivity.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    id="sens-slider"
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    value={settings.lookSensitivity}
                    onChange={(e) => onChangeSettings({ ...settings, lookSensitivity: Number(e.target.value) })}
                    className="w-full accent-[#b8914f]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-[#c9bfae]/12 px-4 py-2.5 sm:px-6 sm:py-4 shrink-0">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="min-h-[38px] px-4 border border-[#c9bfae]/25 text-xs font-medium text-[#e7e2d9] hover:border-[#b8914f]"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onStart();
                }}
                className="min-h-[38px] px-5 bg-[#b8914f] text-[#090a0c] text-xs font-semibold hover:bg-[#cca35d]"
              >
                Play Now
              </button>
            </div>
          </div>
        </div>
      )}

      <DriveImportModal open={driveOpen} onClose={() => setDriveOpen(false)} />
      <ApkExportModal open={apkOpen} onClose={() => setApkOpen(false)} />
    </div>
  );
};
