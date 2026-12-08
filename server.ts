import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { getRolePermissions, hashPassword, signToken, verifyPassword, verifyToken } from './server/auth.ts';
import { buildIndustryCatalogRecords, isIndustryBusinessType } from './server/industryCatalogs.ts';
import type { DatabaseSchema } from './server/seed.ts';
import { getDb, nextId, saveDb } from './server/store.ts';
import {
  calculateAccountBalances,
  calculateCustomerLedger,
  calculateDocumentTotals,
  calculateProductStock,
  calculateSupplierLedger,
  computeBusinessDashboard,
  computeInvoiceStatus,
  round2,
} from './src/shared/calculationEngine.ts';
import type {
  Account,
  Business,
  BusinessMember,
  Category,
  Complaint,
  Customer,
  IncomeExpense,
  LineItemInput,
  Payment,
  Product,
  PurchaseInvoice,
  Quotation,
  ReturnNote,
  RolePermissions,
  SalesInvoice,
  ServiceItem,
  StockMovement,
  Supplier,
  User,
  UserRole,
  Warehouse,
} from './src/shared/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));

interface AuthedRequest extends Request {
  user?: User;
  business?: Business;
  member?: BusinessMember;
  permissions?: RolePermissions;
}

function sanitizeUser(u: User) {
  const { passwordHash: _omit, ...rest } = u;
  void _omit;
  return rest;
}

function addAudit(params: {
  businessId: string;
  userId: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}) {
  const db = getDb();
  db.auditLogs.unshift({
    id: nextId('aud'),
    ...params,
    timestamp: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

function applyIndustryCatalogToBusiness(db: DatabaseSchema, biz: Business, businessType: string) {
  if (!isIndustryBusinessType(businessType)) {
    return { categoriesCount: 0, productsCount: 0 };
  }
  const primaryWh =
    db.warehouses.find((w) => w.businessId === biz.id && w.isPrimary) ||
    db.warehouses.find((w) => w.businessId === biz.id);
  const firstSupplier = db.suppliers.find((s) => s.businessId === biz.id && !s.archived);

  const catalog = buildIndustryCatalogRecords({
    businessId: biz.id,
    businessType,
    warehouseId: primaryWh?.id,
    preferredSupplierId: firstSupplier?.id,
    pricingMode: biz.defaultPricingMode,
  });

  db.categories = db.categories.filter((c) => !(c.businessId === biz.id && c.type === 'product'));
  db.products = db.products.filter((p) => p.businessId !== biz.id);
  db.stockMovements = db.stockMovements.filter((m) => !(m.businessId === biz.id && m.type === 'opening'));
  db.notifications = db.notifications.filter((n) => !(n.businessId === biz.id && n.type === 'low_stock'));

  db.categories.push(...catalog.categories);
  db.products.push(...catalog.products);

  return { categoriesCount: catalog.categories.length, productsCount: catalog.products.length };
}

function syncLowStockNotifications(business: Business) {
  const db = getDb();
  const products = db.products.filter((p) => p.businessId === business.id);
  const movements = db.stockMovements.filter((m) => m.businessId === business.id);

  for (const product of products) {
    const snap = calculateProductStock({
      product,
      movements,
      valuationMethod: business.valuationMethod,
    });
    if (snap.isLowStock) {
      const existing = db.notifications.find(
        (n) => n.businessId === business.id && n.type === 'low_stock' && n.referenceId === product.id && !n.read
      );
      if (!existing) {
        db.notifications.unshift({
          id: nextId('not'),
          businessId: business.id,
          type: 'low_stock',
          severity: snap.availableStock === 0 ? 'critical' : 'warning',
          title: `Low Stock Alert: ${product.name}`,
          message: `${snap.availableStock} ${product.unit} left (min ${product.minStock}). Suggested reorder: ${snap.suggestedPurchaseQty} ${product.unit}.`,
          referenceId: product.id,
          read: false,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.userId);
  if (!user) {
    res.status(401).json({ error: 'User account not found' });
    return;
  }
  req.user = user;
  next();
}

function requireBusiness(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const db = getDb();
  const requestedBizId = String(req.headers['x-business-id'] || req.query.businessId || '').trim();
  const memberships = db.members.filter((m) => m.userId === req.user!.id && m.status === 'active');

  if (memberships.length === 0) {
    res.status(403).json({ error: 'No active business workspace found for this account' });
    return;
  }

  const chosenMember = requestedBizId
    ? memberships.find((m) => m.businessId === requestedBizId)
    : memberships[0];

  if (!chosenMember) {
    res.status(403).json({ error: 'Access denied for the selected business' });
    return;
  }

  const business = db.businesses.find((b) => b.id === chosenMember.businessId);
  if (!business) {
    res.status(404).json({ error: 'Business workspace not found' });
    return;
  }

  req.member = chosenMember;
  req.business = business;
  req.permissions = getRolePermissions(chosenMember.role);
  next();
}

// ============================================================================
// AUTHENTICATION & ACCOUNT ROUTES
// ============================================================================
app.post('/api/auth/demo', (_req, res) => {
  const db = getDb();
  const demoUser = db.users.find((u) => u.email === 'demo@vyaparpro.in') || db.users[0];
  const token = signToken({ userId: demoUser.id, email: demoUser.email });
  const memberships = db.members.filter((m) => m.userId === demoUser.id && m.status === 'active');
  const businesses = memberships
    .map((m) => {
      const b = db.businesses.find((x) => x.id === m.businessId);
      return b ? { ...b, role: m.role, permissions: getRolePermissions(m.role) } : null;
    })
    .filter(Boolean);

  res.json({ token, user: sanitizeUser(demoUser), businesses });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
  if (!user || !user.passwordHash || !verifyPassword(String(password), user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }
  const token = signToken({ userId: user.id, email: user.email });
  const memberships = db.members.filter((m) => m.userId === user.id && m.status === 'active');
  const businesses = memberships
    .map((m) => {
      const b = db.businesses.find((x) => x.id === m.businessId);
      return b ? { ...b, role: m.role, permissions: getRolePermissions(m.role) } : null;
    })
    .filter(Boolean);

  res.json({ token, user: sanitizeUser(user), businesses });
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, phone, password, businessName, businessType, customCategories, gstin, stateName, stateCode, city } = req.body || {};
  if (!name || !email || !password || !businessName) {
    res.status(400).json({ error: 'Name, email, password, and business name are required' });
    return;
  }
  const rawBusinessType = businessType !== undefined ? String(businessType).trim() : 'Trading';
  if (!rawBusinessType) {
    res.status(400).json({ error: 'Type of business cannot be empty' });
    return;
  }
  if (String(password).length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }
  const db = getDb();
  const normEmail = String(email).trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normEmail)) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const userId = nextId('usr');
  const newUser: User = {
    id: userId,
    name: String(name).trim(),
    email: normEmail,
    phone: String(phone || '').trim(),
    passwordHash: hashPassword(String(password)),
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);

  const bizId = nextId('biz');
  const newBiz: Business = {
    id: bizId,
    ownerId: userId,
    name: String(businessName).trim(),
    legalName: String(businessName).trim(),
    businessType: rawBusinessType,
    gstin: String(gstin || '').trim().toUpperCase(),
    pan: String(gstin || '').length >= 12 ? String(gstin).slice(2, 12).toUpperCase() : '',
    stateName: String(stateName || 'Maharashtra'),
    stateCode: String(stateCode || '27'),
    address: '',
    city: String(city || 'Mumbai'),
    pincode: '',
    phone: String(phone || ''),
    email: normEmail,
    invoicePrefix: 'INV-26',
    quotationPrefix: 'QTN-26',
    purchasePrefix: 'PUR-26',
    roundingMode: 'nearest',
    valuationMethod: 'weighted_average',
    defaultPricingMode: 'exclusive',
    fiscalYearStart: '2026-04-01',
    createdAt: new Date().toISOString(),
  };
  db.businesses.push(newBiz);

  db.members.push({
    id: nextId('mem'),
    businessId: bizId,
    userId,
    name: newUser.name,
    email: newUser.email,
    phone: newUser.phone,
    role: 'owner',
    department: 'Management',
    designation: 'Owner',
    salaryMonthly: 0,
    status: 'active',
    joinedAt: new Date().toISOString().slice(0, 10),
  });

  // Seed default warehouse, cash & bank accounts, and standard categories for the new business
  db.warehouses.push({
    id: nextId('wh'),
    businessId: bizId,
    name: 'Main Warehouse',
    location: newBiz.city || 'Primary Hub',
    isPrimary: true,
  });
  db.accounts.push(
    { id: nextId('acc'), businessId: bizId, name: 'Cash in Hand', type: 'cash', openingBalance: 0 },
    { id: nextId('acc'), businessId: bizId, name: 'Primary Business Bank', type: 'bank', openingBalance: 0 }
  );
  ['Rent', 'Electricity', 'Salaries', 'Transportation', 'Packaging', 'Office Expenses'].forEach((cat) => {
    db.categories.push({ id: nextId('cat'), businessId: bizId, name: cat, type: 'expense' });
  });
  if (isIndustryBusinessType(newBiz.businessType)) {
    applyIndustryCatalogToBusiness(db, newBiz, newBiz.businessType);
  } else {
    const rawCats: string[] = Array.isArray(customCategories)
      ? customCategories.map((c: unknown) => String(c).trim()).filter(Boolean)
      : typeof customCategories === 'string'
      ? customCategories
          .split(',')
          .map((c: string) => c.trim())
          .filter(Boolean)
      : [];
    const productCats =
      rawCats.length > 0
        ? Array.from(new Set(rawCats))
        : ['Pumps & Mechanical Seals', 'Sanitary Food-Grade Spares', 'Chemical Valves & Gaskets', 'Gearbox & Transmission Spares'];
    productCats.forEach((cat) => {
      db.categories.push({ id: nextId('cat'), businessId: bizId, name: cat, type: 'product' });
    });
  }

  saveDb();

  const token = signToken({ userId: newUser.id, email: newUser.email });
  res.status(201).json({
    token,
    user: sanitizeUser(newUser),
    businesses: [{ ...newBiz, role: 'owner', permissions: getRolePermissions('owner') }],
  });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const { email } = req.body || {};
  if (!email) {
    res.status(400).json({ error: 'Email is required' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
  if (!user) {
    res.status(404).json({ error: 'No account found with that email address' });
    return;
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  db.passwordResets = db.passwordResets.filter((r) => r.email !== user.email);
  db.passwordResets.push({ email: user.email, code, expiresAt: Date.now() + 15 * 60 * 1000 });
  saveDb();
  // In preview without SMTP, return verification code in response payload cleanly for interactive reset testing
  res.json({ message: 'Verification code generated', resetCodePreview: code });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { email, code, newPassword } = req.body || {};
  if (!email || !code || !newPassword || String(newPassword).length < 6) {
    res.status(400).json({ error: 'Valid email, 6-digit code, and new password (min 6 chars) are required' });
    return;
  }
  const db = getDb();
  const normEmail = String(email).trim().toLowerCase();
  const entry = db.passwordResets.find((r) => r.email === normEmail && r.code === String(code).trim());
  if (!entry || Date.now() > entry.expiresAt) {
    res.status(400).json({ error: 'Invalid or expired verification code' });
    return;
  }
  const user = db.users.find((u) => u.email === normEmail);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  user.passwordHash = hashPassword(String(newPassword));
  db.passwordResets = db.passwordResets.filter((r) => r.email !== normEmail);
  saveDb();
  res.json({ message: 'Password updated successfully' });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const memberships = db.members.filter((m) => m.userId === req.user!.id && m.status === 'active');
  const businesses = memberships
    .map((m) => {
      const b = db.businesses.find((x) => x.id === m.businessId);
      return b ? { ...b, role: m.role, permissions: getRolePermissions(m.role) } : null;
    })
    .filter(Boolean);
  res.json({ user: sanitizeUser(req.user!), businesses });
});

app.put('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const { name, phone } = req.body || {};
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (name) user.name = String(name).trim();
  if (phone !== undefined) user.phone = String(phone).trim();
  db.members.filter((m) => m.userId === user.id).forEach((m) => {
    m.name = user.name;
    m.phone = user.phone;
  });
  saveDb();
  res.json({ user: sanitizeUser(user) });
});

// ============================================================================
// BUSINESS MANAGEMENT
// ============================================================================
app.post('/api/businesses', requireAuth, (req: AuthedRequest, res) => {
  const body = req.body || {};
  if (!body.name) {
    res.status(400).json({ error: 'Business name is required' });
    return;
  }
  const rawBusinessType = body.businessType !== undefined ? String(body.businessType).trim() : 'Trading';
  if (!rawBusinessType) {
    res.status(400).json({ error: 'Type of business cannot be empty' });
    return;
  }
  const db = getDb();
  const bizId = nextId('biz');
  const newBiz: Business = {
    id: bizId,
    ownerId: req.user!.id,
    name: String(body.name).trim(),
    legalName: String(body.legalName || body.name).trim(),
    businessType: rawBusinessType,
    gstin: String(body.gstin || '').toUpperCase().trim(),
    pan: String(body.pan || '').toUpperCase().trim(),
    stateName: String(body.stateName || 'Maharashtra'),
    stateCode: String(body.stateCode || '27'),
    address: String(body.address || ''),
    city: String(body.city || 'Mumbai'),
    pincode: String(body.pincode || ''),
    phone: String(body.phone || req.user!.phone || ''),
    email: String(body.email || req.user!.email),
    invoicePrefix: String(body.invoicePrefix || 'INV-26'),
    quotationPrefix: String(body.quotationPrefix || 'QTN-26'),
    purchasePrefix: String(body.purchasePrefix || 'PUR-26'),
    roundingMode: body.roundingMode || 'nearest',
    valuationMethod: body.valuationMethod || 'weighted_average',
    defaultPricingMode: body.defaultPricingMode || 'exclusive',
    fiscalYearStart: body.fiscalYearStart || '2026-04-01',
    createdAt: new Date().toISOString(),
  };
  db.businesses.push(newBiz);
  db.members.push({
    id: nextId('mem'),
    businessId: bizId,
    userId: req.user!.id,
    name: req.user!.name,
    email: req.user!.email,
    phone: req.user!.phone,
    role: 'owner',
    department: 'Executive',
    designation: 'Owner',
    salaryMonthly: 0,
    status: 'active',
    joinedAt: new Date().toISOString().slice(0, 10),
  });
  db.warehouses.push({
    id: nextId('wh'),
    businessId: bizId,
    name: 'Primary Warehouse',
    location: newBiz.city || 'Headquarters',
    isPrimary: true,
  });
  db.accounts.push(
    { id: nextId('acc'), businessId: bizId, name: 'Cash in Hand', type: 'cash', openingBalance: 0 },
    { id: nextId('acc'), businessId: bizId, name: 'Business Current Account', type: 'bank', openingBalance: 0 }
  );
  ['Rent', 'Electricity', 'Salaries', 'Transportation', 'Packaging', 'Office Expenses'].forEach((cat) => {
    db.categories.push({ id: nextId('cat'), businessId: bizId, name: cat, type: 'expense' });
  });
  if (isIndustryBusinessType(newBiz.businessType)) {
    applyIndustryCatalogToBusiness(db, newBiz, newBiz.businessType);
  } else {
    const rawCats: string[] = Array.isArray(body.customCategories)
      ? body.customCategories.map((c: unknown) => String(c).trim()).filter(Boolean)
      : typeof body.customCategories === 'string'
      ? body.customCategories
          .split(',')
          .map((c: string) => c.trim())
          .filter(Boolean)
      : [];
    const productCats = rawCats.length > 0 ? rawCats : [newBiz.businessType, 'General Spare Parts'];
    for (const catName of Array.from(new Set(productCats))) {
      db.categories.push({ id: nextId('cat'), businessId: bizId, name: catName, type: 'product' });
    }
  }
  saveDb();
  res.status(201).json({ ...newBiz, role: 'owner', permissions: getRolePermissions('owner') });
});

app.put('/api/businesses/current', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  if (!req.permissions?.canManageSettings) {
    res.status(403).json({ error: 'Only Business Owners can update business settings' });
    return;
  }
  if (req.body?.businessType !== undefined && !String(req.body.businessType).trim()) {
    res.status(400).json({ error: 'Type of business cannot be empty' });
    return;
  }
  const db = getDb();
  const biz = db.businesses.find((b) => b.id === req.business!.id);
  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }
  const prevType = biz.businessType;
  const allowed = [
    'name', 'legalName', 'businessType', 'gstin', 'pan', 'stateName', 'stateCode',
    'address', 'city', 'pincode', 'phone', 'email', 'invoicePrefix', 'quotationPrefix',
    'purchasePrefix', 'roundingMode', 'valuationMethod', 'defaultPricingMode', 'fiscalYearStart',
  ] as const;
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      const val = req.body[key];
      (biz as unknown as Record<string, unknown>)[key] = typeof val === 'string' ? val.trim() : val;
    }
  }
  if (req.body.syncIndustryCatalog !== false && biz.businessType !== prevType && isIndustryBusinessType(biz.businessType)) {
    applyIndustryCatalogToBusiness(db, biz, biz.businessType);
    syncLowStockNotifications(biz);
  }
  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'UPDATE_BUSINESS_SETTINGS',
    entityType: 'Business',
    entityId: biz.id,
    summary: `Updated business profile & calculation settings for ${biz.name}`,
  });
  saveDb();
  res.json({ ...biz, role: req.member!.role, permissions: req.permissions });
});

app.post('/api/businesses/switch-industry', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const nextIndustry = String(req.body?.businessType || '').trim();
  if (!nextIndustry || !isIndustryBusinessType(nextIndustry)) {
    res.status(400).json({ error: 'Valid industry business type is required' });
    return;
  }
  if (req.member?.role !== 'owner' && req.member?.role !== 'manager') {
    res.status(403).json({ error: 'Owner or Manager role required to switch workspace industry catalog' });
    return;
  }
  const db = getDb();
  const biz = db.businesses.find((b) => b.id === req.business!.id);
  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }
  biz.businessType = nextIndustry as Business['businessType'];
  const counts = applyIndustryCatalogToBusiness(db, biz, nextIndustry);
  syncLowStockNotifications(biz);
  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'SWITCH_INDUSTRY_CATALOG',
    entityType: 'Business',
    entityId: biz.id,
    summary: `Switched ${biz.name} to ${nextIndustry} (${counts.productsCount} products loaded)`,
  });
  saveDb();
  res.json({
    business: { ...biz, role: req.member!.role, permissions: req.permissions },
    ...counts,
  });
});

