import React from 'react';
import { FileText, ShieldCheck, X } from 'lucide-react';
import type { PublicAppSettings } from '../types';

interface LegalModalProps {
  doc: 'privacy' | 'terms' | null;
  settings: PublicAppSettings;
  onSwitchDoc: (doc: 'privacy' | 'terms') => void;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  doc,
  settings,
  onSwitchDoc,
  onClose,
}) => {
  if (!doc) return null;

  const station = settings.stationName || 'Pure Drop Water Station';
  const contact = settings.supportPhone || 'our station support desk';
  const location = settings.stationAddress || 'the station service area';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041021]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DCE8F5] bg-white shadow-2xl dark:border-[#1E4068] dark:bg-[#0B2240]">
        <div className="flex items-center justify-between bg-[#071A33] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            {doc === 'privacy' ? (
              <ShieldCheck className="h-5 w-5 text-[#38BDF8]" />
            ) : (
              <FileText className="h-5 w-5 text-[#38BDF8]" />
            )}
            <h2 id="legal-modal-title" className="font-display text-base font-bold">
              {doc === 'privacy' ? 'Privacy Policy' : 'Terms of Service'} — {station}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal document"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-[#E6EFF8] bg-[#F7FAFF] px-6 py-2.5 dark:border-[#183860] dark:bg-[#071A33]">
          <button
            type="button"
            onClick={() => onSwitchDoc('privacy')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              doc === 'privacy'
                ? 'bg-[#0066E6] text-white'
                : 'text-[#4A6484] hover:bg-white dark:text-[#93B4D9] dark:hover:bg-[#102A4A]'
            }`}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onSwitchDoc('terms')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              doc === 'terms'
                ? 'bg-[#0066E6] text-white'
                : 'text-[#4A6484] hover:bg-white dark:text-[#93B4D9] dark:hover:bg-[#102A4A]'
            }`}
          >
            Terms of Service
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6 text-sm leading-relaxed text-[#355378] dark:text-[#B8D7F5]">
          {doc === 'privacy' ? (
            <>
              <p className="text-xs font-mono text-[#6A84A3] dark:text-[#7D9CC0]">
                Effective Date: {new Date().toLocaleDateString()}
              </p>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  1. Information We Collect
                </h3>
                <p>
                  When you register an account or place a water refill order with {station}, we
                  collect your name, username, delivery address, mobile contact number, linked QR
                  gallon codes, and order/payment transaction records (including GCash reference
                  numbers).
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  2. Camera Permission (QR Scanner)
                </h3>
                <p>
                  Camera access is used solely on your device to read QR codes printed on water
                  gallon caps. Video frames are processed locally in your browser and are never
                  recorded or uploaded to any server.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  3. How We Use & Protect Data
                </h3>
                <p>
                  Your information is used strictly to fulfill purified water deliveries, link your
                  personal containers, verify GCash payments, and provide order status tracking.
                  Passwords are stored using salted cryptographic hashing, and session tokens are
                  kept strictly in memory while you use the app.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  4. Payment Processing
                </h3>
                <p>
                  Automated online payments are processed directly via PayMongo’s encrypted checkout
                  pages. Direct GCash transfers record only the GCash reference number and sender
                  mobile number you submit so station staff can reconcile your payment.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  5. Data Deletion & Support
                </h3>
                <p>
                  To request account updates or removal, contact {station} at {contact} ({location}).
                </p>
              </section>
            </>
          ) : (
            <>
              <p className="text-xs font-mono text-[#6A84A3] dark:text-[#7D9CC0]">
                Last Updated: {new Date().toLocaleDateString()}
              </p>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  1. Water Refill & Delivery Service
                </h3>
                <p>
                  {station} provides purified and alkaline drinking water refills and containers
                  within {location}. Delivery times depend on active dispatch volume and accurate
                  delivery address instructions.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  2. Pricing & GCash Payments
                </h3>
                <p>
                  All prices are listed in Philippine Pesos (PHP). Orders paid via Direct GCash
                  transfer require a genuine, unique GCash Reference Number and remain in “Awaiting
                  Verification” until confirmed by station personnel against received funds.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  3. QR-Tagged Containers
                </h3>
                <p>
                  QR stickers uniquely identify registered 5-gallon containers. Do not tamper with
                  or duplicate QR codes assigned to other customers.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  4. Contact
                </h3>
                <p>
                  Questions regarding orders, refunds, or damaged containers may be directed to{' '}
                  {contact}.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="border-t border-[#E6EFF8] bg-[#F7FAFF] px-6 py-4 text-right dark:border-[#183860] dark:bg-[#071A33]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-[#0066E6] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0052BA]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
