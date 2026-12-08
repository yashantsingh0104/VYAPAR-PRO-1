import type {
  Account,
  Business,
  CalculatedLineItem,
  CalculationTrace,
  Customer,
  DashboardSummary,
  IncomeExpense,
  InvoiceStatus,
  LineItemInput,
  Payment,
  PricingMode,
  Product,
  PurchaseInvoice,
  Quotation,
  ReturnNote,
  RoundingMode,
  SalesInvoice,
  StockMovement,
  Supplier,
} from './types.ts';

/**
 * Decimal-safe rounding utilities to eliminate IEEE-754 floating-point drift.
 */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  return numerator / denominator;
}

export function applyRounding(value: number, mode: RoundingMode): number {
  if (!Number.isFinite(value)) return 0;
  switch (mode) {
    case 'nearest':
      return Math.round(value);
    case 'floor':
      return Math.floor(value);
    case 'ceil':
      return Math.ceil(value);
    case 'none':
    default:
      return round2(value);
  }
}

export function determineSupplyType(
  businessStateCode: string,
  partyStateCode?: string
): 'intra_state' | 'inter_state' {
  if (!partyStateCode || !businessStateCode) return 'intra_state';
  return businessStateCode.trim() === partyStateCode.trim() ? 'intra_state' : 'inter_state';
}

export function calculateLineItem(
  input: LineItemInput,
  supplyType: 'intra_state' | 'inter_state'
): CalculatedLineItem {
  const qty = Math.max(0, Number(input.quantity) || 0);
  const unitPrice = Math.max(0, Number(input.unitPrice) || 0);
  const discountPct = Math.min(100, Math.max(0, Number(input.discountPct) || 0));
  const gstRate = Math.max(0, Number(input.gstRate) || 0);
  const pricingMode: PricingMode = input.pricingMode || 'exclusive';
  const costPrice = Math.max(0, Number(input.costPrice) || 0);

  const itemTotal = round2(qty * unitPrice);
  const discountAmount = round2((itemTotal * discountPct) / 100);
  const netAfterDiscount = round2(itemTotal - discountAmount);

  let taxableAmount = 0;
  let gstAmount = 0;
  let lineGrandTotal = 0;

  if (pricingMode === 'inclusive') {
    // Inclusive formula: Taxable Value = Inclusive Price * 100 / (100 + GST Rate)
    taxableAmount = round2(safeDivide(netAfterDiscount * 100, 100 + gstRate, netAfterDiscount));
    gstAmount = round2(netAfterDiscount - taxableAmount);
    lineGrandTotal = netAfterDiscount;
  } else {
    taxableAmount = netAfterDiscount;
    gstAmount = round2((taxableAmount * gstRate) / 100);
    lineGrandTotal = round2(taxableAmount + gstAmount);
  }

  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  if (supplyType === 'intra_state') {
    cgst = round2(gstAmount / 2);
    sgst = round2(gstAmount - cgst); // preserves exact sum
  } else {
    igst = gstAmount;
  }

  return {
    ...input,
    quantity: qty,
    unitPrice,
    discountPct,
    gstRate,
    pricingMode,
    itemTotal,
    discountAmount,
    taxableAmount,
    gstAmount,
    cgst,
    sgst,
    igst,
    lineGrandTotal,
    estimatedCostTotal: round2(qty * costPrice),
  };
}

