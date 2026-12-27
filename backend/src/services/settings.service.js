import bcrypt from 'bcrypt';
import pool from '../config/db.js';
import { recordAuditLog } from './audit.service.js';
import { getTodayIST } from '../utils/validate.js';

export const DEFAULT_RATES = {
  tractor_rotavator: { label: 'Tractor + Rotavator', rate: 1000, unit: 'hour' },
  tractor: { label: 'Tractor', rate: 1000, unit: 'hour' },
  rotavator: { label: 'Rotavator', rate: 1000, unit: 'hour' },
  seed_drill: { label: 'Seed Drill', rate: 900, unit: 'acre' },
  combine_harvester: { label: 'Combine Harvester', rate: 2000, unit: 'acre' },
  straw_reaper: { label: 'Straw Reaper', rate: 1200, unit: 'acre' },
  small_tools: { label: 'Small Tools', rate: 300, unit: 'day' },
  sprayer: { label: 'Sprayer', rate: 300, unit: 'day' },
  water_pump: { label: 'Water Pump', rate: 300, unit: 'day' },
};

export const FALLBACK_SETTINGS = {
  id: 1,
  business_name: 'Dharti Agri Rentals',
  owner_name: '',
  business_logo_url: '',
  contact_phone: '',
  contact_email: '',
  office_address: '',
  village_city: '',
  state: '',
  pin_code: '',
  contact_info: '',
  default_due_days: 15,
  gst_exempt_note:
    'GST is not charged: agricultural machine hire for farming services is GST-exempt.',
  payment_instructions:
    'Pay via Cash or UPI at the Dharti Agri Rentals office. Please quote the invoice number as reference.',
  default_rates: DEFAULT_RATES,
  default_deposit_amount: 1000,
  late_fee_per_day: 100,
  grace_period_days: 0,
  damage_deduction_rules:
    'Actual repair or replacement cost documented before deducting from security deposit.',
  refund_rules: 'Refundable deposit balance is returned after tool inspection upon return.',
  deposit_billing_unit: 'day',
  upi_id: '',
  upi_display_name: 'Dharti Agri Rentals',
  supported_payment_methods: ['cash', 'upi'],
  reminder_enabled: true,
  reminder_interval_days: 7,
  invoice_prefix: 'INV',
  invoice_next_sequence: 1,
  show_business_details: true,
  show_business_logo: true,
  invoice_footer_message:
    'Thank you for choosing Dharti Agri Rentals. Machine hire for farming services is GST-exempt.',
  pdf_invoice_format: 'standard',
  tax_enabled: false,
  default_tax_pct: 0,
  default_subsidy_pct: 40,
};

function httpError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

export async function getSettings(client = pool) {
  try {
    const r = await client.query(
      `SELECT bs.*, u.name AS updated_by_name
       FROM business_settings bs
       LEFT JOIN users u ON u.id = bs.updated_by
       WHERE bs.id = 1`
    );
    if (r.rows[0]) {
      return {
        ...FALLBACK_SETTINGS,
        ...r.rows[0],
        default_rates: {
          ...DEFAULT_RATES,
          ...(r.rows[0].default_rates || {}),
        },
        supported_payment_methods: Array.isArray(r.rows[0].supported_payment_methods)
          ? r.rows[0].supported_payment_methods
          : ['cash', 'upi'],
      };
    }
    const ins = await client.query(
      'INSERT INTO business_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING *'
    );
    return ins.rows[0]
      ? {
          ...FALLBACK_SETTINGS,
          ...ins.rows[0],
          default_rates: {
            ...DEFAULT_RATES,
            ...(ins.rows[0].default_rates || {}),
          },
        }
      : FALLBACK_SETTINGS;
  } catch {
    return FALLBACK_SETTINGS;
  }
}