// ============================================================================
// DASHBOARD
// ============================================================================
app.get('/api/dashboard', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;

  // Refresh overdue status dynamically based on current date
  const todayIso = new Date().toISOString().slice(0, 10);
  db.salesInvoices
    .filter((i) => i.businessId === bizId && i.status !== 'cancelled')
    .forEach((inv) => {
      inv.status = computeInvoiceStatus({
        grandTotal: inv.grandTotal,
        amountPaid: inv.amountPaid,
        creditOrDebitAmount: inv.creditNoteAmount,
        dueDate: inv.dueDate,
        todayIso,
      });
    });

  const summary = computeBusinessDashboard({
    business: req.business!,
    customers: db.customers.filter((c) => c.businessId === bizId),
    suppliers: db.suppliers.filter((s) => s.businessId === bizId),
    products: db.products.filter((p) => p.businessId === bizId),
    salesInvoices: db.salesInvoices.filter((i) => i.businessId === bizId),
    purchaseInvoices: db.purchaseInvoices.filter((p) => p.businessId === bizId),
    quotations: db.quotations.filter((q) => q.businessId === bizId),
    payments: db.payments.filter((p) => p.businessId === bizId),
    incomeExpenses: db.incomeExpenses.filter((e) => e.businessId === bizId),
    stockMovements: db.stockMovements.filter((m) => m.businessId === bizId),
    accounts: db.accounts.filter((a) => a.businessId === bizId),
    returns: db.returns.filter((r) => r.businessId === bizId),
  });

  res.json(summary);
});

// ============================================================================
// CUSTOMERS, SUPPLIERS & CUSTOMER CARE
// ============================================================================
app.get('/api/customers', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const customers = db.customers.filter((c) => c.businessId === bizId);
  const invoices = db.salesInvoices.filter((i) => i.businessId === bizId);
  const payments = db.payments.filter((p) => p.businessId === bizId);
  const returns = db.returns.filter((r) => r.businessId === bizId);

  const enriched = customers.map((customer) => {
    const ledger = calculateCustomerLedger({ customer, invoices, payments, returns });
    return {
      ...customer,
      outstandingBalance: ledger.outstanding,
      totalPurchases: ledger.totalReceivables - customer.openingBalance,
      totalPaid: ledger.totalReceived,
    };
  });
  res.json(enriched);
});

app.post('/api/customers', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  if (!body.name) {
    res.status(400).json({ error: 'Customer name is required' });
    return;
  }
  const db = getDb();
  const customer: Customer = {
    id: nextId('cust'),
    businessId: req.business!.id,
    name: String(body.name).trim(),
    phone: String(body.phone || '').trim(),
    email: String(body.email || '').trim(),
    address: String(body.address || '').trim(),
    city: String(body.city || '').trim(),
    stateName: String(body.stateName || req.business!.stateName),
    stateCode: String(body.stateCode || req.business!.stateCode),
    gstin: String(body.gstin || '').toUpperCase().trim(),
    openingBalance: round2(Number(body.openingBalance) || 0),
    creditLimit: round2(Number(body.creditLimit) || 0),
    archived: false,
    createdAt: new Date().toISOString(),
  };
  db.customers.push(customer);
  addAudit({
    businessId: req.business!.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'CREATE_CUSTOMER',
    entityType: 'Customer',
    entityId: customer.id,
    summary: `Added customer ${customer.name}`,
  });
  saveDb();
  res.status(201).json(customer);
});

app.put('/api/customers/:id', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const customer = db.customers.find((c) => c.id === req.params.id && c.businessId === req.business!.id);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  Object.assign(customer, {
    name: req.body.name ?? customer.name,
    phone: req.body.phone ?? customer.phone,
    email: req.body.email ?? customer.email,
    address: req.body.address ?? customer.address,
    city: req.body.city ?? customer.city,
    stateName: req.body.stateName ?? customer.stateName,
    stateCode: req.body.stateCode ?? customer.stateCode,
    gstin: req.body.gstin !== undefined ? String(req.body.gstin).toUpperCase() : customer.gstin,
    openingBalance: req.body.openingBalance !== undefined ? round2(Number(req.body.openingBalance) || 0) : customer.openingBalance,
    creditLimit: req.body.creditLimit !== undefined ? round2(Number(req.body.creditLimit) || 0) : customer.creditLimit,
    archived: req.body.archived !== undefined ? Boolean(req.body.archived) : customer.archived,
  });
  saveDb();
  res.json(customer);
});

app.get('/api/customers/:id/ledger', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const customer = db.customers.find((c) => c.id === req.params.id && c.businessId === bizId);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  const ledger = calculateCustomerLedger({
    customer,
    invoices: db.salesInvoices.filter((i) => i.businessId === bizId),
    payments: db.payments.filter((p) => p.businessId === bizId),
    returns: db.returns.filter((r) => r.businessId === bizId),
  });
  res.json({ customer, ...ledger });
});

app.get('/api/suppliers', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const suppliers = db.suppliers.filter((s) => s.businessId === bizId);
  const purchases = db.purchaseInvoices.filter((p) => p.businessId === bizId);
  const payments = db.payments.filter((p) => p.businessId === bizId);
  const returns = db.returns.filter((r) => r.businessId === bizId);

  const enriched = suppliers.map((supplier) => {
    const ledger = calculateSupplierLedger({ supplier, purchases, payments, returns });
    return {
      ...supplier,
      outstandingPayable: ledger.outstanding,
      totalPurchased: ledger.totalPayables - supplier.openingBalance,
      totalPaid: ledger.totalPaid,
    };
  });
  res.json(enriched);
});

app.post('/api/suppliers', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  if (!body.name) {
    res.status(400).json({ error: 'Supplier name is required' });
    return;
  }
  const db = getDb();
  const supplier: Supplier = {
    id: nextId('sup'),
    businessId: req.business!.id,
    name: String(body.name).trim(),
    contactPerson: String(body.contactPerson || '').trim(),
    phone: String(body.phone || '').trim(),
    email: String(body.email || '').trim(),
    address: String(body.address || '').trim(),
    city: String(body.city || '').trim(),
    stateName: String(body.stateName || req.business!.stateName),
    stateCode: String(body.stateCode || req.business!.stateCode),
    gstin: String(body.gstin || '').toUpperCase().trim(),
    openingBalance: round2(Number(body.openingBalance) || 0),
    archived: false,
    createdAt: new Date().toISOString(),
  };
  db.suppliers.push(supplier);
  saveDb();
  res.status(201).json(supplier);
});

app.put('/api/suppliers/:id', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const supplier = db.suppliers.find((s) => s.id === req.params.id && s.businessId === req.business!.id);
  if (!supplier) {
    res.status(404).json({ error: 'Supplier not found' });
    return;
  }
  Object.assign(supplier, {
    name: req.body.name ?? supplier.name,
    contactPerson: req.body.contactPerson ?? supplier.contactPerson,
    phone: req.body.phone ?? supplier.phone,
    email: req.body.email ?? supplier.email,
    address: req.body.address ?? supplier.address,
    city: req.body.city ?? supplier.city,
    stateName: req.body.stateName ?? supplier.stateName,
    stateCode: req.body.stateCode ?? supplier.stateCode,
    gstin: req.body.gstin !== undefined ? String(req.body.gstin).toUpperCase() : supplier.gstin,
    openingBalance: req.body.openingBalance !== undefined ? round2(Number(req.body.openingBalance) || 0) : supplier.openingBalance,
    archived: req.body.archived !== undefined ? Boolean(req.body.archived) : supplier.archived,
  });
  saveDb();
  res.json(supplier);
});

app.get('/api/suppliers/:id/ledger', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const supplier = db.suppliers.find((s) => s.id === req.params.id && s.businessId === bizId);
  if (!supplier) {
    res.status(404).json({ error: 'Supplier not found' });
    return;
  }
  const ledger = calculateSupplierLedger({
    supplier,
    purchases: db.purchaseInvoices.filter((p) => p.businessId === bizId),
    payments: db.payments.filter((p) => p.businessId === bizId),
    returns: db.returns.filter((r) => r.businessId === bizId),
  });
  res.json({ supplier, ...ledger });
});

app.get('/api/complaints', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  res.json(db.complaints.filter((c) => c.businessId === req.business!.id));
});

app.post('/api/complaints', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  if (!body.customerId || !body.subject) {
    res.status(400).json({ error: 'Customer and subject are required' });
    return;
  }
  const db = getDb();
  const bizId = req.business!.id;
  const customer = db.customers.find((c) => c.id === body.customerId && c.businessId === bizId);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  const count = db.complaints.filter((c) => c.businessId === bizId).length + 1;
  const assignee = db.members.find((m) => m.id === body.assignedToId && m.businessId === bizId);
  const complaint: Complaint = {
    id: nextId('cmp'),
    businessId: bizId,
    ticketNumber: `TKT-26-${String(count).padStart(3, '0')}`,
    customerId: customer.id,
    customerName: customer.name,
    type: body.type || 'complaint',
    subject: String(body.subject),
    description: String(body.description || ''),
    priority: body.priority || 'medium',
    status: 'open',
    assignedToId: assignee?.id,
    assignedToName: assignee?.name,
    followUpDate: body.followUpDate || new Date().toISOString().slice(0, 10),
    interactions: body.initialNote
      ? [{ id: nextId('int'), date: new Date().toISOString().slice(0, 10), author: req.user!.name, note: String(body.initialNote) }]
      : [],
    createdAt: new Date().toISOString(),
  };
  db.complaints.unshift(complaint);
  saveDb();
  res.status(201).json(complaint);
});

