import React from 'react';
import { HudSnapshot, formatTimeClock } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  bestTimeSeconds: number | null;
  onResume: () => void;
  onNextDay: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  bestTimeSeconds,
  onResume,
  onNextDay,
  onRestart,
  onTitle,
}) => {
  if (hud.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#06070a]/84 p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
      >
        <div className="w-full max-w-sm [@media(max-height:420px)]:max-w-lg max-h-[94vh] overflow-y-auto border border-[#c9bfae]/22 bg-[#101216] p-5 [@media(max-height:420px)]:p-4 space-y-4 [@media(max-height:420px)]:space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <div className="space-y-0.5">
              <h2 id="pause-title" className="font-display text-xl sm:text-2xl font-bold tracking-[0.16em] text-[#e7e2d9]">
                Paused
              </h2>
              <p className="text-xs text-[#c9bfae]/75">
                {hud.floor === 3 ? 'Attic Loft' : hud.floor === 2 ? 'Upper Floor' : hud.floor === 1 ? 'Ground Floor' : 'Basement'} · {hud.roomName}
              </p>
            </div>
            <div className="text-right font-mono-tabular text-xs text-[#c9bfae]/80">
              <div>{hud.maxDays >= 99 ? `Day ${hud.day}` : `Day ${hud.day}/${hud.maxDays}`}</div>
              <div>{formatTimeClock(hud.elapsedSeconds)}</div>
            </div>
          </div>

          <div className="flex flex-col [@media(max-height:420px)]:flex-row gap-2">
            <button
              type="button"
              onClick={onResume}
              className="min-h-[42px] [@media(max-height:420px)]:min-h-[38px] flex-1 bg-[#b8914f] text-[#090a0c] text-sm font-semibold hover:bg-[#cca35d]"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[40px] [@media(max-height:420px)]:min-h-[38px] flex-1 border border-[#c9bfae]/25 text-sm text-[#e7e2d9] hover:border-[#b8914f]"
            >
              Restart
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="min-h-[40px] [@media(max-height:420px)]:min-h-[38px] flex-1 border border-[#c9bfae]/15 text-sm text-[#c9bfae] hover:text-[#e7e2d9] hover:border-[#c9bfae]/35"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'caught') {
    const isNextFinal = hud.day + 1 >= hud.maxDays && hud.maxDays < 99;
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#080405]/92 p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="caught-title"
      >
        <div className="w-full max-w-md [@media(max-height:440px)]:max-w-xl max-h-[94vh] overflow-y-auto border border-[#8f2429]/55 bg-[#0f0c0d] flex flex-col [@media(max-height:440px)]:flex-row overflow-hidden">
          <div className="relative h-44 [@media(max-height:440px)]:h-auto [@media(max-height:440px)]:w-40 w-full shrink-0 overflow-hidden bg-[#060405]">
            <img
              src="/src/assets/images/caught_granny_art_1797855363865.jpg"
              alt="Granny standing in shadow"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0f0c0d] via-transparent to-[#060405]/40" />
          </div>
          <div className="p-4 sm:p-6 space-y-3 sm:space-y-4 flex-1 flex flex-col justify-center">
            <div className="space-y-1">
              <h2 id="caught-title" className="font-display text-xl sm:text-2xl font-bold tracking-[0.14em] text-[#e7e2d9]">
                Day {hud.day} Ended
              </h2>
              <p className="text-xs sm:text-sm text-[#c9bfae]/80">{hud.caughtReason}</p>
              <p className="text-xs text-[#b8914f]">
                {isNextFinal
                  ? 'Tomorrow is your final day. Your unlocked doors remain open.'
                  : 'Your unlocked locks stay open. Wake up and keep searching.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onNextDay}
              className="min-h-[42px] w-full bg-[#b8914f] text-[#090a0c] text-sm font-semibold hover:bg-[#cca35d]"
            >
              Wake Up — Day {hud.day + 1}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'gameover') {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#060304]/95 p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gameover-title"
      >
        <div className="w-full max-w-md [@media(max-height:440px)]:max-w-xl max-h-[94vh] overflow-y-auto border border-[#8f2429]/65 bg-[#0e0a0b] flex flex-col [@media(max-height:440px)]:flex-row overflow-hidden">
          <div className="relative h-48 [@media(max-height:440px)]:h-auto [@media(max-height:440px)]:w-40 w-full shrink-0 overflow-hidden bg-[#060304]">
            <img
              src="/src/assets/images/caught_granny_art_1797855363865.jpg"
              alt="Granny"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0e0a0b] via-[#0e0a0b]/35 to-transparent" />
          </div>
          <div className="p-4 sm:p-6 space-y-3 sm:space-y-4 flex-1 flex flex-col justify-center">
            <div className="space-y-1">
              <h2 id="gameover-title" className="font-display text-2xl sm:text-3xl font-bold tracking-[0.14em] text-[#e7e2d9]">
                Trapped Forever
              </h2>
              <p className="text-xs sm:text-sm text-[#c9bfae]/80">{hud.caughtReason}</p>
            </div>

            <div className="grid grid-cols-3 gap-3 border-y border-[#c9bfae]/12 py-2.5 text-xs">
              <div>
                <div className="text-[#c9bfae]/65">Locks</div>
                <div className="font-mono-tabular text-sm sm:text-base font-medium text-[#e7e2d9]">{hud.locksOpenedCount}/5</div>
              </div>
              <div>
                <div className="text-[#c9bfae]/65">Items</div>
                <div className="font-mono-tabular text-sm sm:text-base font-medium text-[#e7e2d9]">{hud.stats.itemsFound}</div>
              </div>
              <div>
                <div className="text-[#c9bfae]/65">Time</div>
                <div className="font-mono-tabular text-sm sm:text-base font-medium text-[#e7e2d9]">{formatTimeClock(hud.elapsedSeconds)}</div>
              </div>
            </div>

            <div className="flex flex-col [@media(max-height:440px)]:flex-row gap-2">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="min-h-[42px] flex-1 bg-[#b8914f] text-[#090a0c] text-sm font-semibold hover:bg-[#cca35d]"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="min-h-[40px] flex-1 border border-[#c9bfae]/20 text-sm text-[#c9bfae] hover:text-[#e7e2d9]"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'victory') {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#080a0d]/92 p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-title"
      >
        <div className="w-full max-w-md max-h-[94vh] overflow-y-auto border border-[#b8914f]/55 bg-[#101318] p-5 sm:p-7 space-y-4">
          <div className="space-y-1">
            <h2 id="victory-title" className="font-display text-2xl sm:text-3xl font-bold tracking-[0.16em] text-[#f3ebd9]">
              Escaped
            </h2>
            <p className="text-xs sm:text-sm text-[#c9bfae]/85 leading-relaxed">
              The oak door swings open to cold dawn air. You leave Mournhouse silent behind you.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 border-y border-[#c9bfae]/15 py-3 text-xs">
            <div>
              <div className="text-[#c9bfae]/65">Escape Time</div>
              <div className="font-mono-tabular text-base font-medium text-[#e5c988]">
                {formatTimeClock(hud.elapsedSeconds)}
              </div>
            </div>
            <div>
              <div className="text-[#c9bfae]/65">Days Used</div>
              <div className="font-mono-tabular text-base font-medium text-[#e7e2d9]">{hud.day}</div>
            </div>
            <div>
              <div className="text-[#c9bfae]/65">Best</div>
              <div className="font-mono-tabular text-base font-medium text-[#e7e2d9]">
                {bestTimeSeconds !== null ? formatTimeClock(bestTimeSeconds) : formatTimeClock(hud.elapsedSeconds)}
              </div>
            </div>
          </div>

          <div className="flex flex-col [@media(max-height:420px)]:flex-row gap-2">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="min-h-[42px] flex-1 bg-[#b8914f] text-[#090a0c] text-sm font-semibold hover:bg-[#cca35d]"
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="min-h-[40px] flex-1 border border-[#c9bfae]/20 text-sm text-[#c9bfae] hover:text-[#e7e2d9]"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