export async function updateSettings(payload, user) {
  const current = await getSettings();
  const str = (key, fallback = '') =>
    payload[key] !== undefined ? String(payload[key] ?? '').trim() : fallback;

  const business_name = str('business_name', current.business_name);
  if (!business_name) throw httpError('Business name is required.');

  const contact_email = str('contact_email', current.contact_email);
  if (contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact_email)) {
    throw httpError('Enter a valid email address.');
  }

  const contact_phone = str('contact_phone', current.contact_phone);
  if (contact_phone && !/^[0-9+\-\s()]{7,18}$/.test(contact_phone)) {
    throw httpError('Enter a valid mobile number.');
  }

  const pin_code = str('pin_code', current.pin_code);
  if (pin_code && !/^\d{6}$/.test(pin_code)) {
    throw httpError('PIN code must be 6 digits.');
  }

  const upi_id = str('upi_id', current.upi_id);
  if (upi_id && !/^[a-zA-Z0-9._\-]{2,}@[a-zA-Z]{2,}$/.test(upi_id)) {
    throw httpError('Enter a valid UPI ID (e.g. business@upi).');
  }

  const invoice_prefix = str('invoice_prefix', current.invoice_prefix).toUpperCase() || 'INV';
  if (!/^[A-Z0-9\-]{2,12}$/.test(invoice_prefix)) {
    throw httpError('Invoice prefix must be 2–12 letters, numbers, or hyphens.');
  }

  const default_due_days =
    payload.default_due_days !== undefined
      ? Math.max(0, Math.min(365, Number(payload.default_due_days) || 0))
      : current.default_due_days;

  const reminder_interval_days =
    payload.reminder_interval_days !== undefined
      ? Math.max(1, Math.min(90, Number(payload.reminder_interval_days) || 7))
      : current.reminder_interval_days;

  const default_deposit_amount =
    payload.default_deposit_amount !== undefined
      ? Math.max(0, Number(payload.default_deposit_amount) || 0)
      : Number(current.default_deposit_amount ?? 1000);

  const late_fee_per_day =
    payload.late_fee_per_day !== undefined
      ? Math.max(0, Number(payload.late_fee_per_day) || 0)
      : Number(current.late_fee_per_day ?? 100);

  const grace_period_days =
    payload.grace_period_days !== undefined
      ? Math.max(0, Math.min(30, Number(payload.grace_period_days) || 0))
      : Number(current.grace_period_days ?? 0);

  const invoice_next_sequence =
    payload.invoice_next_sequence !== undefined
      ? Math.max(1, Math.floor(Number(payload.invoice_next_sequence) || 1))
      : Number(current.invoice_next_sequence ?? 1);

  const default_tax_pct =
    payload.default_tax_pct !== undefined
      ? Math.max(0, Math.min(28, Number(payload.default_tax_pct) || 0))
      : Number(current.default_tax_pct ?? 0);

  const default_subsidy_pct =
    payload.default_subsidy_pct !== undefined
      ? Math.max(0, Math.min(100, Number(payload.default_subsidy_pct) || 0))
      : Number(current.default_subsidy_pct ?? 40);

  const mergedRates = { ...current.default_rates };
  if (payload.default_rates && typeof payload.default_rates === 'object') {
    for (const [key, val] of Object.entries(payload.default_rates)) {
      if (val && typeof val === 'object') {
        const numericRate = Number(val.rate);
        if (!Number.isFinite(numericRate) || numericRate < 0) {
          throw httpError(`Invalid rate for ${key}. Rate must be non-negative.`);
        }
        mergedRates[key] = {
          label: val.label || mergedRates[key]?.label || key,
          rate: Number(numericRate.toFixed(2)),
          unit: ['hour', 'acre', 'day'].includes(val.unit)
            ? val.unit
            : mergedRates[key]?.unit || 'hour',
        };
      }
    }
  }

  const supported_payment_methods = Array.isArray(payload.supported_payment_methods)
    ? payload.supported_payment_methods.filter((m) => ['cash', 'upi'].includes(m))
    : current.supported_payment_methods;
  if (!supported_payment_methods.length) {
    throw httpError('At least one payment method (Cash or UPI) must remain enabled.');
  }

  const deposit_billing_unit = ['day', 'hour', 'booking'].includes(payload.deposit_billing_unit)
    ? payload.deposit_billing_unit
    : current.deposit_billing_unit || 'day';

  const pdf_invoice_format = ['standard', 'compact', 'detailed'].includes(payload.pdf_invoice_format)
    ? payload.pdf_invoice_format
    : current.pdf_invoice_format || 'standard';

  const business_logo_url = str('business_logo_url', current.business_logo_url);
  if (business_logo_url && business_logo_url.length > 2_500_000) {
    throw httpError('Logo image is too large. Please upload a smaller image (under ~1.5 MB).');
  }

  const r = await pool.query(
    `UPDATE business_settings SET
       business_name = $1,
       owner_name = $2,
       business_logo_url = $3,
       contact_phone = $4,
       contact_email = $5,
       office_address = $6,
       village_city = $7,
       state = $8,
       pin_code = $9,
       contact_info = $10,
       default_due_days = $11,
       gst_exempt_note = $12,
       payment_instructions = $13,
       default_rates = $14::jsonb,
       default_deposit_amount = $15,
       late_fee_per_day = $16,
       grace_period_days = $17,
       damage_deduction_rules = $18,
       refund_rules = $19,
       deposit_billing_unit = $20,
       upi_id = $21,
       upi_display_name = $22,
       supported_payment_methods = $23::jsonb,
       reminder_enabled = $24,
       reminder_interval_days = $25,
       invoice_prefix = $26,
       invoice_next_sequence = $27,
       show_business_details = $28,
       show_business_logo = $29,
       invoice_footer_message = $30,
       pdf_invoice_format = $31,
       tax_enabled = $32,
       default_tax_pct = $33,
       default_subsidy_pct = $34,
       updated_by = $35,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = 1
     RETURNING *`,
    [
      business_name,
      str('owner_name', current.owner_name),
      business_logo_url,
      contact_phone,
      contact_email,
      str('office_address', current.office_address),
      str('village_city', current.village_city),
      str('state', current.state),
      pin_code,
      str('contact_info', current.contact_info),
      default_due_days,
      str('gst_exempt_note', current.gst_exempt_note),
      str('payment_instructions', current.payment_instructions),
      JSON.stringify(mergedRates),
      default_deposit_amount,
      late_fee_per_day,
      grace_period_days,
      str('damage_deduction_rules', current.damage_deduction_rules),
      str('refund_rules', current.refund_rules),
      deposit_billing_unit,
      upi_id,
      str('upi_display_name', current.upi_display_name),
      JSON.stringify(supported_payment_methods),
      payload.reminder_enabled !== undefined ? Boolean(payload.reminder_enabled) : Boolean(current.reminder_enabled),
      reminder_interval_days,
      invoice_prefix,
      invoice_next_sequence,
      payload.show_business_details !== undefined ? Boolean(payload.show_business_details) : Boolean(current.show_business_details),
      payload.show_business_logo !== undefined ? Boolean(payload.show_business_logo) : Boolean(current.show_business_logo),
      str('invoice_footer_message', current.invoice_footer_message),
      pdf_invoice_format,
      payload.tax_enabled !== undefined ? Boolean(payload.tax_enabled) : Boolean(current.tax_enabled),
      default_tax_pct,
      default_subsidy_pct,
      user?.id || null,
    ]
  );

  const updated = r.rows[0];
  await recordAuditLog({
    action: 'update_settings',
    module: payload._section || 'business_settings',
    recordId: 1,
    previousValues: {
      business_name: current.business_name,
      upi_id: current.upi_id,
      default_deposit_amount: current.default_deposit_amount,
      late_fee_per_day: current.late_fee_per_day,
      invoice_prefix: current.invoice_prefix,
      default_due_days: current.default_due_days,
      default_subsidy_pct: current.default_subsidy_pct,
    },
    newValues: {
      business_name: updated.business_name,
      upi_id: updated.upi_id,
      default_deposit_amount: updated.default_deposit_amount,
      late_fee_per_day: updated.late_fee_per_day,
      invoice_prefix: updated.invoice_prefix,
      default_due_days: updated.default_due_days,
      default_subsidy_pct: updated.default_subsidy_pct,
    },
    reason: payload.reason || 'Updated business configuration',
    user,
  });

  return { ...updated, updated_by_name: user?.name || null };
}

