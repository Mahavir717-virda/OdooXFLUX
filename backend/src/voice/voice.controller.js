import twilio from 'twilio';
import { deleteCallSession } from './conversation.manager.js';

function getWebSocketStreamUrl(req) {
  if (process.env.PUBLIC_WSS_URL) {
    return `${process.env.PUBLIC_WSS_URL.replace(/\/+$/, '')}/api/v1/voice/media-stream`;
  }
  const host = req.get('host');
  const proto = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'wss' : 'ws';
  return `${proto}://${host}/api/v1/voice/media-stream`;
}

/**
 * Twilio incoming call webhook: responds with TwiML connecting to bidirectional Media Streams.
 */
export function handleIncomingCall(req, res) {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const response = new VoiceResponse();

  const streamUrl = getWebSocketStreamUrl(req);
  const callerPhone = req.body?.From || '';
  const callSid = req.body?.CallSid || '';

  const connect = response.connect();
  const stream = connect.stream({ url: streamUrl });
  stream.parameter({ name: 'callerPhone', value: String(callerPhone) });
  stream.parameter({ name: 'callSid', value: String(callSid) });

  res.type('text/xml');
  return res.status(200).send(response.toString());
}

/**
 * Twilio call status callback webhook: cleans up session state when call ends.
 */
export function handleCallStatus(req, res) {
  const callSid = req.body?.CallSid;
  const callStatus = String(req.body?.CallStatus || '').toLowerCase();

  if (
    callSid &&
    ['completed', 'failed', 'busy', 'no-answer', 'canceled'].includes(callStatus)
  ) {
    deleteCallSession(callSid);
  }

  return res.status(204).send();
}
