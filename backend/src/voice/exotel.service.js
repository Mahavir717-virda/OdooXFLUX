import { normalizeIndianPhone } from '../services/sms.service.js';
import {
  DEFAULT_EXOTEL_SAMPLE_RATE,
  stripWavHeaderIfPresent,
  wrapPcm16AsWav,
} from './exotel.audio.js';

export function getExotelConfig() {
  const enabled = String(process.env.EXOTEL_ENABLED || 'true').toLowerCase() !== 'false';
  const accountSid = String(process.env.EXOTEL_ACCOUNT_SID || '').trim();
  const apiKey = String(process.env.EXOTEL_API_KEY || '').trim();
  const apiToken = String(process.env.EXOTEL_API_TOKEN || '').trim();
  const subdomain = String(process.env.EXOTEL_SUBDOMAIN || 'api.in.exotel.com')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const callerId = String(process.env.EXOTEL_CALLER_ID || '').trim();
  const webhookToken = String(process.env.EXOTEL_WEBHOOK_TOKEN || '').trim();
  const sampleRate = Number(process.env.EXOTEL_SAMPLE_RATE) || DEFAULT_EXOTEL_SAMPLE_RATE;

  const publicBaseUrl = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  let publicWssUrl = String(process.env.PUBLIC_WSS_URL || '').trim().replace(/\/+$/, '');
  if (!publicWssUrl && publicBaseUrl) {
    publicWssUrl = publicBaseUrl.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
  }

  return {
    enabled,
    accountSid,
    apiKey,
    apiToken,
    subdomain,
    callerId,
    webhookToken,
    sampleRate,
    publicBaseUrl,
    publicWssUrl,
    sarvamApiKey: String(process.env.SARVAM_API_KEY || '').trim(),
    sarvamSttModel: String(process.env.SARVAM_STT_MODEL || 'saaras:v4').trim(),
    sarvamTtsModel: String(process.env.SARVAM_TTS_MODEL || 'bulbul:v4-flash').trim(),
    sarvamTtsSpeaker: String(process.env.SARVAM_TTS_SPEAKER || 'kavya_hi_conversational').trim(),
    geminiApiKey: String(process.env.GEMINI_API_KEY || '').trim(),
  };
}

export function getExotelReadiness() {
  const cfg = getExotelConfig();
  return {
    enabled: cfg.enabled,
    has_account_sid: Boolean(cfg.accountSid),
    has_api_key: Boolean(cfg.apiKey),
    has_api_token: Boolean(cfg.apiToken),
    has_caller_id: Boolean(cfg.callerId),
    has_public_base_url: Boolean(cfg.publicBaseUrl),
    has_public_wss_url: Boolean(cfg.publicWssUrl),
    has_webhook_token: Boolean(cfg.webhookToken),
    has_sarvam_api_key: Boolean(cfg.sarvamApiKey),
    has_gemini_api_key: Boolean(cfg.geminiApiKey),
    subdomain: cfg.subdomain,
    sample_rate: cfg.sampleRate,
    stream_url: cfg.publicWssUrl
      ? `${cfg.publicWssUrl}/api/v1/voice/exotel/stream`
      : null,
  };
}

/**
 * Builds the WebSocket URL for Exotel Voicebot / Connect API.
 * Keeps query string short (Exotel limits custom query params).
 */
export function buildExotelStreamUrl({ phone = null, extraParams = {} } = {}) {
  const cfg = getExotelConfig();
  if (!cfg.publicWssUrl) {
    throw Object.assign(
      new Error('PUBLIC_WSS_URL (or PUBLIC_BASE_URL) is required for Exotel voice streaming.'),
      { statusCode: 500 }
    );
  }
  const url = new URL(`${cfg.publicWssUrl}/api/v1/voice/exotel/stream`);
  if (cfg.webhookToken) url.searchParams.set('token', cfg.webhookToken);
  if (phone) url.searchParams.set('phone', phone);
  for (const [k, v] of Object.entries(extraParams || {})) {
    if (v !== undefined && v !== null && String(v).trim()) {
      url.searchParams.set(k, String(v).trim());
    }
  }
  return url.toString();
}

/**
 * Sends buffered 8kHz PCM16 audio to Sarvam AI Speech-to-Text (Hindi).
 */
