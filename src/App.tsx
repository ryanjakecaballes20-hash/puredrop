import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { DashboardView } from './components/DashboardView';
import { GCashModal, type GCashCheckoutTarget } from './components/GCashModal';
import { HomeView } from './components/HomeView';
import { LegalModal } from './components/LegalModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Navbar, type ActiveView } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QRScannerView } from './components/QRScannerView';
import { ReceiptModal } from './components/ReceiptModal';
import type {
  AuditLogEntry,
  Gallon,
  Order,
  PaymentTransaction,
  ProductOption,
  PublicAppSettings,
  User,
} from './types';

const DEFAULT_SETTINGS: PublicAppSettings = {
  stationName: 'Pure Drop Water Station',
  welcomeMessage: 'Sign in to order purified water refills and pay online with GCash.',
  supportPhone: '',
  stationAddress: '',
  requireStaffPin: true,
  adminClaimed: false,
  hasStaffPinConfigured: false,
  hasEnvAdminPasscode: false,
  paymongoEnabled: false,
  paymongoWebhookConfigured: false,
  gcashMerchantName: '',
  gcashMerchantNumber: '',
  androidPackageName: '',
  androidSha256: '',
  adminOpsHalted: false,
  adminOpsHaltReason: '',
  adminOpsHaltedBy: '',
  adminOpsHaltedAt: null,
};

