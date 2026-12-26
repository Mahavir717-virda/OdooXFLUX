import pool from '../config/db.js';
import { notifyFarmerEvent } from './whatsapp.service.js';

const fail = (message, statusCode = 409) =>
  Object.assign(new Error(message), { statusCode });

async function invoiceDetail(client, id) {
  const invoice = (
    await client.query(
      `SELECT i.*,
              b.id AS booking_id,
              tr.id AS tool_rental_id,
              u.name AS farmer_name,
              u.phone AS farmer_phone,
              v.name AS village_name
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       LEFT JOIN users u ON u.id = f.user_id
       LEFT JOIN villages v ON v.id = b.village_id
       WHERE i.id = $1`,
      [id]
    )
  ).rows[0];
  if (!invoice) return null;
  const lines = await client.query(
    'SELECT * FROM invoice_line_items WHERE invoice_id=$1 ORDER BY id',
    [id]
  );
  return { ...invoice, line_items: lines.rows };
}

export async function generateBookingInvoice(bookingId, { due_date } = {}) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const job = (
      await c.query(
        `SELECT b.id,
                w.actual_hours,
                w.actual_area_acres,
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
                ) AS rental_rate,
                e.rental_unit,
                e.name AS equipment_name,
                e.equipment_type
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

    if (!job)
      throw fail('A completed booking with a completed work log is required.', 400);
    const exists = await c.query(
      'SELECT id FROM invoices WHERE booking_id=$1 FOR UPDATE',
      [bookingId]
    );

    if (exists.rows[0])
      throw fail('An invoice already exists for this completed booking.');
    const quantity =
      job.rental_unit === 'acre' ? job.actual_area_acres : job.actual_hours;

    if (quantity == null)
      throw fail(
        `Completed ${job.rental_unit === 'acre' ? 'area' : 'working hours'} are required before billing.`,
        400
      );

    const invoice = (
      await c.query(
        `INSERT INTO invoices (
           booking_id,
           total_amount,
           paid_amount,
           balance_amount,
           tax_amount,
           status,
           due_date
         )
         VALUES (
           $1,
           ROUND($2::numeric * $3::numeric, 2),
           0,
           ROUND($2::numeric * $3::numeric, 2),
           0,
           'unpaid',
           $4
         )
         RETURNING *`,
        [bookingId, quantity, job.rental_rate, due_date || null]
      )
    ).rows[0];

    const unit = job.rental_unit === 'acre' ? 'acre' : 'hour';

    const description = `${job.equipment_name} (${job.equipment_type}) rental; operator and diesel included where applicable`;
    
    await c.query(
      'INSERT INTO invoice_line_items (invoice_id,description,quantity,unit,unit_rate,amount) VALUES ($1,$2,$3,$4,$5,ROUND($3::numeric*$5::numeric,2))',
      [invoice.id, description, quantity, unit, job.rental_rate]
    );
    
    await c.query('COMMIT');
    const detail = await invoiceDetail(c, invoice.id);

    // Event E: Notify farmer of generated invoice (non-blocking).
    if (detail) {
      const fRow = (
        await pool.query('SELECT farmer_id FROM bookings WHERE id = $1', [bookingId])
      ).rows[0];
      if (fRow) {
        await notifyFarmerEvent({
          eventType: 'invoice_generated',
          farmerId: fRow.farmer_id,
          bookingId: Number(bookingId),
          invoiceId: detail.id,
          idempotencyKey: `invoice_generated:invoice:${detail.id}`,
          data: {
            farmer_name: detail.farmer_name,
            phone: detail.farmer_phone,
            invoice_id: detail.id,
            booking_id: detail.booking_id,
            total_amount: detail.total_amount,
            paid_amount: detail.paid_amount,
            balance_amount: detail.balance_amount,
          },
        });
      }
    }
    return detail;
  } catch (e) {
    
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function generateToolInvoice(rentalId, { due_date } = {}) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const rental = (
      await c.query(
        `SELECT tr.*,
                e.name AS equipment_name,
                GREATEST(1, tr.actual_return_date - tr.checkout_date) AS rental_days
         FROM tool_rentals tr
         JOIN equipment e ON e.id = tr.equipment_id
         WHERE tr.id = $1
           AND tr.status = 'returned'
         FOR UPDATE OF tr, e`,
        [rentalId]
      )
    ).rows[0];

    if (!rental)
      throw fail('A returned tool rental is required.', 400);
    
    const exists = await c.query(
      'SELECT id FROM invoices WHERE tool_rental_id=$1 FOR UPDATE',
      [rentalId]
    );
    if (exists.rows[0])
      throw fail('An invoice already exists for this tool rental.');
    const totalCharges = Number(
      (
        Number(rental.rental_amount) +
        Number(rental.late_fee) +
        Number(rental.damage_deduction)
      ).toFixed(2)
    );
    // Late fee and damage deductions are already withheld from the security deposit.
    const depositApplied = Number(
      Math.min(
        Number(rental.deposit_amount),
        Number(rental.late_fee) + Number(rental.damage_deduction)
      ).toFixed(2)
    );
    const balanceAmount = Number((totalCharges - depositApplied).toFixed(2));
    const status =
      balanceAmount === 0 ? 'paid' : depositApplied > 0 ? 'partial' : 'unpaid';

    const invoice = (
      await c.query(
        `INSERT INTO invoices (
           tool_rental_id,
           total_amount,
           paid_amount,
           balance_amount,
           tax_amount,
           status,
           due_date
         )
         VALUES ($1, $2, $3, $4, 0, $5, $6)
         RETURNING *`,
        [
          rentalId,
          totalCharges,
          depositApplied,
          balanceAmount,
          status,
          due_date || null,
        ]
      )
    ).rows[0];
    await c.query(
      'INSERT INTO invoice_line_items (invoice_id,description,quantity,unit,unit_rate,amount) VALUES ($1,$2,$3,$4,$5,$6)',
      [
        invoice.id,
        `${rental.equipment_name} rental`,
        rental.rental_days,
        'day',
        rental.daily_rate,
        rental.rental_amount,
      ]
    );
    await c.query(
      `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
       SELECT $1, $2, 1, $3, $4, $4
       WHERE $4::numeric > 0`,
      [invoice.id, 'Late return charge', 'charge', rental.late_fee]
    );
    await c.query(
      `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
       SELECT $1, $2, 1, $3, $4, $4
       WHERE $4::numeric > 0`,
      [invoice.id, 'Damage deduction', 'charge', rental.damage_deduction]
    );
    await c.query('COMMIT');
    const detail = await invoiceDetail(c, invoice.id);

    // Event E: Notify farmer of generated tool rental invoice (non-blocking).
    if (detail) {
      await notifyFarmerEvent({
        eventType: 'invoice_generated',
        farmerId: rental.farmer_id,
        invoiceId: detail.id,
        idempotencyKey: `invoice_generated:invoice:${detail.id}`,
        data: {
          farmer_name: detail.farmer_name,
          phone: detail.farmer_phone,
          invoice_id: detail.id,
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

export async function getInvoice(id) {
  const c = await pool.connect();
  try {
    return await invoiceDetail(c, id);
  } finally {
    c.release();
  }
}

export async function listInvoices({ status, farmer_id }) {
  const r = await pool.query(
    `SELECT i.*, u.name AS farmer_name
     FROM invoices i
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     LEFT JOIN users u ON u.id = f.user_id
     WHERE ($1::text IS NULL OR i.status = $1)
       AND ($2::int IS NULL OR f.id = $2)
     ORDER BY i.invoice_date DESC, i.id DESC`,
    [status || null, farmer_id || null]
  );
  return r.rows;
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
       WHERE i.status IN ('unpaid', 'partial')
       UNION ALL
       SELECT f.id, u.name, u.phone, i.balance_amount
       FROM invoices i
       JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       JOIN farmers f ON f.id = tr.farmer_id
       JOIN users u ON u.id = f.user_id
       WHERE i.status IN ('unpaid', 'partial')
     ) dues
     GROUP BY farmer_id, name, phone
     ORDER BY outstanding_amount DESC`
  );
  return r.rows;
}

export async function reminders() {
  const r = await pool.query(
    `SELECT i.id,
            i.invoice_date,
            i.due_date,
            i.balance_amount,
            u.name AS farmer_name,
            u.phone
     FROM invoices i
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     JOIN users u ON u.id = f.user_id
     WHERE i.status IN ('unpaid', 'partial')
     ORDER BY i.due_date NULLS LAST, i.invoice_date`
  );
  return r.rows;
}
