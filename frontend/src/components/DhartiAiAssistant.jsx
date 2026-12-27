import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Copy,
  Minus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { aiApi } from '../services/api';
import './DhartiAiAssistant.css';

const STORAGE_KEY = 'dharti_ai_chat_history_v1';

const WELCOME_MESSAGE =
  "Hello! I'm Dharti AI Assistant. I can help you understand equipment rentals, bookings, payments, invoices, operators, and reports. What would you like to know?";

const SUGGESTED_QUESTIONS = [
  'What are outstanding dues?',
  'How is an invoice generated?',
  'What are the responsibilities of an operator?',
  'How can an admin verify a payment?',
  'What is machine profitability?',
  'How are operator wages calculated?',
];

function createWelcomeItem() {
  return {
    id: 'welcome',
    role: 'assistant',
    content: WELCOME_MESSAGE,
    isWelcome: true,
  };
}

function loadSessionMessages() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [createWelcomeItem()];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createWelcomeItem()];
    }
    return parsed.filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim()
    );
  } catch {
    return [createWelcomeItem()];
  }
}

function normalizeMathToPlainText(text) {
  return String(text || '')
    .replace(/\\\[/g, '')
    .replace(/\\\]/g, '')
    .replace(/\\\(/g, '')
    .replace(/\\\)/g, '')
    .replace(/\$\$/g, '')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1 / $2)')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\minus/g, '-');
}

function renderInlineBold(text, keyPrefix) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-${idx}`}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function FormattedMessage({ content }) {
  const cleaned = normalizeMathToPlainText(content).replace(/\r\n/g, '\n');
  const lines = cleaned.split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${blocks.length}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineBold(item, `ul-${blocks.length}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${blocks.length}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineBold(item, `ol-${blocks.length}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${blocks.length}`}>
        {renderInlineBold(paraLines.join(' '), `p-${blocks.length}`)}
      </p>
    );
  }

  return <>{blocks}</>;
}

function getFriendlyErrorMessage(err) {
  const status = err?.status;
  if (status === 401) {
    return 'Your session has expired. Please log in again to continue using Dharti AI Assistant.';
  }
  if (status === 503) {
    return 'Dharti AI Assistant is currently offline. Please make sure the local AI service is running and try again.';
  }
  if (status === 504) {
    return 'The AI assistant took too long to respond. Please try a shorter question or retry.';
  }
  if (status === 400) {
    return err?.message || 'Please enter a shorter, valid question and try again.';
  }
  if (err?.message && /timed out/i.test(err.message)) {
    return 'The request timed out while waiting for the local AI model. Please retry.';
  }
  if (err?.message && /unable to reach/i.test(err.message)) {
    return 'Unable to reach the server right now. Please check that the backend is running.';
  }
  return 'Something went wrong while getting a response. Please try again.';
}