export function resolveDefaultRate(settings, equipmentType, fallbackUnit) {
  const rates = settings?.default_rates || DEFAULT_RATES;
  const entry =
    rates[equipmentType] ||
    (equipmentType === 'sprayer' || equipmentType === 'water_pump'
      ? rates.small_tools
      : null);
  if (entry) {
    return {
      rate: Number(entry.rate),
      unit: entry.unit || fallbackUnit || 'hour',
    };
  }
  return { rate: 0, unit: fallbackUnit || 'hour' };
}

// ---------- Effective-Dated Rental Pricing ----------
export async function listPricingRules() {
  const r = await pool.query(
    `SELECT r.*, e.name AS equipment_name, u.name AS updated_by_name
     FROM rental_pricing_rules r
     LEFT JOIN equipment e ON e.id = r.equipment_id
     LEFT JOIN users u ON u.id = COALESCE(r.updated_by, r.created_by)
     ORDER BY r.is_active DESC, r.equipment_type ASC, r.effective_from DESC, r.id DESC`
  );
  return r.rows;
}

async function assertNoPricingOverlap({ equipment_type, equipment_id, effective_from, effective_to, excludeId = null }) {
  const r = await pool.query(
    `SELECT id, label, effective_from, effective_to
     FROM rental_pricing_rules
     WHERE is_active = TRUE
       AND equipment_type = $1
       AND COALESCE(equipment_id, 0) = COALESCE($2::int, 0)
       AND ($3::int IS NULL OR id <> $3)
       AND daterange(effective_from, COALESCE(effective_to, DATE '9999-12-31'), '[]')
        && daterange($4::date, COALESCE($5::date, DATE '9999-12-31'), '[]')
     LIMIT 1`,
    [equipment_type, equipment_id || null, excludeId, effective_from, effective_to || null]
  );
  if (r.rows[0]) {
    throw httpError(
      `Overlapping active pricing rule exists for ${equipment_type} (${r.rows[0].label}). Set an end date or deactivate it first.`,
      409
    );
  }
}

