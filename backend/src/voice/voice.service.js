import WebSocket from 'ws';
import { stripWavHeader } from './audio.utils.js';

const SARVAM_STT_WS_URL = 'wss://api.sarvam.ai/speech-to-text-realtime/ws';
const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';

function getSarvamApiKey() {
  const key = process.env.SARVAM_API_KEY;
  if (!key) {
    throw new Error('SARVAM_API_KEY is not configured.');
  }
  return key;
}

/**
 * Open a Sarvam Saaras v4 Realtime STT WebSocket configured for Twilio 8kHz mu-law audio.
 */
export function createSarvamSttConnection({
  onSpeechStart,
  onSpeechEnd,
  onTranscriptPartial,
  onTranscriptFinal,
  onError,
  onClose,
}) {
  const apiKey = getSarvamApiKey();
  const params = new URLSearchParams({
    model: 'saaras:v4',
    language_code: 'hi-IN',
    encoding: 'mulaw',
    sample_rate: '8000',
    vad_signals: 'true',
  });

  const ws = new WebSocket(`${SARVAM_STT_WS_URL}?${params.toString()}`, {
    headers: {
      'api-subscription-key': apiKey,
    },
  });

  let pingInterval = null;
  let isClosed = false;

  ws.on('open', () => {
    pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ event: 'ping' }));
      }
    }, 25000);
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const eventType = msg.event || msg.type;
    if (eventType === 'vad.speech_start') {
      onSpeechStart?.();
    } else if (eventType === 'vad.speech_end') {
      onSpeechEnd?.();
    } else if (eventType === 'transcript.partial') {
      const text = msg.transcript || msg.text || msg.data?.transcript || '';
      if (text) onTranscriptPartial?.(text);
    } else if (eventType === 'transcript.final') {
      const text = msg.transcript || msg.text || msg.data?.transcript || '';
      if (text) onTranscriptFinal?.(text);
    } else if (eventType === 'error') {
      onError?.(new Error(msg.message || 'Sarvam STT error'));
    }
  });

  ws.on('error', (err) => {
    onError?.(err);
  });

  ws.on('close', () => {
    isClosed = true;
    if (pingInterval) {
      clearInterval(pingInterval);
      pingInterval = null;
    }
    onClose?.();
  });

  return {
    sendAudioBase64(base64Mulaw) {
      if (!isClosed && ws.readyState === WebSocket.OPEN && base64Mulaw) {
        ws.send(
          JSON.stringify({
            event: 'audio_input',
            audio: base64Mulaw,
          })
        );
      }
    },
    close() {
      if (isClosed) return;
      isClosed = true;
      if (pingInterval) {
        clearInterval(pingInterval);
        pingInterval = null;
      }
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ event: 'end' }));
        } catch {
          // ignore send errors on close
        }
        ws.close();
      }
    },
  };
}

/**
 * Convert Hindi text to 8kHz mu-law audio using Sarvam Bulbul v4 Flash.
 */
export async function synthesizeHindiSpeech(text) {
  const apiKey = getSarvamApiKey();
  const cleanText = String(text || '').trim();
  if (!cleanText) return Buffer.alloc(0);

  const response = await fetch(SARVAM_TTS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    body: JSON.stringify({
      text: cleanText,
      language_code: 'hi-IN',
      model: 'bulbul:v4-flash',
      speaker: process.env.SARVAM_TTS_SPEAKER || 'kavya_hi_conversational',
      output_audio_codec: 'mulaw',
      speech_sample_rate: 8000,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Sarvam TTS failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const base64Audio = data?.audios?.[0];
  if (!base64Audio) {
    throw new Error('Sarvam TTS returned empty audio payload.');
  }

  const rawBuffer = Buffer.from(base64Audio, 'base64');
  return stripWavHeader(rawBuffer);
}
