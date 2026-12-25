import React, { useEffect, useState } from 'react';
import { Delete, X } from 'lucide-react';

interface KeypadModalProps {
  hasSeenCode: boolean;
  knownCode: string;
  onSubmit: (code: string) => { ok: boolean; message: string };
  onClose: () => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const KeypadModal: React.FC<KeypadModalProps> = ({
  hasSeenCode,
  knownCode,
  onSubmit,
  onClose,
}) => {
  const [entered, setEntered] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; tone: 'idle' | 'err' | 'ok' }>({
    text: hasSeenCode ? `Found code: ${knownCode}` : 'Find the 4-digit code on a wall or safe',
    tone: 'idle',
  });

  const handleDigit = (d: string) => {
    setEntered((prev) => (prev.length >= 4 ? prev : prev + d));
    setFeedback((prev) => (prev.tone === 'err' ? { text: 'Enter 4 digits', tone: 'idle' } : prev));
  };

  const handleBackspace = () => {
    setEntered((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setEntered('');
  };

  const handleSubmit = () => {
    if (entered.length !== 4) {
      setFeedback({ text: 'Need 4 digits', tone: 'err' });
      return;
    }
    const res = onSubmit(entered);
    if (res.ok) {
      setFeedback({ text: res.message, tone: 'ok' });
    } else {
      setFeedback({ text: res.message, tone: 'err' });
      setEntered('');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.code === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.code === 'Enter') {
        e.preventDefault();
        if (entered.length === 4) {
          handleSubmit();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Exit door keypad"
    >
      <div className="relative w-full max-w-[290px] rounded-lg border-2 border-[#5a5042] bg-[#171614] p-5 shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close keypad"
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded border border-white/15 text-[#c9bfae] hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-3 flex items-center gap-2.5 pr-8">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              feedback.tone === 'ok'
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : feedback.tone === 'err'
                ? 'bg-red-500 shadow-[0_0_8px_#ef4444]'
                : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
            }`}
          />
          <h2 className="font-mono-tabular text-xs font-bold uppercase tracking-[0.2em] text-[#e7e2d9]">
            Exit Keypad
          </h2>
        </div>

        {/* 4-digit LCD readout */}
        <div className="mb-2 flex h-14 items-center justify-center gap-3 rounded border border-[#453d32] bg-[#0b0c0a] font-mono-tabular text-2xl tracking-[0.35em] text-[#f4d799]">
          {[0, 1, 2, 3].map((idx) => (
            <span key={idx} className={entered[idx] ? 'opacity-100' : 'opacity-25'}>
              {entered[idx] ?? '•'}
            </span>
          ))}
        </div>

        <p
          className={`mb-3 min-h-[16px] text-center text-[11px] tracking-wide ${
            feedback.tone === 'err'
              ? 'text-red-400'
              : feedback.tone === 'ok'
              ? 'text-emerald-400'
              : 'text-[#c9bfae]/80'
          }`}
        >
          {feedback.text}
        </p>

        <div className="grid grid-cols-3 gap-2">
          {DIGITS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-12 rounded border border-[#4a4339] bg-[#24211d] font-mono-tabular text-lg font-bold text-[#efe8da] shadow-inner hover:bg-[#312d27] active:scale-95 transition-transform"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClear}
            className="h-12 rounded border border-[#4a4339] bg-[#1f1c19] font-mono-tabular text-xs font-bold uppercase tracking-wider text-[#d4a574] hover:bg-[#2d2722] active:scale-95 transition-transform"
          >
            CLR
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 rounded border border-[#4a4339] bg-[#24211d] font-mono-tabular text-lg font-bold text-[#efe8da] shadow-inner hover:bg-[#312d27] active:scale-95 transition-transform"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="flex h-12 items-center justify-center rounded border border-[#4a4339] bg-[#1f1c19] text-[#c9bfae] hover:bg-[#2d2722] active:scale-95 transition-transform"
          >
            <Delete className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleSubmit}
          className="mt-3 h-11 w-full rounded border border-[#8e6f3f] bg-[#6d5127] font-mono-tabular text-xs font-bold uppercase tracking-[0.22em] text-[#fdf3de] hover:bg-[#826130] active:scale-[0.98] transition-transform"
        >
          Unlock
        </button>
      </div>
    </div>
  );
};