export async function createPricingRule(payload, user) {
  const equipment_type = String(payload.equipment_type || '').trim();
  const label = String(payload.label || equipment_type).trim();
  const rate = Number(payload.rate);
  const billing_unit = String(payload.billing_unit || 'hour').toLowerCase();
  const effective_from = payload.effective_from || getTodayIST();
  const effective_to = payload.effective_to || null;
  const is_active = payload.is_active !== false;
  const equipment_id = payload.equipment_id ? Number(payload.equipment_id) : null;

  if (!equipment_type) throw httpError('Equipment type is required.');
  if (!Number.isFinite(rate) || rate <= 0) throw httpError('Rate must be a positive number.');
  if (!['hour', 'acre', 'day'].includes(billing_unit)) throw httpError('Billing unit must be hour, acre, or day.');
  if (effective_to && effective_to < effective_from) throw httpError('End date cannot be earlier than start date.');

  if (is_active) {
    await assertNoPricingOverlap({ equipment_type, equipment_id, effective_from, effective_to });
  }

  const r = await pool.query(
    `INSERT INTO rental_pricing_rules (
       equipment_type, equipment_id, label, rate, billing_unit,
       effective_from, effective_to, is_active, includes_operator, includes_fuel,
       notes, created_by, updated_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
     RETURNING *`,
    [
      equipment_type,
      equipment_id,
      label,
      rate,
      billing_unit,
      effective_from,
      effective_to,
      is_active,
      payload.includes_operator !== false,
      payload.includes_fuel !== false,
      payload.notes || null,
      user?.id || null,
    ]
  );

  await recordAuditLog({
    action: 'create_pricing_rule',
    module: 'rental_pricing',
    recordId: r.rows[0].id,
    newValues: r.rows[0],
    reason: payload.reason || 'Added rental pricing rule',
    user,
  });

  return r.rows[0];
}

