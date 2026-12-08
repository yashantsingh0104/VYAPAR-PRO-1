export type UserRole = 'owner' | 'manager' | 'staff';

export type RoundingMode = 'nearest' | 'floor' | 'ceil' | 'none';
export type ValuationMethod = 'weighted_average' | 'fifo';
export type PricingMode = 'exclusive' | 'inclusive';

export interface RolePermissions {
  canManageUsers: boolean;
  canManageSettings: boolean;
  canDeleteRecords: boolean;
  canApprovePurchases: boolean;
  canCreateInvoices: boolean;
  canRecordPayments: boolean;
  canViewProfitReports: boolean;
  canAdjustStock: boolean;
  canManageEmployees: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  passwordHash?: string;
  createdAt: string;
}

export const BUSINESS_TYPES = [
  'Automobile Industry',
  'Industrial Machinery Industry',
  'Electrical Industry',
  'Electronics Industry',
  'Electrical and Electronics',
  'Construction and Heavy Equipments',
  'Wholesaler',
  'Retailer',
  'Distributor',
  'Manufacturer',
  'Trading',
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number] | (string & {});

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  legalName: string;
  businessType: BusinessType;
  gstin: string;
  pan: string;
  stateName: string;
  stateCode: string;
  address: string;
  city: string;
  pincode: string;
  phone: string;
  email: string;
  invoicePrefix: string;
  quotationPrefix: string;
  purchasePrefix: string;
  roundingMode: RoundingMode;
  valuationMethod: ValuationMethod;
  defaultPricingMode: PricingMode;
  fiscalYearStart: string;
  createdAt: string;
}

export interface BusinessMember {
  id: string;
  businessId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  department: string;
  designation: string;
  salaryMonthly: number;
  status: 'active' | 'inactive';
  joinedAt: string;
}

export interface AttendanceRecord {
  id: string;
  businessId: string;
  memberId: string;
  memberName: string;
  date: string;
  status: 'present' | 'half_day' | 'absent' | 'leave';
  checkIn?: string;
  checkOut?: string;
  notes?: string;
}

export interface Category {
  id: string;
  businessId: string;
  name: string;
  type: 'product' | 'service' | 'income' | 'expense';
}

export interface Warehouse {
  id: string;
  businessId: string;
  name: string;
  location: string;
  isPrimary: boolean;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  stateName: string;
  stateCode: string;
  gstin: string;
  openingBalance: number;
  creditLimit: number;
  archived: boolean;
  createdAt: string;
}

export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  stateName: string;
  stateCode: string;
  gstin: string;
  openingBalance: number;
  archived: boolean;
  createdAt: string;
}

export interface Complaint {
  id: string;
  businessId: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  type: 'complaint' | 'service_request' | 'inquiry';
  subject: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  assignedToId?: string;
  assignedToName?: string;
  followUpDate: string;
  interactions: {
    id: string;
    date: string;
    author: string;
    note: string;
  }[];
  createdAt: string;
}

export interface Product {
  id: string;
  businessId: string;
  name: string;
  imageUrl?: string;
  productCode: string;
  sku: string;
  barcode: string;
  category: string;
  description: string;
  purchasePrice: number;
  sellingPrice: number;
  wholesalePrice: number;
  gstRate: number;
  hsnCode: string;
  unit: string;
  openingStock: number;
  minStock: number;
  maxDesiredStock: number;
  preferredSupplierId?: string;
  pricingMode: PricingMode;
  warehouseStock: Record<string, number>;
  createdAt: string;
}

export interface ServiceItem {
  id: string;
  businessId: string;
  name: string;
  description: string;
  category: string;
  servicePrice: number;
  sacCode: string;
  gstRate: number;
  pricingMode: PricingMode;
  createdAt: string;
}

export interface LineItemInput {
  itemType: 'product' | 'service';
  itemId: string;
  name: string;
  hsnSacCode: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  gstRate: number;
  pricingMode: PricingMode;
  costPrice?: number;
  warehouseId?: string;
}

export interface CalculatedLineItem extends LineItemInput {
  itemTotal: number;
  discountAmount: number;
  taxableAmount: number;
  gstAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineGrandTotal: number;
  estimatedCostTotal: number;
}

export type InvoiceStatus = 'paid' | 'unpaid' | 'partially_paid' | 'overdue' | 'cancelled';

export interface CalculationTrace {
  pricingMode: PricingMode;
  supplyType: 'intra_state' | 'inter_state';
  roundingMode: RoundingMode;
  rawGrandTotal: number;
  roundingAdjustment: number;
  formulaNotes: string[];
}

export interface SalesInvoice {
  id: string;
  businessId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerGstin: string;
  customerStateCode: string;
  invoiceDate: string;
  dueDate: string;
  items: CalculatedLineItem[];
  subtotal: number;
  totalDiscount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalGst: number;
  transportCharges: number;
  additionalCharges: number;
  invoiceDiscount: number;
  grandTotal: number;
  amountPaid: number;
  creditNoteAmount: number;
  amountDue: number;
  status: InvoiceStatus;
  supplyType: 'intra_state' | 'inter_state';
  quotationId?: string;
  quotationNumber?: string;
  salespersonId?: string;
  salespersonName?: string;
  notes?: string;
  calculationTrace: CalculationTrace;
  createdAt: string;
}

