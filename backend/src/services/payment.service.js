import pool from '../config/db.js';
import { computeEffectiveStatus, roundMoney } from './invoice-calc.service.js';

const fail = (message, statusCode = 409) =>
  Object.assign(new Error(message), { statusCode });

function formatReceiptNumber(seq, dateStr) {
  const year = dateStr ? String(dateStr).slice(0, 4) : String(new Date().getFullYear());
  return `RCP-${year}-${String(seq).padStart(4, '0')}`;
}

/**
 * Single source of truth for invoice paid_amount, balance_amount, and status.
 * ONLY payments with verification_status = 'verified' AND is_reversed = FALSE count!
 */
export async function recalculateInvoiceTotals(client, invoiceId) {
  const invRes = await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [invoiceId]);
  const invoice = invRes.rows[0];
  if (!invoice) throw fail('Invoice not found.', 404);

  const aggRes = await client.query(
    `SELECT COALESCE(SUM(amount), 0) AS verified_paid
     FROM payments
     WHERE invoice_id = $1
       AND verification_status = 'verified'
       AND COALESCE(is_reversed, FALSE) = FALSE`,
    [invoiceId]
  );

  const verifiedPaid = roundMoney(aggRes.rows[0].verified_paid);
  const totalAmount = roundMoney(invoice.total_amount);
  const newBalance = Math.max(0, roundMoney(totalAmount - verifiedPaid));
  const nextStatus = computeEffectiveStatus({
    storedStatus: invoice.status === 'cancelled' ? 'cancelled' : invoice.status === 'draft' ? 'draft' : 'unpaid',
    balanceAmount: newBalance,
    paidAmount: verifiedPaid,
    dueDate: invoice.due_date,
  });

  const updRes = await client.query(
    `UPDATE invoices
     SET paid_amount = $1,
         balance_amount = $2,
         status = $3,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [verifiedPaid, newBalance, nextStatus, invoiceId]
  );
  return updRes.rows[0];
}

export async function recordPayment({
  invoice_id,
  amount,
  payment_method,
  transaction_id,
  payment_date,
  notes,
  proof_url,
  idempotency_key,
  performed_by = null,
  collected_by_role = 'admin',
  source = 'admin',
  operator_id = null,
  job_id = null,
  force_pending = false,
}) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');

    // Idempotency safeguard against duplicate submissions
    if (idempotency_key) {
      const existingKey = await c.query(
        'SELECT * FROM payments WHERE idempotency_key = $1 FOR UPDATE',
        [idempotency_key]
      );
      if (existingKey.rows[0]) {
        const inv = (
          await c.query('SELECT * FROM invoices WHERE id = $1', [existingKey.rows[0].invoice_id])
        ).rows[0];
        await c.query('COMMIT');
        return { payment: existingKey.rows[0], invoice: inv, duplicate: true };
      }
    }

    const invoice = (
      await c.query('SELECT * FROM invoices WHERE id=$1 FOR UPDATE', [invoice_id])
    ).rows[0];
    if (!invoice) throw fail('Invoice not found.', 404);
    if (invoice.status === 'cancelled')
      throw fail('Payments cannot be recorded on a cancelled invoice.');
    if (invoice.status === 'draft')
      throw fail('Finalize the draft invoice before recording a payment.', 400);

    const amt = roundMoney(amount);
    if (amt <= 0) throw fail('Payment amount must be greater than zero.', 400);

    const check = await c.query(
      'SELECT $1::numeric <= $2::numeric AS valid',
      [amt, invoice.balance_amount]
    );
    if (!check.rows[0].valid)
      throw fail('Payment amount cannot exceed the outstanding balance.', 400);

    // Prevent duplicate / over-submitted pending verification payments on the same invoice
    const pendingAgg = await c.query(
      `SELECT COALESCE(SUM(amount), 0) AS pending_amount
       FROM payments
       WHERE invoice_id = $1
         AND verification_status = 'pending_verification'
         AND COALESCE(is_reversed, FALSE) = FALSE`,
      [invoice_id]
    );
    const pendingAmount = roundMoney(pendingAgg.rows[0].pending_amount);
    const remainingCollectible = Math.max(
      0,
      roundMoney(Number(invoice.balance_amount) - pendingAmount)
    );
    if (remainingCollectible <= 0) {
      throw fail(
        'A payment covering the full balance of this invoice is already pending Admin verification.',
        409
      );
    }
    if (amt > remainingCollectible) {
      throw fail(
        `Payment amount cannot exceed the remaining collectible balance (Rs. ${remainingCollectible.toFixed(2)} after Rs. ${pendingAmount.toFixed(2)} pending verification).`,
        400
      );
    }

    // Ensure payment date is on or after the booking/rental requested date
    const reqDateRes = await c.query(
      `SELECT TO_CHAR(COALESCE(b.requested_date, tr.checkout_date::date), 'YYYY-MM-DD') AS requested_date
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       WHERE i.id = $1`,
      [invoice_id]
    );
    const minPaymentDate = reqDateRes.rows[0]?.requested_date || null;
    if (minPaymentDate) {
      const todayIST = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      const payDateStr = payment_date ? String(payment_date).slice(0, 10) : todayIST;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(payDateStr)) {
        throw fail('Enter a valid payment date (YYYY-MM-DD).', 400);
      }
      if (payDateStr < minPaymentDate) {
        throw fail(
          `Payment date (${payDateStr}) must be on or after the requested date (${minPaymentDate}).`,
          400
        );
      }
    }

    // Cash recorded directly by admin/manager is verified on receipt.
    // Operator/farmer submissions remain pending_verification!
    const method = 'cash';
    const verificationStatus = force_pending ? 'pending_verification' : 'verified';
    const resolvedDate = payment_date || new Date().toISOString();

    const p = (
      await c.query(
        `INSERT INTO payments (
           invoice_id, amount, payment_method, transaction_id, payment_date,
           recorded_by, notes, proof_url, verification_status,
           verified_by, verified_at, idempotency_key,
           collected_by_role, source, operator_id, job_id
         )
         VALUES (
           $1, $2, $3, $4, COALESCE($5::timestamp, CURRENT_TIMESTAMP),
           $6::int, $7, $8, $9::varchar,
           CASE WHEN $9::text = 'verified' THEN $6::int ELSE NULL END,
           CASE WHEN $9::text = 'verified' THEN CURRENT_TIMESTAMP ELSE NULL END,
           $10, $11, $12, $13::int, $14::int
         )
         RETURNING *`,
        [
          invoice_id,
          amt,
          method,
          transaction_id || null,
          payment_date || null,
          performed_by,
          notes || null,
          proof_url || null,
          verificationStatus,
          idempotency_key || null,
          collected_by_role || 'admin',
          source || 'admin',
          operator_id ? Number(operator_id) : null,
          job_id ? Number(job_id) : null,
        ]
      )
    ).rows[0];

    const receiptNumber = formatReceiptNumber(p.id, resolvedDate);
    const paymentWithReceipt = (
      await c.query(
        'UPDATE payments SET receipt_number = $1 WHERE id = $2 RETURNING *',
        [receiptNumber, p.id]
      )
    ).rows[0];

    // CRITICAL RULE: Only verified, non-reversed payments adjust invoice balances!
    const updated =
      verificationStatus === 'verified'
        ? await recalculateInvoiceTotals(c, invoice_id)
        : invoice;

    await c.query('COMMIT');

    // Audit log runs after COMMIT so a missing/failed audit table never aborts the financial transaction
    try {
      await pool.query(
        `INSERT INTO invoice_audit_logs (
           invoice_id, action, performed_by, old_total, new_total, details
         ) VALUES ($1, 'payment_recorded', $2, $3, $3, $4::jsonb)`,
        [
          invoice_id,
          performed_by,
          invoice.total_amount,
          JSON.stringify({
            payment_id: paymentWithReceipt.id,
            receipt_number: receiptNumber,
            amount: amt,
            payment_method: method,
            verification_status: verificationStatus,
            new_balance: Number(updated.balance_amount),
            new_status: updated.status,
          }),
        ]
      );
    } catch {
      // Ignore if audit log table migration hasn't run yet
    }

    return { payment: paymentWithReceipt, invoice: updated };
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function getPaymentSummary() {
  const [payAgg, invAgg] = await Promise.all([
    pool.query(
      `SELECT
         COALESCE(SUM(amount) FILTER (WHERE verification_status = 'verified'), 0) AS total_collected,
         COALESCE(SUM(amount) FILTER (WHERE verification_status = 'verified' AND payment_date::date = CURRENT_DATE), 0) AS today_collections,
         COALESCE(SUM(amount) FILTER (WHERE verification_status = 'verified' AND payment_method = 'cash'), 0) AS cash_collections,
         COALESCE(SUM(amount) FILTER (WHERE verification_status = 'verified' AND payment_method = 'upi'), 0) AS upi_collections,
         COALESCE(SUM(amount) FILTER (WHERE verification_status = 'pending_verification'), 0) AS pending_verification_amount,
         COUNT(*) FILTER (WHERE verification_status = 'pending_verification')::int AS pending_verifications
       FROM payments
       WHERE COALESCE(is_reversed, FALSE) = FALSE`
    ),
    pool.query(
      `SELECT
         COALESCE(SUM(balance_amount) FILTER (WHERE status IN ('unpaid', 'partial', 'overdue')), 0) AS pending_amount,
         COUNT(*) FILTER (WHERE status = 'partial' AND balance_amount > 0)::int AS partially_paid_invoices
       FROM invoices`
    ),
  ]);

  return {
    total_collected: roundMoney(payAgg.rows[0].total_collected),
    today_collections: roundMoney(payAgg.rows[0].today_collections),
    cash_collections: roundMoney(payAgg.rows[0].cash_collections),
    upi_collections: roundMoney(payAgg.rows[0].upi_collections),
    pending_verification_amount: roundMoney(payAgg.rows[0].pending_verification_amount),
    pending_verifications: Number(payAgg.rows[0].pending_verifications || 0),
    pending_amount: roundMoney(invAgg.rows[0].pending_amount),
    partially_paid_invoices: Number(invAgg.rows[0].partially_paid_invoices || 0),
  };
}

export async function listPayments(filters = {}) {
  const {
    invoice_id,
    farmer_id,
    payment_method,
    payment_date,
    verification_status,
    village_id,
    search,
  } = filters;
  const searchPattern = search && String(search).trim() ? `%${String(search).trim()}%` : null;

  const r = await pool.query(
    `SELECT p.*,
            i.invoice_number,
            i.booking_id,
            i.tool_rental_id,
            f.id AS farmer_id,
            u.name AS farmer_name,
            u.phone AS farmer_phone,
            COALESCE(be.name, tre.name) AS equipment_name,
            COALESCE(b.equipment_type, tre.equipment_type) AS equipment_type,
            b.area_acres AS planned_area_acres,
            w.actual_area_acres,
            w.actual_hours,
            ili.quantity AS charged_quantity,
            ili.unit AS charged_unit,
            ili.unit_rate AS charged_unit_rate,
            ili.amount AS charged_subtotal,
            COALESCE(bv.name, fv.name) AS village_name,
            COALESCE(bv.id, fv.id) AS village_id,
            rec.name AS recorded_by_name,
            ver.name AS verified_by_name,
            rej.name AS rejected_by_name,
            rev.name AS reversed_by_name,
            opu.name AS operator_name
     FROM payments p
     JOIN invoices i ON i.id = p.invoice_id
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN work_logs w ON w.booking_id = b.id
     LEFT JOIN LATERAL (
       SELECT quantity, unit, unit_rate, amount
       FROM invoice_line_items
       WHERE invoice_id = i.id AND unit IN ('acre', 'hour', 'day')
       ORDER BY id ASC
       LIMIT 1
     ) ili ON TRUE
     LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
     LEFT JOIN equipment be ON be.id = ba.equipment_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     LEFT JOIN equipment tre ON tre.id = tr.equipment_id
     LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     LEFT JOIN users u ON u.id = f.user_id
     LEFT JOIN villages bv ON bv.id = b.village_id
     LEFT JOIN villages fv ON fv.id = f.village_id
     LEFT JOIN operators op ON op.id = p.operator_id
     LEFT JOIN users opu ON opu.id = op.user_id
     LEFT JOIN users rec ON rec.id = p.recorded_by
     LEFT JOIN users ver ON ver.id = p.verified_by
     LEFT JOIN users rej ON rej.id = p.rejected_by
     LEFT JOIN users rev ON rev.id = p.reversed_by
     WHERE ($1::int IS NULL OR p.invoice_id = $1)
       AND ($2::int IS NULL OR f.id = $2)
       AND ($3::text IS NULL OR p.payment_method = $3)
       AND ($4::date IS NULL OR p.payment_date::date = $4::date)
       AND ($5::text IS NULL OR p.verification_status = $5)
       AND ($6::int IS NULL OR COALESCE(bv.id, fv.id) = $6)
       AND (
         $7::text IS NULL OR
         COALESCE(u.name, '') ILIKE $7 OR
         COALESCE(p.receipt_number, 'RCP-' || p.id::text) ILIKE $7 OR
         COALESCE(i.invoice_number, 'INV-' || i.id::text) ILIKE $7 OR
         COALESCE(p.transaction_id, '') ILIKE $7
       )
     ORDER BY p.payment_date DESC, p.id DESC`,
    [
      invoice_id ? Number(invoice_id) : null,
      farmer_id ? Number(farmer_id) : null,
      payment_method || null,
      payment_date || null,
      verification_status || null,
      village_id ? Number(village_id) : null,
      searchPattern,
    ]
  );
  return r.rows;
}

export async function getPaymentById(id) {
  const r = await pool.query(
    `SELECT p.*,
            i.invoice_number,
            i.total_amount AS invoice_total,
            i.paid_amount AS invoice_paid,
            i.balance_amount AS invoice_balance,
            i.status AS invoice_status,
            f.id AS farmer_id,
            u.name AS farmer_name,
            u.phone AS farmer_phone,
            COALESCE(be.name, tre.name) AS equipment_name,
            COALESCE(b.equipment_type, tre.equipment_type) AS equipment_type,
            b.area_acres AS planned_area_acres,
            w.actual_area_acres,
            w.actual_hours,
            ili.quantity AS charged_quantity,
            ili.unit AS charged_unit,
            ili.unit_rate AS charged_unit_rate,
            ili.amount AS charged_subtotal,
            COALESCE(bv.name, fv.name) AS village_name,
            rec.name AS recorded_by_name,
            ver.name AS verified_by_name,
            rej.name AS rejected_by_name,
            rev.name AS reversed_by_name,
            opu.name AS operator_name
     FROM payments p
     JOIN invoices i ON i.id = p.invoice_id
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN work_logs w ON w.booking_id = b.id
     LEFT JOIN LATERAL (
       SELECT quantity, unit, unit_rate, amount
       FROM invoice_line_items
       WHERE invoice_id = i.id AND unit IN ('acre', 'hour', 'day')
       ORDER BY id ASC
       LIMIT 1
     ) ili ON TRUE
     LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
     LEFT JOIN equipment be ON be.id = ba.equipment_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     LEFT JOIN equipment tre ON tre.id = tr.equipment_id
     LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     LEFT JOIN users u ON u.id = f.user_id
     LEFT JOIN villages bv ON bv.id = b.village_id
     LEFT JOIN villages fv ON fv.id = f.village_id
     LEFT JOIN operators op ON op.id = p.operator_id
     LEFT JOIN users opu ON opu.id = op.user_id
     LEFT JOIN users rec ON rec.id = p.recorded_by
     LEFT JOIN users ver ON ver.id = p.verified_by
     LEFT JOIN users rej ON rej.id = p.rejected_by
     LEFT JOIN users rev ON rev.id = p.reversed_by
     WHERE p.id = $1`,
    [id]
  );
  return r.rows[0] || null;
}

export async function verifyPayment(id, userId, notes = null) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const payment = (
      await c.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [id])
    ).rows[0];
    if (!payment || payment.is_reversed || payment.verification_status !== 'pending_verification') {
      throw fail('Pending payment not found or already processed.', 409);
    }
    if (payment.source !== 'admin' && Number(payment.recorded_by) === Number(userId)) {
      throw fail('Submitters cannot verify their own payment collection.', 403);
    }

    const invoice = (
      await c.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [payment.invoice_id])
    ).rows[0];
    if (!invoice) throw fail('Related invoice not found.', 404);
    if (Number(payment.amount) > Number(invoice.balance_amount)) {
      throw fail(
        `Cannot verify: payment (₹${payment.amount}) exceeds current outstanding balance (₹${invoice.balance_amount}).`,
        409
      );
    }

    await c.query(
      `UPDATE payments
       SET verification_status = 'verified',
           verified_by = $1,
           verified_at = CURRENT_TIMESTAMP,
           notes = COALESCE($2, notes),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [userId || null, notes, id]
    );

    const updatedInvoice = await recalculateInvoiceTotals(c, invoice.id);
    await c.query('COMMIT');

    try {
      await pool.query(
        `INSERT INTO invoice_audit_logs (
           invoice_id, action, performed_by, old_total, new_total, details
         ) VALUES ($1, 'payment_verified', $2, $3, $3, $4::jsonb)`,
        [
          invoice.id,
          userId,
          invoice.total_amount,
          JSON.stringify({
            payment_id: payment.id,
            amount: Number(payment.amount),
            new_balance: Number(updatedInvoice.balance_amount),
            new_status: updatedInvoice.status,
          }),
        ]
      );
    } catch {
      // ignore if audit table missing
    }

    return getPaymentById(id);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function rejectPayment(id, { reason }, userId) {
  if (!reason || String(reason).trim().length < 5) {
    throw fail('A clear rejection reason (minimum 5 characters) is required.', 400);
  }
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const payment = (
      await c.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [id])
    ).rows[0];
    if (!payment || payment.is_reversed || payment.verification_status !== 'pending_verification') {
      throw fail('Pending payment not found or already processed.', 409);
    }

    // Invoice balance MUST NOT change when rejecting a pending payment
    await c.query(
      `UPDATE payments
       SET verification_status = 'rejected',
           rejection_reason = $1,
           rejected_by = $2,
           rejected_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [String(reason).trim(), userId || null, id]
    );

    await c.query('COMMIT');
    return getPaymentById(id);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

/**
 * Operator / Farmer scoped submission — ALWAYS forces pending_verification!
 */
export async function submitPaymentCollection({
  invoice_id,
  amount,
  payment_method,
  transaction_id,
  payment_date,
  notes,
  proof_url,
  idempotency_key,
  job_id = null,
  user,
}) {
  const role = String(user?.role || '').toLowerCase();
  if (!['operator', 'farmer'].includes(role)) {
    throw fail('Use the standard admin payment endpoint for staff entries.', 400);
  }

  let operatorId = null;
  if (role === 'operator') {
    const op = (await pool.query('SELECT id FROM operators WHERE user_id = $1', [user.id])).rows[0];
    if (!op) throw fail('Operator profile not found for this user.', 403);
    operatorId = op.id;

    // Verify operator is assigned to the booking linked to this invoice
    const link = (
      await pool.query(
        `SELECT i.id, wl.id AS work_log_id
         FROM invoices i
         JOIN bookings b ON b.id = i.booking_id
         JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
         LEFT JOIN work_logs wl ON wl.booking_id = b.id
         WHERE i.id = $1 AND ba.operator_id = $2
         LIMIT 1`,
        [invoice_id, operatorId]
      )
    ).rows[0];
    if (!link) {
      throw fail('You can only submit payment collections for your own assigned jobs.', 403);
    }
    if (!job_id && link.work_log_id) job_id = link.work_log_id;
  } else if (role === 'farmer') {
    const fm = (await pool.query('SELECT id FROM farmers WHERE user_id = $1', [user.id])).rows[0];
    if (!fm) throw fail('Farmer profile not found for this user.', 403);

    const link = (
      await pool.query(
        `SELECT i.id
         FROM invoices i
         LEFT JOIN bookings b ON b.id = i.booking_id
         LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
         WHERE i.id = $1 AND COALESCE(b.farmer_id, tr.farmer_id) = $2
         LIMIT 1`,
        [invoice_id, fm.id]
      )
    ).rows[0];
    if (!link) {
      throw fail('You can only submit payments for your own invoices.', 403);
    }
  }

  return recordPayment({
    invoice_id,
    amount,
    payment_method,
    transaction_id,
    payment_date,
    notes,
    proof_url,
    idempotency_key,
    performed_by: user.id,
    collected_by_role: role,
    source: role,
    operator_id: operatorId,
    job_id,
    force_pending: true,
  });
}

export async function listMySubmissions(user) {
  const role = String(user?.role || '').toLowerCase();
  if (role === 'operator') {
    const op = (await pool.query('SELECT id FROM operators WHERE user_id = $1', [user.id])).rows[0];
    if (!op) return [];
    const r = await pool.query(
      `SELECT p.*, i.invoice_number, i.total_amount AS invoice_total,
              i.balance_amount AS invoice_balance, u.name AS farmer_name
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN farmers f ON f.id = b.farmer_id
       LEFT JOIN users u ON u.id = f.user_id
       WHERE p.operator_id = $1 OR p.recorded_by = $2
       ORDER BY p.payment_date DESC, p.id DESC`,
      [op.id, user.id]
    );
    return r.rows;
  }
  if (role === 'farmer') {
    const fm = (await pool.query('SELECT id FROM farmers WHERE user_id = $1', [user.id])).rows[0];
    if (!fm) return [];
    return listPayments({ farmer_id: fm.id });
  }
  return [];
}

export async function updatePaymentNotes(id, notes) {
  const r = await pool.query(
    `UPDATE payments
     SET notes = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING *`,
    [notes || '', id]
  );
  if (!r.rows[0]) throw fail('Payment not found.', 404);
  return getPaymentById(id);
}

export async function reversePayment(id, { reason }, userId) {
  if (!reason || String(reason).trim().length < 5) {
    throw fail('A clear reversal reason (minimum 5 characters) is required.', 400);
  }
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const payment = (
      await c.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [id])
    ).rows[0];
    if (!payment) throw fail('Payment not found.', 404);
    if (payment.is_reversed || payment.verification_status === 'reversed') {
      throw fail('This payment has already been reversed.');
    }
    if (payment.verification_status !== 'verified') {
      throw fail('Only verified payments can be reversed. Use Reject for pending submissions.', 400);
    }

    const invoice = (
      await c.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [payment.invoice_id])
    ).rows[0];
    if (!invoice) throw fail('Related invoice not found.', 404);

    await c.query(
      `UPDATE payments
       SET is_reversed = TRUE,
           verification_status = 'reversed',
           reversal_reason = $1,
           reversed_by = $2,
           reversed_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [String(reason).trim(), userId || null, id]
    );

    const updatedInv = await recalculateInvoiceTotals(c, invoice.id);
    const newBalance = Number(updatedInv.balance_amount);
    const nextStatus = updatedInv.status;

    await c.query('COMMIT');

    try {
      await pool.query(
        `INSERT INTO invoice_audit_logs (
           invoice_id, action, performed_by, reason, old_total, new_total, details
         ) VALUES ($1, 'adjusted', $2, $3, $4, $4, $5::jsonb)`,
        [
          invoice.id,
          userId,
          `Payment ${payment.receipt_number || `#${payment.id}`} reversed: ${String(reason).trim()}`,
          invoice.total_amount,
          JSON.stringify({
            reversed_payment_id: payment.id,
            reversed_amount: Number(payment.amount),
            new_balance: newBalance,
            new_status: nextStatus,
          }),
        ]
      );
    } catch {
      // Ignore if audit log table migration hasn't run yet
    }

    return await getPaymentById(id);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function getFarmerDuesSummary() {
  const r = await pool.query(
    `SELECT f.id AS farmer_id,
            u.name AS farmer_name,
            u.phone,
            COALESCE(v.name, '—') AS village_name,
            COUNT(i.id)::int AS invoice_count,
            COALESCE(SUM(i.total_amount), 0) AS total_invoiced,
            COALESCE(SUM(i.paid_amount), 0) AS total_paid,
            COALESCE(SUM(i.balance_amount), 0) AS outstanding_amount,
            MIN(i.invoice_date) FILTER (WHERE i.balance_amount > 0) AS oldest_pending_invoice,
            MIN(i.due_date) FILTER (WHERE i.balance_amount > 0) AS earliest_due_date,
            COUNT(i.id) FILTER (WHERE i.balance_amount > 0)::int AS unpaid_invoices
     FROM farmers f
     JOIN users u ON u.id = f.user_id
     LEFT JOIN villages v ON v.id = f.village_id
     JOIN (
       SELECT b.farmer_id, i.*
       FROM invoices i
       JOIN bookings b ON b.id = i.booking_id
       WHERE i.status <> 'cancelled' AND i.status <> 'draft'
       UNION ALL
       SELECT tr.farmer_id, i.*
       FROM invoices i
       JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       WHERE i.status <> 'cancelled' AND i.status <> 'draft'
     ) i ON i.farmer_id = f.id
     GROUP BY f.id, u.name, u.phone, v.name
     HAVING COALESCE(SUM(i.balance_amount), 0) > 0
     ORDER BY outstanding_amount DESC`
  );

  return r.rows.map((row) => {
    const status = computeEffectiveStatus({
      storedStatus: 'unpaid',
      balanceAmount: row.outstanding_amount,
      paidAmount: row.total_paid,
      dueDate: row.earliest_due_date,
    });
    return { ...row, payment_status: status };
  });
}