export async function updatePricingRule(id, payload, user) {
  const existing = (await pool.query('SELECT * FROM rental_pricing_rules WHERE id = $1', [id])).rows[0];
  if (!existing) throw httpError('Pricing rule not found.', 404);

  const equipment_type = payload.equipment_type !== undefined ? String(payload.equipment_type).trim() : existing.equipment_type;
  const label = payload.label !== undefined ? String(payload.label).trim() : existing.label;
  const rate = payload.rate !== undefined ? Number(payload.rate) : Number(existing.rate);
  const billing_unit = payload.billing_unit !== undefined ? String(payload.billing_unit).toLowerCase() : existing.billing_unit;
  const effective_from = payload.effective_from || existing.effective_from;
  const effective_to = payload.effective_to === '' ? null : (payload.effective_to ?? existing.effective_to);
  const is_active = payload.is_active !== undefined ? Boolean(payload.is_active) : existing.is_active;
  const equipment_id = payload.equipment_id === '' ? null : (payload.equipment_id ? Number(payload.equipment_id) : existing.equipment_id);

  if (!Number.isFinite(rate) || rate <= 0) throw httpError('Rate must be a positive number.');
  if (!['hour', 'acre', 'day'].includes(billing_unit)) throw httpError('Invalid billing unit.');
  if (effective_to && String(effective_to).slice(0, 10) < String(effective_from).slice(0, 10)) {
    throw httpError('End date cannot be earlier than start date.');
  }

  if (is_active) {
    await assertNoPricingOverlap({
      equipment_type,
      equipment_id,
      effective_from,
      effective_to,
      excludeId: Number(id),
    });
  }

  const r = await pool.query(
    `UPDATE rental_pricing_rules SET
       equipment_type = $1,
       equipment_id = $2,
       label = $3,
       rate = $4,
       billing_unit = $5,
       effective_from = $6,
       effective_to = $7,
       is_active = $8,
       includes_operator = $9,
       includes_fuel = $10,
       notes = $11,
       updated_by = $12,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = $13
     RETURNING *`,
    [
      equipment_type,
      equipment_id,
      label,
      rate,
      billing_unit,
      effective_from,
      effective_to,
      is_active,
      payload.includes_operator !== undefined ? Boolean(payload.includes_operator) : existing.includes_operator,
      payload.includes_fuel !== undefined ? Boolean(payload.includes_fuel) : existing.includes_fuel,
      payload.notes !== undefined ? payload.notes : existing.notes,
      user?.id || null,
      id,
    ]
  );

  await recordAuditLog({
    action: 'update_pricing_rule',
    module: 'rental_pricing',
    recordId: id,
    previousValues: { rate: existing.rate, billing_unit: existing.billing_unit, is_active: existing.is_active },
    newValues: { rate: r.rows[0].rate, billing_unit: r.rows[0].billing_unit, is_active: r.rows[0].is_active },
    reason: payload.reason || 'Updated rental pricing rule',
    user,
  });

  return r.rows[0];
}

// ---------- Effective-Dated Operator Wage Rates ----------
export async function listOperatorWageRates() {
  const r = await pool.query(
    `SELECT owr.*, u.name AS operator_name, o.hourly_wage AS current_operator_wage
     FROM operator_wage_rates owr
     JOIN operators o ON o.id = owr.operator_id
     JOIN users u ON u.id = o.user_id
     ORDER BY owr.is_active DESC, u.name ASC, owr.effective_from DESC, owr.id DESC`
  );
  return r.rows;
}

