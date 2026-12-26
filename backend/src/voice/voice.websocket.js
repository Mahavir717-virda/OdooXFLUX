import { WebSocketServer } from 'ws';
import { processVoiceTurn } from '../ai/ai.service.js';
import { createBooking, getBookingByVoiceCallSid } from '../services/booking.service.js';
import { findOrRegisterVoiceFarmer } from '../services/farmer.service.js';
import { chunkAudioBuffer } from './audio.utils.js';
import {
  appendCallHistory,
  createCallSession,
  deleteCallSession,
  formatCallTranscript,
} from './conversation.manager.js';
import { createSarvamSttConnection, synthesizeHindiSpeech } from './voice.service.js';

const WELCOME_GREETING_HI =
  'नमस्ते! धरती एग्री रेंटल्स में आपका स्वागत है। मैं आपकी मशीन बुकिंग में मदद कर सकता हूँ। आपको कौनसी मशीन चाहिए?';

const FALLBACK_ERROR_HI =
  'क्षमा करें, अभी तकनीकी समस्या आ रही है। कृपया थोड़ी देर बाद दोबारा कॉल करें या हमारी टीम से संपर्क करें।';

/**
 * Send raw 8kHz mu-law audio to Twilio Media Streams in 20ms frames.
 */
function sendAudioToTwilio(ws, session, mulawBuffer) {
  if (!mulawBuffer || !mulawBuffer.length || ws.readyState !== 1 || session.closed) {
    return;
  }
  session.isAiSpeaking = true;
  const frames = chunkAudioBuffer(mulawBuffer, 160);
  for (const frame of frames) {
    if (ws.readyState !== 1 || session.closed) break;
    ws.send(
      JSON.stringify({
        event: 'media',
        streamSid: session.streamSid,
        media: { payload: frame.toString('base64') },
      })
    );
  }
  const markName = `ai_turn_${Date.now()}`;
  if (ws.readyState === 1 && !session.closed) {
    ws.send(
      JSON.stringify({
        event: 'mark',
        streamSid: session.streamSid,
        mark: { name: markName },
      })
    );
  }
}

function clearTwilioAudio(ws, session) {
  if (!session?.streamSid || ws.readyState !== 1) return;
  ws.send(
    JSON.stringify({
      event: 'clear',
      streamSid: session.streamSid,
    })
  );
  session.isAiSpeaking = false;
}

async function speakToCaller(ws, session, text) {
  if (!text || session.closed) return;
  appendCallHistory(session, 'assistant', text);
  const audioBuffer = await synthesizeHindiSpeech(text);
  sendAudioToTwilio(ws, session, audioBuffer);
}

async function persistConfirmedBooking(session) {
  if (session.bookingId) {
    return { alreadySaved: true, bookingId: session.bookingId };
  }
  if (session.bookingSaving) {
    return { alreadySaved: true, bookingId: null };
  }
  session.bookingSaving = true;
  try {
    const existing = await getBookingByVoiceCallSid(session.callSid);
    if (existing) {
      session.bookingId = existing.id;
      return { alreadySaved: true, bookingId: existing.id };
    }

    let farmer = session.farmer;
    if (!farmer?.id) {
      farmer = await findOrRegisterVoiceFarmer({
        phone: session.callerPhone,
        name: session.collectedFields.farmer_name,
        villageName: session.collectedFields.village,
      });
      session.farmer = farmer;
    }

    const booking = await createBooking({
      farmer_id: farmer.id,
      village_id: farmer.village_id || null,
      equipment_type: session.collectedFields.equipment_type,
      area_acres: session.collectedFields.area_acres,
      crop: session.collectedFields.crop,
      requested_date: session.collectedFields.requested_date,
      request_source: 'voice',
      notes: session.collectedFields.notes || 'Created via AI Hindi Voice Assistant',
      voice_call_sid: session.callSid,
      voice_transcript: formatCallTranscript(session),
    });

    session.bookingId = booking.id;
    return { alreadySaved: false, bookingId: booking.id };
  } finally {
    session.bookingSaving = false;
  }
}

