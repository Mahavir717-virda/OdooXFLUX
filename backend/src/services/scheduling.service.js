import pool from '../config/db.js';
import { notifyFarmerEvent } from './whatsapp.service.js';

const ACTIVE_ASSIGNMENTS = "('assigned', 'en_route', 'in_progress')";

function conflictError(message) {
  const error = new Error(message);
  error.statusCode = 409;
  return error;
}

async function travelMinutes(client, fromVillageId, toVillageId) {
  if (!fromVillageId || !toVillageId) return 0;
  if (Number(fromVillageId) === Number(toVillageId)) return 0;
  const result = await client.query(
    'SELECT travel_minutes FROM village_travel_times WHERE from_village_id = $1 AND to_village_id = $2',
    [fromVillageId, toVillageId]
  );
  if (!result.rows[0])
    throw conflictError(
      `Travel time is not configured between village ${fromVillageId} and village ${toVillageId}.`
    );
  return result.rows[0].travel_minutes;
}

async function checkAdjacentTravel(
  client,
  column,
  resourceId,
  startTime,
  endTime,
  bookingVillageId,
  label
) {
  const prev = (
    await client.query(
      `SELECT ba.end_time, b.village_id,
              EXTRACT(EPOCH FROM ($2::timestamp - ba.end_time)) / 60 AS gap_minutes
       FROM booking_assignments ba
       JOIN bookings b ON b.id = ba.booking_id
       WHERE ba.${column} = $1
         AND ba.status IN ${ACTIVE_ASSIGNMENTS}
         AND ba.end_time <= $2
       ORDER BY ba.end_time DESC
       LIMIT 1`,
      [resourceId, startTime]
    )
  ).rows[0];
  let requiredFromPrev = 0;
  if (prev) {
    requiredFromPrev = await travelMinutes(client, prev.village_id, bookingVillageId);
    const gapMinutes = Number(prev.gap_minutes);
    if (gapMinutes < requiredFromPrev) {
      throw conflictError(
        `${label} needs ${requiredFromPrev} minutes to travel from the previous village (only ${Math.max(0, Math.floor(gapMinutes))} minutes available).`
      );
    }
  }

  const next = (
    await client.query(
      `SELECT ba.start_time, b.village_id,
              EXTRACT(EPOCH FROM (ba.start_time - $2::timestamp)) / 60 AS gap_minutes
       FROM booking_assignments ba
       JOIN bookings b ON b.id = ba.booking_id
       WHERE ba.${column} = $1
         AND ba.status IN ${ACTIVE_ASSIGNMENTS}
         AND ba.start_time >= $2
       ORDER BY ba.start_time ASC
       LIMIT 1`,
      [resourceId, endTime]
    )
  ).rows[0];
  if (next) {
    const requiredToNext = await travelMinutes(client, bookingVillageId, next.village_id);
    const gapMinutes = Number(next.gap_minutes);
    if (gapMinutes < requiredToNext) {
      throw conflictError(
        `${label} needs ${requiredToNext} minutes to travel to the next village (only ${Math.max(0, Math.floor(gapMinutes))} minutes available).`
      );
    }
  }

  return requiredFromPrev;
}