app.put('/api/complaints/:id', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const cmp = db.complaints.find((c) => c.id === req.params.id && c.businessId === req.business!.id);
  if (!cmp) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }
  if (req.body.status) cmp.status = req.body.status;
  if (req.body.priority) cmp.priority = req.body.priority;
  if (req.body.followUpDate) cmp.followUpDate = req.body.followUpDate;
  if (req.body.assignedToId) {
    const assignee = db.members.find((m) => m.id === req.body.assignedToId && m.businessId === req.business!.id);
    if (assignee) {
      cmp.assignedToId = assignee.id;
      cmp.assignedToName = assignee.name;
    }
  }
  if (req.body.interactionNote) {
    cmp.interactions.push({
      id: nextId('int'),
      date: new Date().toISOString().slice(0, 10),
      author: req.user!.name,
      note: String(req.body.interactionNote),
    });
  }
  saveDb();
  res.json(cmp);
});

// ============================================================================
// PRODUCTS, SERVICES, CATEGORIES & WAREHOUSES
// ============================================================================
app.get('/api/products', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const products = db.products.filter((p) => p.businessId === bizId);
  const movements = db.stockMovements.filter((m) => m.businessId === bizId);

  const enriched = products.map((product) => {
    const stock = calculateProductStock({
      product,
      movements,
      valuationMethod: req.business!.valuationMethod,
    });
    return { ...product, stock };
  });
  res.json(enriched);
});

app.post('/api/products', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  if (!body.name || body.sellingPrice === undefined) {
    res.status(400).json({ error: 'Product name and selling price are required' });
    return;
  }
  const db = getDb();
  const bizId = req.business!.id;
  const primaryWh = db.warehouses.find((w) => w.businessId === bizId && w.isPrimary) || db.warehouses.find((w) => w.businessId === bizId);
  const openingStock = Math.max(0, Number(body.openingStock) || 0);
  const prodId = nextId('prod');
  const product: Product = {
    id: prodId,
    businessId: bizId,
    name: String(body.name).trim(),
    imageUrl: body.imageUrl ? String(body.imageUrl) : undefined,
    productCode: String(body.productCode || `VP-${Date.now().toString().slice(-4)}`),
    sku: String(body.sku || `SKU-${Date.now().toString().slice(-5)}`),
    barcode: String(body.barcode || `890${Math.floor(1000000000 + Math.random() * 8999999999)}`),
    category: String(body.category || 'General'),
    description: String(body.description || ''),
    purchasePrice: round2(Number(body.purchasePrice) || 0),
    sellingPrice: round2(Number(body.sellingPrice) || 0),
    wholesalePrice: round2(Number(body.wholesalePrice) || Number(body.sellingPrice) || 0),
    gstRate: Number(body.gstRate ?? 18),
    hsnCode: String(body.hsnCode || ''),
    unit: String(body.unit || 'Pcs'),
    openingStock,
    minStock: Math.max(0, Number(body.minStock) || 5),
    maxDesiredStock: Math.max(0, Number(body.maxDesiredStock) || 50),
    preferredSupplierId: body.preferredSupplierId || undefined,
    pricingMode: body.pricingMode || req.business!.defaultPricingMode,
    warehouseStock: primaryWh ? { [primaryWh.id]: openingStock } : {},
    createdAt: new Date().toISOString(),
  };
  db.products.push(product);
  if (openingStock > 0 && primaryWh) {
    db.stockMovements.push({
      id: nextId('sm'),
      businessId: bizId,
      productId: prodId,
      productName: product.name,
      sku: product.sku,
      warehouseId: primaryWh.id,
      warehouseName: primaryWh.name,
      type: 'opening',
      quantityChange: openingStock,
      unitCost: product.purchasePrice,
      referenceNumber: 'OPENING',
      date: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    });
  }
  syncLowStockNotifications(req.business!);
  saveDb();
  res.status(201).json(product);
});

app.put('/api/products/:id', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const biz = req.business!;
  const product = db.products.find((p) => p.id === req.params.id && p.businessId === biz.id);
  if (!product) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  if (req.body.name !== undefined && !String(req.body.name).trim()) {
    res.status(400).json({ error: 'Product name cannot be empty' });
    return;
  }
  const fields = [
    'name', 'productCode', 'sku', 'barcode', 'category', 'description', 'hsnCode',
    'unit', 'pricingMode', 'imageUrl',
  ] as const;
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      const val = req.body[f];
      (product as unknown as Record<string, unknown>)[f] = typeof val === 'string' ? val.trim() : val;
    }
  }
  if (req.body.preferredSupplierId !== undefined) {
    product.preferredSupplierId = req.body.preferredSupplierId ? String(req.body.preferredSupplierId) : undefined;
  }
  if (req.body.purchasePrice !== undefined) product.purchasePrice = round2(Math.max(0, Number(req.body.purchasePrice) || 0));
  if (req.body.sellingPrice !== undefined) product.sellingPrice = round2(Math.max(0, Number(req.body.sellingPrice) || 0));
  if (req.body.wholesalePrice !== undefined) product.wholesalePrice = round2(Math.max(0, Number(req.body.wholesalePrice) || 0));
  if (req.body.gstRate !== undefined) product.gstRate = Math.max(0, Number(req.body.gstRate) || 0);
  if (req.body.minStock !== undefined) product.minStock = Math.max(0, Number(req.body.minStock) || 0);
  if (req.body.maxDesiredStock !== undefined) product.maxDesiredStock = Math.max(0, Number(req.body.maxDesiredStock) || 0);

  if (req.body.openingStock !== undefined) {
    const nextOpening = Math.max(0, Number(req.body.openingStock) || 0);
    const delta = nextOpening - product.openingStock;
    product.openingStock = nextOpening;
    if (delta !== 0) {
      const primaryWh =
        db.warehouses.find((w) => w.businessId === biz.id && w.isPrimary) ||
        db.warehouses.find((w) => w.businessId === biz.id);
      if (primaryWh) {
        product.warehouseStock[primaryWh.id] = Math.max(0, (product.warehouseStock[primaryWh.id] || 0) + delta);
      }
    }
  }

  syncLowStockNotifications(biz);
  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'UPDATE_PRODUCT',
    entityType: 'Product',
    entityId: product.id,
    summary: `Updated product ${product.name} (${product.sku})`,
  });
  saveDb();

  const stock = calculateProductStock({
    product,
    movements: db.stockMovements.filter((m) => m.businessId === biz.id),
    valuationMethod: biz.valuationMethod,
  });
  res.json({ ...product, stock });
});

app.post('/api/products/import', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) {
    res.status(400).json({ error: 'No product rows provided for import' });
    return;
  }
  const db = getDb();
  const bizId = req.business!.id;
  const primaryWh = db.warehouses.find((w) => w.businessId === bizId && w.isPrimary) || db.warehouses.find((w) => w.businessId === bizId);
  let imported = 0;

  for (const row of items) {
    if (!row.name) continue;
    const openingStock = Math.max(0, Number(row.openingStock) || 0);
    const prodId = nextId('prod');
    db.products.push({
      id: prodId,
      businessId: bizId,
      name: String(row.name).trim(),
      productCode: String(row.productCode || `VP-${imported + 1}`),
      sku: String(row.sku || `SKU-${Date.now().toString().slice(-4)}-${imported}`),
      barcode: String(row.barcode || `890${Math.floor(1000000000 + Math.random() * 8999999999)}`),
      category: String(row.category || 'General'),
      description: String(row.description || ''),
      purchasePrice: round2(Number(row.purchasePrice) || 0),
      sellingPrice: round2(Number(row.sellingPrice) || 0),
      wholesalePrice: round2(Number(row.wholesalePrice) || Number(row.sellingPrice) || 0),
      gstRate: Number(row.gstRate ?? 18),
      hsnCode: String(row.hsnCode || ''),
      unit: String(row.unit || 'Pcs'),
      openingStock,
      minStock: Math.max(0, Number(row.minStock) || 10),
      maxDesiredStock: Math.max(0, Number(row.maxDesiredStock) || 60),
      pricingMode: req.business!.defaultPricingMode,
      warehouseStock: primaryWh ? { [primaryWh.id]: openingStock } : {},
      createdAt: new Date().toISOString(),
    });
    imported++;
  }
  saveDb();
  res.status(201).json({ imported });
});

app.get('/api/services', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  res.json(db.services.filter((s) => s.businessId === req.business!.id));
});

app.post('/api/services', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  if (!body.name) {
    res.status(400).json({ error: 'Service name is required' });
    return;
  }
  const db = getDb();
  const srv: ServiceItem = {
    id: nextId('srv'),
    businessId: req.business!.id,
    name: String(body.name).trim(),
    description: String(body.description || '').trim(),
    category: String(body.category || 'Services').trim(),
    servicePrice: round2(Math.max(0, Number(body.servicePrice) || 0)),
    sacCode: String(body.sacCode || '').trim(),
    gstRate: Math.max(0, Number(body.gstRate ?? 18)),
    pricingMode: body.pricingMode || req.business!.defaultPricingMode,
    createdAt: new Date().toISOString(),
  };
  db.services.push(srv);
  saveDb();
  res.status(201).json(srv);
});

app.put('/api/services/:id', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const biz = req.business!;
  const srv = db.services.find((s) => s.id === req.params.id && s.businessId === biz.id);
  if (!srv) {
    res.status(404).json({ error: 'Service item not found' });
    return;
  }
  if (req.body.name !== undefined) {
    const trimmed = String(req.body.name).trim();
    if (!trimmed) {
      res.status(400).json({ error: 'Service name cannot be empty' });
      return;
    }
    srv.name = trimmed;
  }
  if (req.body.description !== undefined) srv.description = String(req.body.description).trim();
  if (req.body.category !== undefined) srv.category = String(req.body.category).trim();
  if (req.body.sacCode !== undefined) srv.sacCode = String(req.body.sacCode).trim();
  if (req.body.servicePrice !== undefined) srv.servicePrice = round2(Math.max(0, Number(req.body.servicePrice) || 0));
  if (req.body.gstRate !== undefined) srv.gstRate = Math.max(0, Number(req.body.gstRate) || 0);
  if (req.body.pricingMode !== undefined) srv.pricingMode = req.body.pricingMode;

  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'UPDATE_SERVICE',
    entityType: 'ServiceItem',
    entityId: srv.id,
    summary: `Updated service ${srv.name}`,
  });
  saveDb();
  res.json(srv);
});

app.get('/api/categories', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  res.json(db.categories.filter((c) => c.businessId === req.business!.id));
});

app.post('/api/categories', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const { name, type } = req.body || {};
  if (!name || !type) {
    res.status(400).json({ error: 'Category name and type are required' });
    return;
  }
  const db = getDb();
  const cat: Category = { id: nextId('cat'), businessId: req.business!.id, name: String(name).trim(), type };
  db.categories.push(cat);
  saveDb();
  res.status(201).json(cat);
});

app.put('/api/categories/:id', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const cat = db.categories.find((c) => c.id === req.params.id && c.businessId === bizId);
  if (!cat) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  const nextName = String(req.body?.name || '').trim();
  if (!nextName) {
    res.status(400).json({ error: 'Category name cannot be empty' });
    return;
  }
  const oldName = cat.name;
  cat.name = nextName;
  if (req.body?.type) cat.type = req.body.type;

  // Keep linked products/services aligned with renamed category
  if (oldName !== nextName) {
    db.products
      .filter((p) => p.businessId === bizId && p.category === oldName)
      .forEach((p) => {
        p.category = nextName;
      });
    db.services
      .filter((s) => s.businessId === bizId && s.category === oldName)
      .forEach((s) => {
        s.category = nextName;
      });
  }

  saveDb();
  res.json(cat);
});

app.get('/api/warehouses', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  res.json(db.warehouses.filter((w) => w.businessId === req.business!.id));
});

app.post('/api/warehouses', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const { name, location } = req.body || {};
  if (!name) {
    res.status(400).json({ error: 'Warehouse name is required' });
    return;
  }
  const db = getDb();
  const wh: Warehouse = {
    id: nextId('wh'),
    businessId: req.business!.id,
    name: String(name).trim(),
    location: String(location || '').trim(),
    isPrimary: false,
  };
  db.warehouses.push(wh);
  saveDb();
  res.status(201).json(wh);
});

app.post('/api/warehouses/transfer', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  if (!req.permissions?.canAdjustStock) {
    res.status(403).json({ error: 'Insufficient permissions for warehouse transfer' });
    return;
  }
  const { productId, fromWarehouseId, toWarehouseId, quantity, notes } = req.body || {};
  const qty = Number(quantity) || 0;
  if (!productId || !fromWarehouseId || !toWarehouseId || fromWarehouseId === toWarehouseId || qty <= 0) {
    res.status(400).json({ error: 'Valid product, distinct source/destination warehouses, and positive quantity are required' });
    return;
  }
  const db = getDb();
  const bizId = req.business!.id;
  const product = db.products.find((p) => p.id === productId && p.businessId === bizId);
  const fromWh = db.warehouses.find((w) => w.id === fromWarehouseId && w.businessId === bizId);
  const toWh = db.warehouses.find((w) => w.id === toWarehouseId && w.businessId === bizId);
  if (!product || !fromWh || !toWh) {
    res.status(404).json({ error: 'Product or warehouse not found' });
    return;
  }
  const availableInFrom = product.warehouseStock[fromWh.id] || 0;
  if (availableInFrom < qty) {
    res.status(400).json({ error: `Only ${availableInFrom} ${product.unit} available in ${fromWh.name}` });
    return;
  }
  product.warehouseStock[fromWh.id] = availableInFrom - qty;
  product.warehouseStock[toWh.id] = (product.warehouseStock[toWh.id] || 0) + qty;
  const today = new Date().toISOString().slice(0, 10);
  const ref = `TRF-${Date.now().toString().slice(-5)}`;
  db.stockMovements.push(
    {
      id: nextId('sm'),
      businessId: bizId,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      warehouseId: fromWh.id,
      warehouseName: fromWh.name,
      type: 'transfer_out',
      quantityChange: -qty,
      unitCost: product.purchasePrice,
      referenceNumber: ref,
      date: today,
      notes: notes || `Transferred to ${toWh.name}`,
      createdAt: new Date().toISOString(),
    },
    {
      id: nextId('sm'),
      businessId: bizId,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      warehouseId: toWh.id,
      warehouseName: toWh.name,
      type: 'transfer_in',
      quantityChange: qty,
      unitCost: product.purchasePrice,
      referenceNumber: ref,
      date: today,
      notes: notes || `Transferred from ${fromWh.name}`,
      createdAt: new Date().toISOString(),
    }
  );
  // Note: transfer_in + transfer_out cancel out in net available stock while preserving full warehouse movement audit!
  addAudit({
    businessId: bizId,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'WAREHOUSE_TRANSFER',
    entityType: 'Product',
    entityId: product.id,
    summary: `Transferred ${qty} ${product.unit} of ${product.name} from ${fromWh.name} to ${toWh.name}`,
  });
  saveDb();
  res.json({ message: 'Transfer completed', product });
});

