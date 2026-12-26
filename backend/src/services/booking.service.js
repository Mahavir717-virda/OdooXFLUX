import pool from '../config/db.js';

const bookingSelect = `
  SELECT b.*, f.user_id AS farmer_user_id, u.name AS farmer_name, u.phone AS farmer_phone, v.name AS village_name,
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

export async function createBooking(data) {
  const result = await pool.query(
    `INSERT INTO bookings
      (farmer_id, village_id, area_acres, equipment_type, crop, requested_date, request_source, notes, voice_note_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [
      data.farmer_id,
      data.village_id || null,
      data.area_acres ?? null,
      data.equipment_type,
      data.crop,
      data.requested_date,
      data.request_source,
      data.notes || null,
      data.voice_note_url || null,
    ]
  );
  return result.rows[0];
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
  const result = await pool.query(
    `UPDATE bookings SET
       village_id = COALESCE($1, village_id),
       area_acres = COALESCE($2, area_acres),
       equipment_type = COALESCE($3, equipment_type),
       crop = COALESCE($4, crop),
       requested_date = COALESCE($5, requested_date),
       request_source = COALESCE($6, request_source),
       notes = COALESCE($7, notes),
       voice_note_url = COALESCE($8, voice_note_url),
       status = COALESCE($9, status)
     WHERE id = $10 AND status NOT IN ('cancelled', 'completed')
     RETURNING *`,
    [
      fields.village_id ?? null,
      fields.area_acres ?? null,
      fields.equipment_type ?? null,
      fields.crop ?? null,
      fields.requested_date ?? null,
      fields.request_source ?? null,
      fields.notes ?? null,
      fields.voice_note_url ?? null,
      fields.status ?? null,
      id,
    ]
  );
  // Keep the assignment calendar in step with terminal/active booking states.
  if (result.rows[0] && fields.status === 'in_progress') {
    await pool.query(
      "UPDATE booking_assignments SET status = 'in_progress' WHERE booking_id = $1 AND status IN ('assigned', 'en_route')",
      [id]
    );
  }
  if (result.rows[0] && fields.status === 'completed') {
    await pool.query(
      "UPDATE booking_assignments SET status = 'completed' WHERE booking_id = $1 AND status IN ('assigned', 'en_route', 'in_progress')",
      [id]
    );
  }
  return result.rows[0] || null;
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
    await client.query(
      "UPDATE booking_assignments SET status = 'cancelled' WHERE booking_id = $1 AND status IN ('assigned', 'en_route', 'in_progress')",
      [id]
    );
    const result = await client.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING *",
      [id]
    );
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getPendingBookings() {
  // This is deliberately chronological; approved priority is exposed, never silently reordered.
  return listBookings({ status: 'pending' });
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
