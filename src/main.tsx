import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-[#07080a] p-6 text-center text-[#e7e2d9]">
          <h1 className="font-display text-2xl font-bold tracking-[0.18em] text-[#e7e2d9]">
            MOURN HOUSE
          </h1>
          <p className="max-w-md text-sm text-[#c9bfae]">
            {this.state.error.message || 'Unable to initialize 3D graphics in this browser view.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[42px] bg-[#b8914f] px-6 text-sm font-semibold text-[#090a0c]"
          >
            Reload Game
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/pwabuilder-sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