app.get('/api/stock/movements', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const list = db.stockMovements
    .filter((m) => m.businessId === req.business!.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  res.json(list);
});

app.post('/api/stock/adjust', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  if (!req.permissions?.canAdjustStock) {
    res.status(403).json({ error: 'Insufficient permissions to adjust stock' });
    return;
  }
  const { productId, warehouseId, adjustmentType, quantity, notes } = req.body || {};
  const qty = Math.abs(Number(quantity) || 0);
  if (!productId || !warehouseId || qty <= 0) {
    res.status(400).json({ error: 'Valid product, warehouse, and positive quantity are required' });
    return;
  }
  const db = getDb();
  const bizId = req.business!.id;
  const product = db.products.find((p) => p.id === productId && p.businessId === bizId);
  const wh = db.warehouses.find((w) => w.id === warehouseId && w.businessId === bizId);
  if (!product || !wh) {
    res.status(404).json({ error: 'Product or warehouse not found' });
    return;
  }
  const delta = adjustmentType === 'increase' ? qty : -qty;
  const currentWhQty = product.warehouseStock[wh.id] || 0;
  product.warehouseStock[wh.id] = Math.max(0, currentWhQty + delta);

  const mov: StockMovement = {
    id: nextId('sm'),
    businessId: bizId,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    warehouseId: wh.id,
    warehouseName: wh.name,
    type: adjustmentType === 'damaged' ? 'damaged' : 'adjustment',
    quantityChange: delta,
    unitCost: product.purchasePrice,
    referenceNumber: `ADJ-${Date.now().toString().slice(-5)}`,
    date: new Date().toISOString().slice(0, 10),
    notes: String(notes || adjustmentType || 'Manual stock adjustment'),
    createdAt: new Date().toISOString(),
  };
  db.stockMovements.push(mov);
  syncLowStockNotifications(req.business!);
  addAudit({
    businessId: bizId,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'STOCK_ADJUSTMENT',
    entityType: 'Product',
    entityId: product.id,
    summary: `Adjusted stock for ${product.name} (${delta >= 0 ? '+' : ''}${delta} ${product.unit}) at ${wh.name}`,
  });
  saveDb();
  res.status(201).json(mov);
});

// ============================================================================
// SALES INVOICES & RETURNS (CREDIT NOTES)
// ============================================================================
app.get('/api/sales-invoices', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const todayIso = new Date().toISOString().slice(0, 10);
  const invoices = db.salesInvoices
    .filter((i) => i.businessId === bizId)
    .map((inv) => ({
      ...inv,
      status: computeInvoiceStatus({
        grandTotal: inv.grandTotal,
        amountPaid: inv.amountPaid,
        creditOrDebitAmount: inv.creditNoteAmount,
        dueDate: inv.dueDate,
        isCancelled: inv.status === 'cancelled',
        todayIso,
      }),
    }))
    .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.createdAt.localeCompare(a.createdAt));
  res.json(invoices);
});

