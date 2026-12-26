import pool from '../config/db.js';
import { getSettings } from './settings.service.js';

const error = (m, c = 409) => Object.assign(new Error(m), { statusCode: c });

export async function checkout(data) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const e = (
      await c.query('SELECT * FROM equipment WHERE id=$1 FOR UPDATE', [data.equipment_id])
    ).rows[0];
    if (!e) throw error('Equipment not found.', 404);
    if (!['sprayer', 'water_pump'].includes(e.equipment_type))
      throw error('Only battery sprayers and water pumps can be rented as small tools.', 400);
    if (e.status !== 'available') throw error('Tool is not available.');
    const settings = await getSettings(c);
    const defaultDeposit = Number(settings?.default_deposit_amount ?? 1000);
    const rate = data.daily_rate ?? e.rental_rate ?? 300;
    const r = await c.query(
      `INSERT INTO tool_rentals (
         farmer_id,
         equipment_id,
         checkout_date,
         expected_return_date,
         deposit_amount,
         daily_rate,
         rental_amount,
         condition_before,
         status
       )
       VALUES (
         $1,
         $2,
         $3,
         $4,
         $5,
         $6,
         ROUND(COALESCE($7::numeric, $6::numeric * GREATEST(1, $4::date - $3::date)), 2),
         $8,
         'checked_out'
       )
       RETURNING *`,
      [
        data.farmer_id,
        data.equipment_id,
        data.checkout_date,
        data.expected_return_date,
        data.deposit_amount ?? defaultDeposit,
        rate,
        data.rental_amount ?? null,
        data.condition_before || null,
      ]
    );
    await c.query("UPDATE equipment SET status='booked' WHERE id=$1", [
      data.equipment_id,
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

export async function returnTool(id, data) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const rental = (
      await c.query(
        `SELECT tr.*, e.id AS eid
         FROM tool_rentals tr
         JOIN equipment e ON e.id = tr.equipment_id
         WHERE tr.id = $1
         FOR UPDATE OF tr, e`,
        [id]
      )
    ).rows[0];
    if (!rental) throw error('Tool rental not found.', 404);
    if (rental.status !== 'checked_out' && rental.status !== 'overdue')
      throw error('Tool has already been returned.');
    if (new Date(data.actual_return_date) < new Date(rental.checkout_date))
      throw error('actual_return_date cannot be before checkout_date.', 400);
    const r = await c.query(
      `UPDATE tool_rentals
       SET actual_return_date = $1,
           condition_after = $2,
           late_fee = ROUND(COALESCE($3::numeric, GREATEST(0, $1::date - expected_return_date) * daily_rate), 2),
           damage_deduction = $4,
           refund_amount = GREATEST(
             0,
             deposit_amount
               - ROUND(COALESCE($3::numeric, GREATEST(0, $1::date - expected_return_date) * daily_rate), 2)
               - $4::numeric
           ),
           status = 'returned'
       WHERE id = $5
       RETURNING *`,
      [
        data.actual_return_date,
        data.condition_after || null,
        data.late_fee ?? null,
        data.damage_deduction ?? 0,
        id,
      ]
    );
    await c.query("UPDATE equipment SET status='available' WHERE id=$1 AND status='booked'", [
      rental.eid,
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

export async function listRentals({ status, farmer_id, farmer_user_id }) {
  const r = await pool.query(
    `SELECT tr.*,
            e.name AS equipment_name,
            e.equipment_type,
            u.name AS farmer_name
     FROM tool_rentals tr
     JOIN equipment e ON e.id = tr.equipment_id
     JOIN farmers f ON f.id = tr.farmer_id
     JOIN users u ON u.id = f.user_id
     WHERE ($1::text IS NULL OR tr.status = $1)
       AND ($2::int IS NULL OR tr.farmer_id = $2)
       AND ($3::int IS NULL OR f.user_id = $3)
     ORDER BY tr.checkout_date DESC`,
    [status || null, farmer_id || null, farmer_user_id || null]
  );
  return r.rows;
}

export async function overdue() {
  const r = await pool.query(
    `UPDATE tool_rentals
     SET status = 'overdue'
     WHERE status = 'checked_out'
       AND expected_return_date < CURRENT_DATE
     RETURNING id`
  );
  return listRentals({ status: 'overdue' });
}
