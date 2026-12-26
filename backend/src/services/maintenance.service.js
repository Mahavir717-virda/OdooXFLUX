import pool from '../config/db.js';
import { notifyFarmerEvent } from './whatsapp.service.js';

const fail = (m, c = 409) => Object.assign(new Error(m), { statusCode: c });
const open = "('pending','in_progress')";

export async function createMaintenance(data) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const e = (
      await c.query('SELECT * FROM equipment WHERE id=$1 FOR UPDATE', [data.equipment_id])
    ).rows[0];
    if (!e) throw fail('Equipment not found.', 404);
    const r = await c.query(
      `INSERT INTO maintenance (
         equipment_id,
         maintenance_type,
         description,
         meter_reading,
         cost,
         maintenance_date,
         scheduled_end_date,
         next_service_hours,
         status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        data.equipment_id,
        data.maintenance_type,
        data.description || null,
        data.meter_reading ?? null,
        data.cost ?? 0,
        data.maintenance_date,
        data.scheduled_end_date || null,
        data.next_service_hours ?? null,
        data.status || 'pending',
      ]
    );
    if (data.meter_reading != null)
      await c.query(
        'UPDATE equipment SET meter_reading=GREATEST(meter_reading,$1) WHERE id=$2',
        [data.meter_reading, data.equipment_id]
      );
    if ((data.status || 'pending') !== 'completed')
      await c.query("UPDATE equipment SET status='maintenance' WHERE id=$1", [
        data.equipment_id,
      ]);
    await c.query('COMMIT');
    const created = r.rows[0];

    // Event G: Notify affected farmers when a machine breaks down (non-blocking).
    if (created.maintenance_type === 'breakdown') {
      try {
        const affected = await affectedBookings(created.id);
        for (const b of affected) {
          const reqDate = b.requested_date instanceof Date
            ? `${b.requested_date.getFullYear()}-${String(b.requested_date.getMonth() + 1).padStart(2, '0')}-${String(b.requested_date.getDate()).padStart(2, '0')}`
            : String(b.requested_date || '').slice(0, 10);
          await notifyFarmerEvent({
            eventType: 'machine_breakdown',
            farmerId: b.farmer_id,
            bookingId: b.id,
            maintenanceId: created.id,
            idempotencyKey: `machine_breakdown:maintenance:${created.id}:booking:${b.id}`,
            data: {
              farmer_name: b.farmer_name,
              phone: b.farmer_phone,
              booking_id: b.id,
              equipment_name: b.equipment_name || e.name,
              requested_date: reqDate,
            },
          });
        }
      } catch (notifErr) {
        console.error('[WhatsApp] Breakdown notification skipped:', notifErr?.message);
      }
    }

    return created;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function updateMaintenance(id, data) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const m = (
      await c.query('SELECT * FROM maintenance WHERE id=$1 FOR UPDATE', [id])
    ).rows[0];
    if (!m) throw fail('Maintenance record not found.', 404);
    await c.query('SELECT id FROM equipment WHERE id=$1 FOR UPDATE', [m.equipment_id]);
    const r = await c.query(
      `UPDATE maintenance
       SET maintenance_type = COALESCE($1, maintenance_type),
           description = COALESCE($2, description),
           meter_reading = COALESCE($3, meter_reading),
           cost = COALESCE($4, cost),
           maintenance_date = COALESCE($5, maintenance_date),
           scheduled_end_date = COALESCE($6, scheduled_end_date),
           next_service_hours = COALESCE($7, next_service_hours),
           status = COALESCE($8, status)
       WHERE id = $9
       RETURNING *`,
      [
        data.maintenance_type ?? null,
        data.description ?? null,
        data.meter_reading ?? null,
        data.cost ?? null,
        data.maintenance_date ?? null,
        data.scheduled_end_date ?? null,
        data.next_service_hours ?? null,
        data.status ?? null,
        id,
      ]
    );
    if (r.rows[0].meter_reading != null)
      await c.query(
        'UPDATE equipment SET meter_reading=GREATEST(meter_reading,$1) WHERE id=$2',
        [r.rows[0].meter_reading, m.equipment_id]
      );
    const status = r.rows[0].status;
    if (status === 'completed') {
      const other = await c.query(
        `SELECT 1
         FROM maintenance
         WHERE equipment_id = $1
           AND id <> $2
           AND status IN ${open}`,
        [m.equipment_id, id]
      );
      if (!other.rows.length)
        await c.query(
          `UPDATE equipment
           SET status = CASE
             WHEN EXISTS (
               SELECT 1 FROM booking_assignments
               WHERE equipment_id = $1
                 AND status IN ('assigned', 'en_route', 'in_progress')
             ) THEN 'booked'
             ELSE 'available'
           END
           WHERE id = $1 AND status = 'maintenance'`,
          [m.equipment_id]
        );
    } else
      await c.query("UPDATE equipment SET status='maintenance' WHERE id=$1", [
        m.equipment_id,
      ]);
    await c.query('COMMIT');
    return r.rows[0];
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function listMaintenance({ equipment_id, status, type }) {
  const r = await pool.query(
    `SELECT m.*,
            e.name AS equipment_name,
            e.code AS equipment_code,
            e.meter_reading AS current_meter_reading
     FROM maintenance m
     JOIN equipment e ON e.id = m.equipment_id
     WHERE ($1::int IS NULL OR m.equipment_id = $1)
       AND ($2::text IS NULL OR m.status = $2)
       AND ($3::text IS NULL OR m.maintenance_type = $3)
     ORDER BY m.maintenance_date DESC, m.id DESC`,
    [equipment_id || null, status || null, type || null]
  );
  return r.rows;
}

export async function upcomingServices() {
  const r = await pool.query(
    `SELECT m.*,
            e.name AS equipment_name,
            e.code AS equipment_code,
            e.meter_reading,
            (m.next_service_hours - e.meter_reading) AS hours_until_service,
            (e.meter_reading >= m.next_service_hours) AS is_due
     FROM maintenance m
     JOIN equipment e ON e.id = m.equipment_id
     WHERE m.status = 'completed'
       AND m.next_service_hours IS NOT NULL
     ORDER BY (e.meter_reading >= m.next_service_hours) DESC,
              (m.next_service_hours - e.meter_reading)`
  );
  return r.rows;
}

export async function breakdowns() {
  return listMaintenance({ type: 'breakdown' });
}

export async function affectedBookings(id) {
  const r = await pool.query(
    `SELECT b.*,
            ba.id AS assignment_id,
            ba.start_time,
            ba.end_time,
            e.name AS equipment_name,
            e.code AS equipment_code,
            u.name AS farmer_name,
            u.phone AS farmer_phone
     FROM maintenance m
     JOIN equipment e ON e.id = m.equipment_id
     JOIN booking_assignments ba ON ba.equipment_id = m.equipment_id
     JOIN bookings b ON b.id = ba.booking_id
     JOIN farmers f ON f.id = b.farmer_id
     JOIN users u ON u.id = f.user_id
     WHERE m.id = $1
       AND ba.status IN ('assigned', 'en_route', 'in_progress')
       AND ba.start_time::date <= COALESCE(m.scheduled_end_date, m.maintenance_date)
       AND ba.end_time::date >= m.maintenance_date
     ORDER BY ba.start_time`,
    [id]
  );
  return r.rows;
}

export async function createPart(data) {
  const r = await pool.query(
    `INSERT INTO spare_parts (name, quantity, unit, price, part_code, category, min_stock)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      data.name,
      data.quantity ?? 0,
      data.unit,
      data.price,
      data.part_code || null,
      data.category || null,
      data.min_stock ?? 0,
    ]
  );
  return r.rows[0];
}

