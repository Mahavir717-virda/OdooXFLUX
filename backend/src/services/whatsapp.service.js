import crypto from 'crypto';
import pool from '../config/db.js';
import { buildWhatsAppMessage } from './whatsapp.templates.js';

const PERMANENT_META_CODES = new Set([
  '100',    // Invalid parameter
  '190',    // Invalid/expired access token
  '131026', // Recipient phone not valid / cannot receive message
  '131047', // Outside 24h customer window (needs approved template)
  '132000', // Template parameter mismatch
  '132001', // Template does not exist / not approved
  '132005', // Template hydrated text too long
  '132012', // Template param format error
  '132015', // Template paused
  '132016', // Template disabled
  '133010', // Phone number not registered
]);

const TEMPORARY_META_CODES = new Set([
  '4',      // App rate limit
  '17',     // User rate limit
  '80007',  // Rate limit issues
  '130429', // Throughput / rate limit hit
  '131000', // Temporary Meta internal error
  '131016', // Service temporarily unavailable
]);

const STATUS_RANK = {
  pending: 0,
  skipped: 1,
  failed: 1,
  sent: 2,
  delivered: 3,
  read: 4,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Normalize Indian phone numbers to +91XXXXXXXXXX format.
 * Returns { valid: true, phone: '+91...', digits: '91...' } or { valid: false, reason }.
 */
export function normalizeIndianPhone(rawPhone) {
  if (!rawPhone || typeof rawPhone !== 'string') {
    return { valid: false, reason: 'Phone number is missing.' };
  }
  const digitsOnly = rawPhone.replace(/\D/g, '');
  let local10 = null;

  if (digitsOnly.length === 10) {
    local10 = digitsOnly;
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    local10 = digitsOnly.slice(1);
  } else if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    local10 = digitsOnly.slice(2);
  }

  if (!local10 || !/^[6-9]\d{9}$/.test(local10)) {
    return {
      valid: false,
      reason: 'Invalid Indian mobile number. Expected 10 digits starting with 6-9.',
    };
  }

  return {
    valid: true,
    phone: `+91${local10}`,
    digits: `91${local10}`,
  };
}

export function classifyMetaError(httpStatus, metaCode) {
  const code = metaCode !== undefined && metaCode !== null ? String(metaCode) : '';
  if (PERMANENT_META_CODES.has(code)) return { isPermanent: true };
  if (TEMPORARY_META_CODES.has(code)) return { isPermanent: false };
  if (httpStatus === 429 || (httpStatus >= 500 && httpStatus <= 599)) {
    return { isPermanent: false };
  }
  if (httpStatus === 401 || httpStatus === 403 || httpStatus === 400 || httpStatus === 404) {
    return { isPermanent: true };
  }
  return { isPermanent: false };
}

function getWhatsAppConfig() {
  const enabled = String(process.env.WHATSAPP_ENABLED ?? 'true').toLowerCase() !== 'false';
  const provider = String(process.env.WHATSAPP_PROVIDER || 'meta').trim().toLowerCase();
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const apiVersion = (process.env.WHATSAPP_API_VERSION || 'v22.0').trim();
  const openwaBaseUrl = (process.env.OPENWA_BASE_URL || 'http://localhost:8080').trim().replace(/\/$/, '');
  const openwaApiKey = (process.env.OPENWA_API_KEY || '').trim();
  return { enabled, provider, accessToken, phoneNumberId, apiVersion, openwaBaseUrl, openwaApiKey };
}

/**
 * Send one plain-text message through a local OpenWA Easy API server.
 * Used when WHATSAPP_PROVIDER=openwa (great for local/hackathon demos).
 */
