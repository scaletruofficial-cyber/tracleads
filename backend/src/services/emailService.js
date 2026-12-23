const env = require('../config/env');
const logger = require('../utils/logger');

// Captured in tests so token links can be read back.
const outbox = [];

// Sends through Postmark. Never throws; returns whether the email was accepted.
// Without POSTMARK_TOKEN the message is logged instead (development).
async function send({ to, subject, text }) {
  if (!env.POSTMARK_TOKEN) {
    if (env.NODE_ENV === 'test') outbox.push({ to, subject, text });
    else logger.info(`Email not sent (POSTMARK_TOKEN not set): ${subject} -> ${to}\n${text}`);
    return false;
  }

  try {
    const res = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Postmark-Server-Token': env.POSTMARK_TOKEN,
      },
      body: JSON.stringify({ From: env.EMAIL_FROM, To: to, Subject: subject, TextBody: text, MessageStream: 'outbound' }),
    });
    if (!res.ok) throw new Error(`Postmark responded ${res.status}`);
    return true;
  } catch (err) {
    logger.error('Email delivery failed', { subject, error: err.message });
    return false;
  }
}

const link = (path, token) => `${env.APP_URL}${path}?token=${token}`;

const sendVerifyEmail = ({ to, name, token }) =>
  send({
    to,
    subject: 'Verify your Tracleads email',
    text: `Hello ${name},\n\nPlease verify your email address:\n${link('/verify-email', token)}\n\nThis link expires in 24 hours.`,
  });

const sendPasswordReset = ({ to, name, token }) =>
  send({
    to,
    subject: 'Reset your Tracleads password',
    text: `Hello ${name},\n\nUse this link to choose a new password:\n${link('/reset-password', token)}\n\nIt expires in 1 hour. If you did not request this, you can ignore this email.`,
  });

const sendInvite = ({ to, workspaceName, inviterName, token }) =>
  send({
    to,
    subject: `${inviterName} invited you to ${workspaceName} on Tracleads`,
    text: `You have been invited to join ${workspaceName} on Tracleads.\n\nAccept the invitation:\n${link('/accept-invite', token)}\n\nThis invitation expires in 7 days.`,
  });

const sendLoginAlert = ({ to, name, flags, ip }) =>
  send({
    to,
    subject: 'Unusual sign-in to your Tracleads account',
    text: `Hello ${name},\n\nWe noticed a sign-in that looks unusual (${flags.join(', ').replace(/_/g, ' ')}) from IP ${ip}.\nIf this was you, no action is needed. If not, reset your password immediately.`,
  });

// Without an email provider, links are handed back through the API so they can be copied and shared manually.
const manualLinksEnabled = () => !env.POSTMARK_TOKEN;

module.exports = { outbox, link, manualLinksEnabled, send, sendVerifyEmail, sendPasswordReset, sendInvite, sendLoginAlert };
