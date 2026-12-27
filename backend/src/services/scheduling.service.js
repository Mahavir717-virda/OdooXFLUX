import pool from '../config/db.js';
import { notifyFarmerEvent } from './whatsapp.service.js';

const ACTIVE_ASSIGNMENTS = "('assigned', 'en_route', 'in_progress')";
export const TOTAL_OPERATORS = 10;

const FLEET_TYPES = [
  ['tractor', 'Tractor + Rotavator', 1],
  ['seed_drill', 'Seed Drill', 2],
  ['combine_harvester', 'Combine Harvester', 3],
  ['straw_reaper', 'Straw Reaper', 4],
];

export async function getOperatorPoolSummary({ date } = {}) {
  const filterDate = date || null;
  const r = await pool.query(
    `WITH op_state AS (
       SELECT o.id,
              CASE
                WHEN EXISTS (
                  SELECT 1
                  FROM booking_assignments ba
                  WHERE ba.operator_id = o.id
                    AND ba.status IN ${ACTIVE_ASSIGNMENTS}
                    AND ($1::date IS NULL OR (
                      ba.start_time::date <= $1::date
                      AND ba.end_time::date >= $1::date
                    ))
                )
                OR ($1::date IS NULL AND o.status = 'assigned')
                THEN 'busy'
                ELSE 'available'
              END AS live_state
       FROM operators o
       WHERE o.status IN ('available', 'assigned')
     )
     SELECT COUNT(*)::int AS total_operators,
            COUNT(*) FILTER (WHERE live_state = 'busy')::int AS busy_operators,
            COUNT(*) FILTER (WHERE live_state = 'available')::int AS available_operators
     FROM op_state`,
    [filterDate]
  );
  const row = r.rows[0] || { total_operators: 0, busy_operators: 0, available_operators: 0 };
  return {
    total_operators: row.total_operators,
    busy_operators: row.busy_operators,
    available_operators: row.available_operators,
  };
}

export async function getFleetSummary({ date, include_tools } = {}) {
  const filterDate = date || null;
  const includeTools = String(include_tools || '').toLowerCase() === 'true';
  const r = await pool.query(
    `WITH categories(equipment_type, label, sort_order) AS (
       SELECT * FROM (
         VALUES
           ('tractor', 'Tractor + Rotavator', 1),
           ('seed_drill', 'Seed Drill', 2),
           ('combine_harvester', 'Combine Harvester', 3),
           ('straw_reaper', 'Straw Reaper', 4),
           ('sprayer', 'Battery Sprayers', 5),
           ('water_pump', 'Water Pumps', 6)
       ) AS t(equipment_type, label, sort_order)
       WHERE $2::boolean = TRUE OR t.equipment_type IN ('tractor', 'seed_drill', 'combine_harvester', 'straw_reaper')
     ),
     eq_state AS (
       SELECT e.id,
              e.equipment_type,
              e.rental_rate,
              e.rental_unit,
              CASE
                WHEN (
                  ($1::date IS NULL AND e.status = 'maintenance')
                  OR ($1::date IS NOT NULL AND (
                    EXISTS (
                      SELECT 1 FROM maintenance m
                      WHERE m.equipment_id = e.id
                        AND m.status IN ('pending', 'in_progress')
                        AND m.maintenance_date <= $1::date
                        AND (
                          m.scheduled_end_date IS NULL
                          OR m.scheduled_end_date >= $1::date
                        )
                    )
                    OR (
                      e.status = 'maintenance'
                      AND NOT EXISTS (
                        SELECT 1 FROM maintenance m
                        WHERE m.equipment_id = e.id
                          AND m.status IN ('pending', 'in_progress')
                      )
                    )
                  ))
                ) THEN 'maintenance'
                WHEN EXISTS (
                    SELECT 1 FROM booking_assignments ba
                    WHERE ba.equipment_id = e.id
                      AND ba.status IN ${ACTIVE_ASSIGNMENTS}
                      AND ($1::date IS NULL OR (
                        ba.start_time::date <= $1::date
                        AND ba.end_time::date >= $1::date
                      ))
                  )
                  OR ($1::date IS NULL AND e.status IN ('booked', 'in_use'))
                  THEN 'busy'
                ELSE 'available'
              END AS live_state
       FROM equipment e
       WHERE e.status <> 'retired'
         AND ($2::boolean = TRUE OR e.equipment_type IN ('tractor', 'seed_drill', 'combine_harvester', 'straw_reaper'))
     )
     SELECT c.equipment_type,
            c.label,
            COUNT(e.id)::int AS total,
            COUNT(e.id) FILTER (WHERE e.live_state = 'available')::int AS available,
            COUNT(e.id) FILTER (WHERE e.live_state = 'busy')::int AS busy,
            COUNT(e.id) FILTER (WHERE e.live_state = 'maintenance')::int AS maintenance,
            MIN(e.rental_rate)::float8 AS min_rate,
            MAX(e.rental_rate)::float8 AS max_rate,
            (ARRAY_AGG(e.rental_unit ORDER BY e.id ASC) FILTER (WHERE e.rental_unit IS NOT NULL))[1] AS rental_unit
     FROM categories c
     LEFT JOIN eq_state e ON e.equipment_type = c.equipment_type
     GROUP BY c.equipment_type, c.label, c.sort_order
     ORDER BY c.sort_order`,
    [filterDate, includeTools]
  );
  return r.rows;
}