export async function listParts() {
  const r = await pool.query('SELECT * FROM spare_parts ORDER BY name,id');
  return r.rows;
}

export async function updatePart(id, data) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const p = (
      await c.query('SELECT * FROM spare_parts WHERE id=$1 FOR UPDATE', [id])
    ).rows[0];
    if (!p) throw fail('Spare part not found.', 404);
    const r = await c.query(
      `UPDATE spare_parts
       SET name = COALESCE($1, name),
           quantity = COALESCE($2, quantity),
           unit = COALESCE($3, unit),
           price = COALESCE($4, price),
           part_code = COALESCE($5, part_code),
           category = COALESCE($6, category),
           min_stock = COALESCE($7, min_stock)
       WHERE id = $8
       RETURNING *`,
      [
        data.name ?? null,
        data.quantity ?? null,
        data.unit ?? null,
        data.price ?? null,
        data.part_code ?? null,
        data.category ?? null,
        data.min_stock ?? null,
        id,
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

export async function usePart(maintenanceId, { spare_part_id, quantity_used }) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const m = (
      await c.query('SELECT id FROM maintenance WHERE id=$1 FOR UPDATE', [maintenanceId])
    ).rows[0];
    if (!m) throw fail('Maintenance record not found.', 404);
    const p = (
      await c.query('SELECT * FROM spare_parts WHERE id=$1 FOR UPDATE', [spare_part_id])
    ).rows[0];
    if (!p) throw fail('Spare part not found.', 404);
    if (Number(p.quantity) < Number(quantity_used))
      throw fail('Insufficient spare-part stock.');
    const used = await c.query(
      `INSERT INTO maintenance_parts (maintenance_id, spare_part_id, quantity_used)
       VALUES ($1, $2, $3)
       ON CONFLICT (maintenance_id, spare_part_id)
       DO UPDATE SET quantity_used = maintenance_parts.quantity_used + EXCLUDED.quantity_used
       RETURNING *`,
      [maintenanceId, spare_part_id, quantity_used]
    );
    await c.query(
      'UPDATE spare_parts SET quantity=quantity-$1 WHERE id=$2',
      [quantity_used, spare_part_id]
    );
    await c.query('COMMIT');
    return used.rows[0];
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function partsUsed(maintenanceId) {
  const r = await pool.query(
    'SELECT mp.*,sp.name AS part_name,sp.unit FROM maintenance_parts mp JOIN spare_parts sp ON sp.id=mp.spare_part_id WHERE mp.maintenance_id=$1',
    [maintenanceId]
  );
  return r.rows;
}
