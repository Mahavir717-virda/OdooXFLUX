import pool from '../config/db.js';

export async function recordAuditLog({
  action,
  module,
  recordId = null,
  previousValues = null,
  newValues = null,
  reason = null,
  user = null,
  client = pool,
}) {
  try {
    await client.query(
      `INSERT INTO system_audit_logs (
         action, module, record_id, previous_values, new_values, reason, performed_by, performed_by_name
       )
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8)`,
      [
        action,
        module,
        recordId !== null && recordId !== undefined ? String(recordId) : null,
        previousValues ? JSON.stringify(previousValues) : null,
        newValues ? JSON.stringify(newValues) : null,
        reason || null,
        user?.id || null,
        user?.name || user?.email || 'Admin',
      ]
    );
  } catch (err) {
    console.error('[Audit Log Error]:', err.message);
  }
}

export async function listAuditLogs({ module, action, performed_by, from_date, to_date, limit = 100 } = {}) {
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  const r = await pool.query(
    `SELECT *
     FROM system_audit_logs
     WHERE ($1::text IS NULL OR module = $1)
       AND ($2::text IS NULL OR action ILIKE '%' || $2 || '%')
       AND ($3::text IS NULL OR COALESCE(performed_by_name, '') ILIKE '%' || $3 || '%')
       AND ($4::date IS NULL OR created_at::date >= $4::date)
       AND ($5::date IS NULL OR created_at::date <= $5::date)
     ORDER BY created_at DESC, id DESC
     LIMIT $6`,
    [
      module || null,
      action || null,
      performed_by || null,
      from_date || null,
      to_date || null,
      safeLimit,
    ]
  );
  return r.rows;
}
