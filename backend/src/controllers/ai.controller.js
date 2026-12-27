import {
  chatWithAssistant,
  MAX_HISTORY_CONTENT_LENGTH,
  MAX_HISTORY_ITEMS,
  MAX_MESSAGE_LENGTH,
} from '../services/ai.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

const ALLOWED_HISTORY_ROLES = new Set(['user', 'assistant']);

function validateChatPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const rawMessage = body.message;
  if (typeof rawMessage !== 'string') {
    return { error: 'Message is required and must be text.' };
  }

  const message = rawMessage.trim();
  if (!message) {
    return { error: 'Message cannot be empty.' };
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      error: `Message is too long. Please keep it under ${MAX_MESSAGE_LENGTH} characters.`,
    };
  }

  let history = [];
  if (body.history !== undefined) {
    if (!Array.isArray(body.history)) {
      return { error: 'History must be an array of messages.' };
    }
    if (body.history.length > MAX_HISTORY_ITEMS) {
      return {
        error: `Conversation history is too long. Maximum ${MAX_HISTORY_ITEMS} messages allowed.`,
      };
    }

    for (let i = 0; i < body.history.length; i += 1) {
      const entry = body.history[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        return { error: `Invalid history item at index ${i}.` };
      }
      if (!ALLOWED_HISTORY_ROLES.has(entry.role)) {
        return {
          error: `Invalid role at history index ${i}. Allowed roles are "user" and "assistant".`,
        };
      }
      if (typeof entry.content !== 'string' || !entry.content.trim()) {
        return { error: `History content at index ${i} must be non-empty text.` };
      }
      if (entry.content.length > MAX_HISTORY_CONTENT_LENGTH) {
        return {
          error: `History content at index ${i} exceeds ${MAX_HISTORY_CONTENT_LENGTH} characters.`,
        };
      }
      history.push({
        role: entry.role,
        content: entry.content.trim(),
      });
    }
  }

  return { message, history };
}

export async function chat(req, res, next) {
  try {
    const validated = validateChatPayload(req.body);
    if (validated.error) {
      return sendError(res, validated.error, 400);
    }

    const result = await chatWithAssistant({
      message: validated.message,
      history: validated.history,
    });

    return sendSuccess(res, 'Response generated successfully', result);
  } catch (err) {
    if (err?.statusCode) {
      return sendError(res, err.message, err.statusCode);
    }
    return next(err);
  }
}