export async function getSchedulingSummary({ date } = {}) {
  const filterDate = date || null;
  const [fleet, operators] = await Promise.all([
    getFleetSummary({ date: filterDate }),
    getOperatorPoolSummary({ date: filterDate }),
  ]);
  return {
    date: filterDate,
    updated_at: new Date().toISOString(),
    fleet: fleet.length
      ? fleet
      : FLEET_TYPES.map(([equipment_type, label]) => ({
          equipment_type,
          label,
          total: 0,
          available: 0,
          busy: 0,
          maintenance: 0,
        })),
    operators,
  };
}

function conflictError(message) {
  const error = new Error(message);
  error.statusCode = 409;
  return error;
}

async function travelMinutes(client, fromVillageId, toVillageId) {
  if (!fromVillageId || !toVillageId) return 0;
  if (Number(fromVillageId) === Number(toVillageId)) return 0;
  const result = await client.query(
    `SELECT travel_minutes
     FROM village_travel_times
     WHERE (from_village_id = $1 AND to_village_id = $2)
        OR (from_village_id = $2 AND to_village_id = $1)
     LIMIT 1`,
    [fromVillageId, toVillageId]
  );
  if (!result.rows[0]) {
    const namesRes = await client.query(
      'SELECT id, name FROM villages WHERE id IN ($1, $2)',
      [fromVillageId, toVillageId]
    );
    const byId = Object.fromEntries(namesRes.rows.map((v) => [Number(v.id), v.name]));
    const fromName = byId[Number(fromVillageId)] || `Village #${fromVillageId}`;
    const toName = byId[Number(toVillageId)] || `Village #${toVillageId}`;
    throw conflictError(
      `No travel time is saved between ${fromName} and ${toName}. Please leave "Travel From Village" blank or choose a resource not already scheduled in ${fromName}.`
    );
  }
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

    // Enforce live active operator availability (exclude on_leave / inactive operators).
    const [poolTotalResult, poolBusyResult] = await Promise.all([
      client.query(
        "SELECT COUNT(*)::int AS total_count FROM operators WHERE status IN ('available', 'assigned')"
      ),
      client.query(
        `SELECT COUNT(DISTINCT operator_id)::int AS busy_count
         FROM booking_assignments
         WHERE operator_id IS NOT NULL
           AND status IN ${ACTIVE_ASSIGNMENTS}`
      ),
    ]);
    const totalOps = poolTotalResult.rows[0]?.total_count ?? 0;
    const busyCount = poolBusyResult.rows[0]?.busy_count || 0;
    if (totalOps === 0) {
      throw conflictError(
        'Cannot schedule booking: no active operators are available right now.'
      );
    }
    if (busyCount >= totalOps) {
      throw conflictError(
        `Cannot schedule booking: all ${totalOps} active operators are currently assigned. Wait until a job is completed or cancelled.`
      );
    }

    let resolvedOperatorId = operator_id || null;
    if (resolvedOperatorId) {
      const operatorResult = await client.query(
        'SELECT * FROM operators WHERE id = $1 FOR UPDATE',
        [resolvedOperatorId]
      );
      const operator = operatorResult.rows[0];
      if (!operator)
        throw Object.assign(new Error('Operator not found.'), { statusCode: 404 });
      if (operator.status !== 'available')
        throw conflictError('Operator is unavailable.');

      // Strict rule: an operator can only have ONE active task at a time.
      const activeTask = await client.query(
        `SELECT id, booking_id
         FROM booking_assignments
         WHERE operator_id = $1 AND status IN ${ACTIVE_ASSIGNMENTS}
         LIMIT 1
         FOR UPDATE`,
        [resolvedOperatorId]
      );
      if (activeTask.rows.length) {
        throw conflictError(
          `Operator already has an active task (Booking #${activeTask.rows[0].booking_id}). Complete or cancel it before assigning another job.`
        );
      }
    } else {
      // Auto-pick the first free operator with NO active task at all.
      const freeOp = await client.query(
        `SELECT o.id
         FROM operators o
         WHERE o.status = 'available'
           AND NOT EXISTS (
             SELECT 1
             FROM booking_assignments ba
             WHERE ba.operator_id = o.id
               AND ba.status IN ${ACTIVE_ASSIGNMENTS}
           )
         ORDER BY o.id ASC
         LIMIT 1
         FOR UPDATE`
      );
      resolvedOperatorId = freeOp.rows[0]?.id || null;
      if (!resolvedOperatorId) {
        throw conflictError(
          'Cannot schedule booking: no operators are currently available. Every active operator already has an assigned job.'
        );
      }
    }

    operator_id = resolvedOperatorId;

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

    if (operator_id) {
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
    }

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
    const operatorTravel = operator_id
      ? await checkAdjacentTravel(
          client,
          'operator_id',
          operator_id,
          start_time,
          end_time,
          booking.village_id,
          'Operator'
        )
      : 0;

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
    if (operator_id) {
      await client.query(
        "UPDATE operators SET status = 'assigned' WHERE id = $1 AND status = 'available'",
        [operator_id]
      );
    }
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
            b.equipment_type,
            b.area_acres,
            fu.name AS farmer_name,
            v.name AS village_name,
            e.name AS equipment_name,
            e.code AS equipment_code,
            u.name AS operator_name
     FROM booking_assignments ba
     JOIN bookings b ON b.id = ba.booking_id
     LEFT JOIN farmers f ON f.id = b.farmer_id
     LEFT JOIN users fu ON fu.id = f.user_id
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

export async function availableOperators() {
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
       )
     ORDER BY o.id`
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