app.post('/api/sales-invoices', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  const db = getDb();
  const biz = req.business!;
  const customer = db.customers.find((c) => c.id === body.customerId && c.businessId === biz.id);
  if (!customer) {
    res.status(404).json({ error: 'Selected customer not found' });
    return;
  }
  const rawItems: LineItemInput[] = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Add at least one product or service line item' });
    return;
  }

  // Enrich product costPrice authoritatively from server catalog
  const enrichedItems: LineItemInput[] = rawItems.map((it) => {
    if (it.itemType === 'product') {
      const prod = db.products.find((p) => p.id === it.itemId && p.businessId === biz.id);
      return {
        ...it,
        name: prod?.name || it.name,
        hsnSacCode: prod?.hsnCode || it.hsnSacCode || '',
        unit: prod?.unit || it.unit || 'Pcs',
        costPrice: prod?.purchasePrice ?? 0,
      };
    }
    const srv = db.services.find((s) => s.id === it.itemId && s.businessId === biz.id);
    return {
      ...it,
      name: srv?.name || it.name,
      hsnSacCode: srv?.sacCode || it.hsnSacCode || '',
      unit: it.unit || 'Job',
      costPrice: 0,
    };
  });

  // Authoritative Server-Side Calculation Engine execution
  const calc = calculateDocumentTotals({
    rawItems: enrichedItems,
    businessStateCode: biz.stateCode,
    partyStateCode: customer.stateCode,
    transportCharges: Number(body.transportCharges) || 0,
    additionalCharges: Number(body.additionalCharges) || 0,
    invoiceDiscount: Number(body.invoiceDiscount) || 0,
    roundingMode: biz.roundingMode,
  });

  const existingCount = db.salesInvoices.filter((i) => i.businessId === biz.id).length + 1;
  const invoiceNumber = `${biz.invoicePrefix}-${String(existingCount).padStart(4, '0')}`;
  const invId = nextId('inv');
  const invoiceDate = body.invoiceDate || new Date().toISOString().slice(0, 10);
  const dueDate = body.dueDate || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

  const initialPayment = Math.min(calc.grandTotal, Math.max(0, round2(Number(body.initialPayment) || 0)));
  const amountDue = Math.max(0, round2(calc.grandTotal - initialPayment));
  const status = computeInvoiceStatus({
    grandTotal: calc.grandTotal,
    amountPaid: initialPayment,
    creditOrDebitAmount: 0,
    dueDate,
  });

  const newInvoice: SalesInvoice = {
    id: invId,
    businessId: biz.id,
    invoiceNumber,
    customerId: customer.id,
    customerName: customer.name,
    customerGstin: customer.gstin,
    customerStateCode: customer.stateCode,
    invoiceDate,
    dueDate,
    ...calc,
    transportCharges: round2(Number(body.transportCharges) || 0),
    additionalCharges: round2(Number(body.additionalCharges) || 0),
    invoiceDiscount: round2(Number(body.invoiceDiscount) || 0),
    amountPaid: initialPayment,
    creditNoteAmount: 0,
    amountDue,
    status,
    quotationId: body.quotationId || undefined,
    quotationNumber: body.quotationNumber || undefined,
    salespersonId: req.member!.id,
    salespersonName: req.member!.name,
    notes: body.notes ? String(body.notes) : undefined,
    createdAt: new Date().toISOString(),
  };

  db.salesInvoices.push(newInvoice);

  // Automatic Stock Outward Movements for Products
  const primaryWh = db.warehouses.find((w) => w.businessId === biz.id && w.isPrimary) || db.warehouses.find((w) => w.businessId === biz.id);
  for (const item of calc.items) {
    if (item.itemType === 'product' && item.quantity > 0) {
      const prod = db.products.find((p) => p.id === item.itemId && p.businessId === biz.id);
      const whId = item.warehouseId || primaryWh?.id || 'wh_default';
      const wh = db.warehouses.find((w) => w.id === whId);
      if (prod) {
        prod.warehouseStock[whId] = Math.max(0, (prod.warehouseStock[whId] || 0) - item.quantity);
        db.stockMovements.push({
          id: nextId('sm'),
          businessId: biz.id,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          warehouseId: whId,
          warehouseName: wh?.name || 'Primary Warehouse',
          type: 'sale',
          quantityChange: -item.quantity,
          unitCost: prod.purchasePrice,
          referenceNumber: invoiceNumber,
          referenceId: invId,
          date: invoiceDate,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  // Record Initial Payment if paid/partial at billing time
  if (initialPayment > 0) {
    const accountId = body.paymentAccountId || db.accounts.find((a) => a.businessId === biz.id)?.id || 'acc_default';
    const account = db.accounts.find((a) => a.id === accountId && a.businessId === biz.id);
    const payCount = db.payments.filter((p) => p.businessId === biz.id && p.direction === 'inward').length + 1;
    const payment: Payment = {
      id: nextId('pay'),
      businessId: biz.id,
      voucherNumber: `REC-26-${String(payCount).padStart(4, '0')}`,
      direction: 'inward',
      partyType: 'customer',
      partyId: customer.id,
      partyName: customer.name,
      date: invoiceDate,
      amount: initialPayment,
      allocatedAmount: initialPayment,
      unallocatedAdvance: 0,
      paymentMethod: body.paymentMethod || 'upi',
      accountId: account?.id || accountId,
      accountName: account?.name || 'Primary Account',
      reference: String(body.paymentReference || `INV-${invoiceNumber}`),
      isAdvance: false,
      reconciled: true,
      allocations: [{ invoiceId: invId, invoiceNumber, amount: initialPayment }],
      createdAt: new Date().toISOString(),
    };
    db.payments.push(payment);
  }

  syncLowStockNotifications(biz);
  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'CREATE_SALES_INVOICE',
    entityType: 'SalesInvoice',
    entityId: invId,
    summary: `Issued GST Invoice ${invoiceNumber} for ₹${calc.grandTotal.toLocaleString('en-IN')} to ${customer.name}`,
  });
  saveDb();
  res.status(201).json(newInvoice);
});

app.post('/api/sales-invoices/:id/return', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const biz = req.business!;
  const invoice = db.salesInvoices.find((i) => i.id === req.params.id && i.businessId === biz.id);
  if (!invoice || invoice.status === 'cancelled') {
    res.status(404).json({ error: 'Active sales invoice not found' });
    return;
  }
  const returnItemsInput: LineItemInput[] = Array.isArray(req.body?.items) ? req.body.items : [];
  if (returnItemsInput.length === 0) {
    res.status(400).json({ error: 'Select items to return' });
    return;
  }

  const calc = calculateDocumentTotals({
    rawItems: returnItemsInput,
    businessStateCode: biz.stateCode,
    partyStateCode: invoice.customerStateCode,
    roundingMode: biz.roundingMode,
  });

  const cnCount = db.returns.filter((r) => r.businessId === biz.id && r.noteType === 'credit_note').length + 1;
  const noteNumber = `CN-26-${String(cnCount).padStart(4, '0')}`;
  const today = new Date().toISOString().slice(0, 10);

  const creditNote: ReturnNote = {
    id: nextId('cn'),
    businessId: biz.id,
    noteNumber,
    noteType: 'credit_note',
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    partyId: invoice.customerId,
    partyName: invoice.customerName,
    partyGstin: invoice.customerGstin,
    date: today,
    items: calc.items,
    subtotal: calc.subtotal,
    totalGst: calc.totalGst,
    totalAmount: calc.grandTotal,
    reason: String(req.body?.reason || 'Sales return'),
    createdAt: new Date().toISOString(),
  };
  db.returns.push(creditNote);

  // Update invoice credit & status
  invoice.creditNoteAmount = round2(invoice.creditNoteAmount + calc.grandTotal);
  invoice.amountDue = Math.max(0, round2(invoice.grandTotal - invoice.amountPaid - invoice.creditNoteAmount));
  invoice.status = computeInvoiceStatus({
    grandTotal: invoice.grandTotal,
    amountPaid: invoice.amountPaid,
    creditOrDebitAmount: invoice.creditNoteAmount,
    dueDate: invoice.dueDate,
  });

  // Increase stock for returned products
  const primaryWh = db.warehouses.find((w) => w.businessId === biz.id && w.isPrimary) || db.warehouses.find((w) => w.businessId === biz.id);
  for (const item of calc.items) {
    if (item.itemType === 'product' && item.quantity > 0) {
      const prod = db.products.find((p) => p.id === item.itemId && p.businessId === biz.id);
      if (prod && primaryWh) {
        prod.warehouseStock[primaryWh.id] = (prod.warehouseStock[primaryWh.id] || 0) + item.quantity;
        db.stockMovements.push({
          id: nextId('sm'),
          businessId: biz.id,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          warehouseId: primaryWh.id,
          warehouseName: primaryWh.name,
          type: 'sales_return',
          quantityChange: item.quantity,
          unitCost: prod.purchasePrice,
          referenceNumber: noteNumber,
          referenceId: creditNote.id,
          date: today,
          notes: `Sales return from ${invoice.invoiceNumber}`,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'SALES_RETURN',
    entityType: 'CreditNote',
    entityId: creditNote.id,
    summary: `Issued Credit Note ${noteNumber} (₹${calc.grandTotal}) against ${invoice.invoiceNumber}`,
  });
  saveDb();
  res.status(201).json({ creditNote, invoice });
});

app.post('/api/sales-invoices/:id/cancel', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  if (!req.permissions?.canDeleteRecords) {
    res.status(403).json({ error: 'Only Owners can cancel invoices' });
    return;
  }
  const db = getDb();
  const biz = req.business!;
  const invoice = db.salesInvoices.find((i) => i.id === req.params.id && i.businessId === biz.id);
  if (!invoice || invoice.status === 'cancelled') {
    res.status(404).json({ error: 'Invoice not found or already cancelled' });
    return;
  }
  invoice.status = 'cancelled';
  invoice.amountDue = 0;
  // Reverse stock movements cleanly
  const primaryWh = db.warehouses.find((w) => w.businessId === biz.id && w.isPrimary) || db.warehouses.find((w) => w.businessId === biz.id);
  for (const item of invoice.items) {
    if (item.itemType === 'product' && item.quantity > 0) {
      const prod = db.products.find((p) => p.id === item.itemId && p.businessId === biz.id);
      if (prod && primaryWh) {
        prod.warehouseStock[primaryWh.id] = (prod.warehouseStock[primaryWh.id] || 0) + item.quantity;
        db.stockMovements.push({
          id: nextId('sm'),
          businessId: biz.id,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          warehouseId: primaryWh.id,
          warehouseName: primaryWh.name,
          type: 'adjustment',
          quantityChange: item.quantity,
          unitCost: prod.purchasePrice,
          referenceNumber: `CANC-${invoice.invoiceNumber}`,
          date: new Date().toISOString().slice(0, 10),
          notes: `Stock restored on cancellation of ${invoice.invoiceNumber}`,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }
  saveDb();
  res.json(invoice);
});

// ============================================================================
// PURCHASE INVOICES & RETURNS (DEBIT NOTES)
// ============================================================================
app.get('/api/purchase-invoices', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const list = db.purchaseInvoices
    .filter((p) => p.businessId === req.business!.id)
    .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate) || b.createdAt.localeCompare(a.createdAt));
  res.json(list);
});

app.post('/api/purchase-invoices', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  if (!req.permissions?.canApprovePurchases) {
    res.status(403).json({ error: 'Only Owners and Managers can record purchases' });
    return;
  }
  const body = req.body || {};
  const db = getDb();
  const biz = req.business!;
  const supplier = db.suppliers.find((s) => s.id === body.supplierId && s.businessId === biz.id);
  if (!supplier) {
    res.status(404).json({ error: 'Supplier not found' });
    return;
  }
  const rawItems: LineItemInput[] = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Add at least one purchase item' });
    return;
  }

  const calc = calculateDocumentTotals({
    rawItems,
    businessStateCode: biz.stateCode,
    partyStateCode: supplier.stateCode,
    transportCharges: Number(body.transportCharges) || 0,
    additionalCharges: Number(body.additionalCharges) || 0,
    invoiceDiscount: Number(body.invoiceDiscount) || 0,
    roundingMode: biz.roundingMode,
  });

  const purCount = db.purchaseInvoices.filter((p) => p.businessId === biz.id).length + 1;
  const purchaseNumber = `${biz.purchasePrefix}-${String(purCount).padStart(4, '0')}`;
  const purId = nextId('pur');
  const purchaseDate = body.purchaseDate || new Date().toISOString().slice(0, 10);
  const dueDate = body.dueDate || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const initialPayment = Math.min(calc.grandTotal, Math.max(0, round2(Number(body.initialPayment) || 0)));
  const amountPayable = Math.max(0, round2(calc.grandTotal - initialPayment));
  const status = computeInvoiceStatus({
    grandTotal: calc.grandTotal,
    amountPaid: initialPayment,
    creditOrDebitAmount: 0,
    dueDate,
  });

  const purchase: PurchaseInvoice = {
    id: purId,
    businessId: biz.id,
    purchaseNumber,
    supplierInvoiceNumber: String(body.supplierInvoiceNumber || purchaseNumber),
    supplierId: supplier.id,
    supplierName: supplier.name,
    supplierGstin: supplier.gstin,
    supplierStateCode: supplier.stateCode,
    purchaseDate,
    dueDate,
    ...calc,
    itcEligible: body.itcEligible !== undefined ? Boolean(body.itcEligible) : Boolean(supplier.gstin),
    transportCharges: round2(Number(body.transportCharges) || 0),
    additionalCharges: round2(Number(body.additionalCharges) || 0),
    invoiceDiscount: round2(Number(body.invoiceDiscount) || 0),
    amountPaid: initialPayment,
    debitNoteAmount: 0,
    amountPayable,
    status,
    billAttachmentName: body.billAttachmentName ? String(body.billAttachmentName) : undefined,
    notes: body.notes ? String(body.notes) : undefined,
    createdAt: new Date().toISOString(),
  };

  db.purchaseInvoices.push(purchase);

  // Automatically increase stock on confirmed purchase
  const primaryWh = db.warehouses.find((w) => w.businessId === biz.id && w.isPrimary) || db.warehouses.find((w) => w.businessId === biz.id);
  for (const item of calc.items) {
    if (item.itemType === 'product' && item.quantity > 0) {
      const prod = db.products.find((p) => p.id === item.itemId && p.businessId === biz.id);
      const whId = item.warehouseId || primaryWh?.id || 'wh_default';
      const wh = db.warehouses.find((w) => w.id === whId);
      if (prod) {
        prod.warehouseStock[whId] = (prod.warehouseStock[whId] || 0) + item.quantity;
        // Update product purchasePrice to latest unit cost if exclusive
        if (item.unitPrice > 0) {
          prod.purchasePrice = round2(item.taxableAmount / item.quantity);
        }
        db.stockMovements.push({
          id: nextId('sm'),
          businessId: biz.id,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          warehouseId: whId,
          warehouseName: wh?.name || 'Primary Warehouse',
          type: 'purchase',
          quantityChange: item.quantity,
          unitCost: round2(item.taxableAmount / item.quantity),
          referenceNumber: purchaseNumber,
          referenceId: purId,
          date: purchaseDate,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  if (initialPayment > 0) {
    const accountId = body.paymentAccountId || db.accounts.find((a) => a.businessId === biz.id)?.id || 'acc_default';
    const account = db.accounts.find((a) => a.id === accountId && a.businessId === biz.id);
    const vchCount = db.payments.filter((p) => p.businessId === biz.id && p.direction === 'outward').length + 1;
    db.payments.push({
      id: nextId('pay'),
      businessId: biz.id,
      voucherNumber: `VCH-26-${String(vchCount).padStart(4, '0')}`,
      direction: 'outward',
      partyType: 'supplier',
      partyId: supplier.id,
      partyName: supplier.name,
      date: purchaseDate,
      amount: initialPayment,
      allocatedAmount: initialPayment,
      unallocatedAdvance: 0,
      paymentMethod: body.paymentMethod || 'bank_transfer',
      accountId: account?.id || accountId,
      accountName: account?.name || 'Primary Account',
      reference: String(body.paymentReference || purchaseNumber),
      isAdvance: false,
      reconciled: true,
      allocations: [{ invoiceId: purId, invoiceNumber: purchaseNumber, amount: initialPayment }],
      createdAt: new Date().toISOString(),
    });
  }

  syncLowStockNotifications(biz);
  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'CREATE_PURCHASE',
    entityType: 'PurchaseInvoice',
    entityId: purId,
    summary: `Recorded Purchase Bill ${purchaseNumber} (₹${calc.grandTotal.toLocaleString('en-IN')}) from ${supplier.name}`,
  });
  saveDb();
  res.status(201).json(purchase);
});

app.post('/api/purchase-invoices/:id/return', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const biz = req.business!;
  const purchase = db.purchaseInvoices.find((p) => p.id === req.params.id && p.businessId === biz.id);
  if (!purchase || purchase.status === 'cancelled') {
    res.status(404).json({ error: 'Purchase invoice not found' });
    return;
  }
  const returnItemsInput: LineItemInput[] = Array.isArray(req.body?.items) ? req.body.items : [];
  if (returnItemsInput.length === 0) {
    res.status(400).json({ error: 'Select items to return' });
    return;
  }
  const calc = calculateDocumentTotals({
    rawItems: returnItemsInput,
    businessStateCode: biz.stateCode,
    partyStateCode: purchase.supplierStateCode,
    roundingMode: biz.roundingMode,
  });

  const dnCount = db.returns.filter((r) => r.businessId === biz.id && r.noteType === 'debit_note').length + 1;
  const noteNumber = `DN-26-${String(dnCount).padStart(4, '0')}`;
  const today = new Date().toISOString().slice(0, 10);

  const debitNote: ReturnNote = {
    id: nextId('dn'),
    businessId: biz.id,
    noteNumber,
    noteType: 'debit_note',
    invoiceId: purchase.id,
    invoiceNumber: purchase.purchaseNumber,
    partyId: purchase.supplierId,
    partyName: purchase.supplierName,
    partyGstin: purchase.supplierGstin,
    date: today,
    items: calc.items,
    subtotal: calc.subtotal,
    totalGst: calc.totalGst,
    totalAmount: calc.grandTotal,
    reason: String(req.body?.reason || 'Purchase return'),
    createdAt: new Date().toISOString(),
  };
  db.returns.push(debitNote);

  purchase.debitNoteAmount = round2(purchase.debitNoteAmount + calc.grandTotal);
  purchase.amountPayable = Math.max(0, round2(purchase.grandTotal - purchase.amountPaid - purchase.debitNoteAmount));
  purchase.status = computeInvoiceStatus({
    grandTotal: purchase.grandTotal,
    amountPaid: purchase.amountPaid,
    creditOrDebitAmount: purchase.debitNoteAmount,
    dueDate: purchase.dueDate,
  });

  const primaryWh = db.warehouses.find((w) => w.businessId === biz.id && w.isPrimary) || db.warehouses.find((w) => w.businessId === biz.id);
  for (const item of calc.items) {
    if (item.itemType === 'product' && item.quantity > 0) {
      const prod = db.products.find((p) => p.id === item.itemId && p.businessId === biz.id);
      if (prod && primaryWh) {
        prod.warehouseStock[primaryWh.id] = Math.max(0, (prod.warehouseStock[primaryWh.id] || 0) - item.quantity);
        db.stockMovements.push({
          id: nextId('sm'),
          businessId: biz.id,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          warehouseId: primaryWh.id,
          warehouseName: primaryWh.name,
          type: 'purchase_return',
          quantityChange: -item.quantity,
          unitCost: prod.purchasePrice,
          referenceNumber: noteNumber,
          referenceId: debitNote.id,
          date: today,
          notes: `Purchase return on ${purchase.purchaseNumber}`,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  saveDb();
  res.status(201).json({ debitNote, purchase });
});

// ============================================================================
// QUOTATIONS & 1-CLICK CONVERSION
// ============================================================================
app.get('/api/quotations', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const list = db.quotations
    .filter((q) => q.businessId === req.business!.id)
    .sort((a, b) => b.quotationDate.localeCompare(a.quotationDate));
  res.json(list);
});

app.post('/api/quotations', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  const db = getDb();
  const biz = req.business!;
  const customer = db.customers.find((c) => c.id === body.customerId && c.businessId === biz.id);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }
  const rawItems: LineItemInput[] = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Add at least one line item' });
    return;
  }
  const enrichedItems: LineItemInput[] = rawItems.map((it) => {
    if (it.itemType === 'product') {
      const prod = db.products.find((p) => p.id === it.itemId && p.businessId === biz.id);
      return { ...it, costPrice: prod?.purchasePrice ?? 0 };
    }
    return { ...it, costPrice: 0 };
  });

  const calc = calculateDocumentTotals({
    rawItems: enrichedItems,
    businessStateCode: biz.stateCode,
    partyStateCode: customer.stateCode,
    additionalCharges: Number(body.additionalCharges) || 0,
    roundingMode: biz.roundingMode,
  });

  const estCost = calc.items.reduce((s, it) => s + it.estimatedCostTotal, 0);
  const count = db.quotations.filter((q) => q.businessId === biz.id).length + 1;
  const quotationNumber = `${biz.quotationPrefix}-${String(count).padStart(4, '0')}`;

  const qtn: Quotation = {
    id: nextId('qtn'),
    businessId: biz.id,
    quotationNumber,
    customerId: customer.id,
    customerName: customer.name,
    customerStateCode: customer.stateCode,
    quotationDate: body.quotationDate || new Date().toISOString().slice(0, 10),
    validUntil: body.validUntil || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    ...calc,
    additionalCharges: round2(Number(body.additionalCharges) || 0),
    estimatedProfit: round2(calc.subtotal - estCost),
    status: 'pending',
    notes: body.notes ? String(body.notes) : undefined,
    createdAt: new Date().toISOString(),
  };

  db.quotations.push(qtn);
  saveDb();
  res.status(201).json(qtn);
});

app.put('/api/quotations/:id', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const qtn = db.quotations.find((q) => q.id === req.params.id && q.businessId === req.business!.id);
  if (!qtn) {
    res.status(404).json({ error: 'Quotation not found' });
    return;
  }
  if (req.body.status && ['pending', 'accepted', 'rejected', 'expired'].includes(req.body.status)) {
    qtn.status = req.body.status;
  }
  saveDb();
  res.json(qtn);
});

app.post('/api/quotations/:id/convert', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const biz = req.business!;
  const qtn = db.quotations.find((q) => q.id === req.params.id && q.businessId === biz.id);
  if (!qtn) {
    res.status(404).json({ error: 'Quotation not found' });
    return;
  }
  if (qtn.status === 'converted' && qtn.convertedInvoiceId) {
    res.status(409).json({ error: `Quotation already converted to ${qtn.convertedInvoiceNumber}` });
    return;
  }
  const customer = db.customers.find((c) => c.id === qtn.customerId && c.businessId === biz.id);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }

  const calc = calculateDocumentTotals({
    rawItems: qtn.items,
    businessStateCode: biz.stateCode,
    partyStateCode: customer.stateCode,
    additionalCharges: qtn.additionalCharges,
    roundingMode: biz.roundingMode,
  });

  const existingCount = db.salesInvoices.filter((i) => i.businessId === biz.id).length + 1;
  const invoiceNumber = `${biz.invoicePrefix}-${String(existingCount).padStart(4, '0')}`;
  const invId = nextId('inv');
  const today = new Date().toISOString().slice(0, 10);
  const dueDate = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

  const invoice: SalesInvoice = {
    id: invId,
    businessId: biz.id,
    invoiceNumber,
    customerId: customer.id,
    customerName: customer.name,
    customerGstin: customer.gstin,
    customerStateCode: customer.stateCode,
    invoiceDate: today,
    dueDate,
    ...calc,
    transportCharges: 0,
    additionalCharges: qtn.additionalCharges,
    invoiceDiscount: 0,
    amountPaid: 0,
    creditNoteAmount: 0,
    amountDue: calc.grandTotal,
    status: 'unpaid',
    quotationId: qtn.id,
    quotationNumber: qtn.quotationNumber,
    salespersonId: req.member!.id,
    salespersonName: req.member!.name,
    notes: qtn.notes ? `Converted from ${qtn.quotationNumber}. ${qtn.notes}` : `Converted from ${qtn.quotationNumber}`,
    createdAt: new Date().toISOString(),
  };
  db.salesInvoices.push(invoice);

  // Stock outward only on invoice conversion (quotation itself never touched stock)
  const primaryWh = db.warehouses.find((w) => w.businessId === biz.id && w.isPrimary) || db.warehouses.find((w) => w.businessId === biz.id);
  for (const item of calc.items) {
    if (item.itemType === 'product' && item.quantity > 0) {
      const prod = db.products.find((p) => p.id === item.itemId && p.businessId === biz.id);
      if (prod && primaryWh) {
        prod.warehouseStock[primaryWh.id] = Math.max(0, (prod.warehouseStock[primaryWh.id] || 0) - item.quantity);
        db.stockMovements.push({
          id: nextId('sm'),
          businessId: biz.id,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          warehouseId: primaryWh.id,
          warehouseName: primaryWh.name,
          type: 'sale',
          quantityChange: -item.quantity,
          unitCost: prod.purchasePrice,
          referenceNumber: invoiceNumber,
          referenceId: invId,
          date: today,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  qtn.status = 'converted';
  qtn.convertedInvoiceId = invId;
  qtn.convertedInvoiceNumber = invoiceNumber;

  syncLowStockNotifications(biz);
  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'CONVERT_QUOTATION',
    entityType: 'SalesInvoice',
    entityId: invId,
    summary: `Converted Quotation ${qtn.quotationNumber} into Sales Invoice ${invoiceNumber}`,
  });
  saveDb();
  res.status(201).json({ quotation: qtn, invoice });
});

// ============================================================================
// INWARD & OUTWARD PAYMENTS + ACCOUNTS
// ============================================================================
app.get('/api/accounts', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const balances = calculateAccountBalances({
    accounts: db.accounts.filter((a) => a.businessId === bizId),
    payments: db.payments.filter((p) => p.businessId === bizId),
    incomeExpenses: db.incomeExpenses.filter((e) => e.businessId === bizId),
  });
  res.json(balances);
});

app.post('/api/accounts', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const { name, type, bankName, accountNumber, openingBalance } = req.body || {};
  if (!name || !type) {
    res.status(400).json({ error: 'Account name and type are required' });
    return;
  }
  const db = getDb();
  const acc: Account = {
    id: nextId('acc'),
    businessId: req.business!.id,
    name: String(name).trim(),
    type,
    bankName: bankName ? String(bankName) : undefined,
    accountNumber: accountNumber ? String(accountNumber) : undefined,
    openingBalance: round2(Number(openingBalance) || 0),
  };
  db.accounts.push(acc);
  saveDb();
  res.status(201).json(acc);
});

app.get('/api/payments', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const list = db.payments
    .filter((p) => p.businessId === req.business!.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  res.json(list);
});

app.post('/api/payments', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  const amount = round2(Number(body.amount) || 0);
  if (amount <= 0 || !body.direction || !body.partyId || !body.accountId) {
    res.status(400).json({ error: 'Direction, party, account, and positive amount are required' });
    return;
  }
  const db = getDb();
  const biz = req.business!;
  const account = db.accounts.find((a) => a.id === body.accountId && a.businessId === biz.id);
  if (!account) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  let partyName = String(body.partyName || '');
  const partyType = body.direction === 'inward' ? 'customer' : 'supplier';
  if (partyType === 'customer') {
    const cust = db.customers.find((c) => c.id === body.partyId && c.businessId === biz.id);
    if (!cust) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    partyName = cust.name;
  } else {
    const sup = db.suppliers.find((s) => s.id === body.partyId && s.businessId === biz.id);
    if (!sup) {
      res.status(404).json({ error: 'Supplier not found' });
      return;
    }
    partyName = sup.name;
  }

  // Allocate payment to linked invoice(s) automatically or explicitly without double-subtracting advances
  const allocations: { invoiceId: string; invoiceNumber: string; amount: number }[] = [];
  let remainingToAllocate = amount;

  if (body.linkedInvoiceId) {
    if (partyType === 'customer') {
      const inv = db.salesInvoices.find((i) => i.id === body.linkedInvoiceId && i.businessId === biz.id);
      if (inv && inv.amountDue > 0) {
        const alloc = Math.min(remainingToAllocate, inv.amountDue);
        inv.amountPaid = round2(inv.amountPaid + alloc);
        inv.amountDue = Math.max(0, round2(inv.grandTotal - inv.amountPaid - inv.creditNoteAmount));
        inv.status = computeInvoiceStatus({
          grandTotal: inv.grandTotal,
          amountPaid: inv.amountPaid,
          creditOrDebitAmount: inv.creditNoteAmount,
          dueDate: inv.dueDate,
        });
        allocations.push({ invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, amount: alloc });
        remainingToAllocate = round2(remainingToAllocate - alloc);
      }
    } else {
      const pur = db.purchaseInvoices.find((p) => p.id === body.linkedInvoiceId && p.businessId === biz.id);
      if (pur && pur.amountPayable > 0) {
        const alloc = Math.min(remainingToAllocate, pur.amountPayable);
        pur.amountPaid = round2(pur.amountPaid + alloc);
        pur.amountPayable = Math.max(0, round2(pur.grandTotal - pur.amountPaid - pur.debitNoteAmount));
        pur.status = computeInvoiceStatus({
          grandTotal: pur.grandTotal,
          amountPaid: pur.amountPaid,
          creditOrDebitAmount: pur.debitNoteAmount,
          dueDate: pur.dueDate,
        });
        allocations.push({ invoiceId: pur.id, invoiceNumber: pur.purchaseNumber, amount: alloc });
        remainingToAllocate = round2(remainingToAllocate - alloc);
      }
    }
  }

  const count = db.payments.filter((p) => p.businessId === biz.id && p.direction === body.direction).length + 1;
  const voucherNumber =
    body.direction === 'inward'
      ? `REC-26-${String(count).padStart(4, '0')}`
      : `VCH-26-${String(count).padStart(4, '0')}`;

  const payment: Payment = {
    id: nextId('pay'),
    businessId: biz.id,
    voucherNumber,
    direction: body.direction,
    partyType,
    partyId: body.partyId,
    partyName,
    date: body.date || new Date().toISOString().slice(0, 10),
    amount,
    allocatedAmount: round2(amount - remainingToAllocate),
    unallocatedAdvance: remainingToAllocate,
    paymentMethod: body.paymentMethod || 'bank_transfer',
    accountId: account.id,
    accountName: account.name,
    reference: String(body.reference || ''),
    isAdvance: Boolean(body.isAdvance) || remainingToAllocate > 0,
    reconciled: Boolean(body.reconciled),
    allocations,
    notes: body.notes ? String(body.notes) : undefined,
    createdAt: new Date().toISOString(),
  };

  db.payments.push(payment);
  addAudit({
    businessId: biz.id,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'RECORD_PAYMENT',
    entityType: 'Payment',
    entityId: payment.id,
    summary: `Recorded ${payment.direction} payment ${voucherNumber} (₹${amount}) ${payment.direction === 'inward' ? 'from' : 'to'} ${partyName}`,
  });
  saveDb();
  res.status(201).json(payment);
});

app.post('/api/payments/:id/reconcile', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const pay = db.payments.find((p) => p.id === req.params.id && p.businessId === req.business!.id);
  if (!pay) {
    res.status(404).json({ error: 'Payment not found' });
    return;
  }
  pay.reconciled = !pay.reconciled;
  saveDb();
  res.json(pay);
});

