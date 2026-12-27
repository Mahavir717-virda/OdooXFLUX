import crypto from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import pool from '../config/db.js';
import { formatDateIST } from '../utils/validate.js';

const pendingContext = new Map();
const CONTEXT_TTL_MS = 15 * 60 * 1000;

export const ALLOWED_PURPOSES = new Set([
  'booking',
  'payment_reminder',
  'booking_update',
  'work_confirm',
  'announcement',
]);

let cachedGenAi = null;
function getGenAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedGenAi) cachedGenAi = new GoogleGenAI({ apiKey });
  return cachedGenAi;
}

export function savePendingCallContext(data) {
  const refId = crypto.randomBytes(6).toString('hex');
  const timer = setTimeout(() => pendingContext.delete(refId), CONTEXT_TTL_MS);
  if (typeof timer.unref === 'function') timer.unref();
  pendingContext.set(refId, { ...data, createdAt: Date.now(), timer });
  return refId;
}

export function takePendingCallContext(refId) {
  if (!refId) return null;
  const entry = pendingContext.get(String(refId));
  if (!entry) return null;
  clearTimeout(entry.timer);
  pendingContext.delete(String(refId));
  return entry;
}

export function isWithinCallingHoursIST() {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr);
  return hour >= 9 && hour < 20; // 9:00 AM to 8:00 PM IST
}

function formatInrHindi(amount) {
  const n = Math.round(Number(amount || 0));
  return `${n.toLocaleString('en-IN')} रुपये`;
}

export async function loadPaymentReminderData({ invoiceId, farmerId }) {
  if (invoiceId) {
    const r = await pool.query(
      `SELECT i.id AS invoice_id,
              i.invoice_number,
              i.total_amount,
              i.paid_amount,
              i.balance_amount,
              i.due_date,
              i.status,
              b.id AS booking_id,
              b.equipment_type,
              COALESCE(b.farmer_id, tr.farmer_id) AS farmer_id,
              u.name AS farmer_name,
              u.phone AS farmer_phone
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       JOIN users u ON u.id = f.user_id
       WHERE i.id = $1`,
      [Number(invoiceId)]
    );
    return r.rows[0] || null;
  }

  if (farmerId) {
    const r = await pool.query(
      `SELECT i.id AS invoice_id,
              i.invoice_number,
              i.total_amount,
              i.paid_amount,
              i.balance_amount,
              i.due_date,
              i.status,
              b.id AS booking_id,
              b.equipment_type,
              COALESCE(b.farmer_id, tr.farmer_id) AS farmer_id,
              u.name AS farmer_name,
              u.phone AS farmer_phone
       FROM invoices i
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
       JOIN users u ON u.id = f.user_id
       WHERE COALESCE(b.farmer_id, tr.farmer_id) = $1
         AND i.status IN ('unpaid', 'partial', 'overdue')
         AND i.balance_amount > 0
       ORDER BY i.due_date ASC NULLS LAST, i.id ASC
       LIMIT 1`,
      [Number(farmerId)]
    );
    return r.rows[0] || null;
  }
  return null;
}

export async function loadBookingCallData(bookingId) {
  const r = await pool.query(
    `SELECT b.id AS booking_id,
            b.farmer_id,
            b.equipment_type,
            b.area_acres,
            b.crop,
            b.requested_date,
            b.status,
            u.name AS farmer_name,
            u.phone AS farmer_phone,
            v.name AS village_name,
            ba.start_time,
            e.name AS equipment_name,
            e.code AS equipment_code,
            ou.name AS operator_name,
            w.actual_area_acres,
            w.actual_hours,
            w.completed_at,
            COALESCE(w.farmer_confirmed, FALSE) AS farmer_confirmed
     FROM bookings b
     JOIN farmers f ON f.id = b.farmer_id
     JOIN users u ON u.id = f.user_id
     LEFT JOIN villages v ON v.id = b.village_id
     LEFT JOIN booking_assignments ba ON ba.booking_id = b.id AND ba.status <> 'cancelled'
     LEFT JOIN equipment e ON e.id = ba.equipment_id
     LEFT JOIN operators op ON op.id = ba.operator_id
     LEFT JOIN users ou ON ou.id = op.user_id
     LEFT JOIN work_logs w ON w.booking_id = b.id
     WHERE b.id = $1
     ORDER BY ba.id DESC NULLS LAST
     LIMIT 1`,
    [Number(bookingId)]
  );
  return r.rows[0] || null;
}

