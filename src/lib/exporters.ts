import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { Business, PurchaseInvoice, Quotation, SalesInvoice } from '../shared/types.ts';

function fmtPdfCurrency(val: number): string {
  return `INR ${(Number(val) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function exportSalesInvoicePdf(invoice: SalesInvoice, business: Business) {
  const doc = new jsPDF();
  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(business.legalName || business.name, 14, 15);
  doc.setFontSize(9);
  doc.text(`GSTIN: ${business.gstin || 'N/A'} | State: ${business.stateName} (${business.stateCode})`, 14, 22);
  doc.text(`${business.address}, ${business.city} | Phone: ${business.phone}`, 14, 28);

  doc.setFontSize(14);
  doc.text('TAX INVOICE', 196, 16, { align: 'right' });
  doc.setFontSize(10);
  doc.text(invoice.invoiceNumber, 196, 23, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text('Billed To:', 14, 44);
  doc.setFontSize(11);
  doc.text(invoice.customerName, 14, 50);
  doc.setFontSize(9);
  doc.text(`GSTIN: ${invoice.customerGstin || 'Unregistered'} | State Code: ${invoice.customerStateCode}`, 14, 56);

  doc.text(`Invoice Date: ${invoice.invoiceDate}`, 196, 44, { align: 'right' });
  doc.text(`Due Date: ${invoice.dueDate}`, 196, 50, { align: 'right' });
  doc.text(`Supply: ${invoice.supplyType === 'intra_state' ? 'Intra-State (CGST+SGST)' : 'Inter-State (IGST)'}`, 196, 56, { align: 'right' });

  autoTable(doc, {
    startY: 64,
    head: [['Item', 'HSN/SAC', 'Qty', 'Rate', 'Disc%', 'Taxable', 'GST', 'Total']],
    body: invoice.items.map((it) => [
      it.name,
      it.hsnSacCode || '-',
      `${it.quantity} ${it.unit}`,
      it.unitPrice.toFixed(2),
      `${it.discountPct}%`,
      it.taxableAmount.toFixed(2),
      `${it.gstAmount.toFixed(2)} (${it.gstRate}%)`,
      it.lineGrandTotal.toFixed(2),
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [15, 41, 74] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 140;
  let y = finalY + 10;

  doc.setFontSize(9.5);
  doc.text(`Subtotal (Taxable): ${fmtPdfCurrency(invoice.subtotal)}`, 196, y, { align: 'right' });
  y += 6;
  if (invoice.supplyType === 'intra_state') {
    doc.text(`CGST: ${fmtPdfCurrency(invoice.totalCgst)}  |  SGST: ${fmtPdfCurrency(invoice.totalSgst)}`, 196, y, { align: 'right' });
  } else {
    doc.text(`IGST: ${fmtPdfCurrency(invoice.totalIgst)}`, 196, y, { align: 'right' });
  }
  y += 6;
  if (invoice.transportCharges > 0 || invoice.additionalCharges > 0) {
    doc.text(`Transport & Charges: ${fmtPdfCurrency(invoice.transportCharges + invoice.additionalCharges)}`, 196, y, { align: 'right' });
    y += 6;
  }
  doc.setFontSize(11);
  doc.text(`Grand Total: ${fmtPdfCurrency(invoice.grandTotal)}`, 196, y, { align: 'right' });
  y += 6;
  doc.setFontSize(9.5);
  doc.text(`Paid: ${fmtPdfCurrency(invoice.amountPaid)}  |  Balance Due: ${fmtPdfCurrency(invoice.amountDue)}`, 196, y, { align: 'right' });

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export function exportQuotationPdf(qtn: Quotation, business: Business) {
  const doc = new jsPDF();
  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(business.legalName || business.name, 14, 14);
  doc.setFontSize(9);
  doc.text(`GSTIN: ${business.gstin || 'N/A'} | ${business.city}, ${business.stateName}`, 14, 21);
  doc.setFontSize(13);
  doc.text(`QUOTATION ${qtn.quotationNumber}`, 196, 16, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(`Prepared For: ${qtn.customerName}`, 14, 42);
  doc.text(`Date: ${qtn.quotationDate}  |  Valid Until: ${qtn.validUntil}`, 196, 42, { align: 'right' });

  autoTable(doc, {
    startY: 50,
    head: [['Item', 'HSN/SAC', 'Qty', 'Rate', 'Disc%', 'Taxable', 'GST', 'Total']],
    body: qtn.items.map((it) => [
      it.name,
      it.hsnSacCode || '-',
      `${it.quantity} ${it.unit}`,
      it.unitPrice.toFixed(2),
      `${it.discountPct}%`,
      it.taxableAmount.toFixed(2),
      `${it.gstAmount.toFixed(2)} (${it.gstRate}%)`,
      it.lineGrandTotal.toFixed(2),
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [15, 41, 74] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 130;
  doc.setFontSize(11);
  doc.text(`Quotation Total: ${fmtPdfCurrency(qtn.grandTotal)}`, 196, finalY + 12, { align: 'right' });
  doc.save(`${qtn.quotationNumber}.pdf`);
}

export function exportPurchasePdf(pur: PurchaseInvoice, business: Business) {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text(`Purchase Voucher: ${pur.purchaseNumber}`, 14, 18);
  doc.setFontSize(10);
  doc.text(`Buyer: ${business.name} (${business.gstin})`, 14, 26);
  doc.text(`Supplier: ${pur.supplierName} (${pur.supplierGstin || 'Unregistered'})`, 14, 32);
  doc.text(`Supplier Bill: ${pur.supplierInvoiceNumber} | Date: ${pur.purchaseDate}`, 14, 38);

  autoTable(doc, {
    startY: 46,
    head: [['Item', 'Qty', 'Rate', 'Taxable', 'GST', 'Total']],
    body: pur.items.map((it) => [
      it.name,
      `${it.quantity} ${it.unit}`,
      it.unitPrice.toFixed(2),
      it.taxableAmount.toFixed(2),
      it.gstAmount.toFixed(2),
      it.lineGrandTotal.toFixed(2),
    ]),
    headStyles: { fillColor: [15, 41, 74] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120;
  doc.text(`Grand Total: ${fmtPdfCurrency(pur.grandTotal)} | Payable: ${fmtPdfCurrency(pur.amountPayable)}`, 14, finalY + 12);
  doc.save(`${pur.purchaseNumber}.pdf`);
}

export function exportTableToPdf(params: {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: (string | number)[][];
  filename: string;
}) {
  const doc = new jsPDF({ orientation: params.columns.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(15);
  doc.text(params.title, 14, 16);
  if (params.subtitle) {
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(params.subtitle, 14, 23);
  }
  autoTable(doc, {
    startY: params.subtitle ? 29 : 24,
    head: [params.columns],
    body: params.rows.map((r) => r.map((c) => String(c))),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [15, 41, 74] },
  });
  doc.save(`${params.filename}.pdf`);
}

export function exportToExcel(params: {
  sheetName: string;
  rows: Record<string, string | number | boolean | null | undefined>[];
  filename: string;
}) {
  const worksheet = XLSX.utils.json_to_sheet(params.rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, params.sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${params.filename}.xlsx`);
}
