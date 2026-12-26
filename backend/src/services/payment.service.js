import pool from '../config/db.js';
import { computeEffectiveStatus, roundMoney } from './invoice-calc.service.js';

const fail = (message, statusCode = 409) =>
  Object.assign(new Error(message), { statusCode });

function formatReceiptNumber(seq, dateStr) {
  const year = dateStr ? String(dateStr).slice(0, 4) : String(new Date().getFullYear());
  return `RCP-${year}-${String(seq).padStart(4, '0')}`;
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

    const method = String(payment_method || '').toLowerCase();
    if (method === 'upi' && transaction_id) {
      const duplicate = await c.query(
        `SELECT id FROM payments
         WHERE transaction_id = $1 AND COALESCE(is_reversed, FALSE) = FALSE
         FOR UPDATE`,
        [transaction_id]
      );
      if (duplicate.rows[0])
        throw fail('An active payment with this UPI transaction reference already exists.');
    }

    const amt = roundMoney(amount);
    if (amt <= 0) throw fail('Payment amount must be greater than zero.', 400);

    const check = await c.query(
      'SELECT $1::numeric <= $2::numeric AS valid',
      [amt, invoice.balance_amount]
    );
    if (!check.rows[0].valid)
      throw fail('Payment amount cannot exceed the outstanding balance.', 400);

    // Cash is verified on receipt; UPI remains pending_verification until manually verified.
    const verificationStatus = method === 'upi' ? 'pending_verification' : 'verified';
    const resolvedDate = payment_date || new Date().toISOString();

    const p = (
      await c.query(
        `INSERT INTO payments (
           invoice_id, amount, payment_method, transaction_id, payment_date,
           recorded_by, notes, proof_url, verification_status,
           verified_by, verified_at, idempotency_key
         )
         VALUES (
           $1, $2, $3, $4, COALESCE($5::timestamp, CURRENT_TIMESTAMP),
           $6::int, $7, $8, $9::varchar,
           CASE WHEN $9::text = 'verified' THEN $6::int ELSE NULL END,
           CASE WHEN $9::text = 'verified' THEN CURRENT_TIMESTAMP ELSE NULL END,
           $10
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

    const updated = (
      await c.query(
        `UPDATE invoices
         SET paid_amount = ROUND(paid_amount + $1::numeric, 2),
             balance_amount = ROUND(balance_amount - $1::numeric, 2),
             status = CASE
               WHEN balance_amount - $1::numeric <= 0 THEN 'paid'
               WHEN due_date IS NOT NULL AND due_date < CURRENT_DATE THEN 'overdue'
               WHEN paid_amount + $1::numeric > 0 THEN 'partial'
               ELSE 'unpaid'
             END,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING *`,
        [amt, invoice_id]
      )
    ).rows[0];

    try {
      await c.query(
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

    await c.query('COMMIT');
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
         COALESCE(SUM(amount), 0) AS total_collected,
         COALESCE(SUM(amount) FILTER (WHERE payment_date::date = CURRENT_DATE), 0) AS today_collections,
         COALESCE(SUM(amount) FILTER (WHERE payment_method = 'cash'), 0) AS cash_collections,
         COALESCE(SUM(amount) FILTER (WHERE payment_method = 'upi'), 0) AS upi_collections,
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
            COALESCE(bv.name, fv.name) AS village_name,
            COALESCE(bv.id, fv.id) AS village_id,
            rec.name AS recorded_by_name,
            ver.name AS verified_by_name,
            rev.name AS reversed_by_name
     FROM payments p
     JOIN invoices i ON i.id = p.invoice_id
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     LEFT JOIN users u ON u.id = f.user_id
     LEFT JOIN villages bv ON bv.id = b.village_id
     LEFT JOIN villages fv ON fv.id = f.village_id
     LEFT JOIN users rec ON rec.id = p.recorded_by
     LEFT JOIN users ver ON ver.id = p.verified_by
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
            COALESCE(bv.name, fv.name) AS village_name,
            rec.name AS recorded_by_name,
            ver.name AS verified_by_name,
            rev.name AS reversed_by_name
     FROM payments p
     JOIN invoices i ON i.id = p.invoice_id
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     LEFT JOIN users u ON u.id = f.user_id
     LEFT JOIN villages bv ON bv.id = b.village_id
     LEFT JOIN villages fv ON fv.id = f.village_id
     LEFT JOIN users rec ON rec.id = p.recorded_by
     LEFT JOIN users ver ON ver.id = p.verified_by
     LEFT JOIN users rev ON rev.id = p.reversed_by
     WHERE p.id = $1`,
    [id]
  );
  return r.rows[0] || null;
}

export async function verifyPayment(id, userId, notes = null) {
  const r = await pool.query(
    `UPDATE payments
     SET verification_status = 'verified',
         verified_by = $1,
         verified_at = CURRENT_TIMESTAMP,
         notes = COALESCE($2, notes),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $3
       AND COALESCE(is_reversed, FALSE) = FALSE
       AND verification_status = 'pending_verification'
     RETURNING *`,
    [userId || null, notes, id]
  );
  if (!r.rows[0]) {
    throw fail('Pending UPI payment not found or already verified.', 404);
  }
  return getPaymentById(id);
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

    const newPaid = Math.max(0, roundMoney(Number(invoice.paid_amount) - Number(payment.amount)));
    const newBalance = roundMoney(Number(invoice.total_amount) - newPaid);
    const nextStatus = computeEffectiveStatus({
      storedStatus: invoice.status === 'cancelled' ? 'cancelled' : 'unpaid',
      balanceAmount: newBalance,
      paidAmount: newPaid,
      dueDate: invoice.due_date,
    });

    await c.query(
      `UPDATE invoices
       SET paid_amount = $1,
           balance_amount = $2,
           status = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [newPaid, newBalance, nextStatus, invoice.id]
    );

    try {
      await c.query(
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

    await c.query('COMMIT');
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
