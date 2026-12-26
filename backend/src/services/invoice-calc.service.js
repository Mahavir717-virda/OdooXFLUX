/**
 * Pure monetary & invoice status calculation helpers.
 * All values are rounded safely to 2 decimal places (INR paise precision).
 */

export function roundMoney(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function isOverdueDate(dueDate, now = new Date()) {
  if (!dueDate) return false;
  const dueStr = String(dueDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueStr)) return false;
  const todayStr = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  return dueStr < todayStr;
}

export function computeEffectiveStatus({
  storedStatus,
  balanceAmount,
  paidAmount,
  dueDate,
  now = new Date(),
}) {
  const normalized = String(storedStatus || 'unpaid').toLowerCase();
  if (normalized === 'cancelled') return 'cancelled';
  if (normalized === 'draft') return 'draft';

  const balance = roundMoney(balanceAmount);
  const paid = roundMoney(paidAmount);

  if (balance <= 0) return 'paid';
  if (isOverdueDate(dueDate, now)) return 'overdue';
  if (paid > 0) return 'partial';
  return 'unpaid';
}

/**
 * Farming machine hire is GST-exempt: taxAmount is strictly 0.
 */
export function calculateInvoiceTotals({
  subtotal = 0,
  additionalCharges = 0,
  deductions = 0,
  paidAmount = 0,
}) {
  const safeSubtotal = Math.max(0, roundMoney(subtotal));
  const safeAdditional = Math.max(0, roundMoney(additionalCharges));
  const safeDeductions = Math.max(0, roundMoney(deductions));
  const taxAmount = 0;

  const totalAmount = Math.max(
    0,
    roundMoney(safeSubtotal + safeAdditional - safeDeductions + taxAmount)
  );
  const safePaid = Math.min(totalAmount, Math.max(0, roundMoney(paidAmount)));
  const balanceAmount = roundMoney(totalAmount - safePaid);

  return {
    subtotal_amount: safeSubtotal,
    additional_charges: safeAdditional,
    deductions_amount: safeDeductions,
    tax_amount: taxAmount,
    total_amount: totalAmount,
    paid_amount: safePaid,
    balance_amount: balanceAmount,
  };
}

export function addDaysToDate(days, baseDate = new Date()) {
  const safeDays = Math.max(0, Number(days) || 0);
  const d = new Date(baseDate.getTime());
  d.setDate(d.getDate() + safeDays);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

export function formatInvoiceNumber(seq, year = new Date().getFullYear()) {
  return `INV-${year}-${String(seq).padStart(4, '0')}`;
}
