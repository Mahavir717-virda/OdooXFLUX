import pool from '../config/db.js';
import { roundMoney } from './invoice-calc.service.js';

function fmtDate(d) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

export function resolveDateRange({ period = 'financial_year', from_date, to_date, season } = {}) {
  const now = new Date();
  const todayStr = fmtDate(now);
  const year = now.getFullYear();

  if (from_date && to_date) {
    return {
      from: String(from_date).slice(0, 10),
      to: String(to_date).slice(0, 10),
      label: 'Custom Range',
    };
  }

  const p = String(period || 'financial_year').toLowerCase();
  if (p === 'today') return { from: todayStr, to: todayStr, label: 'Today' };
  if (p === 'week') {
    const start = new Date(now);
    const diff = (now.getDay() + 6) % 7;
    start.setDate(now.getDate() - diff);
    return { from: fmtDate(start), to: todayStr, label: 'This Week' };
  }
  if (p === 'month') {
    return { from: fmtDate(new Date(year, now.getMonth(), 1)), to: todayStr, label: 'This Month' };
  }
  if (p === 'last_month') {
    const start = new Date(year, now.getMonth() - 1, 1);
    const end = new Date(year, now.getMonth(), 0);
    return { from: fmtDate(start), to: fmtDate(end), label: 'Last Month' };
  }
  if (p === 'last_financial_year') {
    const currentFyStart = now.getMonth() >= 3 ? year : year - 1;
    const prevStart = currentFyStart - 1;
    return {
      from: `${prevStart}-04-01`,
      to: `${prevStart + 1}-03-31`,
      label: `FY ${prevStart}-${prevStart + 1}`,
    };
  }
  if (p === 'season' || season) {
    const s = String(season || '').toLowerCase();
    const m = now.getMonth() + 1;
    if (s === 'kharif' || (!s && m >= 6 && m <= 10)) {
      return { from: `${year}-06-01`, to: `${year}-10-31`, label: `Kharif ${year}` };
    }
    if (s === 'zaid' || (!s && m >= 4 && m <= 5)) {
      return { from: `${year}-04-01`, to: `${year}-05-31`, label: `Zaid ${year}` };
    }
    const rabiYear = m <= 3 ? year - 1 : year;
    return {
      from: `${rabiYear}-11-01`,
      to: `${rabiYear + 1}-03-31`,
      label: `Rabi ${rabiYear}-${rabiYear + 1}`,
    };
  }

  // Default: Indian Financial Year (Apr 1 - Mar 31)
  const fyStartYear = now.getMonth() >= 3 ? year : year - 1;
  return {
    from: `${fyStartYear}-04-01`,
    to: `${fyStartYear + 1}-03-31`,
    label: `FY ${fyStartYear}-${fyStartYear + 1}`,
  };
}

export function getPreviousPeriod(from, to) {
  const start = new Date(from);
  const end = new Date(to);
  const days = Math.max(1, Math.floor((end - start) / 86400000) + 1);
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (days - 1));
  return { from: fmtDate(prevStart), to: fmtDate(prevEnd) };
}

function seasonSql(dateCol) {
  return `CASE
    WHEN EXTRACT(MONTH FROM ${dateCol}) BETWEEN 6 AND 10 THEN 'Kharif'
    WHEN EXTRACT(MONTH FROM ${dateCol}) BETWEEN 4 AND 5 THEN 'Zaid'
    ELSE 'Rabi'
  END`;
}

