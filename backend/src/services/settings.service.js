import pool from '../config/db.js';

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
  contact_phone: '',
  contact_email: '',
  office_address: '',
  default_due_days: 15,
  gst_exempt_note:
    'GST is not charged: agricultural machine hire for farming services is GST-exempt.',
  payment_instructions:
    'Pay via Cash or UPI at the Dharti Agri Rentals office. Please quote the invoice number as reference.',
  default_rates: DEFAULT_RATES,
};

export async function getSettings(client = pool) {
  try {
    const r = await client.query('SELECT * FROM business_settings WHERE id = 1');
    if (r.rows[0]) {
      return {
        ...FALLBACK_SETTINGS,
        ...r.rows[0],
        default_rates: {
          ...DEFAULT_RATES,
          ...(r.rows[0].default_rates || {}),
        },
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

export async function updateSettings(payload, userId) {
  const current = await getSettings();

  const business_name =
    payload.business_name !== undefined
      ? String(payload.business_name).trim() || current.business_name
      : current.business_name;
  const contact_phone =
    payload.contact_phone !== undefined
      ? String(payload.contact_phone).trim()
      : current.contact_phone;
  const contact_email =
    payload.contact_email !== undefined
      ? String(payload.contact_email).trim()
      : current.contact_email;
  const office_address =
    payload.office_address !== undefined
      ? String(payload.office_address).trim()
      : current.office_address;
  const default_due_days =
    payload.default_due_days !== undefined
      ? Math.max(0, Math.min(365, Number(payload.default_due_days) || 0))
      : current.default_due_days;
  const gst_exempt_note =
    payload.gst_exempt_note !== undefined
      ? String(payload.gst_exempt_note).trim() || current.gst_exempt_note
      : current.gst_exempt_note;
  const payment_instructions =
    payload.payment_instructions !== undefined
      ? String(payload.payment_instructions).trim() || current.payment_instructions
      : current.payment_instructions;

  const mergedRates = { ...current.default_rates };
  if (payload.default_rates && typeof payload.default_rates === 'object') {
    for (const [key, val] of Object.entries(payload.default_rates)) {
      if (val && typeof val === 'object') {
        const numericRate = Number(val.rate);
        if (!Number.isFinite(numericRate) || numericRate < 0) {
          throw Object.assign(
            new Error(`Invalid rate for ${key}. Rate must be non-negative.`),
            { statusCode: 400 }
          );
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

  const r = await pool.query(
    `INSERT INTO business_settings (
       id, business_name, contact_phone, contact_email, office_address,
       default_due_days, gst_exempt_note, payment_instructions, default_rates,
       updated_by, updated_at
     )
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, CURRENT_TIMESTAMP)
     ON CONFLICT (id) DO UPDATE SET
       business_name = EXCLUDED.business_name,
       contact_phone = EXCLUDED.contact_phone,
       contact_email = EXCLUDED.contact_email,
       office_address = EXCLUDED.office_address,
       default_due_days = EXCLUDED.default_due_days,
       gst_exempt_note = EXCLUDED.gst_exempt_note,
       payment_instructions = EXCLUDED.payment_instructions,
       default_rates = EXCLUDED.default_rates,
       updated_by = EXCLUDED.updated_by,
       updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [
      business_name,
      contact_phone,
      contact_email,
      office_address,
      default_due_days,
      gst_exempt_note,
      payment_instructions,
      JSON.stringify(mergedRates),
      userId || null,
    ]
  );

  return r.rows[0];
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