async function safeParseJson(res: Response) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { error: `Server returned an unexpected response (${res.status}).` };
  }
}

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pd_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [view, setView] = useState<ActiveView>('home');
  // Session Bearer token kept strictly in React memory (never persisted in Web Storage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  const [settings, setSettings] = useState<PublicAppSettings>(DEFAULT_SETTINGS);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [gallons, setGallons] = useState<Gallon[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [authOpen, setAuthOpen] = useState<boolean>(false);
  const [authTab, setAuthTab] = useState<1 | 2>(1);
  const [authMode, setAuthMode] = useState<AuthModalMode>('customer');
  const [pendingGallonCode, setPendingGallonCode] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | undefined>(undefined);
  const [queuedQuickCheckout, setQueuedQuickCheckout] = useState<ProductOption | null>(null);

  const [gcashTarget, setGcashTarget] = useState<GCashCheckoutTarget | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  const [pendingPaymongoSession, setPendingPaymongoSession] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('paymongo_session');
    const st = params.get('status');
    return sid && st === 'success' ? sid : null;
  });
  const [bannerType, setBannerType] = useState<'info' | 'error'>('info');
  const [bannerMessage, setBannerMessage] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('paymongo_session');
    const st = params.get('status');
    if (sid && st === 'success') {
      return 'PayMongo payment completed. Sign in to confirm your order receipt.';
    }
    if (sid && st === 'cancelled') {
      return 'PayMongo checkout was cancelled before completion.';
    }
    return null;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('pd_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [dark]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('paymongo_session') || params.has('status')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const loadPublicSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/public');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings);
        if (data.products) setProducts(data.products);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshScopedData = useCallback(
    async (tokenOverride?: string | null) => {
      const activeToken = tokenOverride ?? authToken;
      if (!activeToken) return;
      const res = await fetch('/api/bootstrap', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (!res.ok) return;
      const data = await safeParseJson(res);
      setUsers(data.users || []);
      setGallons(data.gallons || []);
      setOrders(data.orders || []);
      setTransactions(data.transactions || []);
      setAuditLogs(data.auditLogs || []);
      if (data.products) setProducts(data.products);
      if (data.settings) setSettings(data.settings);
    },
    [authToken]
  );

  useEffect(() => {
    loadPublicSettings();
  }, [loadPublicSettings]);

  const verifyPaymongoReturn = useCallback(
    async (sessionId: string, token: string) => {
      try {
        const res = await fetch('/api/payments/paymongo/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId }),
        });
        const data = await res.json();
        if (res.ok) {
          if (data.orders) setOrders(data.orders);
          if (data.transactions) setTransactions(data.transactions);
          if (data.order) setReceiptOrder(data.order);
          setBannerMessage(`GCash payment confirmed for Order ${data.order?.id || ''}.`);
        } else {
          setBannerMessage(data.error || 'Could not verify PayMongo payment status.');
        }
      } catch {
        setBannerMessage('Error confirming PayMongo payment.');
      } finally {
        setPendingPaymongoSession(null);
      }
    },
    []
  );

  function openAuth(tab: 1 | 2, mode: AuthModalMode = 'customer', gallonCode?: string) {
    if (gallonCode) setPendingGallonCode(gallonCode);
    setAuthTab(tab);
    setAuthMode(mode);
    setAuthOpen(true);
  }

  function authHeaders() {
    return {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    };
  }

  function showNotice(msg: string, type: 'info' | 'error' = 'info') {
    setBannerType(type);
    setBannerMessage(msg);
  }

  async function handlePlaceCodOrder(payload: {
    productId: string;
    q: number;
    address: string;
    notes?: string;
  }) {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        productId: payload.productId,
        q: payload.q,
        address: payload.address,
        notes: payload.notes,
        paymentMethod: 'cod',
      }),
    });
    const data = await safeParseJson(res);
    if (!res.ok) throw new Error(data.error || 'Could not place order.');
    setOrders(data.orders);
  }

  async function handleAdvanceOrder(orderId: string) {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      const msg = data.error || 'Could not advance delivery status.';
      showNotice(msg, 'error');
      void refreshScopedData();
      throw new Error(msg);
    }
    if (data.orders) setOrders(data.orders);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }

  async function handleVerifyGCash(orderId: string, decision: 'approve' | 'reject') {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/verify-gcash`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ decision }),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      const msg = data.error || 'Could not verify GCash payment.';
      showNotice(msg, 'error');
      void refreshScopedData();
      throw new Error(msg);
    }
    if (data.orders) setOrders(data.orders);
    if (data.transactions) setTransactions(data.transactions);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }

  async function handleClaimGallon(code: string) {
    const res = await fetch('/api/gallons/claim', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ code }),
    });
    const data = await safeParseJson(res);
    if (res.ok && data.gallons) {
      setGallons(data.gallons);
    }
  }

  async function handleGenerateGallons() {
    const res = await fetch('/api/gallons/generate', {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      const msg = data.error || 'Could not generate QR gallon stickers.';
      showNotice(msg, 'error');
      void refreshScopedData();
      throw new Error(msg);
    }
    if (data.gallons) setGallons(data.gallons);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }

  async function handleAddStaff(payload: {
    username: string;
    password: string;
    name: string;
    role?: 'staff' | 'rider' | 'admin';
  }) {
    const res = await fetch('/api/staff', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      void refreshScopedData();
      throw new Error(data.error || 'Failed to add team member.');
    }
    if (data.users) setUsers(data.users);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }

  async function handleToggleUserStatus(username: string, active: boolean) {
    const res = await fetch(`/api/staff/${encodeURIComponent(username)}/status`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ active }),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      const msg = data.error || 'Could not update account status.';
      showNotice(msg, 'error');
      void refreshScopedData();
      throw new Error(msg);
    }
    if (data.users) setUsers(data.users);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }

  async function handleResetStaffPassword(username: string, newPassword: string) {
    const res = await fetch(`/api/staff/${encodeURIComponent(username)}/reset-password`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ newPassword }),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      const msg = data.error || 'Could not reset password.';
      showNotice(msg, 'error');
      throw new Error(msg);
    }
    if (data.auditLogs) setAuditLogs(data.auditLogs);
    showNotice(`Password updated for ${username}.`, 'info');
  }

  async function handleToggleAdminOps(halted: boolean, reason?: string) {
    const res = await fetch('/api/super-admin/toggle-admin-ops', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ halted, reason }),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      throw new Error(data.error || 'Could not update Admin Operations status.');
    }
    if (data.settings) setSettings(data.settings);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
    showNotice(
      halted
        ? 'All Admin operations have been stopped immediately.'
        : 'Admin operations have been resumed.',
      'info'
    );
  }

  async function handleChangeUserRole(username: string, role: 'admin' | 'staff' | 'rider') {
    const res = await fetch(`/api/super-admin/users/${encodeURIComponent(username)}/role`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ role }),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      const msg = data.error || 'Could not change user role.';
      showNotice(msg, 'error');
      throw new Error(msg);
    }
    if (data.users) setUsers(data.users);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
    const label = role === 'admin' ? 'Admin' : role === 'rider' ? 'Rider' : 'Staff';
    showNotice(`Updated ${username} role to ${label}.`, 'info');
  }

  async function handleUpdateProfile(payload: {
    name: string;
    phone?: string;
    address?: string;
    newUsername?: string;
    currentPassword?: string;
    newPassword?: string;
  }) {
    const res = await fetch('/api/auth/profile', {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!res.ok) throw new Error(data.error || 'Could not update profile.');
    setAuthToken(data.token);
    setUser(data.user);
    await refreshScopedData(data.token);
  }

  async function handleUpdateAdminSettings(payload: {
    stationName?: string;
    welcomeMessage?: string;
    supportPhone?: string;
    stationAddress?: string;
    requireStaffPin?: boolean;
    newStaffPin?: string;
    gcashMerchantName?: string;
    gcashMerchantNumber?: string;
    androidPackageName?: string;
    androidSha256?: string;
  }) {
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      void refreshScopedData();
      throw new Error(data.error || 'Could not update settings.');
    }
    setSettings(data.settings);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }

  async function handleCreateProduct(payload: {
    name: string;
    subtitle: string;
    volume: string;
    price: number;
  }) {
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      void refreshScopedData();
      throw new Error(data.error || 'Could not add product.');
    }
    if (data.products) setProducts(data.products);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }

  async function handleUpdateProduct(
    id: string,
    payload: {
      name?: string;
      subtitle?: string;
      volume?: string;
      price?: number;
      active?: boolean;
    }
  ) {
    const res = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      const msg = data.error || 'Could not update product.';
      showNotice(msg, 'error');
      void refreshScopedData();
      throw new Error(msg);
    }
    if (data.products) setProducts(data.products);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }

  async function handleExportBackup() {
    if (!authToken) return;
    const res = await fetch('/api/admin/export-backup', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      const data = await safeParseJson(res);
      const msg = data.error || 'Could not export database backup.';
      showNotice(msg, 'error');
      void refreshScopedData();
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `puredrop-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleAuthSuccess(payload: {
    token: string;
    user: User;
    gallons?: Gallon[];
    settings?: PublicAppSettings;
  }) {
    setAuthToken(payload.token);
    setUser(payload.user);
    if (payload.gallons) setGallons(payload.gallons);
    if (payload.settings) setSettings(payload.settings);
    setAuthOpen(false);

    if (pendingGallonCode && payload.user.r === 'customer') {
      await fetch('/api/gallons/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${payload.token}`,
        },
        body: JSON.stringify({ code: pendingGallonCode }),
      });
      setPendingGallonCode(null);
    }

    await refreshScopedData(payload.token);

    if (pendingPaymongoSession) {
      await verifyPaymongoReturn(pendingPaymongoSession, payload.token);
    }

    if (queuedQuickCheckout) {
      setSelectedProductId(queuedQuickCheckout.id);
      if (payload.user.r === 'customer' && payload.user.a) {
        setGcashTarget({
          orderDraft: {
            productId: queuedQuickCheckout.id,
            q: 1,
            address: payload.user.a,
          },
          amount: queuedQuickCheckout.price,
          label: `1 × ${queuedQuickCheckout.name}`,
        });
      }
      setQueuedQuickCheckout(null);
    }

    setView('dash');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleQuickSelectProduct(product: ProductOption) {
    setSelectedProductId(product.id);
    if (!user) {
      setQueuedQuickCheckout(product);
      openAuth(1, 'customer');
      return;
    }
    if (user.r === 'customer' && user.a) {
      setGcashTarget({
        orderDraft: {
          productId: product.id,
          q: 1,
          address: user.a,
        },
        amount: product.price,
        label: `1 × ${product.name}`,
      });
    }
    setView('dash');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleNavigate(next: ActiveView) {
    if (next === 'dash' && !user) {
      openAuth(1, 'customer');
      return;
    }
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setUsers([]);
    setGallons([]);
    setOrders([]);
    setTransactions([]);
    setAuditLogs([]);
    setBannerMessage(null);
    setView('home');
    void loadPublicSettings();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        view={view}
        user={user}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
        onNavigate={handleNavigate}
        onOpenAuth={(t) => openAuth(t, 'customer')}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-8 sm:px-6 sm:py-10 md:pb-10">
        {bannerMessage && (
          <div
            className={`mb-6 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
              bannerType === 'error'
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
                : 'border-[#BAE0FF] bg-[#EDF6FF] text-[#0055C4] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-[#7DD3FC]'
            }`}
          >
            <div className="flex items-center gap-2">
              {bannerType === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{bannerMessage}</span>
            </div>
            <div className="flex items-center gap-2">
              {pendingPaymongoSession && !user && (
                <button
                  type="button"
                  onClick={() => openAuth(1, 'customer')}
                  className="rounded-lg bg-[#0066E6] px-3 py-1 text-xs font-semibold text-white"
                >
                  Sign In
                </button>
              )}
              <button
                type="button"
                onClick={() => setBannerMessage(null)}
                aria-label="Dismiss notification"
                className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-64 animate-pulse rounded-3xl bg-[#E6EFF8] dark:bg-[#0B2240]" />
            <div className="h-32 animate-pulse rounded-2xl bg-[#E6EFF8] dark:bg-[#0B2240]" />
          </div>
        ) : view === 'home' ? (
          <HomeView
            user={user}
            settings={settings}
            products={products}
            onGoScan={() => handleNavigate('scan')}
            onGoDash={() => handleNavigate('dash')}
            onOpenAuth={(t, mode) => openAuth(t, mode)}
            onQuickSelectProduct={handleQuickSelectProduct}
            onOpenLegal={(doc) => setLegalDoc(doc)}
          />
        ) : view === 'scan' ? (
          <QRScannerView
            user={user}
            authToken={authToken}
            onClaimGallon={handleClaimGallon}
            onRequireAuth={(t, code) => openAuth(t, 'customer', code)}
          />
        ) : user ? (
          <DashboardView
            user={user}
            users={users}
            gallons={gallons}
            orders={orders}
            transactions={transactions}
            products={products}
            auditLogs={auditLogs}
            settings={settings}
            initialProductId={selectedProductId}
            onStartGCashCheckout={(target) => setGcashTarget(target)}
            onPlaceCodOrder={handlePlaceCodOrder}
            onAdvanceOrder={handleAdvanceOrder}
            onVerifyGCash={handleVerifyGCash}
            onGenerateGallons={handleGenerateGallons}
            onAddStaff={handleAddStaff}
            onToggleUserStatus={handleToggleUserStatus}
            onResetStaffPassword={handleResetStaffPassword}
            onToggleAdminOps={handleToggleAdminOps}
            onChangeUserRole={handleChangeUserRole}
            onUpdateProfile={handleUpdateProfile}
            onUpdateAdminSettings={handleUpdateAdminSettings}
            onCreateProduct={handleCreateProduct}
            onUpdateProduct={handleUpdateProduct}
            onExportBackup={handleExportBackup}
            onGoScan={() => handleNavigate('scan')}
            onViewReceipt={(order) => setReceiptOrder(order)}
          />
        ) : null}
      </main>

      <MobileBottomNav
        view={view}
        user={user}
        onNavigate={handleNavigate}
        onOpenAuth={() => openAuth(1, 'customer')}
      />

      <OfflineIndicator />

      <AuthModal
        open={authOpen}
        initialTab={authTab}
        initialMode={authMode}
        pendingGallonCode={pendingGallonCode}
        settings={settings}
        onClose={() => {
          setAuthOpen(false);
          setQueuedQuickCheckout(null);
        }}
        onSuccess={handleAuthSuccess}
      />

      <GCashModal
        target={gcashTarget}
        settings={settings}
        authToken={authToken}
        defaultMobile={user?.ph}
        onClose={() => setGcashTarget(null)}
        onDirectComplete={({ orders: updatedOrders, transactions: updatedTxns }) => {
          setOrders(updatedOrders);
          setTransactions(updatedTxns);
        }}
      />

      <ReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} />

      <LegalModal
        doc={legalDoc}
        settings={settings}
        onSwitchDoc={(doc) => setLegalDoc(doc)}
        onClose={() => setLegalDoc(null)}
      />
    </div>
  );
}