function daysBetweenInclusive(from, to) {
  const a = new Date(from);
  const b = new Date(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 1;
  return Math.max(1, Math.floor((b - a) / 86400000) + 1);
}

async function safeQuery(sql, params = [], fallback = []) {
  try {
    return (await pool.query(sql, params)).rows;
  } catch (err) {
    console.error('[Reports SQL Error]:', err.message);
    return fallback;
  }
}

export async function getFullAnalytics(filters = {}) {
  const range = resolveDateRange(filters);
  const prevRange = getPreviousPeriod(range.from, range.to);
  const equipmentId = filters.equipment_id ? Number(filters.equipment_id) : null;
  const villageId = filters.village_id ? Number(filters.village_id) : null;
  const farmerId = filters.farmer_id ? Number(filters.farmer_id) : null;
  const operatorId = filters.operator_id ? Number(filters.operator_id) : null;
  const expenseCategory = filters.expense_category ? String(filters.expense_category).toLowerCase() : null;

  const [
    revTotals,
    prevRevTotals,
    revByEquipmentType,
    revByVillage,
    revByFarmer,
    revByMonth,
    revBySeason,
    revInvoices,
    payTotals,
    monthlyCollections,
    fuelRows,
    maintRows,
    wageRows,
    emiRows,
    otherExpRows,
    profitRows,
    utilRows,
    duesVillageRows,
    duesFarmerRows,
    overdueInvRows,
    operatorWageRows,
    monthlyWageRows,
    utilByMonthRows,
    subsidyRows,
    loanEmiRows,
    jobsCountRows,
  ] = await Promise.all([
    // Revenue total (excludes cancelled & draft; respects all global filters)
    safeQuery(
      `SELECT COALESCE(SUM(i.total_amount), 0) AS total_revenue,
              COALESCE(SUM(i.paid_amount), 0) AS total_invoiced_paid,
              COALESCE(SUM(i.balance_amount) FILTER (WHERE i.status IN ('unpaid', 'partial', 'overdue')), 0) AS outstanding_dues,
              COUNT(i.id)::int AS invoice_count,
              COUNT(i.id) FILTER (WHERE i.status = 'partial' AND i.balance_amount > 0)::int AS partial_count,
              COUNT(i.id) FILTER (WHERE i.status = 'unpaid' AND i.balance_amount > 0)::int AS unpaid_count
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       WHERE i.status NOT IN ('cancelled', 'draft')
         AND i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId],
      [{ total_revenue: 0, total_invoiced_paid: 0, outstanding_dues: 0, invoice_count: 0, partial_count: 0, unpaid_count: 0 }]
    ),
    // Previous equivalent period revenue (for growth %)
    safeQuery(
      `SELECT COALESCE(SUM(total_amount), 0) AS total_revenue
       FROM invoices
       WHERE status NOT IN ('cancelled', 'draft')
         AND invoice_date BETWEEN $1 AND $2`,
      [prevRange.from, prevRange.to],
      [{ total_revenue: 0 }]
    ),
    // Revenue by equipment type (respects all global filters)
    safeQuery(
      `SELECT COALESCE(b.equipment_type, te.equipment_type, 'small_tools') AS equipment_type,
              COALESCE(SUM(i.total_amount), 0) AS revenue
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN equipment te ON te.id = tr.equipment_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       WHERE i.status NOT IN ('cancelled', 'draft')
         AND i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)
       GROUP BY 1
       ORDER BY revenue DESC`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId]
    ),
    // Revenue by village
    safeQuery(
      `SELECT COALESCE(v.name, 'Unassigned') AS village_name,
              COALESCE(SUM(i.total_amount), 0) AS revenue
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       LEFT JOIN villages v ON v.id = COALESCE(b.village_id, f.village_id)
       WHERE i.status NOT IN ('cancelled', 'draft')
         AND i.invoice_date BETWEEN $1 AND $2
       GROUP BY 1
       ORDER BY revenue DESC`,
      [range.from, range.to]
    ),
    // Revenue by farmer
    safeQuery(
      `SELECT f.id AS farmer_id, u.name AS farmer_name,
              COALESCE(SUM(i.total_amount), 0) AS revenue,
              COALESCE(SUM(i.paid_amount), 0) AS collected
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       JOIN users u ON u.id = f.user_id
       WHERE i.status NOT IN ('cancelled', 'draft')
         AND i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR f.id = $3)
       GROUP BY f.id, u.name
       ORDER BY revenue DESC
       LIMIT 30`,
      [range.from, range.to, farmerId]
    ),
    // Monthly revenue trend (respects all global filters)
    safeQuery(
      `SELECT TO_CHAR(DATE_TRUNC('month', i.invoice_date), 'YYYY-MM') AS month,
              COALESCE(SUM(i.total_amount), 0) AS revenue
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       WHERE i.status NOT IN ('cancelled', 'draft')
         AND i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)
       GROUP BY 1
       ORDER BY 1 ASC`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId]
    ),
    // Revenue by season (uses actual booking/job dates, respecting all global filters)
    safeQuery(
      `SELECT ${seasonSql('COALESCE(w.completed_at::date, b.requested_date, i.invoice_date)')} AS season,
              COALESCE(SUM(i.total_amount), 0) AS revenue
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN work_logs w ON w.booking_id = b.id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       WHERE i.status NOT IN ('cancelled', 'draft')
         AND i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)
       GROUP BY 1
       ORDER BY revenue DESC`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId]
    ),
    // Detailed invoices table for Revenue tab
    safeQuery(
      `SELECT i.id, i.invoice_number, i.invoice_date, i.status,
              i.subtotal_amount, i.additional_charges, i.total_amount,
              i.paid_amount, i.balance_amount,
              u.name AS farmer_name,
              COALESCE(bv.name, fv.name, '—') AS village_name,
              COALESCE(be.name, tre.name, '—') AS equipment_name,
              w.id AS job_id
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN work_logs w ON w.booking_id = b.id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN equipment be ON be.id = ba.equipment_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN equipment tre ON tre.id = tr.equipment_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       LEFT JOIN users u ON u.id = f.user_id
       LEFT JOIN villages bv ON bv.id = b.village_id
       LEFT JOIN villages fv ON fv.id = f.village_id
       WHERE i.status NOT IN ('cancelled', 'draft')
         AND i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)
       ORDER BY i.invoice_date DESC, i.id DESC
       LIMIT 100`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId]
    ),
    // Actual VERIFIED payments collected (excludes reversed AND pending/unverified UPI, respects all filters)
    safeQuery(
      `SELECT COALESCE(SUM(p.amount), 0) AS total_collected,
              COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'cash'), 0) AS cash_collected,
              COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'upi'), 0) AS upi_collected
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       WHERE COALESCE(p.is_reversed, FALSE) = FALSE
         AND COALESCE(p.verification_status, 'verified') = 'verified'
         AND p.payment_date::date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId],
      [{ total_collected: 0, cash_collected: 0, upi_collected: 0 }]
    ),
    // Monthly verified collection trend (excludes pending/unverified UPI & reversed, respects filters)
    safeQuery(
      `SELECT TO_CHAR(DATE_TRUNC('month', p.payment_date), 'YYYY-MM') AS month,
              COALESCE(SUM(p.amount), 0) AS collected
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       WHERE COALESCE(p.is_reversed, FALSE) = FALSE
         AND COALESCE(p.verification_status, 'verified') = 'verified'
         AND p.payment_date::date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)
       GROUP BY 1
       ORDER BY 1 ASC`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId]
    ),
    // Diesel / Fuel expenses
    safeQuery(
      `SELECT fl.id, fl.equipment_id, e.name AS equipment_name, fl.date AS expense_date,
              fl.total_cost AS amount, 'diesel' AS category,
              COALESCE(fl.fuel_litres || ' L @ ₹' || fl.price_per_litre, 'Diesel') AS description,
              'cash' AS payment_method, NULL::text AS recorded_by_name, NULL::text AS notes
       FROM fuel_logs fl
       JOIN equipment e ON e.id = fl.equipment_id
       WHERE fl.date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR fl.equipment_id = $3)
       ORDER BY fl.date DESC`,
      [range.from, range.to, equipmentId]
    ),
    // Maintenance expenses
    safeQuery(
      `SELECT m.id, m.equipment_id, e.name AS equipment_name, m.maintenance_date AS expense_date,
              m.cost AS amount, 'maintenance' AS category,
              COALESCE(m.description, m.maintenance_type, 'Maintenance') AS description,
              'cash' AS payment_method, NULL::text AS recorded_by_name, m.description AS notes
       FROM maintenance m
       JOIN equipment e ON e.id = m.equipment_id
       WHERE m.maintenance_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR m.equipment_id = $3)
       ORDER BY m.maintenance_date DESC`,
      [range.from, range.to, equipmentId]
    ),
    // Operator wages (operating expense; respects equipment_id & operator_id)
    safeQuery(
      `SELECT op.id, ba.equipment_id, e.name AS equipment_name, op.payment_date AS expense_date,
              op.amount, 'operator_wages' AS category,
              ('Operator wage (' || COALESCE(u.name, 'Operator') || ')') AS description,
              'cash' AS payment_method, NULL::text AS recorded_by_name, NULL::text AS notes
       FROM operator_payments op
       JOIN operators o ON o.id = op.operator_id
       JOIN users u ON u.id = o.user_id
       LEFT JOIN booking_assignments ba ON ba.booking_id = op.booking_id AND ba.status <> 'cancelled'
       LEFT JOIN equipment e ON e.id = ba.equipment_id
       WHERE op.payment_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR ba.equipment_id = $3)
         AND ($4::int IS NULL OR op.operator_id = $4)
       ORDER BY op.payment_date DESC`,
      [range.from, range.to, equipmentId, operatorId]
    ),
    // Paid Loan EMIs (FINANCING CASH OUTFLOW — kept SEPARATE from operating expenses!)
    safeQuery(
      `SELECT em.id, em.equipment_id, e.name AS equipment_name,
              COALESCE(em.paid_date, em.due_date) AS expense_date,
              em.emi_amount AS amount, 'emi' AS category,
              COALESCE('Loan EMI - ' || em.lender_name, 'Equipment Loan EMI') AS description,
              'bank_transfer' AS payment_method, NULL::text AS recorded_by_name,
              'Financing cash outflow (principal not counted in operating profit)' AS notes
       FROM tractor_emis em
       JOIN equipment e ON e.id = em.equipment_id
       WHERE em.status = 'paid'
         AND COALESCE(em.paid_date, em.due_date) BETWEEN $1 AND $2
         AND ($3::int IS NULL OR em.equipment_id = $3)
       ORDER BY 4 DESC`,
      [range.from, range.to, equipmentId]
    ),
    // Additional Operational Expenses (spare_parts, other, etc.)
    safeQuery(
      `SELECT oe.id, oe.equipment_id, e.name AS equipment_name, oe.expense_date,
              oe.amount, oe.category, oe.description, oe.payment_method,
              u.name AS recorded_by_name, oe.notes
       FROM operational_expenses oe
       LEFT JOIN equipment e ON e.id = oe.equipment_id
       LEFT JOIN users u ON u.id = oe.recorded_by
       WHERE oe.expense_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR oe.equipment_id = $3)
       ORDER BY oe.expense_date DESC`,
      [range.from, range.to, equipmentId]
    ),
    // Machine Profitability (non-overlapping categories; EMI excluded from operating expenses)
    safeQuery(
      `SELECT e.id, e.name AS equipment_name, e.equipment_type,
              COALESCE(j.jobs_completed, 0)::int AS jobs_completed,
              COALESCE(j.working_hours, 0) AS working_hours,
              COALESCE(j.acres_covered, 0) AS acres_covered,
              COALESCE(rev.revenue, 0) AS rental_revenue,
              COALESCE(fl.fuel_cost, 0) AS fuel_cost,
              COALESCE(mt.maint_cost, 0) AS maintenance_cost,
              COALESCE(sp.spare_cost, 0) AS spare_parts_cost,
              COALESCE(wg.wage_cost, 0) AS operator_wages,
              COALESCE(ox.other_cost, 0) AS other_expenses
       FROM equipment e
       LEFT JOIN (
         SELECT ba.equipment_id,
                COUNT(DISTINCT w.booking_id) AS jobs_completed,
                SUM(COALESCE(w.actual_hours, 0)) AS working_hours,
                SUM(COALESCE(w.actual_area_acres, 0)) AS acres_covered
         FROM work_logs w
         JOIN booking_assignments ba ON ba.booking_id = w.booking_id AND ba.status <> 'cancelled'
         WHERE w.completed_at IS NOT NULL
           AND w.completed_at::date BETWEEN $1 AND $2
         GROUP BY ba.equipment_id
       ) j ON j.equipment_id = e.id
       LEFT JOIN (
         SELECT COALESCE(ba.equipment_id, tr.equipment_id) AS equipment_id,
                SUM(i.total_amount) AS revenue
         FROM invoices i
         LEFT JOIN bookings b ON b.id = i.booking_id
         LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
         LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
         WHERE i.status NOT IN ('cancelled', 'draft')
           AND i.invoice_date BETWEEN $1 AND $2
         GROUP BY 1
       ) rev ON rev.equipment_id = e.id
       LEFT JOIN (
         SELECT equipment_id, SUM(total_cost) AS fuel_cost
         FROM fuel_logs WHERE date BETWEEN $1 AND $2 GROUP BY equipment_id
       ) fl ON fl.equipment_id = e.id
       LEFT JOIN (
         SELECT equipment_id, SUM(cost) AS maint_cost
         FROM maintenance WHERE maintenance_date BETWEEN $1 AND $2 GROUP BY equipment_id
       ) mt ON mt.equipment_id = e.id
       LEFT JOIN (
         SELECT equipment_id, SUM(amount) AS spare_cost
         FROM operational_expenses WHERE category = 'spare_parts' AND expense_date BETWEEN $1 AND $2 GROUP BY equipment_id
       ) sp ON sp.equipment_id = e.id
       LEFT JOIN (
         SELECT ba.equipment_id, SUM(op.amount) AS wage_cost
         FROM operator_payments op
         JOIN booking_assignments ba ON ba.booking_id = op.booking_id AND ba.status <> 'cancelled'
         WHERE op.payment_date BETWEEN $1 AND $2 GROUP BY ba.equipment_id
       ) wg ON wg.equipment_id = e.id
       LEFT JOIN (
         SELECT equipment_id, SUM(amount) AS other_cost
         FROM operational_expenses WHERE category = 'other' AND expense_date BETWEEN $1 AND $2 GROUP BY equipment_id
       ) ox ON ox.equipment_id = e.id
       WHERE ($3::int IS NULL OR e.id = $3)
       ORDER BY rental_revenue DESC`,
      [range.from, range.to, equipmentId]
    ),
    // Machine Utilization (verified work logs only; excludes maintenance & breakdown days)
    safeQuery(
      `SELECT e.id, e.name AS equipment_name, e.status,
              COALESCE(SUM(w.actual_hours) FILTER (WHERE w.completed_at IS NOT NULL AND COALESCE(w.farmer_confirmed, FALSE) = TRUE), 0) AS actual_hours,
              COALESCE(SUM(w.actual_area_acres) FILTER (WHERE w.completed_at IS NOT NULL AND COALESCE(w.farmer_confirmed, FALSE) = TRUE), 0) AS acres_covered,
              COUNT(DISTINCT w.booking_id) FILTER (WHERE w.completed_at IS NOT NULL AND COALESCE(w.farmer_confirmed, FALSE) = TRUE)::int AS completed_jobs,
              COALESCE(mt.maint_days, 0)::int AS maint_days,
              COALESCE(mt.breakdown_days, 0)::int AS breakdown_days
       FROM equipment e
       LEFT JOIN booking_assignments ba
         ON ba.equipment_id = e.id AND ba.status <> 'cancelled'
        AND ba.start_time::date BETWEEN $1 AND $2
       LEFT JOIN work_logs w ON w.booking_id = ba.booking_id
       LEFT JOIN (
         SELECT equipment_id,
                COUNT(DISTINCT maintenance_date) FILTER (WHERE maintenance_type <> 'breakdown') AS maint_days,
                COUNT(DISTINCT maintenance_date) FILTER (WHERE maintenance_type = 'breakdown') AS breakdown_days
         FROM maintenance
         WHERE maintenance_date BETWEEN $1 AND $2
           AND status IN ('in_progress', 'completed')
         GROUP BY equipment_id
       ) mt ON mt.equipment_id = e.id
       WHERE ($3::int IS NULL OR e.id = $3)
       GROUP BY e.id, e.name, e.status, mt.maint_days, mt.breakdown_days
       ORDER BY actual_hours DESC`,
      [range.from, range.to, equipmentId]
    ),
    // Village-wise dues (respects all global filters)
    safeQuery(
      `SELECT COALESCE(v.name, 'Unassigned') AS village_name,
              COALESCE(SUM(i.balance_amount), 0) AS outstanding_amount,
              COALESCE(SUM(i.balance_amount) FILTER (WHERE i.due_date < CURRENT_DATE), 0) AS overdue_amount,
              COUNT(i.id)::int AS pending_invoices
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       LEFT JOIN villages v ON v.id = COALESCE(b.village_id, f.village_id)
       WHERE i.status IN ('unpaid', 'partial', 'overdue') AND i.balance_amount > 0
         AND i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)
       GROUP BY 1
       ORDER BY outstanding_amount DESC`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId]
    ),
    // Farmer-wise dues (with mobile, oldest date, due date, days overdue; respects all global filters)
    safeQuery(
      `SELECT f.id AS farmer_id, u.name AS farmer_name, u.phone AS mobile_number,
              COALESCE(v.name, '—') AS village_name,
              COALESCE(SUM(i.total_amount), 0) AS total_invoiced,
              COALESCE(SUM(i.paid_amount), 0) AS total_paid,
              COALESCE(SUM(i.balance_amount), 0) AS outstanding_balance,
              COALESCE(SUM(i.balance_amount) FILTER (WHERE i.due_date < CURRENT_DATE AND i.balance_amount > 0), 0) AS overdue_amount,
              MIN(i.invoice_date) FILTER (WHERE i.balance_amount > 0) AS oldest_pending_date,
              MIN(i.due_date) FILTER (WHERE i.balance_amount > 0) AS due_date,
              GREATEST(0, (CURRENT_DATE - MIN(i.due_date) FILTER (WHERE i.balance_amount > 0)))::int AS days_overdue,
              COUNT(i.id) FILTER (WHERE i.balance_amount > 0)::int AS pending_invoices
       FROM farmers f
       JOIN users u ON u.id = f.user_id
       LEFT JOIN villages v ON v.id = f.village_id
       JOIN (
         SELECT b.farmer_id, b.village_id AS inv_village_id, ba.equipment_id AS inv_equipment_id, ba.operator_id AS inv_operator_id, i.*
         FROM invoices i
         JOIN bookings b ON b.id = i.booking_id
         LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
         WHERE i.status NOT IN ('cancelled', 'draft')
         UNION ALL
         SELECT tr.farmer_id, f2.village_id AS inv_village_id, tr.equipment_id AS inv_equipment_id, NULL::int AS inv_operator_id, i.*
         FROM invoices i
         JOIN tool_rentals tr ON tr.id = i.tool_rental_id
         JOIN farmers f2 ON f2.id = tr.farmer_id
         WHERE i.status NOT IN ('cancelled', 'draft')
       ) i ON i.farmer_id = f.id
       WHERE i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR i.inv_equipment_id = $3)
         AND ($4::int IS NULL OR COALESCE(i.inv_village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR i.inv_operator_id = $6)
       GROUP BY f.id, u.name, u.phone, v.name
       HAVING COALESCE(SUM(i.balance_amount), 0) > 0
       ORDER BY outstanding_balance DESC`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId]
    ),
    // Overdue invoices list (respects all global filters)
    safeQuery(
      `SELECT i.id, i.invoice_number, i.invoice_date, i.due_date, i.total_amount,
              i.paid_amount, i.balance_amount, u.name AS farmer_name,
              COALESCE(bv.name, fv.name, '—') AS village_name
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       JOIN users u ON u.id = f.user_id
       LEFT JOIN villages bv ON bv.id = b.village_id
       LEFT JOIN villages fv ON fv.id = f.village_id
       WHERE i.status NOT IN ('cancelled', 'draft', 'paid')
         AND i.balance_amount > 0
         AND i.due_date IS NOT NULL
         AND i.due_date < CURRENT_DATE
         AND i.invoice_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR COALESCE(ba.equipment_id, tr.equipment_id) = $3)
         AND ($4::int IS NULL OR COALESCE(b.village_id, f.village_id) = $4)
         AND ($5::int IS NULL OR f.id = $5)
         AND ($6::int IS NULL OR ba.operator_id = $6)
       ORDER BY i.due_date ASC`,
      [range.from, range.to, equipmentId, villageId, farmerId, operatorId]
    ),
    // Operator wages report (verified working hours)
    safeQuery(
      `SELECT o.id AS operator_id, u.name AS operator_name,
              COALESCE(o.hourly_wage, 150) AS hourly_wage,
              COALESCE(wh.verified_hours, 0) AS working_hours,
              COALESCE(wh.completed_jobs, 0)::int AS completed_jobs,
              COALESCE(wp.paid_amount, 0) AS amount_paid
       FROM operators o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN (
         SELECT ba.operator_id,
                SUM(COALESCE(w.actual_hours, 0)) AS verified_hours,
                COUNT(DISTINCT w.booking_id)::int AS completed_jobs
         FROM work_logs w
         JOIN booking_assignments ba ON ba.booking_id = w.booking_id AND ba.status <> 'cancelled'
         WHERE w.completed_at IS NOT NULL
           AND COALESCE(w.farmer_confirmed, FALSE) = TRUE
           AND w.completed_at::date BETWEEN $1 AND $2
         GROUP BY ba.operator_id
       ) wh ON wh.operator_id = o.id
       LEFT JOIN (
         SELECT operator_id, SUM(amount) AS paid_amount
         FROM operator_payments
         WHERE status = 'paid' AND payment_date BETWEEN $1 AND $2
         GROUP BY operator_id
       ) wp ON wp.operator_id = o.id
       WHERE ($3::int IS NULL OR o.id = $3)
       ORDER BY working_hours DESC`,
      [range.from, range.to, operatorId]
    ),
    // Monthly wage payout trend (respects operator_id)
    safeQuery(
      `SELECT TO_CHAR(DATE_TRUNC('month', payment_date), 'YYYY-MM') AS month,
              COALESCE(SUM(amount), 0) AS wages
       FROM operator_payments
       WHERE payment_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR operator_id = $3)
       GROUP BY 1
       ORDER BY 1 ASC`,
      [range.from, range.to, operatorId]
    ),
    // Monthly utilization trend (verified work logs only, respecting equipment_id)
    safeQuery(
      `SELECT TO_CHAR(DATE_TRUNC('month', w.completed_at), 'YYYY-MM') AS month,
              COALESCE(SUM(w.actual_hours), 0) AS actual_hours,
              COUNT(DISTINCT w.booking_id)::int AS completed_jobs,
              COUNT(DISTINCT ba.equipment_id)::int AS active_machines
       FROM work_logs w
       JOIN booking_assignments ba ON ba.booking_id = w.booking_id AND ba.status <> 'cancelled'
       WHERE w.completed_at IS NOT NULL
         AND COALESCE(w.farmer_confirmed, FALSE) = TRUE
         AND w.completed_at::date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR ba.equipment_id = $3)
       GROUP BY 1
       ORDER BY 1 ASC`,
      [range.from, range.to, equipmentId]
    ),
    // Subsidy claims (respects equipment_id and date range)
    safeQuery(
      `SELECT s.*, e.name AS equipment_name
       FROM subsidy_claims s
       JOIN equipment e ON e.id = s.equipment_id
       WHERE s.claim_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR s.equipment_id = $3)
       ORDER BY s.claim_date DESC, s.id DESC`,
      [range.from, range.to, equipmentId]
    ),
    // Loan & EMI records (respects equipment_id and date range)
    safeQuery(
      `SELECT em.*, e.name AS equipment_name
       FROM tractor_emis em
       JOIN equipment e ON e.id = em.equipment_id
       WHERE em.due_date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR em.equipment_id = $3)
       ORDER BY em.due_date ASC, em.id DESC`,
      [range.from, range.to, equipmentId]
    ),
    // Total verified completed jobs
    safeQuery(
      `SELECT COUNT(*)::int AS completed_jobs
       FROM work_logs w
       JOIN booking_assignments ba ON ba.booking_id = w.booking_id AND ba.status <> 'cancelled'
       WHERE w.completed_at IS NOT NULL
         AND COALESCE(w.farmer_confirmed, FALSE) = TRUE
         AND w.completed_at::date BETWEEN $1 AND $2
         AND ($3::int IS NULL OR ba.equipment_id = $3)`,
      [range.from, range.to, equipmentId],
      [{ completed_jobs: 0 }]
    ),
  ]);

  // Separate operating expenses vs financing EMI cash outflow
  const operatingExpenseItems = [...fuelRows, ...maintRows, ...wageRows, ...otherExpRows]
    .map((e) => ({ ...e, amount: roundMoney(e.amount), is_financing: false }));
  const emiItems = emiRows.map((e) => ({
    ...e,
    amount: roundMoney(e.amount),
    is_financing: true,
  }));
  const allExpenses = [...operatingExpenseItems, ...emiItems]
    .filter((e) => !expenseCategory || e.category === expenseCategory);

  const expensesByCategoryMap = new Map();
  const monthlyExpenseMap = new Map();
  allExpenses.forEach((e) => {
    expensesByCategoryMap.set(e.category, roundMoney((expensesByCategoryMap.get(e.category) || 0) + e.amount));
    const mKey = e.expense_date
      ? (e.expense_date instanceof Date ? fmtDate(e.expense_date).slice(0, 7) : String(e.expense_date).slice(0, 7))
      : 'Unknown';
    monthlyExpenseMap.set(mKey, roundMoney((monthlyExpenseMap.get(mKey) || 0) + e.amount));
  });
  const expensesByCategory = Array.from(expensesByCategoryMap.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
  const monthlyExpenses = Array.from(monthlyExpenseMap.entries())
    .map(([month, amount]) => ({ month, amount }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const filteredOperatingExpenses = operatingExpenseItems.filter(
    (e) => !expenseCategory || e.category === expenseCategory
  );
  const totalOperatingExpenses = roundMoney(
    filteredOperatingExpenses.reduce((s, e) => s + e.amount, 0)
  );
  const allOperatingTotal = roundMoney(operatingExpenseItems.reduce((s, e) => s + e.amount, 0));
  const emiOutflow = roundMoney(
    emiItems
      .filter((e) => !expenseCategory || e.category === expenseCategory)
      .reduce((s, e) => s + e.amount, 0)
  );
  const totalRevenue = roundMoney(revTotals[0]?.total_revenue ?? 0);
  const prevRevenue = roundMoney(prevRevTotals[0]?.total_revenue ?? 0);
  const revenueGrowthPct =
    prevRevenue > 0 ? roundMoney(((totalRevenue - prevRevenue) / prevRevenue) * 100) : null;
  const invoiceCount = Number(revTotals[0]?.invoice_count || 0);
  const avgInvoiceValue = invoiceCount > 0 ? roundMoney(totalRevenue / invoiceCount) : 0;

  const totalCollected = roundMoney(payTotals[0]?.total_collected ?? 0);
  const outstandingDues = roundMoney(revTotals[0]?.outstanding_dues ?? 0);
  const netProfit = roundMoney(totalRevenue - allOperatingTotal);
  const cashBalance = roundMoney(totalCollected - allOperatingTotal - roundMoney(emiItems.reduce((s, e) => s + e.amount, 0)));

  // Profitability rows (NO EMI double-count)
  const profitability = profitRows.map((row) => {
    const rev = roundMoney(row.rental_revenue);
    const fuel = roundMoney(row.fuel_cost);
    const maint = roundMoney(row.maintenance_cost);
    const spare = roundMoney(row.spare_parts_cost);
    const wages = roundMoney(row.operator_wages);
    const other = roundMoney(row.other_expenses);
    const totalOpExp = roundMoney(fuel + maint + spare + wages + other);
    return {
      ...row,
      working_hours: roundMoney(row.working_hours),
      acres_covered: roundMoney(row.acres_covered),
      rental_revenue: rev,
      fuel_cost: fuel,
      maintenance_cost: maint,
      spare_parts_cost: spare,
      operator_wages: wages,
      other_expenses: other,
      total_operating_expenses: totalOpExp,
      net_operating_profit: roundMoney(rev - totalOpExp),
    };
  });

  // Utilization rows (null when no equipment records exist)
  const periodDays = daysBetweenInclusive(range.from, range.to);
  const utilization = utilRows.map((row) => {
    const maintHours = Number(row.maint_days || 0) * 10;
    const breakdownHours = Number(row.breakdown_days || 0) * 10;
    const availableHours = Math.max(0, periodDays * 10 - maintHours - breakdownHours);
    const actualHours = roundMoney(row.actual_hours);
    const idleHours = Math.max(0, roundMoney(availableHours - actualHours));
    const utilPct = availableHours > 0 ? Math.min(100, roundMoney((actualHours / availableHours) * 100)) : null;
    return {
      id: row.id,
      equipment_name: row.equipment_name,
      status: row.status,
      completed_jobs: Number(row.completed_jobs || 0),
      acres_covered: roundMoney(row.acres_covered),
      available_hours: availableHours,
      actual_hours: actualHours,
      idle_hours: idleHours,
      maintenance_hours: maintHours,
      breakdown_hours: breakdownHours,
      utilization_pct: utilPct,
    };
  });

  const validUtil = utilization.filter((u) => u.utilization_pct !== null);
  const avgUtilization =
    validUtil.length > 0
      ? roundMoney(validUtil.reduce((s, u) => s + u.utilization_pct, 0) / validUtil.length)
      : null;

  const sortedByUtil = [...validUtil].sort((a, b) => b.utilization_pct - a.utilization_pct);
  const highestUtilized = sortedByUtil[0] || null;
  const lowestUtilized = sortedByUtil.length > 1 ? sortedByUtil[sortedByUtil.length - 1] : null;

  // Operator wages (historical wage payments preserved separately from earned calculations)
  const operatorWages = operatorWageRows.map((row) => {
    const hours = roundMoney(row.working_hours);
    const rate = roundMoney(row.hourly_wage);
    const earned = roundMoney(hours * rate);
    const paid = roundMoney(row.amount_paid);
    return {
      operator_id: row.operator_id,
      operator_name: row.operator_name,
      completed_jobs: Number(row.completed_jobs || 0),
      working_hours: hours,
      hourly_wage: rate,
      total_earned: earned,
      amount_paid: paid,
      payable: Math.max(0, roundMoney(earned - paid)),
    };
  });

  // Subsidies (expected, approved, received kept separate; NEVER counted as revenue)
  const subsidies = subsidyRows.map((s) => {
    const purchase = roundMoney(s.purchase_amount);
    const pct = Number(s.subsidy_percentage ?? 40);
    const expected = roundMoney(s.claimed_amount ?? (purchase * pct) / 100);
    const approved = roundMoney(s.approved_amount ?? 0);
    const received = roundMoney(s.amount_received ?? (s.status === 'disbursed' || s.status === 'received' ? expected : 0));
    return {
      ...s,
      purchase_amount: purchase,
      subsidy_percentage: pct,
      expected_subsidy: expected,
      approved_amount: approved,
      amount_received: received,
      remaining_expected: Math.max(0, roundMoney(expected - received)),
    };
  });

  return {
    period: range,
    summary: {
      total_revenue: totalRevenue,
      revenue_growth_pct: revenueGrowthPct,
      total_collected: totalCollected,
      cash_collected: roundMoney(payTotals[0]?.cash_collected ?? 0),
      upi_collected: roundMoney(payTotals[0]?.upi_collected ?? 0),
      total_expenses: totalOperatingExpenses,
      emi_cash_outflow: emiOutflow,
      net_profit: netProfit,
      cash_balance: cashBalance,
      outstanding_dues: outstandingDues,
      invoice_count: invoiceCount,
      avg_invoice_value: avgInvoiceValue,
      partial_invoice_count: Number(revTotals[0]?.partial_count || 0),
      unpaid_invoice_count: Number(revTotals[0]?.unpaid_count || 0),
      completed_jobs: Number(jobsCountRows[0]?.completed_jobs || 0),
      machine_utilization_pct: avgUtilization,
    },
    revenue: {
      by_equipment_type: revByEquipmentType,
      by_village: revByVillage,
      by_farmer: revByFarmer,
      by_month: revByMonth,
      by_season: revBySeason,
      invoices: revInvoices,
      collections_by_month: monthlyCollections,
    },
    expenses: {
      items: allExpenses,
      by_category: expensesByCategory,
      by_month: monthlyExpenses,
      highest_category: expensesByCategory[0] || null,
      total: totalOperatingExpenses,
      emi_cash_outflow: emiOutflow,
    },
    profitability,
    utilization: {
      items: utilization,
      by_month: utilByMonthRows.map((m) => {
        const [yr, mo] = String(m.month).split('-').map(Number);
        const daysInMonth = yr && mo ? new Date(yr, mo, 0).getDate() : 30;
        const machineCount = Math.max(1, Number(equipmentId ? 1 : utilRows.length || m.active_machines || 1));
        const availHrs = daysInMonth * 10 * machineCount;
        const actHrs = roundMoney(m.actual_hours);
        return {
          month: m.month,
          actual_hours: actHrs,
          available_hours: availHrs,
          completed_jobs: Number(m.completed_jobs || 0),
          utilization_pct: availHrs > 0 ? Math.min(100, roundMoney((actHrs / availHrs) * 100)) : null,
        };
      }),
      highest: highestUtilized,
      lowest: lowestUtilized,
    },
    dues: {
      by_village: duesVillageRows,
      by_farmer: duesFarmerRows,
      overdue_invoices: overdueInvRows,
      total_overdue: roundMoney(overdueInvRows.reduce((s, r) => s + Number(r.balance_amount || 0), 0)),
    },
    operator_wages: operatorWages,
    wages_by_month: monthlyWageRows,
    subsidies,
    loans: loanEmiRows,
    formula_notes: {
      net_profit: 'Invoiced Rental Revenue (excluding cancelled & draft) − Operating Expenses (excluding loan EMI principal)',
      operating_expenses: 'Diesel + Maintenance + Spare Parts + Operator Wages + Other Operating Expenses (EMI shown separately as financing cash outflow)',
      cash_balance: 'Verified Payments Collected (excluding pending UPI & reversals) − Operating Expenses − EMI Outflow',
      utilization: '(Actual Working Hours ÷ Available Operating Hours [10 hrs/day minus maintenance & breakdown downtime]) × 100',
      subsidy: 'Expected, approved, and received subsidies are tracked separately and never counted as collected revenue.',
    },
  };
}

export async function createOperationalExpense({
  category,
  amount,
  expense_date,
  equipment_id,
  description,
  payment_method,
  notes,
  attachment_url,
  recorded_by,
}) {
  const r = await pool.query(
    `INSERT INTO operational_expenses (
       category, amount, expense_date, equipment_id, description, payment_method, notes, attachment_url, recorded_by
     )
     VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      category,
      roundMoney(amount),
      expense_date || null,
      equipment_id ? Number(equipment_id) : null,
      String(description).trim(),
      payment_method || 'cash',
      notes || null,
      attachment_url || null,
      recorded_by || null,
    ]
  );
  return r.rows[0];
}
