export const RENTAL_CATALOG = [
  {
    equipment_type: 'tractor',
    label: 'Tractor + Rotavator',
    rate: 1000,
    billing_unit: 'hour',
    unit_label: 'Per hour',
  },
  {
    equipment_type: 'seed_drill',
    label: 'Seed Drill',
    rate: 900,
    billing_unit: 'acre',
    unit_label: 'Per acre',
  },
  {
    equipment_type: 'combine_harvester',
    label: 'Combine Harvester',
    rate: 2000,
    billing_unit: 'acre',
    unit_label: 'Per acre',
  },
  {
    equipment_type: 'sprayer',
    label: 'Battery Sprayers',
    rate: 300,
    billing_unit: 'day',
    unit_label: 'Per day',
  },
  {
    equipment_type: 'water_pump',
    label: 'Water Pumps',
    rate: 300,
    billing_unit: 'day',
    unit_label: 'Per day',
  },
];

export const RENTAL_BY_TYPE = Object.fromEntries(
  RENTAL_CATALOG.map((item) => [item.equipment_type, item])
);

export const BIGHA_TO_ACRES_FACTOR = 0.625;

export function convertBighaToAcres(bighas) {
  return Number((Number(bighas) * BIGHA_TO_ACRES_FACTOR).toFixed(2));
}

export function getTodayIST() {
  // Returns YYYY-MM-DD in Asia/Kolkata business timezone
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isPastDateIST(dateStr) {
  if (!dateStr) return false;
  const clean = String(dateStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return true;
  return clean < getTodayIST();
}

export function normalizeCrop(crop) {
  if (!crop) return null;
  const lower = String(crop).trim().toLowerCase();
  if (lower === 'wheat') return 'wheat';
  if (lower === 'soybean' || lower === 'soyabean') return 'soybean';
  return null;
}