export async function paymentHistory(invoiceId) {
  const r = await pool.query(
    `SELECT p.*, u.name AS recorded_by_name
     FROM payments p
     LEFT JOIN users u ON u.id = p.recorded_by
     WHERE p.invoice_id=$1
     ORDER BY p.payment_date DESC, p.id DESC`,
    [invoiceId]
  );
  return r.rows;
}

export async function farmerPaymentHistory(farmerId) {
  return listPayments({ farmer_id: Number(farmerId) });
}

export async function logReminder({
  invoice_id,
  farmer_id,
  channel = 'copy_share',
  delivery_status = 'copied',
  message_text = '',
  sent_by = null,
}) {
  const r = await pool.query(
    `INSERT INTO payment_reminders (invoice_id, farmer_id, channel, delivery_status, message_text, sent_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [invoice_id, farmer_id, channel, delivery_status, message_text, sent_by]
  );
  return r.rows[0];
}

export async function listReminderHistory() {
  try {
    const r = await pool.query(
      `SELECT pr.*,
              u.name AS farmer_name,
              i.invoice_number,
              s.name AS sent_by_name
       FROM payment_reminders pr
       JOIN farmers f ON f.id = pr.farmer_id
       JOIN users u ON u.id = f.user_id
       JOIN invoices i ON i.id = pr.invoice_id
       LEFT JOIN users s ON s.id = pr.sent_by
       ORDER BY pr.created_at DESC
       LIMIT 100`
    );
    return r.rows;
  } catch {
    return [];
  }
}

export async function createWage({
  booking_id,
  amount,
  status = 'pending',
  payment_date,
}) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const row = (
      await c.query(
        `SELECT ba.operator_id, w.actual_hours
         FROM booking_assignments ba
         JOIN work_logs w ON w.booking_id = ba.booking_id
         WHERE ba.booking_id = $1
           AND w.completed_at IS NOT NULL
         FOR UPDATE OF ba, w`,
        [booking_id]
      )
    ).rows[0];
    if (!row)
      throw fail('A completed work log with an assigned operator is required.', 400);
    const existing = await c.query(
      'SELECT id FROM operator_payments WHERE booking_id=$1 FOR UPDATE',
      [booking_id]
    );
    if (existing.rows[0])
      throw fail('A wage record already exists for this completed work.');
    const wage = (
      await c.query(
        `INSERT INTO operator_payments (
           operator_id,
           booking_id,
           hours_worked,
           amount,
           payment_date,
           status
         )
         VALUES ($1, $2, $3, $4, COALESCE($5, CURRENT_DATE), $6)
         RETURNING *`,
        [
          row.operator_id,
          booking_id,
          row.actual_hours ?? 0,
          amount,
          payment_date || null,
          status,
        ]
      )
    ).rows[0];
    await c.query('COMMIT');
    return wage;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function listWages({ status, operator_id }) {
  const r = await pool.query(
    `SELECT op.*,
            u.name AS operator_name,
            b.id AS booking_reference
     FROM operator_payments op
     JOIN operators o ON o.id = op.operator_id
     JOIN users u ON u.id = o.user_id
     LEFT JOIN bookings b ON b.id = op.booking_id
     WHERE ($1::text IS NULL OR op.status = $1)
       AND ($2::int IS NULL OR op.operator_id = $2)
     ORDER BY op.payment_date DESC, op.id DESC`,
    [status || null, operator_id || null]
  );
  return r.rows;
}

export async function payWage(id, payment_date) {
  const r = await pool.query(
    "UPDATE operator_payments SET status='paid',payment_date=COALESCE($1,CURRENT_DATE) WHERE id=$2 AND status='pending' RETURNING *",
    [payment_date || null, id]
  );
  return r.rows[0] || null;
}

export async function createSubsidy({
  equipment_id,
  purchase_amount,
  subsidy_percentage = 40,
  claimed_amount,
  application_reference,
  approved_amount,
  amount_received,
  status = 'submitted',
  claim_date,
}) {
  const r = await pool.query(
    `INSERT INTO subsidy_claims (
       equipment_id,
       purchase_amount,
       subsidy_percentage,
       claimed_amount,
       application_reference,
       approved_amount,
       amount_received,
       status,
       claim_date
     )
     VALUES (
       $1,
       $2,
       $3,
       COALESCE($4::numeric, ROUND($2::numeric * $3::numeric / 100, 2)),
       $5,
       COALESCE($6::numeric, 0),
       COALESCE($7::numeric, 0),
       $8,
       COALESCE($9, CURRENT_DATE)
     )
     RETURNING *`,
    [
      equipment_id,
      purchase_amount,
      subsidy_percentage,
      claimed_amount !== undefined && claimed_amount !== '' ? claimed_amount : null,
      application_reference || null,
      approved_amount !== undefined && approved_amount !== '' ? approved_amount : null,
      amount_received !== undefined && amount_received !== '' ? amount_received : null,
      status,
      claim_date || null,
    ]
  );
  return r.rows[0];
}

export async function listSubsidies({ status }) {
  const r = await pool.query(
    `SELECT s.*, e.name AS equipment_name
     FROM subsidy_claims s
     JOIN equipment e ON e.id = s.equipment_id
     WHERE ($1::text IS NULL OR s.status = $1)
     ORDER BY s.claim_date DESC, s.id DESC`,
    [status || null]
  );
  return r.rows;
}

export async function updateSubsidy(
  id,
  { status, claimed_amount, claim_date, application_reference, approved_amount, amount_received }
) {
  const r = await pool.query(
    `UPDATE subsidy_claims
     SET status = COALESCE($1, status),
         claimed_amount = COALESCE($2, claimed_amount),
         claim_date = COALESCE($3, claim_date),
         application_reference = COALESCE($4, application_reference),
         approved_amount = COALESCE($5, approved_amount),
         amount_received = COALESCE($6, amount_received)
     WHERE id = $7
     RETURNING *`,
    [
      status ?? null,
      claimed_amount !== undefined && claimed_amount !== '' ? claimed_amount : null,
      claim_date ?? null,
      application_reference !== undefined ? (application_reference || null) : null,
      approved_amount !== undefined && approved_amount !== '' ? approved_amount : null,
      amount_received !== undefined && amount_received !== '' ? amount_received : null,
      id,
    ]
  );
  return r.rows[0] || null;
}

export async function listEmis({ status, equipment_id } = {}) {
  const r = await pool.query(
    `SELECT em.*, e.name AS equipment_name
     FROM tractor_emis em
     JOIN equipment e ON e.id = em.equipment_id
     WHERE ($1::text IS NULL OR em.status = $1)
       AND ($2::int IS NULL OR em.equipment_id = $2)
     ORDER BY em.due_date ASC, em.id DESC`,
    [status || null, equipment_id || null]
  );
  return r.rows;
}

export async function createEmi({
  equipment_id,
  lender_name,
  loan_reference,
  original_loan_amount,
  total_installments,
  emi_amount,
  principal_amount,
  interest_amount,
  due_date,
}) {
  const r = await pool.query(
    `INSERT INTO tractor_emis (
       equipment_id, lender_name, loan_reference, original_loan_amount,
       total_installments, emi_amount, principal_amount, interest_amount,
       due_date, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')
     RETURNING *`,
    [
      equipment_id,
      lender_name || null,
      loan_reference || null,
      original_loan_amount !== undefined && original_loan_amount !== '' ? original_loan_amount : null,
      total_installments !== undefined && total_installments !== '' ? Number(total_installments) : null,
      emi_amount,
      principal_amount !== undefined && principal_amount !== '' ? principal_amount : null,
      interest_amount !== undefined && interest_amount !== '' ? interest_amount : null,
      due_date,
    ]
  );
  return r.rows[0];
}

export async function payEmi(id, paid_date) {
  const r = await pool.query(
    `UPDATE tractor_emis
     SET status = 'paid', paid_date = COALESCE($1, CURRENT_DATE)
     WHERE id = $2 AND status = 'pending'
     RETURNING *`,
    [paid_date || null, id]
  );
  return r.rows[0] || null;
}