// ============================================================================
// INCOME & EXPENSES
// ============================================================================
app.get('/api/income-expenses', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const list = db.incomeExpenses
    .filter((e) => e.businessId === req.business!.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  res.json(list);
});

app.post('/api/income-expenses', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const body = req.body || {};
  const amount = round2(Number(body.amount) || 0);
  const gstAmount = round2(Number(body.gstAmount) || 0);
  if (amount <= 0 || !body.entryType || !body.category || !body.accountId) {
    res.status(400).json({ error: 'Type, category, account, and positive amount are required' });
    return;
  }
  const db = getDb();
  const biz = req.business!;
  const account = db.accounts.find((a) => a.id === body.accountId && a.businessId === biz.id);
  if (!account) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const entry: IncomeExpense = {
    id: nextId('ie'),
    businessId: biz.id,
    entryType: body.entryType,
    category: String(body.category).trim(),
    date: body.date || new Date().toISOString().slice(0, 10),
    amount,
    gstAmount,
    netAmount: Math.max(0, round2(amount - gstAmount)),
    paymentMethod: body.paymentMethod || (account.type === 'cash' ? 'cash' : 'bank_transfer'),
    accountId: account.id,
    accountName: account.name,
    partyOrVendor: body.partyOrVendor ? String(body.partyOrVendor) : undefined,
    reference: body.reference ? String(body.reference) : undefined,
    receiptName: body.receiptName ? String(body.receiptName) : undefined,
    notes: body.notes ? String(body.notes) : undefined,
    createdAt: new Date().toISOString(),
  };
  db.incomeExpenses.push(entry);
  saveDb();
  res.status(201).json(entry);
});

// ============================================================================
// GST & TAXATION REPORTS
// ============================================================================
app.get('/api/gst', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const biz = req.business!;
  const sales = db.salesInvoices.filter((i) => i.businessId === biz.id && i.status !== 'cancelled');
  const purchases = db.purchaseInvoices.filter((p) => p.businessId === biz.id && p.status !== 'cancelled');
  const returns = db.returns.filter((r) => r.businessId === biz.id);
  const creditNotes = returns.filter((r) => r.noteType === 'credit_note');
  const debitNotes = returns.filter((r) => r.noteType === 'debit_note');

  const outputCgst = round2(
    sales.reduce((s, i) => s + i.totalCgst, 0) -
      creditNotes.reduce((s, c) => s + c.items.reduce((x, it) => x + it.cgst, 0), 0)
  );
  const outputSgst = round2(
    sales.reduce((s, i) => s + i.totalSgst, 0) -
      creditNotes.reduce((s, c) => s + c.items.reduce((x, it) => x + it.sgst, 0), 0)
  );
  const outputIgst = round2(
    sales.reduce((s, i) => s + i.totalIgst, 0) -
      creditNotes.reduce((s, c) => s + c.items.reduce((x, it) => x + it.igst, 0), 0)
  );
  const totalOutputGst = round2(outputCgst + outputSgst + outputIgst);

  const eligiblePurchases = purchases.filter((p) => p.itcEligible && Boolean(p.supplierGstin));
  const inputCgst = round2(
    eligiblePurchases.reduce((s, p) => s + p.totalCgst, 0) -
      debitNotes.reduce((s, d) => s + d.items.reduce((x, it) => x + it.cgst, 0), 0)
  );
  const inputSgst = round2(
    eligiblePurchases.reduce((s, p) => s + p.totalSgst, 0) -
      debitNotes.reduce((s, d) => s + d.items.reduce((x, it) => x + it.sgst, 0), 0)
  );
  const inputIgst = round2(
    eligiblePurchases.reduce((s, p) => s + p.totalIgst, 0) -
      debitNotes.reduce((s, d) => s + d.items.reduce((x, it) => x + it.igst, 0), 0)
  );
  const totalEligibleItc = round2(inputCgst + inputSgst + inputIgst);
  const netLiability = round2(totalOutputGst - totalEligibleItc);

  // HSN Summary
  const hsnMap = new Map<string, { hsn: string; description: string; qty: number; taxableValue: number; cgst: number; sgst: number; igst: number; totalTax: number }>();
  for (const inv of sales) {
    for (const item of inv.items) {
      const key = `${item.hsnSacCode || 'NA'}-${item.gstRate}`;
      const cur = hsnMap.get(key) || {
        hsn: item.hsnSacCode || 'N/A',
        description: item.name,
        qty: 0,
        taxableValue: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: 0,
      };
      cur.qty += item.quantity;
      cur.taxableValue = round2(cur.taxableValue + item.taxableAmount);
      cur.cgst = round2(cur.cgst + item.cgst);
      cur.sgst = round2(cur.sgst + item.sgst);
      cur.igst = round2(cur.igst + item.igst);
      cur.totalTax = round2(cur.totalTax + item.gstAmount);
      hsnMap.set(key, cur);
    }
  }

  const gstr1 = {
    b2b: sales.filter((i) => Boolean(i.customerGstin)),
    b2c: sales.filter((i) => !i.customerGstin),
    creditNotes,
    hsnSummary: Array.from(hsnMap.values()),
  };

  const gstr3b = {
    statusLabel: 'Prepared Draft (Not Officially Filed)',
    outwardTaxableSupplies: round2(sales.reduce((s, i) => s + i.subtotal, 0) - creditNotes.reduce((s, c) => s + c.subtotal, 0)),
    outputCgst,
    outputSgst,
    outputIgst,
    totalOutputGst,
    inwardTaxableSupplies: round2(purchases.reduce((s, p) => s + p.subtotal, 0)),
    eligibleItcCgst: inputCgst,
    eligibleItcSgst: inputSgst,
    eligibleItcIgst: inputIgst,
    totalEligibleItc,
    ineligibleItc: round2(purchases.filter((p) => !p.itcEligible || !p.supplierGstin).reduce((s, p) => s + p.totalGst, 0)),
    netPayableCgst: round2(outputCgst - inputCgst),
    netPayableSgst: round2(outputSgst - inputSgst),
    netPayableIgst: round2(outputIgst - inputIgst),
    netTotalLiability: netLiability,
  };

  res.json({
    businessGstin: biz.gstin,
    stateName: biz.stateName,
    stateCode: biz.stateCode,
    salesRegister: sales,
    purchaseRegister: purchases,
    returns,
    gstr1,
    gstr3b,
  });
});

