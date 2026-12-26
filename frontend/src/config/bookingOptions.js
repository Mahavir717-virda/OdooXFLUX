export const EQUIPMENT_TYPES = [
  { value: 'tractor', label: 'Tractor' },
  { value: 'seed_drill', label: 'Seed Drill' },
  { value: 'combine_harvester', label: 'Combine Harvester' },
  { value: 'straw_reaper', label: 'Straw Reaper' },
  { value: 'rotavator', label: 'Rotavator' },
  { value: 'sprayer', label: 'Sprayer' },
  { value: 'water_pump', label: 'Water Pump' },
];

export const CROP_OPTIONS = [
  { value: 'soybean', label: 'Soybean' },
  { value: 'wheat', label: 'Wheat' },
];

export const REQUEST_SOURCES = [
  { value: 'phone', label: 'Phone' },
  { value: 'voice', label: 'AI Voice' },
  { value: 'missed_call', label: 'Missed Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'walk_in', label: 'Walk-in' },
];

export function formatLabel(value) {
  if (!value) return '—';
  return String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
