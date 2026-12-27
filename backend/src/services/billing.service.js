import pool from '../config/db.js';
import { notifyFarmerEvent } from './whatsapp.service.js';
import { getSettings, resolveDefaultRate } from './settings.service.js';
import {
  addDaysToDate,
  calculateInvoiceTotals,
  computeEffectiveStatus,
  formatInvoiceNumber,
  roundMoney,
} from './invoice-calc.service.js';

const fail = (message, statusCode = 409) =>
  Object.assign(new Error(message), { statusCode });

async function nextInvoiceNumber(client) {
  const year = new Date().getFullYear();
  let prefix = 'INV';
  try {
    const cfg = await getSettings(client);
    if (cfg?.invoice_prefix) prefix = String(cfg.invoice_prefix).trim().toUpperCase() || 'INV';
  } catch {
    prefix = 'INV';
  }
  try {
    const r = await client.query("SELECT nextval('invoice_number_seq') AS seq");
    return `${prefix}-${year}-${String(r.rows[0].seq).padStart(4, '0')}`;
  } catch {
    const r = await client.query('SELECT COALESCE(MAX(id), 0) + 1 AS seq FROM invoices');
    return `${prefix}-${year}-${String(r.rows[0].seq).padStart(4, '0')}`;
  }
}

async function logAudit(
  client,
  { invoiceId, action, performedBy = null, reason = null, oldTotal = null, newTotal = null, details = null }
) {
  try {
    await client.query(
      `INSERT INTO invoice_audit_logs (
         invoice_id, action, performed_by, reason, old_total, new_total, details
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        invoiceId,
        action,
        performedBy,
        reason,
        oldTotal,
        newTotal,
        details ? JSON.stringify(details) : null,
      ]
    );
  } catch {
    // Do not break invoice flow if audit table migration hasn't been applied yet
  }
}

function enrichInvoice(row) {
  if (!row) return null;
  const effectiveStatus = computeEffectiveStatus({
    storedStatus: row.status,
    balanceAmount: row.balance_amount,
    paidAmount: row.paid_amount,
    dueDate: row.due_date,
  });
  return {
    ...row,
    invoice_number:
      row.invoice_number ||
      formatInvoiceNumber(
        row.id,
        row.invoice_date ? String(row.invoice_date).slice(0, 4) : new Date().getFullYear()
      ),
    stored_status: row.status,
    status: effectiveStatus,
    subtotal_amount: roundMoney(row.subtotal_amount ?? row.total_amount),
    additional_charges: roundMoney(row.additional_charges ?? 0),
    deductions_amount: roundMoney(row.deductions_amount ?? 0),
    deposit_applied: roundMoney(row.deposit_applied ?? 0),
    tax_amount: 0,
    total_amount: roundMoney(row.total_amount),
    paid_amount: roundMoney(row.paid_amount),
    balance_amount: roundMoney(row.balance_amount),
  };
}

async function invoiceDetail(client, id) {
  const invoice = (
    await client.query(
      `SELECT i.*,
              b.id AS booking_id,
              b.crop,
              b.equipment_type,
              TO_CHAR(COALESCE(b.requested_date, tr.checkout_date::date), 'YYYY-MM-DD') AS requested_date,
              b.area_acres AS planned_area_acres,
              b.farmer_id AS booking_farmer_id,
              w.id AS job_id,
              w.actual_hours,
              w.actual_area_acres,
              w.farmer_confirmed,
              tr.id AS tool_rental_id,
              tr.deposit_amount AS tool_deposit_amount,
              tr.late_fee AS tool_late_fee,
              tr.damage_deduction AS tool_damage_deduction,
              COALESCE(be.name, tre.name) AS equipment_name,
              COALESCE(be.rental_unit, tre.rental_unit) AS rental_unit,
              COALESCE(be.rental_rate, tre.rental_rate) AS rental_rate,
              ou.name AS operator_name,
              f.id AS farmer_id,
              f.user_id AS farmer_user_id,
              f.address AS farmer_address,
              u.name AS farmer_name,
              u.phone AS farmer_phone,
              u.email AS farmer_email,
              COALESCE(bv.id, fv.id) AS village_id,
              COALESCE(bv.name, fv.name) AS village_name
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN work_logs w ON w.booking_id = b.id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN equipment be ON be.id = ba.equipment_id
       LEFT JOIN operators o ON o.id = ba.operator_id
       LEFT JOIN users ou ON ou.id = o.user_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN equipment tre ON tre.id = tr.equipment_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       LEFT JOIN users u ON u.id = f.user_id
       LEFT JOIN villages bv ON bv.id = b.village_id
       LEFT JOIN villages fv ON fv.id = f.village_id
       WHERE i.id = $1`,
      [id]
    )
  ).rows[0];
  if (!invoice) return null;

  const lines = await client.query(
    'SELECT * FROM invoice_line_items WHERE invoice_id = $1 ORDER BY id',
    [id]
  );

  const payments = await client.query(
    'SELECT * FROM payments WHERE invoice_id = $1 ORDER BY payment_date DESC, id DESC',
    [id]
  );

  let auditLogs = [];
  try {
    const audits = await client.query(
      `SELECT al.*, u.name AS performed_by_name
       FROM invoice_audit_logs al
       LEFT JOIN users u ON u.id = al.performed_by
       WHERE al.invoice_id = $1
       ORDER BY al.created_at DESC, al.id DESC`,
      [id]
    );
    auditLogs = audits.rows;
  } catch {
    auditLogs = [];
  }

  return {
    ...enrichInvoice(invoice),
    line_items: lines.rows,
    payments: payments.rows,
    audit_logs: auditLogs,
  };
}

export async function generateBookingInvoice(
  bookingId,
  {
    due_date,
    additional_charges = 0,
    deductions_amount = 0,
    notes = null,
    as_draft = false,
    performed_by = null,
    auto_generated = false,
  } = {}
) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const settings = await getSettings(c);

    const job = (
      await c.query(
        `SELECT b.id,
                b.farmer_id,
                b.equipment_type,
                b.area_acres AS planned_area_acres,
                w.id AS job_id,
                w.actual_hours,
                w.actual_area_acres,
                w.farmer_confirmed,
                COALESCE(
                  (
                    SELECT ro.special_rate
                    FROM farmer_group_members fgm
                    JOIN rate_overrides ro
                      ON ro.group_id = fgm.group_id
                     AND ro.equipment_type = b.equipment_type
                    WHERE fgm.farmer_id = b.farmer_id
                    ORDER BY fgm.group_id
                    LIMIT 1
                  ),
                  e.rental_rate
                ) AS equipment_rate,
                e.rental_unit,
                e.name AS equipment_name
         FROM bookings b
         JOIN work_logs w ON w.booking_id = b.id
         JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
         JOIN equipment e ON e.id = ba.equipment_id
         WHERE b.id = $1
           AND b.status = 'completed'
           AND w.completed_at IS NOT NULL
         FOR UPDATE OF b, w, ba, e`,
        [bookingId]
      )
    ).rows[0];

    if (!job) {
      throw fail('A completed booking with a completed work log is required.', 400);
    }

    const exists = await c.query(
      'SELECT id FROM invoices WHERE booking_id = $1 FOR UPDATE',
      [bookingId]
    );
    if (exists.rows[0]) {
      throw fail('An invoice already exists for this completed booking.');
    }

    // Resolve applicable rate: group override / equipment rate, else configurable default rate
    const fallback = resolveDefaultRate(settings, job.equipment_type, job.rental_unit);
    const rentalRate =
      Number(job.equipment_rate) > 0 ? Number(job.equipment_rate) : fallback.rate;
    const rentalUnit = job.rental_unit || fallback.unit || 'hour';

    const quantity =
      rentalUnit === 'acre'
        ? job.actual_area_acres ?? job.planned_area_acres
        : rentalUnit === 'day'
        ? Math.max(1, Math.ceil(Number(job.actual_hours ?? 24) / 24))
        : job.actual_hours;

    if (quantity == null || Number(quantity) < 0) {
      throw fail(
        `Completed ${
          rentalUnit === 'acre'
            ? 'area (acres)'
            : rentalUnit === 'day'
            ? 'rental days'
            : 'working hours'
        } are required before billing.`,
        400
      );
    }

    const subtotal = roundMoney(Number(quantity) * rentalRate);
    const totals = calculateInvoiceTotals({
      subtotal,
      additionalCharges: additional_charges,
      deductions: deductions_amount,
      paidAmount: 0,
    });
    const invoiceNumber = await nextInvoiceNumber(c);
    const resolvedDueDate = due_date || addDaysToDate(settings.default_due_days ?? 15);
    const status = as_draft ? 'draft' : 'unpaid';
    const description = `${job.equipment_name} (${job.equipment_type}) rental service — farming machine hire (GST exempt)`;

    const invoice = (
      await c.query(
        `INSERT INTO invoices (
           invoice_number,
           booking_id,
           subtotal_amount,
           additional_charges,
           deductions_amount,
           deposit_applied,
           total_amount,
           paid_amount,
           balance_amount,
           tax_amount,
           status,
           service_description,
           notes,
           due_date,
           finalized_at
         )
         VALUES ($1,$2,$3,$4,$5,0,$6,$7,$8,0,$9::varchar,$10,$11,$12,CASE WHEN $9::text = 'draft' THEN NULL ELSE CURRENT_TIMESTAMP END)
         RETURNING *`,
        [
          invoiceNumber,
          bookingId,
          totals.subtotal_amount,
          totals.additional_charges,
          totals.deductions_amount,
          totals.total_amount,
          totals.paid_amount,
          totals.balance_amount,
          status,
          description,
          notes || null,
          resolvedDueDate,
        ]
      )
    ).rows[0];

    await c.query(
      `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [invoice.id, description, quantity, rentalUnit, rentalRate, subtotal]
    );

    if (totals.additional_charges > 0) {
      await c.query(
        `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
         VALUES ($1, 'Additional service charges', 1, 'charge', $2, $2)`,
        [invoice.id, totals.additional_charges]
      );
    }

    if (totals.deductions_amount > 0) {
      await c.query(
        `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
         VALUES ($1, 'Approved discount / deduction', 1, 'deduction', $2, $2)`,
        [invoice.id, totals.deductions_amount]
      );
    }

    await logAudit(c, {
      invoiceId: invoice.id,
      action: auto_generated ? 'auto_generated' : 'created',
      performedBy: performed_by,
      newTotal: totals.total_amount,
      details: { booking_id: Number(bookingId), job_id: job.job_id, status },
    });

    await c.query('COMMIT');
    const detail = await invoiceDetail(c, invoice.id);

    // Non-blocking WhatsApp notification only for finalized invoices
    if (detail && !as_draft) {
      await notifyFarmerEvent({
        eventType: 'invoice_generated',
        farmerId: job.farmer_id,
        bookingId: Number(bookingId),
        invoiceId: detail.id,
        idempotencyKey: `invoice_generated:invoice:${detail.id}`,
        data: {
          farmer_name: detail.farmer_name,
          phone: detail.farmer_phone,
          invoice_id: detail.id,
          invoice_number: detail.invoice_number,
          booking_id: detail.booking_id,
          total_amount: detail.total_amount,
          paid_amount: detail.paid_amount,
          balance_amount: detail.balance_amount,
        },
      });
    }
    return detail;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function generateToolInvoice(
  rentalId,
  { due_date, notes = null, as_draft = false, performed_by = null } = {}
) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const settings = await getSettings(c);

    const rental = (
      await c.query(
        `SELECT tr.*,
                e.name AS equipment_name,
                e.equipment_type,
                GREATEST(1, tr.actual_return_date - tr.checkout_date) AS rental_days
         FROM tool_rentals tr
         JOIN equipment e ON e.id = tr.equipment_id
         WHERE tr.id = $1
           AND tr.status = 'returned'
         FOR UPDATE OF tr, e`,
        [rentalId]
      )
    ).rows[0];

    if (!rental) {
      throw fail('A returned tool rental is required.', 400);
    }

    const exists = await c.query(
      'SELECT id FROM invoices WHERE tool_rental_id = $1 FOR UPDATE',
      [rentalId]
    );
    if (exists.rows[0]) {
      throw fail('An invoice already exists for this tool rental.');
    }

    const defaultTool = resolveDefaultRate(settings, 'small_tools', 'day');
    const dailyRate =
      Number(rental.daily_rate) > 0 ? Number(rental.daily_rate) : defaultTool.rate;
    const baseRental =
      Number(rental.rental_amount) > 0
        ? roundMoney(rental.rental_amount)
        : roundMoney(Number(rental.rental_days) * dailyRate);
    const lateFee = roundMoney(rental.late_fee ?? 0);
    const damageDeduction = roundMoney(rental.damage_deduction ?? 0);
    const additionalCharges = roundMoney(lateFee + damageDeduction);
    const depositApplied = roundMoney(
      Math.min(Number(rental.deposit_amount ?? 0), additionalCharges)
    );

    const totals = calculateInvoiceTotals({
      subtotal: baseRental,
      additionalCharges,
      deductions: 0,
      paidAmount: depositApplied,
    });

    const status = as_draft
      ? 'draft'
      : totals.balance_amount === 0
      ? 'paid'
      : depositApplied > 0
      ? 'partial'
      : 'unpaid';

    const invoiceNumber = await nextInvoiceNumber(c);
    const resolvedDueDate = due_date || addDaysToDate(settings.default_due_days ?? 15);
    const description = `${rental.equipment_name} small tool rental (${rental.rental_days} day(s))`;

    const invoice = (
      await c.query(
        `INSERT INTO invoices (
           invoice_number,
           tool_rental_id,
           subtotal_amount,
           additional_charges,
           deductions_amount,
           deposit_applied,
           total_amount,
           paid_amount,
           balance_amount,
           tax_amount,
           status,
           service_description,
           notes,
           due_date,
           finalized_at
         )
         VALUES ($1,$2,$3,$4,0,$5,$6,$7,$8,0,$9::varchar,$10,$11,$12,CASE WHEN $9::text = 'draft' THEN NULL ELSE CURRENT_TIMESTAMP END)
         RETURNING *`,
        [
          invoiceNumber,
          rentalId,
          totals.subtotal_amount,
          totals.additional_charges,
          depositApplied,
          totals.total_amount,
          totals.paid_amount,
          totals.balance_amount,
          status,
          description,
          notes || null,
          resolvedDueDate,
        ]
      )
    ).rows[0];

    await c.query(
      `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
       VALUES ($1, $2, $3, 'day', $4, $5)`,
      [invoice.id, `${rental.equipment_name} rental`, rental.rental_days, dailyRate, baseRental]
    );
    if (lateFee > 0) {
      await c.query(
        `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
         VALUES ($1, 'Late return fee', 1, 'charge', $2, $2)`,
        [invoice.id, lateFee]
      );
    }
    if (damageDeduction > 0) {
      await c.query(
        `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
         VALUES ($1, 'Damage deduction', 1, 'charge', $2, $2)`,
        [invoice.id, damageDeduction]
      );
    }

    await logAudit(c, {
      invoiceId: invoice.id,
      action: 'created',
      performedBy: performed_by,
      newTotal: totals.total_amount,
      details: { tool_rental_id: Number(rentalId), deposit_applied: depositApplied, status },
    });

    await c.query('COMMIT');
    const detail = await invoiceDetail(c, invoice.id);

    if (detail && !as_draft) {
      await notifyFarmerEvent({
        eventType: 'invoice_generated',
        farmerId: rental.farmer_id,
        invoiceId: detail.id,
        idempotencyKey: `invoice_generated:invoice:${detail.id}`,
        data: {
          farmer_name: detail.farmer_name,
          phone: detail.farmer_phone,
          invoice_id: detail.id,
          invoice_number: detail.invoice_number,
          booking_id: `TR-${rentalId}`,
          total_amount: detail.total_amount,
          paid_amount: detail.paid_amount,
          balance_amount: detail.balance_amount,
        },
      });
    }
    return detail;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function getInvoice(id, user = null) {
  const c = await pool.connect();
  try {
    const detail = await invoiceDetail(c, id);
    if (!detail) return null;
    if (user?.role === 'farmer' && detail.farmer_user_id !== user.id) {
      throw fail('Access denied. You can only view your own invoices.', 403);
    }
    return detail;
  } finally {
    c.release();
  }
}

export async function listInvoices(filters = {}, user = null) {
  const { search, status, farmer_id, village_id, equipment_type, from_date, to_date } = filters;
  const searchPattern = search && String(search).trim() ? `%${String(search).trim()}%` : null;
  const farmerUserIdFilter = user?.role === 'farmer' ? user.id : null;

  const r = await pool.query(
    `SELECT i.*,
            b.equipment_type,
            b.area_acres AS planned_area_acres,
            TO_CHAR(COALESCE(b.requested_date, tr.checkout_date::date), 'YYYY-MM-DD') AS requested_date,
            w.id AS job_id,
            w.actual_area_acres,
            w.actual_hours,
            ili.quantity AS charged_quantity,
            ili.unit AS charged_unit,
            ili.unit_rate AS charged_unit_rate,
            COALESCE(be.name, tre.name) AS equipment_name,
            ou.name AS operator_name,
            u.name AS farmer_name,
            u.phone AS farmer_phone,
            COALESCE(bv.name, fv.name) AS village_name,
            COALESCE(bv.id, fv.id) AS village_id
     FROM invoices i
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN work_logs w ON w.booking_id = b.id
     LEFT JOIN LATERAL (
       SELECT quantity, unit, unit_rate
       FROM invoice_line_items
       WHERE invoice_id = i.id AND unit IN ('acre', 'hour', 'day')
       ORDER BY id ASC
       LIMIT 1
     ) ili ON TRUE
     LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
     LEFT JOIN equipment be ON be.id = ba.equipment_id
     LEFT JOIN operators o ON o.id = ba.operator_id
     LEFT JOIN users ou ON ou.id = o.user_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     LEFT JOIN equipment tre ON tre.id = tr.equipment_id
     LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     LEFT JOIN users u ON u.id = f.user_id
     LEFT JOIN villages bv ON bv.id = b.village_id
     LEFT JOIN villages fv ON fv.id = f.village_id
     WHERE ($1::int IS NULL OR f.id = $1)
       AND ($2::int IS NULL OR f.user_id = $2)
       AND ($3::int IS NULL OR COALESCE(bv.id, fv.id) = $3)
       AND ($4::text IS NULL OR COALESCE(b.equipment_type, tre.equipment_type) = $4)
       AND ($5::date IS NULL OR i.invoice_date >= $5::date)
       AND ($6::date IS NULL OR i.invoice_date <= $6::date)
       AND (
         $7::text IS NULL OR
         COALESCE(i.invoice_number, 'INV-' || i.id::text) ILIKE $7 OR
         COALESCE(u.name, '') ILIKE $7 OR
         COALESCE(u.phone, '') ILIKE $7 OR
         COALESCE(bv.name, fv.name, '') ILIKE $7
       )
     ORDER BY i.invoice_date DESC, i.id DESC`,
    [
      farmer_id ? Number(farmer_id) : null,
      farmerUserIdFilter,
      village_id ? Number(village_id) : null,
      equipment_type || null,
      from_date || null,
      to_date || null,
      searchPattern,
    ]
  );

  let rows = r.rows.map(enrichInvoice);
  if (status && String(status).trim()) {
    const normalizedFilter = String(status).trim().toLowerCase().replace(/\s+/g, '_');
    const mappedFilter = normalizedFilter === 'partially_paid' ? 'partial' : normalizedFilter;
    rows = rows.filter((row) => row.status === mappedFilter);
  }
  return rows;
}

export async function getInvoiceSummary(filters = {}, user = null) {
  const rows = await listInvoices({ ...filters, status: undefined }, user);
  const active = rows.filter((r) => r.status !== 'cancelled');
  return {
    total_invoices: rows.length,
    total_value: roundMoney(active.reduce((s, r) => s + Number(r.total_amount || 0), 0)),
    paid_amount: roundMoney(active.reduce((s, r) => s + Number(r.paid_amount || 0), 0)),
    outstanding_amount: roundMoney(
      active.reduce((s, r) => s + Number(r.balance_amount || 0), 0)
    ),
    overdue_count: active.filter((r) => r.status === 'overdue').length,
    draft_count: rows.filter((r) => r.status === 'draft').length,
    cancelled_count: rows.filter((r) => r.status === 'cancelled').length,
  };
}

export async function updateDraftInvoice(id, payload, userId) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const existing = (
      await c.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id])
    ).rows[0];
    if (!existing) throw fail('Invoice not found.', 404);
    if (existing.status !== 'draft') {
      throw fail(
        'Only draft invoices can be edited directly. Use controlled adjustment or cancellation for finalized invoices.',
        400
      );
    }

    const subtotal =
      payload.subtotal_amount !== undefined
        ? Number(payload.subtotal_amount)
        : Number(existing.subtotal_amount ?? existing.total_amount);
    const additional =
      payload.additional_charges !== undefined
        ? Number(payload.additional_charges)
        : Number(existing.additional_charges ?? 0);
    const deductions =
      payload.deductions_amount !== undefined
        ? Number(payload.deductions_amount)
        : Number(existing.deductions_amount ?? 0);

    const totals = calculateInvoiceTotals({
      subtotal,
      additionalCharges: additional,
      deductions: deductions,
      paidAmount: existing.paid_amount,
    });

    await c.query(
      `UPDATE invoices
       SET subtotal_amount = $1,
           additional_charges = $2,
           deductions_amount = $3,
           total_amount = $4,
           balance_amount = $5,
           tax_amount = 0,
           due_date = COALESCE($6, due_date),
           notes = COALESCE($7, notes),
           service_description = COALESCE($8, service_description),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $9`,
      [
        totals.subtotal_amount,
        totals.additional_charges,
        totals.deductions_amount,
        totals.total_amount,
        totals.balance_amount,
        payload.due_date || null,
        payload.notes ?? null,
        payload.service_description ?? null,
        id,
      ]
    );

    await logAudit(c, {
      invoiceId: id,
      action: 'draft_updated',
      performedBy: userId,
      oldTotal: existing.total_amount,
      newTotal: totals.total_amount,
      details: payload,
    });

    await c.query('COMMIT');
    return await invoiceDetail(c, id);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function finalizeInvoice(id, userId) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const existing = (
      await c.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id])
    ).rows[0];
    if (!existing) throw fail('Invoice not found.', 404);
    if (existing.status !== 'draft') {
      throw fail('Only draft invoices can be finalized.', 400);
    }

    const newStatus =
      Number(existing.balance_amount) <= 0
        ? 'paid'
        : Number(existing.paid_amount) > 0
        ? 'partial'
        : 'unpaid';

    await c.query(
      `UPDATE invoices
       SET status = $1,
           finalized_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [newStatus, id]
    );

    await logAudit(c, {
      invoiceId: id,
      action: 'finalized',
      performedBy: userId,
      oldTotal: existing.total_amount,
      newTotal: existing.total_amount,
      details: { status: newStatus },
    });

    await c.query('COMMIT');
    return await invoiceDetail(c, id);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function adjustInvoice(id, { additional_charges, deductions_amount, reason }, userId) {
  if (!reason || String(reason).trim().length < 5) {
    throw fail('A clear adjustment reason (minimum 5 characters) is required.', 400);
  }
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const existing = (
      await c.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id])
    ).rows[0];
    if (!existing) throw fail('Invoice not found.', 404);
    if (existing.status === 'cancelled') {
      throw fail('Cannot adjust a cancelled invoice.', 400);
    }

    const nextAdditional =
      additional_charges !== undefined
        ? Number(additional_charges)
        : Number(existing.additional_charges ?? 0);
    const nextDeductions =
      deductions_amount !== undefined
        ? Number(deductions_amount)
        : Number(existing.deductions_amount ?? 0);

    const totals = calculateInvoiceTotals({
      subtotal: Number(existing.subtotal_amount ?? existing.total_amount),
      additionalCharges: nextAdditional,
      deductions: nextDeductions,
      paidAmount: Number(existing.paid_amount ?? 0),
    });

    if (totals.total_amount < Number(existing.paid_amount)) {
      throw fail(
        'Adjusted total cannot be less than the amount already paid on this invoice.',
        400
      );
    }

    const nextStatus =
      existing.status === 'draft'
        ? 'draft'
        : totals.balance_amount <= 0
        ? 'paid'
        : totals.paid_amount > 0
        ? 'partial'
        : 'unpaid';

    await c.query(
      `UPDATE invoices
       SET additional_charges = $1,
           deductions_amount = $2,
           total_amount = $3,
           balance_amount = $4,
           status = $5,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $6`,
      [
        totals.additional_charges,
        totals.deductions_amount,
        totals.total_amount,
        totals.balance_amount,
        nextStatus,
        id,
      ]
    );

    await logAudit(c, {
      invoiceId: id,
      action: 'adjusted',
      performedBy: userId,
      reason: String(reason).trim(),
      oldTotal: existing.total_amount,
      newTotal: totals.total_amount,
      details: {
        additional_charges: totals.additional_charges,
        deductions_amount: totals.deductions_amount,
      },
    });

    await c.query('COMMIT');
    return await invoiceDetail(c, id);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function cancelInvoice(id, { reason }, userId) {
  if (!reason || String(reason).trim().length < 5) {
    throw fail('A cancellation reason (minimum 5 characters) is required.', 400);
  }
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const existing = (
      await c.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id])
    ).rows[0];
    if (!existing) throw fail('Invoice not found.', 404);
    if (existing.status === 'cancelled') {
      throw fail('Invoice is already cancelled.');
    }
    if (Number(existing.paid_amount) > 0) {
      throw fail(
        'Cannot cancel an invoice that already has recorded payments. Record an adjustment or refund first.',
        400
      );
    }

    await c.query(
      `UPDATE invoices
       SET status = 'cancelled',
           cancelled_reason = $1,
           cancelled_by = $2,
           cancelled_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [String(reason).trim(), userId || null, id]
    );

    await logAudit(c, {
      invoiceId: id,
      action: 'cancelled',
      performedBy: userId,
      reason: String(reason).trim(),
      oldTotal: existing.total_amount,
      newTotal: 0,
    });

    await c.query('COMMIT');
    return await invoiceDetail(c, id);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function outstandingDues() {
  const r = await pool.query(
    `SELECT farmer_id,
            name,
            phone,
            SUM(balance_amount) AS outstanding_amount
     FROM (
       SELECT f.id AS farmer_id, u.name, u.phone, i.balance_amount
       FROM invoices i
       JOIN bookings b ON b.id = i.booking_id
       JOIN farmers f ON f.id = b.farmer_id
       JOIN users u ON u.id = f.user_id
       WHERE i.status IN ('unpaid', 'partial', 'overdue')
         AND i.balance_amount > 0
       UNION ALL
       SELECT f.id, u.name, u.phone, i.balance_amount
       FROM invoices i
       JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       JOIN farmers f ON f.id = tr.farmer_id
       JOIN users u ON u.id = f.user_id
       WHERE i.status IN ('unpaid', 'partial', 'overdue')
         AND i.balance_amount > 0
     ) dues
     GROUP BY farmer_id, name, phone
     ORDER BY outstanding_amount DESC`
  );
  return r.rows;
}

export async function reminders() {
  const r = await pool.query(
    `SELECT i.id,
            i.invoice_number,
            i.invoice_date,
            i.due_date,
            i.balance_amount,
            i.status,
            u.name AS farmer_name,
            u.phone
     FROM invoices i
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     JOIN users u ON u.id = f.user_id
     WHERE i.status IN ('unpaid', 'partial', 'overdue')
       AND i.balance_amount > 0
     ORDER BY i.due_date NULLS LAST, i.invoice_date`
  );
  return r.rows.map((row) => ({
    ...row,
    status: computeEffectiveStatus({
      storedStatus: row.status,
      balanceAmount: row.balance_amount,
      paidAmount: 0,
      dueDate: row.due_date,
    }),
  }));
}