// ============================================================================
// COMPREHENSIVE REPORTS (DAY BOOK, P&L, CASH/BANK BOOK, LEDGERS, STOCK)
// ============================================================================
app.get('/api/reports', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const biz = req.business!;
  const from = String(req.query.from || '');
  const to = String(req.query.to || '');

  const inRange = (d: string) => (!from || d >= from) && (!to || d <= to);

  const sales = db.salesInvoices.filter((i) => i.businessId === biz.id && inRange(i.invoiceDate));
  const purchases = db.purchaseInvoices.filter((p) => p.businessId === biz.id && inRange(p.purchaseDate));
  const payments = db.payments.filter((p) => p.businessId === biz.id && inRange(p.date));
  const incomeExpenses = db.incomeExpenses.filter((e) => e.businessId === biz.id && inRange(e.date));
  const returns = db.returns.filter((r) => r.businessId === biz.id && inRange(r.date));
  const movements = db.stockMovements.filter((m) => m.businessId === biz.id && inRange(m.date));
  const customers = db.customers.filter((c) => c.businessId === biz.id);
  const suppliers = db.suppliers.filter((s) => s.businessId === biz.id);
  const products = db.products.filter((p) => p.businessId === biz.id);
  const accounts = db.accounts.filter((a) => a.businessId === biz.id);

  const summary = computeBusinessDashboard({
    business: biz,
    customers,
    suppliers,
    products,
    salesInvoices: sales,
    purchaseInvoices: purchases,
    quotations: db.quotations.filter((q) => q.businessId === biz.id),
    payments,
    incomeExpenses,
    stockMovements: db.stockMovements.filter((m) => m.businessId === biz.id),
    accounts,
    returns,
  });

  // Day Book in chronological order
  const dayBook = [
    ...sales.map((i) => ({
      id: i.id,
      date: i.invoiceDate,
      type: 'Sales Invoice',
      reference: i.invoiceNumber,
      party: i.customerName,
      debit: i.grandTotal,
      credit: 0,
      status: i.status,
      notes: `${i.items.length} items · GST ₹${i.totalGst}`,
    })),
    ...purchases.map((p) => ({
      id: p.id,
      date: p.purchaseDate,
      type: 'Purchase Bill',
      reference: p.purchaseNumber,
      party: p.supplierName,
      debit: 0,
      credit: p.grandTotal,
      status: p.status,
      notes: `Supplier Inv ${p.supplierInvoiceNumber}`,
    })),
    ...payments.map((p) => ({
      id: p.id,
      date: p.date,
      type: p.direction === 'inward' ? 'Payment Received' : 'Payment Made',
      reference: p.voucherNumber,
      party: p.partyName,
      debit: p.direction === 'inward' ? p.amount : 0,
      credit: p.direction === 'outward' ? p.amount : 0,
      status: p.reconciled ? 'reconciled' : 'recorded',
      notes: `${p.paymentMethod.toUpperCase()} · ${p.accountName}`,
    })),
    ...incomeExpenses.map((e) => ({
      id: e.id,
      date: e.date,
      type: e.entryType === 'income' ? 'Direct Income' : 'Expense',
      reference: e.reference || e.category,
      party: e.partyOrVendor || e.category,
      debit: e.entryType === 'income' ? e.amount : 0,
      credit: e.entryType === 'expense' ? e.amount : 0,
      status: 'recorded',
      notes: e.notes || e.category,
    })),
    ...returns.map((r) => ({
      id: r.id,
      date: r.date,
      type: r.noteType === 'credit_note' ? 'Sales Return (CN)' : 'Purchase Return (DN)',
      reference: r.noteNumber,
      party: r.partyName,
      debit: r.noteType === 'debit_note' ? r.totalAmount : 0,
      credit: r.noteType === 'credit_note' ? r.totalAmount : 0,
      status: 'issued',
      notes: r.reason,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const productReport = products.map((p) => {
    const snap = calculateProductStock({
      product: p,
      movements: db.stockMovements.filter((m) => m.businessId === biz.id),
      valuationMethod: biz.valuationMethod,
    });
    const margin = round2(p.sellingPrice - p.purchasePrice);
    const marginPct = p.sellingPrice > 0 ? round2((margin / p.sellingPrice) * 100) : 0;
    return {
      ...p,
      ...snap,
      unitMargin: margin,
      marginPct,
    };
  });

  const cashAndBank = calculateAccountBalances({ accounts, payments, incomeExpenses });

  const customerOutstandingReport = customers
    .filter((c) => !c.archived)
    .map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      gstin: c.gstin,
      ...calculateCustomerLedger({ customer: c, invoices: sales, payments, returns }),
    }));

  const supplierOutstandingReport = suppliers
    .filter((s) => !s.archived)
    .map((s) => ({
      id: s.id,
      name: s.name,
      phone: s.phone,
      gstin: s.gstin,
      ...calculateSupplierLedger({ supplier: s, purchases, payments, returns }),
    }));

  res.json({
    summary,
    dayBook,
    productReport,
    cashAndBank,
    customerOutstandingReport,
    supplierOutstandingReport,
    movements,
    incomeExpenses,
  });
});