const EQUIP_HI = {
  tractor: 'ट्रैक्टर',
  seed_drill: 'सीड ड्रिल',
  combine_harvester: 'कंबाइन हार्वेस्टर',
  straw_reaper: 'स्ट्रॉ रीपर',
  rotavator: 'रोटावेटर',
  sprayer: 'स्प्रेयर',
  water_pump: 'वॉटर पंप',
};

export function buildPurposeGreeting(purpose, data = {}) {
  const farmerName = data.farmer_name || 'किसान भाई';

  if (purpose === 'payment_reminder') {
    const invLabel = data.invoice_number || `INV-${data.invoice_id}`;
    const dueStr = data.due_date ? formatDateIST(data.due_date) : '';
    const duePart = dueStr ? ` देय तारीख ${dueStr} है।` : '';
    return `नमस्ते ${farmerName} जी, मैं धरती एग्री रेंटल्स से बोल रहा हूँ। आपके बिल नंबर ${invLabel} की बकाया राशि ${formatInrHindi(data.balance_amount)} है।${duePart} आप नकद भुगतान कब तक कर पाएंगे?`;
  }

  if (purpose === 'booking_update') {
    const equipHi = EQUIP_HI[data.equipment_type] || data.equipment_name || 'मशीन';
    const dateStr = data.requested_date ? formatDateIST(data.requested_date) : '';
    const opPart = data.operator_name ? ` आपके ऑपरेटर ${data.operator_name} होंगे।` : '';
    const codePart = data.equipment_code ? ` (${data.equipment_code})` : '';
    const statusHi =
      data.status === 'cancelled'
        ? 'रद्द कर दी गई है'
        : data.status === 'assigned'
          ? 'की मशीन और ऑपरेटर तय कर दिए गए हैं'
          : data.status === 'completed'
            ? 'पूरी हो गई है'
            : 'दर्ज है';
    return `नमस्ते ${farmerName} जी, धरती एग्री रेंटल्स से आपकी ${equipHi}${codePart} बुकिंग नंबर ${data.booking_id}${dateStr ? ` (तारीख ${dateStr})` : ''} ${statusHi}।${opPart} क्या आपका कोई सवाल है?`;
  }

  if (purpose === 'work_confirm') {
    const equipHi = EQUIP_HI[data.equipment_type] || data.equipment_name || 'मशीन';
    const areaPart = data.actual_area_acres ? `${data.actual_area_acres} एकड़ में ` : '';
    return `नमस्ते ${farmerName} जी, धरती एग्री रेंटल्स से बात कर रहा हूँ। आपके खेत में ${areaPart}${equipHi} (बुकिंग नंबर ${data.booking_id}) का काम पूरा हो गया है। क्या काम ठीक से हो गया है?`;
  }

  if (purpose === 'announcement') {
    return (
      String(data.message || '').trim() ||
      `नमस्ते ${farmerName} जी, धरती एग्री रेंटल्स की ओर से एक महत्वपूर्ण सूचना है। अधिक जानकारी के लिए हमारे कार्यालय से संपर्क करें। धन्यवाद!`
    );
  }

  return 'नमस्ते! धरती एग्री रेंटल्स में आपका स्वागत है। मैं आपकी मशीन बुकिंग में मदद कर सकता हूँ। आपको कौनसी मशीन चाहिए?';
}

const NON_BOOKING_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    intent: {
      type: Type.STRING,
      description: 'One of: confirm, question, reschedule, dispute, goodbye, unclear',
    },
    confirmed: {
      type: Type.BOOLEAN,
      description: 'True only if the farmer clearly confirmed work completion or acknowledged the payment reminder.',
    },
    reply_hi: {
      type: Type.STRING,
      description: 'Short, polite Hindi response in Devanagari (1-2 sentences).',
    },
    end_call: {
      type: Type.BOOLEAN,
      description: 'True if conversation is complete and we should say goodbye and end the call.',
    },
  },
  required: ['intent', 'confirmed', 'reply_hi', 'end_call'],
};

