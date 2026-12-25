import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle, ExternalLink, Globe, X, Copy } from 'lucide-react';

interface ApkExportModalProps {
  open: boolean;
  onClose: () => void;
}

export const ApkExportModal: React.FC<ApkExportModalProps> = ({ open, onClose }) => {
  const [copied, setCopied] = useState(false);
  // Shared public URL that does not require login permissions
  const sharedUrl = 'https://ais-pre-i7kuqz4nqhuzqpuj3vlhrl-951502273131.asia-east1.run.app';

  if (!open) return null;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(sharedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040507]/90 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-export-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col border border-[#b8914f]/40 bg-[#101216] text-[#e7e2d9] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#c9bfae]/15 px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-[#b8914f]" />
            <h2 id="apk-export-title" className="font-display text-base sm:text-lg font-bold tracking-[0.1em]">
              Android APK & WhatsApp Sharing Guide
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-9 w-9 items-center justify-center border border-[#c9bfae]/20 text-[#c9bfae] hover:border-[#b8914f] hover:text-[#e7e2d9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 text-sm">
          {/* Fix "Failed to Load" / Permission explanation */}
          <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-950/20 p-3.5 text-amber-200">
            <CheckCircle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Fixing "Failed to Load" & Permissions</div>
              <div className="text-xs text-amber-300/80 mt-0.5">
                Development links require login. To share with friends on WhatsApp without permission errors, use your official <strong>Public Shared Link</strong> below.
              </div>
            </div>
          </div>

          {/* Public Link for WhatsApp */}
          <div className="space-y-2 border border-[#c9bfae]/15 bg-[#15181e] p-4">
            <div className="flex items-center gap-2 font-semibold text-[#f3ebd9]">
              <Share2Icon className="h-4 w-4 text-[#b8914f]" />
              <span>Public Link for WhatsApp & Friends</span>
            </div>
            <p className="text-xs text-[#c9bfae]/80 leading-relaxed">
              Send this link to your friends. It opens instantly on any phone without any login or permission prompts:
            </p>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                readOnly
                value={sharedUrl}
                className="flex-1 bg-[#0a0c10] border border-[#c9bfae]/20 px-3 py-1.5 text-xs font-mono text-[#c9bfae] select-all"
              />
              <button
                type="button"
                onClick={handleCopyUrl}
                className="min-h-[34px] px-3 bg-[#b8914f] text-[#090a0c] text-xs font-semibold hover:bg-[#cca35d] whitespace-nowrap inline-flex items-center gap-1.5"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied!' : 'Copy Link'}
              </button>
            </div>
          </div>

          {/* Step-by-step to get APK file */}
          <div className="space-y-2.5 border border-[#c9bfae]/15 bg-[#15181e] p-4">
            <div className="flex items-center gap-2 font-semibold text-[#f3ebd9]">
              <Globe className="h-4 w-4 text-[#b8914f]" />
              <span>How to get the actual .APK file</span>
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-xs text-[#c9bfae]/85 leading-relaxed">
              <li>Visit <a href="https://www.pwabuilder.com" target="_blank" rel="noreferrer" className="text-[#b8914f] underline inline-flex items-center gap-1">PWABuilder.com <ExternalLink className="h-3 w-3" /></a>.</li>
              <li>Paste your public link above into the URL box and click <strong>Start</strong>.</li>
              <li>Click <strong>"Generate"</strong> under the Android package card to download your ready-to-publish <code>.apk</code> file for Android!</li>
            </ol>
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#c9bfae]/15 px-5 py-3.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-5 bg-[#b8914f] text-[#090a0c] text-xs font-semibold hover:bg-[#cca35d]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

function Share2Icon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
    </svg>
  );
}
