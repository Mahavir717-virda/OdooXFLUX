import { Router } from 'express';
import { processVoiceTurn } from '../ai/ai.service.js';
import { createBooking, getBookingByVoiceCallSid } from '../services/booking.service.js';
import { findOrRegisterVoiceFarmer } from '../services/farmer.service.js';
import {
  appendCallHistory,
  createCallSession,
  deleteCallSession,
  formatCallTranscript,
  getCallSession,
} from './conversation.manager.js';

const router = Router();

const WELCOME_GREETING_HI =
  'नमस्ते! धरती एग्री रेंटल्स में आपका स्वागत है। मैं आपकी मशीन बुकिंग में मदद कर सकता हूँ। आपको कौनसी मशीन चाहिए?';

async function synthesizeBrowserWav(text) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey || !text) return null;
  try {
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify({
        text: String(text).trim(),
        language_code: 'hi-IN',
        model: 'bulbul:v4-flash',
        speaker: process.env.SARVAM_TTS_SPEAKER || 'kavya_hi_conversational',
        speech_sample_rate: 16000,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.audios?.[0] || null;
  } catch {
    return null;
  }
}

router.post('/start', async (req, res) => {
  try {
    const phone = String(req.body?.phone || '').trim() || null;
    const callSid = `SIM_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const session = await createCallSession({
      callSid,
      streamSid: `STR_${callSid}`,
      callerPhone: phone,
    });
    appendCallHistory(session, 'assistant', WELCOME_GREETING_HI);
    const audioBase64 = await synthesizeBrowserWav(WELCOME_GREETING_HI);
    return res.json({
      callSid,
      farmer: session.farmer
        ? { id: session.farmer.id, name: session.farmer.name, village: session.farmer.village_name }
        : null,
      collected_fields: session.collectedFields,
      reply_hi: WELCOME_GREETING_HI,
      audio_base64: audioBase64,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/turn', async (req, res) => {
  try {
    const { callSid, text } = req.body || {};
    const session = getCallSession(callSid);
    if (!session) {
      return res.status(404).json({ error: 'Call session not found. Click Start Call first.' });
    }
    const clean = String(text || '').trim();
    if (!clean) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    appendCallHistory(session, 'user', clean);
    const aiResult = await processVoiceTurn({ state: session, userTranscript: clean });
    session.collectedFields = aiResult.collected_fields;

    let replyText = aiResult.response_hi;
    let booking = null;

    if (aiResult.next_action === 'create_booking') {
      const existing = await getBookingByVoiceCallSid(session.callSid);
      if (existing) {
        booking = existing;
      } else {
        let farmer = session.farmer;
        if (!farmer?.id) {
          farmer = await findOrRegisterVoiceFarmer({
            phone: session.callerPhone || '9000000999',
            name: session.collectedFields.farmer_name,
            villageName: session.collectedFields.village,
          });
          session.farmer = farmer;
        }
        booking = await createBooking({
          farmer_id: farmer.id,
          village_id: farmer.village_id || null,
          equipment_type: session.collectedFields.equipment_type,
          area_acres: session.collectedFields.area_acres,
          crop: session.collectedFields.crop,
          requested_date: session.collectedFields.requested_date,
          request_source: 'voice',
          notes: session.collectedFields.notes || 'Created via AI Hindi Voice Tester',
          voice_call_sid: session.callSid,
          voice_transcript: formatCallTranscript(session),
        });
        session.bookingId = booking.id;
      }
      replyText = `धन्यवाद! आपकी बुकिंग (#${booking.id}) दर्ज कर दी गई है। हमारी टीम उपलब्धता जांच कर आपको कन्फर्म करेगी।`;
    }

    appendCallHistory(session, 'assistant', replyText);
    const audioBase64 = await synthesizeBrowserWav(replyText);

    return res.json({
      intent: aiResult.intent,
      next_action: aiResult.next_action,
      collected_fields: session.collectedFields,
      missing_fields: aiResult.missing_fields,
      reply_hi: replyText,
      booking: booking
        ? { id: booking.id, status: booking.status, equipment_type: booking.equipment_type, requested_date: booking.requested_date }
        : null,
      audio_base64: audioBase64,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/end', (req, res) => {
  if (req.body?.callSid) deleteCallSession(req.body.callSid);
  return res.json({ ok: true });
});

router.get('/', (_req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Dharti Agri — Hindi Voice Agent Tester</title>
<style>
  body { font-family: system-ui, sans-serif; background: #f3f7f4; color: #16241a; margin: 0; padding: 24px; }
  .wrap { max-width: 920px; margin: 0 auto; display: grid; grid-template-columns: 1.4fr 1fr; gap: 16px; }
  .card { background: #fff; border: 1px solid #d7e3da; border-radius: 12px; padding: 18px; box-shadow: 0 2px 8px rgba(0,0,0,.04); }
  h1 { margin: 0 0 4px; font-size: 20px; color: #1f6f43; }
  .sub { font-size: 13px; color: #54665a; margin: 0 0 14px; }
  .row { display: flex; gap: 8px; margin-bottom: 10px; }
  input { flex: 1; padding: 9px 11px; border: 1px solid #bfd0c3; border-radius: 8px; font-size: 14px; }
  button { padding: 9px 14px; border: 0; border-radius: 8px; background: #1f6f43; color: #fff; font-weight: 600; cursor: pointer; }
  button.sec { background: #e8f3ec; color: #1f6f43; border: 1px solid #bfd9c8; }
  button.danger { background: #fee2e2; color: #b91c1c; }
  button:disabled { opacity: .5; cursor: not-allowed; }
  #log { height: 340px; overflow-y: auto; border: 1px solid #e2ebe4; border-radius: 8px; padding: 12px; background: #fafcfa; display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
  .msg { padding: 8px 11px; border-radius: 8px; max-width: 88%; font-size: 14px; line-height: 1.4; }
  .ai { background: #e8f3ec; align-self: flex-start; }
  .user { background: #1f6f43; color: #fff; align-self: flex-end; }
  pre { background: #f4f7f5; border: 1px solid #e2ebe4; border-radius: 8px; padding: 10px; font-size: 12.5px; overflow-x: auto; margin: 0; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #dcfce7; color: #166534; margin-top: 8px; }
  @media (max-width: 720px) { .wrap { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h1>Hindi AI Voice Agent Tester</h1>
    <p class="sub">Uses real Gemini AI + Sarvam Hindi TTS + PostgreSQL booking (dev only, no Twilio needed).</p>
    <div class="row">
      <input id="phone" placeholder="Farmer phone (e.g. 9499667195)" />
      <button id="startBtn">Start Call</button>
      <button id="endBtn" class="danger" disabled>End</button>
    </div>
    <div id="log"></div>
    <div class="row">
      <input id="msgInput" placeholder="Type Hindi/Hinglish or click Speak..." disabled />
      <button id="micBtn" class="sec" disabled>Speak</button>
      <button id="sendBtn" disabled>Send</button>
    </div>
  </div>
  <div class="card">
    <h1 style="font-size:16px">Collected Booking Fields</h1>
    <pre id="fields">{}</pre>
    <div id="bookingBox"></div>
    <p class="sub" style="margin-top:12px">Try saying:<br/><em>"Mujhe kal Rampur mein soyabean ke liye 2 acre tractor chahiye"</em></p>
  </div>
</div>
<script>
let callSid = null;
const el = (id) => document.getElementById(id);
function addMsg(who, text) {
  const d = document.createElement('div');
  d.className = 'msg ' + who;
  d.textContent = text;
  el('log').appendChild(d);
  el('log').scrollTop = el('log').scrollHeight;
}
function playWav(b64) {
  if (!b64) return;
  try { new Audio('data:audio/wav;base64,' + b64).play().catch(() => {}); } catch {}
}
el('startBtn').onclick = async () => {
  el('log').innerHTML = '';
  el('bookingBox').innerHTML = '';
  const res = await fetch('/api/v1/voice/test/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: el('phone').value.trim() }),
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || 'Failed to start');
  callSid = data.callSid;
  addMsg('ai', data.reply_hi);
  playWav(data.audio_base64);
  el('fields').textContent = JSON.stringify(data.collected_fields, null, 2);
  el('endBtn').disabled = false;
  el('msgInput').disabled = false;
  el('sendBtn').disabled = false;
  el('micBtn').disabled = false;
  el('msgInput').focus();
};
async function sendText(txt) {
  if (!callSid || !txt) return;
  addMsg('user', txt);
  el('msgInput').value = '';
  el('sendBtn').disabled = true;
  const res = await fetch('/api/v1/voice/test/turn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ callSid, text: txt }),
  });
  const data = await res.json();
  el('sendBtn').disabled = false;
  if (!res.ok) return addMsg('ai', 'Error: ' + (data.error || 'Failed'));
  addMsg('ai', data.reply_hi);
  playWav(data.audio_base64);
  el('fields').textContent = JSON.stringify(data.collected_fields, null, 2);
  if (data.booking) {
    el('bookingBox').innerHTML = '<span class="badge">Saved Booking #' + data.booking.id + ' (' + data.booking.status + ')</span>';
  }
}
el('sendBtn').onclick = () => sendText(el('msgInput').value.trim());
el('msgInput').onkeydown = (e) => { if (e.key === 'Enter') sendText(el('msgInput').value.trim()); };
el('endBtn').onclick = async () => {
  if (callSid) await fetch('/api/v1/voice/test/end', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ callSid }) });
  callSid = null;
  el('endBtn').disabled = true;
  el('msgInput').disabled = true;
  el('sendBtn').disabled = true;
  el('micBtn').disabled = true;
  addMsg('ai', 'Call ended.');
};
el('micBtn').onclick = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return alert('Speech recognition works in Chrome/Edge. You can type Hindi/Hinglish instead.');
  const rec = new SR();
  rec.lang = 'hi-IN';
  el('micBtn').textContent = 'Listening...';
  rec.onresult = (ev) => sendText(ev.results[0][0].transcript);
  rec.onerror = () => { el('micBtn').textContent = 'Speak'; };
  rec.onend = () => { el('micBtn').textContent = 'Speak'; };
  rec.start();
};
</script>
</body>
</html>`);
});

export default router;
