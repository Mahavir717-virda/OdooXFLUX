/**
 * Audio utilities for Twilio Media Streams (8kHz G.711 mu-law) and Sarvam AI.
 */

const BIAS = 0x84;
const CLIP = 32635;

/**
 * Strip a 44-byte RIFF/WAV header if present so raw mu-law bytes can be streamed to Twilio.
 */
export function stripWavHeader(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) {
    return buffer;
  }
  const riff = buffer.toString('ascii', 0, 4);
  const wave = buffer.toString('ascii', 8, 12);
  if (riff === 'RIFF' && wave === 'WAVE') {
    const dataIndex = buffer.indexOf('data', 12, 'ascii');
    if (dataIndex !== -1 && dataIndex + 8 <= buffer.length) {
      return buffer.subarray(dataIndex + 8);
    }
    return buffer.subarray(44);
  }
  return buffer;
}

/**
 * Split a raw audio buffer into fixed-size chunks (160 bytes = 20ms at 8kHz mu-law).
 */
export function chunkAudioBuffer(buffer, chunkSize = 160) {
  const chunks = [];
  for (let offset = 0; offset < buffer.length; offset += chunkSize) {
    chunks.push(buffer.subarray(offset, offset + chunkSize));
  }
  return chunks;
}

/**
 * Decode a single G.711 mu-law byte into signed 16-bit linear PCM.
 */
export function mulawToLinear16Sample(mulawByte) {
  const u = (~mulawByte) & 0xff;
  const sign = u & 0x80;
  const exponent = (u >> 4) & 0x07;
  const mantissa = u & 0x0f;
  let sample = ((mantissa << 3) + BIAS) << exponent;
  sample -= BIAS;
  return sign ? -sample : sample;
}

/**
 * Encode a signed 16-bit linear PCM sample into a G.711 mu-law byte.
 */
export function linear16ToMulawSample(sample) {
  let s = Math.max(-32768, Math.min(32767, sample));
  const sign = s < 0 ? 0x80 : 0;
  if (s < 0) s = -s;
  if (s > CLIP) s = CLIP;
  s += BIAS;

  let exponent = 7;
  for (let expMask = 0x4000; (s & expMask) === 0 && exponent > 0; exponent--) {
    expMask >>= 1;
  }
  const mantissa = (s >> (exponent + 3)) & 0x0f;
  return (~(sign | (exponent << 4) | mantissa)) & 0xff;
}

/**
 * Convert a Buffer of 8kHz mu-law bytes to a Buffer of 16-bit signed PCM (little-endian).
 */
export function mulawBufferToPcm16(mulawBuffer) {
  const pcm = Buffer.allocUnsafe(mulawBuffer.length * 2);
  for (let i = 0; i < mulawBuffer.length; i++) {
    pcm.writeInt16LE(mulawToLinear16Sample(mulawBuffer[i]), i * 2);
  }
  return pcm;
}

/**
 * Convert a Buffer of 16-bit signed PCM (little-endian) to 8kHz mu-law bytes.
 */
export function pcm16BufferToMulaw(pcmBuffer) {
  const count = Math.floor(pcmBuffer.length / 2);
  const mulaw = Buffer.allocUnsafe(count);
  for (let i = 0; i < count; i++) {
    mulaw[i] = linear16ToMulawSample(pcmBuffer.readInt16LE(i * 2));
  }
  return mulaw;
}