export async function sendTextViaOpenWA({
  toDigits,
  text,
  timeoutMs = 10000,
  fetchImpl = fetch,
}) {
  const { enabled, openwaBaseUrl, openwaApiKey } = getWhatsAppConfig();
  if (!enabled) {
    return {
      ok: false,
      errorCode: 'WHATSAPP_DISABLED',
      errorMessage: 'WhatsApp notifications are disabled by WHATSAPP_ENABLED=false.',
      isPermanent: true,
    };
  }
  if (!openwaBaseUrl) {
    return {
      ok: false,
      errorCode: 'OPENWA_NOT_CONFIGURED',
      errorMessage: 'OPENWA_BASE_URL is missing.',
      isPermanent: true,
    };
  }

  const url = `${openwaBaseUrl}/api/messages/sendText`;
  console.log(`[WhatsApp][OpenWA] Sending to ${toDigits}@c.us via ${url}\n  Message: ${String(text || '')}`);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(openwaApiKey ? { 'X-API-Key': openwaApiKey } : {}),
      },
      body: JSON.stringify({
        to: `${toDigits}@c.us`,
        content: String(text || ''),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const body = await res.json().catch(() => ({}));
    console.log(`[WhatsApp][OpenWA] Response HTTP ${res.status}:`, JSON.stringify(body));
    if (res.ok && body?.success !== false) {
      const msgId =
        typeof body?.response === 'string'
          ? body.response
          : typeof body?.data === 'string'
          ? body.data
          : body?.id || body?.data?.id || `openwa-${Date.now()}`;
      return { ok: true, messageId: String(msgId), httpStatus: res.status };
    }

    const errorCode = String(body?.error?.code ?? res.status ?? 'OPENWA_ERROR');
    const errorMessage =
      (typeof body?.error === 'string' && body.error) ||
      body?.error?.message ||
      body?.details ||
      body?.message ||
      `OpenWA responded with HTTP ${res.status}.`;
    const maybeAlreadySent = /may have been sent|could not confirm/i.test(errorMessage);
    const isPermanent =
      maybeAlreadySent || (res.status >= 400 && res.status < 500 && res.status !== 429);
    return { ok: false, errorCode, errorMessage, isPermanent, httpStatus: res.status };
  } catch (err) {
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return {
      ok: false,
      errorCode: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      errorMessage: isTimeout
        ? 'Request to OpenWA server timed out.'
        : err?.message || 'Network error calling OpenWA server.',
      isPermanent: false,
    };
  }
}

/**
 * Send one template message through Meta WhatsApp Cloud API using native fetch.
 * Never throws secrets; returns a structured result object.
 */
export async function sendTemplateViaMeta({
  toDigits,
  templateName,
  languageCode,
  params = [],
  timeoutMs = 10000,
  fetchImpl = fetch,
}) {
  const { enabled, accessToken, phoneNumberId, apiVersion } = getWhatsAppConfig();
  if (!enabled) {
    return {
      ok: false,
      errorCode: 'WHATSAPP_DISABLED',
      errorMessage: 'WhatsApp notifications are disabled by WHATSAPP_ENABLED=false.',
      isPermanent: true,
    };
  }
  if (!accessToken || !phoneNumberId) {
    return {
      ok: false,
      errorCode: 'NOT_CONFIGURED',
      errorMessage: 'WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing.',
      isPermanent: true,
    };
  }

  const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  console.log(`[WhatsApp][Meta] Sending template "${templateName}" (${languageCode}) to ${toDigits}`);
  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: toDigits,
    type: 'template',
    template: {
      name: templateName,
      language: { code: languageCode === 'en' ? 'en' : 'hi' },
      ...(params.length > 0
        ? {
            components: [
              {
                type: 'body',
                parameters: params.map((value) => ({ type: 'text', text: String(value) })),
              },
            ],
          }
        : {}),
    },
  };

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const body = await res.json().catch(() => ({}));
    console.log(`[WhatsApp][Meta] Response HTTP ${res.status}:`, JSON.stringify(body));
    if (res.ok && body?.messages?.[0]?.id) {
      return {
        ok: true,
        messageId: body.messages[0].id,
        httpStatus: res.status,
      };
    }

    const metaErr = body?.error || {};
    const errorCode = String(metaErr.code ?? res.status ?? 'UNKNOWN');
    const errorMessage =
      metaErr.error_data?.details ||
      metaErr.message ||
      `WhatsApp API responded with HTTP ${res.status}.`;
    const { isPermanent } = classifyMetaError(res.status, errorCode);

    return {
      ok: false,
      errorCode,
      errorMessage,
      isPermanent,
      httpStatus: res.status,
    };
  } catch (err) {
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return {
      ok: false,
      errorCode: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      errorMessage: isTimeout
        ? 'Request to Meta WhatsApp API timed out.'
        : err?.message || 'Network error calling Meta WhatsApp API.',
      isPermanent: false,
    };
  }
}

async function sendWithRetry(args, maxAttempts = 3, fetchImpl = fetch) {
  const { provider } = getWhatsAppConfig();
  let lastResult = null;
  let attempts = 0;

  for (let i = 1; i <= maxAttempts; i += 1) {
    attempts = i;
    lastResult =
      provider === 'openwa'
        ? await sendTextViaOpenWA({ toDigits: args.toDigits, text: args.text, fetchImpl })
        : await sendTemplateViaMeta({ ...args, fetchImpl });
    if (lastResult.ok || lastResult.isPermanent) {
      break;
    }
    if (i < maxAttempts) {
      // Short exponential backoff (300ms, 900ms) for temporary errors only.
      await sleep(300 * Math.pow(3, i - 1));
    }
  }

  return { ...lastResult, attempts };
}

