/**
 * Pure-Node PCM16 / WAV audio helpers for Exotel Voicebot (8kHz mono 16-bit LE).
 */

export const DEFAULT_EXOTEL_SAMPLE_RATE = 8000;
export const EXOTEL_CHUNK_ALIGNMENT = 320; // Exotel requires outbound PCM chunks to be a multiple of 320 bytes
export const EXOTEL_CHUNK_BYTES = 3200; // 200ms at 8kHz mono 16-bit PCM

/**
 * Wraps raw signed 16-bit little-endian mono PCM bytes in a 44-byte RIFF/WAV header.
 */
export function wrapPcm16AsWav(pcmBuffer, sampleRate = DEFAULT_EXOTEL_SAMPLE_RATE) {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmBuffer.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Strips a RIFF/WAV header if the TTS provider returned a WAV container instead of raw PCM.
 */
export function stripWavHeaderIfPresent(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) return buffer;
  const isRiff = buffer.toString('ascii', 0, 4) === 'RIFF';
  const isWave = buffer.toString('ascii', 8, 12) === 'WAVE';
  if (!isRiff || !isWave) return buffer;

  // Walk chunks to locate the actual 'data' subchunk (handles variable metadata headers)
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      return buffer.subarray(offset + 8, Math.min(buffer.length, offset + 8 + chunkSize));
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return buffer.subarray(44);
}

/**
 * Computes normalized RMS energy (0..1) of a 16-bit signed LE PCM buffer.
 */
export function computeRms(pcmBuffer) {
  const sampleCount = Math.floor(pcmBuffer.length / 2);
  if (sampleCount === 0) return 0;

  let sumSq = 0;
  for (let i = 0; i < sampleCount * 2; i += 2) {
    const sample = pcmBuffer.readInt16LE(i) / 32768;
    sumSq += sample * sample;
  }
  return Math.sqrt(sumSq / sampleCount);
}

/**
 * Splits raw PCM16 bytes into Exotel-compliant chunks (each a multiple of 320 bytes).
 */
export function chunkPcmForExotel(pcmBuffer, chunkBytes = EXOTEL_CHUNK_BYTES) {
  if (!Buffer.isBuffer(pcmBuffer) || pcmBuffer.length === 0) return [];
  const alignedSize = Math.max(
    EXOTEL_CHUNK_ALIGNMENT,
    Math.floor(chunkBytes / EXOTEL_CHUNK_ALIGNMENT) * EXOTEL_CHUNK_ALIGNMENT
  );

  // Ensure even byte length for 16-bit samples and pad tail to a 320-byte boundary
  const remainder = pcmBuffer.length % EXOTEL_CHUNK_ALIGNMENT;
  const padded =
    remainder === 0
      ? pcmBuffer
      : Buffer.concat([pcmBuffer, Buffer.alloc(EXOTEL_CHUNK_ALIGNMENT - remainder)]);

  const chunks = [];
  for (let offset = 0; offset < padded.length; offset += alignedSize) {
    chunks.push(padded.subarray(offset, Math.min(padded.length, offset + alignedSize)));
  }
  return chunks;
}
