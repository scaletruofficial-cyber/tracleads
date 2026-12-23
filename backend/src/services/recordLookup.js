const AppError = require('../utils/AppError');
const { leadRepo, contactRepo, companyRepo, dealRepo } = require('../repositories');

const REPOS = { lead: leadRepo, contact: contactRepo, company: companyRepo, deal: dealRepo };

// A linked record must exist in the caller's own workspace; ids from other tenants are rejected.
async function assertRecordExists(workspaceId, relatedTo, field = 'relatedTo') {
  if (!relatedTo) return;
  const exists = await REPOS[relatedTo.kind].count(workspaceId, { _id: relatedTo.id });
  if (!exists) throw new AppError(400, 'INVALID_REFERENCE', `"${field}" does not exist in this workspace.`);
}

module.exports = { assertRecordExists };
