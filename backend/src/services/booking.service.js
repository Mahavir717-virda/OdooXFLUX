import pool from '../config/db.js';
import { notifyFarmerEvent } from './whatsapp.service.js';
import { RENTAL_BY_TYPE } from '../config/rentalCatalog.js';

const bookingSelect = `
  SELECT b.*, f.user_id AS farmer_user_id, u.name AS farmer_name, u.phone AS farmer_phone, v.name AS village_name,
    (
      SELECT COALESCE(json_agg(
        json_build_object(
          'id', bi.id,
          'equipment_type', bi.equipment_type,
          'label', bi.label,
          'unit_rate', bi.unit_rate,
          'billing_unit', bi.billing_unit,
          'quantity', bi.quantity
        ) ORDER BY bi.id
      ), '[]'::json)
      FROM booking_items bi
      WHERE bi.booking_id = b.id
    ) AS rental_items,
    (
      SELECT json_build_object('group_id', fg.id, 'group_name', fg.name, 'special_rate', ro.special_rate)
      FROM farmer_group_members fgm
      JOIN farmer_groups fg ON fg.id = fgm.group_id
      JOIN rate_overrides ro ON ro.group_id = fg.id AND ro.equipment_type = b.equipment_type
      WHERE fgm.farmer_id = b.farmer_id
      ORDER BY fg.id
      LIMIT 1
    ) AS applicable_rate_override
  FROM bookings b
  JOIN farmers f ON f.id = b.farmer_id
  JOIN users u ON u.id = f.user_id
  LEFT JOIN villages v ON v.id = b.village_id`;

const EQUIPMENT_HI = {
  tractor: 'ट्रैक्टर',
  seed_drill: 'सीड ड्रिल',
  combine_harvester: 'कंबाइन हार्वेस्टर',
  straw_reaper: 'स्ट्रॉ रीपर',
  rotavator: 'रोटावेटर',
  sprayer: 'स्प्रेयर',
  water_pump: 'वॉटर पंप',
};

const CROP_HI = {
  soybean: 'सोयाबीन',
  wheat: 'गेहूं',
};