export function attachVoiceWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/api/v1/voice/media-stream') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let session = null;
    let stt = null;
    let silenceTimer = null;

    const resetSilenceTimer = () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(async () => {
        if (!session || session.closed || session.isAiSpeaking) return;
        try {
          await speakToCaller(
            ws,
            session,
            'क्या आप अभी भी लाइन पर हैं? कृपया अपनी बात बताएं।'
          );
        } catch (err) {
          console.error('[Voice] Silence prompt error:', err.message);
        }
      }, 15000);
    };

    const cleanup = () => {
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
      }
      if (stt) {
        stt.close();
        stt = null;
      }
      if (session) {
        deleteCallSession(session.callSid);
        session = null;
      }
    };

    ws.on('message', async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.event === 'start') {
        const callSid = msg.start?.callSid;
        const streamSid = msg.start?.streamSid;
        const callerPhone = msg.start?.customParameters?.callerPhone || null;

        session = await createCallSession({ callSid, streamSid, callerPhone });

        stt = createSarvamSttConnection({
          onSpeechStart: () => {
            if (session?.isAiSpeaking) {
              clearTwilioAudio(ws, session);
            }
          },
          onTranscriptFinal: async (transcript) => {
            if (!session || session.closed) return;
            const clean = String(transcript || '').trim();
            if (!clean) return;

            resetSilenceTimer();
            if (session.processingTurn) return;
            session.processingTurn = true;

            try {
              appendCallHistory(session, 'user', clean);
              const aiResult = await processVoiceTurn({
                state: session,
                userTranscript: clean,
              });
              session.collectedFields = aiResult.collected_fields;

              if (aiResult.next_action === 'create_booking') {
                try {
                  await persistConfirmedBooking(session);
                  await speakToCaller(
                    ws,
                    session,
                    'धन्यवाद! आपकी बुकिंग रिक्वेस्ट दर्ज कर दी गई है। हमारी टीम उपलब्धता जांच कर आपको कन्फर्म करेगी।'
                  );
                } catch (saveErr) {
                  console.error('[Voice] Booking save failed:', saveErr.message);
                  await speakToCaller(
                    ws,
                    session,
                    'क्षमा करें, बुकिंग दर्ज करने में समस्या आई। हमारी टीम आपसे फोन पर संपर्क करेगी।'
                  );
                }
              } else if (aiResult.next_action === 'cancel_call') {
                await speakToCaller(ws, session, aiResult.response_hi);
                setTimeout(() => {
                  if (ws.readyState === 1) ws.close();
                }, 2500);
              } else {
                await speakToCaller(ws, session, aiResult.response_hi);
              }
            } catch (err) {
              console.error('[Voice] Turn processing failed:', err.message);
              try {
                await speakToCaller(ws, session, FALLBACK_ERROR_HI);
              } catch {
                // ignore secondary TTS failure
              }
            } finally {
              if (session) session.processingTurn = false;
            }
          },
          onError: (err) => {
            console.error('[Sarvam STT] Error:', err.message);
          },
        });

        try {
          await speakToCaller(ws, session, WELCOME_GREETING_HI);
          resetSilenceTimer();
        } catch (err) {
          console.error('[Voice] Welcome greeting failed:', err.message);
        }
      } else if (msg.event === 'media') {
        if (stt && msg.media?.payload) {
          stt.sendAudioBase64(msg.media.payload);
        }
      } else if (msg.event === 'mark') {
        if (session) {
          session.isAiSpeaking = false;
        }
      } else if (msg.event === 'stop') {
        cleanup();
      }
    });

    ws.on('close', cleanup);
    ws.on('error', (err) => {
      console.error('[Twilio WS] Error:', err.message);
      cleanup();
    });
  });

  return wss;
}