export interface PurchaseInvoice {
  id: string;
  businessId: string;
  purchaseNumber: string;
  supplierInvoiceNumber: string;
  supplierId: string;
  supplierName: string;
  supplierGstin: string;
  supplierStateCode: string;
  purchaseDate: string;
  dueDate: string;
  items: CalculatedLineItem[];
  subtotal: number;
  totalDiscount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalGst: number;
  itcEligible: boolean;
  transportCharges: number;
  additionalCharges: number;
  invoiceDiscount: number;
  grandTotal: number;
  amountPaid: number;
  debitNoteAmount: number;
  amountPayable: number;
  status: InvoiceStatus;
  supplyType: 'intra_state' | 'inter_state';
  billAttachmentName?: string;
  notes?: string;
  calculationTrace: CalculationTrace;
  createdAt: string;
}

export type QuotationStatus = 'pending' | 'accepted' | 'rejected' | 'converted' | 'expired';

export interface Quotation {
  id: string;
  businessId: string;
  quotationNumber: string;
  customerId: string;
  customerName: string;
  customerStateCode: string;
  quotationDate: string;
  validUntil: string;
  items: CalculatedLineItem[];
  subtotal: number;
  totalDiscount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalGst: number;
  additionalCharges: number;
  grandTotal: number;
  estimatedProfit: number;
  status: QuotationStatus;
  convertedInvoiceId?: string;
  convertedInvoiceNumber?: string;
  notes?: string;
  createdAt: string;
}

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'cheque';

export interface Account {
  id: string;
  businessId: string;
  name: string;
  type: 'cash' | 'bank';
  accountNumber?: string;
  bankName?: string;
  openingBalance: number;
}

export interface PaymentAllocation {
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
}

export interface Payment {
  id: string;
  businessId: string;
  voucherNumber: string;
  direction: 'inward' | 'outward';
  partyType: 'customer' | 'supplier' | 'other';
  partyId: string;
  partyName: string;
  date: string;
  amount: number;
  allocatedAmount: number;
  unallocatedAdvance: number;
  paymentMethod: PaymentMethod;
  accountId: string;
  accountName: string;
  reference: string;
  isAdvance: boolean;
  reconciled: boolean;
  allocations: PaymentAllocation[];
  notes?: string;
  createdAt: string;
}

export interface IncomeExpense {
  id: string;
  businessId: string;
  entryType: 'income' | 'expense';
  category: string;
  date: string;
  amount: number;
  gstAmount: number;
  netAmount: number;
  paymentMethod: PaymentMethod;
  accountId: string;
  accountName: string;
  partyOrVendor?: string;
  reference?: string;
  receiptName?: string;
  notes?: string;
  createdAt: string;
}

export interface StockMovement {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  type: 'opening' | 'purchase' | 'sale' | 'sales_return' | 'purchase_return' | 'adjustment' | 'damaged' | 'transfer_in' | 'transfer_out';
  quantityChange: number;
  unitCost: number;
  referenceNumber: string;
  referenceId?: string;
  date: string;
  notes?: string;
  createdAt: string;
}

export interface ReturnNote {
  id: string;
  businessId: string;
  noteNumber: string;
  noteType: 'credit_note' | 'debit_note';
  invoiceId: string;
  invoiceNumber: string;
  partyId: string;
  partyName: string;
  partyGstin: string;
  date: string;
  items: CalculatedLineItem[];
  subtotal: number;
  totalGst: number;
  totalAmount: number;
  reason: string;
  createdAt: string;
}

export interface BusinessNotification {
  id: string;
  businessId: string;
  type: 'low_stock' | 'overdue_invoice' | 'supplier_due' | 'pending_quotation' | 'activity';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  referenceId?: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  businessId: string;
  userId: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  timestamp: string;
}

export interface NearbyCompany {
  id: string;
  name: string;
  category: 'Wholesaler' | 'Retailer' | 'Manufacturer' | 'Distributor' | 'Supplier' | 'Transport' | 'Packaging';
  city: string;
  state: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  products: string[];
  distanceKm: number;
  lat: number;
  lng: number;
  rating: number;
  verifiedDemo: boolean;
}

export interface DashboardSummary {
  totalSales: number;
  totalSalesNetOfGst: number;
  totalPurchases: number;
  totalPurchasesNetOfGst: number;
  totalOtherIncome: number;
  totalExpenses: number;
  cogs: number;
  grossProfit: number;
  netProfit: number;
  profitMarginPct: number;
  cashInHand: number;
  bankBalance: number;
  totalStockValue: number;
  customerOutstanding: number;
  supplierOutstanding: number;
  pendingOrdersCount: number;
  lowStockProductsCount: number;
  outputGst: number;
  eligibleInputGst: number;
  netGstLiability: number;
  dailySalesSeries: { date: string; sales: number; purchases: number }[];
  monthlySalesSeries: { month: string; sales: number; income: number; expenses: number; netProfit: number }[];
  topSellingProducts: { productId: string; name: string; sku: string; qtySold: number; revenue: number; profit: number }[];
  topCustomers: { customerId: string; name: string; revenue: number; outstanding: number }[];
  lowStockProducts: {
    productId: string;
    name: string;
    sku: string;
    availableStock: number;
    minStock: number;
    maxDesiredStock: number;
    suggestedPurchaseQty: number;
    avgDailySales: number;
    estimatedDaysRemaining: number | null;
  }[];
  recentTransactions: {
    id: string;
    date: string;
    type: string;
    reference: string;
    party: string;
    amount: number;
    direction: 'in' | 'out' | 'neutral';
    status: string;
  }[];
}
