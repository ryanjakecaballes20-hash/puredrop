import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  KeyRound,
  OctagonX,
  Package,
  Play,
  Plus,
  Printer,
  QrCode,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserCog,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { GCashCheckoutTarget } from './GCashModal';
import { OrderCard } from './OrderCard';
import { PasswordInput } from './PasswordInput';
import { QrCodeSvg } from './QrCodeSvg';
import type {
  AuditLogEntry,
  Gallon,
  Order,
  PaymentMethod,
  PaymentTransaction,
  ProductOption,
  PublicAppSettings,
  User,
} from '../types';

interface DashboardViewProps {
  user: User;
  users: User[];
  gallons: Gallon[];
  orders: Order[];
  transactions: PaymentTransaction[];
  products: ProductOption[];
  auditLogs: AuditLogEntry[];
  settings: PublicAppSettings;
  initialProductId?: string;
  onStartGCashCheckout: (target: GCashCheckoutTarget) => void;
  onPlaceCodOrder: (payload: {
    productId: string;
    q: number;
    address: string;
    notes?: string;
  }) => Promise<void>;
  onAdvanceOrder: (orderId: string) => Promise<void>;
  onVerifyGCash: (orderId: string, decision: 'approve' | 'reject') => Promise<void>;
  onGenerateGallons: () => Promise<void>;
  onAddStaff: (payload: {
    username: string;
    password: string;
    name: string;
    role?: 'staff' | 'rider' | 'admin';
  }) => Promise<void>;
  onToggleUserStatus: (username: string, active: boolean) => Promise<void>;
  onResetStaffPassword: (username: string, newPassword: string) => Promise<void>;
  onToggleAdminOps: (halted: boolean, reason?: string) => Promise<void>;
  onChangeUserRole: (username: string, role: 'admin' | 'staff' | 'rider') => Promise<void>;
  onUpdateProfile: (payload: {
    name: string;
    phone?: string;
    address?: string;
    newUsername?: string;
    currentPassword?: string;
    newPassword?: string;
  }) => Promise<void>;
  onUpdateAdminSettings: (payload: {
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
  }) => Promise<void>;
  onCreateProduct: (payload: {
    name: string;
    subtitle: string;
    volume: string;
    price: number;
  }) => Promise<void>;
  onUpdateProduct: (
    id: string,
    payload: {
      name?: string;
      subtitle?: string;
      volume?: string;
      price?: number;
      active?: boolean;
    }
  ) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onGoScan: () => void;
  onViewReceipt: (order: Order) => void;
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  users,
  gallons,
  orders,
  transactions,
  products,
  auditLogs,
  settings,
  initialProductId,
  onStartGCashCheckout,
  onPlaceCodOrder,
  onAdvanceOrder,
  onVerifyGCash,
  onGenerateGallons,
  onAddStaff,
  onToggleUserStatus,
  onResetStaffPassword,
  onToggleAdminOps,
  onChangeUserRole,
  onUpdateProfile,
  onUpdateAdminSettings,
  onCreateProduct,
  onUpdateProduct,
  onExportBackup,
  onGoScan,
  onViewReceipt,
}) => {
  const activeProducts = products.filter((p) => p.active !== false);
  const [productId, setProductId] = useState(initialProductId || activeProducts[0]?.id || '');
  const [qty, setQty] = useState(1);
  const [address, setAddress] = useState(user.a || '');
  const [notes, setNotes] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('gcash');
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState('');

  const [custTab, setCustTab] = useState<'orders' | 'account'>('orders');
  const [staffTab, setStaffTab] = useState<'queue' | 'account'>('queue');
  const [staffFilter, setStaffFilter] = useState<'all' | 'active' | 'out' | 'verify' | 'delivered'>('all');

  const isSuperAdmin = user.r === 'super_admin';
  const isAdminHalted = user.r === 'admin' && settings.adminOpsHalted;

  const [adminTab, setAdminTab] = useState<
    'monitor' | 'orders' | 'transactions' | 'products' | 'stickers' | 'team' | 'payments' | 'security'
  >(user.r === 'super_admin' ? 'monitor' : 'orders');

  // Super Admin Monitor & Control state
  const [haltReason, setHaltReason] = useState(settings.adminOpsHaltReason || '');
  const [haltBusy, setHaltBusy] = useState(false);
  const [haltMsg, setHaltMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [auditFilter, setAuditFilter] = useState<'all' | 'super_admin' | 'admin' | 'staff' | 'rider' | 'customer'>('all');
  const [opsError, setOpsError] = useState<string | null>(null);

  // Team creation state
  const [staffUser, setStaffUser] = useState('');
  const [staffPass, setStaffPass] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<'staff' | 'rider' | 'admin'>('staff');
  const [staffMsg, setStaffMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [resetPwd, setResetPwd] = useState('');

  // Account & Profile state
  const [profName, setProfName] = useState(user.n);
  const [profUsername, setProfUsername] = useState(user.u);
  const [profPhone, setProfPhone] = useState(user.ph || '');
  const [profAddress, setProfAddress] = useState(user.a || '');
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [profMsg, setProfMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [profBusy, setProfBusy] = useState(false);

  // Admin Payments & Gateway settings
  const [merchantName, setMerchantName] = useState(settings.gcashMerchantName || settings.stationName);
  const [merchantNum, setMerchantNum] = useState(settings.gcashMerchantNumber || '');
  const [payMsg, setPayMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Admin Security & Play Store settings
  const [setStationName, setSetStationName] = useState(settings.stationName);
  const [setWelcomeMsg, setSetWelcomeMsg] = useState(settings.welcomeMessage);
  const [setSupportPhone, setSetSupportPhone] = useState(settings.supportPhone || '');
  const [setStationAddress, setSetStationAddress] = useState(settings.stationAddress || '');
  const [setReqPin, setSetReqPin] = useState(settings.requireStaffPin);
  const [setNewPin, setSetNewPin] = useState('');
  const [setPkgName, setSetPkgName] = useState(settings.androidPackageName || '');
  const [setSha256, setSetSha256] = useState(settings.androidSha256 || '');
  const [secMsg, setSecMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [secBusy, setSecBusy] = useState(false);

  // Admin Products state
  const [newProdName, setNewProdName] = useState('');
  const [newProdSub, setNewProdSub] = useState('');
  const [newProdVol, setNewProdVol] = useState('18.9 L');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [prodMsg, setProdMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editingPrice, setEditingPrice] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialProductId) {
      setProductId(initialProductId);
    } else if (!activeProducts.some((p) => p.id === productId) && activeProducts[0]) {
      setProductId(activeProducts[0].id);
    }
  }, [initialProductId, activeProducts, productId]);

  useEffect(() => {
    setProfName(user.n);
    setProfUsername(user.u);
    setProfPhone(user.ph || '');
    setProfAddress(user.a || '');
    setAdminTab(user.r === 'super_admin' ? 'monitor' : 'orders');
    setOpsError(null);
  }, [user]);

  useEffect(() => {
    setMerchantName(settings.gcashMerchantName || settings.stationName);
    setMerchantNum(settings.gcashMerchantNumber || '');
    setSetStationName(settings.stationName);
    setSetWelcomeMsg(settings.welcomeMessage);
    setSetSupportPhone(settings.supportPhone || '');
    setSetStationAddress(settings.stationAddress || '');
    setSetReqPin(settings.requireStaffPin);
    setSetPkgName(settings.androidPackageName || '');
    setSetSha256(settings.androidSha256 || '');
    if (settings.adminOpsHaltReason) {
      setHaltReason(settings.adminOpsHaltReason);
    }
  }, [settings]);

  const selectedProduct =
    activeProducts.find((p) => p.id === productId) || activeProducts[0];
  const orderTotal = selectedProduct ? selectedProduct.price * qty : 0;

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setOrderError('');
    if (!selectedProduct) {
      setOrderError('No active products available.');
      return;
    }
    if (!address.trim()) {
      setOrderError('Please enter your complete delivery address.');
      return;
    }
    setOrderBusy(true);
    try {
      if (payMethod === 'gcash') {
        onStartGCashCheckout({
          orderDraft: {
            productId: selectedProduct.id,
            q: qty,
            address: address.trim(),
            notes: notes.trim() || undefined,
          },
          amount: orderTotal,
          label: `${qty} × ${selectedProduct.name}`,
        });
      } else {
        await onPlaceCodOrder({
          productId: selectedProduct.id,
          q: qty,
          address: address.trim(),
          notes: notes.trim() || undefined,
        });
        setNotes('');
      }
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setOrderBusy(false);
    }
  }

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setProfMsg(null);
    setProfBusy(true);
    try {
      await onUpdateProfile({
        name: profName.trim(),
        newUsername: profUsername.trim(),
        phone: profPhone.trim(),
        address: profAddress.trim(),
        currentPassword: newPwd ? curPwd : undefined,
        newPassword: newPwd || undefined,
      });
      setCurPwd('');
      setNewPwd('');
      setProfMsg({ ok: true, text: 'Account settings updated.' });
    } catch (err) {
      setProfMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not update profile.',
      });
    } finally {
      setProfBusy(false);
    }
  }

  async function handleSavePaymentSettings(e: React.FormEvent) {
    e.preventDefault();
    setPayMsg(null);
    setPayBusy(true);
    try {
      await onUpdateAdminSettings({
        gcashMerchantName: merchantName.trim(),
        gcashMerchantNumber: merchantNum.trim(),
      });
      setPayMsg({ ok: true, text: 'Merchant GCash details saved.' });
    } catch (err) {
      setPayMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save merchant GCash details.',
      });
    } finally {
      setPayBusy(false);
    }
  }

  async function handleSaveSecuritySettings(e: React.FormEvent) {
    e.preventDefault();
    setSecMsg(null);
    setSecBusy(true);
    try {
      await onUpdateAdminSettings({
        stationName: setStationName.trim(),
        welcomeMessage: setWelcomeMsg.trim(),
        supportPhone: setSupportPhone.trim(),
        stationAddress: setStationAddress.trim(),
        requireStaffPin: setReqPin,
        newStaffPin: setNewPin.trim() || undefined,
        androidPackageName: setPkgName.trim(),
        androidSha256: setSha256.trim(),
      });
      setSetNewPin('');
      setSecMsg({ ok: true, text: 'Station branding, security policy, and Play Store links saved.' });
    } catch (err) {
      setSecMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not save settings.',
      });
    } finally {
      setSecBusy(false);
    }
  }

  const profileEditor = (
    <form
      onSubmit={handleProfileSave}
      className="space-y-4 rounded-2xl border border-[#DCE8F5] bg-white p-6 dark:border-[#1E4068] dark:bg-[#0B2240]"
    >
      <div className="flex items-center gap-2">
        <UserCog className="h-5 w-5 text-[#0066E6] dark:text-[#38BDF8]" />
        <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
          Account &amp; Password
        </h2>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
            Display Name
          </label>
          <input
            required
            value={profName}
            onChange={(e) => setProfName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
            Username
          </label>
          <input
            required
            minLength={3}
            value={profUsername}
            onChange={(e) => setProfUsername(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
          />
        </div>

        {user.r === 'customer' && (
          <>
            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                GCash / Mobile Number
              </label>
              <input
                value={profPhone}
                onChange={(e) => setProfPhone(e.target.value)}
                placeholder="0917 123 4567"
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Default Delivery Address
              </label>
              <input
                value={profAddress}
                onChange={(e) => setProfAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>
          </>
        )}
      </div>

      <div className="border-t border-[#E6EFF8] pt-4 dark:border-[#183860]">
        <p className="text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
          Change Password (optional)
        </p>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-[#6A84A3] dark:text-[#7D9CC0]">
              Current Password
            </label>
            <PasswordInput
              value={curPwd}
              onChange={(e) => setCurPwd(e.target.value)}
              placeholder="Required to change password"
              toggleLabel="current password"
              wrapperClassName="mt-1"
              className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#6A84A3] dark:text-[#7D9CC0]">
              New Password ({user.r === 'admin' || user.r === 'super_admin' ? '8+' : '6+'} chars)
            </label>
            <PasswordInput
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="Leave blank to keep current"
              toggleLabel="new password"
              wrapperClassName="mt-1"
              className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
            />
          </div>
        </div>
      </div>

      {profMsg && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            profMsg.ok
              ? 'border-[#BAE0FF] bg-[#EDF6FF] text-[#0055C4] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-[#7DD3FC]'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {profMsg.text}
        </div>
      )}

      <button
        type="submit"
        disabled={profBusy}
        className="min-h-[44px] rounded-xl bg-[#0066E6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0052BA] disabled:opacity-50"
      >
        {profBusy ? 'Saving...' : 'Save Account Changes'}
      </button>
    </form>
  );

  // =========================================================================
  // CUSTOMER DASHBOARD
  // =========================================================================
  if (user.r === 'customer') {
    const myOrders = orders.filter((o) => o.u === user.u).slice().reverse();
    const myGallons = gallons.filter((g) => g.o === user.u);

    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#071A33] dark:text-white">
              Welcome, {user.n}
            </h1>
            <p className="mt-1 text-sm text-[#4A6484] dark:text-[#93B4D9]">
              Order refills via GCash or Cash on Delivery, track deliveries, or manage your account.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[#EDF4FC] p-1 dark:bg-[#0B2240]">
            <button
              type="button"
              onClick={() => setCustTab('orders')}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                custTab === 'orders'
                  ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                  : 'text-[#4A6484] dark:text-[#93B4D9]'
              }`}
            >
              Orders &amp; Checkout
            </button>
            <button
              type="button"
              onClick={() => setCustTab('account')}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                custTab === 'account'
                  ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                  : 'text-[#4A6484] dark:text-[#93B4D9]'
              }`}
            >
              Account &amp; Password
            </button>
          </div>
        </div>

        {custTab === 'account' ? (
          profileEditor
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleCheckoutSubmit}
              className="space-y-5 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-5 dark:border-[#1E4068] dark:bg-[#0B2240]"
            >
              <div>
                <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                  Order &amp; Checkout
                </h2>
                <p className="text-xs text-[#4A6484] dark:text-[#93B4D9]">
                  Choose your water selection and complete payment.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Water Selection
                </label>
                <select
                  value={selectedProduct?.id || ''}
                  onChange={(e) => setProductId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                >
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — ₱{p.price.toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                    className="mt-1.5 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                    Delivery Address
                  </label>
                  <input
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House #, Street, Barangay, City"
                    className="mt-1.5 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Delivery Instructions (Optional)
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Gate code or drop-off note"
                  className="mt-1.5 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2.5 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Payment Method
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPayMethod('gcash')}
                    className={`flex min-h-[52px] items-center gap-2 rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-colors ${
                      payMethod === 'gcash'
                        ? 'border-[#007DFE] bg-[#EDF6FF] text-[#0055C4] dark:border-[#38BDF8] dark:bg-[#0F315C] dark:text-white'
                        : 'border-[#DCE8F5] bg-white text-[#4A6484] hover:bg-[#F5F9FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-[#93B4D9]'
                    }`}
                  >
                    <Wallet className="h-4 w-4 shrink-0 text-[#007DFE] dark:text-[#38BDF8]" />
                    <div>
                      <div>GCash Payment</div>
                      <div className="text-[11px] font-normal opacity-80">Gateway / Direct</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPayMethod('cod')}
                    className={`flex min-h-[52px] items-center gap-2 rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-colors ${
                      payMethod === 'cod'
                        ? 'border-[#071A33] bg-[#F1F6FC] text-[#071A33] dark:border-[#38BDF8] dark:bg-[#0F315C] dark:text-white'
                        : 'border-[#DCE8F5] bg-white text-[#4A6484] hover:bg-[#F5F9FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-[#93B4D9]'
                    }`}
                  >
                    <CreditCard className="h-4 w-4 shrink-0" />
                    <div>
                      <div>Cash on Delivery</div>
                      <div className="text-[11px] font-normal opacity-80">Pay rider later</div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E6EFF8] pt-4 dark:border-[#183860]">
                <span className="text-sm text-[#4A6484] dark:text-[#93B4D9]">Total Amount</span>
                <span className="font-mono text-2xl font-bold tabular-nums text-[#071A33] dark:text-white">
                  ₱{orderTotal.toFixed(2)}
                </span>
              </div>

              {orderError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {orderError}
                </div>
              )}

              <button
                type="submit"
                disabled={orderBusy || !selectedProduct}
                className={`min-h-[48px] w-full rounded-xl px-4 py-3 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                  payMethod === 'gcash'
                    ? 'bg-[#007DFE] hover:bg-[#0066D6]'
                    : 'bg-[#071A33] hover:bg-[#0F315C] dark:bg-[#0066E6] dark:hover:bg-[#0052BA]'
                }`}
              >
                {orderBusy
                  ? 'Submitting...'
                  : payMethod === 'gcash'
                    ? `Pay with GCash (₱${orderTotal.toFixed(2)})`
                    : `Place Cash on Delivery Order (₱${orderTotal.toFixed(2)})`}
              </button>
            </form>

            <div className="space-y-6 lg:col-span-7">
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                  My Deliveries
                </h2>
                {myOrders.length > 0 ? (
                  myOrders.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      onPayWithGCash={(o) =>
                        onStartGCashCheckout({
                          orderId: o.id,
                          amount: o.totalAmount,
                          label: `${o.q} × ${o.productName}`,
                        })
                      }
                      onViewReceipt={onViewReceipt}
                    />
                  ))
                ) : (
                  <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 text-sm text-[#4A6484] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-[#93B4D9]">
                    No orders yet. Place your first purified water order on the left.
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                      My Linked Gallons
                    </h2>
                    <p className="text-xs text-[#4A6484] dark:text-[#93B4D9]">
                      Registered containers linked via QR lid scan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onGoScan}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE8F5] bg-[#F8FBFF] px-3.5 py-2 text-xs font-semibold text-[#071A33] hover:bg-[#EBF4FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white dark:hover:bg-[#133258]"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Scan Gallon
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  {myGallons.length > 0 ? (
                    myGallons.map((g) => (
                      <span
                        key={g.c}
                        className="font-mono text-sm font-semibold text-[#0066E6] dark:text-[#38BDF8]"
                      >
                        {g.c}
                      </span>
                    ))
                  ) : (
                    <p className="text-sm text-[#4A6484] dark:text-[#93B4D9]">
                      No gallons linked yet — scan the sticker on your gallon lid.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // STAFF & RIDER DISPATCH PANEL
  // =========================================================================
  if (user.r === 'staff' || user.r === 'rider') {
    const isRider = user.r === 'rider';
    const awaitingVerifyCount = orders.filter(
      (o) => o.paymentStatus === 'awaiting_verification'
    ).length;
    const outCount = orders.filter((o) => o.s === 2).length;

    const filtered = orders
      .slice()
      .reverse()
      .filter((o) => {
        if (staffFilter === 'active') return o.s < 3;
        if (staffFilter === 'out') return o.s === 2;
        if (staffFilter === 'verify') return o.paymentStatus === 'awaiting_verification';
        if (staffFilter === 'delivered') return o.s === 3;
        return true;
      });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#071A33] dark:text-white">
              {isRider ? 'Rider Delivery Panel' : 'Staff Dispatch Panel'}
            </h1>
            <p className="mt-1 text-sm text-[#4A6484] dark:text-[#93B4D9]">
              {isRider
                ? 'View customer delivery addresses, advance orders Out for delivery or Delivered, and confirm GCash payments.'
                : 'Advance delivery stages and verify incoming GCash transfers against your station GCash app.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[#EDF4FC] p-1 dark:bg-[#0B2240]">
            <button
              type="button"
              onClick={() => setStaffTab('queue')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                staffTab === 'queue'
                  ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                  : 'text-[#4A6484] dark:text-[#93B4D9]'
              }`}
            >
              Delivery Queue
            </button>
            <button
              type="button"
              onClick={() => setStaffTab('account')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                staffTab === 'account'
                  ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                  : 'text-[#4A6484] dark:text-[#93B4D9]'
              }`}
            >
              My Account
            </button>
          </div>
        </div>

        {staffTab === 'account' ? (
          profileEditor
        ) : (
          <>
            <div className="inline-flex flex-wrap rounded-xl bg-[#EDF4FC] p-1 dark:bg-[#0B2240]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  {
                    id: 'out',
                    label: outCount > 0 ? `Out for delivery (${outCount})` : 'Out for delivery',
                  },
                  {
                    id: 'verify',
                    label:
                      awaitingVerifyCount > 0
                        ? `Verify GCash (${awaitingVerifyCount})`
                        : 'Verify GCash',
                  },
                  { id: 'delivered', label: 'Delivered' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStaffFilter(tab.id)}
                  className={`min-h-[36px] whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    staffFilter === tab.id
                      ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                      : 'text-[#4A6484] dark:text-[#93B4D9]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {filtered.length > 0 ? (
                filtered.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    staffView
                    onAdvance={onAdvanceOrder}
                    onVerifyGCash={(id, d) => {
                      void onVerifyGCash(id, d);
                    }}
                    onPayWithGCash={(o) =>
                      onStartGCashCheckout({
                        orderId: o.id,
                        amount: o.totalAmount,
                        label: `${o.q} × ${o.productName}`,
                      })
                    }
                    onViewReceipt={onViewReceipt}
                  />
                ))
              ) : (
                <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 text-sm text-[#4A6484] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-[#93B4D9]">
                  No matching deliveries in this queue.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  // =========================================================================
  // SUPER ADMIN & ADMIN CONSOLE
  // =========================================================================
  const totalSales = orders.reduce((s, o) => s + o.totalAmount, 0);
  const gcashPaidSales = orders
    .filter((o) => o.paymentStatus === 'paid')
    .reduce((s, o) => s + o.totalAmount, 0);
  const codTotalSales = orders
    .filter((o) => o.paymentMethod === 'cod')
    .reduce((s, o) => s + o.totalAmount, 0);
  const awaitingCount = orders.filter((o) => o.paymentStatus === 'awaiting_verification').length;
  const inProgressCount = orders.filter((o) => o.s < 3).length;

  const adminAccounts = users.filter((u) => u.r === 'admin');
  const staffAccounts = users.filter((u) => u.r === 'staff');
  const riderAccounts = users.filter((u) => u.r === 'rider');
  const customerAccounts = users.filter((u) => u.r === 'customer');
  const superAdminAccounts = users.filter((u) => u.r === 'super_admin');
  const claimedGallonsCount = gallons.filter((g) => Boolean(g.o)).length;

  async function runSafeAction(fn: () => Promise<void>) {
    setOpsError(null);
    try {
      await fn();
    } catch (err) {
      setOpsError(err instanceof Error ? err.message : 'Operation failed.');
    }
  }

  async function handleToggleOpsSubmit(nextHalted: boolean) {
    setHaltMsg(null);
    setHaltBusy(true);
    try {
      await onToggleAdminOps(nextHalted, haltReason.trim());
      setHaltMsg({
        ok: true,
        text: nextHalted
          ? 'All Admin operations have been stopped. Admins are blocked from making changes until resumed.'
          : 'Admin operations have been resumed.',
      });
    } catch (err) {
      setHaltMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not update Admin operations status.',
      });
    } finally {
      setHaltBusy(false);
    }
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setStaffMsg(null);
    const chosenRole =
      !isSuperAdmin && staffRole === 'admin' ? 'staff' : staffRole;
    try {
      await onAddStaff({
        username: staffUser.trim(),
        password: staffPass,
        name: staffName.trim(),
        role: chosenRole,
      });
      const createdRoleLabel =
        chosenRole === 'admin' ? 'Admin' : chosenRole === 'rider' ? 'Rider' : 'Staff';
      setStaffUser('');
      setStaffPass('');
      setStaffName('');
      setStaffRole('staff');
      setStaffMsg({
        ok: true,
        text: `${createdRoleLabel} account created with encrypted credentials.`,
      });
    } catch (err) {
      setStaffMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to create team account.',
      });
    }
  }

  async function handleAddProductSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProdMsg(null);
    const parsedPrice = Number(newProdPrice);
    if (!newProdName.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setProdMsg({ ok: false, text: 'Enter a valid product name and positive PHP price.' });
      return;
    }
    try {
      await onCreateProduct({
        name: newProdName.trim(),
        subtitle: newProdSub.trim(),
        volume: newProdVol.trim() || '18.9 L',
        price: parsedPrice,
      });
      setNewProdName('');
      setNewProdSub('');
      setNewProdVol('18.9 L');
      setNewProdPrice('');
      setProdMsg({ ok: true, text: 'Product added to live catalog.' });
    } catch (err) {
      setProdMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not add product.',
      });
    }
  }

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/paymongo`
      : '/api/webhooks/paymongo';

  const consoleTabs = [
    ...(isSuperAdmin ? [{ id: 'monitor', label: 'Super Admin Monitor' }] : []),
    { id: 'orders', label: awaitingCount > 0 ? `Orders (${awaitingCount})` : 'Orders' },
    { id: 'transactions', label: 'GCash Ledger' },
    { id: 'products', label: 'Products' },
    { id: 'stickers', label: 'QR Stickers' },
    { id: 'team', label: 'Team' },
    { id: 'payments', label: 'Payments' },
    { id: 'security', label: 'App & Security' },
  ];

  const filteredAuditLogs =
    auditFilter === 'all'
      ? auditLogs
      : auditLogs.filter((log) => log.actorRole === auditFilter);

  return (
    <div className="space-y-8">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#071A33] dark:text-white">
            {isSuperAdmin ? 'Super Admin Operations & Control' : 'Admin Operations Console'}
          </h1>
          <p className="mt-1 text-sm text-[#4A6484] dark:text-[#93B4D9]">
            {isSuperAdmin
              ? 'Monitor overall station activity, stop or resume Admin operations anytime, and oversee orders, GCash, and team accounts.'
              : 'Live orders, GCash settlements, product catalog, QR stickers, staff roles, and Play Store configuration.'}
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl bg-[#EDF4FC] p-1 dark:bg-[#0B2240]">
          {consoleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAdminTab(t.id as typeof adminTab)}
              className={`min-h-[38px] whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                adminTab === t.id
                  ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                  : 'text-[#4A6484] dark:text-[#93B4D9]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Prominent Alert Banner for Admins when Super Admin stops Admin Operations */}
      {isAdminHalted && (
        <div className="no-print flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-red-900 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-200">
          <OctagonX className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="text-sm font-bold">
              Admin Operations Stopped by Super Admin
            </p>
            <p>
              Stopped by <span className="font-mono font-semibold">{settings.adminOpsHaltedBy || 'Super Admin'}</span>
              {settings.adminOpsHaltedAt
                ? ` on ${new Date(settings.adminOpsHaltedAt).toLocaleString()}`
                : ''}
              . Reason: <span className="font-semibold">{settings.adminOpsHaltReason || 'No reason provided'}</span>
            </p>
            <p className="opacity-85">
              You can view records in read-only mode, but advancing orders, confirming GCash payments, modifying products, generating QR stickers, managing staff, and changing settings are locked until Super Admin resumes operations.
            </p>
          </div>
        </div>
      )}

      {opsError && (
        <div className="no-print rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          {opsError}
        </div>
      )}

      {/* 4-column KPI Strip */}
      <div className="no-print grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DCE8F5] bg-white p-5 dark:border-[#1E4068] dark:bg-[#0B2240]">
          <p className="text-xs font-medium text-[#4A6484] dark:text-[#93B4D9]">Total Orders</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#071A33] dark:text-white">
            {orders.length}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8F5] bg-white p-5 dark:border-[#1E4068] dark:bg-[#0B2240]">
          <p className="text-xs font-medium text-[#4A6484] dark:text-[#93B4D9]">Active Deliveries</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#0066E6] dark:text-[#38BDF8]">
            {inProgressCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8F5] bg-white p-5 dark:border-[#1E4068] dark:bg-[#0B2240]">
          <p className="text-xs font-medium text-[#4A6484] dark:text-[#93B4D9]">GCash Verified Paid</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#007DFE] dark:text-[#38BDF8]">
            ₱{gcashPaidSales.toFixed(0)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8F5] bg-white p-5 dark:border-[#1E4068] dark:bg-[#0B2240]">
          <p className="text-xs font-medium text-[#4A6484] dark:text-[#93B4D9]">Total Order Volume</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#071A33] dark:text-white">
            ₱{totalSales.toFixed(0)}
          </p>
        </div>
      </div>

      {adminTab === 'monitor' && isSuperAdmin && (
        <div className="space-y-6">
          {/* Global Admin Operations Kill-Switch + Instant Admin Control */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert
                    className={`h-5 w-5 ${
                      settings.adminOpsHalted
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-[#0066E6] dark:text-[#38BDF8]'
                    }`}
                  />
                  <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                    Admin Operations Kill-Switch
                  </h2>
                </div>
                <span
                  className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold ${
                    settings.adminOpsHalted
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                      : 'bg-[#EDF6FF] text-[#0055C4] dark:bg-[#0D2A4D] dark:text-[#38BDF8]'
                  }`}
                >
                  {settings.adminOpsHalted ? 'ADMIN OPS STOPPED' : 'ADMIN OPS ACTIVE'}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[#4A6484] dark:text-[#93B4D9]">
                Immediately halt all regular Admin accounts from modifying orders, verifying GCash payments, changing pricing, issuing QR stickers, or altering settings. Super Admin stays active and can resume anytime.
              </p>

              {settings.adminOpsHalted && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200">
                  Stopped by <span className="font-mono font-semibold">{settings.adminOpsHaltedBy}</span>
                  {settings.adminOpsHaltedAt
                    ? ` · ${new Date(settings.adminOpsHaltedAt).toLocaleString()}`
                    : ''}
                  {settings.adminOpsHaltReason ? ` — “${settings.adminOpsHaltReason}”` : ''}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Operational Reason (shown to Admins when stopped)
                </label>
                <input
                  value={haltReason}
                  onChange={(e) => setHaltReason(e.target.value)}
                  placeholder="e.g. Shift cash reconciliation or price audit"
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>

              {haltMsg && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    haltMsg.ok
                      ? 'border-[#BAE0FF] bg-[#EDF6FF] text-[#0055C4] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-[#7DD3FC]'
                      : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                  }`}
                >
                  {haltMsg.text}
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                {!settings.adminOpsHalted ? (
                  <button
                    type="button"
                    disabled={haltBusy}
                    onClick={() => void handleToggleOpsSubmit(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                  >
                    <OctagonX className="h-4 w-4" />
                    {haltBusy ? 'Stopping...' : 'Stop All Admin Operations'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={haltBusy}
                    onClick={() => void handleToggleOpsSubmit(false)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0066E6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0052BA] disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" />
                    {haltBusy ? 'Resuming...' : 'Resume Admin Operations'}
                  </button>
                )}
              </div>
            </div>

            {/* Individual Admin Account Instant Control */}
            <div className="space-y-4 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-[#0066E6] dark:text-[#38BDF8]" />
                  <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                    Individual Admin Control
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminTab('team')}
                  className="text-xs font-semibold text-[#0066E6] hover:underline dark:text-[#38BDF8]"
                >
                  Manage All Roles →
                </button>
              </div>

              {adminAccounts.length > 0 ? (
                <div className="divide-y divide-[#E6EFF8] dark:divide-[#163459]">
                  {adminAccounts.map((adm) => {
                    const isActive = adm.active !== false;
                    return (
                      <div
                        key={adm.u}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#071A33] dark:text-white">
                            {adm.n}{' '}
                            <span className="font-mono text-xs font-normal text-[#4A6484] dark:text-[#93B4D9]">
                              (@{adm.u})
                            </span>
                          </p>
                          <p
                            className={`text-xs font-semibold ${
                              isActive
                                ? 'text-[#0066E6] dark:text-[#38BDF8]'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {isActive ? 'Active Admin Access' : 'Stopped / Suspended'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void runSafeAction(() => onToggleUserStatus(adm.u, !isActive))
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                              isActive
                                ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                                : 'bg-[#0066E6] text-white hover:bg-[#0052BA]'
                            }`}
                          >
                            {isActive ? 'Stop Admin' : 'Restore Admin'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void runSafeAction(() => onChangeUserRole(adm.u, 'staff'))
                            }
                            className="rounded-lg border border-[#DCE8F5] px-3 py-1.5 text-xs font-semibold text-[#071A33] hover:bg-[#EDF5FF] dark:border-[#1E4068] dark:text-white dark:hover:bg-[#133258]"
                          >
                            Demote to Staff
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#CBDDF0] p-5 text-xs leading-relaxed text-[#4A6484] dark:border-[#1E4068] dark:text-[#93B4D9]">
                  No delegated Admin accounts exist yet. Use the{' '}
                  <button
                    type="button"
                    onClick={() => setAdminTab('team')}
                    className="font-semibold text-[#0066E6] underline dark:text-[#38BDF8]"
                  >
                    Team tab
                  </button>{' '}
                  to create an Admin or promote a Staff member.
                </div>
              )}
            </div>
          </div>

          {/* Station Health Breakdown */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-[#DCE8F5] bg-white p-5 dark:border-[#1E4068] dark:bg-[#0B2240]">
              <p className="text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Payment Channel Breakdown
              </p>
              <div className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Paid GCash Orders</span>
                  <span className="font-mono font-bold text-[#0066E6] dark:text-[#38BDF8]">
                    ₱{gcashPaidSales.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Awaiting Verification</span>
                  <span className="font-mono font-bold text-[#B45309] dark:text-[#FBBF24]">
                    {awaitingCount} order(s)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">COD Order Volume</span>
                  <span className="font-mono font-bold text-[#071A33] dark:text-white">
                    ₱{codTotalSales.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCE8F5] bg-white p-5 dark:border-[#1E4068] dark:bg-[#0B2240]">
              <p className="text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Station Roster Overview
              </p>
              <div className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Super Admins</span>
                  <span className="font-mono font-bold text-[#071A33] dark:text-white">
                    {superAdminAccounts.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Admins (Active / Total)</span>
                  <span className="font-mono font-bold text-[#0066E6] dark:text-[#38BDF8]">
                    {adminAccounts.filter((a) => a.active !== false).length} / {adminAccounts.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Staff, Riders &amp; Customers</span>
                  <span className="font-mono font-bold text-[#071A33] dark:text-white">
                    {staffAccounts.length} staff · {riderAccounts.length} riders · {customerAccounts.length} customers
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCE8F5] bg-white p-5 dark:border-[#1E4068] dark:bg-[#0B2240]">
              <p className="text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Gallon QR &amp; Catalog Health
              </p>
              <div className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Total QR Gallons</span>
                  <span className="font-mono font-bold text-[#071A33] dark:text-white">
                    {gallons.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Claimed vs Unclaimed</span>
                  <span className="font-mono font-bold text-[#0066E6] dark:text-[#38BDF8]">
                    {claimedGallonsCount} / {gallons.length - claimedGallonsCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4A6484] dark:text-[#93B4D9]">Active Water Products</span>
                  <span className="font-mono font-bold text-[#071A33] dark:text-white">
                    {activeProducts.length} / {products.length}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Live Activity & Audit Log */}
          <div className="overflow-hidden rounded-2xl border border-[#DCE8F5] bg-white dark:border-[#1E4068] dark:bg-[#0B2240]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EFF8] px-6 py-4 dark:border-[#183860]">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#0066E6] dark:text-[#38BDF8]" />
                <h2 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                  Live Operations Audit Log
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-[#EDF4FC] p-0.5 dark:bg-[#071A33]">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'super_admin', label: 'Super Admin' },
                      { id: 'admin', label: 'Admin' },
                      { id: 'staff', label: 'Staff' },
                      { id: 'rider', label: 'Rider' },
                      { id: 'customer', label: 'Customer' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAuditFilter(f.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        auditFilter === f.id
                          ? 'bg-white text-[#071A33] shadow-sm dark:bg-[#133258] dark:text-white'
                          : 'text-[#4A6484] dark:text-[#93B4D9]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {auditLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'puredrop-audit-log.csv',
                        ['ID', 'Timestamp', 'Actor', 'Role', 'Action', 'Target', 'Details'],
                        filteredAuditLogs.map((l) => [
                          l.id,
                          new Date(l.createdAt).toISOString(),
                          l.actor,
                          l.actorRole,
                          l.action,
                          l.target || '',
                          l.details || '',
                        ])
                      )
                    }
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#DCE8F5] px-2.5 py-1 text-xs font-semibold text-[#071A33] hover:bg-[#F0F6FF] dark:border-[#1E4068] dark:text-white"
                  >
                    <Download className="h-3 w-3" />
                    Export Audit CSV
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-[420px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#F7FAFF] font-semibold text-[#4A6484] dark:bg-[#071A33] dark:text-[#93B4D9]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EFF8] dark:divide-[#163459]">
                  {filteredAuditLogs.length > 0 ? (
                    filteredAuditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F8FBFF] dark:hover:bg-[#0D2748]">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#4A6484] dark:text-[#93B4D9]">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-[#071A33] dark:text-white">
                          {log.actor}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-semibold text-[#0066E6] dark:text-[#38BDF8]">
                            {log.actorRole === 'super_admin' ? 'Super Admin' : log.actorRole}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#071A33] dark:text-[#E2F1FF]">
                          {log.action}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#4A6484] dark:text-[#93B4D9]">
                          {log.target || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-[#4A6484] dark:text-[#93B4D9]">
                          {log.details || '—'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-sm text-[#4A6484] dark:text-[#93B4D9]"
                      >
                        No recorded operations for this filter yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {adminTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
              Customer Orders
            </h2>
            {orders.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'puredrop-orders.csv',
                    ['Order ID', 'Customer', 'Product', 'Qty', 'Total PHP', 'Address', 'Method', 'Payment Status', 'GCash Ref', 'Created'],
                    orders.map((o) => [
                      o.id,
                      o.u,
                      o.productName,
                      o.q,
                      o.totalAmount.toFixed(2),
                      o.a,
                      o.paymentMethod,
                      o.paymentStatus,
                      o.gcashRef || '',
                      new Date(o.t).toISOString(),
                    ])
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCE8F5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#071A33] hover:bg-[#F0F6FF] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
          </div>

          {orders.length > 0 ? (
            orders
              .slice()
              .reverse()
              .map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  staffView={!isAdminHalted}
                  onAdvance={(id) => void runSafeAction(() => onAdvanceOrder(id))}
                  onVerifyGCash={(id, d) => {
                    void runSafeAction(() => onVerifyGCash(id, d));
                  }}
                  onPayWithGCash={(o) =>
                    onStartGCashCheckout({
                      orderId: o.id,
                      amount: o.totalAmount,
                      label: `${o.q} × ${o.productName}`,
                    })
                  }
                  onViewReceipt={onViewReceipt}
                />
              ))
          ) : (
            <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 text-sm text-[#4A6484] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-[#93B4D9]">
              No customer orders yet. Real customer orders will appear here as soon as customers check out.
            </div>
          )}
        </div>
      )}

      {adminTab === 'transactions' && (
        <div className="overflow-hidden rounded-2xl border border-[#DCE8F5] bg-white dark:border-[#1E4068] dark:bg-[#0B2240]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EFF8] px-6 py-4 dark:border-[#183860]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#007DFE]" />
              <h2 className="font-display text-base font-bold text-[#071A33] dark:text-white">
                GCash Payment Ledger
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-[#4A6484] dark:text-[#93B4D9]">
                {transactions.length} record(s)
              </span>
              {transactions.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'puredrop-gcash-ledger.csv',
                      ['Txn ID', 'Order ID', 'Customer', 'Mobile', 'Channel', 'GCash Ref', 'Status', 'Verified By', 'Amount PHP', 'Timestamp'],
                      transactions.map((t) => [
                        t.id,
                        t.orderId,
                        t.customerName,
                        t.mobile,
                        t.channel,
                        t.gcashRef,
                        t.status,
                        t.verifiedBy || '',
                        t.amount.toFixed(2),
                        new Date(t.createdAt).toISOString(),
                      ])
                    )
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#DCE8F5] px-3 py-1 text-xs font-semibold text-[#071A33] hover:bg-[#F0F6FF] dark:border-[#1E4068] dark:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7FAFF] text-xs font-semibold text-[#4A6484] dark:bg-[#071A33] dark:text-[#93B4D9]">
                <tr>
                  <th className="px-5 py-3">GCash Ref No.</th>
                  <th className="px-5 py-3">Order</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Mobile</th>
                  <th className="px-5 py-3">Channel</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Action / Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EFF8] dark:divide-[#163459]">
                {transactions.length > 0 ? (
                  transactions
                    .slice()
                    .reverse()
                    .map((txn) => (
                      <tr key={txn.id} className="hover:bg-[#F8FBFF] dark:hover:bg-[#0D2748]">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0066E6] dark:text-[#38BDF8]">
                          {txn.gcashRef}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-[#071A33] dark:text-white">
                          {txn.orderId}
                        </td>
                        <td className="px-5 py-3 text-[#071A33] dark:text-white">
                          {txn.customerName}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-[#4A6484] dark:text-[#93B4D9]">
                          {txn.mobile}
                        </td>
                        <td className="px-5 py-3 text-xs text-[#4A6484] dark:text-[#93B4D9]">
                          {txn.channel === 'paymongo_gcash' ? 'PayMongo Online' : 'Direct GCash'}
                        </td>
                        <td className="px-5 py-3 text-xs font-semibold">
                          {txn.status === 'paid' ? (
                            <span className="text-[#0066E6] dark:text-[#38BDF8]">
                              Paid{txn.verifiedBy ? ` (${txn.verifiedBy})` : ''}
                            </span>
                          ) : txn.status === 'awaiting_verification' ? (
                            <span className="text-[#B45309] dark:text-[#FBBF24]">
                              Awaiting Verification
                            </span>
                          ) : (
                            <span className="text-red-600 dark:text-red-400">Rejected</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-bold tabular-nums text-[#071A33] dark:text-white">
                          ₱{txn.amount.toFixed(2)}
                        </td>
                        <td className="px-5 py-3 text-right text-xs">
                          {txn.status === 'awaiting_verification' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isAdminHalted}
                                onClick={() =>
                                  void runSafeAction(() => onVerifyGCash(txn.orderId, 'approve'))
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#007DFE] px-2.5 py-1 font-semibold text-white hover:bg-[#0066D6] disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={isAdminHalted}
                                onClick={() =>
                                  void runSafeAction(() => onVerifyGCash(txn.orderId, 'reject'))
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-300"
                              >
                                <XCircle className="h-3 w-3" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono tabular-nums text-[#4A6484] dark:text-[#93B4D9]">
                              {new Date(txn.createdAt).toLocaleString()}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                ) : (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-8 text-center text-sm text-[#4A6484] dark:text-[#93B4D9]"
                    >
                      No GCash transactions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {adminTab === 'products' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddProductSubmit}
            className="space-y-4 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-5 dark:border-[#1E4068] dark:bg-[#0B2240]"
          >
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-[#0066E6] dark:text-[#38BDF8]" />
              <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                Add Water Product
              </h2>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Product Name
              </label>
              <input
                required
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                placeholder="e.g. 5-Gallon Mineral Refill"
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Description / Subtitle
              </label>
              <input
                value={newProdSub}
                onChange={(e) => setNewProdSub(e.target.value)}
                placeholder="Purified & UV sanitized"
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Size / Volume
                </label>
                <input
                  value={newProdVol}
                  onChange={(e) => setNewProdVol(e.target.value)}
                  placeholder="18.9 L"
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Price (PHP)
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  required
                  value={newProdPrice}
                  onChange={(e) => setNewProdPrice(e.target.value)}
                  placeholder="40"
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
            </div>

            {prodMsg && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  prodMsg.ok
                    ? 'border-[#BAE0FF] bg-[#EDF6FF] text-[#0055C4] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-[#7DD3FC]'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {prodMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={isAdminHalted}
              className="min-h-[44px] w-full rounded-xl bg-[#0066E6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0052BA] disabled:opacity-50"
            >
              Add Product to Catalog
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-7 dark:border-[#1E4068] dark:bg-[#0B2240]">
            <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
              Manage Catalog &amp; Pricing
            </h2>
            <div className="divide-y divide-[#E6EFF8] dark:divide-[#163459]">
              {products.map((p) => {
                const draftPrice = editingPrice[p.id] ?? String(p.price);
                return (
                  <div
                    key={p.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#071A33] dark:text-white">
                        {p.name}{' '}
                        <span className="font-mono text-xs font-normal text-[#0066E6] dark:text-[#38BDF8]">
                          ({p.volume})
                        </span>
                      </p>
                      <p className="text-xs text-[#4A6484] dark:text-[#93B4D9]">{p.subtitle}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center rounded-lg border border-[#CBDDF0] bg-[#F8FBFF] px-2.5 py-1 dark:border-[#1E4068] dark:bg-[#071A33]">
                        <span className="font-mono text-xs text-[#4A6484]">₱</span>
                        <input
                          type="number"
                          min={1}
                          step="0.5"
                          disabled={isAdminHalted}
                          value={draftPrice}
                          onChange={(e) =>
                            setEditingPrice((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className="w-20 bg-transparent px-1 font-mono text-xs font-bold text-[#071A33] outline-none dark:text-white"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isAdminHalted}
                        onClick={() => {
                          const nextVal = Number(draftPrice);
                          if (Number.isFinite(nextVal) && nextVal > 0) {
                            void runSafeAction(() => onUpdateProduct(p.id, { price: nextVal }));
                          }
                        }}
                        className="rounded-lg bg-[#071A33] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F315C] disabled:opacity-50 dark:bg-[#0066E6]"
                      >
                        Save Price
                      </button>
                      <button
                        type="button"
                        disabled={isAdminHalted}
                        onClick={() =>
                          void runSafeAction(() =>
                            onUpdateProduct(p.id, { active: p.active === false })
                          )
                        }
                        className="rounded-lg border border-[#DCE8F5] px-3 py-1.5 text-xs font-semibold text-[#071A33] hover:bg-[#EDF5FF] disabled:opacity-50 dark:border-[#1E4068] dark:text-white"
                      >
                        {p.active === false ? 'Show' : 'Hide'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {adminTab === 'stickers' && (
        <div className="rounded-2xl border border-[#DCE8F5] bg-white p-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                Gallon QR Stickers
              </h2>
              <p className="text-xs text-[#4A6484] dark:text-[#93B4D9]">
                Generate real sticker batches, print them, and attach them to 5-gallon bottle caps.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isAdminHalted}
                onClick={() => void runSafeAction(() => onGenerateGallons())}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066E6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0052BA] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Generate 6
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE8F5] bg-white px-4 py-2 text-xs font-semibold text-[#071A33] hover:bg-[#F0F6FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Sheet
              </button>
            </div>
          </div>

          {gallons.length > 0 ? (
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-6">
              {gallons.map((g) => (
                <div
                  key={g.c}
                  className="flex flex-col items-center rounded-xl border border-[#DCE8F5] bg-white p-3 text-center text-[#071A33]"
                >
                  <QrCodeSvg value={g.c} size={96} />
                  <span className="mt-2 font-mono text-xs font-bold">{g.c}</span>
                  <span className="text-[11px] text-[#4A6484]">
                    {g.o ? `Owner: ${g.o}` : 'Unclaimed'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-[#CBDDF0] p-6 text-center text-sm text-[#4A6484] dark:border-[#1E4068] dark:text-[#93B4D9]">
              No QR stickers generated yet. Click <strong>Generate 6</strong> above to create your first batch of bottle QR codes.
            </div>
          )}
        </div>
      )}

      {adminTab === 'team' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateStaff}
            className="space-y-4 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-5 dark:border-[#1E4068] dark:bg-[#0B2240]"
          >
            <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
              {isSuperAdmin ? 'Add Admin, Staff, or Rider' : 'Add Staff or Rider Account'}
            </h2>
            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Account Role
              </label>
              <select
                value={staffRole}
                disabled={isAdminHalted}
                onChange={(e) => {
                  const val = e.target.value;
                  setStaffRole(
                    val === 'admin' && isSuperAdmin
                      ? 'admin'
                      : val === 'rider'
                        ? 'rider'
                        : 'staff'
                  );
                }}
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              >
                <option value="staff">Station Staff (6+ char password)</option>
                <option value="rider">Delivery Rider (6+ char password)</option>
                {isSuperAdmin && <option value="admin">Station Admin (8+ char password)</option>}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Full Name
              </label>
              <input
                required
                disabled={isAdminHalted}
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder={
                  staffRole === 'admin'
                    ? 'Manager Ana Reyes'
                    : staffRole === 'rider'
                      ? 'Rider Marco Santos'
                      : 'Staff Carlo Cruz'
                }
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Username
              </label>
              <input
                required
                minLength={3}
                disabled={isAdminHalted}
                value={staffUser}
                onChange={(e) => setStaffUser(e.target.value)}
                placeholder={
                  staffRole === 'admin'
                    ? 'ana.admin'
                    : staffRole === 'rider'
                      ? 'rider1'
                      : 'carlo.staff'
                }
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Password ({isSuperAdmin && staffRole === 'admin' ? '8+' : '6+'} characters)
              </label>
              <PasswordInput
                required
                minLength={isSuperAdmin && staffRole === 'admin' ? 8 : 6}
                disabled={isAdminHalted}
                value={staffPass}
                onChange={(e) => setStaffPass(e.target.value)}
                placeholder={
                  staffRole === 'admin'
                    ? 'Private admin password'
                    : staffRole === 'rider'
                      ? 'Private rider password'
                      : 'Private staff password'
                }
                wrapperClassName="mt-1"
                className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            {staffMsg && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  staffMsg.ok
                    ? 'border-[#BAE0FF] bg-[#EDF6FF] text-[#0055C4] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-[#7DD3FC]'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {staffMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={isAdminHalted}
              className="min-h-[44px] w-full rounded-xl bg-[#0066E6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0052BA] disabled:opacity-50"
            >
              {isSuperAdmin && staffRole === 'admin'
                ? 'Create Admin Account'
                : staffRole === 'rider'
                  ? 'Add Rider Account'
                  : 'Add Staff Account'}
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-[#DCE8F5] bg-white lg:col-span-7 dark:border-[#1E4068] dark:bg-[#0B2240]">
            <div className="border-b border-[#E6EFF8] px-6 py-4 dark:border-[#183860]">
              <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                Registered Accounts &amp; Roles
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F7FAFF] text-xs font-semibold text-[#4A6484] dark:bg-[#071A33] dark:text-[#93B4D9]">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EFF8] dark:divide-[#163459]">
                  {users.map((u) => {
                    const isActive = u.active !== false;
                    const canManageRow =
                      !isAdminHalted &&
                      u.u !== user.u &&
                      u.r !== 'super_admin' &&
                      (isSuperAdmin || u.r !== 'admin');
                    return (
                      <tr key={u.u}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#071A33] dark:text-white">
                          {u.u}
                        </td>
                        <td className="px-4 py-3 text-[#071A33] dark:text-white">{u.n}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#0066E6] dark:text-[#38BDF8]">
                          {u.r === 'super_admin'
                            ? 'Super Admin'
                            : u.r === 'admin'
                              ? 'Admin'
                              : u.r === 'staff'
                                ? 'Staff'
                                : u.r === 'rider'
                                  ? 'Rider'
                                  : 'Customer'}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={
                              isActive
                                ? 'font-semibold text-[#0066E6] dark:text-[#38BDF8]'
                                : 'font-semibold text-red-600 dark:text-red-400'
                            }
                          >
                            {isActive ? 'Active' : u.r === 'admin' ? 'Stopped' : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canManageRow ? (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {isSuperAdmin && (u.r === 'staff' || u.r === 'rider' || u.r === 'admin') && (
                                <select
                                  aria-label={`Change role for ${u.u}`}
                                  value={u.r}
                                  onChange={(e) => {
                                    const next = e.target.value as 'admin' | 'staff' | 'rider';
                                    if (next !== u.r) {
                                      void runSafeAction(() => onChangeUserRole(u.u, next));
                                    }
                                  }}
                                  className="rounded-lg border border-[#DCE8F5] bg-white px-2 py-1 text-xs font-semibold text-[#071A33] outline-none hover:bg-[#EDF5FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                                >
                                  <option value="staff">Staff</option>
                                  <option value="rider">Rider</option>
                                  <option value="admin">Admin</option>
                                </select>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void runSafeAction(() => onToggleUserStatus(u.u, !isActive))
                                }
                                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                                  isActive && u.r === 'admin'
                                    ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                                    : 'border-[#DCE8F5] text-[#071A33] hover:bg-[#EDF5FF] dark:border-[#1E4068] dark:text-white dark:hover:bg-[#133258]'
                                }`}
                              >
                                {isActive ? (u.r === 'admin' ? 'Stop' : 'Disable') : 'Enable'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTarget(u.u);
                                  setResetPwd('');
                                }}
                                className="rounded-lg border border-[#DCE8F5] px-2.5 py-1 text-xs font-semibold text-[#0066E6] hover:bg-[#EDF5FF] dark:border-[#1E4068] dark:text-[#38BDF8] dark:hover:bg-[#133258]"
                              >
                                Reset PW
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#9AB4D0]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {resetTarget && (() => {
              const targetUser = users.find((x) => x.u === resetTarget);
              const minResetLen = targetUser?.r === 'admin' || targetUser?.r === 'super_admin' ? 8 : 6;
              return (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await runSafeAction(() => onResetStaffPassword(resetTarget, resetPwd));
                    setResetTarget(null);
                    setResetPwd('');
                  }}
                  className="flex flex-wrap items-center gap-2 border-t border-[#E6EFF8] bg-[#F7FAFF] px-4 py-3 dark:border-[#183860] dark:bg-[#071A33]"
                >
                  <span className="text-xs font-semibold text-[#071A33] dark:text-white">
                    New password ({minResetLen}+ chars) for <span className="font-mono">{resetTarget}</span>:
                  </span>
                  <PasswordInput
                    required
                    minLength={minResetLen}
                    value={resetPwd}
                    onChange={(e) => setResetPwd(e.target.value)}
                    placeholder={`${minResetLen}+ chars`}
                    wrapperClassName="flex-1"
                    className="w-full rounded-lg border border-[#CBDDF0] bg-white px-3 py-1.5 text-xs text-[#071A33] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0066E6] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="rounded-lg px-2 py-1.5 text-xs text-[#4A6484]"
                  >
                    Cancel
                  </button>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {adminTab === 'payments' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSavePaymentSettings}
            className="space-y-4 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-6 dark:border-[#1E4068] dark:bg-[#0B2240]"
          >
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-[#007DFE]" />
              <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                Direct Merchant GCash Receiving Account
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[#4A6484] dark:text-[#93B4D9]">
              Customers can send real GCash transfers directly to your station number and submit
              their GCash Reference Number for Staff/Admin verification.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                GCash Registered Account Name
              </label>
              <input
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder="e.g. Juan Dela Cruz / Pure Drop Station"
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Merchant GCash Mobile Number (11 digits)
              </label>
              <input
                type="tel"
                value={merchantNum}
                onChange={(e) => setMerchantNum(e.target.value)}
                placeholder="09171234567"
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            {payMsg && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  payMsg.ok
                    ? 'border-[#BAE0FF] bg-[#EDF6FF] text-[#0055C4] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-[#7DD3FC]'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {payMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={payBusy || isAdminHalted}
              className="min-h-[44px] rounded-xl bg-[#007DFE] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0066D6] disabled:opacity-50"
            >
              {payBusy ? 'Saving...' : 'Save Merchant GCash Account'}
            </button>
          </form>

          <div className="space-y-4 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-6 dark:border-[#1E4068] dark:bg-[#0B2240]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#0066E6] dark:text-[#38BDF8]" />
              <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                Automated PayMongo Gateway
              </h2>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#DCE8F5] bg-[#F7FAFF] p-4 text-xs dark:border-[#1E4068] dark:bg-[#071A33]">
              <div className="flex items-center justify-between">
                <span className="text-[#4A6484] dark:text-[#93B4D9]">PAYMONGO_SECRET_KEY</span>
                <span
                  className={`font-semibold ${
                    settings.paymongoEnabled
                      ? 'text-[#0066E6] dark:text-[#38BDF8]'
                      : 'text-[#B45309] dark:text-[#FBBF24]'
                  }`}
                >
                  {settings.paymongoEnabled ? 'Configured' : 'Not Configured'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#4A6484] dark:text-[#93B4D9]">PAYMONGO_WEBHOOK_SECRET</span>
                <span
                  className={`font-semibold ${
                    settings.paymongoWebhookConfigured
                      ? 'text-[#0066E6] dark:text-[#38BDF8]'
                      : 'text-[#B45309] dark:text-[#FBBF24]'
                  }`}
                >
                  {settings.paymongoWebhookConfigured ? 'Configured' : 'Optional / Not Set'}
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                PayMongo Webhook Endpoint (event: <span className="font-mono">checkout_session.payment.paid</span>)
              </p>
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3 py-2 dark:border-[#1E4068] dark:bg-[#071A33]">
                <code className="flex-1 truncate font-mono text-xs text-[#071A33] dark:text-white">
                  {webhookUrl}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(webhookUrl);
                      setCopiedWebhook(true);
                      window.setTimeout(() => setCopiedWebhook(false), 2000);
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8F5] bg-white px-2.5 py-1 text-xs font-semibold text-[#071A33] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-white"
                >
                  {copiedWebhook ? <Check className="h-3.5 w-3.5 text-[#0066E6]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedWebhook ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {adminTab === 'security' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSecuritySettings}
            className="space-y-4 rounded-2xl border border-[#DCE8F5] bg-white p-6 lg:col-span-6 dark:border-[#1E4068] dark:bg-[#0B2240]"
          >
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-[#0066E6] dark:text-[#38BDF8]" />
              <h2 className="font-display text-lg font-bold text-[#071A33] dark:text-white">
                Branding, Staff PIN &amp; Play Store Config
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Station Display Name
                </label>
                <input
                  required
                  value={setStationName}
                  onChange={(e) => setSetStationName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                  Support Phone
                </label>
                <input
                  value={setSupportPhone}
                  onChange={(e) => setSetSupportPhone(e.target.value)}
                  placeholder="0917 000 0000"
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Station Address (shown on Legal Docs)
              </label>
              <input
                value={setStationAddress}
                onChange={(e) => setSetStationAddress(e.target.value)}
                placeholder="Street, Barangay, City"
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                Customer Sign-In Welcome Message
              </label>
              <input
                required
                value={setWelcomeMsg}
                onChange={(e) => setSetWelcomeMsg(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#DCE8F5] bg-[#F7FAFF] px-4 py-3 dark:border-[#1E4068] dark:bg-[#071A33]">
              <div>
                <p className="text-xs font-semibold text-[#071A33] dark:text-white">
                  Require Station Access PIN for Staff Login
                </p>
                <p className="text-[11px] text-[#4A6484] dark:text-[#93B4D9]">
                  Blocks unauthorized staff sign-ins even if a password is guessed.
                </p>
              </div>
              <input
                type="checkbox"
                checked={setReqPin}
                onChange={(e) => setSetReqPin(e.target.checked)}
                className="h-5 w-5 accent-[#0066E6]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6484] dark:text-[#93B4D9]">
                <KeyRound className="h-3.5 w-3.5" />
                Set or Rotate Staff Station PIN (4+ chars)
              </label>
              <PasswordInput
                value={setNewPin}
                onChange={(e) => setSetNewPin(e.target.value)}
                placeholder={
                  settings.hasStaffPinConfigured
                    ? 'Leave blank to keep existing PIN'
                    : 'Set a new Station Access PIN'
                }
                toggleLabel="Staff PIN"
                wrapperClassName="mt-1"
                className="w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-sm text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              />
            </div>

            <div className="space-y-3 border-t border-[#E6EFF8] pt-4 dark:border-[#183860]">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[#0066E6] dark:text-[#38BDF8]" />
                <p className="text-xs font-bold text-[#071A33] dark:text-white">
                  Google Play Store TWA (<span className="font-mono">/.well-known/assetlinks.json</span>)
                </p>
              </div>
              <div>
                <label className="block text-xs text-[#4A6484] dark:text-[#93B4D9]">
                  Android Package Name
                </label>
                <input
                  value={setPkgName}
                  onChange={(e) => setSetPkgName(e.target.value)}
                  placeholder="com.puredrop.waterstation"
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-xs text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#4A6484] dark:text-[#93B4D9]">
                  App Signing Key SHA-256 Fingerprint
                </label>
                <input
                  value={setSha256}
                  onChange={(e) => setSetSha256(e.target.value)}
                  placeholder="AA:BB:CC:..."
                  className="mt-1 w-full rounded-xl border border-[#CBDDF0] bg-[#F8FBFF] px-3.5 py-2 font-mono text-xs text-[#071A33] outline-none focus:border-[#0066E6] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
                />
              </div>
            </div>

            {secMsg && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  secMsg.ok
                    ? 'border-[#BAE0FF] bg-[#EDF6FF] text-[#0055C4] dark:border-[#1E4F8A] dark:bg-[#0D2A4D] dark:text-[#7DD3FC]'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {secMsg.text}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={secBusy || isAdminHalted}
                className="min-h-[44px] rounded-xl bg-[#071A33] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F315C] disabled:opacity-50 dark:bg-[#0066E6] dark:hover:bg-[#0052BA]"
              >
                {secBusy ? 'Saving Policy...' : 'Save Settings'}
              </button>
              <button
                type="button"
                disabled={isAdminHalted}
                onClick={() => void runSafeAction(() => onExportBackup())}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DCE8F5] bg-white px-4 py-2.5 text-sm font-semibold text-[#071A33] hover:bg-[#F0F6FF] disabled:opacity-50 dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white"
              >
                <Download className="h-4 w-4" />
                Download DB Backup
              </button>
            </div>
          </form>

          <div className="lg:col-span-6">{profileEditor}</div>
        </div>
      )}
    </div>
  );
};