export function computeInvoiceStatus(params: {
  grandTotal: number;
  amountPaid: number;
  creditOrDebitAmount: number;
  dueDate: string;
  isCancelled?: boolean;
  todayIso?: string;
}): InvoiceStatus {
  if (params.isCancelled) return 'cancelled';
  const settled = round2(params.amountPaid + params.creditOrDebitAmount);
  const due = Math.max(0, round2(params.grandTotal - settled));
  if (due <= 0.009) return 'paid';
  if (settled > 0) return 'partially_paid';
  const today = (params.todayIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  if (params.dueDate && params.dueDate.slice(0, 10) < today) return 'overdue';
  return 'unpaid';
}

export interface DocumentCalculationResult {
  items: CalculatedLineItem[];
  subtotal: number;
  totalDiscount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalGst: number;
  grandTotal: number;
  supplyType: 'intra_state' | 'inter_state';
  calculationTrace: CalculationTrace;
}

export function calculateDocumentTotals(params: {
  rawItems: LineItemInput[];
  businessStateCode: string;
  partyStateCode?: string;
  transportCharges?: number;
  additionalCharges?: number;
  invoiceDiscount?: number;
  roundingMode?: RoundingMode;
}): DocumentCalculationResult {
  const supplyType = determineSupplyType(params.businessStateCode, params.partyStateCode);
  const items = params.rawItems.map((item) => calculateLineItem(item, supplyType));

  const subtotal = round2(items.reduce((acc, i) => acc + i.taxableAmount, 0));
  const itemDiscounts = round2(items.reduce((acc, i) => acc + i.discountAmount, 0));
  const totalCgst = round2(items.reduce((acc, i) => acc + i.cgst, 0));
  const totalSgst = round2(items.reduce((acc, i) => acc + i.sgst, 0));
  const totalIgst = round2(items.reduce((acc, i) => acc + i.igst, 0));
  const totalGst = round2(totalCgst + totalSgst + totalIgst);

  const transport = Math.max(0, round2(Number(params.transportCharges) || 0));
  const additional = Math.max(0, round2(Number(params.additionalCharges) || 0));
  const invoiceDiscount = Math.max(0, round2(Number(params.invoiceDiscount) || 0));
  const totalDiscount = round2(itemDiscounts + invoiceDiscount);

  const rawGrandTotal = Math.max(0, round2(subtotal + totalGst + transport + additional - invoiceDiscount));
  const roundingMode: RoundingMode = params.roundingMode || 'nearest';
  const grandTotal = applyRounding(rawGrandTotal, roundingMode);
  const roundingAdjustment = round2(grandTotal - rawGrandTotal);

  const primaryPricingMode: PricingMode = items[0]?.pricingMode || 'exclusive';

  const formulaNotes: string[] = [
    `Subtotal (Sum of Taxable Item Values) = ${subtotal.toFixed(2)}`,
    supplyType === 'intra_state'
      ? `Intra-State Supply (${params.businessStateCode}): CGST (${totalCgst.toFixed(2)}) + SGST (${totalSgst.toFixed(2)}) = ${totalGst.toFixed(2)}`
      : `Inter-State Supply (${params.businessStateCode} -> ${params.partyStateCode || 'Other'}): IGST = ${totalGst.toFixed(2)}`,
    `Charges: Transport (${transport.toFixed(2)}) + Additional (${additional.toFixed(2)}) − Invoice Discount (${invoiceDiscount.toFixed(2)})`,
    `Raw Total = ${rawGrandTotal.toFixed(2)} | Rounding (${roundingMode}) = ${roundingAdjustment >= 0 ? '+' : ''}${roundingAdjustment.toFixed(2)} → Grand Total = ${grandTotal.toFixed(2)}`,
  ];

  return {
    items,
    subtotal,
    totalDiscount,
    totalCgst,
    totalSgst,
    totalIgst,
    totalGst,
    grandTotal,
    supplyType,
    calculationTrace: {
      pricingMode: primaryPricingMode,
      supplyType,
      roundingMode,
      rawGrandTotal,
      roundingAdjustment,
      formulaNotes,
    },
  };
}

/**
 * Stock & Inventory Valuation Engine (supports Weighted Average & FIFO)
 */
export interface ProductStockSnapshot {
  productId: string;
  openingStock: number;
  stockInward: number;
  stockOutward: number;
  stockSold: number;
  stockPurchased: number;
  damagedStock: number;
  returnedStock: number;
  availableStock: number;
  unitCost: number;
  stockValue: number;
  isLowStock: boolean;
  suggestedPurchaseQty: number;
  avgDailySales: number;
  estimatedDaysRemaining: number | null;
}

export function calculateProductStock(params: {
  product: Product;
  movements: StockMovement[];
  valuationMethod: 'weighted_average' | 'fifo';
  todayIso?: string;
}): ProductStockSnapshot {
  const { product, movements, valuationMethod } = params;
  const prodMoves = movements
    .filter((m) => m.productId === product.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

  let stockInward = 0;
  let stockOutward = 0;
  let stockSold = 0;
  let stockPurchased = 0;
  let damagedStock = 0;
  let returnedStock = 0;

  // Cost layers for FIFO & Weighted Average
  let availableStock = product.openingStock;
  const fifoLayers: { qty: number; cost: number }[] =
    product.openingStock > 0 ? [{ qty: product.openingStock, cost: product.purchasePrice }] : [];
  let weightedQty = product.openingStock;
  let weightedCostTotal = round2(product.openingStock * product.purchasePrice);

  for (const m of prodMoves) {
    if (m.type === 'opening') continue;
    const q = m.quantityChange;
    if (q > 0) {
      stockInward += q;
      if (m.type === 'purchase') stockPurchased += q;
      if (m.type === 'sales_return') returnedStock += q;

      availableStock += q;
      const layerCost = m.unitCost > 0 ? m.unitCost : product.purchasePrice;
      fifoLayers.push({ qty: q, cost: layerCost });
      weightedQty += q;
      weightedCostTotal = round2(weightedCostTotal + q * layerCost);
    } else if (q < 0) {
      const absQ = Math.abs(q);
      stockOutward += absQ;
      if (m.type === 'sale') stockSold += absQ;
      if (m.type === 'damaged') damagedStock += absQ;
      if (m.type === 'purchase_return') returnedStock += absQ;

      availableStock -= absQ;

      // Consume FIFO layers
      let rem = absQ;
      while (rem > 0 && fifoLayers.length > 0) {
        const head = fifoLayers[0];
        if (head.qty <= rem) {
          rem -= head.qty;
          fifoLayers.shift();
        } else {
          head.qty -= rem;
          rem = 0;
        }
      }

      // Adjust weighted average
      const avgUnit = weightedQty > 0 ? weightedCostTotal / weightedQty : product.purchasePrice;
      weightedQty = Math.max(0, weightedQty - absQ);
      weightedCostTotal = round2(weightedQty * avgUnit);
    }
  }

  // Note: product.salesReturns already offset stockSold if tracked; compute net stockSold = sales - sales_return
  const salesReturnQty = prodMoves
    .filter((m) => m.type === 'sales_return')
    .reduce((acc, m) => acc + Math.max(0, m.quantityChange), 0);
  const netStockSold = Math.max(0, stockSold - salesReturnQty);

  const safeAvailable = Math.max(0, round4(availableStock));
  let stockValue = 0;
  let unitCost = product.purchasePrice;

  if (valuationMethod === 'fifo') {
    stockValue = round2(fifoLayers.reduce((acc, l) => acc + l.qty * l.cost, 0));
    unitCost = safeAvailable > 0 ? round2(safeDivide(stockValue, safeAvailable, product.purchasePrice)) : product.purchasePrice;
  } else {
    unitCost = weightedQty > 0 ? round2(safeDivide(weightedCostTotal, weightedQty, product.purchasePrice)) : product.purchasePrice;
    stockValue = round2(safeAvailable * unitCost);
  }

  // Average daily sales over last 30 days
  const today = new Date((params.todayIso || new Date().toISOString().slice(0, 10)) + 'T00:00:00Z');
  const thirtyDaysAgo = new Date(today.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  const recentSalesQty = prodMoves
    .filter((m) => m.type === 'sale' && m.date >= thirtyDaysAgo)
    .reduce((acc, m) => acc + Math.abs(m.quantityChange), 0);
  const avgDailySales = round2(recentSalesQty / 30);
  const estimatedDaysRemaining = avgDailySales > 0 ? round2(safeAvailable / avgDailySales) : null;

  const isLowStock = safeAvailable <= product.minStock;
  const maxTarget = product.maxDesiredStock > 0 ? product.maxDesiredStock : product.minStock * 3;
  const suggestedPurchaseQty = isLowStock ? Math.max(0, Math.ceil(maxTarget - safeAvailable)) : 0;

  return {
    productId: product.id,
    openingStock: product.openingStock,
    stockInward,
    stockOutward,
    stockSold: netStockSold,
    stockPurchased,
    damagedStock,
    returnedStock,
    availableStock: safeAvailable,
    unitCost,
    stockValue,
    isLowStock,
    suggestedPurchaseQty,
    avgDailySales,
    estimatedDaysRemaining,
  };
}

/**
 * Customer & Supplier Outstanding + Ledger Engine
 */
export interface LedgerLine {
  id: string;
  date: string;
  voucherNumber: string;
  type: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export function calculateCustomerLedger(params: {
  customer: Customer;
  invoices: SalesInvoice[];
  payments: Payment[];
  returns: ReturnNote[];
}): { outstanding: number; totalReceivables: number; totalReceived: number; totalCredits: number; entries: LedgerLine[] } {
  const { customer, invoices, payments, returns } = params;
  const custInvoices = invoices.filter((i) => i.customerId === customer.id && i.status !== 'cancelled');
  const custPayments = payments.filter((p) => p.partyType === 'customer' && p.partyId === customer.id && p.direction === 'inward');
  const custCredits = returns.filter((r) => r.noteType === 'credit_note' && r.partyId === customer.id);

  type RawEvent = { id: string; date: string; sortKey: string; voucherNumber: string; type: string; description: string; debit: number; credit: number };
  const events: RawEvent[] = [];

  if (customer.openingBalance !== 0) {
    events.push({
      id: `open-${customer.id}`,
      date: customer.createdAt.slice(0, 10),
      sortKey: '0000-00-00',
      voucherNumber: 'OPENING',
      type: 'Opening Balance',
      description: 'Opening receivable balance',
      debit: customer.openingBalance > 0 ? customer.openingBalance : 0,
      credit: customer.openingBalance < 0 ? Math.abs(customer.openingBalance) : 0,
    });
  }

  for (const inv of custInvoices) {
    events.push({
      id: inv.id,
      date: inv.invoiceDate,
      sortKey: `${inv.invoiceDate}-${inv.createdAt}`,
      voucherNumber: inv.invoiceNumber,
      type: 'Sales Invoice',
      description: `Invoice ${inv.invoiceNumber} (${inv.items.length} items)`,
      debit: inv.grandTotal,
      credit: 0,
    });
  }

  for (const pay of custPayments) {
    events.push({
      id: pay.id,
      date: pay.date,
      sortKey: `${pay.date}-${pay.createdAt}`,
      voucherNumber: pay.voucherNumber,
      type: pay.isAdvance ? 'Customer Advance' : 'Payment Received',
      description: `${pay.paymentMethod.toUpperCase()} via ${pay.accountName}${pay.reference ? ` (${pay.reference})` : ''}`,
      debit: 0,
      credit: pay.amount,
    });
  }

  for (const cn of custCredits) {
    events.push({
      id: cn.id,
      date: cn.date,
      sortKey: `${cn.date}-${cn.createdAt}`,
      voucherNumber: cn.noteNumber,
      type: 'Credit Note',
      description: `Sales Return against ${cn.invoiceNumber}: ${cn.reason}`,
      debit: 0,
      credit: cn.totalAmount,
    });
  }

  events.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  let running = 0;
  const entries: LedgerLine[] = events.map((ev) => {
    running = round2(running + ev.debit - ev.credit);
    return {
      id: ev.id,
      date: ev.date,
      voucherNumber: ev.voucherNumber,
      type: ev.type,
      description: ev.description,
      debit: round2(ev.debit),
      credit: round2(ev.credit),
      runningBalance: running,
    };
  });

  const totalReceivables = round2(customer.openingBalance + custInvoices.reduce((s, i) => s + i.grandTotal, 0));
  const totalReceived = round2(custPayments.reduce((s, p) => s + p.amount, 0));
  const totalCredits = round2(custCredits.reduce((s, c) => s + c.totalAmount, 0));
  const outstanding = round2(totalReceivables - totalReceived - totalCredits);

  return { outstanding, totalReceivables, totalReceived, totalCredits, entries };
}

export function calculateSupplierLedger(params: {
  supplier: Supplier;
  purchases: PurchaseInvoice[];
  payments: Payment[];
  returns: ReturnNote[];
}): { outstanding: number; totalPayables: number; totalPaid: number; totalDebits: number; entries: LedgerLine[] } {
  const { supplier, purchases, payments, returns } = params;
  const supPurchases = purchases.filter((p) => p.supplierId === supplier.id && p.status !== 'cancelled');
  const supPayments = payments.filter((p) => p.partyType === 'supplier' && p.partyId === supplier.id && p.direction === 'outward');
  const supDebits = returns.filter((r) => r.noteType === 'debit_note' && r.partyId === supplier.id);

  type RawEvent = { id: string; date: string; sortKey: string; voucherNumber: string; type: string; description: string; debit: number; credit: number };
  const events: RawEvent[] = [];

  if (supplier.openingBalance !== 0) {
    events.push({
      id: `open-${supplier.id}`,
      date: supplier.createdAt.slice(0, 10),
      sortKey: '0000-00-00',
      voucherNumber: 'OPENING',
      type: 'Opening Balance',
      description: 'Opening payable balance',
      debit: 0,
      credit: supplier.openingBalance,
    });
  }

  for (const pur of supPurchases) {
    events.push({
      id: pur.id,
      date: pur.purchaseDate,
      sortKey: `${pur.purchaseDate}-${pur.createdAt}`,
      voucherNumber: pur.purchaseNumber,
      type: 'Purchase Bill',
      description: `Bill ${pur.supplierInvoiceNumber || pur.purchaseNumber} (${pur.items.length} items)`,
      debit: 0,
      credit: pur.grandTotal,
    });
  }

  for (const pay of supPayments) {
    events.push({
      id: pay.id,
      date: pay.date,
      sortKey: `${pay.date}-${pay.createdAt}`,
      voucherNumber: pay.voucherNumber,
      type: pay.isAdvance ? 'Supplier Advance' : 'Payment Made',
      description: `${pay.paymentMethod.toUpperCase()} via ${pay.accountName}${pay.reference ? ` (${pay.reference})` : ''}`,
      debit: pay.amount,
      credit: 0,
    });
  }

  for (const dn of supDebits) {
    events.push({
      id: dn.id,
      date: dn.date,
      sortKey: `${dn.date}-${dn.createdAt}`,
      voucherNumber: dn.noteNumber,
      type: 'Debit Note',
      description: `Purchase Return against ${dn.invoiceNumber}: ${dn.reason}`,
      debit: dn.totalAmount,
      credit: 0,
    });
  }

  events.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  let running = 0;
  const entries: LedgerLine[] = events.map((ev) => {
    running = round2(running + ev.credit - ev.debit);
    return {
      id: ev.id,
      date: ev.date,
      voucherNumber: ev.voucherNumber,
      type: ev.type,
      description: ev.description,
      debit: round2(ev.debit),
      credit: round2(ev.credit),
      runningBalance: running,
    };
  });

  const totalPayables = round2(supplier.openingBalance + supPurchases.reduce((s, p) => s + p.grandTotal, 0));
  const totalPaid = round2(supPayments.reduce((s, p) => s + p.amount, 0));
  const totalDebits = round2(supDebits.reduce((s, d) => s + d.totalAmount, 0));
  const outstanding = round2(totalPayables - totalPaid - totalDebits);

  return { outstanding, totalPayables, totalPaid, totalDebits, entries };
}

/**
 * Account Balance Calculation Engine (Cash & Bank)
 */
export function calculateAccountBalances(params: {
  accounts: Account[];
  payments: Payment[];
  incomeExpenses: IncomeExpense[];
}): { account: Account; balance: number; totalIn: number; totalOut: number }[] {
  const { accounts, payments, incomeExpenses } = params;
  return accounts.map((account) => {
    const payIn = payments
      .filter((p) => p.accountId === account.id && p.direction === 'inward')
      .reduce((s, p) => s + p.amount, 0);
    const payOut = payments
      .filter((p) => p.accountId === account.id && p.direction === 'outward')
      .reduce((s, p) => s + p.amount, 0);
    const incIn = incomeExpenses
      .filter((e) => e.accountId === account.id && e.entryType === 'income')
      .reduce((s, e) => s + e.amount, 0);
    const expOut = incomeExpenses
      .filter((e) => e.accountId === account.id && e.entryType === 'expense')
      .reduce((s, e) => s + e.amount, 0);

    const totalIn = round2(payIn + incIn);
    const totalOut = round2(payOut + expOut);
    const balance = round2(account.openingBalance + totalIn - totalOut);
    return { account, balance, totalIn, totalOut };
  });
}

/**
 * Centralized Business Dashboard & Profit/Loss/GST Calculation Engine
 */
export function computeBusinessDashboard(params: {
  business: Business;
  customers: Customer[];
  suppliers: Supplier[];
  products: Product[];
  salesInvoices: SalesInvoice[];
  purchaseInvoices: PurchaseInvoice[];
  quotations: Quotation[];
  payments: Payment[];
  incomeExpenses: IncomeExpense[];
  stockMovements: StockMovement[];
  accounts: Account[];
  returns: ReturnNote[];
}): DashboardSummary {
  const {
    business,
    customers,
    suppliers,
    products,
    salesInvoices,
    purchaseInvoices,
    quotations,
    payments,
    incomeExpenses,
    stockMovements,
    accounts,
    returns,
  } = params;

  const activeSales = salesInvoices.filter((i) => i.status !== 'cancelled');
  const activePurchases = purchaseInvoices.filter((p) => p.status !== 'cancelled');
  const creditNotes = returns.filter((r) => r.noteType === 'credit_note');
  const debitNotes = returns.filter((r) => r.noteType === 'debit_note');

  // Sales Revenue (Gross & Net of recoverable GST & Credit Notes)
  const totalSales = round2(activeSales.reduce((s, i) => s + i.grandTotal, 0));
  const salesSubtotal = round2(
    activeSales.reduce((s, i) => s + i.subtotal + i.transportCharges + i.additionalCharges - i.invoiceDiscount, 0)
  );
  const creditNoteNet = round2(creditNotes.reduce((s, c) => s + c.subtotal, 0));
  const totalSalesNetOfGst = Math.max(0, round2(salesSubtotal - creditNoteNet));

  // Purchases
  const totalPurchases = round2(activePurchases.reduce((s, p) => s + p.grandTotal, 0));
  const purchasesSubtotal = round2(
    activePurchases.reduce((s, p) => s + p.subtotal + p.transportCharges + p.additionalCharges - p.invoiceDiscount, 0)
  );
  const debitNoteNet = round2(debitNotes.reduce((s, d) => s + d.subtotal, 0));
  const totalPurchasesNetOfGst = Math.max(0, round2(purchasesSubtotal - debitNoteNet));

  // COGS: Cost of Inventory Sold minus cost of returned goods
  const productMap = new Map(products.map((p) => [p.id, p]));
  let cogs = 0;
  const productSalesAgg = new Map<string, { name: string; sku: string; qtySold: number; revenue: number; cost: number }>();

  for (const inv of activeSales) {
    for (const item of inv.items) {
      if (item.itemType === 'product') {
        const prod = productMap.get(item.itemId);
        const unitCost = item.costPrice ?? prod?.purchasePrice ?? 0;
        const lineCost = round2(item.quantity * unitCost);
        cogs = round2(cogs + lineCost);

        const existing = productSalesAgg.get(item.itemId) || {
          name: item.name,
          sku: prod?.sku || item.hsnSacCode,
          qtySold: 0,
          revenue: 0,
          cost: 0,
        };
        existing.qtySold += item.quantity;
        existing.revenue = round2(existing.revenue + item.taxableAmount);
        existing.cost = round2(existing.cost + lineCost);
        productSalesAgg.set(item.itemId, existing);
      }
    }
  }

  for (const cn of creditNotes) {
    for (const item of cn.items) {
      if (item.itemType === 'product') {
        const prod = productMap.get(item.itemId);
        const unitCost = item.costPrice ?? prod?.purchasePrice ?? 0;
        const retCost = round2(item.quantity * unitCost);
        cogs = Math.max(0, round2(cogs - retCost));

        const existing = productSalesAgg.get(item.itemId);
        if (existing) {
          existing.qtySold = Math.max(0, existing.qtySold - item.quantity);
          existing.revenue = Math.max(0, round2(existing.revenue - item.taxableAmount));
          existing.cost = Math.max(0, round2(existing.cost - retCost));
        }
      }
    }
  }

  // Other Operating Income & Operating Expenses (excluding recoverable GST, no double counting of Sales Invoices)
  const totalOtherIncome = round2(
    incomeExpenses
      .filter((e) => e.entryType === 'income')
      .reduce((s, e) => s + e.netAmount, 0)
  );
  const totalExpenses = round2(
    incomeExpenses
      .filter((e) => e.entryType === 'expense')
      .reduce((s, e) => s + e.netAmount, 0)
  );

  const grossProfit = round2(totalSalesNetOfGst - cogs);
  const netProfit = round2(grossProfit + totalOtherIncome - totalExpenses);
  const totalRevenueBase = round2(totalSalesNetOfGst + totalOtherIncome);
  const profitMarginPct = round2(safeDivide(netProfit * 100, totalRevenueBase, 0));

  // Cash & Bank Balances
  const accBalances = calculateAccountBalances({ accounts, payments, incomeExpenses });
  const cashInHand = round2(accBalances.filter((a) => a.account.type === 'cash').reduce((s, a) => s + a.balance, 0));
  const bankBalance = round2(accBalances.filter((a) => a.account.type === 'bank').reduce((s, a) => s + a.balance, 0));

  // Stock & Valuation
  const stockSnapshots = products.map((product) =>
    calculateProductStock({
      product,
      movements: stockMovements,
      valuationMethod: business.valuationMethod,
    })
  );
  const totalStockValue = round2(stockSnapshots.reduce((s, st) => s + st.stockValue, 0));
  const lowStockProducts = stockSnapshots
    .filter((s) => s.isLowStock)
    .map((s) => {
      const p = productMap.get(s.productId)!;
      return {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        availableStock: s.availableStock,
        minStock: p.minStock,
        maxDesiredStock: p.maxDesiredStock || p.minStock * 3,
        suggestedPurchaseQty: s.suggestedPurchaseQty,
        avgDailySales: s.avgDailySales,
        estimatedDaysRemaining: s.estimatedDaysRemaining,
      };
    });

  // Customer & Supplier Outstanding
  const customerLedgers = customers
    .filter((c) => !c.archived)
    .map((customer) => ({
      customer,
      ledger: calculateCustomerLedger({ customer, invoices: salesInvoices, payments, returns }),
    }));
  const customerOutstanding = round2(
    customerLedgers.reduce((s, c) => s + Math.max(0, c.ledger.outstanding), 0)
  );

  const supplierLedgers = suppliers
    .filter((s) => !s.archived)
    .map((supplier) => ({
      supplier,
      ledger: calculateSupplierLedger({ supplier, purchases: purchaseInvoices, payments, returns }),
    }));
  const supplierOutstanding = round2(
    supplierLedgers.reduce((s, x) => s + Math.max(0, x.ledger.outstanding), 0)
  );

  const pendingOrdersCount =
    quotations.filter((q) => q.status === 'pending' || q.status === 'accepted').length +
    activeSales.filter((i) => i.status === 'unpaid' || i.status === 'partially_paid' || i.status === 'overdue').length;

  // GST Summary (Output GST - Credit Note GST vs Eligible Input GST - Debit Note GST)
  const outputGstRaw = round2(activeSales.reduce((s, i) => s + i.totalGst, 0));
  const creditGst = round2(creditNotes.reduce((s, c) => s + c.totalGst, 0));
  const outputGst = Math.max(0, round2(outputGstRaw - creditGst));

  const eligibleInputRaw = round2(
    activePurchases.filter((p) => p.itcEligible && Boolean(p.supplierGstin)).reduce((s, p) => s + p.totalGst, 0)
  );
  const debitGst = round2(debitNotes.reduce((s, d) => s + d.totalGst, 0));
  const eligibleInputGst = Math.max(0, round2(eligibleInputRaw - debitGst));
  const netGstLiability = round2(outputGst - eligibleInputGst);

  // Daily Sales vs Purchases (Last 14 days present in data + recent days)
  const dailyMap = new Map<string, { date: string; sales: number; purchases: number }>();
  for (const inv of activeSales) {
    const cur = dailyMap.get(inv.invoiceDate) || { date: inv.invoiceDate, sales: 0, purchases: 0 };
    cur.sales = round2(cur.sales + inv.grandTotal);
    dailyMap.set(inv.invoiceDate, cur);
  }
  for (const pur of activePurchases) {
    const cur = dailyMap.get(pur.purchaseDate) || { date: pur.purchaseDate, sales: 0, purchases: 0 };
    cur.purchases = round2(cur.purchases + pur.grandTotal);
    dailyMap.set(pur.purchaseDate, cur);
  }
  const dailySalesSeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14);

  // Monthly Series (YYYY-MM)
  const monthlyMap = new Map<string, { month: string; sales: number; income: number; expenses: number; netProfit: number }>();
  const ensureMonth = (m: string) => {
    if (!monthlyMap.has(m)) {
      monthlyMap.set(m, { month: m, sales: 0, income: 0, expenses: 0, netProfit: 0 });
    }
    return monthlyMap.get(m)!;
  };
  for (const inv of activeSales) {
    const m = ensureMonth(inv.invoiceDate.slice(0, 7));
    m.sales = round2(m.sales + inv.grandTotal);
    m.income = round2(m.income + inv.subtotal);
  }
  for (const ie of incomeExpenses) {
    const m = ensureMonth(ie.date.slice(0, 7));
    if (ie.entryType === 'income') m.income = round2(m.income + ie.netAmount);
    else m.expenses = round2(m.expenses + ie.netAmount);
  }
  for (const pur of activePurchases) {
    const m = ensureMonth(pur.purchaseDate.slice(0, 7));
    // Track purchase cash outflow in expenses view? No, P&L uses COGS! For monthly P&L estimate:
    void pur;
  }
  for (const inv of activeSales) {
    const m = ensureMonth(inv.invoiceDate.slice(0, 7));
    const invCost = inv.items.reduce((s, it) => s + it.estimatedCostTotal, 0);
    m.netProfit = round2(m.netProfit + (inv.subtotal - invCost));
  }
  for (const ie of incomeExpenses) {
    const m = ensureMonth(ie.date.slice(0, 7));
    if (ie.entryType === 'income') m.netProfit = round2(m.netProfit + ie.netAmount);
    else m.netProfit = round2(m.netProfit - ie.netAmount);
  }
  const monthlySalesSeries = Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  // Top Selling Products
  const topSellingProducts = Array.from(productSalesAgg.entries())
    .map(([productId, agg]) => ({
      productId,
      name: agg.name,
      sku: agg.sku,
      qtySold: agg.qtySold,
      revenue: agg.revenue,
      profit: round2(agg.revenue - agg.cost),
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  // Top Customers
  const topCustomers = customerLedgers
    .map(({ customer, ledger }) => ({
      customerId: customer.id,
      name: customer.name,
      revenue: round2(
        activeSales.filter((i) => i.customerId === customer.id).reduce((s, i) => s + i.grandTotal, 0)
      ),
      outstanding: Math.max(0, ledger.outstanding),
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  // Recent Transactions
  const recentTransactions = [
    ...activeSales.slice(-8).map((i) => ({
      id: i.id,
      date: i.invoiceDate,
      type: 'Sales Invoice',
      reference: i.invoiceNumber,
      party: i.customerName,
      amount: i.grandTotal,
      direction: 'in' as const,
      status: i.status,
    })),
    ...activePurchases.slice(-8).map((p) => ({
      id: p.id,
      date: p.purchaseDate,
      type: 'Purchase Bill',
      reference: p.purchaseNumber,
      party: p.supplierName,
      amount: p.grandTotal,
      direction: 'out' as const,
      status: p.status,
    })),
    ...payments.slice(-8).map((p) => ({
      id: p.id,
      date: p.date,
      type: p.direction === 'inward' ? 'Payment In' : 'Payment Out',
      reference: p.voucherNumber,
      party: p.partyName,
      amount: p.amount,
      direction: p.direction === 'inward' ? ('in' as const) : ('out' as const),
      status: p.reconciled ? 'reconciled' : 'recorded',
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);

  return {
    totalSales,
    totalSalesNetOfGst,
    totalPurchases,
    totalPurchasesNetOfGst,
    totalOtherIncome,
    totalExpenses,
    cogs,
    grossProfit,
    netProfit,
    profitMarginPct,
    cashInHand,
    bankBalance,
    totalStockValue,
    customerOutstanding,
    supplierOutstanding,
    pendingOrdersCount,
    lowStockProductsCount: lowStockProducts.length,
    outputGst,
    eligibleInputGst,
    netGstLiability,
    dailySalesSeries,
    monthlySalesSeries,
    topSellingProducts,
    topCustomers,
    lowStockProducts,
    recentTransactions,
  };
}
