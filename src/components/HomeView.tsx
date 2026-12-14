import React, { useState } from 'react';
import { ArrowRight, QrCode, Search, ShieldCheck, Truck } from 'lucide-react';
import { AnimatedGallon } from './AnimatedGallon';
import { OrderCard } from './OrderCard';
import type {
  Order,
  ProductOption,
  PublicAppSettings,
  User,
} from '../types';

import type { AuthModalMode } from './AuthModal';

interface HomeViewProps {
  user: User | null;
  settings: PublicAppSettings;
  products: ProductOption[];
  onGoScan: () => void;
  onGoDash: () => void;
  onOpenAuth: (tab: 1 | 2, mode?: AuthModalMode) => void;
  onQuickSelectProduct: (product: ProductOption) => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  user,
  settings,
  products,
  onGoScan,
  onGoDash,
  onOpenAuth,
  onQuickSelectProduct,
  onOpenLegal,
}) => {
  const [trackId, setTrackId] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [trackError, setTrackError] = useState('');
  const [tracking, setTracking] = useState(false);

  const activeProducts = products.filter((p) => p.active !== false);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = trackId.trim();
    if (!cleaned) return;
    setTracking(true);
    setTrackError('');
    setTrackedOrder(null);
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order not found.');
      setTrackedOrder(data.order);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setTracking(false);
    }
  }

  return (
    <div className="space-y-12">

      {/* Hero Section */}
      <section className="grid items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-center lg:col-span-7">
          <p className="text-xs font-semibold tracking-wide text-[#0066E6] dark:text-[#38BDF8]">
            {settings.stationName} · QR Tracking · GCash Payments
          </p>

          <h1 className="mt-3 max-w-2xl font-display text-4xl font-extrabold tracking-tight text-[#071A33] text-balance sm:text-5xl dark:text-white">
            Pure water,{' '}
            <span className="text-[#0066E6] dark:text-[#38BDF8]">
              tracked to your door.
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#4A6484] dark:text-[#A5C6E8]">
            Order purified or alkaline gallon refills, pay online via PayMongo GCash / QRPh or direct GCash transfer, and watch every delivery move from station to doorstep.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={user ? onGoDash : onGoScan}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#0066E6] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0052BA]"
            >
              {user ? 'Order Water Now' : 'Scan Gallon QR'}
              <ArrowRight className="h-4 w-4" />
            </button>

            {!user && (
              <button
                type="button"
                onClick={() => onOpenAuth(2, 'customer')}
                className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-[#CBDDF0] bg-white px-6 py-3 text-sm font-semibold text-[#071A33] transition-colors hover:bg-[#EEF5FF] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-white dark:hover:bg-[#133258]"
              >
                Create Account
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-center rounded-3xl border border-[#DCE8F5] bg-gradient-to-br from-[#071A33] via-[#0B2A52] to-[#0055C4] p-6 shadow-lg lg:col-span-5 dark:border-[#1E4068]">
          <AnimatedGallon code="PD-1001" />
        </div>
      </section>

      {/* Public Live Order Tracker */}
      <section className="rounded-2xl border border-[#DCE8F5] bg-white p-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
              Track a gallon delivery
            </h2>
            <p className="mt-0.5 text-sm text-[#4A6484] dark:text-[#93B4D9]">
              Enter your order ID (for example, <span className="font-mono font-semibold text-[#071A33] dark:text-white">PD-A1001</span>) to see live status.
            </p>
          </div>

          <form onSubmit={handleTrack} className="flex w-full gap-2.5 md:max-w-md">
            <input
              value={trackId}
              onChange={(e) => setTrackId(e.target.value)}
              placeholder="PD-A1001"
              aria-label="Order ID"
              className="flex-1 rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
            />
            <button
              type="submit"
              disabled={tracking}
              className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#071A33] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F315C] dark:bg-[#0066E6] dark:hover:bg-[#0052BA]"
            >
              <Search className="h-4 w-4" />
              {tracking ? 'Checking...' : 'Track'}
            </button>
          </form>
        </div>

        {trackError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {trackError}
          </div>
        )}

        {trackedOrder && (
          <div className="mt-5">
            <OrderCard order={trackedOrder} />
          </div>
        )}
      </section>

      {/* Water Refill & Container Catalog */}
      <section className="space-y-5">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#071A33] dark:text-white">
            Water Refills &amp; Containers
          </h2>
          <p className="text-sm text-[#4A6484] dark:text-[#93B4D9]">
            Live pricing managed by {settings.stationName}. Pay online via GCash or Cash on Delivery.
          </p>
        </div>

        {activeProducts.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-3">
            {activeProducts.map((product) => (
              <div
                key={product.id}
                className="flex flex-col justify-between rounded-2xl border border-[#DCE8F5] bg-white p-6 transition-transform duration-150 hover:-translate-y-0.5 dark:border-[#1E4068] dark:bg-[#0B2240]"
              >
                <div>
                  <p className="font-mono text-xs font-medium text-[#0066E6] dark:text-[#38BDF8]">
                    {product.volume}
                  </p>
                  <h3 className="mt-1.5 font-display text-lg font-bold text-[#071A33] dark:text-white">
                    {product.name}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4A6484] dark:text-[#93B4D9]">
                    {product.subtitle}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#E6EFF8] pt-4 dark:border-[#183860]">
                  <span className="font-mono text-xl font-bold tabular-nums text-[#071A33] dark:text-white">
                    ₱{product.price.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onQuickSelectProduct(product)}
                    className="min-h-[40px] whitespace-nowrap rounded-xl bg-[#007DFE] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0066D6]"
                  >
                    Order with GCash
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 text-sm text-[#4A6484] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-[#93B4D9]">
            No products are currently active. Sign in as Station Admin to configure your water catalog.
          </div>
        )}
      </section>

      {/* Core Capabilities */}
      <section className="grid gap-5 md:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
          <QrCode className="h-5 w-5 text-[#0066E6] dark:text-[#38BDF8]" />
          <h3 className="mt-3 font-display text-base font-bold text-[#071A33] dark:text-white">
            Scan Lid to Link
          </h3>
          <p className="mt-1.5 text-sm text-[#4A6484] dark:text-[#93B4D9]">
            Every gallon cap carries a unique QR code generated by the station so customers claim their bottles cleanly.
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
          <ShieldCheck className="h-5 w-5 text-[#007DFE] dark:text-[#38BDF8]" />
          <h3 className="mt-3 font-display text-base font-bold text-[#071A33] dark:text-white">
            Verified GCash Payments
          </h3>
          <p className="mt-1.5 text-sm text-[#4A6484] dark:text-[#93B4D9]">
            Supports automated PayMongo GCash/QRPh checkout as well as direct merchant GCash transfers with reference verification.
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
          <Truck className="h-5 w-5 text-[#0066E6] dark:text-[#38BDF8]" />
          <h3 className="mt-3 font-display text-base font-bold text-[#071A33] dark:text-white">
            Role-Protected Operations
          </h3>
          <p className="mt-1.5 text-sm text-[#4A6484] dark:text-[#93B4D9]">
            Dedicated Admin, Staff, and Rider portals with station PIN verification keep dispatch, pricing, and deliveries locked down.
          </p>
          {!user && (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#E6EFF8] pt-3 text-xs font-semibold dark:border-[#183860]">
              <button
                type="button"
                onClick={() => onOpenAuth(1, 'admin')}
                className="whitespace-nowrap text-[#0066E6] hover:underline dark:text-[#38BDF8]"
              >
                Admin Sign In
              </button>
              <span aria-hidden="true" className="text-[#9AB4D0]">·</span>
              <button
                type="button"
                onClick={() => onOpenAuth(1, 'staff')}
                className="whitespace-nowrap text-[#0066E6] hover:underline dark:text-[#38BDF8]"
              >
                Staff Sign In
              </button>
              <span aria-hidden="true" className="text-[#9AB4D0]">·</span>
              <button
                type="button"
                onClick={() => onOpenAuth(1, 'rider')}
                className="whitespace-nowrap text-[#0066E6] hover:underline dark:text-[#38BDF8]"
              >
                Rider Sign In
              </button>
            </div>
          )}
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[#DCE8F5] pt-6 text-xs text-[#6A84A3] dark:border-[#163459] dark:text-[#7D9CC0]">
        <div className="flex flex-wrap items-center gap-4">
          <span>© {new Date().getFullYear()} {settings.stationName}</span>
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="hover:text-[#071A33] hover:underline dark:hover:text-white"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="hover:text-[#071A33] hover:underline dark:hover:text-white"
          >
            Terms of Service
          </button>
        </div>

        {!user && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={() => onOpenAuth(1, 'customer')}
              className="whitespace-nowrap font-semibold text-[#0066E6] hover:underline dark:text-[#38BDF8]"
            >
              Customer Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth(1, 'admin')}
              className="whitespace-nowrap font-semibold hover:text-[#071A33] hover:underline dark:hover:text-white"
            >
              Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth(1, 'staff')}
              className="whitespace-nowrap font-semibold hover:text-[#071A33] hover:underline dark:hover:text-white"
            >
              Staff Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth(1, 'rider')}
              className="whitespace-nowrap font-semibold hover:text-[#071A33] hover:underline dark:hover:text-white"
            >
              Rider Sign In
            </button>
            {!settings.adminClaimed && (
              <button
                type="button"
                onClick={() => onOpenAuth(1, 'team')}
                className="whitespace-nowrap font-semibold text-[#071A33] hover:underline dark:text-white"
              >
                Owner Setup
              </button>
            )}
          </div>
        )}
      </footer>
    </div>
  );
};