function formatLocalDate(val) {
  if (!val) return '-';
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

export function buildHindiConfirmation(booking, farmerName, villageName) {
  const equip = EQUIPMENT_HI[booking.equipment_type] || booking.equipment_type;
  const crop = CROP_HI[String(booking.crop || '').toLowerCase()] || booking.crop || '-';
  const date = formatLocalDate(booking.requested_date);
  const area = booking.area_acres != null ? `${booking.area_acres} एकड़` : '-';
  return `नमस्ते ${farmerName || 'किसान भाई'}, आपकी ${equip} बुकिंग (#${booking.id}) तारीख ${date} (${area}, फसल: ${crop}) के लिए दर्ज हो गई है। गांव: ${villageName || '-'}।`;
}

async function attachConfirmationMessage(client, booking) {
  const meta = (
    await client.query(
      `SELECT u.name AS farmer_name, v.name AS village_name
       FROM farmers f
       JOIN users u ON u.id = f.user_id
       LEFT JOIN villages v ON v.id = $2
       WHERE f.id = $1`,
      [booking.farmer_id, booking.village_id || null]
    )
  ).rows[0];
  const msg = buildHindiConfirmation(booking, meta?.farmer_name, meta?.village_name);
  const updated = (
    await client.query(
      'UPDATE bookings SET confirmation_message_hi = $1 WHERE id = $2 RETURNING *',
      [msg, booking.id]
    )
  ).rows[0];
  return updated;
}

export async function getBookingByVoiceCallSid(callSid) {
  if (!callSid) return null;
  const result = await pool.query(`${bookingSelect} WHERE b.voice_call_sid = $1`, [callSid]);
  return result.rows[0] || null;
}

export async function createBooking(data) {
  if (data.voice_call_sid) {
    const existing = await getBookingByVoiceCallSid(data.voice_call_sid);
    if (existing) return existing;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO bookings
        (farmer_id, village_id, area_acres, equipment_type, crop, requested_date, notes, voice_note_url, parent_booking_id, voice_call_sid, voice_transcript)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        data.farmer_id,
        data.village_id || null,
        data.area_acres ?? null,
        data.equipment_type,
        data.crop,
        data.requested_date,
        data.notes || null,
        data.voice_note_url || null,
        data.parent_booking_id || null,
        data.voice_call_sid || null,
        data.voice_transcript || null,
      ]
    );
    const booking = await attachConfirmationMessage(client, result.rows[0]);

    // Insert trusted multi-rental items in the same transaction
    const types = Array.isArray(data.equipment_types) && data.equipment_types.length
      ? [...new Set(data.equipment_types)]
      : [data.equipment_type];
    const rentalItems = [];
    for (const eqType of types) {
      const cat = RENTAL_BY_TYPE[eqType];
      const itemRes = await client.query(
        `INSERT INTO booking_items (booking_id, equipment_type, label, unit_rate, billing_unit, quantity)
         VALUES ($1, $2, $3, $4, $5, 1)
         RETURNING id, equipment_type, label, unit_rate, billing_unit, quantity`,
        [
          booking.id,
          eqType,
          cat ? cat.label : eqType,
          cat ? cat.rate : 0,
          cat ? cat.billing_unit : 'hour',
        ]
      );
      rentalItems.push(itemRes.rows[0]);
    }
    booking.rental_items = rentalItems;

    await client.query('COMMIT');

    // Event A: Send WhatsApp booking notification immediately on creation (pending or confirmed).
    if (['pending', 'confirmed'].includes(booking.status)) {
      const meta = (
        await pool.query(
          `SELECT u.name AS farmer_name, u.phone, v.name AS village_name
           FROM farmers f JOIN users u ON u.id = f.user_id
           LEFT JOIN villages v ON v.id = $2
           WHERE f.id = $1`,
          [booking.farmer_id, booking.village_id || null]
        )
      ).rows[0];
      await notifyFarmerEvent({
        eventType: 'booking_confirmation',
        farmerId: booking.farmer_id,
        bookingId: booking.id,
        idempotencyKey: `booking_confirmation:booking:${booking.id}:${booking.status}`,
        data: {
          farmer_name: meta?.farmer_name,
          phone: meta?.phone,
          booking_id: booking.id,
          equipment_type: booking.equipment_type,
          village_name: meta?.village_name,
          requested_date: formatLocalDate(booking.requested_date),
          status: booking.status,
        },
      });
    }
    return booking;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function createBulkBookings({
  farmer_ids,
  village_id,
  equipment_type,
  crop,
  requested_date,
  area_acres,
  notes,
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const created = [];
    for (const farmerId of farmer_ids) {
      const result = await client.query(
        `INSERT INTO bookings
          (farmer_id, village_id, area_acres, equipment_type, crop, requested_date, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING *`,
        [
          farmerId,
          village_id || null,
          area_acres ?? null,
          equipment_type,
          crop || null,
          requested_date,
          notes || null,
        ]
      );
      created.push(await attachConfirmationMessage(client, result.rows[0]));
    }
    await client.query('COMMIT');
    return created;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function listBookings(filters = {}) {
  const conditions = [];
  const values = [];
  const add = (column, value) => {
    values.push(value);
    conditions.push(`${column} = $${values.length}`);
  };
  if (filters.date) add('b.requested_date', filters.date);
  if (filters.village_id) add('b.village_id', filters.village_id);
  if (filters.farmer_id) add('b.farmer_id', filters.farmer_id);
  if (filters.equipment_type) add('b.equipment_type', filters.equipment_type);
  if (filters.status) add('b.status', filters.status);
  if (filters.farmer_user_id) add('f.user_id', filters.farmer_user_id);
  if (filters.operator_user_id) {
    values.push(filters.operator_user_id);
    conditions.push(
      `EXISTS (
         SELECT 1
         FROM booking_assignments ba
         JOIN operators o ON o.id = ba.operator_id
         WHERE ba.booking_id = b.id
           AND o.user_id = $${values.length}
           AND ba.status <> 'cancelled'
       )`
    );
  }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  // First-come first-served by recorded request date; requested service date is
  // the transparent secondary key when requests arrive on the same date.
  const result = await pool.query(
    `${bookingSelect}${where} ORDER BY b.booking_date ASC, b.requested_date ASC, b.id ASC`,
    values
  );
  return result.rows;
}

export async function getFarmerIdByUserId(userId) {
  const r = await pool.query('SELECT id FROM farmers WHERE user_id = $1 LIMIT 1', [userId]);
  return r.rows[0]?.id || null;
}

export async function getBookingById(id) {
  const result = await pool.query(`${bookingSelect} WHERE b.id = $1`, [id]);
  if (!result.rows[0]) return null;
  const assignments = await pool.query(
    `SELECT ba.*, e.name AS equipment_name, e.equipment_type, o.user_id AS operator_user_id, u.name AS operator_name
     FROM booking_assignments ba
     JOIN equipment e ON e.id = ba.equipment_id
     LEFT JOIN operators o ON o.id = ba.operator_id
     LEFT JOIN users u ON u.id = o.user_id
     WHERE ba.booking_id = $1
     ORDER BY ba.start_time`,
    [id]
  );
  return { ...result.rows[0], assignments: assignments.rows };
}

export async function updateBooking(id, fields) {
  const client = await pool.connect();
  let prev;
  let updated;
  try {
    await client.query('BEGIN');
    prev = (
      await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [id])
    ).rows[0];

    const result = await client.query(
      `UPDATE bookings SET
         village_id = COALESCE($1, village_id),
         area_acres = COALESCE($2, area_acres),
         equipment_type = COALESCE($3, equipment_type),
         crop = COALESCE($4, crop),
         requested_date = COALESCE($5, requested_date),
         notes = COALESCE($6, notes),
         voice_note_url = COALESCE($7, voice_note_url),
         status = COALESCE($8, status)
       WHERE id = $9 AND status NOT IN ('cancelled', 'completed')
       RETURNING *`,
      [
        fields.village_id ?? null,
        fields.area_acres ?? null,
        fields.equipment_type ?? null,
        fields.crop ?? null,
        fields.requested_date ?? null,
        fields.notes ?? null,
        fields.voice_note_url ?? null,
        fields.status ?? null,
        id,
      ]
    );
    updated = result.rows[0] || null;

    if (updated && Array.isArray(fields.equipment_types) && fields.equipment_types.length > 0) {
      const types = [...new Set(fields.equipment_types.map((t) => String(t).toLowerCase()))];
      await client.query('DELETE FROM booking_items WHERE booking_id = $1', [id]);
      const rentalItems = [];
      for (const eqType of types) {
        const cat = RENTAL_BY_TYPE[eqType];
        const itemRes = await client.query(
          `INSERT INTO booking_items (booking_id, equipment_type, label, unit_rate, billing_unit, quantity)
           VALUES ($1, $2, $3, $4, $5, 1)
           RETURNING id, equipment_type, label, unit_rate, billing_unit, quantity`,
          [
            id,
            eqType,
            cat ? cat.label : eqType,
            cat ? cat.rate : 0,
            cat ? cat.billing_unit : 'hour',
          ]
        );
        rentalItems.push(itemRes.rows[0]);
      }
      updated.rental_items = rentalItems;
    } else if (updated) {
      const existingItems = await client.query(
        `SELECT id, equipment_type, label, unit_rate, billing_unit, quantity
         FROM booking_items
         WHERE booking_id = $1
         ORDER BY id`,
        [id]
      );
      updated.rental_items = existingItems.rows;
    }

    // Keep the assignment calendar in step with terminal/active booking states.
    if (updated && fields.status === 'in_progress') {
      await client.query(
        "UPDATE booking_assignments SET status = 'in_progress' WHERE booking_id = $1 AND status IN ('assigned', 'en_route')",
        [id]
      );
    }
    if (updated && fields.status === 'completed') {
      await client.query(
        "UPDATE booking_assignments SET status = 'completed' WHERE booking_id = $1 AND status IN ('assigned', 'en_route', 'in_progress')",
        [id]
      );
    }

    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }

  // WhatsApp notifications (non-blocking — never fails the booking update).
  if (updated && prev) {
    const prevDate = formatLocalDate(prev.requested_date);
    const nextDate = formatLocalDate(updated.requested_date);
    const dateChanged = fields.requested_date && prevDate !== nextDate;
    const newlyConfirmed = fields.status === 'confirmed' && prev.status !== 'confirmed';

    if (newlyConfirmed || dateChanged) {
      const meta = (
        await pool.query(
          `SELECT u.name AS farmer_name, u.phone, v.name AS village_name
           FROM farmers f JOIN users u ON u.id = f.user_id
           LEFT JOIN villages v ON v.id = $2
           WHERE f.id = $1`,
          [updated.farmer_id, updated.village_id || null]
        )
      ).rows[0];

      // Event A: Booking confirmation
      if (newlyConfirmed) {
        await notifyFarmerEvent({
          eventType: 'booking_confirmation',
          farmerId: updated.farmer_id,
          bookingId: updated.id,
          idempotencyKey: `booking_confirmation:booking:${updated.id}:confirmed`,
          data: {
            farmer_name: meta?.farmer_name,
            phone: meta?.phone,
            booking_id: updated.id,
            equipment_type: updated.equipment_type,
            village_name: meta?.village_name,
            requested_date: nextDate,
            status: updated.status,
          },
        });
      }

      // Event C: Booking date change
      if (dateChanged) {
        await notifyFarmerEvent({
          eventType: 'booking_change',
          farmerId: updated.farmer_id,
          bookingId: updated.id,
          idempotencyKey: `booking_change:booking:${updated.id}:date:${nextDate}`,
          data: {
            farmer_name: meta?.farmer_name,
            phone: meta?.phone,
            booking_id: updated.id,
            change_summary: `Date changed from ${prevDate} to ${nextDate}`,
            requested_date: nextDate,
          },
        });
      }
    }
  }

  return updated;
}

export async function cancelBooking(id) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const booking = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [id]);
    if (!booking.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }
    if (booking.rows[0].status === 'completed') {
      const error = new Error('Completed bookings cannot be cancelled.');
      error.statusCode = 409;
      throw error;
    }
    const released = await client.query(
      "UPDATE booking_assignments SET status = 'cancelled' WHERE booking_id = $1 AND status IN ('assigned', 'en_route', 'in_progress') RETURNING equipment_id, operator_id",
      [id]
    );
    for (const row of released.rows) {
      await client.query(
        `UPDATE equipment
         SET status = 'available'
         WHERE id = $1
           AND status IN ('booked', 'in_use')
           AND NOT EXISTS (
             SELECT 1 FROM booking_assignments
             WHERE equipment_id = $1
               AND status IN ('assigned', 'en_route', 'in_progress')
           )`,
        [row.equipment_id]
      );
      if (row.operator_id) {
        await client.query(
          `UPDATE operators
           SET status = 'available'
           WHERE id = $1
             AND status = 'assigned'
             AND NOT EXISTS (
               SELECT 1 FROM booking_assignments
               WHERE operator_id = $1
                 AND status IN ('assigned', 'en_route', 'in_progress')
             )`,
          [row.operator_id]
        );
      }
    }
    const result = await client.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING *",
      [id]
    );
    await client.query('COMMIT');
    const cancelled = result.rows[0];
    try {
      const meta = (
        await pool.query(
          `SELECT u.name AS farmer_name, u.phone, v.name AS village_name
           FROM farmers f JOIN users u ON u.id = f.user_id
           LEFT JOIN villages v ON v.id = $2
           WHERE f.id = $1`,
          [cancelled.farmer_id, cancelled.village_id || null]
        )
      ).rows[0];
      await notifyFarmerEvent({
        eventType: 'booking_change',
        farmerId: cancelled.farmer_id,
        bookingId: cancelled.id,
        idempotencyKey: `booking_change:booking:${cancelled.id}:cancelled`,
        data: {
          farmer_name: meta?.farmer_name,
          phone: meta?.phone,
          booking_id: cancelled.id,
          change_summary: 'आपकी बुकिंग रद्द कर दी गई है',
          requested_date: formatLocalDate(cancelled.requested_date),
        },
      });
    } catch (notifErr) {
      console.error('[WhatsApp] Cancellation notification skipped:', notifErr?.message);
    }
    return cancelled;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function farmerOwnsProfile(farmerId, userId) {
  const result = await pool.query(
    'SELECT 1 FROM farmers WHERE id = $1 AND user_id = $2',
    [farmerId, userId]
  );
  return Boolean(result.rows[0]);
}

