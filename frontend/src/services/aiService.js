import api, { endpoints, unwrapData } from './httpClient';

const MAX_HISTORY_ITEMS = 20;
const MAX_CONTENT_LENGTH = 2000;
const AI_REQUEST_TIMEOUT_MS = 65000;

/**
 * Send a chat message and sanitized conversation history to the local Ollama AI backend.
 * Uses the shared axios instance so JWT auth headers and 401 handling apply automatically.
 */
export const aiApi = {
  chat: async ({ message, history = [] }) => {
    const cleanMessage = String(message ?? '').trim().slice(0, MAX_CONTENT_LENGTH);
    const cleanHistory = Array.isArray(history)
      ? history
          .filter(
            (item) =>
              item &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.content === 'string' &&
              item.content.trim().length > 0
          )
          .slice(-MAX_HISTORY_ITEMS)
          .map((item) => ({
            role: item.role,
            content: item.content.trim().slice(0, MAX_CONTENT_LENGTH),
          }))
      : [];

    const response = await api.post(
      endpoints.ai,
      {
        message: cleanMessage,
        history: cleanHistory,
      },
      {
        timeout: AI_REQUEST_TIMEOUT_MS,
      }
    );

    return unwrapData(response);
  },
};
