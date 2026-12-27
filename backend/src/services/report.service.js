import pool from '../config/db.js';
import { getTodayIST } from '../utils/validate.js';

const one = async (sql, values = []) => (await pool.query(sql, values)).rows;

function getSeasonRange(season) {
  const year = new Date().getFullYear();
  const s = String(season || '').trim().toLowerCase();
  if (s === 'kharif') return { from: `${year}-06-01`, to: `${year}-10-31` };
  if (s === 'rabi') return { from: `${year - 1}-11-01`, to: `${year}-03-31` };
  if (s === 'zaid') return { from: `${year}-04-01`, to: `${year}-05-31` };
  return null;
}

function daysBetweenInclusive(fromStr, toStr) {
  const [fy, fm, fd] = String(fromStr).split('-').map(Number);
  const [ty, tm, td] = String(toStr).split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 1;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.max(1, Math.floor((toUtc - fromUtc) / 86400000) + 1);
}

const DAILY_OPERATING_HOURS = 10;

export async function dashboard({ from_date, to_date, season } = {}) {
  const seasonRange = !from_date && !to_date ? getSeasonRange(season) : null;
  const todayIST = getTodayIST();
  const rangeFrom =
    from_date ||
    seasonRange?.from ||
    `${todayIST.slice(0, 4)}-04-01`;
  const rangeTo =
    to_date || seasonRange?.to || todayIST;
  const periodDays = daysBetweenInclusive(rangeFrom, rangeTo);

  const [
    headline,
    incomeByMachine,
    runningCost,
    utilization,
    idle,
    fuel,
    maintenance,
    villageDues,
    collections,
    wages,
    availability,
    upcoming,
    subsidies,
  ] = await Promise.all([
    one(
      `SELECT COALESCE(SUM(amount) FILTER (WHERE payment_date::date = CURRENT_DATE), 0) AS income_today,
              COALESCE(SUM(amount) FILTER (WHERE payment_date::date >= date_trunc('week', CURRENT_DATE)::date), 0) AS income_this_week,
              COALESCE(SUM(amount) FILTER (WHERE payment_date::date BETWEEN $1 AND $2), 0) AS income_this_season
       FROM payments
       WHERE verification_status = 'verified'
         AND COALESCE(is_reversed, FALSE) = FALSE`,
      [rangeFrom, rangeTo]
    ),
    one(
      `SELECT e.id, e.name, e.code, e.equipment_type, COALESCE(SUM(i.total_amount), 0) AS income
       FROM equipment e
       LEFT JOIN booking_assignments ba
         ON ba.equipment_id = e.id AND ba.status <> 'cancelled'
       LEFT JOIN bookings b
         ON b.id = ba.booking_id AND b.status <> 'cancelled'
       LEFT JOIN invoices i
         ON i.booking_id = b.id
        AND i.status <> 'cancelled'
        AND i.invoice_date BETWEEN $1 AND $2
       GROUP BY e.id, e.name, e.code, e.equipment_type
       ORDER BY income DESC, e.id ASC`,
      [rangeFrom, rangeTo]
    ),
    one(
      `SELECT e.id,
              e.name,
              e.code,
              e.equipment_type,
              COALESCE(f.fuel_cost, 0) AS fuel_cost,
              COALESCE(m.maintenance_cost, 0) AS maintenance_cost,
              COALESCE(f.fuel_cost, 0) + COALESCE(m.maintenance_cost, 0) AS running_cost
       FROM equipment e
       LEFT JOIN (
         SELECT equipment_id, SUM(total_cost) AS fuel_cost
         FROM fuel_logs
         WHERE date BETWEEN $1 AND $2
         GROUP BY equipment_id
       ) f ON f.equipment_id = e.id
       LEFT JOIN (
         SELECT equipment_id, SUM(cost) AS maintenance_cost
         FROM maintenance
         WHERE maintenance_date BETWEEN $1 AND $2
         GROUP BY equipment_id
       ) m ON m.equipment_id = e.id
       ORDER BY running_cost DESC, e.id ASC`,
      [rangeFrom, rangeTo]
    ),
    one(
      `SELECT e.id,
              e.name,
              e.code,
              e.equipment_type,
              COALESCE(SUM(w.actual_hours), 0) AS completed_hours,
              COALESCE(SUM(EXTRACT(EPOCH FROM (ba.end_time - ba.start_time)) / 3600), 0) AS scheduled_hours,
              COALESCE(mt.downtime_days, 0)::int AS downtime_days,
              GREATEST(
                COALESCE(SUM(w.actual_hours), 0),
                ($3::int - COALESCE(mt.downtime_days, 0)::int) * $4::int
              ) AS available_hours
       FROM equipment e
       LEFT JOIN booking_assignments ba
         ON ba.equipment_id = e.id
        AND ba.status <> 'cancelled'
        AND ba.start_time::date BETWEEN $1 AND $2
       LEFT JOIN work_logs w ON w.booking_id = ba.booking_id AND w.completed_at IS NOT NULL
       LEFT JOIN (
         SELECT equipment_id,
                COUNT(DISTINCT maintenance_date)::int AS downtime_days
         FROM maintenance
         WHERE maintenance_date BETWEEN $1 AND $2
           AND status IN ('in_progress', 'completed')
         GROUP BY equipment_id
       ) mt ON mt.equipment_id = e.id
       GROUP BY e.id, e.name, e.code, e.equipment_type, mt.downtime_days
       ORDER BY completed_hours DESC, e.id ASC`,
      [rangeFrom, rangeTo, periodDays, DAILY_OPERATING_HOURS]
    ),
    one(
      `SELECT e.id,
              e.name,
              e.code,
              e.equipment_type,
              COUNT(ba.id) FILTER (WHERE ba.status = 'completed')::int AS completed_assignments,
              GREATEST(
                0,
                COALESCE(SUM(EXTRACT(EPOCH FROM (ba.end_time - ba.start_time)) / 3600) FILTER (WHERE ba.status = 'completed'), 0)
                  - COALESCE(SUM(w.actual_hours) FILTER (WHERE w.completed_at IS NOT NULL), 0)
              ) AS idle_hours_available
       FROM equipment e
       LEFT JOIN booking_assignments ba
         ON ba.equipment_id = e.id
        AND ba.start_time::date BETWEEN $1 AND $2
       LEFT JOIN work_logs w ON w.booking_id = ba.booking_id
       GROUP BY e.id, e.name, e.code, e.equipment_type`,
      [rangeFrom, rangeTo]
    ),
    one(
      `SELECT e.id, e.name, COALESCE(SUM(fl.total_cost), 0) AS fuel_expense
       FROM equipment e
       LEFT JOIN fuel_logs fl
         ON fl.equipment_id = e.id AND fl.date BETWEEN $1 AND $2
       GROUP BY e.id, e.name
       ORDER BY fuel_expense DESC`,
      [rangeFrom, rangeTo]
    ),
    one(
      `SELECT e.id, e.name, COALESCE(SUM(m.cost), 0) AS maintenance_expense
       FROM equipment e
       LEFT JOIN maintenance m
         ON m.equipment_id = e.id AND m.maintenance_date BETWEEN $1 AND $2
       GROUP BY e.id, e.name
       ORDER BY maintenance_expense DESC`,
      [rangeFrom, rangeTo]
    ),
    one(
      `SELECT v.id, v.name, COALESCE(SUM(d.balance_amount), 0) AS outstanding_amount
       FROM villages v
       LEFT JOIN farmers f ON f.village_id = v.id
       LEFT JOIN (
         SELECT b.farmer_id, i.balance_amount
         FROM invoices i
         JOIN bookings b ON b.id = i.booking_id
         WHERE i.status IN ('unpaid', 'partial', 'overdue')
         UNION ALL
         SELECT tr.farmer_id, i.balance_amount
         FROM invoices i
         JOIN tool_rentals tr ON tr.id = i.tool_rental_id
         WHERE i.status IN ('unpaid', 'partial', 'overdue')
       ) d ON d.farmer_id = f.id
       GROUP BY v.id, v.name
       ORDER BY outstanding_amount DESC`
    ),
    one(
      `SELECT payment_method, COALESCE(SUM(amount), 0) AS amount
       FROM payments
       WHERE payment_method = 'cash'
         AND verification_status = 'verified'
         AND COALESCE(is_reversed, FALSE) = FALSE
         AND payment_date::date BETWEEN $1 AND $2
       GROUP BY payment_method`,
      [rangeFrom, rangeTo]
    ),
    one(
      `SELECT status,
              COALESCE(SUM(amount), 0) AS amount,
              COALESCE(SUM(hours_worked), 0) AS hours
       FROM operator_payments
       WHERE payment_date BETWEEN $1 AND $2
       GROUP BY status`,
      [rangeFrom, rangeTo]
    ),
    one(
      `SELECT status, COUNT(*)::int AS equipment_count
       FROM equipment
       GROUP BY status
       ORDER BY status`
    ),
    one(
      `SELECT m.id,
              e.id AS equipment_id,
              e.name AS equipment_name,
              e.code AS equipment_code,
              e.equipment_type,
              m.status AS maintenance_status,
              m.next_service_hours,
              e.meter_reading,
              (m.next_service_hours - e.meter_reading) AS hours_until_service
       FROM maintenance m
       JOIN equipment e ON e.id = m.equipment_id
       WHERE m.status = 'completed'
         AND m.next_service_hours IS NOT NULL
       ORDER BY (e.meter_reading >= m.next_service_hours) DESC, hours_until_service`
    ),
    one(
      `SELECT status,
              COUNT(*)::int AS claim_count,
              COALESCE(SUM(claimed_amount), 0) AS claimed_amount
       FROM subsidy_claims
       GROUP BY status
       ORDER BY status`
    ),
  ]);

  const outstanding = await one(
    `SELECT COALESCE(SUM(balance_amount), 0) AS total_outstanding
     FROM invoices
     WHERE status IN ('unpaid', 'partial', 'overdue')`
  );

  return {
    period: { from_date: rangeFrom, to_date: rangeTo },
    headline: {
      ...headline[0],
      total_outstanding: outstanding[0].total_outstanding,
    },
    income_by_machine: incomeByMachine,
    running_cost_by_machine: runningCost,
    machine_utilization: utilization,
    machine_idle_time: idle,
    fuel_expenses_by_machine: fuel,
    maintenance_expenses_by_machine: maintenance,
    village_outstanding_dues: villageDues,
    cash_vs_upi_collections: collections,
    operator_wages: wages,
    current_equipment_availability: availability,
    upcoming_maintenance: upcoming,
    subsidy_claim_status: subsidies,
  };
}
