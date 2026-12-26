import { GoogleGenAI, Type } from '@google/genai';
import { buildVoiceSystemPrompt } from './ai.prompt.js';
import { validateAiTurnOutput } from './ai.validator.js';

let cachedClient = null;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey });
  }
  return cachedClient;
}

const VOICE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    intent: {
      type: Type.STRING,
      description:
        'One of: create_booking, provide_info, confirm, reject, cancel, unclear, greeting',
    },
    collected_fields: {
      type: Type.OBJECT,
      properties: {
        farmer_name: { type: Type.STRING, nullable: true },
        village: { type: Type.STRING, nullable: true },
        equipment_type: { type: Type.STRING, nullable: true },
        area_acres: { type: Type.NUMBER, nullable: true },
        crop: { type: Type.STRING, nullable: true },
        requested_date: { type: Type.STRING, nullable: true },
        notes: { type: Type.STRING, nullable: true },
      },
    },
    missing_fields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    next_action: {
      type: Type.STRING,
      description:
        'One of: ask_field, ask_confirmation, create_booking, cancel_call, repeat_request',
    },
    response_hi: {
      type: Type.STRING,
      description: 'Polite, natural Hindi response in Devanagari script to speak to the farmer.',
    },
  },
  required: ['intent', 'collected_fields', 'missing_fields', 'next_action', 'response_hi'],
};

/**
 * Process a single farmer utterance using Gemini and return validated structured state.
 */
export async function processVoiceTurn({ state, userTranscript }) {
  const ai = getGeminiClient();
  const systemInstruction = buildVoiceSystemPrompt(state);

  const historyText = state.history
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Farmer' : 'AI'}: ${m.text}`)
    .join('\n');

  const prompt = `${historyText ? `Conversation so far:\n${historyText}\n\n` : ''}Farmer just said: "${userTranscript}"

Respond with the updated JSON state.`;

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: VOICE_RESPONSE_SCHEMA,
      temperature: 0.2,
    },
  });

  let parsed;
  try {
    parsed = JSON.parse(response.text);
  } catch {
    throw new Error('Gemini returned invalid JSON output.');
  }

  return validateAiTurnOutput(
    parsed,
    state.collectedFields,
    Boolean(state.farmer?.id)
  );
}
