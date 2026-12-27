import crypto from 'crypto';
import { WebSocketServer } from 'ws';
import { processVoiceTurn } from '../ai/ai.service.js';
import { createBooking, getBookingByVoiceCallSid } from '../services/booking.service.js';
import { findOrRegisterVoiceFarmer } from '../services/farmer.service.js';
import { normalizeIndianPhone } from '../services/sms.service.js';
import {
  appendCallHistory,
  createCallSession,
  deleteCallSession,
  formatCallTranscript,
} from './conversation.manager.js';
import { chunkPcmForExotel, computeRms } from './exotel.audio.js';
import {
  buildPurposeGreeting,
  logVoiceReminder,
  markWorkConfirmedByVoice,
  processPurposeTurn,
  takePendingCallContext,
} from './exotel.purposes.js';
import {
  getExotelConfig,
  synthesizePcmWithSarvam,
  transcribePcmWithSarvam,
} from './exotel.service.js';

const STREAM_PATH = '/api/v1/voice/exotel/stream';

const WELCOME_GREETING_HI =
  'नमस्ते! धरती एग्री रेंटल्स में आपका स्वागत है। मैं आपकी मशीन बुकिंग में मदद कर सकता हूँ। आपको कौनसी मशीन चाहिए?';

const ERROR_RETRY_HI =
  'माफ़ कीजिए, अभी कुछ तकनीकी समस्या आ रही है। कृपया अपनी बात दोबारा बताएं।';

// Voice Activity Detection tuning (8kHz 16-bit mono PCM)
const SPEECH_RMS_THRESHOLD = 0.022;
const SILENCE_HANGOVER_MS = 950;
const MIN_UTTERANCE_MS = 400;
const MAX_UTTERANCE_MS = 12000;
const BARGE_IN_MS = 350;

