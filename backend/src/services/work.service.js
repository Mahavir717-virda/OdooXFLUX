import pool from '../config/db.js';
import { generateBookingInvoice } from './billing.service.js';
import { notifyFarmerEvent } from './whatsapp.service.js';

const err = (message, statusCode = 409) =>
  Object.assign(new Error(message), { statusCode });

async function operatorAssignment(client, bookingId, userId, lock = false) {
  const r = await client.query(
    `SELECT ba.*, b.status AS booking_status, b.area_acres AS booked_area_acres, e.id AS equipment_id
     FROM booking_assignments ba
     JOIN bookings b ON b.id = ba.booking_id
     JOIN operators o ON o.id = ba.operator_id
     JOIN equipment e ON e.id = ba.equipment_id
     WHERE ba.booking_id = $1
       AND o.user_id = $2
       AND ba.status IN ('assigned', 'en_route', 'in_progress')
     ${lock ? 'FOR UPDATE OF ba, b, e' : ''}`,
    [bookingId, userId]
  );
  return r.rows[0] || null;
}

export async function listWorkLogs(user) {
  const baseSql = `
    SELECT b.id AS booking_id,
           b.farmer_id,
           b.village_id,
           b.equipment_type,
           b.crop,
           b.area_acres AS planned_area_acres,
           b.requested_date,
           b.status AS booking_status,
           ba.id AS assignment_id,
           ba.start_time,
           ba.end_time,
           ba.status AS assignment_status,
           e.name AS equipment_name,
           e.meter_reading AS equipment_meter_reading,
           fu.name AS farmer_name,
           v.name AS village_name,
           ou.name AS operator_name,
           w.id AS work_log_id,
           w.start_meter,
           w.end_meter,
           w.actual_hours,
           w.actual_area_acres,
           w.photo_url,
           COALESCE(w.farmer_confirmed, FALSE) AS farmer_confirmed,
           w.completed_at,
           i.id AS invoice_id,
           i.invoice_number,
           i.total_amount AS invoice_total,
           i.paid_amount AS invoice_paid,
           i.balance_amount AS invoice_balance,
           i.status AS invoice_status,
           COALESCE((
             SELECT SUM(p.amount)
             FROM payments p
             WHERE p.invoice_id = i.id
               AND p.verification_status = 'pending_verification'
               AND COALESCE(p.is_reversed, FALSE) = FALSE
           ), 0) AS invoice_pending_amount,
           EXISTS (
             SELECT 1
             FROM payments p
             WHERE p.invoice_id = i.id
               AND p.verification_status = 'pending_verification'
               AND COALESCE(p.is_reversed, FALSE) = FALSE
           ) AS has_pending_payment,
           CASE
             WHEN w.completed_at IS NOT NULL THEN 'completed'
             WHEN w.id IS NOT NULL THEN 'in_progress'
             ELSE COALESCE(ba.status, b.status)
           END AS status
    FROM bookings b
    LEFT JOIN booking_assignments ba
      ON ba.booking_id = b.id AND ba.status <> 'cancelled'
    LEFT JOIN work_logs w ON w.booking_id = b.id
    LEFT JOIN invoices i ON i.booking_id = b.id AND i.status NOT IN ('cancelled', 'draft')
    LEFT JOIN equipment e ON e.id = ba.equipment_id
    LEFT JOIN operators o ON o.id = ba.operator_id
    LEFT JOIN users ou ON ou.id = o.user_id
    JOIN farmers f ON f.id = b.farmer_id
    JOIN users fu ON fu.id = f.user_id
    LEFT JOIN villages v ON v.id = b.village_id
  `;

  if (user.role === 'operator') {
    const r = await pool.query(
      `${baseSql}
       WHERE o.user_id = $1
       ORDER BY ba.start_time DESC NULLS LAST, b.id DESC`,
      [user.id]
    );
    return r.rows;
  }

  if (user.role === 'farmer') {
    const r = await pool.query(
      `${baseSql}
       WHERE f.user_id = $1
       ORDER BY b.requested_date DESC, b.id DESC`,
      [user.id]
    );
    return r.rows;
  }

  if (user.role === 'admin' || user.role === 'manager') {
    const r = await pool.query(
      `${baseSql}
       WHERE ba.id IS NOT NULL OR w.id IS NOT NULL
       ORDER BY ba.start_time DESC NULLS LAST, b.id DESC`
    );
    return r.rows;
  }

  throw err('Access denied. Insufficient permissions.', 403);
}

