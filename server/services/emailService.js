'use strict';
/**
 * emailService.js
 * ───────────────────────────────────────────────────────────────────────────
 * Reusable Nodemailer SMTP service.
 * ALL credentials are read exclusively from environment variables (.env).
 * No credentials are hardcoded anywhere in this file.
 *
 * Required .env keys:
 *   MAIL_HOST          – SMTP hostname  (e.g. smtp.gmail.com)
 *   MAIL_PORT          – SMTP port      (e.g. 587)
 *   MAIL_USERNAME      – SMTP username / sender address
 *   MAIL_PASSWORD      – SMTP password / app-password
 *   MAIL_ENCRYPTION    – "tls" → STARTTLS (port 587) | "ssl" → TLS (port 465)
 *   MAIL_FROM_ADDRESS  – From address
 *   MAIL_FROM_NAME     – From display name
 */

const nodemailer = require('nodemailer');

// ── Build transporter from environment variables ─────────────────────────────
const createTransporter = () => {
  const host     = process.env.MAIL_HOST;
  const port     = parseInt(process.env.MAIL_PORT || '587', 10);
  const user     = process.env.MAIL_USERNAME;
  const pass     = process.env.MAIL_PASSWORD;
  const enc      = (process.env.MAIL_ENCRYPTION || 'tls').toLowerCase();

  if (!host || !user || !pass) {
    throw new Error(
      '[SMTP] Missing required env vars: MAIL_HOST, MAIL_USERNAME, MAIL_PASSWORD'
    );
  }

  // port 465 → implicit TLS (secure: true)
  // port 587 / "tls" → STARTTLS (secure: false + requireTLS: true)
  const secure = enc === 'ssl' || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    ...(secure ? {} : { requireTLS: true }),
    auth: { user, pass },
    tls: {
      // Accept self-signed certs in dev; production Gmail certs are always valid
      rejectUnauthorized: process.env.NODE_ENV === 'production'
    }
  });
};

// Singleton transporter (created once, reused)
let _transporter = null;
const getTransporter = () => {
  if (!_transporter) {
    _transporter = createTransporter();
  }
  return _transporter;
};

// ── From header ──────────────────────────────────────────────────────────────
const getFromHeader = () => {
  const name    = process.env.MAIL_FROM_NAME    || 'MoM - Minutes of the Meeting';
  const address = process.env.MAIL_FROM_ADDRESS || process.env.MAIL_USERNAME;
  return `"${name}" <${address}>`;
};

// ── Verify SMTP connection (called once at server startup) ───────────────────
const verifySmtp = async () => {
  try {
    const transporter = getTransporter();
    await transporter.verify();
    console.log('✓ SMTP Connected  →', process.env.MAIL_HOST + ':' + process.env.MAIL_PORT);
    return true;
  } catch (err) {
    console.error('✗ SMTP Connection Failed →', err.message);
    return false;
  }
};

// ── Email validator ──────────────────────────────────────────────────────────
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());

/**
 * sendEmail({ to, subject, html, text, attachments })
 *
 * @param {Object}   opts
 * @param {string|string[]} opts.to          – single address or array of addresses
 * @param {string}   opts.subject
 * @param {string}   [opts.html]             – HTML body
 * @param {string}   [opts.text]             – plain-text fallback
 * @param {Array}    [opts.attachments]      – Nodemailer attachment objects
 *
 * @returns {{ success: boolean, messageId: string, previewUrl?: string }}
 */
const sendEmail = async ({ to, subject, html, text, attachments = [] }) => {
  const startTime = Date.now();

  // Normalise recipient list
  const recipientList = Array.isArray(to)
    ? to.map(e => String(e).trim()).filter(Boolean)
    : [String(to).trim()].filter(Boolean);

  if (recipientList.length === 0) {
    throw new Error('No recipients provided.');
  }

  // Validate all addresses
  const invalid = recipientList.filter(e => !isValidEmail(e));
  if (invalid.length > 0) {
    throw new Error(`Invalid email address(es): ${invalid.join(', ')}`);
  }

  const toHeader = recipientList.join(', ');

  console.log('[SMTP] Sending email →', {
    to: toHeader,
    subject,
    attachmentCount: attachments.length
  });

  const transporter = getTransporter();

  const info = await transporter.sendMail({
    from:        getFromHeader(),
    to:          toHeader,
    subject,
    html:        html || text,
    text:        text || '',
    attachments
  });

  const elapsed = Date.now() - startTime;
  const previewUrl = nodemailer.getTestMessageUrl(info) || undefined;

  console.log('[SMTP] ✓ Email sent successfully →', {
    messageId:   info.messageId,
    recipients:  toHeader,
    elapsed_ms:  elapsed,
    ...(previewUrl ? { previewUrl } : {})
  });

  return { success: true, messageId: info.messageId, previewUrl };
};

module.exports = { sendEmail, verifySmtp, isValidEmail };
