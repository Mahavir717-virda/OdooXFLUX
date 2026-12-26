import { getTodayIST } from './ai.prompt.js';

export const VALID_EQUIPMENT_TYPES = new Set([
  'tractor',
  'seed_drill',
  'combine_harvester',
  'straw_reaper',
  'rotavator',
  'sprayer',
  'water_pump',
]);

const EQUIPMENT_ALIASES = {
  tractor: 'tractor',
  'ट्रैक्टर': 'tractor',
  trector: 'tractor',
  seed_drill: 'seed_drill',
  'seed drill': 'seed_drill',
  'सीड ड्रिल': 'seed_drill',
  'बुवाई मशीन': 'seed_drill',
  combine_harvester: 'combine_harvester',
  'combine harvester': 'combine_harvester',
  combine: 'combine_harvester',
  harvester: 'combine_harvester',
  'कंबाइन': 'combine_harvester',
  'हार्वेस्टर': 'combine_harvester',
  straw_reaper: 'straw_reaper',
  'straw reaper': 'straw_reaper',
  reaper: 'straw_reaper',
  'स्ट्रॉ रीपर': 'straw_reaper',
  'भूसा मशीन': 'straw_reaper',
  rotavator: 'rotavator',
  'रोटावेटर': 'rotavator',
  sprayer: 'sprayer',
  'स्प्रेयर': 'sprayer',
  water_pump: 'water_pump',
  'water pump': 'water_pump',
  pump: 'water_pump',
  'वॉटर पंप': 'water_pump',
  'पंप': 'water_pump',
};

const VALID_INTENTS = new Set([
  'create_booking',
  'provide_info',
  'confirm',
  'reject',
  'cancel',
  'unclear',
  'greeting',
]);

const VALID_ACTIONS = new Set([
  'ask_field',
  'ask_confirmation',
  'create_booking',
  'cancel_call',
  'repeat_request',
]);

export function normalizeEquipmentType(raw) {
  if (!raw) return null;
  const key = String(raw).trim().toLowerCase();
  if (VALID_EQUIPMENT_TYPES.has(key)) return key;
  if (EQUIPMENT_ALIASES[key]) return EQUIPMENT_ALIASES[key];
  return null;
}

export function normalizeAreaAcres(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0 || num > 5000) return null;
  return Math.round(num * 100) / 100;
}

export function normalizeRequestedDate(raw) {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const parsed = new Date(`${str}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return null;

  const { dateISO } = getTodayIST();
  if (str < dateISO) return null;
  return str;
}

export function computeMissingFields(fields, isFarmerRegistered) {
  const missing = [];
  if (!isFarmerRegistered) {
    if (!fields.farmer_name) missing.push('farmer_name');
    if (!fields.village) missing.push('village');
  }
  if (!fields.equipment_type) missing.push('equipment_type');
  if (!fields.area_acres) missing.push('area_acres');
  if (!fields.crop) missing.push('crop');
  if (!fields.requested_date) missing.push('requested_date');
  return missing;
}

/**
 * Validate and sanitize Gemini's structured JSON output against backend rules.
 * Merges valid newly extracted fields into existing collectedFields.
 */
export function validateAiTurnOutput(rawOutput, currentFields = {}, isFarmerRegistered = false) {
  const output = rawOutput && typeof rawOutput === 'object' ? rawOutput : {};
  const incoming =
    output.collected_fields && typeof output.collected_fields === 'object'
      ? output.collected_fields
      : {};

  const merged = { ...currentFields };

  if (incoming.farmer_name && String(incoming.farmer_name).trim().length >= 2) {
    merged.farmer_name = String(incoming.farmer_name).trim().slice(0, 100);
  }
  if (incoming.village && String(incoming.village).trim().length >= 2) {
    merged.village = String(incoming.village).trim().slice(0, 100);
  }

  const eq = normalizeEquipmentType(incoming.equipment_type);
  if (eq) merged.equipment_type = eq;

  const area = normalizeAreaAcres(incoming.area_acres);
  if (area !== null) merged.area_acres = area;

  if (incoming.crop && String(incoming.crop).trim().length >= 2) {
    merged.crop = String(incoming.crop).trim().toLowerCase().slice(0, 100);
  }

  const reqDate = normalizeRequestedDate(incoming.requested_date);
  if (reqDate) merged.requested_date = reqDate;

  if (incoming.notes && String(incoming.notes).trim()) {
    merged.notes = String(incoming.notes).trim().slice(0, 500);
  }

  const missing = computeMissingFields(merged, isFarmerRegistered);

  let intent = VALID_INTENTS.has(output.intent) ? output.intent : 'provide_info';
  let nextAction = VALID_ACTIONS.has(output.next_action) ? output.next_action : 'ask_field';

  // Never allow booking creation if mandatory fields are still missing
  if (nextAction === 'create_booking' && missing.length > 0) {
    nextAction = 'ask_field';
    intent = 'provide_info';
  }

  const responseHi =
    typeof output.response_hi === 'string' && output.response_hi.trim()
      ? output.response_hi.trim()
      : 'कृपया दोबारा बताएं, आपकी बात स्पष्ट नहीं सुनाई दी।';

  return {
    intent,
    collected_fields: merged,
    missing_fields: missing,
    next_action: nextAction,
    response_hi: responseHi,
  };
}