export async function createOperatorWageRate(payload, user) {
  const operator_id = Number(payload.operator_id);
  const hourly_wage = Number(payload.hourly_wage);
  const effective_from = payload.effective_from || getTodayIST();
  const effective_to = payload.effective_to || null;
  const is_active = payload.is_active !== false;

  if (!operator_id) throw httpError('Select an operator.');
  if (!Number.isFinite(hourly_wage) || hourly_wage <= 0) throw httpError('Hourly wage must be positive.');
  if (effective_to && effective_to < effective_from) throw httpError('End date cannot precede start date.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const opPrev = (await client.query('SELECT hourly_wage FROM operators WHERE id = $1', [operator_id])).rows[0];
    if (!opPrev) throw httpError('Operator not found.', 404);

    // Close previous open-ended active rate cleanly if starting a new active rate
    if (is_active) {
      await client.query(
        `UPDATE operator_wage_rates
         SET effective_to = ($2::date - INTERVAL '1 day')::date, is_active = FALSE
         WHERE operator_id = $1 AND is_active = TRUE AND effective_to IS NULL AND effective_from < $2::date`,
        [operator_id, effective_from]
      );
    }

    const r = await client.query(
      `INSERT INTO operator_wage_rates (
         operator_id, hourly_wage, effective_from, effective_to, is_active, notes, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [operator_id, hourly_wage, effective_from, effective_to, is_active, payload.notes || null, user?.id || null]
    );

    if (is_active) {
      await client.query('UPDATE operators SET hourly_wage = $1 WHERE id = $2', [hourly_wage, operator_id]);
    }

    await recordAuditLog({
      action: 'set_operator_wage',
      module: 'operator_wages',
      recordId: operator_id,
      previousValues: { hourly_wage: opPrev.hourly_wage },
      newValues: { hourly_wage, effective_from, effective_to, is_active },
      reason: payload.notes || 'Configured effective-dated operator wage rate',
      user,
      client,
    });

    await client.query('COMMIT');
    return r.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateOperatorWageRate(id, payload, user) {
  const existing = (await pool.query('SELECT * FROM operator_wage_rates WHERE id = $1', [id])).rows[0];
  if (!existing) throw httpError('Wage rate record not found.', 404);

  const is_active = payload.is_active !== undefined ? Boolean(payload.is_active) : existing.is_active;
  const effective_to = payload.effective_to === '' ? null : (payload.effective_to ?? existing.effective_to);

  const r = await pool.query(
    `UPDATE operator_wage_rates
     SET is_active = $1, effective_to = $2, notes = COALESCE($3, notes)
     WHERE id = $4
     RETURNING *`,
    [is_active, effective_to, payload.notes ?? null, id]
  );

  await recordAuditLog({
    action: 'update_operator_wage_status',
    module: 'operator_wages',
    recordId: id,
    previousValues: { is_active: existing.is_active, effective_to: existing.effective_to },
    newValues: { is_active, effective_to },
    reason: payload.reason || 'Updated wage configuration status',
    user,
  });

  return r.rows[0];
}

// ---------- Deposit Summary (from real tool_rentals) ----------
export async function getDepositSummary() {
  const r = await pool.query(
    `SELECT
       COUNT(*)::int AS total_rentals,
       COALESCE(SUM(deposit_amount), 0) AS total_deposits_collected,
       COALESCE(SUM(late_fee), 0) AS total_late_fees,
       COALESCE(SUM(damage_deduction), 0) AS total_damage_deductions,
       COALESCE(SUM(refund_amount), 0) AS total_refunded
     FROM tool_rentals`
  );
  return r.rows[0];
}

// ---------- User & Role Management ----------
const ALLOWED_ROLES = new Set(['admin', 'manager', 'operator', 'farmer']);

export async function listUsers() {
  const r = await pool.query(
    `SELECT id, name, email, phone, role, COALESCE(is_active, TRUE) AS is_active, created_at, updated_at
     FROM users
     ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'manager' THEN 2 WHEN 'operator' THEN 3 ELSE 4 END, id ASC`
  );
  return r.rows;
}

export async function createUser(payload, actor) {
  const name = String(payload.name || '').trim();
  const email = payload.email ? String(payload.email).trim().toLowerCase() : null;
  const phone = String(payload.phone || '').trim();
  const role = String(payload.role || 'manager').toLowerCase();
  const password = String(payload.password || '');

  if (!name || !phone) throw httpError('Name and mobile number are required.');
  if (!ALLOWED_ROLES.has(role)) throw httpError('Invalid role selected.');
  if (password.length < 8) throw httpError('Password must be at least 8 characters.');

  const hash = await bcrypt.hash(password, 10);
  let r;
  try {
    r = await pool.query(
      `INSERT INTO users (name, email, phone, password, role, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id, name, email, phone, role, is_active, created_at`,
      [name, email, phone, hash, role]
    );
  } catch (err) {
    if (err.code === '23505') {
      throw httpError('A user with this email or mobile number already exists.', 409);
    }
    throw err;
  }

  await recordAuditLog({
    action: 'create_user',
    module: 'user_management',
    recordId: r.rows[0].id,
    newValues: { name, email, phone, role, is_active: true },
    reason: 'Created new system user',
    user: actor,
  });

  return r.rows[0];
}

export async function updateUser(id, payload, actor) {
  const targetId = Number(id);
  const existing = (await pool.query('SELECT id, name, email, phone, role, is_active FROM users WHERE id = $1', [targetId])).rows[0];
  if (!existing) throw httpError('User not found.', 404);

  const name = payload.name !== undefined ? String(payload.name).trim() : existing.name;
  const email = payload.email !== undefined ? (String(payload.email).trim().toLowerCase() || null) : existing.email;
  const phone = payload.phone !== undefined ? String(payload.phone).trim() : existing.phone;
  const role = payload.role !== undefined ? String(payload.role).toLowerCase() : existing.role;
  const is_active = payload.is_active !== undefined ? Boolean(payload.is_active) : existing.is_active;

  if (!ALLOWED_ROLES.has(role)) throw httpError('Invalid role.');
  if (Number(actor?.id) === targetId && role !== existing.role) {
    throw httpError('You cannot change your own role.', 403);
  }
  if (Number(actor?.id) === targetId && !is_active) {
    throw httpError('You cannot deactivate your own account.', 403);
  }

  const r = await pool.query(
    `UPDATE users
     SET name = $1, email = $2, phone = $3, role = $4, is_active = $5, updated_at = CURRENT_TIMESTAMP
     WHERE id = $6
     RETURNING id, name, email, phone, role, is_active, created_at, updated_at`,
    [name, email, phone, role, is_active, targetId]
  );

  await recordAuditLog({
    action: 'update_user',
    module: 'user_management',
    recordId: targetId,
    previousValues: { name: existing.name, role: existing.role, is_active: existing.is_active },
    newValues: { name, role, is_active },
    reason: payload.reason || 'Updated user details or permissions',
    user: actor,
  });

  return r.rows[0];
}

export async function resetUserPassword(id, newPassword, actor) {
  const targetId = Number(id);
  if (!newPassword || String(newPassword).length < 8) {
    throw httpError('New password must be at least 8 characters.');
  }
  const existing = (await pool.query('SELECT id, name FROM users WHERE id = $1', [targetId])).rows[0];
  if (!existing) throw httpError('User not found.', 404);

  const hash = await bcrypt.hash(String(newPassword), 10);
  await pool.query('UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [hash, targetId]);

  await recordAuditLog({
    action: 'reset_password',
    module: 'user_management',
    recordId: targetId,
    newValues: { password_reset: true },
    reason: 'Admin password reset',
    user: actor,
  });

  return { id: targetId, reset: true };
}