/**
 * Handles one conversational turn for non-booking call modes using Gemini.
 * Never mentions UPI or online payment — Dharti accepts Cash only.
 */
export async function processPurposeTurn({ session, userTranscript }) {
  const ai = getGenAiClient();
  const data = session.purposeData || {};

  if (!ai) {
    return {
      intent: 'goodbye',
      confirmed: true,
      reply_hi: 'धन्यवाद! आपकी जानकारी नोट कर ली गई है। धरती एग्री रेंटल्स से संपर्क के लिए धन्यवाद, नमस्कार!',
      end_call: true,
    };
  }

  const contextLines =
    session.purpose === 'payment_reminder'
      ? `Purpose: Payment Due Reminder (CASH ONLY — never mention UPI or online payments).
Invoice: ${data.invoice_number || `INV-${data.invoice_id}`}
Total: Rs ${data.total_amount}, Paid: Rs ${data.paid_amount}, Balance Due: Rs ${data.balance_amount}
Due Date: ${data.due_date ? formatDateIST(data.due_date) : 'N/A'}
If farmer promises a payment date or says they will pay cash, thank them warmly, confirm it is noted, and set confirmed=true, end_call=true.`
      : session.purpose === 'work_confirm'
        ? `Purpose: Confirm completed farm work for Booking #${data.booking_id}.
Equipment: ${data.equipment_name || data.equipment_type}, Actual Area: ${data.actual_area_acres ?? 'N/A'} acres, Actual Hours: ${data.actual_hours ?? 'N/A'} hrs.
If farmer clearly says yes/haan/theek hai, set confirmed=true, thank them, and set end_call=true. If they report a problem, apologize, say our manager will call back, set confirmed=false, end_call=true.`
        : `Purpose: Booking update for Booking #${data.booking_id}.
Equipment: ${data.equipment_name || data.equipment_type} (${data.equipment_code || 'TBD'}), Operator: ${data.operator_name || 'TBD'}, Date: ${data.requested_date ? formatDateIST(data.requested_date) : 'TBD'}, Status: ${data.status}.
Answer simply in Hindi. When the farmer is satisfied or says thank you/bye, set end_call=true.`;

  const historyText = session.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Farmer' : 'AI'}: ${m.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    contents: `${historyText ? `Conversation so far:\n${historyText}\n\n` : ''}Farmer just said: "${userTranscript}"\nReturn JSON.`,
    config: {
      systemInstruction: `You are a polite Hindi telephone assistant for Dharti Agri Rentals (धरती एग्री रेंटल्स).
${contextLines}
Keep reply_hi short (1-2 natural Devanagari sentences). Never invent prices or unverified details.`,
      responseMimeType: 'application/json',
      responseSchema: NON_BOOKING_SCHEMA,
      temperature: 0.2,
    },
  });

  try {
    return JSON.parse(response.text);
  } catch {
    return {
      intent: 'goodbye',
      confirmed: false,
      reply_hi: 'धन्यवाद! हमारी टीम आपसे जल्द संपर्क करेगी। नमस्कार!',
      end_call: true,
    };
  }
}

export async function logVoiceReminder({ invoiceId, farmerId, messageText, performedBy = null }) {
  if (!invoiceId || !farmerId) return;
  try {
    await pool.query(
      `INSERT INTO payment_reminders (invoice_id, farmer_id, channel, delivery_status, message_text, sent_by)
       VALUES ($1, $2, 'voice_call', 'called', $3, $4)`,
      [Number(invoiceId), Number(farmerId), String(messageText || '').slice(0, 1000), performedBy]
    );
  } catch (err) {
    console.warn('[Exotel Voice] Could not log payment reminder:', err.message);
  }
}

export async function markWorkConfirmedByVoice(bookingId) {
  if (!bookingId) return false;
  try {
    const r = await pool.query(
      'UPDATE work_logs SET farmer_confirmed = TRUE WHERE booking_id = $1 AND completed_at IS NOT NULL RETURNING id',
      [Number(bookingId)]
    );
    return Boolean(r.rows[0]);
  } catch (err) {
    console.warn('[Exotel Voice] Could not confirm work log:', err.message);
    return false;
  }
}
