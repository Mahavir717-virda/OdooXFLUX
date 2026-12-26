import { getFarmerByPhone } from '../services/farmer.service.js';

const sessions = new Map();

const MAX_CALL_DURATION_MS = 10 * 60 * 1000; // 10 minutes safety timeout

export async function createCallSession({ callSid, streamSid, callerPhone }) {
  if (sessions.has(callSid)) {
    return sessions.get(callSid);
  }

  let farmer = null;
  if (callerPhone) {
    try {
      farmer = await getFarmerByPhone(callerPhone);
    } catch (err) {
      console.error('[Voice] Farmer phone lookup failed:', err.message);
    }
  }

  const session = {
    callSid,
    streamSid,
    callerPhone: callerPhone || null,
    farmer,
    collectedFields: {
      farmer_name: farmer?.name || null,
      village: farmer?.village_name || null,
      equipment_type: null,
      area_acres: null,
      crop: null,
      requested_date: null,
      notes: null,
    },
    history: [],
    isAiSpeaking: false,
    processingTurn: false,
    bookingSaving: false,
    bookingId: null,
    closed: false,
    createdAt: Date.now(),
    timeoutHandle: null,
  };

  session.timeoutHandle = setTimeout(() => {
    deleteCallSession(callSid);
  }, MAX_CALL_DURATION_MS);

  sessions.set(callSid, session);
  return session;
}

export function getCallSession(callSid) {
  return sessions.get(callSid) || null;
}

export function appendCallHistory(session, role, text) {
  if (!session || !text) return;
  session.history.push({
    role,
    text: String(text).trim(),
    timestamp: new Date().toISOString(),
  });
}

export function formatCallTranscript(session) {
  if (!session || !session.history.length) return '';
  return session.history
    .map((entry) => `${entry.role === 'user' ? 'Farmer' : 'AI'}: ${entry.text}`)
    .join('\n');
}

export function deleteCallSession(callSid) {
  const session = sessions.get(callSid);
  if (!session) return;
  session.closed = true;
  if (session.timeoutHandle) {
    clearTimeout(session.timeoutHandle);
    session.timeoutHandle = null;
  }
  sessions.delete(callSid);
}
