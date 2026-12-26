import { Router } from 'express';
import { processVoiceTurn } from '../ai/ai.service.js';
import { createBooking, getBookingByVoiceCallSid } from '../services/booking.service.js';
import { findOrRegisterVoiceFarmer } from '../services/farmer.service.js';
import { normalizeIndianPhone } from '../services/sms.service.js';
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
  if (!text) return null;
  if (!apiKey) {
    console.warn('[Voice Web] SARVAM_API_KEY is missing; browser speech will be used.');
    return null;
  }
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
    if (!res.ok) {
      console.error(`[Voice Web] Sarvam TTS failed (${res.status}).`);
      return null;
    }
    const data = await res.json();
    const audio = data?.audios?.[0] || null;
    if (!audio) console.error('[Voice Web] Sarvam TTS returned no audio.');
    return audio;
  } catch (err) {
    console.error('[Voice Web] Sarvam TTS request failed:', err.message);
    return null;
  }
}

router.post('/start', async (req, res) => {
  try {
    const phone = normalizeIndianPhone(req.body?.phone);
    if (!phone) {
      return res.status(400).json({ error: 'Enter a valid Indian farmer phone number for the booking profile.' });
    }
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
      return res.status(404).json({ error: 'Call session not found. Tap Call first.' });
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
            phone: session.callerPhone,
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
          notes: session.collectedFields.notes || 'Created via AI Hindi Voice Call Demo',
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
        ? {
            id: booking.id,
            status: booking.status,
            equipment_type: booking.equipment_type,
            requested_date: booking.requested_date,
          }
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
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<title>Dharti Agri Rentals — Voice Call</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body {
    margin: 0;
    min-height: 100svh;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    color: #f4faf6;
    background: radial-gradient(circle at 50% 18%, #216e45 0%, #0d2b1c 62%, #07170f 100%);
    display: flex;
    justify-content: center;
  }
  .phone {
    width: 100%;
    max-width: 430px;
    min-height: 100svh;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 28px 22px 26px;
  }
  .top { text-align: center; }
  .pill {
    display: inline-block;
    font-size: 11px;
    letter-spacing: .08em;
    text-transform: uppercase;
    padding: 4px 12px;
    border-radius: 999px;
    background: rgba(255,255,255,.12);
    color: #ccead8;
    margin-bottom: 18px;
  }
  .avatar-wrap {
    position: relative;
    width: 116px;
    height: 116px;
    margin: 0 auto 18px;
    display: grid;
    place-items: center;
  }
  .ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    border: 2px solid rgba(110,231,160,.45);
    opacity: 0;
  }
  .active .ring { animation: pulse 1.8s ease-out infinite; }
  .listening .ring { border-color: #fde047; animation: pulse 1.2s ease-out infinite; }
  @keyframes pulse {
    0% { transform: scale(1); opacity: .75; }
    100% { transform: scale(1.48); opacity: 0; }
  }
  .avatar {
    width: 104px;
    height: 104px;
    border-radius: 50%;
    background: linear-gradient(145deg, #2ca363, #175734);
    display: grid;
    place-items: center;
    font-size: 44px;
    box-shadow: 0 12px 32px rgba(0,0,0,.35);
    border: 3px solid rgba(255,255,255,.22);
  }
  h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -.01em; }
  .status { margin: 6px 0 0; font-size: 14px; color: #b7dcc6; min-height: 20px; }
  .timer { margin: 6px 0 0; font-size: 15px; font-variant-numeric: tabular-nums; color: #e2f5ea; }
  .caption {
    margin: 18px 0 10px;
    min-height: 74px;
    background: rgba(255,255,255,.09);
    border: 1px solid rgba(255,255,255,.12);
    border-radius: 16px;
    padding: 13px 15px;
    font-size: 15px;
    line-height: 1.45;
    text-align: center;
    color: #fff;
  }
  .you {
    font-size: 13px;
    color: #a8d4ba;
    text-align: center;
    min-height: 18px;
    margin-bottom: 10px;
  }
  .booking-card {
    background: rgba(34,197,94,.18);
    border: 1px solid rgba(74,222,128,.55);
    border-radius: 14px;
    padding: 12px 14px;
    text-align: center;
    font-size: 14px;
    margin-bottom: 10px;
    display: none;
  }
  .phone-input {
    width: 100%;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid rgba(255,255,255,.22);
    background: rgba(0,0,0,.22);
    color: #fff;
    font-size: 15px;
    text-align: center;
    margin-bottom: 14px;
  }
  .phone-input::placeholder { color: rgba(255,255,255,.55); }
  .controls {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 20px;
    margin: 12px 0 10px;
  }
  .cbtn {
    width: 68px;
    height: 68px;
    border-radius: 50%;
    border: 0;
    cursor: pointer;
    display: grid;
    place-items: center;
    font-size: 24px;
    color: #fff;
    box-shadow: 0 8px 20px rgba(0,0,0,.3);
    transition: transform .12s ease;
  }
  .cbtn:active { transform: scale(.94); }
  .call { background: #22c55e; width: 76px; height: 76px; font-size: 28px; }
  .end { background: #ef4444; width: 72px; height: 72px; font-size: 26px; }
  .mic { background: rgba(255,255,255,.16); }
  .mic.on { background: #eab308; color: #111; }
  .type-toggle {
    background: none;
    border: 0;
    color: #a8d4ba;
    font-size: 12.5px;
    cursor: pointer;
    display: block;
    margin: 6px auto 0;
    text-decoration: underline;
  }
  .type-box { display: none; gap: 8px; margin-top: 10px; }
  .type-box.open { display: flex; }
  .type-box input {
    flex: 1;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid rgba(255,255,255,.22);
    background: rgba(0,0,0,.28);
    color: #fff;
    font-size: 14px;
  }
  .type-box button {
    padding: 10px 14px;
    border-radius: 10px;
    border: 0;
    background: #22c55e;
    color: #052e16;
    font-weight: 700;
  }
  .hidden { display: none !important; }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: center;
    margin-bottom: 8px;
  }
  .chip {
    font-size: 11.5px;
    padding: 3px 9px;
    border-radius: 999px;
    background: rgba(255,255,255,.1);
    color: #d4eee0;
  }
</style>
</head>
<body>
<div class="phone" id="app">
  <div class="top">
    <div class="pill">Dharti AI Voice Line</div>
    <div class="avatar-wrap" id="avatarWrap">
      <div class="ring"></div>
      <div class="avatar" aria-hidden="true">&#127806;</div>
    </div>
    <h1>Dharti Agri Rentals</h1>
    <div class="status" id="status">Tap green button to start Hindi booking call</div>
    <div class="timer hidden" id="timer">00:00</div>
  </div>

  <div>
    <div class="booking-card" id="bookingCard"></div>
    <div class="chips" id="chips"></div>
    <div class="caption" id="caption">आपकी बुकिंग के लिए हम तैयार हैं। कॉल शुरू करें और हिंदी में बोलें।</div>
    <div class="you" id="you"></div>
  </div>

  <div>
    <input class="phone-input" id="phone" type="tel" inputmode="tel" placeholder="Farmer phone for booking profile (not used to call)" required />
    <div class="controls">
      <button class="cbtn mic hidden" id="micBtn" title="Speak / Mute">&#127908;</button>
      <button class="cbtn call" id="startBtn" title="Start Call">&#128222;</button>
      <button class="cbtn end hidden" id="endBtn" title="End Call">&#128244;</button>
    </div>
    <button class="type-toggle hidden" id="typeToggle">Noisy room? Type instead</button>
    <form class="type-box" id="typeBox">
      <input id="msgInput" placeholder="Type Hindi / Hinglish..." />
      <button type="submit">Send</button>
    </form>
  </div>
</div>

<script>
let callSid = null;
let timerId = null;
let startedAt = 0;
let recognition = null;
let isListening = false;
let isSpeaking = false;
let isBusy = false;
let muted = false;
let player = new Audio();
const el = (id) => document.getElementById(id);
const farmerPhoneFromUrl = new URLSearchParams(window.location.search).get('phone');
if (farmerPhoneFromUrl) el('phone').value = farmerPhoneFromUrl;

function setVisualState(mode, statusText) {
  const wrap = el('avatarWrap');
  wrap.classList.remove('active', 'listening');
  if (mode === 'speaking') wrap.classList.add('active');
  if (mode === 'listening') wrap.classList.add('listening');
  el('micBtn').classList.toggle('on', mode === 'listening');
  if (statusText) el('status').textContent = statusText;
}

function updateTimer() {
  const s = Math.floor((Date.now() - startedAt) / 1000);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  el('timer').textContent = mm + ':' + ss;
}

function renderChips(fields) {
  if (!fields) { el('chips').innerHTML = ''; return; }
  const labels = {
    farmer_name: 'Name',
    village: 'Village',
    equipment_type: 'Machine',
    area_acres: 'Acres',
    crop: 'Crop',
    requested_date: 'Date',
  };
  el('chips').innerHTML = Object.entries(labels)
    .filter(([k]) => fields[k] !== null && fields[k] !== undefined && fields[k] !== '')
    .map(([k, lbl]) => '<span class="chip">' + lbl + ': ' + fields[k] + '</span>')
    .join('');
}

function startListening() {
  if (!callSid || muted || isSpeaking || isBusy) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    setVisualState('idle', 'Mic not supported here — tap "Type instead"');
    return;
  }
  try {
    if (recognition) { try { recognition.stop(); } catch {} }
    recognition = new SR();
    recognition.lang = 'hi-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    let finalText = '';
    recognition.onstart = () => {
      isListening = true;
      setVisualState('listening', 'Listening in Hindi...');
    };
    recognition.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalText += t;
        else interim += t;
      }
      el('you').textContent = finalText || interim ? 'You: ' + (finalText || interim) : '';
    };
    recognition.onerror = () => {
      isListening = false;
      if (callSid && !isSpeaking && !isBusy) {
        setVisualState('idle', 'Tap mic to speak again');
      }
    };
    recognition.onend = () => {
      isListening = false;
      const said = finalText.trim();
      if (said && callSid) {
        sendTurn(said);
      } else if (callSid && !isSpeaking && !isBusy && !muted) {
        setVisualState('idle', 'Tap mic to speak');
      }
    };
    recognition.start();
  } catch {
    setVisualState('idle', 'Tap mic to speak');
  }
}

function playReplyAudio(b64, thenListen = true) {
  const listenAfterSpeech = () => {
    isSpeaking = false;
    if (thenListen && callSid) setTimeout(startListening, 250);
    else setVisualState('idle', 'Call active');
  };

  const speakInBrowser = (text) => {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      isSpeaking = false;
      setVisualState('idle', 'Audio unavailable — read the reply and tap the mic');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'hi-IN';
    utterance.rate = 0.95;
    const hindiVoice = window.speechSynthesis
      .getVoices()
      .find((voice) => voice.lang.toLowerCase().startsWith('hi'));
    if (hindiVoice) utterance.voice = hindiVoice;
    utterance.onend = listenAfterSpeech;
    utterance.onerror = () => {
      isSpeaking = false;
      setVisualState('idle', 'Could not play audio — tap the mic to continue');
    };
    isSpeaking = true;
    setVisualState('speaking', 'AI speaking...');
    window.speechSynthesis.speak(utterance);
  };

  if (!b64) {
    speakInBrowser(el('caption').textContent);
    return;
  }
  isSpeaking = true;
  setVisualState('speaking', 'AI speaking...');
  player.src = 'data:audio/wav;base64,' + b64;
  player.onended = listenAfterSpeech;
  player.onerror = () => {
    speakInBrowser(el('caption').textContent);
  };
  player.play().catch(() => {
    speakInBrowser(el('caption').textContent);
  });
}

async function sendTurn(text) {
  if (!callSid || !text || isBusy) return;
  isBusy = true;
  if (recognition) { try { recognition.stop(); } catch {} }
  el('you').textContent = 'You: ' + text;
  setVisualState('idle', 'Thinking...');
  try {
    const res = await fetch('/api/v1/voice/test/turn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callSid, text }),
    });
    const data = await res.json();
    if (!res.ok) {
      el('caption').textContent = 'Error: ' + (data.error || 'Could not process');
      isBusy = false;
      setVisualState('idle', 'Tap mic to retry');
      return;
    }
    el('caption').textContent = data.reply_hi;
    renderChips(data.collected_fields);
    if (data.booking) {
      const bc = el('bookingCard');
      bc.style.display = 'block';
      bc.textContent = 'Booking #' + data.booking.id + ' saved (' + data.booking.status + ') — check dashboard!';
    }
    isBusy = false;
    playReplyAudio(data.audio_base64, !data.booking);
  } catch {
    isBusy = false;
    setVisualState('idle', 'Network error — tap mic to retry');
  }
}

el('startBtn').onclick = async () => {
  const phone = el('phone').value.trim();
  if (!phone) {
    setVisualState('idle', 'Enter the farmer phone for the booking profile first');
    el('phone').focus();
    return;
  }
  // Unlock audio playback on mobile Safari/Chrome inside tap gesture.
  player.play().catch(() => {});
  el('bookingCard').style.display = 'none';
  el('you').textContent = '';
  el('startBtn').classList.add('hidden');
  el('phone').classList.add('hidden');
  el('micBtn').classList.remove('hidden');
  el('endBtn').classList.remove('hidden');
  el('typeToggle').classList.remove('hidden');
  el('timer').classList.remove('hidden');
  startedAt = Date.now();
  updateTimer();
  timerId = setInterval(updateTimer, 1000);
  setVisualState('speaking', 'Connecting...');

  try {
    const res = await fetch('/api/v1/voice/test/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to connect');
    }
    callSid = data.callSid;
    el('caption').textContent = data.reply_hi;
    renderChips(data.collected_fields);
    playReplyAudio(data.audio_base64, true);
  } catch (err) {
    callSid = null;
    if (timerId) clearInterval(timerId);
    timerId = null;
    el('timer').classList.add('hidden');
    el('micBtn').classList.add('hidden');
    el('endBtn').classList.add('hidden');
    el('typeToggle').classList.add('hidden');
    el('phone').classList.remove('hidden');
    el('startBtn').classList.remove('hidden');
    setVisualState('idle', err.message || 'Could not connect to the voice assistant.');
  }
};

el('micBtn').onclick = () => {
  if (!callSid) return;
  if (isSpeaking) {
    try { player.pause(); } catch {}
    window.speechSynthesis?.cancel();
    isSpeaking = false;
    muted = false;
    startListening();
    return;
  }
  if (isListening) {
    try { recognition.stop(); } catch {}
    return;
  }
  muted = false;
  startListening();
};

el('endBtn').onclick = async () => {
  const sid = callSid;
  callSid = null;
  if (timerId) clearInterval(timerId);
  try { player.pause(); } catch {}
  window.speechSynthesis?.cancel();
  if (recognition) { try { recognition.stop(); } catch {} }
  if (sid) {
    fetch('/api/v1/voice/test/end', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callSid: sid }),
    }).catch(() => {});
  }
  el('timer').classList.add('hidden');
  el('micBtn').classList.add('hidden');
  el('endBtn').classList.add('hidden');
  el('typeToggle').classList.add('hidden');
  el('typeBox').classList.remove('open');
  el('phone').classList.remove('hidden');
  el('startBtn').classList.remove('hidden');
  setVisualState('idle', 'Call ended. Tap green button to call again.');
};

el('typeToggle').onclick = () => {
  el('typeBox').classList.toggle('open');
  if (el('typeBox').classList.contains('open')) el('msgInput').focus();
};

el('typeBox').onsubmit = (e) => {
  e.preventDefault();
  const txt = el('msgInput').value.trim();
  el('msgInput').value = '';
  if (txt) sendTurn(txt);
};
</script>
</body>
</html>`);
});

export default router;