export async function transcribePcmWithSarvam(pcmBuffer, sampleRate = DEFAULT_EXOTEL_SAMPLE_RATE) {
  const cfg = getExotelConfig();
  if (!cfg.sarvamApiKey) {
    throw new Error('SARVAM_API_KEY is not configured.');
  }
  if (!pcmBuffer || pcmBuffer.length < sampleRate * 0.3) {
    return '';
  }

  const wavBuffer = wrapPcm16AsWav(pcmBuffer, sampleRate);
  const form = new FormData();
  form.append('file', new Blob([wavBuffer], { type: 'audio/wav' }), 'utterance.wav');
  form.append('model', cfg.sarvamSttModel);
  form.append('language_code', 'hi-IN');

  const res = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: {
      'api-subscription-key': cfg.sarvamApiKey,
    },
    body: form,
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Sarvam STT failed (HTTP ${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  return String(data?.transcript || data?.text || '').trim();
}

/**
 * Synthesizes Hindi text into raw 8kHz 16-bit LE mono PCM bytes via Sarvam TTS.
 */
export async function synthesizePcmWithSarvam(text, sampleRate = DEFAULT_EXOTEL_SAMPLE_RATE) {
  const cfg = getExotelConfig();
  const cleanText = String(text || '').trim();
  if (!cleanText) return null;
  if (!cfg.sarvamApiKey) {
    console.warn('[Exotel Voice] SARVAM_API_KEY missing; cannot synthesize TTS audio.');
    return null;
  }

  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': cfg.sarvamApiKey,
    },
    body: JSON.stringify({
      text: cleanText,
      language_code: 'hi-IN',
      model: cfg.sarvamTtsModel,
      speaker: cfg.sarvamTtsSpeaker,
      speech_sample_rate: sampleRate,
      output_audio_codec: 'linear16',
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Sarvam TTS failed (HTTP ${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const base64Audio = data?.audios?.[0];
  if (!base64Audio) {
    throw new Error('Sarvam TTS returned empty audio payload.');
  }

  const rawBuffer = Buffer.from(base64Audio, 'base64');
  return stripWavHeaderIfPresent(rawBuffer);
}

/**
 * Triggers an outbound AI Hindi booking call via Exotel Connect Voice AI API.
 */
export async function initiateExotelCall({ toPhone, customParams = {} }) {
  const cfg = getExotelConfig();
  if (!cfg.enabled) {
    throw Object.assign(new Error('Exotel voice calling is disabled (EXOTEL_ENABLED=false).'), {
      statusCode: 503,
    });
  }
  if (!cfg.accountSid || !cfg.apiKey || !cfg.apiToken || !cfg.callerId) {
    throw Object.assign(
      new Error(
        'Missing Exotel credentials. Configure EXOTEL_ACCOUNT_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN, and EXOTEL_CALLER_ID in backend/.env.'
      ),
      { statusCode: 500 }
    );
  }

  const normalizedPhone = normalizeIndianPhone(toPhone);
  if (!normalizedPhone) {
    throw Object.assign(new Error('Enter a valid 10-digit Indian mobile number.'), {
      statusCode: 400,
    });
  }

  const streamUrl = buildExotelStreamUrl({ phone: normalizedPhone, extraParams: customParams });
  const endpoint = `https://${cfg.subdomain}/v1/Accounts/${encodeURIComponent(cfg.accountSid)}/Calls/connect.json`;
  const authHeader = `Basic ${Buffer.from(`${cfg.apiKey}:${cfg.apiToken}`).toString('base64')}`;

  const body = new URLSearchParams();
  body.set('From', normalizedPhone);
  body.set('CallerId', cfg.callerId);
  body.set('StreamUrl', streamUrl);
  body.set('StreamType', 'bidirectional');
  if (cfg.publicBaseUrl) {
    const statusUrl = new URL(`${cfg.publicBaseUrl}/api/v1/voice/exotel/status`);
    if (cfg.webhookToken) statusUrl.searchParams.set('token', cfg.webhookToken);
    body.set('StatusCallback', statusUrl.toString());
  }

  console.log(`[Exotel Voice] Initiating outbound AI call to ${normalizedPhone} via ${cfg.subdomain}`);

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });

  const text = await res.text().catch(() => '');
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const reason =
      parsed?.RestException?.Message ||
      parsed?.message ||
      text.slice(0, 250) ||
      `HTTP ${res.status}`;
    console.error(`[Exotel Voice] Outbound call failed (HTTP ${res.status}): ${reason}`);
    throw Object.assign(new Error(`Exotel call failed: ${reason}`), {
      statusCode: res.status >= 400 && res.status < 600 ? res.status : 502,
    });
  }

  const call = parsed?.Call || parsed || {};
  console.log(`[Exotel Voice] Call initiated: Sid=${call.Sid || call.sid || 'unknown'} To=${normalizedPhone}`);
  return {
    call_sid: call.Sid || call.sid || null,
    status: call.Status || call.status || 'queued',
    to: normalizedPhone,
    caller_id: cfg.callerId,
    stream_url: streamUrl.replace(/token=[^&]+/, 'token=***'),
  };
}