// ============================================================================
// DAY BOOK (DAILY TRANSACTIONS & PER-EXPENSE BREAKDOWN)
// ============================================================================
app.get('/api/day-book', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const biz = req.business!;
  const singleDate = String(req.query.date || '').trim();
  const from = singleDate || String(req.query.from || '').trim();
  const to = singleDate || String(req.query.to || '').trim();
  const inRange = (d: string) => (!from || d >= from) && (!to || d <= to);

  const allSales = db.salesInvoices.filter((i) => i.businessId === biz.id);
  const allPurchases = db.purchaseInvoices.filter((p) => p.businessId === biz.id);
  const allPayments = db.payments.filter((p) => p.businessId === biz.id);
  const allIncomeExpenses = db.incomeExpenses.filter((e) => e.businessId === biz.id);
  const allReturns = db.returns.filter((r) => r.businessId === biz.id);

  const availableDatesSet = new Set<string>();
  allSales.forEach((i) => availableDatesSet.add(i.invoiceDate));
  allPurchases.forEach((p) => availableDatesSet.add(p.purchaseDate));
  allPayments.forEach((p) => availableDatesSet.add(p.date));
  allIncomeExpenses.forEach((e) => availableDatesSet.add(e.date));
  allReturns.forEach((r) => availableDatesSet.add(r.date));
  const availableDates = Array.from(availableDatesSet).sort((a, b) => b.localeCompare(a));

  const sales = allSales.filter((i) => inRange(i.invoiceDate));
  const purchases = allPurchases.filter((p) => inRange(p.purchaseDate));
  const payments = allPayments.filter((p) => inRange(p.date));
  const incomeExpenses = allIncomeExpenses.filter((e) => inRange(e.date));
  const returns = allReturns.filter((r) => inRange(r.date));

  interface DayBookEntry {
    id: string;
    date: string;
    createdAt: string;
    entryKind:
      | 'sale'
      | 'purchase'
      | 'payment_in'
      | 'payment_out'
      | 'income'
      | 'expense'
      | 'sales_return'
      | 'purchase_return';
    typeLabel: string;
    reference: string;
    party: string;
    category: string;
    paymentMethod: string;
    accountName: string;
    cashIn: number;
    cashOut: number;
    debit: number;
    credit: number;
    netAmount: number;
    gstAmount: number;
    status: string;
    notes: string;
  }

  const entries: DayBookEntry[] = [
    ...sales.map((i) => ({
      id: `sale_${i.id}`,
      date: i.invoiceDate,
      createdAt: i.createdAt,
      entryKind: 'sale' as const,
      typeLabel: 'Sales Invoice',
      reference: i.invoiceNumber,
      party: i.customerName,
      category: 'Product & Service Sales',
      paymentMethod: i.amountPaid >= i.grandTotal ? 'Paid' : i.amountPaid > 0 ? 'Partial' : 'Credit',
      accountName: 'Receivables / Sales',
      cashIn: 0,
      cashOut: 0,
      debit: i.status === 'cancelled' ? 0 : i.grandTotal,
      credit: 0,
      netAmount: i.status === 'cancelled' ? 0 : i.subtotal,
      gstAmount: i.status === 'cancelled' ? 0 : i.totalGst,
      status: i.status,
      notes: `${i.items.length} line item${i.items.length === 1 ? '' : 's'} · Paid ₹${i.amountPaid.toLocaleString('en-IN')}`,
    })),
    ...purchases.map((p) => ({
      id: `pur_${p.id}`,
      date: p.purchaseDate,
      createdAt: p.createdAt,
      entryKind: 'purchase' as const,
      typeLabel: 'Purchase Bill',
      reference: p.purchaseNumber,
      party: p.supplierName,
      category: 'Inventory & Raw Spares',
      paymentMethod: p.amountPaid >= p.grandTotal ? 'Paid' : p.amountPaid > 0 ? 'Partial' : 'Payable',
      accountName: 'Payables / Purchase',
      cashIn: 0,
      cashOut: 0,
      debit: 0,
      credit: p.status === 'cancelled' ? 0 : p.grandTotal,
      netAmount: p.status === 'cancelled' ? 0 : p.subtotal,
      gstAmount: p.status === 'cancelled' ? 0 : p.totalGst,
      status: p.status,
      notes: `Supplier Bill ${p.supplierInvoiceNumber} · ${p.items.length} item${p.items.length === 1 ? '' : 's'}`,
    })),
    ...payments.map((p) => ({
      id: `pay_${p.id}`,
      date: p.date,
      createdAt: p.createdAt,
      entryKind: p.direction === 'inward' ? ('payment_in' as const) : ('payment_out' as const),
      typeLabel: p.direction === 'inward' ? 'Payment Received' : 'Payment Made',
      reference: p.voucherNumber,
      party: p.partyName,
      category: p.isAdvance ? 'Advance Payment' : 'Invoice Settlement',
      paymentMethod: p.paymentMethod.replace('_', ' ').toUpperCase(),
      accountName: p.accountName,
      cashIn: p.direction === 'inward' ? p.amount : 0,
      cashOut: p.direction === 'outward' ? p.amount : 0,
      debit: p.direction === 'inward' ? p.amount : 0,
      credit: p.direction === 'outward' ? p.amount : 0,
      netAmount: p.amount,
      gstAmount: 0,
      status: p.reconciled ? 'reconciled' : 'recorded',
      notes: [p.reference ? `Ref ${p.reference}` : '', p.notes || ''].filter(Boolean).join(' · ') || p.accountName,
    })),
    ...incomeExpenses.map((e) => ({
      id: `ie_${e.id}`,
      date: e.date,
      createdAt: e.createdAt,
      entryKind: e.entryType === 'income' ? ('income' as const) : ('expense' as const),
      typeLabel: e.entryType === 'income' ? 'Direct Income' : 'Expense',
      reference: e.reference || e.category,
      party: e.partyOrVendor || e.category,
      category: e.category,
      paymentMethod: e.paymentMethod.replace('_', ' ').toUpperCase(),
      accountName: e.accountName,
      cashIn: e.entryType === 'income' ? e.amount : 0,
      cashOut: e.entryType === 'expense' ? e.amount : 0,
      debit: e.entryType === 'income' ? e.amount : 0,
      credit: e.entryType === 'expense' ? e.amount : 0,
      netAmount: e.netAmount,
      gstAmount: e.gstAmount,
      status: 'recorded',
      notes: [e.notes || '', e.receiptName ? `Receipt: ${e.receiptName}` : ''].filter(Boolean).join(' · ') || e.category,
    })),
    ...returns.map((r) => ({
      id: `ret_${r.id}`,
      date: r.date,
      createdAt: r.createdAt,
      entryKind: r.noteType === 'credit_note' ? ('sales_return' as const) : ('purchase_return' as const),
      typeLabel: r.noteType === 'credit_note' ? 'Sales Return (CN)' : 'Purchase Return (DN)',
      reference: r.noteNumber,
      party: r.partyName,
      category: 'Returns & Adjustments',
      paymentMethod: r.noteType === 'credit_note' ? 'Credit Note' : 'Debit Note',
      accountName: r.invoiceNumber,
      cashIn: 0,
      cashOut: 0,
      debit: r.noteType === 'debit_note' ? r.totalAmount : 0,
      credit: r.noteType === 'credit_note' ? r.totalAmount : 0,
      netAmount: r.totalAmount,
      gstAmount: 0,
      status: 'issued',
      notes: r.reason || `Against ${r.invoiceNumber}`,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  // Group into daily summaries
  const dayMap = new Map<
    string,
    {
      date: string;
      transactionCount: number;
      salesTotal: number;
      purchasesTotal: number;
      paymentsInTotal: number;
      paymentsOutTotal: number;
      directIncomeTotal: number;
      expensesTotal: number;
      expenseGstTotal: number;
      expenseCount: number;
      netCashFlow: number;
      entries: DayBookEntry[];
      expenses: IncomeExpense[];
    }
  >();

  const ensureDay = (date: string) => {
    let day = dayMap.get(date);
    if (!day) {
      day = {
        date,
        transactionCount: 0,
        salesTotal: 0,
        purchasesTotal: 0,
        paymentsInTotal: 0,
        paymentsOutTotal: 0,
        directIncomeTotal: 0,
        expensesTotal: 0,
        expenseGstTotal: 0,
        expenseCount: 0,
        netCashFlow: 0,
        entries: [],
        expenses: [],
      };
      dayMap.set(date, day);
    }
    return day;
  };

  for (const entry of entries) {
    const day = ensureDay(entry.date);
    day.entries.push(entry);
    day.transactionCount += 1;
    if (entry.entryKind === 'sale' && entry.status !== 'cancelled') {
      day.salesTotal = round2(day.salesTotal + entry.debit);
    } else if (entry.entryKind === 'purchase' && entry.status !== 'cancelled') {
      day.purchasesTotal = round2(day.purchasesTotal + entry.credit);
    } else if (entry.entryKind === 'payment_in') {
      day.paymentsInTotal = round2(day.paymentsInTotal + entry.cashIn);
    } else if (entry.entryKind === 'payment_out') {
      day.paymentsOutTotal = round2(day.paymentsOutTotal + entry.cashOut);
    } else if (entry.entryKind === 'income') {
      day.directIncomeTotal = round2(day.directIncomeTotal + entry.cashIn);
    } else if (entry.entryKind === 'expense') {
      day.expensesTotal = round2(day.expensesTotal + entry.cashOut);
      day.expenseGstTotal = round2(day.expenseGstTotal + entry.gstAmount);
      day.expenseCount += 1;
    }
  }

  for (const ie of incomeExpenses) {
    if (ie.entryType === 'expense') {
      ensureDay(ie.date).expenses.push(ie);
    }
  }

  const dailySummaries = Array.from(dayMap.values())
    .map((d) => ({
      ...d,
      netCashFlow: round2(d.paymentsInTotal + d.directIncomeTotal - d.paymentsOutTotal - d.expensesTotal),
      expenses: d.expenses.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const expenseEntries = incomeExpenses
    .filter((e) => e.entryType === 'expense')
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  const totalExpenses = round2(expenseEntries.reduce((s, e) => s + e.amount, 0));
  const totalExpenseNet = round2(expenseEntries.reduce((s, e) => s + e.netAmount, 0));
  const totalExpenseGst = round2(expenseEntries.reduce((s, e) => s + e.gstAmount, 0));

  const expCatMap = new Map<string, { category: string; count: number; netAmount: number; gstAmount: number; totalAmount: number }>();
  for (const exp of expenseEntries) {
    const existing = expCatMap.get(exp.category) || {
      category: exp.category,
      count: 0,
      netAmount: 0,
      gstAmount: 0,
      totalAmount: 0,
    };
    existing.count += 1;
    existing.netAmount = round2(existing.netAmount + exp.netAmount);
    existing.gstAmount = round2(existing.gstAmount + exp.gstAmount);
    existing.totalAmount = round2(existing.totalAmount + exp.amount);
    expCatMap.set(exp.category, existing);
  }

  const expenseBreakdown = Array.from(expCatMap.values())
    .map((item) => ({
      ...item,
      sharePct: totalExpenses > 0 ? round2((item.totalAmount / totalExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const totalSales = round2(dailySummaries.reduce((s, d) => s + d.salesTotal, 0));
  const totalPurchases = round2(dailySummaries.reduce((s, d) => s + d.purchasesTotal, 0));
  const totalPaymentsIn = round2(dailySummaries.reduce((s, d) => s + d.paymentsInTotal, 0));
  const totalPaymentsOut = round2(dailySummaries.reduce((s, d) => s + d.paymentsOutTotal, 0));
  const totalDirectIncome = round2(dailySummaries.reduce((s, d) => s + d.directIncomeTotal, 0));
  const totalCashIn = round2(totalPaymentsIn + totalDirectIncome);
  const totalCashOut = round2(totalPaymentsOut + totalExpenses);

  res.json({
    entries,
    dailySummaries,
    expenseBreakdown,
    expenseEntries,
    availableDates,
    totals: {
      totalTransactions: entries.length,
      activeDays: dailySummaries.length,
      totalSales,
      totalPurchases,
      totalPaymentsIn,
      totalPaymentsOut,
      totalDirectIncome,
      totalExpenses,
      totalExpenseNet,
      totalExpenseGst,
      expenseCount: expenseEntries.length,
      totalCashIn,
      totalCashOut,
      netCashFlow: round2(totalCashIn - totalCashOut),
    },
  });
});

// ============================================================================
// COMPANIES NEAR ME
// ============================================================================
app.get('/api/nearby-companies', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const favs = db.favoriteCompanyIds[req.business!.id] || [];
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || 'all');

  const results = db.nearbyCompanies
    .filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.products.some((p) => p.toLowerCase().includes(q))
      );
    })
    .map((c) => ({ ...c, isFavorite: favs.includes(c.id) }));

  res.json(results);
});

app.post('/api/nearby-companies/:id/favorite', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const list = db.favoriteCompanyIds[bizId] || [];
  const idx = list.indexOf(req.params.id);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(req.params.id);
  db.favoriteCompanyIds[bizId] = list;
  saveDb();
  res.json({ favorites: list });
});

app.post('/api/nearby-companies/:id/request-quote', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const company = db.nearbyCompanies.find((c) => c.id === req.params.id);
  if (!company) {
    res.status(404).json({ error: 'Company not found' });
    return;
  }
  const bizId = req.business!.id;
  db.notifications.unshift({
    id: nextId('not'),
    businessId: bizId,
    type: 'activity',
    severity: 'info',
    title: `RFQ Sent to ${company.name}`,
    message: `Requested quote for: ${req.body?.itemsText || company.products.join(', ')}`,
    referenceId: company.id,
    read: false,
    createdAt: new Date().toISOString(),
  });
  addAudit({
    businessId: bizId,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'REQUEST_SUPPLIER_QUOTE',
    entityType: 'NearbyCompany',
    entityId: company.id,
    summary: `Sent RFQ to ${company.name} (${company.city})`,
  });
  saveDb();
  res.status(201).json({ message: `Quotation inquiry logged for ${company.name}` });
});

// ============================================================================
// EMPLOYEES, ATTENDANCE, NOTIFICATIONS & AUDIT LOGS
// ============================================================================
app.get('/api/employees', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const bizId = req.business!.id;
  const members = db.members.filter((m) => m.businessId === bizId);
  const sales = db.salesInvoices.filter((i) => i.businessId === bizId && i.status !== 'cancelled');
  const attendance = db.attendance.filter((a) => a.businessId === bizId);

  const enriched = members.map((m) => {
    const memberSales = sales.filter((i) => i.salespersonId === m.id);
    return {
      ...m,
      invoicesCount: memberSales.length,
      salesTotal: round2(memberSales.reduce((s, i) => s + i.grandTotal, 0)),
    };
  });

  res.json({ employees: enriched, attendance });
});

app.post('/api/employees', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  if (!req.permissions?.canManageEmployees) {
    res.status(403).json({ error: 'Insufficient permissions to add employees' });
    return;
  }
  const body = req.body || {};
  if (!body.name || !body.email || !body.role) {
    res.status(400).json({ error: 'Name, email, and role are required' });
    return;
  }
  const db = getDb();
  const bizId = req.business!.id;
  const normEmail = String(body.email).trim().toLowerCase();

  let user = db.users.find((u) => u.email === normEmail);
  if (!user) {
    user = {
      id: nextId('usr'),
      name: String(body.name).trim(),
      email: normEmail,
      phone: String(body.phone || ''),
      passwordHash: hashPassword(String(body.password || 'Welcome@2026')),
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
  }

  const member: BusinessMember = {
    id: nextId('mem'),
    businessId: bizId,
    userId: user.id,
    name: String(body.name).trim(),
    email: normEmail,
    phone: String(body.phone || ''),
    role: body.role as UserRole,
    department: String(body.department || 'Operations'),
    designation: String(body.designation || 'Associate'),
    salaryMonthly: round2(Number(body.salaryMonthly) || 0),
    status: 'active',
    joinedAt: new Date().toISOString().slice(0, 10),
  };
  db.members.push(member);
  addAudit({
    businessId: bizId,
    userId: req.user!.id,
    userName: req.user!.name,
    action: 'ADD_EMPLOYEE',
    entityType: 'BusinessMember',
    entityId: member.id,
    summary: `Added ${member.name} (${member.role}) to workspace`,
  });
  saveDb();
  res.status(201).json(member);
});

app.post('/api/employees/attendance', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const { memberId, date, status, checkIn, checkOut, notes } = req.body || {};
  if (!memberId || !status) {
    res.status(400).json({ error: 'Member and status are required' });
    return;
  }
  const db = getDb();
  const bizId = req.business!.id;
  const member = db.members.find((m) => m.id === memberId && m.businessId === bizId);
  if (!member) {
    res.status(404).json({ error: 'Employee not found' });
    return;
  }
  const recDate = date || new Date().toISOString().slice(0, 10);
  const existing = db.attendance.find((a) => a.businessId === bizId && a.memberId === memberId && a.date === recDate);
  if (existing) {
    existing.status = status;
    existing.checkIn = checkIn || existing.checkIn;
    existing.checkOut = checkOut || existing.checkOut;
    existing.notes = notes ?? existing.notes;
    saveDb();
    res.json(existing);
    return;
  }
  const rec = {
    id: nextId('att'),
    businessId: bizId,
    memberId: member.id,
    memberName: member.name,
    date: recDate,
    status,
    checkIn: checkIn || '09:30',
    checkOut: checkOut || '18:30',
    notes,
  };
  db.attendance.unshift(rec);
  saveDb();
  res.status(201).json(rec);
});

app.get('/api/notifications', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const list = db.notifications
    .filter((n) => n.businessId === req.business!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(list);
});

app.post('/api/notifications/:id/read', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  const notif = db.notifications.find((n) => n.id === req.params.id && n.businessId === req.business!.id);
  if (notif) notif.read = true;
  saveDb();
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  db.notifications.filter((n) => n.businessId === req.business!.id).forEach((n) => {
    n.read = true;
  });
  saveDb();
  res.json({ ok: true });
});

app.get('/api/audit-logs', requireAuth, requireBusiness, (req: AuthedRequest, res) => {
  const db = getDb();
  res.json(db.auditLogs.filter((a) => a.businessId === req.business!.id).slice(0, 100));
});

// ============================================================================
// AI BUSINESS ASSISTANT (SERVER-SIDE @google/genai GROUNDED IN LIVE DB RECORDS)
// ============================================================================
app.post('/api/ai-assistant', requireAuth, requireBusiness, async (req: AuthedRequest, res) => {
  const question = String(req.body?.question || '').trim();
  if (!question) {
    res.status(400).json({ error: 'Please enter a business question' });
    return;
  }

  const db = getDb();
  const biz = req.business!;
  const customers = db.customers.filter((c) => c.businessId === biz.id);
  const suppliers = db.suppliers.filter((s) => s.businessId === biz.id);
  const products = db.products.filter((p) => p.businessId === biz.id);
  const salesInvoices = db.salesInvoices.filter((i) => i.businessId === biz.id);
  const purchaseInvoices = db.purchaseInvoices.filter((p) => p.businessId === biz.id);
  const payments = db.payments.filter((p) => p.businessId === biz.id);
  const incomeExpenses = db.incomeExpenses.filter((e) => e.businessId === biz.id);
  const stockMovements = db.stockMovements.filter((m) => m.businessId === biz.id);
  const accounts = db.accounts.filter((a) => a.businessId === biz.id);
  const returns = db.returns.filter((r) => r.businessId === biz.id);

  const summary = computeBusinessDashboard({
    business: biz,
    customers,
    suppliers,
    products,
    salesInvoices,
    purchaseInvoices,
    quotations: db.quotations.filter((q) => q.businessId === biz.id),
    payments,
    incomeExpenses,
    stockMovements,
    accounts,
    returns,
  });

  const overdueInvoices = salesInvoices
    .filter((i) => i.status === 'overdue' || (i.amountDue > 0 && i.dueDate < new Date().toISOString().slice(0, 10)))
    .map((i) => ({
      invoiceNumber: i.invoiceNumber,
      customerName: i.customerName,
      dueDate: i.dueDate,
      amountDue: i.amountDue,
    }));

  const supplierPaymentsAgg = suppliers.map((s) => {
    const paid = payments
      .filter((p) => p.partyType === 'supplier' && p.partyId === s.id && p.direction === 'outward')
      .reduce((sum, p) => sum + p.amount, 0);
    return { supplierName: s.name, totalPaid: round2(paid) };
  });

  const expenseBreakdown = incomeExpenses
    .filter((e) => e.entryType === 'expense')
    .reduce<Record<string, number>>((acc, e) => {
      acc[e.category] = round2((acc[e.category] || 0) + e.netAmount);
      return acc;
    }, {});

  const contextSnapshot = {
    businessName: biz.name,
    businessType: biz.businessType,
    gstin: biz.gstin,
    todayDate: new Date().toISOString().slice(0, 10),
    currency: 'INR (₹)',
    kpis: {
      totalSalesInclGst: summary.totalSales,
      totalSalesExclGst: summary.totalSalesNetOfGst,
      totalPurchases: summary.totalPurchases,
      cogs: summary.cogs,
      grossProfit: summary.grossProfit,
      netProfit: summary.netProfit,
      profitMarginPct: summary.profitMarginPct,
      cashInHand: summary.cashInHand,
      bankBalance: summary.bankBalance,
      totalStockValue: summary.totalStockValue,
      customerOutstanding: summary.customerOutstanding,
      supplierOutstanding: summary.supplierOutstanding,
      netGstLiability: summary.netGstLiability,
    },
    topSellingProducts: summary.topSellingProducts,
    lowStockReorderAlerts: summary.lowStockProducts,
    overdueCustomerInvoices: overdueInvoices,
    supplierPaymentsSummary: supplierPaymentsAgg,
    expenseBreakdownByCategory: expenseBreakdown,
    topCustomers: summary.topCustomers,
  };

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Live database metrics are ready once the key is added.',
      contextSnapshot,
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Business Financial Context (live verified database records):\n${JSON.stringify(contextSnapshot, null, 2)}\n\nUser Question: ${question}`,
      config: {
        systemInstruction:
          'You are the VyaparPro AI Business Analyst for an Indian SME/wholesale/retail platform. Answer concisely and accurately using ONLY the provided live business database records. Format Indian currency with ₹ and clear numbers. If asked for something not present in the snapshot (such as today-specific profit when no sales occurred today), clearly distinguish today vs overall period totals.',
      },
    });

    res.json({
      answer: response.text || 'Unable to generate an answer right now.',
      contextSnapshot,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI service error';
    res.status(502).json({ error: `AI service error: ${message}` });
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE / STATIC PROD SERVING
// ============================================================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VyaparPro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
