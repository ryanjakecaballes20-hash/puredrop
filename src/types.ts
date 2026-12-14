export type UserRole = 'super_admin' | 'admin' | 'staff' | 'rider' | 'customer';

export interface User {
  u: string;
  n: string;
  r: UserRole;
  ph?: string;
  a?: string;
  active?: boolean;
}

export interface Gallon {
  c: string;
  o: string | null;
}

export type OrderStatus = 0 | 1 | 2 | 3;

export type PaymentMethod = 'gcash' | 'cod';
export type PaymentStatus = 'paid' | 'awaiting_verification' | 'pending' | 'rejected';

export interface ProductOption {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  volume: string;
  active?: boolean;
}

export interface Order {
  id: string;
  u: string;
  productId: string;
  productName: string;
  unitPrice: number;
  q: number;
  totalAmount: number;
  a: string;
  notes?: string;
  s: OrderStatus;
  t: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  gcashRef?: string;
  gcashSessionId?: string;
  gcashMobile?: string;
  paidAt?: number;
  verifiedBy?: string;
}

export interface PaymentTransaction {
  id: string;
  sessionId: string;
  orderId: string;
  userId: string;
  customerName: string;
  mobile: string;
  amount: number;
  gcashRef: string;
  channel: 'paymongo_gcash' | 'direct_gcash';
  status: 'paid' | 'awaiting_verification' | 'rejected';
  verifiedBy?: string;
  createdAt: number;
}

export interface AuditLogEntry {
  id: number;
  actor: string;
  actorRole: UserRole | 'system';
  action: string;
  target?: string;
  details?: string;
  createdAt: number;
}

export interface PublicAppSettings {
  stationName: string;
  welcomeMessage: string;
  supportPhone: string;
  stationAddress: string;
  requireStaffPin: boolean;
  adminClaimed: boolean;
  hasStaffPinConfigured: boolean;
  hasEnvAdminPasscode: boolean;
  paymongoEnabled: boolean;
  paymongoWebhookConfigured: boolean;
  gcashMerchantName: string;
  gcashMerchantNumber: string;
  androidPackageName: string;
  androidSha256: string;
  adminOpsHalted: boolean;
  adminOpsHaltReason: string;
  adminOpsHaltedBy: string;
  adminOpsHaltedAt?: number | null;
}

export const ORDER_STEPS = [
  'Placed',
  'Preparing',
  'Out for delivery',
  'Delivered',
] as const;
