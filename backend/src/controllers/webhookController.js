const AppError = require('../utils/AppError');
const Integration = require('../models/Integration');
const adapters = require('../sync/adapters');
const syncEngine = require('../sync/syncEngine');
const securityService = require('../services/securityService');
const { decrypt } = require('../utils/crypto');

// Public endpoint: the integration id in the URL selects the tenant, and the platform's signature
// over the raw body is the credential.
async function receive(req, res) {
  const { platform, integrationId } = req.params;
  const adapter = adapters[platform];
  if (!adapter || !/^[a-f0-9]{24}$/i.test(integrationId)) throw new AppError(404, 'NOT_FOUND', 'Unknown integration.');

  const integration = await Integration.findOne({ _id: integrationId, platform, status: 'active' }).select('+secretEnc');
  if (!integration) throw new AppError(404, 'NOT_FOUND', 'Unknown integration.');

  if (!adapter.verify(req.rawBody, req.headers, decrypt(integration.secretEnc))) {
    await securityService.log('webhook_invalid_signature', { req, workspaceId: integration.workspaceId, metadata: { platform, integrationId } });
    throw new AppError(401, 'INVALID_SIGNATURE', 'Invalid webhook signature.');
  }

  // Failures return 500 so the platform retries delivery.
  await syncEngine.process(integration, adapter.getTopic(req.headers), req.body);
  await Integration.updateOne({ _id: integration._id }, { $set: { lastEventAt: new Date() } });
  res.json({ received: true });
}

module.exports = { receive };
