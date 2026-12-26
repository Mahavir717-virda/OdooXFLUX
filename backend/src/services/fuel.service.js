import pool from '../config/db.js';

export async function recordFuel({
  equipment_id,
  booking_id,
  fuel_litres,
  price_per_litre,
  date,
}) {
  const total = Number(fuel_litres) * Number(price_per_litre);
  const r = await pool.query(
    'INSERT INTO fuel_logs (equipment_id,booking_id,fuel_litres,price_per_litre,total_cost,date) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [equipment_id, booking_id || null, fuel_litres, price_per_litre, total, date || null]
  );
  return r.rows[0];
}

export async function listFuel({ equipment_id, booking_id, equipment_type }) {
  const r = await pool.query(
    `SELECT fl.*,
            e.name AS equipment_name,
            e.equipment_type,
            b.id AS booking_reference
     FROM fuel_logs fl
     JOIN equipment e ON e.id = fl.equipment_id
     LEFT JOIN bookings b ON b.id = fl.booking_id
     WHERE ($1::int IS NULL OR fl.equipment_id = $1)
       AND ($2::int IS NULL OR fl.booking_id = $2)
       AND ($3::text IS NULL OR e.equipment_type = $3)
     ORDER BY fl.date DESC, fl.id DESC`,
    [equipment_id || null, booking_id || null, equipment_type || null]
  );
  return r.rows;
}
