import pool from '../config/db.js';

export async function createEquipment({
  name,
  equipment_type,
  rental_rate,
  rental_unit,
  meter_reading,
  status,
  code,
  model,
}) {
  const result = await pool.query(
    `INSERT INTO equipment (name, equipment_type, rental_rate, rental_unit, meter_reading, status, code, model)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      name,
      equipment_type,
      rental_rate,
      rental_unit,
      meter_reading ?? 0,
      status || 'available',
      code || null,
      model || null,
    ]
  );
  return result.rows[0];
}

export async function getAllEquipment({ type, status }) {
  const conditions = [];
  const values = [];

  if (type) {
    values.push(type);
    conditions.push(`equipment_type = $${values.length}`);
  }

  if (status) {
    values.push(status);
    conditions.push(`status = $${values.length}`);
  }

  const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  const result = await pool.query(
    `SELECT * FROM equipment ${whereClause} ORDER BY id ASC`,
    values
  );
  return result.rows;
}

export async function getEquipmentById(id) {
  const result = await pool.query('SELECT * FROM equipment WHERE id = $1', [id]);
  return result.rows[0] || null;
}

export async function updateEquipment(id, fields) {
  const result = await pool.query(
    `UPDATE equipment
     SET name = COALESCE($1, name),
         equipment_type = COALESCE($2, equipment_type),
         rental_rate = COALESCE($3, rental_rate),
         rental_unit = COALESCE($4, rental_unit),
         meter_reading = COALESCE($5, meter_reading),
         code = COALESCE($6, code),
         model = COALESCE($7, model)
     WHERE id = $8
     RETURNING *`,
    [
      fields.name || null,
      fields.equipment_type || null,
      fields.rental_rate ?? null,
      fields.rental_unit || null,
      fields.meter_reading ?? null,
      fields.code ?? null,
      fields.model ?? null,
      id,
    ]
  );
  return result.rows[0] || null;
}

export async function updateEquipmentStatus(id, status) {
  const result = await pool.query(
    `UPDATE equipment
     SET status = $1
     WHERE id = $2
     RETURNING *`,
    [status, id]
  );
  return result.rows[0] || null;
}
