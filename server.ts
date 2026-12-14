import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AuditLogEntry,
  Gallon,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentTransaction,
  ProductOption,
  PublicAppSettings,
  UserRole,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface StoredUser {
  u: string;
  passwordHash: string;
  n: string;
  r: UserRole;
  ph?: string;
  a?: string;
  active: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const SQLITE_PATH = path.join(DATA_DIR, 'puredrop.db');
const sqlDb = new DatabaseSync(SQLITE_PATH);
sqlDb.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

sqlDb.exec(`
  CREATE TABLE IF NOT EXISTS users (
    u TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    n TEXT NOT NULL,
    r TEXT NOT NULL CHECK (r IN ('super_admin', 'admin', 'staff', 'rider', 'customer')),
    ph TEXT,
    a TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    price REAL NOT NULL,
    volume TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS gallons (
    c TEXT PRIMARY KEY,
    o TEXT REFERENCES users(u) ON DELETE SET NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    u TEXT NOT NULL REFERENCES users(u) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    unit_price REAL NOT NULL,
    q INTEGER NOT NULL,
    total_amount REAL NOT NULL,
    a TEXT NOT NULL,
    notes TEXT,
    s INTEGER NOT NULL DEFAULT 0,
    t INTEGER NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    gcash_ref TEXT,
    gcash_session_id TEXT,
    gcash_mobile TEXT,
    paid_at INTEGER,
    verified_by TEXT
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    mobile TEXT NOT NULL,
    amount REAL NOT NULL,
    gcash_ref TEXT NOT NULL,
    channel TEXT NOT NULL,
    status TEXT NOT NULL,
    verified_by TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS paymongo_sessions (
    id TEXT PRIMARY KEY,
    paymongo_id TEXT NOT NULL,
    created_by TEXT NOT NULL,
    order_id TEXT,
    draft_json TEXT,
    amount REAL NOT NULL,
    checkout_url TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    station_name TEXT NOT NULL,
    welcome_message TEXT NOT NULL,
    support_phone TEXT NOT NULL,
    station_address TEXT NOT NULL,
    require_staff_pin INTEGER NOT NULL DEFAULT 1,
    staff_pin_hash TEXT,
    admin_claimed INTEGER NOT NULL DEFAULT 0,
    gcash_merchant_name TEXT NOT NULL DEFAULT '',
    gcash_merchant_number TEXT NOT NULL DEFAULT '',
    android_package_name TEXT NOT NULL DEFAULT '',
    android_sha256 TEXT NOT NULL DEFAULT '',
    admin_ops_halted INTEGER NOT NULL DEFAULT 0,
    admin_ops_halt_reason TEXT NOT NULL DEFAULT '',
    admin_ops_halted_by TEXT NOT NULL DEFAULT '',
    admin_ops_halted_at INTEGER,
    seq INTEGER NOT NULL DEFAULT 1001
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT,
    details TEXT,
    created_at INTEGER NOT NULL
  );
`);

// Safe migration for existing databases created prior to super_admin / rider role support
const usersSchemaRow = sqlDb
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
  .get() as { sql?: string } | undefined;
if (
  usersSchemaRow?.sql &&
  (!usersSchemaRow.sql.includes("'super_admin'") || !usersSchemaRow.sql.includes("'rider'"))
) {
  sqlDb.exec('PRAGMA foreign_keys = OFF;');
  try {
    sqlDb.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE users_migrated (
        u TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        n TEXT NOT NULL,
        r TEXT NOT NULL CHECK (r IN ('super_admin', 'admin', 'staff', 'rider', 'customer')),
        ph TEXT,
        a TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      );
      INSERT INTO users_migrated (u, password_hash, n, r, ph, a, active, created_at)
      SELECT u, password_hash, n, r, ph, a, active, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_migrated RENAME TO users;
      COMMIT;
    `);
  } catch (err) {
    sqlDb.exec('ROLLBACK;');
    throw err;
  } finally {
    sqlDb.exec('PRAGMA foreign_keys = ON;');
  }
}

const settingsCols = sqlDb.prepare('PRAGMA table_info(settings)').all() as { name: string }[];
const settingsColSet = new Set(settingsCols.map((c) => c.name));
if (!settingsColSet.has('admin_ops_halted')) {
  sqlDb.exec('ALTER TABLE settings ADD COLUMN admin_ops_halted INTEGER NOT NULL DEFAULT 0;');
}
if (!settingsColSet.has('admin_ops_halt_reason')) {
  sqlDb.exec("ALTER TABLE settings ADD COLUMN admin_ops_halt_reason TEXT NOT NULL DEFAULT '';");
}
if (!settingsColSet.has('admin_ops_halted_by')) {
  sqlDb.exec("ALTER TABLE settings ADD COLUMN admin_ops_halted_by TEXT NOT NULL DEFAULT '';");
}
if (!settingsColSet.has('admin_ops_halted_at')) {
  sqlDb.exec('ALTER TABLE settings ADD COLUMN admin_ops_halted_at INTEGER;');
}

// Seed initial settings row and catalog products if empty (zero fake users/orders)
const existingSettings = sqlDb.prepare('SELECT id FROM settings WHERE id = 1').get();
if (!existingSettings) {
  sqlDb
    .prepare(
      `INSERT INTO settings (
        id, station_name, welcome_message, support_phone, station_address,
        require_staff_pin, staff_pin_hash, admin_claimed,
        gcash_merchant_name, gcash_merchant_number, android_package_name, android_sha256,
        admin_ops_halted, admin_ops_halt_reason, admin_ops_halted_by, admin_ops_halted_at, seq
      ) VALUES (1, ?, ?, ?, ?, 1, NULL, 0, '', '', '', '', 0, '', '', NULL, 1001)`
    )
    .run(
      'Pure Drop Water Station',
      'Sign in to order purified water refills and pay online with GCash.',
      '',
      ''
    );
}

// Upgrade the initial claimed owner account to super_admin if no super_admin exists yet
const superAdminCount = sqlDb
  .prepare("SELECT COUNT(*) AS cnt FROM users WHERE r = 'super_admin'")
  .get() as { cnt: number };
if (superAdminCount.cnt === 0) {
  const firstAdmin = sqlDb
    .prepare("SELECT u FROM users WHERE r = 'admin' ORDER BY created_at ASC LIMIT 1")
    .get() as { u: string } | undefined;
  if (firstAdmin) {
    sqlDb.prepare("UPDATE users SET r = 'super_admin' WHERE u = ?").run(firstAdmin.u);
    sqlDb
      .prepare(
        'INSERT INTO audit_logs (actor, actor_role, action, target, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run('system', 'system', 'super_admin_upgrade', firstAdmin.u, 'Initial station owner elevated to Super Admin', Date.now());
  }
}

// Optional automatic Super Admin provisioning from server environment variables
// (prevents public claiming on fresh/shared deployments)
const envSuperUser = String(process.env.PUREDROP_SUPER_ADMIN_USERNAME || '').trim();
const envSuperPass = String(process.env.PUREDROP_SUPER_ADMIN_PASSWORD || '');
const envSuperName = String(process.env.PUREDROP_SUPER_ADMIN_NAME || 'Station Owner').trim();
const envStaffPin = String(process.env.PUREDROP_STAFF_PIN || '').trim();

const currentOwnerCount = (
  sqlDb
    .prepare("SELECT COUNT(*) AS cnt FROM users WHERE r = 'super_admin'")
    .get() as { cnt: number }
).cnt;

if (currentOwnerCount === 0 && /^[a-zA-Z0-9._-]{3,32}$/.test(envSuperUser) && envSuperPass.length >= 8) {
  const envSalt = crypto.randomBytes(16).toString('hex');
  const envDerived = crypto.scryptSync(envSuperPass, envSalt, 64).toString('hex');
  const envPassHash = `${envSalt}:${envDerived}`;
  sqlDb
    .prepare(
      'INSERT OR IGNORE INTO users (u, password_hash, n, r, active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
    )
    .run(envSuperUser, envPassHash, envSuperName || 'Station Owner', 'super_admin', Date.now());

  let envPinHash: string | null = null;
  if (envStaffPin.length >= 4) {
    const pSalt = crypto.randomBytes(16).toString('hex');
    const pDerived = crypto.scryptSync(envStaffPin, pSalt, 64).toString('hex');
    envPinHash = `${pSalt}:${pDerived}`;
  }

  sqlDb
    .prepare(
      `UPDATE settings SET
        admin_claimed = 1,
        staff_pin_hash = COALESCE(?, staff_pin_hash),
        require_staff_pin = CASE WHEN ? IS NOT NULL THEN 1 ELSE require_staff_pin END
      WHERE id = 1`
    )
    .run(envPinHash, envPinHash);

  sqlDb
    .prepare(
      'INSERT INTO audit_logs (actor, actor_role, action, target, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run('system', 'system', 'env_provision_super_admin', envSuperUser, 'Super Admin provisioned from server environment', Date.now());
} else if (currentOwnerCount > 0) {
  sqlDb.prepare('UPDATE settings SET admin_claimed = 1 WHERE id = 1').run();
}

function checkpointDb() {
  try {
    sqlDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {
    // non-fatal if another writer holds lock briefly
  }
}
checkpointDb();

const productCount = sqlDb.prepare('SELECT COUNT(*) AS cnt FROM products').get() as { cnt: number };
if (productCount.cnt === 0) {
  const insertProduct = sqlDb.prepare(
    'INSERT INTO products (id, name, subtitle, price, volume, active, sort_order) VALUES (?, ?, ?, ?, ?, 1, ?)'
  );
  insertProduct.run(
    'purified-refill',
    '5-Gallon Purified Refill',
    '21-stage reverse osmosis & UV sterilized',
    35,
    '18.9 L',
    1
  );
  insertProduct.run(
    'alkaline-refill',
    '5-Gallon Alkaline Refill',
    'Balanced pH 8.5+ mineral-enriched water',
    50,
    '18.9 L',
    2
  );
  insertProduct.run(
    'new-container',
    'New Container + Purified Fill',
    'Food-grade BPA-free slim gallon with QR lid',
    185,
    '18.9 L + Jug',
    3
  );
}

// Session signing secret kept strictly in server memory / env
const SESSION_SECRET =
  process.env.PUREDROP_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12;

// Rate limiting for login endpoints
const loginAttempts = new Map<string, { count: number; firstAt: number; lockedUntil: number }>();
const MAX_LOGIN_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;
const LOCKOUT_DURATION_MS = 60 * 1000;

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAuthToken(user: StoredUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      u: user.u,
      r: user.r,
      exp: Date.now() + TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAuthToken(token: string): { u: string; r: UserRole; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      u: string;
      r: UserRole;
      exp: number;
    };
    if (!parsed.u || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function checkRateLimit(key: string): { blocked: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return { blocked: false, retryAfterSec: 0 };
  if (entry.lockedUntil > now) {
    return { blocked: true, retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (now - entry.firstAt > ATTEMPT_WINDOW_MS) {
    loginAttempts.delete(key);
    return { blocked: false, retryAfterSec: 0 };
  }
  return { blocked: false, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAt > ATTEMPT_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAt: now, lockedUntil: 0 });
    return;
  }
  entry.count += 1;
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_DURATION_MS;
  }
}

function clearRateLimit(key: string): void {
  loginAttempts.delete(key);
}

function getUserByUsername(username: string): StoredUser | undefined {
  const row = sqlDb
    .prepare('SELECT u, password_hash, n, r, ph, a, active FROM users WHERE u = ?')
    .get(username) as
    | {
        u: string;
        password_hash: string;
        n: string;
        r: UserRole;
        ph: string | null;
        a: string | null;
        active: number;
      }
    | undefined;
  if (!row) return undefined;
  return {
    u: row.u,
    passwordHash: row.password_hash,
    n: row.n,
    r: row.r,
    ph: row.ph || undefined,
    a: row.a || undefined,
    active: row.active === 1,
  };
}

function sanitizeUser(user: StoredUser) {
  return {
    u: user.u,
    n: user.n,
    r: user.r,
    ph: user.ph,
    a: user.a,
    active: user.active,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapOrderRow(row: any): Order {
  return {
    id: row.id,
    u: row.u,
    productId: row.product_id,
    productName: row.product_name,
    unitPrice: row.unit_price,
    q: row.q,
    totalAmount: row.total_amount,
    a: row.a,
    notes: row.notes || undefined,
    s: row.s as OrderStatus,
    t: row.t,
    paymentMethod: row.payment_method as PaymentMethod,
    paymentStatus: row.payment_status as PaymentStatus,
    gcashRef: row.gcash_ref || undefined,
    gcashSessionId: row.gcash_session_id || undefined,
    gcashMobile: row.gcash_mobile || undefined,
    paidAt: row.paid_at || undefined,
    verifiedBy: row.verified_by || undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapTxnRow(row: any): PaymentTransaction {
  return {
    id: row.id,
    sessionId: row.session_id,
    orderId: row.order_id,
    userId: row.user_id,
    customerName: row.customer_name,
    mobile: row.mobile,
    amount: row.amount,
    gcashRef: row.gcash_ref,
    channel: row.channel,
    status: row.status,
    verifiedBy: row.verified_by || undefined,
    createdAt: row.created_at,
  };
}

function getSettingsRow() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return sqlDb.prepare('SELECT * FROM settings WHERE id = 1').get() as any;
}

function getPublicSettings(): PublicAppSettings {
  const row = getSettingsRow();
  return {
    stationName: row.station_name,
    welcomeMessage: row.welcome_message,
    supportPhone: row.support_phone || '',
    stationAddress: row.station_address || '',
    requireStaffPin: row.require_staff_pin === 1,
    adminClaimed: row.admin_claimed === 1,
    hasStaffPinConfigured: Boolean(row.staff_pin_hash),
    hasEnvAdminPasscode: Boolean(String(process.env.PUREDROP_OWNER_SETUP_CODE || '').trim()),
    paymongoEnabled: Boolean(process.env.PAYMONGO_SECRET_KEY),
    paymongoWebhookConfigured: Boolean(process.env.PAYMONGO_WEBHOOK_SECRET),
    gcashMerchantName: row.gcash_merchant_name || '',
    gcashMerchantNumber: row.gcash_merchant_number || '',
    androidPackageName: row.android_package_name || '',
    androidSha256: row.android_sha256 || '',
    adminOpsHalted: row.admin_ops_halted === 1,
    adminOpsHaltReason: row.admin_ops_halt_reason || '',
    adminOpsHaltedBy: row.admin_ops_halted_by || '',
    adminOpsHaltedAt: row.admin_ops_halted_at || null,
  };
}

function logAudit(
  actor: string,
  actorRole: UserRole | 'system',
  action: string,
  target?: string,
  details?: string
) {
  sqlDb
    .prepare(
      'INSERT INTO audit_logs (actor, actor_role, action, target, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(actor, actorRole, action, target || null, details || null, Date.now());
}

function getAuditLogs(limit = 200): AuditLogEntry[] {
  const rows = sqlDb
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT ?')
    .all(limit);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return rows.map((r: any) => ({
    id: r.id,
    actor: r.actor,
    actorRole: r.actor_role,
    action: r.action,
    target: r.target || undefined,
    details: r.details || undefined,
    createdAt: r.created_at,
  }));
}

function getProducts(includeInactive = false): ProductOption[] {
  const rows = includeInactive
    ? sqlDb.prepare('SELECT * FROM products ORDER BY sort_order ASC, name ASC').all()
    : sqlDb.prepare('SELECT * FROM products WHERE active = 1 ORDER BY sort_order ASC, name ASC').all();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return rows.map((r: any) => ({
    id: r.id,
    name: r.name,
    subtitle: r.subtitle,
    price: r.price,
    volume: r.volume,
    active: r.active === 1,
  }));
}

function nextOrderId(): string {
  const row = getSettingsRow();
  const seq = Number(row.seq) || 1001;
  sqlDb.prepare('UPDATE settings SET seq = ? WHERE id = 1').run(seq + 1);
  return `PD-A${seq}`;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const token = authHeader.slice(7).trim();
  const claims = verifyAuthToken(token);
  if (!claims) {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
  const user = getUserByUsername(claims.u);
  if (!user || !user.active) {
    return res.status(401).json({ error: 'This account is inactive or no longer exists.' });
  }
  req.authUser = user;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.authUser.r)) {
      return res.status(422).json({ error: 'You do not have permission to perform this action.' });
    }
    next();
  };
}

function requireAdminOpsActive(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  // Super Admin is never blocked by the Admin Operations Halt switch
  if (req.authUser.r === 'super_admin') {
    return next();
  }
  if (req.authUser.r === 'admin') {
    const row = getSettingsRow();
    if (row.admin_ops_halted === 1) {
      const reason = row.admin_ops_halt_reason
        ? ` Reason: ${row.admin_ops_halt_reason}`
        : '';
      return res.status(423).json({
        error: `Admin operations have been stopped by Super Admin.${reason}`,
      });
    }
  }
  next();
}

function normalizePhMobile(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^639\d{9}$/.test(digits)) return '0' + digits.slice(2);
  if (/^9\d{9}$/.test(digits)) return '0' + digits;
  return null;
}

function getScopedBootstrapForUser(user: StoredUser) {
  if (user.r === 'super_admin' || user.r === 'admin') {
    const users = sqlDb
      .prepare('SELECT u, n, r, ph, a, active FROM users ORDER BY created_at DESC')
      .all()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => ({
        u: r.u,
        n: r.n,
        r: r.r as UserRole,
        ph: r.ph || undefined,
        a: r.a || undefined,
        active: r.active === 1,
      }));
    const gallons = sqlDb.prepare('SELECT c, o FROM gallons ORDER BY c ASC').all() as unknown as Gallon[];
    const orders = sqlDb.prepare('SELECT * FROM orders ORDER BY t ASC').all().map(mapOrderRow);
    const transactions = sqlDb
      .prepare('SELECT * FROM transactions ORDER BY created_at ASC')
      .all()
      .map(mapTxnRow);

    return {
      users,
      gallons,
      orders,
      transactions,
      products: getProducts(true),
      settings: getPublicSettings(),
      auditLogs: user.r === 'super_admin' ? getAuditLogs(200) : [],
    };
  }

  if (user.r === 'staff' || user.r === 'rider') {
    const gallons = sqlDb.prepare('SELECT c, o FROM gallons ORDER BY c ASC').all() as unknown as Gallon[];
    const orders = sqlDb.prepare('SELECT * FROM orders ORDER BY t ASC').all().map(mapOrderRow);
    return {
      users: [],
      gallons,
      orders,
      transactions: [],
      products: getProducts(false),
      settings: getPublicSettings(),
      auditLogs: [],
    };
  }

  const gallons = sqlDb
    .prepare('SELECT c, o FROM gallons WHERE o = ? ORDER BY c ASC')
    .all(user.u) as unknown as Gallon[];
  const orders = sqlDb
    .prepare('SELECT * FROM orders WHERE u = ? ORDER BY t ASC')
    .all(user.u)
    .map(mapOrderRow);
  const transactions = sqlDb
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at ASC')
    .all(user.u)
    .map(mapTxnRow);

  return {
    users: [],
    gallons,
    orders,
    transactions,
    products: getProducts(false),
    settings: getPublicSettings(),
    auditLogs: [],
  };
}

function fulfillPaymongoSession(
  localSessionId: string,
  paymongoPaymentId: string,
  channel: 'paymongo_gcash'
): Order | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ps = sqlDb.prepare('SELECT * FROM paymongo_sessions WHERE id = ?').get(localSessionId) as any;
  if (!ps) return null;

  if (ps.status === 'paid' && ps.order_id) {
    const existing = sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(ps.order_id);
    return existing ? mapOrderRow(existing) : null;
  }

  const paidAt = Date.now();
  let finalOrder: Order | null = null;

  if (ps.draft_json) {
    const draft = JSON.parse(ps.draft_json) as {
      u: string;
      productId: string;
      productName: string;
      unitPrice: number;
      q: number;
      totalAmount: number;
      a: string;
      notes?: string;
    };
    const newId = nextOrderId();
    sqlDb
      .prepare(
        `INSERT INTO orders (
          id, u, product_id, product_name, unit_price, q, total_amount, a, notes,
          s, t, payment_method, payment_status, gcash_ref, gcash_session_id, gcash_mobile, paid_at, verified_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'gcash', 'paid', ?, ?, NULL, ?, 'PayMongo Online')`
      )
      .run(
        newId,
        draft.u,
        draft.productId,
        draft.productName,
        draft.unitPrice,
        draft.q,
        draft.totalAmount,
        draft.a,
        draft.notes || null,
        paidAt,
        paymongoPaymentId,
        localSessionId,
        paidAt
      );
    finalOrder = mapOrderRow(sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(newId));
  } else if (ps.order_id) {
    sqlDb
      .prepare(
        `UPDATE orders SET
          payment_method = 'gcash',
          payment_status = 'paid',
          gcash_ref = ?,
          gcash_session_id = ?,
          paid_at = ?,
          verified_by = 'PayMongo Online'
        WHERE id = ?`
      )
      .run(paymongoPaymentId, localSessionId, paidAt, ps.order_id);
    const row = sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(ps.order_id);
    if (row) finalOrder = mapOrderRow(row);
  }

  if (finalOrder) {
    const owner = getUserByUsername(finalOrder.u);
    const txnId = `TXN-${Date.now().toString(36).toUpperCase()}`;
    sqlDb
      .prepare(
        `INSERT INTO transactions (
          id, session_id, order_id, user_id, customer_name, mobile, amount, gcash_ref, channel, status, verified_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', 'PayMongo Online', ?)`
      )
      .run(
        txnId,
        localSessionId,
        finalOrder.id,
        finalOrder.u,
        owner?.n || finalOrder.u,
        owner?.ph || 'PayMongo Checkout',
        finalOrder.totalAmount,
        paymongoPaymentId,
        channel,
        paidAt
      );

    sqlDb
      .prepare("UPDATE paymongo_sessions SET status = 'paid', order_id = ? WHERE id = ?")
      .run(finalOrder.id, localSessionId);
  }

  return finalOrder;
}

function verifyPaymongoSignature(rawBody: Buffer, sigHeader: string, webhookSecret: string): boolean {
  const parts = Object.fromEntries(
    sigHeader.split(',').map((kv) => {
      const idx = kv.indexOf('=');
      return idx === -1 ? [kv.trim(), ''] : [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()];
    })
  );
  const timestamp = parts.t;
  const sig = parts.li || parts.te;
  if (!timestamp || !sig) return false;
  const signedPayload = `${timestamp}.${rawBody.toString('utf-8')}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload)
    .digest('hex');
  return timingSafeStringEqual(sig, expected);
}

async function startServer() {
  const app = express();

  // PayMongo Webhook MUST receive raw body BEFORE express.json()
  app.post(
    '/api/webhooks/paymongo',
    express.raw({ type: 'application/json' }),
    (req, res) => {
      const webhookSecret = process.env.PAYMONGO_WEBHOOK_SECRET || '';
      if (!webhookSecret) {
        return res.status(400).json({ error: 'PayMongo webhook secret is not configured.' });
      }
      const sigHeader = String(req.headers['paymongo-signature'] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''));
      if (!verifyPaymongoSignature(rawBody, sigHeader, webhookSecret)) {
        return res.status(400).json({ error: 'Invalid PayMongo signature.' });
      }

      try {
        const event = JSON.parse(rawBody.toString('utf-8'));
        const eventType = event?.data?.attributes?.type;
        if (eventType === 'checkout_session.payment.paid') {
          const checkoutData = event?.data?.attributes?.data;
          const localSessionId = checkoutData?.attributes?.metadata?.local_session_id;
          const payId =
            checkoutData?.attributes?.payments?.[0]?.id ||
            checkoutData?.attributes?.payment_intent?.id ||
            checkoutData?.id;
          if (localSessionId && payId) {
            fulfillPaymongoSession(String(localSessionId), String(payId), 'paymongo_gcash');
          }
        }
        return res.status(200).json({ received: true });
      } catch {
        return res.status(400).json({ error: 'Malformed PayMongo webhook payload.' });
      }
    }
  );

  app.use(express.json());

  // Google Play Store Trusted Web Activity (TWA) Digital Asset Links endpoint
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const row = getSettingsRow();
    const pkg = String(row.android_package_name || '').trim();
    const sha = String(row.android_sha256 || '').trim();
    if (!pkg || !sha) {
      return res.json([]);
    }
    return res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: [sha],
        },
      },
    ]);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pure-drop-api', storage: 'sqlite-wal' });
  });

  // Public settings & active product catalog safe for unauthenticated visitors
  app.get('/api/settings/public', (_req, res) => {
    res.json({
      settings: getPublicSettings(),
      products: getProducts(false),
    });
  });

  // Authenticated scoped bootstrap
  app.get('/api/bootstrap', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(getScopedBootstrapForUser(req.authUser!));
  });

  // Public QR gallon status check without exposing customer usernames
  app.get('/api/gallons/check/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const gallon = sqlDb.prepare('SELECT c, o FROM gallons WHERE c = ?').get(code) as
      | Gallon
      | undefined;
    if (!gallon) {
      return res.status(404).json({ error: `Gallon ${code} was not found in our registry.` });
    }
    let ownedByCaller = false;
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const claims = verifyAuthToken(authHeader.slice(7).trim());
      if (claims && gallon.o === claims.u) {
        ownedByCaller = true;
      }
    }
    return res.json({
      code: gallon.c,
      claimed: Boolean(gallon.o),
      ownedByCaller,
    });
  });

  // =========================================================================
  // Authentication & Owner Admin Claim Routes
  // =========================================================================

  app.post('/api/auth/claim-admin', (req, res) => {
    const rateKey = `claim:${req.ip}`;
    const limit = checkRateLimit(rateKey);
    if (limit.blocked) {
      return res.status(429).json({
        error: `Too many setup attempts. Wait ${limit.retryAfterSec}s before trying again.`,
      });
    }

    const ownerSetupCode = String(process.env.PUREDROP_OWNER_SETUP_CODE || '').trim();
    if (ownerSetupCode) {
      const providedCode = String(req.body?.envPasscode || '').trim();
      if (!timingSafeStringEqual(providedCode, ownerSetupCode)) {
        recordFailedAttempt(rateKey);
        return res.status(401).json({
          error: 'Invalid Owner Setup Code.',
        });
      }
    }

    const username = String(req.body?.username || '').trim();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const staffPin = String(req.body?.staffPin || '').trim();
    const stationName = String(req.body?.stationName || '').trim();

    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
      return res.status(400).json({
        error: 'Super Admin username must be 3–32 characters (letters, numbers, dot, underscore, hyphen).',
      });
    }
    if (!name) {
      return res.status(400).json({ error: 'Owner full name is required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Super Admin password must be at least 8 characters long.' });
    }
    if (staffPin && staffPin.length < 4) {
      return res.status(400).json({ error: 'Staff Station PIN must be at least 4 characters.' });
    }

    sqlDb.exec('BEGIN IMMEDIATE;');
    try {
      const row = getSettingsRow();
      const existingOwners = (
        sqlDb
          .prepare("SELECT COUNT(*) AS cnt FROM users WHERE r IN ('super_admin', 'admin')")
          .get() as { cnt: number }
      ).cnt;

      if (row.admin_claimed === 1 || existingOwners > 0) {
        sqlDb.exec('ROLLBACK;');
        return res.status(409).json({
          error: 'Super Admin account has already been claimed. Sign in instead.',
        });
      }

      if (getUserByUsername(username)) {
        sqlDb.exec('ROLLBACK;');
        return res.status(409).json({ error: 'That username is already in use.' });
      }

      const passwordHash = hashSecret(password);
      sqlDb
        .prepare(
          'INSERT INTO users (u, password_hash, n, r, active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
        )
        .run(username, passwordHash, name, 'super_admin', Date.now());

      const pinHash = staffPin ? hashSecret(staffPin) : null;
      const reqPin = staffPin ? 1 : 0;
      sqlDb
        .prepare(
          `UPDATE settings SET
            admin_claimed = 1,
            station_name = COALESCE(NULLIF(?, ''), station_name),
            staff_pin_hash = COALESCE(?, staff_pin_hash),
            require_staff_pin = ?
          WHERE id = 1`
        )
        .run(stationName, pinHash, reqPin);

      logAudit(username, 'super_admin', 'claim_super_admin', username, 'Station Super Admin account claimed');
      sqlDb.exec('COMMIT;');
      checkpointDb();
    } catch (err) {
      try {
        sqlDb.exec('ROLLBACK;');
      } catch {
        // already rolled back
      }
      throw err;
    }

    clearRateLimit(rateKey);
    const superAdminUser = getUserByUsername(username)!;
    const token = signAuthToken(superAdminUser);
    return res.status(201).json({
      token,
      user: sanitizeUser(superAdminUser),
      settings: getPublicSettings(),
    });
  });

  function handleUnifiedLogin(req: express.Request, res: express.Response) {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const stationPin = String(req.body?.stationPin || '').trim();
    const portalRaw = String(req.body?.portal || '').trim().toLowerCase();
    const portal =
      portalRaw === 'customer' ||
      portalRaw === 'admin' ||
      portalRaw === 'staff' ||
      portalRaw === 'rider'
        ? portalRaw
        : null;
    const rateKey = `login:${req.ip}:${username.toLowerCase()}`;

    const limit = checkRateLimit(rateKey);
    if (limit.blocked) {
      return res.status(429).json({
        error: `Too many failed sign-in attempts. Wait ${limit.retryAfterSec}s before trying again.`,
      });
    }

    const user = getUserByUsername(username);
    if (!user || !verifySecret(password, user.passwordHash)) {
      recordFailedAttempt(rateKey);
      return res.status(401).json({ error: 'Incorrect username or password.' });
    }
    if (!user.active) {
      return res.status(401).json({ error: 'This account is currently disabled.' });
    }

    if (portal) {
      const portalMatches =
        (portal === 'customer' && user.r === 'customer') ||
        (portal === 'admin' && (user.r === 'admin' || user.r === 'super_admin')) ||
        (portal === 'staff' && user.r === 'staff') ||
        (portal === 'rider' && user.r === 'rider');

      if (!portalMatches) {
        const expectedPortal =
          user.r === 'super_admin' || user.r === 'admin'
            ? 'Admin'
            : user.r === 'staff'
              ? 'Staff'
              : user.r === 'rider'
                ? 'Rider'
                : 'Customer';
        return res.status(401).json({
          error: `This account is registered as ${expectedPortal}. Select the ${expectedPortal} tab above to sign in.`,
        });
      }
    }

    const settingsRow = getSettingsRow();
    if (
      (user.r === 'staff' || user.r === 'rider') &&
      settingsRow.require_staff_pin === 1 &&
      settingsRow.staff_pin_hash
    ) {
      if (!stationPin) {
        return res.status(401).json({
          error: `Enter the Station Access PIN to complete ${
            user.r === 'rider' ? 'Rider' : 'Staff'
          } sign in.`,
          requiresPin: true,
        });
      }
      const pinOk = verifySecret(stationPin, settingsRow.staff_pin_hash);
      if (!pinOk) {
        recordFailedAttempt(rateKey);
        return res.status(401).json({
          error: `Invalid Station Access PIN for ${user.r === 'rider' ? 'rider' : 'staff'} login.`,
          requiresPin: true,
        });
      }
    }

    clearRateLimit(rateKey);
    if (user.r !== 'customer') {
      logAudit(user.u, user.r, 'team_login', user.u, `${user.r} signed in`);
    }
    const token = signAuthToken(user);
    return res.json({ token, user: sanitizeUser(user) });
  }

  app.post('/api/auth/login', handleUnifiedLogin);
  app.post('/api/auth/team-login', handleUnifiedLogin);

  app.post('/api/auth/signup', (req, res) => {
    const n = String(req.body?.name || '').trim();
    const u = String(req.body?.username || '').trim();
    const p = String(req.body?.password || '');
    const ph = String(req.body?.phone || '').trim();
    const a = String(req.body?.address || '').trim();
    const code = String(req.body?.gallonCode || '').trim().toUpperCase();

    if (!n || !/^[a-zA-Z0-9._-]{3,32}$/.test(u) || p.length < 6) {
      return res.status(400).json({
        error: 'Enter your full name, a 3+ character username, and a password of at least 6 characters.',
      });
    }
    const dup = sqlDb.prepare('SELECT u FROM users WHERE LOWER(u) = LOWER(?)').get(u);
    if (dup) {
      return res.status(409).json({ error: 'That username is already taken.' });
    }

    if (code) {
      const gallon = sqlDb.prepare('SELECT c, o FROM gallons WHERE c = ?').get(code) as
        | Gallon
        | undefined;
      if (!gallon) {
        return res.status(404).json({ error: `Gallon code ${code} was not found.` });
      }
      if (gallon.o) {
        return res.status(409).json({ error: `Gallon ${code} is already registered to another account.` });
      }
    }

    const passwordHash = hashSecret(p);
    sqlDb
      .prepare(
        'INSERT INTO users (u, password_hash, n, r, ph, a, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
      )
      .run(u, passwordHash, n, 'customer', ph || null, a || null, Date.now());

    if (code) {
      sqlDb.prepare('UPDATE gallons SET o = ? WHERE c = ?').run(u, code);
    }

    const created = getUserByUsername(u)!;
    const token = signAuthToken(created);
    const myGallons = sqlDb
      .prepare('SELECT c, o FROM gallons WHERE o = ?')
      .all(u) as unknown as Gallon[];
    return res.status(201).json({
      token,
      user: sanitizeUser(created),
      gallons: myGallons,
    });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const nextName = req.body?.name !== undefined ? String(req.body.name).trim() : user.n;
    const nextPhone = req.body?.phone !== undefined ? String(req.body.phone).trim() : user.ph;
    const nextAddress = req.body?.address !== undefined ? String(req.body.address).trim() : user.a;
    const nextUsername =
      req.body?.newUsername !== undefined ? String(req.body.newUsername).trim() : user.u;

    if (!nextName) {
      return res.status(400).json({ error: 'Display name cannot be empty.' });
    }

    let nextPasswordHash = user.passwordHash;
    if (req.body?.newPassword) {
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body.newPassword);
      if (!verifySecret(currentPassword, user.passwordHash)) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
      const minPwdLen = user.r === 'admin' || user.r === 'super_admin' ? 8 : 6;
      if (newPassword.length < minPwdLen) {
        return res.status(400).json({
          error: `New password must be at least ${minPwdLen} characters.`,
        });
      }
      nextPasswordHash = hashSecret(newPassword);
    }

    if (nextUsername !== user.u) {
      if (!/^[a-zA-Z0-9._-]{3,32}$/.test(nextUsername)) {
        return res.status(400).json({ error: 'Username must be 3–32 valid characters.' });
      }
      const conflict = sqlDb
        .prepare('SELECT u FROM users WHERE LOWER(u) = LOWER(?) AND u != ?')
        .get(nextUsername, user.u);
      if (conflict) {
        return res.status(409).json({ error: 'That username is already taken.' });
      }
      sqlDb.exec('PRAGMA foreign_keys = OFF;');
      try {
        sqlDb
          .prepare('UPDATE users SET u = ?, password_hash = ?, n = ?, ph = ?, a = ? WHERE u = ?')
          .run(nextUsername, nextPasswordHash, nextName, nextPhone || null, nextAddress || null, user.u);
        sqlDb.prepare('UPDATE orders SET u = ? WHERE u = ?').run(nextUsername, user.u);
        sqlDb.prepare('UPDATE gallons SET o = ? WHERE o = ?').run(nextUsername, user.u);
        sqlDb.prepare('UPDATE transactions SET user_id = ? WHERE user_id = ?').run(nextUsername, user.u);
      } finally {
        sqlDb.exec('PRAGMA foreign_keys = ON;');
      }
    } else {
      sqlDb
        .prepare('UPDATE users SET password_hash = ?, n = ?, ph = ?, a = ? WHERE u = ?')
        .run(nextPasswordHash, nextName, nextPhone || null, nextAddress || null, user.u);
    }

    const updated = getUserByUsername(nextUsername)!;
    const refreshedToken = signAuthToken(updated);
    return res.json({ token: refreshedToken, user: sanitizeUser(updated) });
  });

  // =========================================================================
  // Super Admin Control & Monitoring Routes
  // =========================================================================

  app.post('/api/super-admin/toggle-admin-ops', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const halted = Boolean(req.body?.halted);
    const reason = String(req.body?.reason || '').trim();
    const actor = req.authUser!.u;
    const now = Date.now();

    if (halted) {
      sqlDb
        .prepare(
          'UPDATE settings SET admin_ops_halted = 1, admin_ops_halt_reason = ?, admin_ops_halted_by = ?, admin_ops_halted_at = ? WHERE id = 1'
        )
        .run(reason || 'Operations paused by Super Admin', actor, now);
      logAudit(actor, 'super_admin', 'halt_admin_ops', 'all_admins', reason || 'Admin operations stopped');
    } else {
      sqlDb
        .prepare(
          "UPDATE settings SET admin_ops_halted = 0, admin_ops_halt_reason = '', admin_ops_halted_by = '', admin_ops_halted_at = NULL WHERE id = 1"
        )
        .run();
      logAudit(actor, 'super_admin', 'resume_admin_ops', 'all_admins', 'Admin operations resumed');
    }

    return res.json({
      settings: getPublicSettings(),
      auditLogs: getAuditLogs(200),
    });
  });

  app.patch('/api/super-admin/users/:username/role', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
    const targetUsername = String(req.params.username || '');
    const rawRole = String(req.body?.role || '');
    const nextRole =
      rawRole === 'admin' || rawRole === 'staff' || rawRole === 'rider' ? rawRole : null;
    if (!nextRole) {
      return res.status(400).json({ error: 'Role must be admin, staff, or rider.' });
    }
    const target = getUserByUsername(targetUsername);
    if (!target) return res.status(404).json({ error: 'Account not found.' });
    if (target.r === 'super_admin' || target.r === 'customer') {
      return res.status(422).json({
        error: 'Only admin, staff, and rider accounts can be switched between team roles.',
      });
    }
    sqlDb.prepare('UPDATE users SET r = ? WHERE u = ?').run(nextRole, target.u);
    logAudit(req.authUser!.u, 'super_admin', 'change_role', target.u, `${target.r} -> ${nextRole}`);

    const users = sqlDb
      .prepare('SELECT u, n, r, ph, a, active FROM users ORDER BY created_at DESC')
      .all()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => ({
        u: r.u,
        n: r.n,
        r: r.r as UserRole,
        ph: r.ph || undefined,
        a: r.a || undefined,
        active: r.active === 1,
      }));
    return res.json({ users, auditLogs: getAuditLogs(200) });
  });

  // =========================================================================
  // Admin Operations, Products, Payments & Play Store Routes
  // =========================================================================

  app.patch('/api/admin/settings', requireAuth, requireRole('super_admin', 'admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const cur = getSettingsRow();
    const stationName =
      req.body?.stationName !== undefined
        ? String(req.body.stationName).trim()
        : cur.station_name;
    const welcomeMessage =
      req.body?.welcomeMessage !== undefined
        ? String(req.body.welcomeMessage).trim()
        : cur.welcome_message;
    const supportPhone =
      req.body?.supportPhone !== undefined
        ? String(req.body.supportPhone).trim()
        : cur.support_phone;
    const stationAddress =
      req.body?.stationAddress !== undefined
        ? String(req.body.stationAddress).trim()
        : cur.station_address;
    const requireStaffPin =
      req.body?.requireStaffPin !== undefined
        ? (req.body.requireStaffPin ? 1 : 0)
        : cur.require_staff_pin;
    const newStaffPin = req.body?.newStaffPin ? String(req.body.newStaffPin).trim() : '';

    const gcashMerchantName =
      req.body?.gcashMerchantName !== undefined
        ? String(req.body.gcashMerchantName).trim()
        : cur.gcash_merchant_name;
    const gcashMerchantNumberRaw =
      req.body?.gcashMerchantNumber !== undefined
        ? String(req.body.gcashMerchantNumber).trim()
        : cur.gcash_merchant_number;

    const androidPackageName =
      req.body?.androidPackageName !== undefined
        ? String(req.body.androidPackageName).trim()
        : cur.android_package_name;
    const androidSha256 =
      req.body?.androidSha256 !== undefined
        ? String(req.body.androidSha256).trim()
        : cur.android_sha256;

    if (!stationName) {
      return res.status(400).json({ error: 'Station name cannot be empty.' });
    }
    if (newStaffPin && newStaffPin.length < 4) {
      return res.status(400).json({ error: 'Staff Station PIN must be at least 4 characters.' });
    }

    let gcashMerchantNumber = gcashMerchantNumberRaw;
    if (gcashMerchantNumberRaw) {
      const normalized = normalizePhMobile(gcashMerchantNumberRaw);
      if (!normalized) {
        return res.status(400).json({
          error: 'Enter a valid 11-digit Philippine GCash mobile number (e.g. 09171234567).',
        });
      }
      gcashMerchantNumber = normalized;
    }

    const nextPinHash = newStaffPin ? hashSecret(newStaffPin) : cur.staff_pin_hash;

    sqlDb
      .prepare(
        `UPDATE settings SET
          station_name = ?,
          welcome_message = ?,
          support_phone = ?,
          station_address = ?,
          require_staff_pin = ?,
          staff_pin_hash = ?,
          gcash_merchant_name = ?,
          gcash_merchant_number = ?,
          android_package_name = ?,
          android_sha256 = ?
        WHERE id = 1`
      )
      .run(
        stationName,
        welcomeMessage,
        supportPhone,
        stationAddress,
        requireStaffPin,
        nextPinHash,
        gcashMerchantName,
        gcashMerchantNumber,
        androidPackageName,
        androidSha256
      );

    logAudit(req.authUser!.u, req.authUser!.r, 'update_settings', 'station_settings', `Station: ${stationName}`);
    return res.json({
      settings: getPublicSettings(),
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  app.post('/api/admin/products', requireAuth, requireRole('super_admin', 'admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const subtitle = String(req.body?.subtitle || '').trim();
    const volume = String(req.body?.volume || '18.9 L').trim();
    const price = Number(req.body?.price);

    if (!name || !Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: 'Provide a valid product name and positive PHP price.' });
    }
    const id =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) +
      '-' +
      Math.floor(100 + Math.random() * 900);

    sqlDb
      .prepare(
        'INSERT INTO products (id, name, subtitle, price, volume, active, sort_order) VALUES (?, ?, ?, ?, ?, 1, 10)'
      )
      .run(id, name, subtitle || 'Purified drinking water', price, volume);

    logAudit(req.authUser!.u, req.authUser!.r, 'create_product', id, `${name} (₱${price})`);
    return res.status(201).json({
      products: getProducts(true),
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  app.patch('/api/admin/products/:id', requireAuth, requireRole('super_admin', 'admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cur = sqlDb.prepare('SELECT * FROM products WHERE id = ?').get(id) as any;
    if (!cur) return res.status(404).json({ error: 'Product not found.' });

    const name = req.body?.name !== undefined ? String(req.body.name).trim() : cur.name;
    const subtitle =
      req.body?.subtitle !== undefined ? String(req.body.subtitle).trim() : cur.subtitle;
    const volume = req.body?.volume !== undefined ? String(req.body.volume).trim() : cur.volume;
    const price = req.body?.price !== undefined ? Number(req.body.price) : cur.price;
    const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : cur.active;

    if (!name || !Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: 'Invalid product name or price.' });
    }

    sqlDb
      .prepare('UPDATE products SET name = ?, subtitle = ?, volume = ?, price = ?, active = ? WHERE id = ?')
      .run(name, subtitle, volume, price, active, id);

    logAudit(req.authUser!.u, req.authUser!.r, 'update_product', id, `${name} · ₱${price} · active=${active === 1}`);
    return res.json({
      products: getProducts(true),
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  app.get('/api/admin/export-backup', requireAuth, requireRole('super_admin', 'admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    logAudit(req.authUser!.u, req.authUser!.r, 'export_backup', 'puredrop.db', 'Downloaded JSON backup');
    const data = {
      exportedAt: new Date().toISOString(),
      settings: getPublicSettings(),
      products: getProducts(true),
      users: sqlDb
        .prepare('SELECT u, n, r, ph, a, active, created_at FROM users')
        .all(),
      gallons: sqlDb.prepare('SELECT c, o, created_at FROM gallons').all(),
      orders: sqlDb.prepare('SELECT * FROM orders').all().map(mapOrderRow),
      transactions: sqlDb.prepare('SELECT * FROM transactions').all().map(mapTxnRow),
    };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="puredrop-backup.json"');
    res.send(JSON.stringify(data, null, 2));
  });

  app.post('/api/staff', requireAuth, requireRole('super_admin', 'admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const u = String(req.body?.username || '').trim();
    const p = String(req.body?.password || '');
    const n = String(req.body?.name || '').trim();
    const rawRole = String(req.body?.role || 'staff');
    const requestedRole =
      rawRole === 'admin' ? 'admin' : rawRole === 'rider' ? 'rider' : 'staff';

    if (requestedRole === 'admin' && req.authUser!.r !== 'super_admin') {
      return res.status(422).json({ error: 'Only Super Admin can create Admin accounts.' });
    }

    const minPwd = requestedRole === 'admin' ? 8 : 6;
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(u) || p.length < minPwd || !n) {
      return res.status(400).json({
        error: `Provide a valid username (3+ chars), password (${minPwd}+ chars), and full name.`,
      });
    }
    if (sqlDb.prepare('SELECT u FROM users WHERE LOWER(u) = LOWER(?)').get(u)) {
      return res.status(409).json({ error: 'Username already taken.' });
    }
    sqlDb
      .prepare(
        'INSERT INTO users (u, password_hash, n, r, active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
      )
      .run(u, hashSecret(p), n, requestedRole, Date.now());

    logAudit(req.authUser!.u, req.authUser!.r, 'create_team_user', u, `Created ${requestedRole} account`);

    const users = sqlDb
      .prepare('SELECT u, n, r, ph, a, active FROM users ORDER BY created_at DESC')
      .all()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => ({
        u: r.u,
        n: r.n,
        r: r.r as UserRole,
        ph: r.ph || undefined,
        a: r.a || undefined,
        active: r.active === 1,
      }));
    return res.status(201).json({
      users,
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  app.patch('/api/staff/:username/status', requireAuth, requireRole('super_admin', 'admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const targetUsername = String(req.params.username || '');
    const target = getUserByUsername(targetUsername);
    if (!target) return res.status(404).json({ error: 'Account not found.' });
    if (target.u === req.authUser!.u) {
      return res.status(400).json({ error: 'You cannot disable your own account.' });
    }
    if (target.r === 'super_admin') {
      return res.status(422).json({ error: 'Super Admin accounts cannot be disabled.' });
    }
    if (target.r === 'admin' && req.authUser!.r !== 'super_admin') {
      return res.status(422).json({ error: 'Only Super Admin can stop or restore an Admin account.' });
    }

    const nextActive = req.body?.active ? 1 : 0;
    sqlDb.prepare('UPDATE users SET active = ? WHERE u = ?').run(nextActive, target.u);
    logAudit(
      req.authUser!.u,
      req.authUser!.r,
      nextActive === 1 ? 'enable_user' : 'disable_user',
      target.u,
      `${target.r} account ${nextActive === 1 ? 'enabled' : 'stopped/disabled'}`
    );

    const users = sqlDb
      .prepare('SELECT u, n, r, ph, a, active FROM users ORDER BY created_at DESC')
      .all()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => ({
        u: r.u,
        n: r.n,
        r: r.r as UserRole,
        ph: r.ph || undefined,
        a: r.a || undefined,
        active: r.active === 1,
      }));
    return res.json({
      users,
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  app.post('/api/staff/:username/reset-password', requireAuth, requireRole('super_admin', 'admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const target = getUserByUsername(String(req.params.username || ''));
    if (!target) return res.status(404).json({ error: 'Account not found.' });
    if (target.r === 'super_admin' && target.u !== req.authUser!.u) {
      return res.status(422).json({ error: 'You cannot reset another Super Admin’s password.' });
    }
    if (target.r === 'admin' && req.authUser!.r !== 'super_admin') {
      return res.status(422).json({ error: 'Only Super Admin can reset an Admin password.' });
    }

    const newPassword = String(req.body?.newPassword || '');
    const minLen = target.r === 'admin' || target.r === 'super_admin' ? 8 : 6;
    if (newPassword.length < minLen) {
      return res.status(400).json({ error: `Password must be at least ${minLen} characters.` });
    }
    sqlDb
      .prepare('UPDATE users SET password_hash = ? WHERE u = ?')
      .run(hashSecret(newPassword), target.u);
    logAudit(req.authUser!.u, req.authUser!.r, 'reset_password', target.u, `Password reset for ${target.r}`);
    return res.json({
      ok: true,
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  app.post('/api/gallons/generate', requireAuth, requireRole('super_admin', 'admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const rows = sqlDb.prepare('SELECT c FROM gallons').all() as { c: string }[];
    const maxNum = rows.reduce((max, g) => Math.max(max, Number(g.c.slice(3)) || 1000), 1000);
    const ins = sqlDb.prepare('INSERT INTO gallons (c, o, created_at) VALUES (?, NULL, ?)');
    const now = Date.now();
    for (let i = 1; i <= 6; i++) {
      ins.run(`PD-${maxNum + i}`, now);
    }
    logAudit(req.authUser!.u, req.authUser!.r, 'generate_gallons', `PD-${maxNum + 1}..PD-${maxNum + 6}`, 'Generated 6 QR gallon codes');
    const gallons = sqlDb.prepare('SELECT c, o FROM gallons ORDER BY c ASC').all() as unknown as Gallon[];
    return res.status(201).json({
      gallons,
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  app.post('/api/gallons/claim', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.r !== 'customer') {
      return res.status(422).json({ error: 'Only customer accounts can claim personal gallons.' });
    }
    const code = String(req.body?.code || '').trim().toUpperCase();
    const gallon = sqlDb.prepare('SELECT c, o FROM gallons WHERE c = ?').get(code) as
      | Gallon
      | undefined;
    if (!gallon) {
      return res.status(404).json({ error: `Gallon ${code} was not found.` });
    }
    if (gallon.o && gallon.o !== user.u) {
      return res.status(409).json({ error: `Gallon ${code} is already linked to another customer.` });
    }
    sqlDb.prepare('UPDATE gallons SET o = ? WHERE c = ?').run(user.u, code);
    const myGallons = sqlDb
      .prepare('SELECT c, o FROM gallons WHERE o = ? ORDER BY c ASC')
      .all(user.u) as unknown as Gallon[];
    return res.json({ gallon: { c: code, o: user.u }, gallons: myGallons });
  });

  // Public order status lookup by exact Order ID
  app.get('/api/orders/track/:id', (req, res) => {
    const target = String(req.params.id || '').trim().toLowerCase();
    const row = sqlDb.prepare('SELECT * FROM orders WHERE LOWER(id) = ?').get(target);
    if (!row) {
      return res.status(404).json({ error: 'Order not found. Check your order ID.' });
    }
    const order = mapOrderRow(row);
    return res.json({
      order: {
        ...order,
        gcashMobile: undefined,
      },
    });
  });

  // Place Cash on Delivery order
  app.post('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const productId = String(req.body?.productId || '');
    const q = Math.max(1, Math.min(20, Number(req.body?.q) || 1));
    const a = String(req.body?.address || '').trim();
    const notes = String(req.body?.notes || '').trim();
    const paymentMethod = req.body?.paymentMethod === 'gcash' ? 'gcash' : 'cod';

    if (!a) {
      return res.status(400).json({ error: 'Delivery address is required.' });
    }
    if (paymentMethod === 'gcash') {
      return res.status(400).json({ error: 'Use the GCash checkout endpoints for GCash payments.' });
    }

    const products = getProducts(false);
    const product = products.find((p) => p.id === productId) || products[0];
    if (!product) {
      return res.status(400).json({ error: 'No active product selected.' });
    }

    const id = nextOrderId();
    const now = Date.now();
    sqlDb
      .prepare(
        `INSERT INTO orders (
          id, u, product_id, product_name, unit_price, q, total_amount, a, notes,
          s, t, payment_method, payment_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'cod', 'pending')`
      )
      .run(
        id,
        user.u,
        product.id,
        product.name,
        product.price,
        q,
        product.price * q,
        a,
        notes || null,
        now
      );

    const order = mapOrderRow(sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(id));
    logAudit(user.u, user.r, 'place_cod_order', order.id, `${order.q}x ${order.productName} (₱${order.totalAmount})`);
    const scoped = getScopedBootstrapForUser(user);
    return res.status(201).json({ order, orders: scoped.orders });
  });

  app.post('/api/orders/:id/advance', requireAuth, requireRole('rider', 'staff', 'admin', 'super_admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const row = sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(String(req.params.id || ''));
    if (!row) return res.status(404).json({ error: 'Order not found.' });
    const order = mapOrderRow(row);
    if (order.s < 3) {
      sqlDb.prepare('UPDATE orders SET s = ? WHERE id = ?').run(order.s + 1, order.id);
      logAudit(req.authUser!.u, req.authUser!.r, 'advance_order', order.id, `Stage ${order.s} -> ${order.s + 1}`);
    }
    const updated = mapOrderRow(sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(order.id));
    const allOrders = sqlDb.prepare('SELECT * FROM orders ORDER BY t ASC').all().map(mapOrderRow);
    return res.json({
      order: updated,
      orders: allOrders,
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  // =========================================================================
  // REAL GCash Payment Endpoints (PayMongo API + Direct Merchant GCash)
  // =========================================================================

  // 1. Automated PayMongo Live Checkout Session (requires PAYMONGO_SECRET_KEY)
  app.post('/api/payments/paymongo/create', requireAuth, async (req: AuthenticatedRequest, res) => {
    const secretKey = process.env.PAYMONGO_SECRET_KEY || '';
    if (!secretKey) {
      return res.status(400).json({
        error: 'Automated PayMongo checkout is not enabled yet. Set PAYMONGO_SECRET_KEY in Secrets or use Direct Merchant GCash.',
      });
    }

    const caller = req.authUser!;
    const existingOrderId = req.body?.orderId ? String(req.body.orderId).trim() : null;
    const draft = req.body?.orderDraft;

    let amount = 0;
    let itemName = 'Water Refill Order';
    let itemQty = 1;
    let unitAmount = 0;
    let draftJson: string | null = null;
    let targetOrderId: string | null = null;

    if (existingOrderId) {
      const row = sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(existingOrderId);
      if (!row) return res.status(404).json({ error: 'Order not found.' });
      const order = mapOrderRow(row);
      if (order.u !== caller.u && caller.r !== 'staff' && caller.r !== 'admin' && caller.r !== 'super_admin') {
        return res.status(422).json({ error: 'You cannot pay for another customer’s order.' });
      }
      if (order.paymentStatus === 'paid') {
        return res.status(409).json({ error: `Order ${order.id} is already paid.` });
      }
      amount = order.totalAmount;
      itemName = order.productName;
      itemQty = order.q;
      unitAmount = order.unitPrice;
      targetOrderId = order.id;
    } else if (draft) {
      const address = String(draft.address || '').trim();
      if (!address) return res.status(400).json({ error: 'Delivery address is required.' });
      const products = getProducts(false);
      const product = products.find((p) => p.id === String(draft.productId || '')) || products[0];
      if (!product) return res.status(400).json({ error: 'Product unavailable.' });
      const q = Math.max(1, Math.min(20, Number(draft.q) || 1));
      amount = product.price * q;
      itemName = product.name;
      itemQty = q;
      unitAmount = product.price;
      draftJson = JSON.stringify({
        u: caller.u,
        productId: product.id,
        productName: product.name,
        unitPrice: product.price,
        q,
        totalAmount: amount,
        a: address,
        notes: String(draft.notes || '').trim() || undefined,
      });
    } else {
      return res.status(400).json({ error: 'Missing orderId or orderDraft.' });
    }

    const localSessionId = `PM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const originHeader = req.headers.origin || process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
    const baseUrl = String(originHeader).replace(/\/$/, '');

    try {
      const auth = Buffer.from(`${secretKey}:`).toString('base64');
      const pmRes = await fetch('https://api.paymongo.com/v1/checkout_sessions', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          data: {
            attributes: {
              send_email_receipt: false,
              show_description: true,
              show_line_items: true,
              description: `${getSettingsRow().station_name} — ${itemQty}x ${itemName}`,
              line_items: [
                {
                  currency: 'PHP',
                  amount: Math.round(unitAmount * 100),
                  name: itemName,
                  quantity: itemQty,
                },
              ],
              payment_method_types: ['gcash', 'qrph'],
              success_url: `${baseUrl}/?paymongo_session=${encodeURIComponent(localSessionId)}&status=success`,
              cancel_url: `${baseUrl}/?paymongo_session=${encodeURIComponent(localSessionId)}&status=cancelled`,
              metadata: {
                local_session_id: localSessionId,
                order_id: targetOrderId || 'new_order',
              },
            },
          },
        }),
      });

      const pmJson = await pmRes.json();
      if (!pmRes.ok) {
        const msg = pmJson?.errors?.[0]?.detail || 'PayMongo rejected the checkout session request.';
        return res.status(422).json({ error: msg });
      }

      const paymongoId = pmJson.data.id;
      const checkoutUrl = pmJson.data.attributes.checkout_url;

      sqlDb
        .prepare(
          `INSERT INTO paymongo_sessions (id, paymongo_id, created_by, order_id, draft_json, amount, checkout_url, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
        )
        .run(
          localSessionId,
          paymongoId,
          caller.u,
          targetOrderId,
          draftJson,
          amount,
          checkoutUrl,
          Date.now()
        );

      return res.status(201).json({
        sessionId: localSessionId,
        paymongoId,
        checkoutUrl,
        amount,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to reach PayMongo servers.',
      });
    }
  });

  app.post('/api/payments/paymongo/verify', requireAuth, async (req: AuthenticatedRequest, res) => {
    const secretKey = process.env.PAYMONGO_SECRET_KEY || '';
    if (!secretKey) {
      return res.status(400).json({ error: 'PayMongo secret key not configured.' });
    }
    const localSessionId = String(req.body?.sessionId || '');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ps = sqlDb.prepare('SELECT * FROM paymongo_sessions WHERE id = ?').get(localSessionId) as any;
    if (!ps || ps.created_by !== req.authUser!.u) {
      return res.status(404).json({ error: 'Checkout session not found.' });
    }

    if (ps.status === 'paid' && ps.order_id) {
      const scoped = getScopedBootstrapForUser(req.authUser!);
      const order = mapOrderRow(sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(ps.order_id));
      return res.json({ status: 'paid', order, orders: scoped.orders, transactions: scoped.transactions });
    }

    try {
      const auth = Buffer.from(`${secretKey}:`).toString('base64');
      const pmRes = await fetch(
        `https://api.paymongo.com/v1/checkout_sessions/${encodeURIComponent(ps.paymongo_id)}`,
        {
          headers: {
            Authorization: `Basic ${auth}`,
            Accept: 'application/json',
          },
        }
      );
      const pmJson = await pmRes.json();
      if (!pmRes.ok) {
        return res.status(422).json({ error: 'Could not verify session with PayMongo.' });
      }
      const attrs = pmJson?.data?.attributes;
      const paymentStatus = attrs?.payment_intent?.attributes?.status || attrs?.payments?.[0]?.attributes?.status;
      const isPaid = paymentStatus === 'succeeded' || paymentStatus === 'paid';
      if (!isPaid) {
        return res.status(402).json({ error: 'Payment has not been completed in PayMongo yet.' });
      }

      const payId = attrs?.payments?.[0]?.id || attrs?.payment_intent?.id || ps.paymongo_id;
      const order = fulfillPaymongoSession(localSessionId, String(payId), 'paymongo_gcash');
      const scoped = getScopedBootstrapForUser(req.authUser!);
      return res.json({
        status: 'paid',
        order,
        orders: scoped.orders,
        transactions: scoped.transactions,
      });
    } catch {
      return res.status(500).json({ error: 'Error verifying payment status with PayMongo.' });
    }
  });

  // 2. Direct Merchant GCash Transfer + Real Reference Number Submission
  app.post('/api/payments/gcash/submit-direct', requireAuth, (req: AuthenticatedRequest, res) => {
    const caller = req.authUser!;
    const settingsRow = getSettingsRow();
    if (!settingsRow.gcash_merchant_number) {
      return res.status(400).json({
        error: 'Station merchant GCash number has not been configured by the Admin yet.',
      });
    }

    const rawRef = String(req.body?.gcashRef || '').trim().toUpperCase();
    const cleanedRef = rawRef.replace(/\s+/g, '');
    if (!/^[A-Z0-9]{8,20}$/.test(cleanedRef)) {
      return res.status(400).json({
        error: 'Enter the valid GCash Reference Number from your GCash receipt (8–20 digits/characters).',
      });
    }

    const senderMobile = normalizePhMobile(String(req.body?.senderMobile || ''));
    if (!senderMobile) {
      return res.status(400).json({
        error: 'Enter the 11-digit Philippine mobile number used to send the GCash transfer.',
      });
    }

    // Prevent reusing the exact same GCash Reference Number across different orders
    const duplicateRef = sqlDb
      .prepare("SELECT id FROM orders WHERE REPLACE(UPPER(COALESCE(gcash_ref, '')), ' ', '') = ? AND payment_status != 'rejected'")
      .get(cleanedRef);
    if (duplicateRef) {
      return res.status(409).json({
        error: 'That GCash Reference Number has already been submitted on another order.',
      });
    }

    const existingOrderId = req.body?.orderId ? String(req.body.orderId).trim() : null;
    const draft = req.body?.orderDraft;
    const now = Date.now();
    const sessionId = `DIRECT-${now.toString(36).toUpperCase()}`;

    let orderId = '';
    if (existingOrderId) {
      const row = sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(existingOrderId);
      if (!row) return res.status(404).json({ error: 'Order not found.' });
      const existing = mapOrderRow(row);
      if (existing.u !== caller.u && caller.r !== 'staff' && caller.r !== 'admin' && caller.r !== 'super_admin') {
        return res.status(422).json({ error: 'You cannot pay for another customer’s order.' });
      }
      if (existing.paymentStatus === 'paid') {
        return res.status(409).json({ error: `Order ${existing.id} is already paid.` });
      }
      sqlDb
        .prepare(
          `UPDATE orders SET
            payment_method = 'gcash',
            payment_status = 'awaiting_verification',
            gcash_ref = ?,
            gcash_session_id = ?,
            gcash_mobile = ?
          WHERE id = ?`
        )
        .run(rawRef, sessionId, senderMobile, existing.id);
      orderId = existing.id;
    } else if (draft) {
      const address = String(draft.address || '').trim();
      if (!address) return res.status(400).json({ error: 'Delivery address is required.' });
      const products = getProducts(false);
      const product = products.find((p) => p.id === String(draft.productId || '')) || products[0];
      if (!product) return res.status(400).json({ error: 'Product unavailable.' });
      const q = Math.max(1, Math.min(20, Number(draft.q) || 1));
      const newId = nextOrderId();

      sqlDb
        .prepare(
          `INSERT INTO orders (
            id, u, product_id, product_name, unit_price, q, total_amount, a, notes,
            s, t, payment_method, payment_status, gcash_ref, gcash_session_id, gcash_mobile
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'gcash', 'awaiting_verification', ?, ?, ?)`
        )
        .run(
          newId,
          caller.u,
          product.id,
          product.name,
          product.price,
          q,
          product.price * q,
          address,
          String(draft.notes || '').trim() || null,
          now,
          rawRef,
          sessionId,
          senderMobile
        );
      orderId = newId;
    } else {
      return res.status(400).json({ error: 'Missing orderId or orderDraft.' });
    }

    const order = mapOrderRow(sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(orderId));
    const txnId = `TXN-${now.toString(36).toUpperCase()}`;
    sqlDb
      .prepare(
        `INSERT INTO transactions (
          id, session_id, order_id, user_id, customer_name, mobile, amount, gcash_ref, channel, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'direct_gcash', 'awaiting_verification', ?)`
      )
      .run(
        txnId,
        sessionId,
        order.id,
        order.u,
        caller.n,
        senderMobile,
        order.totalAmount,
        rawRef,
        now
      );

    logAudit(caller.u, caller.r, 'submit_direct_gcash', order.id, `Ref ${rawRef} · ₱${order.totalAmount}`);
    const scoped = getScopedBootstrapForUser(caller);
    return res.status(201).json({
      order,
      orders: scoped.orders,
      transactions: scoped.transactions,
    });
  });

  // 3. Staff / Admin / Super Admin confirms or rejects Direct GCash Reference against their real GCash app
  app.post('/api/orders/:id/verify-gcash', requireAuth, requireRole('rider', 'staff', 'admin', 'super_admin'), requireAdminOpsActive, (req: AuthenticatedRequest, res) => {
    const orderId = String(req.params.id || '');
    const decision = req.body?.decision === 'reject' ? 'reject' : 'approve';
    const row = sqlDb.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!row) return res.status(404).json({ error: 'Order not found.' });
    const order = mapOrderRow(row);

    const now = Date.now();
    if (decision === 'approve') {
      sqlDb
        .prepare(
          `UPDATE orders SET
            payment_status = 'paid',
            paid_at = ?,
            verified_by = ?
          WHERE id = ?`
        )
        .run(now, req.authUser!.u, order.id);
      sqlDb
        .prepare("UPDATE transactions SET status = 'paid', verified_by = ? WHERE order_id = ?")
        .run(req.authUser!.u, order.id);
    } else {
      sqlDb
        .prepare(
          `UPDATE orders SET
            payment_status = 'rejected',
            verified_by = ?
          WHERE id = ?`
        )
        .run(req.authUser!.u, order.id);
      sqlDb
        .prepare("UPDATE transactions SET status = 'rejected', verified_by = ? WHERE order_id = ?")
        .run(req.authUser!.u, order.id);
    }

    logAudit(
      req.authUser!.u,
      req.authUser!.r,
      decision === 'approve' ? 'verify_gcash_paid' : 'reject_gcash_ref',
      order.id,
      `GCash ref ${order.gcashRef || 'N/A'} (${decision})`
    );

    const scoped = getScopedBootstrapForUser(req.authUser!);
    return res.json({
      orders: scoped.orders,
      transactions: scoped.transactions,
      auditLogs: req.authUser!.r === 'super_admin' ? getAuditLogs(200) : undefined,
    });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Pure Drop server running on http://0.0.0.0:${PORT} (SQLite WAL)`);
  });
}

startServer();
