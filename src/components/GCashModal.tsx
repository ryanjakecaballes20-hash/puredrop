import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { QrCodeSvg } from './QrCodeSvg';
import type { Order, PaymentTransaction, PublicAppSettings } from '../types';

export interface GCashCheckoutTarget {
  orderId?: string;
  orderDraft?: {
    productId: string;
    q: number;
    address: string;
    notes?: string;
  };
  amount: number;
  label: string;
}

interface GCashModalProps {
  target: GCashCheckoutTarget | null;
  settings: PublicAppSettings;
  authToken: string | null;
  defaultMobile?: string;
  onClose: () => void;
  onDirectComplete: (payload: {
    order: Order;
    orders: Order[];
    transactions: PaymentTransaction[];
  }) => void;
}

type PaymentChannel = 'paymongo' | 'direct';

export const GCashModal: React.FC<GCashModalProps> = ({
  target,
  settings,
  authToken,
  defaultMobile,
  onClose,
  onDirectComplete,
}) => {
  const [channel, setChannel] = useState<PaymentChannel>('paymongo');
  const [gcashRef, setGcashRef] = useState('');
  const [senderMobile, setSenderMobile] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!target) return;
    setChannel(settings.paymongoEnabled ? 'paymongo' : 'direct');
    setGcashRef('');
    setSenderMobile(defaultMobile || '');
    setCopied(false);
    setError('');
    setSubmittedOrder(null);
  }, [target, settings.paymongoEnabled, defaultMobile]);

  if (!target) return null;

  const merchantLabel = settings.gcashMerchantName || settings.stationName;
  const hasDirectGcash = Boolean(settings.gcashMerchantNumber);

  function authHeaders() {
    return {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    };
  }

  async function handleCopyNumber() {
    if (!settings.gcashMerchantNumber) return;
    try {
      await navigator.clipboard.writeText(settings.gcashMerchantNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked fallback ignored
    }
  }

  async function handlePayMongoCheckout() {
    if (!target) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/payments/paymongo/create', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          orderId: target.orderId,
          orderDraft: target.orderDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start PayMongo checkout.');
      }
      if (!data.checkoutUrl) {
        throw new Error('PayMongo did not return a checkout URL.');
      }
      window.location.assign(data.checkoutUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start online checkout.');
      setLoading(false);
    }
  }

  async function handleDirectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/payments/gcash/submit-direct', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          orderId: target.orderId,
          orderDraft: target.orderDraft,
          gcashRef: gcashRef.trim(),
          senderMobile: senderMobile.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit GCash payment reference.');
      }
      setSubmittedOrder(data.order);
      onDirectComplete({
        order: data.order,
        orders: data.orders,
        transactions: data.transactions,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit GCash reference.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041021]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gcash-checkout-title"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#1E477A]/40 bg-white shadow-2xl dark:border-[#1E477A] dark:bg-[#0B2240]">
        <div className="bg-gradient-to-r from-[#0055D4] via-[#007DFE] to-[#005CE6] px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white font-display text-lg font-extrabold text-[#007DFE] shadow-sm">
                G
              </div>
              <div>
                <h2 id="gcash-checkout-title" className="font-display text-base font-bold leading-tight">
                  GCash Payment
                </h2>
                <p className="text-xs text-[#DCEEFF]">{merchantLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close GCash payment"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!submittedOrder && (
            <div className="mt-4 flex items-baseline justify-between rounded-xl bg-[#071A33]/35 px-4 py-3 backdrop-blur-sm">
              <div>
                <p className="text-xs text-[#CFE7FF]">
                  {target.orderId ? `Order ${target.orderId}` : target.label}
                </p>
                <p className="font-mono text-2xl font-bold tabular-nums text-white">
                  ₱{target.amount.toFixed(2)}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#CFE7FF]">PHP</span>
            </div>
          )}
        </div>

        <div className="max-h-[78vh] overflow-y-auto p-6">
          {submittedOrder ? (
            <div className="space-y-5">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E6F2FF] text-[#0066E6] dark:bg-[#0F315C] dark:text-[#38BDF8]">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="mt-3 font-display text-xl font-bold text-[#071A33] dark:text-white">
                  GCash Reference Submitted
                </h3>
                <p className="mt-1 text-sm text-[#4A6484] dark:text-[#93B4D9]">
                  Your order is placed and awaiting verification by {settings.stationName}.
                </p>
              </div>

              <div className="rounded-xl border border-[#DCE8F5] bg-[#F7FAFF] p-4 text-sm dark:border-[#1E4068] dark:bg-[#071A33]">
                <div className="flex justify-between border-b border-[#E6EFF8] py-1.5 dark:border-[#163459]">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Order ID</span>
                  <span className="font-mono font-semibold text-[#071A33] dark:text-white">
                    {submittedOrder.id}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#E6EFF8] py-1.5 dark:border-[#163459]">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Submitted Ref No.</span>
                  <span className="font-mono font-bold text-[#0066E6] dark:text-[#38BDF8]">
                    {submittedOrder.gcashRef}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#E6EFF8] py-1.5 dark:border-[#163459]">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Sender GCash</span>
                  <span className="font-mono text-[#071A33] dark:text-white">
                    {submittedOrder.gcashMobile}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Amount Sent</span>
                  <span className="font-mono font-bold tabular-nums text-[#071A33] dark:text-white">
                    ₱{submittedOrder.totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] w-full rounded-xl bg-[#0066E6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0052BA]"
              >
                Done — View My Order
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EDF4FC] p-1 dark:bg-[#071A33]">
                <button
                  type="button"
                  onClick={() => {
                    setChannel('paymongo');
                    setError('');
                  }}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    channel === 'paymongo'
                      ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                      : 'text-[#4A6484] hover:text-[#071A33] dark:text-[#8FB0D6] dark:hover:text-white'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  Online Gateway
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannel('direct');
                    setError('');
                  }}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    channel === 'direct'
                      ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                      : 'text-[#4A6484] hover:text-[#071A33] dark:text-[#8FB0D6] dark:hover:text-white'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Direct GCash
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {channel === 'paymongo' ? (
                settings.paymongoEnabled ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-[#DCE8F5] bg-[#F7FAFF] p-4 text-xs leading-relaxed text-[#355378] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-[#B8D7F5]">
                      <p className="font-semibold text-[#071A33] dark:text-white">
                        Live PayMongo GCash & QRPh Checkout
                      </p>
                      <p className="mt-1">
                        You will be redirected to PayMongo’s official checkout page to authorize
                        your payment via GCash or QRPh, then returned here automatically once
                        settled.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={handlePayMongoCheckout}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#007DFE] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0066D6] disabled:opacity-50"
                    >
                      <ExternalLink className="h-4 w-4" />
                      {loading
                        ? 'Connecting to PayMongo...'
                        : `Pay ₱${target.amount.toFixed(2)} via PayMongo`}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-xl border border-[#DCE8F5] bg-[#F7FAFF] p-4 text-xs leading-relaxed text-[#4A6484] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-[#93B4D9]">
                    <p className="font-semibold text-[#071A33] dark:text-white">
                      Automated PayMongo Gateway Not Enabled
                    </p>
                    <p>
                      To process instant automated GCash & QRPh redirects, the station owner must add{' '}
                      <span className="font-mono font-semibold text-[#071A33] dark:text-white">
                        PAYMONGO_SECRET_KEY
                      </span>{' '}
                      in environment Secrets.
                    </p>
                    {hasDirectGcash && (
                      <button
                        type="button"
                        onClick={() => setChannel('direct')}
                        className="mt-1 inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[#0066E6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0052BA]"
                      >
                        Switch to Direct Merchant GCash
                      </button>
                    )}
                  </div>
                )
              ) : hasDirectGcash ? (
                <form onSubmit={handleDirectSubmit} className="space-y-4">
                  <div className="rounded-xl border border-[#DCE8F5] bg-[#F7FAFF] p-4 dark:border-[#1E4068] dark:bg-[#071A33]">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0066E6] dark:text-[#38BDF8]">
                          Send exact amount in your GCash app
                        </p>
                        <p className="mt-1 text-sm font-bold text-[#071A33] dark:text-white">
                          {merchantLabel}
                        </p>
                        <p className="font-mono text-base font-bold text-[#071A33] dark:text-white">
                          {settings.gcashMerchantNumber}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyNumber}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#CBDDF0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#071A33] hover:bg-[#EDF5FF] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-white"
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-[#0066E6]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>

                    <div className="mt-3 flex items-center gap-3 border-t border-[#E6EFF8] pt-3 dark:border-[#163459]">
                      <div className="shrink-0 rounded-lg border border-[#DCE8F5] bg-white p-1.5">
                        <QrCodeSvg
                          value={`GCASH|${settings.gcashMerchantNumber}|${merchantLabel}|PHP:${target.amount.toFixed(2)}`}
                          size={72}
                          darkColor="#071A33"
                        />
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#4A6484] dark:text-[#93B4D9]">
                        Send <strong className="font-mono text-[#071A33] dark:text-white">₱{target.amount.toFixed(2)}</strong> via GCash Express Send to the number above, then enter your GCash Reference Number below.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="direct-gcash-ref"
                      className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]"
                    >
                      GCash Reference Number (from GCash receipt)
                    </label>
                    <input
                      id="direct-gcash-ref"
                      required
                      minLength={8}
                      maxLength={20}
                      value={gcashRef}
                      onChange={(e) => setGcashRef(e.target.value.toUpperCase())}
                      placeholder="e.g. 1004829183412"
                      className="mt-1.5 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 font-mono text-sm uppercase text-[#071A33] outline-none focus:border-[#007DFE] focus:ring-2 focus:ring-[#007DFE]/20 dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="direct-sender-mobile"
                      className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]"
                    >
                      Your Sender GCash Mobile Number
                    </label>
                    <input
                      id="direct-sender-mobile"
                      type="tel"
                      required
                      value={senderMobile}
                      onChange={(e) => setSenderMobile(e.target.value)}
                      placeholder="09171234567"
                      className="mt-1.5 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 font-mono text-sm text-[#071A33] outline-none focus:border-[#007DFE] focus:ring-2 focus:ring-[#007DFE]/20 dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="min-h-[46px] w-full rounded-xl bg-[#007DFE] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0066D6] disabled:opacity-50"
                  >
                    {loading ? 'Submitting GCash Reference...' : 'Submit GCash Payment Reference'}
                  </button>
                </form>
              ) : (
                <div className="rounded-xl border border-[#DCE8F5] bg-[#F7FAFF] p-4 text-xs leading-relaxed text-[#4A6484] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-[#93B4D9]">
                  <p className="font-semibold text-[#071A33] dark:text-white">
                    Direct Merchant GCash Not Configured
                  </p>
                  <p className="mt-1">
                    The station administrator has not added a merchant GCash number yet. Please sign
                    in as Admin under <strong>Payments &amp; Gateway</strong> to enter your GCash
                    receiving account, or place a Cash on Delivery order.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-[#6A84A3] dark:text-[#7D9CC0]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#007DFE] dark:text-[#38BDF8]" />
                <span>Verified Server-Side Settlement · Real Reference Tracking</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
