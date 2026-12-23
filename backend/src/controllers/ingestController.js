const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { z } = require('zod');
const AppError = require('../utils/AppError');
const Workspace = require('../models/Workspace');
const realtime = require('../realtime');
const securityService = require('../services/securityService');
const workspaceService = require('../services/workspaceService');
const { safeEqual } = require('../services/tokenService');
const { decrypt } = require('../utils/crypto');
const { leadRepo } = require('../repositories');

const TIMESTAMP_TOLERANCE_SECONDS = 300;
const snippet = fs.readFileSync(path.join(__dirname, '../public/snippet.js'), 'utf8');

const text = (max) => z.string().trim().max(max).optional();
const leadSchema = z
  .object({
    name: text(100),
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    phone: text(30),
    company: text(100),
    message: text(2000),
    source: text(50),
    _hp: z.string().optional(), // honeypot: real visitors never fill this hidden field
  })
  .refine((d) => d.email || d.phone, { message: 'An email or phone number is required.' });

const findWorkspaceByKey = (key) =>
  typeof key === 'string' && key.length <= 100 ? Workspace.findOne({ 'ingest.apiKey': key }).select('+ingest.secretEnc') : null;

async function saveLead(req, res, workspace) {
  const state = await workspaceService.getState(workspace._id);
  if (!workspaceService.isWritable(state)) throw new AppError(403, 'WORKSPACE_INACTIVE', 'This workspace is not accepting new leads.');

  const parsed = leadSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request data.', details);
  }

  const { _hp, message, name, source, ...rest } = parsed.data;
  if (_hp) return res.status(201).json({ data: { received: true } }); // bots get a success and nothing is stored

  // The same person submitting again must not create a second lead: keep the first and add their message to its notes.
  if (rest.email) {
    const [existing] = await leadRepo.find(workspace._id, { email: rest.email }).limit(1);
    if (existing) {
      if (message) {
        existing.notes = `${existing.notes ? `${existing.notes}\n\n` : ''}Website message: ${message}`.slice(0, 5000);
        await existing.save();
      }
      return res.status(201).json({ data: { id: existing.id } });
    }
  }

  const lead = await leadRepo.create(workspace._id, {
    ...rest,
    name: name || rest.email || rest.phone,
    notes: message,
    source: source || 'website',
  });
  realtime.emit(workspace._id, 'lead.created', lead);
  res.status(201).json({ data: { id: lead.id } });
}

// Server-to-server. Signature = hex HMAC-SHA256 over "<timestamp>.<raw body>" using the workspace secret.
async function signedLead(req, res) {
  const key = req.get('x-tracleads-key');
  const timestamp = req.get('x-tracleads-timestamp');
  const signature = req.get('x-tracleads-signature');
  const workspace = await findWorkspaceByKey(key);

  const reject = async (reason) => {
    // Only a short key prefix is logged, never the full key.
    await securityService.log('ingest_invalid_signature', { req, workspaceId: workspace?._id, metadata: { reason, keyPrefix: String(key || '').slice(0, 8) } });
    throw new AppError(401, 'INVALID_SIGNATURE', 'Invalid or missing signature.');
  };

  if (!workspace?.ingest?.secretEnc || !timestamp || !signature) return reject('missing_credentials');
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= TIMESTAMP_TOLERANCE_SECONDS)) return reject('timestamp_out_of_window');

  const expected = crypto.createHmac('sha256', decrypt(workspace.ingest.secretEnc)).update(`${timestamp}.`).update(req.rawBody || '').digest('hex');
  if (!safeEqual(expected, signature)) return reject('bad_signature');

  return saveLead(req, res, workspace);
}

// Browser forms via the embeddable snippet. The public key plus an exact Origin allow-list is the
// credential. Origin can be spoofed by non-browser clients, so this endpoint is rate limited and honeypotted.
async function formLead(req, res) {
  const workspace = await findWorkspaceByKey(req.get('x-tracleads-key') || req.body?.key);
  const origin = req.get('origin');

  if (!workspace || !origin || !workspace.ingest.allowedOrigins.includes(origin)) {
    await securityService.log('ingest_origin_rejected', { req, workspaceId: workspace?._id, severity: 'info', metadata: { origin } });
    throw new AppError(403, 'ORIGIN_NOT_ALLOWED', 'This origin is not allowed to submit leads.');
  }
  return saveLead(req, res, workspace);
}

function serveSnippet(req, res) {
  // helmet defaults to same-origin; the script must be loadable from customer sites.
  res.set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Cache-Control': 'public, max-age=3600' });
  res.send(snippet);
}

module.exports = { signedLead, formLead, serveSnippet };