export async function farmerOwnsBooking(bookingId, userId) {
  const result = await pool.query(
    `SELECT 1
     FROM bookings b
     JOIN farmers f ON f.id = b.farmer_id
     WHERE b.id = $1 AND f.user_id = $2`,
    [bookingId, userId]
  );
  return Boolean(result.rows[0]);
}

export async function operatorAssignedToBooking(bookingId, userId) {
  const result = await pool.query(
    `SELECT 1
     FROM booking_assignments ba
     JOIN operators o ON o.id = ba.operator_id
     WHERE ba.booking_id = $1
       AND o.user_id = $2
       AND ba.status <> 'cancelled'`,
    [bookingId, userId]
  );
  return Boolean(result.rows[0]);
}

export async function getPendingBookings() {
  // Scheduling priority order:
  // 1) Manual priority approved first
  // 2) Nearest requested date
  // 3) Largest field area (acres)
  const result = await pool.query(
    `${bookingSelect}
     WHERE b.status = 'pending'
     ORDER BY b.priority_approved DESC,
              b.requested_date ASC,
              COALESCE(b.area_acres, 0) DESC,
              b.id ASC`
  );
  return result.rows;
}

export async function setBookingPriority(
  id,
  { priority_approved, priority_reason, approved_by }
) {
  const result = await pool.query(
    `UPDATE bookings
     SET priority_approved = $1,
         priority_reason = $2,
         priority_approved_by = $3
     WHERE id = $4
     RETURNING *`,
    [priority_approved, priority_reason || null, approved_by || null, id]
  );
  return result.rows[0] || null;
}