export async function createAssignment({
  booking_id,
  equipment_id,
  operator_id,
  start_time,
  end_time,
  travel_from_village_id,
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const bookingResult = await client.query(
      'SELECT * FROM bookings WHERE id = $1 FOR UPDATE',
      [booking_id]
    );
    const booking = bookingResult.rows[0];
    if (!booking)
      throw Object.assign(new Error('Booking not found.'), { statusCode: 404 });
    if (['cancelled', 'completed'].includes(booking.status))
      throw conflictError('This booking cannot be assigned.');

    // Resource rows serialize competing manager requests for the same resource.
    const equipmentResult = await client.query(
      'SELECT * FROM equipment WHERE id = $1 FOR UPDATE',
      [equipment_id]
    );
    const equipment = equipmentResult.rows[0];
    if (!equipment)
      throw Object.assign(new Error('Equipment not found.'), { statusCode: 404 });
    if (equipment.equipment_type !== booking.equipment_type)
      throw conflictError('Equipment type does not match the booking.');
    if (['maintenance', 'retired'].includes(equipment.status))
      throw conflictError('Equipment is unavailable.');

    const operatorResult = await client.query(
      'SELECT * FROM operators WHERE id = $1 FOR UPDATE',
      [operator_id]
    );
    const operator = operatorResult.rows[0];
    if (!operator)
      throw Object.assign(new Error('Operator not found.'), { statusCode: 404 });
    if (operator.status !== 'available')
      throw conflictError('Operator is unavailable.');

    const existing = await client.query(
      `SELECT id
       FROM booking_assignments
       WHERE booking_id = $1 AND status IN ${ACTIVE_ASSIGNMENTS}
       FOR UPDATE`,
      [booking_id]
    );
    if (existing.rows.length)
      throw conflictError('The booking already has an active assignment.');

    const equipmentConflict = await client.query(
      `SELECT id
       FROM booking_assignments
       WHERE equipment_id = $3 AND status IN ${ACTIVE_ASSIGNMENTS}
         AND start_time < $2 AND end_time > $1
       LIMIT 1
       FOR UPDATE`,
      [start_time, end_time, equipment_id]
    );
    if (equipmentConflict.rows.length)
      throw conflictError('Equipment is already assigned during this time window.');

    const operatorConflict = await client.query(
      `SELECT id
       FROM booking_assignments
       WHERE operator_id = $3 AND status IN ${ACTIVE_ASSIGNMENTS}
         AND start_time < $2 AND end_time > $1
       LIMIT 1
       FOR UPDATE`,
      [start_time, end_time, operator_id]
    );
    if (operatorConflict.rows.length)
      throw conflictError('Operator is already assigned during this time window.');

    const maintenance = await client.query(
      `SELECT id
       FROM maintenance
       WHERE equipment_id = $1 AND status IN ('pending', 'in_progress')
         AND maintenance_date <= $3::timestamp::date
         AND COALESCE(scheduled_end_date, maintenance_date) >= $2::timestamp::date
       LIMIT 1
       FOR UPDATE`,
      [equipment_id, start_time, end_time]
    );
    if (maintenance.rows.length)
      throw conflictError('Equipment has maintenance scheduled in this time window.');

    const equipmentTravel = await checkAdjacentTravel(
      client,
      'equipment_id',
      equipment_id,
      start_time,
      end_time,
      booking.village_id,
      'Equipment'
    );
    const operatorTravel = await checkAdjacentTravel(
      client,
      'operator_id',
      operator_id,
      start_time,
      end_time,
      booking.village_id,
      'Operator'
    );

    const travel_minutes = travel_from_village_id
      ? await travelMinutes(client, travel_from_village_id, booking.village_id)
      : Math.max(equipmentTravel, operatorTravel);
    const result = await client.query(
      `INSERT INTO booking_assignments (booking_id, equipment_id, operator_id, start_time, end_time, travel_minutes, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'assigned')
       RETURNING *`,
      [booking_id, equipment_id, operator_id, start_time, end_time, travel_minutes]
    );
    await client.query("UPDATE bookings SET status = 'assigned' WHERE id = $1", [
      booking_id,
    ]);
    await client.query(
      "UPDATE equipment SET status = 'booked' WHERE id = $1 AND status = 'available'",
      [equipment_id]
    );
    await client.query('COMMIT');

    const assignment = result.rows[0];
    // Event B: Notify farmer of machine & operator assignment (non-blocking).
    try {
      const meta = (
        await pool.query(
          `SELECT u.name AS farmer_name, u.phone,
                  ou.name AS operator_name
           FROM bookings b
           JOIN farmers f ON f.id = b.farmer_id
           JOIN users u ON u.id = f.user_id
           LEFT JOIN operators o ON o.id = $2
           LEFT JOIN users ou ON ou.id = o.user_id
           WHERE b.id = $1`,
          [booking_id, operator_id || null]
        )
      ).rows[0];
      const d = booking.requested_date instanceof Date
        ? `${booking.requested_date.getFullYear()}-${String(booking.requested_date.getMonth() + 1).padStart(2, '0')}-${String(booking.requested_date.getDate()).padStart(2, '0')}`
        : String(booking.requested_date || '').slice(0, 10);
      const arrival = start_time ? String(start_time).replace('T', ' ').slice(0, 16) : null;
      await notifyFarmerEvent({
        eventType: 'equipment_assignment',
        farmerId: booking.farmer_id,
        bookingId: booking.id,
        idempotencyKey: `equipment_assignment:assignment:${assignment.id}`,
        data: {
          farmer_name: meta?.farmer_name,
          phone: meta?.phone,
          equipment_name: equipment.name,
          operator_name: meta?.operator_name,
          booking_date: d,
          expected_arrival_time: arrival,
        },
      });
    } catch (notifErr) {
      console.error('[WhatsApp] Assignment notification skipped:', notifErr?.message);
    }

    return assignment;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getAssignments({ date, equipment_id, operator_id, booking_id }) {
  const conditions = [];
  const values = [];
  const add = (sql, value) => {
    values.push(value);
    conditions.push(sql.replace('?', `$${values.length}`));
  };
  if (date) add('ba.start_time::date = ?', date);
  if (equipment_id) add('ba.equipment_id = ?', equipment_id);
  if (operator_id) add('ba.operator_id = ?', operator_id);
  if (booking_id) add('ba.booking_id = ?', booking_id);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT ba.*,
            b.village_id,
            v.name AS village_name,
            e.name AS equipment_name,
            u.name AS operator_name
     FROM booking_assignments ba
     JOIN bookings b ON b.id = ba.booking_id
     JOIN equipment e ON e.id = ba.equipment_id
     LEFT JOIN operators o ON o.id = ba.operator_id
     LEFT JOIN users u ON u.id = o.user_id
     LEFT JOIN villages v ON v.id = b.village_id
     ${where}
     ORDER BY ba.start_time`,
    values
  );
  return result.rows;
}

export async function availableEquipment({ start_time, end_time, equipment_type }) {
  const result = await pool.query(
    `SELECT e.*
     FROM equipment e
     WHERE e.status NOT IN ('maintenance', 'retired')
       AND ($3::text IS NULL OR e.equipment_type = $3)
       AND NOT EXISTS (
         SELECT 1
         FROM booking_assignments ba
         WHERE ba.equipment_id = e.id
           AND ba.status IN ${ACTIVE_ASSIGNMENTS}
           AND ba.start_time < $2
           AND ba.end_time > $1
       )
       AND NOT EXISTS (
         SELECT 1
         FROM maintenance m
         WHERE m.equipment_id = e.id
           AND m.status IN ('pending', 'in_progress')
           AND m.maintenance_date <= $2::timestamp::date
           AND COALESCE(m.scheduled_end_date, m.maintenance_date) >= $1::timestamp::date
       )
     ORDER BY e.id`,
    [start_time, end_time, equipment_type || null]
  );
  return result.rows;
}

export async function availableOperators({ start_time, end_time }) {
  const result = await pool.query(
    `SELECT o.id, o.user_id, o.phone, o.status, u.name, u.email
     FROM operators o
     JOIN users u ON u.id = o.user_id
     WHERE o.status = 'available'
       AND NOT EXISTS (
         SELECT 1
         FROM booking_assignments ba
         WHERE ba.operator_id = o.id
           AND ba.status IN ${ACTIVE_ASSIGNMENTS}
           AND ba.start_time < $2
           AND ba.end_time > $1
       )
     ORDER BY o.id`,
    [start_time, end_time]
  );
  return result.rows;
}

export async function listTravelTimes({ from_village_id, to_village_id }) {
  const result = await pool.query(
    `SELECT t.*,
            fv.name AS from_village_name,
            tv.name AS to_village_name
     FROM village_travel_times t
     JOIN villages fv ON fv.id = t.from_village_id
     JOIN villages tv ON tv.id = t.to_village_id
     WHERE ($1::int IS NULL OR t.from_village_id = $1)
       AND ($2::int IS NULL OR t.to_village_id = $2)
     ORDER BY t.from_village_id, t.to_village_id`,
    [from_village_id || null, to_village_id || null]
  );
  return result.rows;
}

export async function upsertTravelTime({
  from_village_id,
  to_village_id,
  travel_minutes,
}) {
  const result = await pool.query(
    `INSERT INTO village_travel_times (from_village_id, to_village_id, travel_minutes)
     VALUES ($1, $2, $3)
     ON CONFLICT (from_village_id, to_village_id)
     DO UPDATE SET travel_minutes = EXCLUDED.travel_minutes,
                   updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [from_village_id, to_village_id, travel_minutes]
  );
  return result.rows[0];
}

export async function listRainfall({ village_id } = {}) {
  const r = await pool.query(
    `SELECT rr.*,
            v.name AS village_name,
            COALESCE(SUM(rr.rainfall_mm) OVER (PARTITION BY rr.village_id), 0) AS accumulated_rainfall_mm
     FROM rainfall_records rr
     JOIN villages v ON v.id = rr.village_id
     WHERE ($1::int IS NULL OR rr.village_id = $1)
     ORDER BY rr.recorded_date DESC, rr.id DESC`,
    [village_id || null]
  );
  return r.rows;
}

export async function rainfall({ village_id, rainfall_mm, recorded_date }) {
  const r = await pool.query(
    'INSERT INTO rainfall_records (village_id,rainfall_mm,recorded_date) VALUES ($1,$2,$3) RETURNING *',
    [village_id, rainfall_mm, recorded_date]
  );
  return r.rows[0];
}

export async function rainfallSummary({ village_id, from_date, to_date }) {
  const r = await pool.query(
    `SELECT v.id AS village_id,
            v.name AS village_name,
            COALESCE(SUM(rr.rainfall_mm), 0) AS accumulated_rainfall_mm
     FROM villages v
     LEFT JOIN rainfall_records rr
       ON rr.village_id = v.id
      AND rr.recorded_date BETWEEN $2 AND $3
     WHERE v.id = $1
     GROUP BY v.id, v.name`,
    [village_id, from_date, to_date]
  );
  if (!r.rows[0]) return null;
  return {
    ...r.rows[0],
    period: { from_date, to_date },
    soybean_threshold_mm: 100,
    meets_soybean_sowing_threshold: Number(r.rows[0].accumulated_rainfall_mm) >= 100,
  };
}