async function loadFarmerContact(farmerId) {
  if (!farmerId) return null;
  const r = await pool.query(
    `SELECT f.id, f.whatsapp_opt_in, f.preferred_language, u.name, u.phone
     FROM farmers f
     JOIN users u ON u.id = f.user_id
     WHERE f.id = $1`,
    [farmerId]
  );
  return r.rows[0] || null;
}

/**
 * Main entry point used by booking, scheduling, work, billing, and maintenance services.
 * Safe by design: NEVER throws, NEVER duplicates for the same idempotencyKey,
 * respects farmer consent, validates +91 phone, and persists delivery state.
 */
export async function notifyFarmerEvent({
  eventType,
  farmerId,
  bookingId = null,
  invoiceId = null,
  maintenanceId = null,
  data = {},
  idempotencyKey,
  maxAttempts = 3,
  fetchImpl = fetch,
}) {
  try {
    const key =
      idempotencyKey ||
      `${eventType}:f${farmerId || 0}:b${bookingId || 0}:i${invoiceId || 0}:m${maintenanceId || 0}`;

    console.log(`[WhatsApp] Triggered event="${eventType}" farmerId=${farmerId} bookingId=${bookingId} invoiceId=${invoiceId} key="${key}"`);

    // Check idempotency before calling provider API to avoid duplicate messages.
    const existing = (
      await pool.query('SELECT * FROM notifications WHERE idempotency_key = $1', [key])
    ).rows[0];
    if (existing && ['sent', 'delivered', 'read', 'skipped'].includes(existing.status)) {
      console.log(`[WhatsApp] Skipped duplicate key="${key}" (existing status=${existing.status}, id=${existing.id})`);
      return { duplicate: true, notification: existing };
    }

    const farmer = await loadFarmerContact(farmerId);
    if (!farmer) {
      console.warn(`[WhatsApp] Skipped: farmer #${farmerId} not found.`);
      return { skipped: true, reason: 'Farmer not found.' };
    }

    const lang = farmer.preferred_language === 'en' ? 'en' : 'hi';
    const rendered = buildWhatsAppMessage(
      eventType,
      { ...data, farmer_name: data.farmer_name || farmer.name },
      lang
    );

    const phoneCheck = normalizeIndianPhone(data.phone || farmer.phone);

    // Explicit opt-in check: registering a phone number never implies consent.
    if (!farmer.whatsapp_opt_in) {
      console.log(`[WhatsApp] Skipped NO_CONSENT: farmer #${farmer.id} (${farmer.name}) has whatsapp_opt_in=false`);
      const skippedRow = (
        await pool.query(
          `INSERT INTO notifications (
             farmer_id, booking_id, invoice_id, maintenance_id,
             channel, event_type, template_name, language_code,
             recipient_phone, message_text, template_params,
             idempotency_key, status, error_code, error_message, is_permanent_error
           )
           VALUES ($1,$2,$3,$4,'whatsapp',$5,$6,$7,$8,$9,$10::jsonb,$11,'skipped','NO_CONSENT','Farmer has not opted in to WhatsApp notifications.',TRUE)
           ON CONFLICT (idempotency_key) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
           RETURNING *`,
          [
            farmer.id,
            bookingId,
            invoiceId,
            maintenanceId,
            eventType,
            rendered.templateName,
            rendered.languageCode,
            phoneCheck.valid ? phoneCheck.phone : null,
            rendered.text,
            JSON.stringify(rendered.params),
            key,
          ]
        )
      ).rows[0];
      return { skipped: true, notification: skippedRow };
    }

    if (!phoneCheck.valid) {
      console.warn(`[WhatsApp] Failed INVALID_PHONE for farmer #${farmer.id}: ${phoneCheck.reason}`);
      const invalidRow = (
        await pool.query(
          `INSERT INTO notifications (
             farmer_id, booking_id, invoice_id, maintenance_id,
             channel, event_type, template_name, language_code,
             recipient_phone, message_text, template_params,
             idempotency_key, status, error_code, error_message,
             is_permanent_error, failed_at
           )
           VALUES ($1,$2,$3,$4,'whatsapp',$5,$6,$7,$8,$9,$10::jsonb,$11,'failed','INVALID_PHONE',$12,TRUE,CURRENT_TIMESTAMP)
           ON CONFLICT (idempotency_key) DO UPDATE
             SET status = 'failed',
                 error_code = 'INVALID_PHONE',
                 error_message = EXCLUDED.error_message,
                 is_permanent_error = TRUE,
                 failed_at = CURRENT_TIMESTAMP,
                 updated_at = CURRENT_TIMESTAMP
           RETURNING *`,
          [
            farmer.id,
            bookingId,
            invoiceId,
            maintenanceId,
            eventType,
            rendered.templateName,
            rendered.languageCode,
            null,
            rendered.text,
            JSON.stringify(rendered.params),
            key,
            phoneCheck.reason,
          ]
        )
      ).rows[0];
      return { ok: false, notification: invalidRow };
    }

    // Reserve pending row atomically (protects against concurrent duplicate triggers).
    let row = existing;
    if (!row) {
      const inserted = await pool.query(
        `INSERT INTO notifications (
           farmer_id, booking_id, invoice_id, maintenance_id,
           channel, event_type, template_name, language_code,
           recipient_phone, message_text, template_params,
           idempotency_key, status, max_attempts
         )
         VALUES ($1,$2,$3,$4,'whatsapp',$5,$6,$7,$8,$9,$10::jsonb,$11,'pending',$12)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING *`,
        [
          farmer.id,
          bookingId,
          invoiceId,
          maintenanceId,
          eventType,
          rendered.templateName,
          rendered.languageCode,
          phoneCheck.phone,
          rendered.text,
          JSON.stringify(rendered.params),
          key,
          maxAttempts,
        ]
      );
      if (!inserted.rows[0]) {
        const dupe = (
          await pool.query('SELECT * FROM notifications WHERE idempotency_key = $1', [key])
        ).rows[0];
        return { duplicate: true, notification: dupe };
      }
      row = inserted.rows[0];
    }

    console.log(`[WhatsApp] Sending via provider="${getWhatsAppConfig().provider}" to ${phoneCheck.phone} (${lang}): ${rendered.text}`);
    const result = await sendWithRetry(
      {
        toDigits: phoneCheck.digits,
        templateName: rendered.templateName,
        languageCode: rendered.languageCode,
        params: rendered.params,
        text: rendered.text,
      },
      maxAttempts,
      fetchImpl
    );

    if (result.ok) {
      console.log(`[WhatsApp] SENT notif #${row.id} to ${phoneCheck.phone} (messageId=${result.messageId}, attempts=${result.attempts})`);
      // Meta accepted the message -> status is 'sent' (NOT 'delivered' until webhook confirms).
      const updated = (
        await pool.query(
          `UPDATE notifications
           SET status = 'sent',
               provider_message_id = $1,
               attempts = attempts + $2,
               error_code = NULL,
               error_message = NULL,
               is_permanent_error = FALSE,
               sent_at = CURRENT_TIMESTAMP,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $3
           RETURNING *`,
          [result.messageId, result.attempts, row.id]
        )
      ).rows[0];
      return { ok: true, notification: updated };
    }

    console.error(
      `[WhatsApp] NOT SENT notif #${row.id} (event="${eventType}", booking=${bookingId ?? '-'}, to=${phoneCheck.phone}): code=${result.errorCode} reason="${result.errorMessage}" permanent=${Boolean(result.isPermanent)} attempts=${result.attempts}\n  Message: ${rendered.text}`
    );
    const failed = (
      await pool.query(
        `UPDATE notifications
         SET status = 'failed',
             attempts = attempts + $1,
             error_code = $2,
             error_message = $3,
             is_permanent_error = $4,
             failed_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $5
         RETURNING *`,
        [
          result.attempts,
          result.errorCode,
          result.errorMessage,
          Boolean(result.isPermanent),
          row.id,
        ]
      )
    ).rows[0];
    return { ok: false, notification: failed };
  } catch (err) {
    console.error('[WhatsApp] Non-fatal notification error:', err?.message || err);
    return { ok: false, error: err?.message || 'WhatsApp notification error' };
  }
}

