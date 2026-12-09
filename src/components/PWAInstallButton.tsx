import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE8F5] bg-white px-3 py-2 text-xs font-semibold text-[#071A33] transition-colors hover:bg-[#EDF5FF] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-white dark:hover:bg-[#133258] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-[#0066E6] dark:text-[#38BDF8]" />
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE8F5] bg-white px-3 py-2 text-xs font-semibold text-[#071A33] transition-colors hover:bg-[#EDF5FF] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-white dark:hover:bg-[#133258] whitespace-nowrap shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#0066E6] dark:text-[#38BDF8]" />
          <span className="hidden sm:inline">Install</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#041021]/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#DCE8F5] bg-white p-6 shadow-2xl dark:border-[#1E4068] dark:bg-[#0B2240]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  Install Pure Drop on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="rounded-lg p-1.5 text-[#4A6484] hover:bg-[#EEF5FF] dark:text-[#93B4D9] dark:hover:bg-[#133258]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#4A6484] dark:text-[#93B4D9]">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#0066E6] py-2.5 text-sm font-semibold text-white hover:bg-[#0052BA]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
