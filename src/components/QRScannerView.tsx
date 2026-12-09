import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, ImageUp, QrCode, StopCircle } from 'lucide-react';
import type { User } from '../types';

interface QRScannerViewProps {
  user: User | null;
  authToken: string | null;
  onClaimGallon: (code: string) => Promise<void>;
  onRequireAuth: (tab: 1 | 2, code: string) => void;
}

export const QRScannerView: React.FC<QRScannerViewProps> = ({
  user,
  authToken,
  onClaimGallon,
  onRequireAuth,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const camInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{
    type: 'success' | 'error' | 'claimable' | 'signup';
    message: string;
    code?: string;
  } | null>(null);

  function stopScanner() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  }

  useEffect(() => {
    return () => stopScanner();
  }, []);

  async function evaluateCode(rawText: string) {
    const match = String(rawText).toUpperCase().match(/PD-\d+/);
    if (!match) {
      setResult({
        type: 'error',
        message: 'That QR code is not a valid Pure Drop gallon sticker.',
      });
      return;
    }
    const code = match[0];
    setChecking(true);
    try {
      const res = await fetch(`/api/gallons/check/${encodeURIComponent(code)}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({
          type: 'error',
          message: data.error || `Gallon ${code} was not found in our registry.`,
        });
        return;
      }

      if (data.claimed) {
        setResult({
          type: 'success',
          code,
          message: data.ownedByCaller
            ? `${code} is already linked to your Pure Drop account.`
            : `${code} is currently registered to an active customer.`,
        });
        return;
      }

      if (user && user.r === 'customer') {
        setResult({
          type: 'claimable',
          code,
          message: `${code} is an unclaimed gallon. Link it to your account now.`,
        });
        return;
      }

      setResult({
        type: 'signup',
        code,
        message: `New gallon ${code} detected. Create an account or sign in to claim it.`,
      });
    } catch {
      setResult({
        type: 'error',
        message: 'Could not verify this QR code right now. Check your connection.',
      });
    } finally {
      setChecking(false);
    }
  }

  async function startCamera() {
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanning(true);

      const hasBarcodeDetector = 'BarcodeDetector' in window;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const detector = hasBarcodeDetector ? new (window as any).BarcodeDetector({ formats: ['qr_code'] }) : null;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const tick = async () => {
        const vid = videoRef.current;
        if (!vid || !streamRef.current) return;
        if (vid.readyState >= 2 && vid.videoWidth && ctx) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          ctx.drawImage(vid, 0, 0);
          let found: string | null = null;
          try {
            if (detector) {
              const detected = await detector.detect(canvas);
              if (detected[0]) found = detected[0].rawValue;
            } else {
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imgData.data, canvas.width, canvas.height);
              if (decoded) found = decoded.data;
            }
          } catch {
            // continue scanning
          }
          if (found) {
            stopScanner();
            await evaluateCode(found);
            return;
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      stopScanner();
      setResult({
        type: 'error',
        message:
          'Live camera access was blocked or unavailable. Use "Upload QR Photo" or enter the code printed below your lid sticker.',
      });
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, canvas.width, canvas.height);
      if (decoded) {
        evaluateCode(decoded.data);
      } else {
        setResult({
          type: 'error',
          message: 'No QR code could be read from that photo. Try a clearer close-up.',
        });
      }
    };
    img.src = URL.createObjectURL(file);
  }

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#071A33] dark:text-white">
          Scan your gallon QR
        </h1>
        <p className="mt-1.5 text-sm text-[#4A6484] dark:text-[#93B4D9]">
          Scan the tamper-evident sticker on your 5-gallon lid to register your bottle or verify ownership.
        </p>
      </div>

      <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 shadow-sm dark:border-[#1E4068] dark:bg-[#0B2240]">
        <div className="relative overflow-hidden rounded-2xl bg-[#071A33]">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-72 w-full object-cover"
          />
          {!scanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#071A33]/90 p-6 text-center text-white">
              <QrCode className="h-12 w-12 text-[#38BDF8]" />
              <p className="mt-3 font-display text-base font-semibold">Camera preview idle</p>
              <p className="mt-1 max-w-xs text-xs text-[#A5C6E8]">
                Start the live camera, snap a photo, or enter the code printed under the sticker.
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          {!scanning ? (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0066E6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0052BA] whitespace-nowrap"
            >
              <Camera className="h-4 w-4" />
              Start Camera
            </button>
          ) : (
            <button
              type="button"
              onClick={stopScanner}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#071A33] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F315C] whitespace-nowrap"
            >
              <StopCircle className="h-4 w-4" />
              Stop Camera
            </button>
          )}

          <button
            type="button"
            onClick={() => camInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DCE8F5] bg-white px-4 py-2.5 text-sm font-semibold text-[#071A33] transition-colors hover:bg-[#EEF5FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white dark:hover:bg-[#133258] whitespace-nowrap"
          >
            Take Photo
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DCE8F5] bg-white px-4 py-2.5 text-sm font-semibold text-[#071A33] transition-colors hover:bg-[#EEF5FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white dark:hover:bg-[#133258] whitespace-nowrap"
          >
            <ImageUp className="h-4 w-4" />
            Upload QR Photo
          </button>
        </div>

        <input
          ref={camInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={handleFileChange}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={handleFileChange}
        />

        <div className="mt-6 border-t border-[#E6EFF8] pt-5 dark:border-[#183860]">
          <label
            htmlFor="manual-gallon-code"
            className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]"
          >
            Or enter code manually (e.g. PD-1002)
          </label>
          <div className="mt-2 flex gap-2.5">
            <input
              id="manual-gallon-code"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="PD-1002"
              className="flex-1 rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
            />
            <button
              type="button"
              disabled={checking}
              onClick={() => evaluateCode(manualCode)}
              className="min-h-[44px] rounded-xl bg-[#071A33] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F315C] dark:bg-[#0066E6] dark:hover:bg-[#0052BA]"
            >
              {checking ? 'Checking...' : 'Check'}
            </button>
          </div>
        </div>

        {result && (
          <div
            className={`mt-5 rounded-xl border p-4 text-sm ${
              result.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                : 'border-[#BAE0FF] bg-[#EDF6FF] text-[#071A33] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-white'
            }`}
          >
            <p className="font-medium">{result.message}</p>
            {result.type === 'claimable' && result.code && (
              <button
                type="button"
                onClick={async () => {
                  await onClaimGallon(result.code!);
                  setResult({
                    type: 'success',
                    code: result.code,
                    message: `${result.code} has been linked to your account.`,
                  });
                }}
                className="mt-3 min-h-[40px] rounded-xl bg-[#0066E6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0052BA]"
              >
                Link {result.code} to My Account
              </button>
            )}
            {result.type === 'signup' && result.code && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onRequireAuth(2, result.code!)}
                  className="min-h-[40px] rounded-xl bg-[#0066E6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0052BA]"
                >
                  Sign up & Claim {result.code}
                </button>
                <button
                  type="button"
                  onClick={() => onRequireAuth(1, result.code!)}
                  className="min-h-[40px] rounded-xl border border-[#CBDDF0] bg-white px-4 py-2 text-xs font-semibold text-[#071A33] hover:bg-[#F5F9FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                >
                  I Have an Account
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