export async function listNotifications({
  status,
  event_type,
  farmer_id,
  booking_id,
  invoice_id,
  limit = 100,
} = {}) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  const r = await pool.query(
    `SELECT n.*, u.name AS farmer_name
     FROM notifications n
     LEFT JOIN farmers f ON f.id = n.farmer_id
     LEFT JOIN users u ON u.id = f.user_id
     WHERE ($1::text IS NULL OR n.status = $1)
       AND ($2::text IS NULL OR n.event_type = $2)
       AND ($3::int IS NULL OR n.farmer_id = $3)
       AND ($4::int IS NULL OR n.booking_id = $4)
       AND ($5::int IS NULL OR n.invoice_id = $5)
     ORDER BY n.created_at DESC, n.id DESC
     LIMIT $6`,
    [
      status || null,
      event_type || null,
      farmer_id || null,
      booking_id || null,
      invoice_id || null,
      safeLimit,
    ]
  );
  return r.rows;
}

export async function retryNotification(id, { fetchImpl = fetch } = {}) {
  const row = (
    await pool.query('SELECT * FROM notifications WHERE id = $1', [id])
  ).rows[0];
  if (!row) {
    throw Object.assign(new Error('Notification not found.'), { statusCode: 404 });
  }
  if (row.status !== 'failed') {
    throw Object.assign(
      new Error(`Only failed notifications can be retried (current status: ${row.status}).`),
      { statusCode: 409 }
    );
  }
  const farmer = await loadFarmerContact(row.farmer_id);
  if (!farmer?.whatsapp_opt_in) {
    throw Object.assign(
      new Error('Farmer has not opted in to WhatsApp notifications.'),
      { statusCode: 409 }
    );
  }
  const phoneCheck = normalizeIndianPhone(row.recipient_phone || farmer.phone);
  if (!phoneCheck.valid) {
    throw Object.assign(new Error(phoneCheck.reason), { statusCode: 400 });
  }

  const params = Array.isArray(row.template_params) ? row.template_params : [];
  const result = await sendWithRetry(
    {
      toDigits: phoneCheck.digits,
      templateName: row.template_name,
      languageCode: row.language_code,
      params,
      text: row.message_text,
    },
    1,
    fetchImpl
  );

  if (result.ok) {
    return (
      await pool.query(
        `UPDATE notifications
         SET status = 'sent',
             provider_message_id = $1,
             recipient_phone = $2,
             attempts = attempts + 1,
             error_code = NULL,
             error_message = NULL,
             is_permanent_error = FALSE,
             sent_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $3
         RETURNING *`,
        [result.messageId, phoneCheck.phone, row.id]
      )
    ).rows[0];
  }

  return (
    await pool.query(
      `UPDATE notifications
       SET status = 'failed',
           attempts = attempts + 1,
           error_code = $1,
           error_message = $2,
           is_permanent_error = $3,
           failed_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [result.errorCode, result.errorMessage, Boolean(result.isPermanent), row.id]
    )
  ).rows[0];
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  const secret = (process.env.WHATSAPP_APP_SECRET || '').trim();
  if (!secret) return true; // Optional when WHATSAPP_APP_SECRET is not set
  if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Process Meta Cloud API webhook delivery status updates (sent/delivered/read/failed).
 * Never downgrades a higher status (e.g. read -> delivered).
 */
export async function processWebhookStatuses(payload) {
  const updates = [];
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const statuses = Array.isArray(change?.value?.statuses) ? change.value.statuses : [];
      for (const st of statuses) {
        const wamid = st?.id;
        const incoming = String(st?.status || '').toLowerCase();
        if (!wamid || !['sent', 'delivered', 'read', 'failed'].includes(incoming)) continue;

        const existing = (
          await pool.query(
            'SELECT * FROM notifications WHERE provider_message_id = $1',
            [wamid]
          )
        ).rows[0];
        if (!existing) continue;

        const currentRank = STATUS_RANK[existing.status] ?? 0;
        const nextRank = STATUS_RANK[incoming] ?? 0;
        // Allow 'failed' only if message wasn't already delivered/read; never downgrade progress.
        if (incoming !== 'failed' && nextRank < currentRank) continue;
        if (incoming === 'failed' && currentRank >= STATUS_RANK.delivered) continue;

        const errObj = Array.isArray(st?.errors) ? st.errors[0] : null;
        const errCode = errObj?.code != null ? String(errObj.code) : null;
        const errMsg = errObj?.title || errObj?.message || null;

        const updated = (
          await pool.query(
            `UPDATE notifications
             SET status = $1::text,
                 error_code = COALESCE($2, error_code),
                 error_message = COALESCE($3, error_message),
                 sent_at = CASE WHEN $1::text = 'sent' AND sent_at IS NULL THEN CURRENT_TIMESTAMP ELSE sent_at END,
                 delivered_at = CASE WHEN $1::text = 'delivered' AND delivered_at IS NULL THEN CURRENT_TIMESTAMP ELSE delivered_at END,
                 read_at = CASE WHEN $1::text = 'read' AND read_at IS NULL THEN CURRENT_TIMESTAMP ELSE read_at END,
                 failed_at = CASE WHEN $1::text = 'failed' AND failed_at IS NULL THEN CURRENT_TIMESTAMP ELSE failed_at END,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $4
             RETURNING id, status, provider_message_id`,
            [incoming, errCode, errMsg, existing.id]
          )
        ).rows[0];
        if (updated) updates.push(updated);
      }
    }
  }

  return updates;
}
