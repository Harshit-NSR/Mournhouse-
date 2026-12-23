import React from 'react';
import titleBg from '../assets/images/title_mansion_exterior_1797855363620.jpg';

interface LoadingScreenProps {
  progress: number; // 0..100
  stageLabel: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ progress, stageLabel }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end overflow-y-auto bg-[#07080a] p-4 sm:p-10 [@media(max-height:460px)]:justify-center [@media(max-height:460px)]:py-3"
      role="status"
      aria-live="polite"
    >
      <img
        src={titleBg}
        alt="Stormy moonlit exterior of Mourn House"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07080a] via-[#07080a]/75 to-[#07080a]/50" />

      <div className="relative z-10 w-full max-w-xl space-y-4 [@media(max-height:460px)]:space-y-2.5">
        <div className="space-y-1.5 [@media(max-height:460px)]:space-y-1">
          <h1 className="font-display text-3xl sm:text-5xl [@media(max-height:460px)]:text-2xl font-bold tracking-[0.22em] text-[#e7e2d9]">
            MOURN HOUSE
          </h1>
          <p className="text-sm [@media(max-height:320px)]:hidden text-[#c9bfae]/80 max-w-md">
            Keep quiet. Search every room for tools and keys. Do not let her hear you.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#c9bfae]">
            <span>{stageLabel}</span>
            <span className="font-mono-tabular">{clamped}%</span>
          </div>
          <div className="h-[3px] w-full overflow-hidden bg-[#1e2128]">
            <div
              className="h-full bg-[#b8914f] transition-transform duration-150 ease-out origin-left"
              style={{ transform: `scaleX(${clamped / 100})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
