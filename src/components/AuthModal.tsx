import React, { useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';
import { PasswordInput } from './PasswordInput';
import type { Gallon, PublicAppSettings, User } from '../types';

export type AuthModalMode = 'customer' | 'admin' | 'staff' | 'rider' | 'team';
type SignInPortal = 'customer' | 'admin' | 'staff' | 'rider';

interface AuthModalProps {
  open: boolean;
  initialTab: 1 | 2;
  initialMode?: AuthModalMode;
  pendingGallonCode: string | null;
  settings: PublicAppSettings;
  onClose: () => void;
  onSuccess: (payload: {
    token: string;
    user: User;
    gallons?: Gallon[];
    settings?: PublicAppSettings;
  }) => void;
}

const PORTAL_META: Record<
  SignInPortal,
  { label: string; title: string; subtitle: string; placeholder: string }
> = {
  customer: {
    label: 'Customer',
    title: 'Customer Sign In',
    subtitle: 'Order purified water refills, link gallon QR codes, and pay with GCash.',
    placeholder: 'e.g. maria.s',
  },
  admin: {
    label: 'Admin',
    title: 'Admin Sign In',
    subtitle: 'Sign in as Admin or Super Admin to manage pricing, products, QR stickers, and accounts.',
    placeholder: 'Admin or Super Admin username',
  },
  staff: {
    label: 'Staff',
    title: 'Staff Sign In',
    subtitle: 'Sign in as Station Staff to prepare refill orders and verify GCash transfers.',
    placeholder: 'Staff username',
  },
  rider: {
    label: 'Rider',
    title: 'Rider Sign In',
    subtitle: 'Sign in as Delivery Rider to view addresses, advance deliveries, and confirm payments.',
    placeholder: 'Rider username (e.g. rider1)',
  },
};

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialTab,
  initialMode = 'customer',
  pendingGallonCode,
  settings,
  onClose,
  onSuccess,
}) => {
  const resolveInitialPortal = (mode: AuthModalMode): SignInPortal =>
    mode === 'team' ? 'admin' : mode;

  const [setupView, setSetupView] = useState<boolean>(
    initialMode === 'team' && !settings.adminClaimed
  );
  const [portal, setPortal] = useState<SignInPortal>(resolveInitialPortal(initialMode));
  const [tab, setTab] = useState<1 | 2>(initialTab);

  // Role-Aware Sign In (Customer, Admin/Super Admin, Staff, Rider)
  const [lu, setLu] = useState('');
  const [lp, setLp] = useState('');
  const [lpin, setLpin] = useState('');
  const [requiresPin, setRequiresPin] = useState(false);

  // Customer Sign Up
  const [rn, setRn] = useState('');
  const [ru, setRu] = useState('');
  const [rp, setRp] = useState('');
  const [rph, setRph] = useState('');
  const [ra, setRa] = useState('');
  const [rc, setRc] = useState(pendingGallonCode || '');

  // First-run Owner Super Admin Setup (only shown when unclaimed)
  const [ownerStation, setOwnerStation] = useState(
    settings.stationName || 'Pure Drop Water Station'
  );
  const [ownerName, setOwnerName] = useState('');
  const [ownerUsername, setOwnerUsername] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerStaffPin, setOwnerStaffPin] = useState('');
  const [ownerEnvPasscode, setOwnerEnvPasscode] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    const nextPortal = resolveInitialPortal(initialMode);
    setPortal(nextPortal);
    setTab(nextPortal === 'customer' ? initialTab : 1);
    setSetupView(initialMode === 'team' && !settings.adminClaimed);
    setRequiresPin(false);
    setLpin('');
    setError('');
  }, [initialTab, initialMode, open, settings.adminClaimed]);

  React.useEffect(() => {
    if (pendingGallonCode) setRc(pendingGallonCode);
  }, [pendingGallonCode]);

  if (!open) return null;

  async function safeParseJson(res: Response) {
    const text = await res.text();
    try {
      return text ? JSON.parse(text) : {};
    } catch {
      return { error: `Server returned an unexpected response (${res.status}).` };
    }
  }

  async function handleUnifiedLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: lu.trim(),
          password: lp,
          stationPin: lpin.trim(),
          portal,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        if (data.requiresPin) {
          setRequiresPin(true);
        }
        throw new Error(data.error || 'Sign in failed.');
      }
      onSuccess({ token: data.token, user: data.user });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCustomerSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: rn.trim(),
          username: ru.trim(),
          password: rp,
          phone: rph.trim(),
          address: ra.trim(),
          gallonCode: rc.trim().toUpperCase(),
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Account creation failed.');
      onSuccess({ token: data.token, user: data.user, gallons: data.gallons });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleClaimAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/claim-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stationName: ownerStation.trim(),
          name: ownerName.trim(),
          username: ownerUsername.trim(),
          password: ownerPassword,
          staffPin: ownerStaffPin.trim(),
          envPasscode: ownerEnvPasscode,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Super Admin setup failed.');
      onSuccess({
        token: data.token,
        user: data.user,
        settings: data.settings,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Super Admin setup failed.');
    } finally {
      setLoading(false);
    }
  }

  const activeMeta = PORTAL_META[portal];
  const showPinField =
    ((portal === 'staff' || portal === 'rider') || requiresPin) &&
    settings.requireStaffPin &&
    settings.hasStaffPinConfigured;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041021]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#DCE8F5] bg-white p-6 shadow-2xl dark:border-[#1E4068] dark:bg-[#0B2240]">
        <div className="flex items-start justify-between gap-3 border-b border-[#E6EFF8] pb-4 dark:border-[#183860]">
          <div>
            <p className="text-xs font-semibold text-[#0066E6] dark:text-[#38BDF8]">
              {settings.stationName}
            </p>
            <h2 className="mt-0.5 font-display text-lg font-bold text-[#071A33] dark:text-white">
              {setupView && !settings.adminClaimed
                ? 'Owner Setup — Claim Super Admin'
                : tab === 2 && portal === 'customer'
                  ? 'Create Customer Account'
                  : activeMeta.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[#4A6484] hover:bg-[#F0F6FF] dark:text-[#93B4D9] dark:hover:bg-[#133258]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {setupView && !settings.adminClaimed ? (
          /* First-Run Owner Setup: Claim Super Admin Account */
          <form onSubmit={handleClaimAdmin} className="mt-4 space-y-3.5">
            <div className="rounded-xl border border-[#BAE0FF] bg-[#EDF6FF] p-3 text-xs leading-relaxed text-[#071A33] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-[#E2F1FF]">
              Set up your private Super Admin credentials. Once claimed, this setup screen locks permanently and all accounts sign in from the Sign In portals.
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Water Station Name
              </label>
              <input
                required
                value={ownerStation}
                onChange={(e) => setOwnerStation(e.target.value)}
                placeholder="Pure Drop Water Station"
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Owner Name
                </label>
                <input
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Ryan Caballes"
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Super Admin Username
                </label>
                <input
                  required
                  minLength={3}
                  value={ownerUsername}
                  onChange={(e) => setOwnerUsername(e.target.value)}
                  placeholder="superadmin"
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Super Admin Password (8+ characters)
              </label>
              <PasswordInput
                required
                minLength={8}
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                placeholder="Choose a strong private password"
                wrapperClassName="mt-1"
                className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Staff &amp; Rider Station PIN (Recommended, 4+ chars)
              </label>
              <PasswordInput
                value={ownerStaffPin}
                onChange={(e) => setOwnerStaffPin(e.target.value)}
                placeholder="Required from staff/riders at login"
                toggleLabel="Station PIN"
                wrapperClassName="mt-1"
                className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            {settings.hasEnvAdminPasscode && (
              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Owner Setup Code
                </label>
                <PasswordInput
                  required
                  value={ownerEnvPasscode}
                  onChange={(e) => setOwnerEnvPasscode(e.target.value)}
                  placeholder="Enter your Owner Setup Code"
                  toggleLabel="owner setup code"
                  wrapperClassName="mt-1"
                  className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] w-full rounded-xl bg-[#071A33] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F315C] dark:bg-[#0066E6] dark:hover:bg-[#0052BA]"
            >
              {loading ? 'Securing Super Admin Account...' : 'Create Super Admin Account'}
            </button>

            <button
              type="button"
              onClick={() => {
                setSetupView(false);
                setError('');
              }}
              className="w-full py-1.5 text-xs font-semibold text-[#4A6484] hover:text-[#071A33] dark:text-[#93B4D9] dark:hover:text-white"
            >
              ← Back to Sign In
            </button>
          </form>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Role / Portal Selector */}
            <div
              role="tablist"
              aria-label="Select sign in role"
              className="grid grid-cols-4 gap-1 rounded-xl bg-[#EDF4FC] p-1 dark:bg-[#071A33]"
            >
              {(['customer', 'admin', 'staff', 'rider'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={portal === p}
                  onClick={() => {
                    setPortal(p);
                    setTab(1);
                    setRequiresPin(false);
                    setError('');
                  }}
                  className={`min-h-[38px] whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                    portal === p
                      ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                      : 'text-[#4A6484] hover:text-[#071A33] dark:text-[#93B4D9] dark:hover:text-white'
                  }`}
                >
                  {PORTAL_META[p].label}
                </button>
              ))}
            </div>

            <p className="text-xs leading-relaxed text-[#4A6484] dark:text-[#93B4D9]">
              {tab === 2 && portal === 'customer' ? settings.welcomeMessage : activeMeta.subtitle}
            </p>

            {portal === 'customer' && (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EDF4FC] p-1 dark:bg-[#071A33]">
                <button
                  type="button"
                  onClick={() => {
                    setTab(1);
                    setError('');
                  }}
                  className={`min-h-[40px] whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                    tab === 1
                      ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                      : 'text-[#4A6484] dark:text-[#93B4D9]'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab(2);
                    setError('');
                  }}
                  className={`min-h-[40px] whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                    tab === 2
                      ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                      : 'text-[#4A6484] dark:text-[#93B4D9]'
                  }`}
                >
                  Sign up
                </button>
              </div>
            )}

            {tab === 1 || portal !== 'customer' ? (
              <form onSubmit={handleUnifiedLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                    Username
                  </label>
                  <input
                    required
                    value={lu}
                    onChange={(e) => {
                      setLu(e.target.value);
                      if (requiresPin) setRequiresPin(false);
                    }}
                    autoComplete="username"
                    placeholder={activeMeta.placeholder}
                    className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 text-sm text-[#071A33] outline-none focus:border-[#0066E6] focus:ring-2 focus:ring-[#0066E6]/20 dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                    Password
                  </label>
                  <PasswordInput
                    required
                    value={lp}
                    onChange={(e) => setLp(e.target.value)}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    wrapperClassName="mt-1"
                    className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 text-sm text-[#071A33] outline-none focus:border-[#0066E6] focus:ring-2 focus:ring-[#0066E6]/20 dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                  />
                </div>

                {showPinField && (
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#0066E6] dark:text-[#38BDF8]">
                      <KeyRound className="h-3.5 w-3.5" />
                      Station Access PIN ({portal === 'rider' ? 'Rider' : 'Staff'})
                    </label>
                    <PasswordInput
                      required
                      value={lpin}
                      onChange={(e) => setLpin(e.target.value)}
                      placeholder="Enter Station PIN"
                      toggleLabel="Station PIN"
                      wrapperClassName="mt-1"
                      className="w-full rounded-xl border border-[#0066E6] bg-[#F8FBFF] px-3.5 py-2.5 font-mono text-sm text-[#071A33] outline-none focus:ring-2 focus:ring-[#0066E6]/20 dark:border-[#38BDF8] dark:bg-[#071A33] dark:text-white"
                    />
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] w-full rounded-xl bg-[#0066E6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0052BA] disabled:opacity-50"
                >
                  {loading ? 'Signing in...' : `Sign in as ${activeMeta.label}`}
                </button>
              </form>
            ) : (
              <form onSubmit={handleCustomerSignup} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                    Full name
                  </label>
                  <input
                    required
                    value={rn}
                    onChange={(e) => setRn(e.target.value)}
                    placeholder="Maria Santos"
                    className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                      Username
                    </label>
                    <input
                      required
                      minLength={3}
                      value={ru}
                      onChange={(e) => setRu(e.target.value)}
                      placeholder="maria.s"
                      className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                      Password
                    </label>
                    <PasswordInput
                      required
                      minLength={6}
                      value={rp}
                      onChange={(e) => setRp(e.target.value)}
                      placeholder="6+ chars"
                      wrapperClassName="mt-1"
                      className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                      GCash / Phone
                    </label>
                    <input
                      value={rph}
                      onChange={(e) => setRph(e.target.value)}
                      placeholder="0917 123 4567"
                      className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                      Gallon QR (optional)
                    </label>
                    <input
                      value={rc}
                      onChange={(e) => setRc(e.target.value)}
                      placeholder="PD-1002"
                      className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                    Delivery address
                  </label>
                  <input
                    value={ra}
                    onChange={(e) => setRa(e.target.value)}
                    placeholder="House #, Street, City"
                    className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                  />
                </div>

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] w-full rounded-xl bg-[#0066E6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0052BA] disabled:opacity-50"
                >
                  {loading ? 'Creating account...' : 'Create customer account'}
                </button>
              </form>
            )}

            {!settings.adminClaimed && (
              <div className="flex items-center justify-between border-t border-[#E6EFF8] pt-3 text-xs dark:border-[#183860]">
                <span className="text-[#6A84A3] dark:text-[#7D9CC0]">Setting up this station?</span>
                <button
                  type="button"
                  onClick={() => {
                    setSetupView(true);
                    setError('');
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#0066E6] hover:underline dark:text-[#38BDF8]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Claim Super Admin Setup
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