export async function assignedBookings(userId) {
  const r = await pool.query(
    `SELECT b.*,
            ba.id AS assignment_id,
            ba.start_time,
            ba.end_time,
            ba.status AS assignment_status,
            e.name AS equipment_name
     FROM booking_assignments ba
     JOIN operators o ON o.id = ba.operator_id
     JOIN bookings b ON b.id = ba.booking_id
     JOIN equipment e ON e.id = ba.equipment_id
     WHERE o.user_id = $1
       AND ba.status IN ('assigned', 'en_route', 'in_progress')
     ORDER BY ba.start_time`,
    [userId]
  );
  return r.rows;
}

export async function startWork(bookingId, userId, start_meter) {
  const numericStart = Number(start_meter);
  if (!Number.isFinite(numericStart) || numericStart < 0) {
    throw err('Starting engine meter reading must be a valid non-negative number.', 400);
  }
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const a = await operatorAssignment(c, bookingId, userId, true);
    if (!a) throw err('You are not assigned to an active booking.', 403);
    const eqRow = (
      await c.query('SELECT meter_reading FROM equipment WHERE id = $1', [a.equipment_id])
    ).rows[0];
    const currentMeter = Number(eqRow?.meter_reading ?? 0);
    if (numericStart < currentMeter) {
      throw err(
        `Starting engine meter reading (${numericStart} hrs) cannot be less than the machine's current meter reading (${currentMeter} hrs).`,
        400
      );
    }
    const prior = await c.query(
      'SELECT id FROM work_logs WHERE booking_id=$1 FOR UPDATE',
      [bookingId]
    );
    if (prior.rows.length) throw err('A work log already exists for this booking.');
    const w = await c.query(
      'INSERT INTO work_logs (booking_id,start_meter) VALUES ($1,$2) RETURNING *',
      [bookingId, numericStart]
    );
    await c.query(
      "UPDATE booking_assignments SET status='in_progress' WHERE id=$1",
      [a.id]
    );
    await c.query(
      "UPDATE bookings SET status='in_progress' WHERE id=$1",
      [bookingId]
    );
    await c.query(
      "UPDATE equipment SET status='in_use' WHERE id=$1 AND status <> 'maintenance'",
      [a.equipment_id]
    );
    await c.query('COMMIT');
    return w.rows[0];
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function getWorkLog(bookingId) {
  const r = await pool.query('SELECT * FROM work_logs WHERE booking_id=$1', [
    bookingId,
  ]);
  return r.rows[0] || null;
}

export async function updateWork(bookingId, userId, fields) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const a = await operatorAssignment(c, bookingId, userId, true);
    if (!a) throw err('You are not assigned to this active booking.', 403);
    const old = await c.query(
      'SELECT * FROM work_logs WHERE booking_id=$1 FOR UPDATE',
      [bookingId]
    );
    if (!old.rows[0]) throw err('Start the job before recording work.', 400);
    const start = fields.start_meter ?? old.rows[0].start_meter;
    const end = fields.end_meter ?? old.rows[0].end_meter;
    if (end != null && start != null && Number(end) < Number(start))
      throw err(
        `Ending engine meter reading (${end} hrs) cannot be less than starting reading (${start} hrs).`,
        400
      );
    const computedHours =
      end != null && start != null
        ? Number((Number(end) - Number(start)).toFixed(2))
        : null;
    const resolvedHours =
      computedHours !== null
        ? computedHours
        : fields.actual_hours ?? null;
    const area = fields.actual_area_acres ?? old.rows[0].actual_area_acres;
    if (
      area != null &&
      a.booked_area_acres != null &&
      Number(area) > Number(a.booked_area_acres)
    ) {
      throw err(
        `Completed area (${area} acres) cannot exceed the farmer's land area (${a.booked_area_acres} acres).`,
        400
      );
    }
    const r = await c.query(
      `UPDATE work_logs
       SET start_meter = COALESCE($1, start_meter),
           end_meter = COALESCE($2, end_meter),
           actual_hours = COALESCE($3, actual_hours),
           actual_area_acres = COALESCE($4, actual_area_acres),
           photo_url = COALESCE($5, photo_url)
       WHERE booking_id = $6
       RETURNING *`,
      [
        fields.start_meter ?? null,
        fields.end_meter ?? null,
        resolvedHours,
        fields.actual_area_acres ?? null,
        fields.photo_url ?? null,
        bookingId,
      ]
    );
    await c.query('COMMIT');
    return r.rows[0];
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function completeWork(bookingId, userId) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const a = await operatorAssignment(c, bookingId, userId, true);
    if (!a) throw err('You are not assigned to this active booking.', 403);
    const w = await c.query(
      'SELECT * FROM work_logs WHERE booking_id=$1 FOR UPDATE',
      [bookingId]
    );
    if (!w.rows[0] || w.rows[0].end_meter == null)
      throw err('An ending engine meter reading is required before completion.', 400);
    if (
      w.rows[0].start_meter != null &&
      Number(w.rows[0].end_meter) < Number(w.rows[0].start_meter)
    ) {
      throw err(
        `Ending engine meter reading (${w.rows[0].end_meter} hrs) cannot be less than starting reading (${w.rows[0].start_meter} hrs).`,
        400
      );
    }
    if (w.rows[0].actual_hours == null || Number(w.rows[0].actual_hours) <= 0) {
      throw err(
        'Actual working hours must be greater than 0. Ending meter reading must be greater than starting reading.',
        400
      );
    }
    if (
      w.rows[0].actual_area_acres != null &&
      a.booked_area_acres != null &&
      Number(w.rows[0].actual_area_acres) > Number(a.booked_area_acres)
    ) {
      throw err(
        `Completed area (${w.rows[0].actual_area_acres} acres) cannot exceed the farmer's land area (${a.booked_area_acres} acres).`,
        400
      );
    }
    await c.query(
      'UPDATE work_logs SET completed_at=CURRENT_TIMESTAMP WHERE booking_id=$1',
      [bookingId]
    );
    await c.query(
      "UPDATE booking_assignments SET status='completed' WHERE id=$1",
      [a.id]
    );
    await c.query(
      "UPDATE bookings SET status='completed' WHERE id=$1",
      [bookingId]
    );
    await c.query(
      `UPDATE equipment
       SET meter_reading = GREATEST(meter_reading, $1),
           status = CASE
             WHEN status = 'maintenance' THEN status
             WHEN EXISTS (
               SELECT 1 FROM booking_assignments
               WHERE equipment_id = $2
                 AND status IN ('assigned', 'en_route', 'in_progress')
             ) THEN 'booked'
             ELSE 'available'
           END
       WHERE id = $2`,
      [w.rows[0].end_meter, a.equipment_id]
    );
    if (a.operator_id) {
      await c.query(
        `UPDATE operators
         SET status = 'available'
         WHERE id = $1
           AND status = 'assigned'
           AND NOT EXISTS (
             SELECT 1 FROM booking_assignments
             WHERE operator_id = $1
               AND status IN ('assigned', 'en_route', 'in_progress')
           )`,
        [a.operator_id]
      );
    }

    // Automatically create a straw reaper follow-up booking only if the fleet has a straw reaper.
    let followUpBooking = null;
    const bkRow = (
      await c.query('SELECT * FROM bookings WHERE id = $1', [bookingId])
    ).rows[0];
    if (bkRow && bkRow.equipment_type === 'combine_harvester') {
      const hasStrawReaper = (
        await c.query(
          "SELECT 1 FROM equipment WHERE equipment_type = 'straw_reaper' LIMIT 1"
        )
      ).rows[0];
      const existingFollowUp = hasStrawReaper
        ? (
            await c.query(
              'SELECT id FROM bookings WHERE parent_booking_id = $1 LIMIT 1',
              [bookingId]
            )
          ).rows[0]
        : null;
      if (hasStrawReaper && !existingFollowUp) {
        const nextDate = new Date(bkRow.requested_date);
        nextDate.setDate(nextDate.getDate() + 1);
        const followDate = nextDate.toISOString().slice(0, 10);
        const fuMeta = (
          await c.query(
            `SELECT u.name AS farmer_name, v.name AS village_name
             FROM farmers f
             JOIN users u ON u.id = f.user_id
             LEFT JOIN villages v ON v.id = $2
             WHERE f.id = $1`,
            [bkRow.farmer_id, bkRow.village_id || null]
          )
        ).rows[0];
        const ins = (
          await c.query(
            `INSERT INTO bookings (
               farmer_id, village_id, area_acres, equipment_type, crop,
               requested_date, status, notes, parent_booking_id
             )
             VALUES ($1,$2,$3,'straw_reaper',$4,$5,'pending',$6,$7)
             RETURNING *`,
            [
              bkRow.farmer_id,
              bkRow.village_id || null,
              w.rows[0].actual_area_acres ?? bkRow.area_acres ?? null,
              bkRow.crop || null,
              followDate,
              `Auto follow-up after combine harvester booking #${bookingId}`,
              bookingId,
            ]
          )
        ).rows[0];
        const msg = `नमस्ते ${fuMeta?.farmer_name || 'किसान भाई'}, आपकी स्ट्रॉ रीपर बुकिंग (#${ins.id}) तारीख ${followDate} के लिए स्वतः दर्ज हो गई है। गांव: ${fuMeta?.village_name || '-'}।`;
        followUpBooking = (
          await c.query(
            'UPDATE bookings SET confirmation_message_hi = $1 WHERE id = $2 RETURNING *',
            [msg, ins.id]
          )
        ).rows[0];
      }
    }

    await c.query('COMMIT');

    // Automatically generate invoice as soon as work is completed.
    let invoice = null;
    let invoice_error = null;
    try {
      invoice = await generateBookingInvoice(bookingId, {
        auto_generated: true,
        performed_by: userId,
      });
    } catch (invErr) {
      invoice_error = invErr?.message || 'Could not auto-generate invoice.';
    }

    const finalLog = await getWorkLog(bookingId);

    // Event D: Notify farmer that work is completed and request confirmation (non-blocking).
    try {
      const bMeta = (
        await pool.query(
          `SELECT b.id, b.farmer_id, b.equipment_type, u.name AS farmer_name, u.phone
           FROM bookings b
           JOIN farmers f ON f.id = b.farmer_id
           JOIN users u ON u.id = f.user_id
           WHERE b.id = $1`,
          [bookingId]
        )
      ).rows[0];
      if (bMeta) {
        const parts = [];
        if (finalLog?.actual_area_acres != null) parts.push(`${finalLog.actual_area_acres} acres`);
        if (finalLog?.actual_hours != null) parts.push(`${finalLog.actual_hours} hrs`);
        await notifyFarmerEvent({
          eventType: 'work_completion',
          farmerId: bMeta.farmer_id,
          bookingId: bMeta.id,
          idempotencyKey: `work_completion:booking:${bMeta.id}`,
          data: {
            farmer_name: bMeta.farmer_name,
            phone: bMeta.phone,
            booking_id: bMeta.id,
            equipment_type: bMeta.equipment_type,
            completed_summary: parts.length ? parts.join(', ') : 'Completed',
          },
        });
      }
    } catch (notifErr) {
      console.error('[WhatsApp] Work completion notification skipped:', notifErr?.message);
    }

    return {
      ...finalLog,
      ...(invoice ? { invoice } : {}),
      ...(invoice_error ? { invoice_error } : {}),
      ...(followUpBooking ? { follow_up_booking: followUpBooking } : {}),
    };
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function confirmWork(bookingId, userId = null) {
  const r = await pool.query(
    'UPDATE work_logs SET farmer_confirmed=true WHERE booking_id=$1 AND completed_at IS NOT NULL RETURNING *',
    [bookingId]
  );
  const confirmed = r.rows[0] || null;
  if (!confirmed) return null;

  // Automatically generate invoice on confirmation if not already created during completion.
  let invoice = null;
  try {
    invoice = await generateBookingInvoice(bookingId, {
      auto_generated: true,
      performed_by: userId,
    });
  } catch {
    // Already exists or missing billing data — safe to skip
  }

  return invoice ? { ...confirmed, invoice } : confirmed;
}

export async function farmerOwnsBooking(bookingId, userId) {
  const r = await pool.query(
    'SELECT 1 FROM bookings b JOIN farmers f ON f.id=b.farmer_id WHERE b.id=$1 AND f.user_id=$2',
    [bookingId, userId]
  );
  return Boolean(r.rows[0]);
}

export async function operatorAssignedToBooking(bookingId, userId) {
  const r = await pool.query(
    `SELECT 1
     FROM booking_assignments ba
     JOIN operators o ON o.id = ba.operator_id
     WHERE ba.booking_id = $1
       AND o.user_id = $2
       AND ba.status <> 'cancelled'`,
    [bookingId, userId]
  );
  return Boolean(r.rows[0]);
}

export async function operatorHasActiveAssignment(bookingId, userId) {
  const r = await pool.query(
    `SELECT 1
     FROM booking_assignments ba
     JOIN operators o ON o.id = ba.operator_id
     WHERE ba.booking_id = $1
       AND o.user_id = $2
       AND ba.status IN ('assigned', 'en_route', 'in_progress')`,
    [bookingId, userId]
  );
  return Boolean(r.rows[0]);
}
