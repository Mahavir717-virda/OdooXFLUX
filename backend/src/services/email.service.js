import nodemailer from 'nodemailer';

let cachedTransporter = null;
let cachedKey = '';

export function getSmtpConfig() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE !== undefined && String(process.env.SMTP_SECURE).trim() !== ''
      ? String(process.env.SMTP_SECURE).trim().toLowerCase() === 'true'
      : port === 465;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const fromName = String(process.env.SMTP_FROM_NAME || 'Dharti Agri Rentals').trim();
  const fromEmail = String(process.env.SMTP_FROM_EMAIL || user).trim();

  return { host, port, secure, user, pass, fromName, fromEmail };
}

export function isSmtpConfigured() {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && Number.isFinite(cfg.port) && cfg.user && cfg.pass);
}

function getTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    throw Object.assign(
      new Error(
        'SMTP email is not configured. Please set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in backend/.env.'
      ),
      { statusCode: 503 }
    );
  }

  const key = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}`;
  if (!cachedTransporter || cachedKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });
    cachedKey = key;
  }

  return { transporter: cachedTransporter, cfg };
}

export async function verifySmtpConnection() {
  const { transporter } = getTransporter();
  return transporter.verify();
}

export async function sendPasswordResetCodeEmail({ to, name, code, expiresMinutes = 10 }) {
  const { transporter, cfg } = getTransporter();
  const safeName = String(name || 'User').trim();
  const fromAddress = cfg.fromName ? `"${cfg.fromName.replace(/"/g, '')}" <${cfg.fromEmail}>` : cfg.fromEmail;

  const subject = `${code} is your Dharti Agri Rentals password reset code`;
  const text = [
    `Namaste ${safeName},`,
    '',
    `Your 6-digit password reset verification code is: ${code}`,
    '',
    `This code expires in ${expiresMinutes} minutes.`,
    'If you did not request a password reset, you can safely ignore this email.',
    '',
    '— Dharti Agri Rentals',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; background:#F8F7F2; padding:28px 16px; color:#1f2a22;">
      <div style="max-width:480px; margin:0 auto; background:#FFFFFF; border:1px solid #E8E6DF; border-radius:12px; overflow:hidden;">
        <div style="background:#143d28; color:#FFFFFF; padding:18px 24px;">
          <h2 style="margin:0; font-size:18px; font-weight:700;">Dharti Agri Rentals</h2>
          <p style="margin:4px 0 0; font-size:12px; color:#d6eadb;">Password Reset Verification</p>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 12px; font-size:14px;">Namaste <strong>${escapeHtml(safeName)}</strong>,</p>
          <p style="margin:0 0 18px; font-size:14px; line-height:1.5; color:#455047;">
            Use the 6-digit verification code below to reset your password:
          </p>
          <div style="background:#F3F7F4; border:1px solid #D6E4DA; border-radius:10px; padding:16px; text-align:center; margin:0 0 18px;">
            <span style="font-size:32px; font-weight:700; letter-spacing:8px; color:#143d28; font-family:'Courier New', monospace;">
              ${escapeHtml(String(code))}
            </span>
          </div>
          <p style="margin:0 0 10px; font-size:13px; color:#5c6358;">
            This code will expire in <strong>${expiresMinutes} minutes</strong> and can only be used once.
          </p>
          <p style="margin:0; font-size:12px; color:#778075;">
            If you did not request this reset, please ignore this email — your password will remain unchanged.
          </p>
        </div>
        <div style="border-top:1px solid #E8E6DF; padding:12px 24px; font-size:11px; color:#778075; text-align:center;">
          Dharti Agri Rentals — Agricultural Equipment Rental Platform
        </div>
      </div>
    </div>
  `;

  try {
    const info = await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      text,
      html,
    });
    console.log(`[SMTP] Password reset code sent to ${to} (messageId=${info.messageId})`);
    return { messageId: info.messageId };
  } catch (err) {
    console.error(`[SMTP] Failed to send reset code to ${to}:`, err.message);
    throw Object.assign(
      new Error('Failed to send verification email via SMTP. Please check your SMTP settings and try again.'),
      { statusCode: 502 }
    );
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