export default function DhartiAiAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState(loadSessionMessages);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedRequest, setLastFailedRequest] = useState(null);
  const [assistantStatus, setAssistantStatus] = useState('online');
  const [copiedId, setCopiedId] = useState(null);

  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isOpen, isMinimized, messages, loading, error]);

  const sendMessage = async (rawText, retryPayload = null) => {
    const text = String(retryPayload ? retryPayload.message : rawText).trim();
    if (!text || loading) return;

    const priorHistory = retryPayload
      ? retryPayload.history
      : messages
          .filter((m) => !m.isWelcome && (m.role === 'user' || m.role === 'assistant'))
          .slice(-20)
          .map((m) => ({ role: m.role, content: m.content }));

    setError('');
    setLastFailedRequest(null);
    setLoading(true);
    setAssistantStatus('busy');

    if (!retryPayload) {
      setInput('');
      setMessages((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}`,
          role: 'user',
          content: text,
        },
      ]);
    }

    try {
      const data = await aiApi.chat({
        message: text,
        history: priorHistory,
      });

      const replyText = data?.reply?.trim();
      if (!replyText) {
        throw { status: 502, message: 'Empty response received.' };
      }

      setAssistantStatus('online');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: replyText,
        },
      ]);
    } catch (err) {
      setAssistantStatus(err?.status === 503 ? 'offline' : 'online');
      setError(getFriendlyErrorMessage(err));
      setLastFailedRequest({ message: text, history: priorHistory });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleNewChat = () => {
    if (loading) return;
    setMessages([createWelcomeItem()]);
    setError('');
    setLastFailedRequest(null);
    setInput('');
    setAssistantStatus('online');
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(normalizeMathToPlainText(text));
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');
  const statusLabel =
    assistantStatus === 'busy'
      ? 'Thinking...'
      : assistantStatus === 'offline'
        ? 'Unavailable'
        : 'Local AI · Ready';

  const widget =
    !isOpen || isMinimized ? (
      <button
        type="button"
        className={`dai-launcher${isMinimized ? ' dai-launcher--minimized' : ''}`}
        onClick={() => {
          setIsOpen(true);
          setIsMinimized(false);
        }}
        aria-label="Open Dharti AI Assistant"
        title="Dharti AI Assistant"
      >
        <span className="dai-launcher-icon" aria-hidden="true">
          <Sparkles size={16} />
        </span>
        <span>Dharti AI Assistant</span>
        <span className="dai-launcher-dot" aria-hidden="true" />
      </button>
    ) : (
      <section
        className="dai-panel"
        role="dialog"
        aria-label="Dharti AI Assistant"
        aria-modal="false"
      >
        <header className="dai-header">
          <div className="dai-header-info">
            <div className="dai-avatar" aria-hidden="true">
              <Sparkles size={18} />
            </div>
            <div className="dai-title-wrap">
              <h2 className="dai-title">Dharti AI Assistant</h2>
              <span className="dai-status">
                <span
                  className={`dai-status-dot${
                    assistantStatus === 'busy'
                      ? ' dai-status-dot--busy'
                      : assistantStatus === 'offline'
                        ? ' dai-status-dot--offline'
                        : ''
                  }`}
                />
                {statusLabel}
              </span>
            </div>
          </div>

          <div className="dai-header-actions">
            <button
              type="button"
              className="dai-icon-btn"
              onClick={handleNewChat}
              disabled={loading}
              title="New Chat"
              aria-label="Start a new chat"
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              className="dai-icon-btn"
              onClick={() => setIsMinimized(true)}
              title="Minimize"
              aria-label="Minimize chat"
            >
              <Minus size={16} />
            </button>
            <button
              type="button"
              className="dai-icon-btn"
              onClick={() => {
                setIsOpen(false);
                setIsMinimized(false);
              }}
              title="Close"
              aria-label="Close chat"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="dai-body">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`dai-msg dai-msg--${msg.role === 'user' ? 'user' : 'assistant'}`}
            >
              {msg.role === 'assistant' && (
                <span className="dai-msg-meta">
                  <Sparkles size={11} />
                  Dharti AI · AI-generated
                </span>
              )}
              <div className="dai-bubble">
                {msg.role === 'assistant' ? (
                  <FormattedMessage content={msg.content} />
                ) : (
                  <p>{msg.content}</p>
                )}
              </div>
              {msg.role === 'assistant' && !msg.isWelcome && (
                <div className="dai-msg-footer">
                  <button
                    type="button"
                    className="dai-copy-btn"
                    onClick={() => handleCopy(msg.id, msg.content)}
                    aria-label="Copy response"
                  >
                    {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                    {copiedId === msg.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
            </div>
          ))}

          {!hasUserMessages && !loading && (
            <div className="dai-suggestions">
              <span className="dai-suggestions-label">Suggested questions</span>
              <div className="dai-suggestion-list">
                {SUGGESTED_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    className="dai-chip"
                    disabled={loading}
                    onClick={() => sendMessage(question)}
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && (
            <div className="dai-msg dai-msg--assistant" aria-live="polite">
              <span className="dai-msg-meta">
                <Sparkles size={11} />
                Dharti AI is thinking...
              </span>
              <div className="dai-bubble dai-typing">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}

          {error && (
            <div className="dai-error" role="alert">
              <div className="dai-error-row">
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
              {lastFailedRequest && (
                <button
                  type="button"
                  className="dai-retry-btn"
                  onClick={() => sendMessage('', lastFailedRequest)}
                  disabled={loading}
                >
                  <RefreshCw size={12} />
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={endRef} />
        </div>

        <footer className="dai-footer">
          <form className="dai-form" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              type="text"
              className="dai-input"
              value={input}
              maxLength={2000}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about Dharti..."
              aria-label="Ask anything about Dharti"
              disabled={loading}
            />
            <button
              type="submit"
              className="dai-send-btn"
              disabled={loading || !input.trim()}
              aria-label="Send message"
            >
              <Send size={15} />
            </button>
          </form>
          <p className="dai-disclaimer">
            Read-only assistant powered by local AI · Check live pages for exact records.
          </p>
        </footer>
      </section>
    );

  return typeof document !== 'undefined' ? createPortal(widget, document.body) : widget;
}
