import pool from '../config/db.js';

const fail = (message, statusCode = 409) =>
  Object.assign(new Error(message), { statusCode });

export async function recordPayment({
  invoice_id,
  amount,
  payment_method,
  transaction_id,
  performed_by = null,
}) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const invoice = (
      await c.query('SELECT * FROM invoices WHERE id=$1 FOR UPDATE', [invoice_id])
    ).rows[0];
    if (!invoice) throw fail('Invoice not found.', 404);
    if (invoice.status === 'cancelled')
      throw fail('Payments cannot be recorded on a cancelled invoice.');
    if (invoice.status === 'draft')
      throw fail('Finalize the draft invoice before recording a payment.', 400);
    if (transaction_id) {
      const duplicate = await c.query(
        'SELECT id FROM payments WHERE transaction_id=$1 FOR UPDATE',
        [transaction_id]
      );
      if (duplicate.rows[0])
        throw fail('A payment with this transaction reference already exists.');
    }
    const check = await c.query(
      'SELECT $1::numeric <= $2::numeric AS valid',
      [amount, invoice.balance_amount]
    );
    if (!check.rows[0].valid)
      throw fail('Payment amount cannot exceed the outstanding balance.', 400);
    const p = (
      await c.query(
        'INSERT INTO payments (invoice_id,amount,payment_method,transaction_id) VALUES ($1,$2,$3,$4) RETURNING *',
        [invoice_id, amount, payment_method, transaction_id || null]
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
        [amount, invoice_id]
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
            payment_id: p.id,
            amount: Number(amount),
            payment_method,
            new_balance: Number(updated.balance_amount),
            new_status: updated.status,
          }),
        ]
      );
    } catch {
      // Ignore if audit log table migration hasn't run yet
    }
    await c.query('COMMIT');
    return { payment: p, invoice: updated };
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function listPayments({ invoice_id, payment_method } = {}) {
  const r = await pool.query(
    `SELECT p.*,
            i.booking_id,
            i.tool_rental_id,
            u.name AS farmer_name
     FROM payments p
     JOIN invoices i ON i.id = p.invoice_id
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     LEFT JOIN users u ON u.id = f.user_id
     WHERE ($1::int IS NULL OR p.invoice_id = $1)
       AND ($2::text IS NULL OR p.payment_method = $2)
     ORDER BY p.payment_date DESC, p.id DESC`,
    [invoice_id || null, payment_method || null]
  );
  return r.rows;
}

export async function paymentHistory(invoiceId) {
  const r = await pool.query(
    'SELECT * FROM payments WHERE invoice_id=$1 ORDER BY payment_date DESC,id DESC',
    [invoiceId]
  );
  return r.rows;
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
  status = 'submitted',
  claim_date,
}) {
  const r = await pool.query(
    `INSERT INTO subsidy_claims (
       equipment_id,
       purchase_amount,
       subsidy_percentage,
       claimed_amount,
       status,
       claim_date
     )
     VALUES (
       $1,
       $2,
       $3,
       ROUND($2::numeric * $3::numeric / 100, 2),
       $4,
       COALESCE($5, CURRENT_DATE)
     )
     RETURNING *`,
    [equipment_id, purchase_amount, subsidy_percentage, status, claim_date || null]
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

export async function updateSubsidy(id, { status, claimed_amount, claim_date }) {
  const r = await pool.query(
    'UPDATE subsidy_claims SET status=COALESCE($1,status),claimed_amount=COALESCE($2,claimed_amount),claim_date=COALESCE($3,claim_date) WHERE id=$4 RETURNING *',
    [status ?? null, claimed_amount ?? null, claim_date ?? null, id]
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

export async function createEmi({ equipment_id, lender_name, emi_amount, due_date }) {
  const r = await pool.query(
    `INSERT INTO tractor_emis (equipment_id, lender_name, emi_amount, due_date, status)
     VALUES ($1, $2, $3, $4, 'pending')
     RETURNING *`,
    [equipment_id, lender_name || null, emi_amount, due_date]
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
