const adapters = require('./adapters');
const realtime = require('../realtime');
const { contactRepo, dealRepo } = require('../repositories');

const stripEmpty = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''));

/**
 * Applies one platform event to a workspace. Platform-agnostic: adapters translate payloads into
 * normalised records, and this engine upserts them keyed by (workspace, platform, externalId),
 * so retried or duplicate webhooks are harmless.
 */
async function process(integration, topic, payload) {
  const { platform, workspaceId } = integration;
  const records = adapters[platform].parse(topic, payload);

  for (const record of records) {
    const key = { source: platform, externalId: record.externalId };

    if (record.kind === 'contact') {
      if (record.insertOnly && (await contactRepo.count(workspaceId, key))) continue;
      const contact = await contactRepo.upsert(workspaceId, key, stripEmpty({ name: record.name, email: record.email, phone: record.phone }));
      realtime.emit(workspaceId, 'contact.synced', contact);
    }

    if (record.kind === 'deal') {
      const contact = record.contactExternalId && (await contactRepo.findOne(workspaceId, { source: platform, externalId: record.contactExternalId }));
      const existing = await dealRepo.findOne(workspaceId, key);
      const deal = await dealRepo.upsert(
        workspaceId,
        key,
        stripEmpty({
          title: record.title,
          value: record.value,
          currency: record.currency,
          stage: 'won',
          contactId: contact?._id,
          closedAt: existing?.closedAt || new Date(),
        })
      );
      realtime.emit(workspaceId, 'deal.synced', deal);
    }
  }
  return records.length;
}

module.exports = { process };