function safeTokenMatch(expected, actual) {
  if (!expected) return true;
  if (!actual) return false;
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(actual));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sendJson(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function speakToExotel(ws, session, text, { markName = null, closeAfter = false } = {}) {
  if (!session || session.closed || ws.readyState !== ws.OPEN) return;
  const cfg = getExotelConfig();
  const sampleRate = cfg.sampleRate;

  session.isAiSpeaking = true;
  session.bargeInMs = 0;

  try {
    const pcm = await synthesizePcmWithSarvam(text, sampleRate);
    if (!pcm || session.closed || ws.readyState !== ws.OPEN) {
      session.isAiSpeaking = false;
      if (closeAfter && ws.readyState === ws.OPEN) ws.close(1000, 'call_complete');
      return;
    }

    const chunks = chunkPcmForExotel(pcm);
    for (const chunk of chunks) {
      if (session.closed || ws.readyState !== ws.OPEN || !session.isAiSpeaking) break;
      sendJson(ws, {
        event: 'media',
        stream_sid: session.streamSid,
        media: {
          payload: chunk.toString('base64'),
        },
      });
    }

    if (markName && session.isAiSpeaking) {
      sendJson(ws, {
        event: 'mark',
        stream_sid: session.streamSid,
        mark: { name: markName },
      });
    }

    // Fallback playback timer in case a mark echo does not arrive
    const durationMs = Math.ceil((pcm.length / (sampleRate * 2)) * 1000);
    if (session.speakingTimer) clearTimeout(session.speakingTimer);
    session.speakingTimer = setTimeout(() => {
      session.isAiSpeaking = false;
      if (closeAfter && !session.closed && ws.readyState === ws.OPEN) {
        ws.close(1000, 'call_complete');
      }
    }, Math.min(20000, durationMs + 700));

    if (closeAfter) {
      session.pendingCloseAfterMark = markName;
    }
  } catch (err) {
    session.isAiSpeaking = false;
    console.error(`[Exotel Voice] TTS error on call ${session.callSid}:`, err.message);
    if (closeAfter && ws.readyState === ws.OPEN) ws.close(1000, 'tts_fallback_close');
  }
}

async function handleCompletedUtterance(ws, session, pcmBuffer) {
  if (!session || session.closed || session.processingTurn) return;
  const cfg = getExotelConfig();
  session.processingTurn = true;

  try {
    const transcript = await transcribePcmWithSarvam(pcmBuffer, cfg.sampleRate);
    if (!transcript || transcript.length < 2) {
      return;
    }

    console.log(`[Exotel Voice][${session.callSid}] Farmer: ${transcript}`);
    appendCallHistory(session, 'user', transcript);

    // Non-booking call purposes (payment_reminder, booking_update, work_confirm)
    if (session.purpose && session.purpose !== 'booking') {
      const result = await processPurposeTurn({ session, userTranscript: transcript });
      const replyText =
        result?.reply_hi || 'धन्यवाद! धरती एग्री रेंटल्स से बात करने के लिए धन्यवाद, नमस्कार!';
      const shouldHangup = Boolean(result?.end_call);

      if (session.purpose === 'work_confirm' && result?.confirmed && session.purposeData?.booking_id) {
        const updated = await markWorkConfirmedByVoice(session.purposeData.booking_id);
        if (updated) {
          console.log(`[Exotel Voice][${session.callSid}] Work log confirmed for booking #${session.purposeData.booking_id}`);
        }
      }

      if (session.purpose === 'payment_reminder' && session.purposeData?.invoice_id) {
        await logVoiceReminder({
          invoiceId: session.purposeData.invoice_id,
          farmerId: session.purposeData.farmer_id,
          messageText: `Farmer reply: ${transcript} | AI: ${replyText}`,
          performedBy: session.performedBy || null,
        });
      }

      console.log(`[Exotel Voice][${session.callSid}] AI (${session.purpose}): ${replyText}`);
      appendCallHistory(session, 'assistant', replyText);

      await speakToExotel(ws, session, replyText, {
        markName: shouldHangup ? `hangup-${Date.now()}` : `turn-${session.history.length}`,
        closeAfter: shouldHangup,
      });
      return;
    }

    const aiResult = await processVoiceTurn({ state: session, userTranscript: transcript });
    session.collectedFields = aiResult.collected_fields;

    let replyText = aiResult.response_hi;
    let shouldHangup = aiResult.next_action === 'cancel_call';

    if (aiResult.next_action === 'create_booking') {
      if (session.bookingSaving || session.bookingId) {
        return;
      }
      session.bookingSaving = true;
      try {
        let booking = await getBookingByVoiceCallSid(session.callSid);
        if (!booking) {
          let farmer = session.farmer;
          if (!farmer?.id) {
            if (!session.callerPhone) {
              replyText =
                'माफ़ कीजिए, आपका मोबाइल नंबर नहीं मिल पाया। कृपया हमारे कार्यालय से संपर्क करें।';
              shouldHangup = true;
            } else {
              farmer = await findOrRegisterVoiceFarmer({
                phone: session.callerPhone,
                name: session.collectedFields.farmer_name,
                villageName: session.collectedFields.village,
              });
              session.farmer = farmer;
            }
          }

          if (farmer?.id) {
            booking = await createBooking({
              farmer_id: farmer.id,
              village_id: farmer.village_id || null,
              equipment_type: session.collectedFields.equipment_type,
              area_acres: session.collectedFields.area_acres,
              crop: session.collectedFields.crop,
              requested_date: session.collectedFields.requested_date,
              request_source: 'voice',
              notes: session.collectedFields.notes || 'Created via Exotel AI Hindi Voice Call',
              voice_call_sid: session.callSid,
              voice_transcript: formatCallTranscript(session),
            });
          }
        }

        if (booking) {
          session.bookingId = booking.id;
          replyText = `धन्यवाद! आपकी बुकिंग नंबर ${booking.id} दर्ज कर दी गई है। हमारी टीम उपलब्धता जांचकर आपको पुष्टि करेगी। नमस्कार!`;
          shouldHangup = true;
          console.log(`[Exotel Voice][${session.callSid}] Booking #${booking.id} created.`);
        }
      } finally {
        session.bookingSaving = false;
      }
    }

    console.log(`[Exotel Voice][${session.callSid}] AI: ${replyText}`);
    appendCallHistory(session, 'assistant', replyText);

    await speakToExotel(ws, session, replyText, {
      markName: shouldHangup ? `hangup-${Date.now()}` : `turn-${session.history.length}`,
      closeAfter: shouldHangup,
    });
  } catch (err) {
    console.error(`[Exotel Voice][${session.callSid}] Turn error:`, err.message);
    await speakToExotel(ws, session, ERROR_RETRY_HI, { markName: `retry-${Date.now()}` });
  } finally {
    session.processingTurn = false;
  }
}

export function attachExotelVoiceServer(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    let urlObj;
    try {
      urlObj = new URL(req.url || '/', 'http://localhost');
    } catch {
      socket.destroy();
      return;
    }

    if (urlObj.pathname !== STREAM_PATH) return;

    const cfg = getExotelConfig();
    if (!cfg.enabled) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }

    const tokenParam = urlObj.searchParams.get('token');
    if (cfg.webhookToken && !safeTokenMatch(cfg.webhookToken, tokenParam)) {
      console.warn('[Exotel Voice] Rejected unauthorized WebSocket upgrade.');
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, urlObj);
    });
  });

  wss.on('connection', (ws, _req, urlObj) => {
    const cfg = getExotelConfig();
    const bytesPerMs = (cfg.sampleRate * 2) / 1000;
    const minBytes = Math.floor(MIN_UTTERANCE_MS * bytesPerMs);
    const maxBytes = Math.floor(MAX_UTTERANCE_MS * bytesPerMs);

    let session = null;
    let audioChunks = [];
    let audioBytes = 0;
    let inSpeech = false;
    let silenceMs = 0;

    const resetBuffer = () => {
      audioChunks = [];
      audioBytes = 0;
      inSpeech = false;
      silenceMs = 0;
    };

    const cleanup = () => {
      if (session) {
        if (session.speakingTimer) {
          clearTimeout(session.speakingTimer);
          session.speakingTimer = null;
        }
        console.log(`[Exotel Voice][${session.callSid}] Stream closed.`);
        deleteCallSession(session.callSid);
        session = null;
      }
      resetBuffer();
    };

    ws.on('message', async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.event === 'connected') {
        console.log('[Exotel Voice] WebSocket connected from Exotel.');
        return;
      }

      if (msg.event === 'start') {
        const startInfo = msg.start || {};
        const custom = startInfo.custom_parameters || {};
        const callSid =
          startInfo.call_sid || msg.call_sid || `EXO_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const streamSid = msg.stream_sid || startInfo.stream_sid || `STR_${callSid}`;
        const rawPhone =
          custom.phone ||
          urlObj?.searchParams?.get('phone') ||
          startInfo.from ||
          startInfo.caller ||
          null;
        const refId = custom.ref || urlObj?.searchParams?.get('ref') || null;
        const pendingCtx = takePendingCallContext(refId);
        const purpose = pendingCtx?.purpose || custom.purpose || urlObj?.searchParams?.get('purpose') || 'booking';
        const callerPhone = normalizeIndianPhone(pendingCtx?.phone || rawPhone);

        session = await createCallSession({ callSid, streamSid, callerPhone });
        session.purpose = purpose;
        session.purposeData = pendingCtx?.data || null;
        session.performedBy = pendingCtx?.performed_by || null;
        session.bargeInMs = 0;
        session.speakingTimer = null;
        session.pendingCloseAfterMark = null;

        console.log(
          `[Exotel Voice][${callSid}] Call started. Purpose=${purpose} Caller=${callerPhone || 'unknown'} Farmer=${session.purposeData?.farmer_name || session.farmer?.name || 'new'}`
        );

        const greeting =
          purpose === 'booking'
            ? WELCOME_GREETING_HI
            : buildPurposeGreeting(purpose, {
                ...(session.purposeData || {}),
                farmer_name: session.purposeData?.farmer_name || session.farmer?.name || null,
              });

        appendCallHistory(session, 'assistant', greeting);

        if (purpose === 'payment_reminder' && session.purposeData?.invoice_id) {
          await logVoiceReminder({
            invoiceId: session.purposeData.invoice_id,
            farmerId: session.purposeData.farmer_id,
            messageText: greeting,
            performedBy: session.performedBy || null,
          });
        }

        const closeAfterGreeting = purpose === 'announcement';
        await speakToExotel(ws, session, greeting, {
          markName: closeAfterGreeting ? `hangup-${Date.now()}` : 'welcome',
          closeAfter: closeAfterGreeting,
        });
        return;
      }

      if (msg.event === 'mark') {
        const markName = msg.mark?.name;
        if (session) {
          session.isAiSpeaking = false;
          if (session.speakingTimer) {
            clearTimeout(session.speakingTimer);
            session.speakingTimer = null;
          }
          if (markName && session.pendingCloseAfterMark === markName) {
            session.pendingCloseAfterMark = null;
            ws.close(1000, 'call_complete');
          }
        }
        return;
      }

      if (msg.event === 'media') {
        if (!session || session.closed || !msg.media?.payload) return;
        const pcm = Buffer.from(msg.media.payload, 'base64');
        if (pcm.length === 0) return;

        const frameMs = pcm.length / bytesPerMs;
        const rms = computeRms(pcm);
        const isLoud = rms >= SPEECH_RMS_THRESHOLD;

        // Handle barge-in if caller talks over the AI greeting/response
        if (session.isAiSpeaking) {
          if (isLoud) {
            session.bargeInMs = (session.bargeInMs || 0) + frameMs;
            if (session.bargeInMs >= BARGE_IN_MS) {
              session.isAiSpeaking = false;
              session.bargeInMs = 0;
              if (session.speakingTimer) {
                clearTimeout(session.speakingTimer);
                session.speakingTimer = null;
              }
              sendJson(ws, { event: 'clear', stream_sid: session.streamSid });
              resetBuffer();
              inSpeech = true;
              audioChunks.push(pcm);
              audioBytes += pcm.length;
            }
          } else {
            session.bargeInMs = 0;
          }
          return;
        }

        if (session.processingTurn) return;

        if (isLoud) {
          inSpeech = true;
          silenceMs = 0;
          audioChunks.push(pcm);
          audioBytes += pcm.length;
        } else if (inSpeech) {
          silenceMs += frameMs;
          audioChunks.push(pcm);
          audioBytes += pcm.length;
        }

        const endedBySilence = inSpeech && silenceMs >= SILENCE_HANGOVER_MS;
        const endedByMaxLen = inSpeech && audioBytes >= maxBytes;

        if (endedBySilence || endedByMaxLen) {
          const captured = Buffer.concat(audioChunks);
          const validLen = captured.length >= minBytes;
          resetBuffer();
          if (validLen) {
            await handleCompletedUtterance(ws, session, captured);
          }
        }
        return;
      }

      if (msg.event === 'dtmf') {
        console.log(`[Exotel Voice][${session?.callSid || 'unknown'}] DTMF: ${msg.dtmf?.digit}`);
        return;
      }

      if (msg.event === 'stop') {
        cleanup();
      }
    });

    ws.on('close', cleanup);
    ws.on('error', (err) => {
      console.error('[Exotel Voice] WebSocket error:', err.message);
      cleanup();
    });
  });

  console.log(`[Exotel Voice] WebSocket stream ready at ${STREAM_PATH}`);
  return wss;
}
