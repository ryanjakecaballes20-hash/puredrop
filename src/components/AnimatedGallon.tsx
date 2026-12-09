import React from 'react';
import { QrCodeSvg } from './QrCodeSvg';

export const AnimatedGallon: React.FC<{ code?: string }> = ({ code = 'PD-1002' }) => {
  return (
    <div className="relative mx-auto flex flex-col items-center justify-center py-4 select-none">
      {/* Soft radial glow behind bottle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(0,102,230,0.22),transparent_68%)] dark:bg-[radial-gradient(circle,rgba(56,189,248,0.2),transparent_68%)]"
      />

      <div className="animate-gallon-float relative z-10 flex flex-col items-center">
        {/* Tamper-evident QR cap */}
        <div className="relative z-10 flex h-16 w-24 flex-col items-center justify-center rounded-t-2xl rounded-b-md border-2 border-[#071A33] bg-white p-1.5 shadow-sm dark:border-[#38BDF8]">
          <QrCodeSvg value={code} size={44} />
        </div>

        {/* Bottle neck collar */}
        <div className="h-3 w-28 rounded-t-lg border-x-2 border-t-2 border-[#0066E6]/40 bg-white/90 dark:border-[#38BDF8]/40 dark:bg-[#0B2240]" />

        {/* 5-gallon crystal bottle body */}
        <div className="relative flex h-64 w-52 flex-col items-center justify-center overflow-hidden rounded-[2rem] rounded-b-[2.5rem] border-[3px] border-white/80 bg-gradient-to-b from-[#E0F2FE] via-[#38BDF8] to-[#0052BA] shadow-[0_24px_60px_-15px_rgba(0,102,230,0.45)] dark:border-[#7DD3FC]/40">
          {/* Animated internal water waves */}
          <div
            aria-hidden="true"
            className="animate-water-wave pointer-events-none absolute -left-14 top-16 h-72 w-72 rounded-[42%] bg-white/25"
          />
          <div
            aria-hidden="true"
            className="animate-water-wave-slow pointer-events-none absolute -left-12 top-20 h-72 w-72 rounded-[44%] bg-[#071A33]/15"
          />

          {/* Vertical glass specular highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-6 h-44 w-3 rounded-full bg-gradient-to-b from-white/55 to-transparent"
          />

          {/* Bottle label */}
          <div className="relative z-10 flex flex-col items-center rounded-2xl border border-white/35 bg-[#071A33]/85 px-6 py-4 text-center text-white backdrop-blur-sm">
            <span className="font-mono text-[11px] font-medium tracking-wider text-[#7DD3FC]">
              {code}
            </span>
            <span className="mt-0.5 font-display text-xl font-extrabold tracking-tight text-white">
              Pure Drop
            </span>
            <span className="mt-0.5 text-[11px] text-[#BAE6FD]">18.9L Purified</span>
          </div>
        </div>
      </div>
    </div>
  );
};
