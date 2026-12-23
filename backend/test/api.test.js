// Integration tests. They run against a REAL MongoDB and DROP the test database when finished.
//   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/tracleads_test npm test
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/tracleads_test';
process.env.JWT_ACCESS_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.LOG_LEVEL = 'error';
process.env.RISK_ODD_HOUR_START = '0';
process.env.RISK_ODD_HOUR_END = '0';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const http = require('http');
const { io: connectSocket } = require('socket.io-client');

if (!/test/i.test(process.env.MONGODB_URI)) throw new Error('Refusing to run: MONGODB_URI must contain "test".');

const mongoose = require('../src/config/mongoose');
const { connectDB } = require('../src/config/db');
const app = require('../src/app');
const realtime = require('../src/realtime');
const Workspace = require('../src/models/Workspace');
const User = require('../src/models/User');
const SecurityEvent = require('../src/models/SecurityEvent');
const workspaceService = require('../src/services/workspaceService');
const emailService = require('../src/services/emailService');
const { ROLES } = require('../src/constants/roles');
const bcrypt = require('bcryptjs');

// Test-database compatibility switch. MongoDB stand-ins such as FerretDB lack partial indexes, TTL indexes and
// projections on findOneAnd* commands. With TEST_DB_COMPAT=1 the harness works around those gaps.
// Against a real MongoDB leave it unset so partial/TTL indexes are exercised. (Expiry is also enforced in
// application code, so tests never depend on TTL cleanup.)
if (process.env.TEST_DB_COMPAT) {
  for (const model of Object.values(mongoose.models)) {
    model.schema._indexes = model.schema._indexes.filter(([, o]) => !o.partialFilterExpression && o.expireAfterSeconds === undefined);
  }
  const { Collection } = mongoose.mongo;
  for (const method of ['findOneAndUpdate', 'findOneAndDelete']) {
    const original = Collection.prototype[method];
    Collection.prototype[method] = function (filter, ...args) {
      const options = args[args.length - 1];
      if (options && typeof options === 'object') {
        delete options.projection;
        delete options.fields;
      }
      return original.call(this, filter, ...args);
    };
  }
  // $dateToString is also missing; that single pipeline (the daily lead chart) is stubbed to an empty result.
  const execAggregate = mongoose.Aggregate.prototype.exec;
  mongoose.Aggregate.prototype.exec = function (...args) {
    return JSON.stringify(this.pipeline()).includes('$dateToString') ? Promise.resolve([]) : execAggregate.apply(this, args);
  };
}

let server;
let base;

async function api(method, path, { token, body, headers = {} } = {}) {
  const raw = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(raw !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }), ...headers },
    body: raw,
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, body: data, headers: res.headers };
}

const lastEmailTo = (to) => [...emailService.outbox].reverse().find((m) => m.to === to);
const tokenFrom = (msg) => /token=([\w-]+)/.exec(msg.text)[1];

async function registerOwner(label) {
  const email = `${label}@example.com`;
  const res = await api('POST', '/auth/register', { body: { workspaceName: `${label} Co`, name: `${label} Owner`, email, password: 'correct-horse-battery' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { email, ...res.body.data };
}

before(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  server = http.createServer(app);
  realtime.init(server);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await realtime.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
});

describe('health and errors', () => {
  it('reports healthy', async () => {
    const res = await api('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.database, 'connected');
  });

  it('returns structured errors', async () => {
    assert.equal((await api('GET', '/nope')).body.error.code, 'NOT_FOUND');
    assert.equal((await api('POST', '/auth/register', { body: '{bad' })).body.error.code, 'INVALID_JSON');
    assert.equal((await api('POST', '/auth/register', { body: { email: 'x' } })).body.error.code, 'VALIDATION_ERROR');
    assert.equal((await api('GET', '/leads')).body.error.code, 'UNAUTHENTICATED');
  });
});

describe('auth and sessions', () => {
  let owner;

  it('registers, rejects duplicates, and sends a verification email', async () => {
    owner = await registerOwner('alpha');
    assert.equal(owner.user.role, ROLES.ADMIN);
    assert.equal(owner.workspace.subscriptionStatus, 'trialing');
    const dup = await api('POST', '/auth/register', { body: { workspaceName: 'x co', name: 'Dup', email: owner.email, password: 'correct-horse-battery' } });
    assert.equal(dup.status, 409);

    await new Promise((r) => setTimeout(r, 100));
    const mail = lastEmailTo(owner.email);
    assert.ok(mail, 'verification email captured');
    assert.equal((await api('POST', '/auth/verify-email', { body: { token: tokenFrom(mail) } })).status, 204);
    assert.equal((await api('GET', '/auth/me', { token: owner.accessToken })).body.data.user.emailVerified, true);
    assert.equal((await api('POST', '/auth/verify-email', { body: { token: tokenFrom(mail) } })).status, 400, 'token is single use');
  });

  it('logs in and rejects wrong credentials without revealing which part failed', async () => {
    const ok = await api('POST', '/auth/login', { body: { email: owner.email, password: 'correct-horse-battery' } });
    assert.equal(ok.status, 200);
    const bad = await api('POST', '/auth/login', { body: { email: owner.email, password: 'wrong-password-123' } });
    const unknown = await api('POST', '/auth/login', { body: { email: 'ghost@example.com', password: 'wrong-password-123' } });
    assert.equal(bad.status, 401);
    assert.deepEqual(bad.body.error, unknown.body.error);
  });

  it('rotates refresh tokens and destroys the session when an old one is reused', async () => {
    const login = (await api('POST', '/auth/login', { body: { email: owner.email, password: 'correct-horse-battery' } })).body.data;
    const first = (await api('POST', '/auth/refresh', { body: { refreshToken: login.refreshToken } })).body.data;
    assert.notEqual(first.refreshToken, login.refreshToken);

    const reuse = await api('POST', '/auth/refresh', { body: { refreshToken: login.refreshToken } });
    assert.equal(reuse.body.error.code, 'REFRESH_TOKEN_REUSED');
    assert.equal((await api('POST', '/auth/refresh', { body: { refreshToken: first.refreshToken } })).status, 401, 'session is gone');
    assert.equal((await api('GET', '/auth/me', { token: first.accessToken })).body.error.code, 'SESSION_REVOKED');
  });

  it('logout revokes the access token immediately', async () => {
    const s = (await api('POST', '/auth/login', { body: { email: owner.email, password: 'correct-horse-battery' } })).body.data;
    assert.equal((await api('GET', '/auth/me', { token: s.accessToken })).status, 200);
    assert.equal((await api('POST', '/auth/logout', { token: s.accessToken })).status, 204);
    assert.equal((await api('GET', '/auth/me', { token: s.accessToken })).status, 401);
  });

  it('caps concurrent sessions at five', async () => {
    const user = await registerOwner('capped');
    const sessions = [user];
    for (let i = 0; i < 6; i++) sessions.push((await api('POST', '/auth/login', { body: { email: user.email, password: 'correct-horse-battery' } })).body.data);
    const alive = await Promise.all(sessions.map(async (s) => (await api('GET', '/auth/me', { token: s.accessToken })).status === 200));
    assert.equal(alive.filter(Boolean).length, 5);
    assert.equal(alive[0], false, 'oldest session evicted');
  });

  it('locks the account after repeated failures', async () => {
    const user = await registerOwner('locky');
    for (let i = 0; i < 5; i++) await api('POST', '/auth/login', { body: { email: user.email, password: 'wrong-password-123' } });
    const locked = await api('POST', '/auth/login', { body: { email: user.email, password: 'correct-horse-battery' } });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.error.code, 'ACCOUNT_LOCKED');
  });

  it('resets a password, revoking all sessions', async () => {
    const user = await registerOwner('resetme');
    await api('POST', '/auth/forgot-password', { body: { email: user.email } });
    assert.equal((await api('POST', '/auth/forgot-password', { body: { email: 'nobody@example.com' } })).status, 204, 'no account enumeration');
    const token = tokenFrom(lastEmailTo(user.email) && [...emailService.outbox].reverse().find((m) => m.to === user.email && /reset/i.test(m.subject)));
    assert.equal((await api('POST', '/auth/reset-password', { body: { token, password: 'a-brand-new-password' } })).status, 204);
    assert.equal((await api('GET', '/auth/me', { token: user.accessToken })).status, 401);
    assert.equal((await api('POST', '/auth/login', { body: { email: user.email, password: 'a-brand-new-password' } })).status, 200);
  });

  it('changes a password after verifying the current one', async () => {
    const user = await registerOwner('changer');
    assert.equal((await api('POST', '/auth/change-password', { token: user.accessToken, body: { currentPassword: 'nope-nope-nope', newPassword: 'another-long-password' } })).status, 400);
    assert.equal((await api('POST', '/auth/change-password', { token: user.accessToken, body: { currentPassword: 'correct-horse-battery', newPassword: 'another-long-password' } })).status, 204);
    assert.equal((await api('POST', '/auth/login', { body: { email: user.email, password: 'another-long-password' } })).status, 200);
  });

  it('flags a login from a new device and records it', async () => {
    const user = await registerOwner('risky');
    await api('POST', '/auth/login', { body: { email: user.email, password: 'correct-horse-battery' }, headers: { 'User-Agent': 'BrandNewBrowser/1.0' } });
    const events = await SecurityEvent.find({ type: 'login_flagged', userId: user.user.id });
    assert.ok(events.some((e) => e.metadata.flags.includes('new_device')));
  });
});

describe('RBAC, team and tenant isolation', () => {
  let alpha;
  let beta;
  let viewer;
  let agent;

  before(async () => {
    alpha = await registerOwner('tenant-a');
    beta = await registerOwner('tenant-b');
  });

  async function inviteAndAccept(owner, email, role) {
    const inv = await api('POST', '/team/invites', { token: owner.accessToken, body: { email, role } });
    assert.equal(inv.status, 201, JSON.stringify(inv.body));
    assert.match(inv.body.data.inviteLink, /\/accept-invite\?token=/, 'invite link returned to the inviter');
    const token = tokenFrom(lastEmailTo(email));
    const accepted = await api('POST', '/auth/accept-invite', { body: { token, name: `${role} person`, password: 'invited-user-password' } });
    assert.equal(accepted.status, 201, JSON.stringify(accepted.body));
    return accepted.body.data;
  }

  it('refuses a second lead or contact with the same email, but allows editing a record in place', async () => {
    const tok = alpha.accessToken;
    const first = await api('POST', '/leads', { token: tok, body: { name: 'Dup One', email: 'Dup@Example.com' } });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const second = await api('POST', '/leads', { token: tok, body: { name: 'Dup Two', email: 'dup@example.com' } });
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'DUPLICATE_EMAIL');
    assert.equal(second.body.error.details[0].field, 'email');
    const other = await api('POST', '/leads', { token: tok, body: { name: 'Other', email: 'other@example.com' } });
    assert.equal((await api('PATCH', `/leads/${other.body.data.id}`, { token: tok, body: { email: 'dup@example.com' } })).status, 409, 'cannot edit into a duplicate');
    assert.equal((await api('PATCH', `/leads/${first.body.data.id}`, { token: tok, body: { email: 'dup@example.com', notes: 'same email, own record' } })).status, 200);
    assert.equal((await api('POST', '/leads', { token: beta.accessToken, body: { name: 'Other tenant', email: 'dup@example.com' } })).status, 201, 'another workspace is unaffected');

    assert.equal((await api('POST', '/contacts', { token: tok, body: { name: 'C One', email: 'c@example.com' } })).status, 201);
    assert.equal((await api('POST', '/contacts', { token: tok, body: { name: 'C Two', email: 'c@example.com' } })).status, 409);
  });

  it('hands out copyable verification and invitation links when no email provider is set', async () => {
    const fresh = await registerOwner('links-owner');
    const resend = await api('POST', '/auth/resend-verification', { token: fresh.accessToken });
    assert.equal(resend.status, 200, JSON.stringify(resend.body));
    const link = resend.body.data.verificationLink;
    assert.match(link, /\/verify-email\?token=/);
    const token = /token=([\w-]+)/.exec(link)[1];
    assert.equal((await api('POST', '/auth/verify-email', { body: { token } })).status, 204);
    assert.equal((await api('GET', '/auth/me', { token: fresh.accessToken })).body.data.user.emailVerified, true);
    assert.equal((await api('POST', '/auth/resend-verification', { token: fresh.accessToken })).body.data.verificationLink, null, 'nothing to send once verified');

    const email = 'copy-link@links.com';
    const inv = await api('POST', '/team/invites', { token: fresh.accessToken, body: { email, role: 'viewer' } });
    assert.equal(inv.status, 201);
    const pending = (await api('GET', '/team/invites', { token: fresh.accessToken })).body.data[0];
    const again = await api('POST', `/team/invites/${pending.id}/link`, { token: fresh.accessToken });
    assert.equal(again.status, 200, JSON.stringify(again.body));
    const newToken = /token=([\w-]+)/.exec(again.body.data.inviteLink)[1];
    const oldToken = /token=([\w-]+)/.exec(inv.body.data.inviteLink)[1];
    assert.equal((await api('POST', '/auth/accept-invite', { body: { token: oldToken, name: 'Old Link', password: 'invited-user-password' } })).status, 400, 'earlier link is replaced');
    assert.equal((await api('POST', '/auth/accept-invite', { body: { token: newToken, name: 'New Link', password: 'invited-user-password' } })).status, 201);
  });

  it('invites members into the right workspace and role', async () => {
    viewer = await inviteAndAccept(alpha, 'viewer@tenant-a.com', 'viewer');
    agent = await inviteAndAccept(alpha, 'agent@tenant-a.com', 'sales_agent');
    assert.equal(viewer.user.workspaceId, alpha.user.workspaceId);
    assert.equal(viewer.user.role, 'viewer');
    assert.equal((await api('POST', '/team/invites', { token: alpha.accessToken, body: { email: 'viewer@tenant-a.com', role: 'viewer' } })).status, 409);
    assert.equal((await api('POST', '/team/invites', { token: alpha.accessToken, body: { email: 'x@y.com', role: 'super_admin' } })).status, 400, 'super_admin cannot be granted');
  });

  it('enforces role permissions', async () => {
    assert.equal((await api('POST', '/leads', { token: viewer.accessToken, body: { name: 'Nope' } })).status, 403);
    assert.equal((await api('GET', '/leads', { token: viewer.accessToken })).status, 200);
    assert.equal((await api('POST', '/leads', { token: agent.accessToken, body: { name: 'Allowed' } })).status, 201);
    assert.equal((await api('GET', '/reports/summary', { token: agent.accessToken })).status, 403);
    assert.equal((await api('GET', '/team', { token: agent.accessToken })).status, 403);
    assert.equal((await api('GET', '/settings', { token: agent.accessToken })).status, 403);
    assert.equal((await api('GET', '/admin/security-events', { token: alpha.accessToken })).status, 403);
  });

  it('keeps tenants isolated', async () => {
    const lead = (await api('POST', '/leads', { token: alpha.accessToken, body: { name: 'Secret Lead', email: 'secret@x.com' } })).body.data;
    assert.equal((await api('GET', `/leads/${lead.id}`, { token: beta.accessToken })).status, 404);
    assert.equal((await api('PATCH', `/leads/${lead.id}`, { token: beta.accessToken, body: { name: 'Hacked' } })).status, 404);
    assert.equal((await api('DELETE', `/leads/${lead.id}`, { token: beta.accessToken })).status, 404);
    assert.equal((await api('GET', '/leads', { token: beta.accessToken })).body.meta.total, 0);

    const stolenRef = await api('POST', '/leads', { token: beta.accessToken, body: { name: 'Ref', assignedTo: alpha.user.id } });
    assert.equal(stolenRef.body.error.code, 'INVALID_REFERENCE');

    const smuggled = await api('POST', '/leads', { token: beta.accessToken, body: { name: 'Smuggle', workspaceId: alpha.user.workspaceId } });
    assert.equal(smuggled.body.data.name, 'Smuggle');
    assert.equal((await api('GET', '/leads', { token: alpha.accessToken, headers: {} })).body.data.some((l) => l.name === 'Smuggle'), false, 'body workspaceId is ignored');

    const moved = await api('PATCH', `/leads/${smuggled.body.data.id}`, { token: beta.accessToken, body: { workspaceId: alpha.user.workspaceId, notes: 'x' } });
    assert.equal(moved.status, 200);
    assert.equal((await api('GET', '/leads', { token: alpha.accessToken })).body.data.some((l) => l.name === 'Smuggle'), false, 'workspaceId cannot be changed by update');
  });

  it('applies role changes instantly by revoking the member sessions', async () => {
    assert.equal((await api('GET', '/leads', { token: agent.accessToken })).status, 200);
    const res = await api('PATCH', `/team/members/${agent.user.id}`, { token: alpha.accessToken, body: { role: 'viewer' } });
    assert.equal(res.status, 200);
    assert.equal((await api('GET', '/leads', { token: agent.accessToken })).status, 401);
    const relogin = (await api('POST', '/auth/login', { body: { email: 'agent@tenant-a.com', password: 'invited-user-password' } })).body.data;
    assert.equal(relogin.user.role, 'viewer');
  });

  it('protects the owner and self from modification', async () => {
    assert.equal((await api('PATCH', `/team/members/${alpha.user.id}`, { token: alpha.accessToken, body: { role: 'viewer' } })).status, 400);
    const manager = await inviteAndAccept(alpha, 'mgr@tenant-a.com', 'admin');
    assert.equal((await api('PATCH', `/team/members/${alpha.user.id}`, { token: manager.accessToken, body: { status: 'disabled' } })).status, 403, 'workspace owner is protected');
  });

  it('records sensitive actions in the audit log', async () => {
    const logs = await api('GET', '/audit-logs', { token: alpha.accessToken });
    assert.equal(logs.status, 200);
    const actions = logs.body.data.map((l) => l.action);
    assert.ok(actions.includes('team.invited') && actions.includes('team.member_updated'));
  });
});

describe('CRM resources', () => {
  let owner;
  before(async () => {
    owner = await registerOwner('crm');
  });
  const t = () => owner.accessToken;

  it('supports lead CRUD, search, filter, sort and pagination', async () => {
    for (const [name, status] of [['Ada Lovelace', 'new'], ['Alan Turing', 'qualified'], ['Grace Hopper', 'new']]) {
      assert.equal((await api('POST', '/leads', { token: t(), body: { name, status, email: `${name.split(' ')[0].toLowerCase()}@x.com`, value: 100 } })).status, 201);
    }
    const all = await api('GET', '/leads?limit=2&page=1&sort=name', { token: t() });
    assert.equal(all.body.meta.total, 3);
    assert.equal(all.body.data.length, 2);
    assert.equal(all.body.data[0].name, 'Ada Lovelace');
    assert.ok(all.body.data[0].id && !all.body.data[0]._id, 'ids are exposed as "id"');
    assert.equal((await api('GET', '/leads?status=qualified', { token: t() })).body.meta.total, 1);
    assert.equal((await api('GET', '/leads?q=hop', { token: t() })).body.data[0].name, 'Grace Hopper');
    assert.equal((await api('GET', '/leads?q=.*', { token: t() })).body.meta.total, 0, 'search input is escaped, not a regex');
    assert.equal((await api('GET', '/leads?assignedTo=me', { token: t() })).body.meta.total, 3, 'new leads default to their creator');
    assert.equal((await api('GET', '/leads/not-an-id', { token: t() })).body.error.code, 'INVALID_ID');
  });

  it('converts a lead into a contact and a deal', async () => {
    const lead = (await api('POST', '/leads', { token: t(), body: { name: 'Convert Me', email: 'c@x.com', value: 500 } })).body.data;
    const res = await api('POST', `/leads/${lead.id}/convert`, { token: t(), body: { deal: { title: 'First deal' } } });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.lead.status, 'converted');
    assert.equal(res.body.data.deal.value, 500);
    assert.equal(res.body.data.deal.contactId, res.body.data.contact.id);
    assert.equal((await api('POST', `/leads/${lead.id}/convert`, { token: t(), body: {} })).status, 409);
  });

  it('manages companies, contacts and deal stages with closedAt tracking', async () => {
    const company = (await api('POST', '/companies', { token: t(), body: { name: 'Acme Ltd' } })).body.data;
    const contact = (await api('POST', '/contacts', { token: t(), body: { name: 'Wile E', companyId: company.id } })).body.data;
    assert.equal(contact.companyId, company.id);
    const deal = (await api('POST', '/deals', { token: t(), body: { title: 'Big one', value: 1000, contactId: contact.id, companyId: company.id } })).body.data;
    assert.equal(deal.stage, 'new');
    assert.equal(deal.closedAt, null);
    const won = (await api('PATCH', `/deals/${deal.id}`, { token: t(), body: { stage: 'won' } })).body.data;
    assert.ok(won.closedAt);
    const sameStage = (await api('PATCH', `/deals/${deal.id}`, { token: t(), body: { stage: 'won', value: 1200 } })).body.data;
    assert.equal(sameStage.closedAt, won.closedAt, 'closedAt is not bumped by unrelated edits');
    assert.equal((await api('POST', '/deals', { token: t(), body: { title: 'Bad ref', contactId: '0'.repeat(24) } })).status, 400);
    assert.equal((await api('DELETE', `/companies/${company.id}`, { token: t() })).status, 204);
  });

  it('manages tasks and serves the calendar', async () => {
    const soon = new Date(Date.now() + 2 * 86400000).toISOString();
    const task = (await api('POST', '/tasks', { token: t(), body: { title: 'Call client', type: 'call', dueAt: soon } })).body.data;
    await api('POST', '/tasks', { token: t(), body: { title: 'Overdue', dueAt: new Date(Date.now() - 86400000).toISOString() } });
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 7 * 86400000).toISOString();
    const cal = await api('GET', `/calendar?from=${from}&to=${to}`, { token: t() });
    assert.deepEqual(cal.body.data.map((x) => x.title), ['Call client']);
    assert.equal((await api('GET', '/calendar', { token: t() })).status, 400);
    const done = (await api('PATCH', `/tasks/${task.id}`, { token: t(), body: { status: 'completed' } })).body.data;
    assert.ok(done.completedAt);
    assert.equal(done.priority, 'normal');
    assert.equal(done.status, 'completed');
  });

  it('produces dashboard reports and a CSV export', async () => {
    const res = await api('GET', '/reports/summary', { token: t() });
    assert.equal(res.status, 200);
    const d = res.body.data;
    assert.equal(d.leads.byStatus.new, 2);
    assert.equal(d.leads.byStatus.converted, 1);
    assert.equal(d.deals.won.count, 1);
    // FerretDB zeroes every $sum after the first in a $group, so money totals are only checked on real MongoDB.
    if (!process.env.TEST_DB_COMPAT) assert.equal(d.deals.won.value, 1200);
    assert.equal(d.tasks.overdue, 1);
    assert.ok(Array.isArray(d.leads.byDay));
    if (!process.env.TEST_DB_COMPAT) assert.ok(d.leads.byDay.length >= 1, 'daily lead counts');
    assert.equal((await api('GET', '/reports/summary?from=garbage', { token: t() })).status, 400);

    await api('POST', '/leads', { token: t(), body: { name: '=HYPERLINK("http://evil")', email: 'inj@x.com' } });
    const csv = await api('GET', '/reports/export/leads', { token: t() });
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(csv.body, /^name,email,/);
    assert.match(csv.body, /'=HYPERLINK/, 'formula injection is neutralised');
    assert.equal((await api('GET', '/reports/export/users', { token: t() })).status, 404);
  });
});

describe('public ingest', () => {
  let owner;
  let creds;
  const sign = (secret, bodyText, ts = Math.floor(Date.now() / 1000)) => ({
    'x-tracleads-key': creds.apiKey,
    'x-tracleads-timestamp': String(ts),
    'x-tracleads-signature': crypto.createHmac('sha256', secret).update(`${ts}.${bodyText}`).digest('hex'),
  });

  before(async () => {
    owner = await registerOwner('ingest');
    creds = (await api('POST', '/settings/ingest/regenerate', { token: owner.accessToken })).body.data;
  });

  it('never exposes the secret after creation', async () => {
    assert.match(creds.secret, /^tls_/);
    const settings = (await api('GET', '/settings', { token: owner.accessToken })).body.data;
    assert.equal(settings.ingest.apiKey, creds.apiKey);
    assert.ok(!JSON.stringify(settings).includes(creds.secret));
    const stored = await Workspace.findById(owner.workspace.id).select('+ingest.secretEnc');
    assert.ok(!stored.ingest.secretEnc.includes(creds.secret), 'secret is encrypted at rest');
  });

  it('accepts a correctly signed lead', async () => {
    const body = JSON.stringify({ name: 'Web Visitor', email: 'visitor@example.com', message: 'Hello' });
    const res = await api('POST', '/ingest/leads', { body, headers: sign(creds.secret, body) });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const leads = (await api('GET', '/leads?source=website', { token: owner.accessToken })).body;
    assert.equal(leads.data[0].notes, 'Hello');
  });

  it('rejects bad signatures, tampered bodies, stale timestamps and unknown keys, and logs them', async () => {
    const body = JSON.stringify({ name: 'X', email: 'x@example.com' });
    assert.equal((await api('POST', '/ingest/leads', { body, headers: sign('tls_wrong', body) })).status, 401);
    assert.equal((await api('POST', '/ingest/leads', { body: JSON.stringify({ name: 'Tampered', email: 'x@example.com' }), headers: sign(creds.secret, body) })).status, 401);
    assert.equal((await api('POST', '/ingest/leads', { body, headers: sign(creds.secret, body, Math.floor(Date.now() / 1000) - 3600) })).status, 401);
    const unknown = { ...sign(creds.secret, body), 'x-tracleads-key': 'tlk_doesnotexistdoesnotexist' };
    assert.equal((await api('POST', '/ingest/leads', { body, headers: unknown })).status, 401);
    const logged = await SecurityEvent.find({ type: 'ingest_invalid_signature' });
    assert.ok(logged.length >= 4);
    assert.ok(logged.every((e) => !JSON.stringify(e.metadata).includes('doesnotexistdoesnotexist')), 'full keys are never logged');
  });

  it('validates payloads', async () => {
    const body = JSON.stringify({ name: 'No contact info' });
    assert.equal((await api('POST', '/ingest/leads', { body, headers: sign(creds.secret, body) })).status, 400);
  });

  it('serves the embeddable snippet cross-origin', async () => {
    const res = await api('GET', '/ingest/snippet.js');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /javascript/);
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'cross-origin');
    assert.match(res.body, /data-tracleads/);
  });

  it('accepts browser form posts only from allowed origins, and drops honeypot hits', async () => {
    const post = (origin, body) => api('POST', '/ingest/form', { body, headers: { Origin: origin, 'x-tracleads-key': creds.apiKey } });
    assert.equal((await post('https://client.example', { name: 'A', email: 'a@x.com' })).status, 403, 'no origins allowed yet');

    await api('PATCH', '/settings', { token: owner.accessToken, body: { allowedOrigins: ['https://client.example/some/path'] } });
    assert.equal((await post('https://client.example', { name: 'B', email: 'b@x.com' })).status, 201);
    assert.equal((await post('https://evil.example', { name: 'C', email: 'c@x.com' })).status, 403);
    const before = (await api('GET', '/leads', { token: owner.accessToken })).body.meta.total;
    assert.equal((await post('https://client.example', { name: 'Bot', email: 'bot@x.com', _hp: 'gotcha' })).status, 201);
    assert.equal((await api('GET', '/leads', { token: owner.accessToken })).body.meta.total, before, 'honeypot submissions are not stored');
    const preflight = await fetch(`${base}/api/ingest/form`, { method: 'OPTIONS', headers: { Origin: 'https://client.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
    assert.equal(preflight.status, 204);
  });

  it('revokes credentials', async () => {
    assert.equal((await api('DELETE', '/settings/ingest', { token: owner.accessToken })).status, 204);
    const body = JSON.stringify({ name: 'Late', email: 'late@example.com' });
    assert.equal((await api('POST', '/ingest/leads', { body, headers: sign(creds.secret, body) })).status, 401);
  });
});

describe('platform sync (Shopify)', () => {
  let owner;
  let integration;
  const secret = 'shpss_test_secret_value';
  const post = (topic, payload, signWith = secret) => {
    const body = JSON.stringify(payload);
    return api('POST', new URL(integration.webhookUrl).pathname.replace(/^\/api/, ''), {
      body,
      headers: { 'x-shopify-topic': topic, 'x-shopify-hmac-sha256': crypto.createHmac('sha256', signWith).update(body).digest('base64') },
    });
  };

  before(async () => {
    owner = await registerOwner('shop');
    integration = (await api('POST', '/integrations', { token: owner.accessToken, body: { platform: 'shopify', label: 'Main shop', secret } })).body.data;
  });

  it('creates an integration with a webhook URL and no secret in responses', async () => {
    assert.match(integration.webhookUrl, /\/api\/webhooks\/shopify\/[a-f0-9]{24}$/);
    assert.ok(!JSON.stringify((await api('GET', '/integrations', { token: owner.accessToken })).body).includes(secret));
    assert.equal((await api('POST', '/integrations', { token: owner.accessToken, body: { platform: 'unknown', secret: 'whatever-secret' } })).status, 400);
  });

  it('syncs customers and paid orders idempotently', async () => {
    const customer = { id: 9001, first_name: 'Ngozi', last_name: 'Eze', email: 'ngozi@example.com', phone: '+2348000000000' };
    assert.equal((await post('customers/create', customer)).status, 200);
    assert.equal((await post('customers/create', customer)).status, 200, 'duplicate delivery is harmless');
    assert.equal((await post('customers/update', { ...customer, first_name: 'Ngozi-Updated' })).status, 200);

    const order = { id: 555, order_number: 1042, total_price: '25000.00', currency: 'NGN', customer };
    assert.equal((await post('orders/paid', order)).status, 200);
    assert.equal((await post('orders/paid', order)).status, 200);

    const contacts = (await api('GET', '/contacts?source=shopify', { token: owner.accessToken })).body;
    assert.equal(contacts.meta.total, 1);
    assert.equal(contacts.data[0].name, 'Ngozi-Updated Eze');
    const deals = (await api('GET', '/deals?stage=won', { token: owner.accessToken })).body;
    assert.equal(deals.meta.total, 1);
    assert.equal(deals.data[0].value, 25000);
    assert.equal(deals.data[0].contactId, contacts.data[0].id);
    assert.ok(deals.data[0].closedAt);
    assert.equal((await post('app/uninstalled', {})).status, 200, 'unknown topics are acknowledged');
  });

  it('rejects bad signatures and logs them', async () => {
    assert.equal((await post('customers/create', { id: 1 }, 'wrong-secret')).status, 401);
    assert.ok(await SecurityEvent.exists({ type: 'webhook_invalid_signature' }));
    const missing = await api('POST', `/webhooks/shopify/${'0'.repeat(24)}`, { body: {} });
    assert.equal(missing.status, 404);
  });

  it('keeps synced data inside the integration workspace', async () => {
    const other = await registerOwner('shop-other');
    assert.equal((await api('GET', '/contacts', { token: other.accessToken })).body.meta.total, 0);
  });
});

describe('subscription gate', () => {
  it('turns an expired trial read-only and recovers when reactivated', async () => {
    const owner = await registerOwner('trial');
    assert.equal((await api('POST', '/leads', { token: owner.accessToken, body: { name: 'Before' } })).status, 201);

    await Workspace.updateOne({ _id: owner.workspace.id }, { $set: { trialEndsAt: new Date(Date.now() - 1000) } });
    workspaceService.invalidate(owner.workspace.id);
    const blocked = await api('POST', '/leads', { token: owner.accessToken, body: { name: 'After' } });
    assert.equal(blocked.status, 402);
    assert.equal(blocked.body.error.code, 'SUBSCRIPTION_REQUIRED');
    assert.equal((await api('GET', '/leads', { token: owner.accessToken })).status, 200, 'reads still work');
    const body = JSON.stringify({ name: 'Web', email: 'w@x.com' });
    assert.equal((await api('GET', '/auth/me', { token: owner.accessToken })).status, 200);
    void body;
  });
});

describe('Super Admin API', () => {
  let admin;
  let tenant;

  before(async () => {
    const workspace = await Workspace.create({ name: 'Platform', ownerId: new mongoose.Types.ObjectId(), subscriptionStatus: 'active', trialEndsAt: new Date() });
    await User.create({ workspaceId: workspace._id, name: 'Root', email: 'root@example.com', passwordHash: await bcrypt.hash('super-admin-password', 4), role: ROLES.SUPER_ADMIN, emailVerified: true });
    admin = (await api('POST', '/auth/login', { body: { email: 'root@example.com', password: 'super-admin-password' } })).body.data;
    tenant = await registerOwner('suspendable');
  });

  it('serves the security feed and 24h summary', async () => {
    const feed = await api('GET', '/admin/security-events?type=login_failed', { token: admin.accessToken });
    assert.equal(feed.status, 200);
    assert.ok(feed.body.meta.total > 0);
    const summary = (await api('GET', '/admin/security-summary', { token: admin.accessToken })).body.data;
    assert.ok(summary.byType.login_failed > 0);
    assert.ok(summary.byType.ingest_invalid_signature > 0);
    assert.ok(summary.bySeverity.warning > 0);
    assert.ok(Array.isArray(summary.topIps));
  });

  it('lists workspaces and suspends one, revoking its sessions', async () => {
    const list = await api('GET', '/admin/workspaces', { token: admin.accessToken });
    assert.ok(list.body.meta.total >= 2);
    const res = await api('PATCH', `/admin/workspaces/${tenant.workspace.id}`, { token: admin.accessToken, body: { status: 'suspended' } });
    assert.equal(res.status, 200);
    assert.equal((await api('GET', '/leads', { token: tenant.accessToken })).status, 401, 'sessions revoked');
    assert.equal((await api('POST', '/auth/login', { body: { email: tenant.email, password: 'correct-horse-battery' } })).status, 403);

    await api('PATCH', `/admin/workspaces/${tenant.workspace.id}`, { token: admin.accessToken, body: { status: 'active' } });
    assert.equal((await api('POST', '/auth/login', { body: { email: tenant.email, password: 'correct-horse-battery' } })).status, 200);
  });
});

describe('real-time', () => {
  it('delivers events only to sockets in the same workspace, and drops revoked sessions', async () => {
    const a = await registerOwner('rt-a');
    const b = await registerOwner('rt-b');
    const connect = (token) => connectSocket(base, { auth: { token }, transports: ['websocket'], reconnection: false });

    const bad = connect('garbage');
    await new Promise((resolve) => bad.on('connect_error', (e) => { assert.equal(e.message, 'UNAUTHENTICATED'); resolve(); }));

    const sockA = connect(a.accessToken);
    const sockB = connect(b.accessToken);
    await Promise.all([new Promise((r) => sockA.on('connect', r)), new Promise((r) => sockB.on('connect', r))]);

    let leakedToB = false;
    sockB.on('lead.created', () => { leakedToB = true; });
    const received = new Promise((resolve) => sockA.on('lead.created', resolve));
    await api('POST', '/leads', { token: a.accessToken, body: { name: 'Live lead' } });
    const event = await received;
    assert.equal(event.name, 'Live lead');
    assert.ok(event.id);
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(leakedToB, false, 'no cross-tenant delivery');

    const closed = new Promise((resolve) => sockA.on('disconnect', resolve));
    await api('POST', '/auth/logout', { token: a.accessToken });
    await closed;
    sockB.close();
  });
});

describe('Sprint 7: tasks, activity and calendar', () => {
  let owner;
  let other;
  let deal;
  before(async () => {
    owner = await registerOwner('s7-owner');
    other = await registerOwner('s7-other');
    deal = (await api('POST', '/deals', { token: owner.accessToken, body: { title: 'Big deal', value: 500 } })).body.data;
  });
  const t = () => owner.accessToken;

  it('supports priority, statuses, optional due time and audit fields', async () => {
    const res = await api('POST', '/tasks', { token: t(), body: { title: 'Prepare quote', priority: 'high', description: 'Include VAT', dueAt: '2026-12-30', relatedTo: { kind: 'deal', id: deal.id } } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const task = res.body.data;
    assert.equal(task.status, 'todo');
    assert.equal(task.priority, 'high');
    assert.equal(task.hasDueTime, false);
    assert.equal(task.createdBy, owner.user.id);

    const progress = await api('PATCH', `/tasks/${task.id}`, { token: t(), body: { status: 'in_progress' } });
    assert.equal(progress.body.data.status, 'in_progress');
    assert.equal(progress.body.data.completedAt, null);
    assert.equal((await api('PATCH', `/tasks/${task.id}`, { token: t(), body: { status: 'open' } })).status, 400, 'legacy status is gone');
    assert.equal((await api('POST', '/tasks', { token: t(), body: { title: 'x', hasDueTime: true } })).status, 400, 'a due time needs a date');

    const unlinked = await api('PATCH', `/tasks/${task.id}`, { token: t(), body: { relatedTo: null } });
    assert.equal(unlinked.status, 200, JSON.stringify(unlinked.body));
    assert.ok(!unlinked.body.data.relatedTo?.id, 'link removed');
    assert.equal((await api('GET', '/tasks?priority=high', { token: t() })).body.meta.total, 1);
    assert.equal((await api('GET', '/tasks?status=todo,in_progress', { token: t() })).body.meta.total, 1, 'comma-separated status list');
    assert.equal((await api('GET', '/tasks?status=completed,cancelled', { token: t() })).body.meta.total, 0);
    assert.equal((await api('GET', `/tasks?relatedTo.id=${deal.id}`, { token: t() })).body.meta.total, 0, 'the task was unlinked above');
  });

  it('rejects a task linked to a record from another workspace', async () => {
    const foreign = (await api('POST', '/deals', { token: other.accessToken, body: { title: 'Foreign' } })).body.data;
    const res = await api('POST', '/tasks', { token: t(), body: { title: 'Sneaky', relatedTo: { kind: 'deal', id: foreign.id } } });
    assert.equal(res.status, 400);
  });

  it('records deal audit fields', async () => {
    assert.equal(deal.createdBy, owner.user.id);
    const won = (await api('PATCH', `/deals/${deal.id}`, { token: t(), body: { stage: 'won' } })).body.data;
    assert.equal(won.closedBy, owner.user.id);
    assert.equal(won.updatedBy, owner.user.id);
    const reopened = (await api('PATCH', `/deals/${deal.id}`, { token: t(), body: { stage: 'negotiation' } })).body.data;
    assert.equal(reopened.closedBy, null);
  });

  it('keeps a timeline of manual and system activity per record', async () => {
    const note = await api('POST', '/activities', { token: t(), body: { type: 'note', summary: 'Spoke to buyer', body: 'Wants a discount', relatedTo: { kind: 'deal', id: deal.id } } });
    assert.equal(note.status, 201, JSON.stringify(note.body));
    assert.equal(note.body.data.actorId, owner.user.id);

    const timeline = await api('GET', `/activities?relatedKind=deal&relatedId=${deal.id}`, { token: t() });
    const events = timeline.body.data.map((a) => a.event || a.type);
    assert.ok(events.includes('deal.created'), 'created is recorded');
    assert.ok(events.includes('deal.stage_changed'), 'stage changes are recorded');
    assert.ok(events.includes('note'));
    assert.equal(timeline.body.data[0].type, 'system', 'newest first');

    assert.equal((await api('GET', '/activities?relatedKind=deal', { token: t() })).status, 400);
    assert.equal((await api('POST', '/activities', { token: t(), body: { type: 'system', summary: 'fake', relatedTo: { kind: 'deal', id: deal.id } } })).status, 400, 'clients cannot write system entries');
    assert.equal((await api('POST', '/activities', { token: t(), body: { type: 'note', summary: 'x', relatedTo: { kind: 'deal', id: '0'.repeat(24) } } })).status, 400);

    const system = timeline.body.data.find((a) => a.type === 'system');
    assert.equal((await api('PATCH', `/activities/${system.id}`, { token: t(), body: { summary: 'edited' } })).status, 403);
    assert.equal((await api('PATCH', `/activities/${note.body.data.id}`, { token: t(), body: { summary: 'Edited note' } })).body.data.summary, 'Edited note');
    assert.equal((await api('DELETE', `/activities/${note.body.data.id}`, { token: t() })).status, 204);

    const wide = await api('GET', '/activities?limit=5', { token: t() });
    assert.equal(wide.status, 200);
    assert.equal((await api('GET', `/activities?relatedKind=deal&relatedId=${deal.id}`, { token: other.accessToken })).body.data.length, 0, 'tenant isolation');
  });

  it('shows scheduled follow-ups and tasks on the calendar', async () => {
    const at = new Date(Date.now() + 3 * 86400000).toISOString();
    await api('POST', '/activities', { token: t(), body: { type: 'follow_up', summary: 'Call back', scheduledAt: at, relatedTo: { kind: 'deal', id: deal.id } } });
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 7 * 86400000).toISOString();
    const cal = (await api('GET', `/calendar?from=${from}&to=${to}`, { token: t() })).body.data;
    const entry = cal.find((e) => e.source === 'activity');
    assert.equal(entry.title, 'Call back');
    assert.equal(entry.relatedTo.kind, 'deal');
  });

  it('lets a viewer read the timeline but not write to it', async () => {
    const email = 'viewer@s7-owner.com';
    await api('POST', '/team/invites', { token: t(), body: { email, role: 'viewer' } });
    const viewer = (await api('POST', '/auth/accept-invite', { body: { token: tokenFrom(lastEmailTo(email)), name: 'Viewer', password: 'invited-user-password' } })).body.data;
    assert.equal((await api('GET', '/activities', { token: viewer.accessToken })).status, 200);
    assert.equal((await api('POST', '/activities', { token: viewer.accessToken, body: { type: 'note', summary: 'x', relatedTo: { kind: 'deal', id: deal.id } } })).status, 403);
  });
});

describe('Sprint 8: notifications, dashboard and real-time', () => {
  const taskReminders = require('../src/services/taskReminderService');
  let owner;
  let agent;
  const o = () => owner.accessToken;
  const a = () => agent.accessToken;

  before(async () => {
    owner = await registerOwner('s8-owner');
    const email = 'agent@s8-owner.com';
    await api('POST', '/team/invites', { token: o(), body: { email, role: 'sales_agent' } });
    agent = (await api('POST', '/auth/accept-invite', { body: { token: tokenFrom(lastEmailTo(email)), name: 'Agent', password: 'invited-user-password' } })).body.data;
  });

  it('tells the owner when an invitation is accepted', async () => {
    const list = await api('GET', '/notifications', { token: o() });
    assert.ok(list.body.data.some((n) => n.type === 'invite.accepted'));
  });

  it('notifies on assignment, never about your own actions, and tracks unread accurately', async () => {
    const before = (await api('GET', '/notifications/unread-count', { token: a() })).body.data.unread;
    const deal = (await api('POST', '/deals', { token: o(), body: { title: 'Agent deal', value: 100, assignedTo: agent.user.id } })).body.data;
    await api('POST', '/leads', { token: o(), body: { name: 'Mine' } }); // assigned to the creator: no notification
    const mineBefore = (await api('GET', '/notifications', { token: o() })).body.meta.total;

    const list = await api('GET', '/notifications', { token: a() });
    assert.equal(list.body.meta.unread, before + 1);
    const n = list.body.data[0];
    assert.equal(n.type, 'deal.assigned');
    assert.equal(n.entity.id, deal.id);
    assert.equal(n.readAt, null);

    const read = await api('POST', `/notifications/${n.id}/read`, { token: a() });
    assert.ok(read.body.data.readAt);
    assert.equal((await api('GET', '/notifications/unread-count', { token: a() })).body.data.unread, before);
    assert.equal((await api('POST', `/notifications/${n.id}/read`, { token: o() })).status, 404, 'cannot touch another user notification');
    assert.equal((await api('GET', '/notifications', { token: o() })).body.meta.total, mineBefore);

    // stage changes reach the deal owner
    await api('PATCH', `/deals/${deal.id}`, { token: o(), body: { stage: 'won' } });
    const after = await api('GET', '/notifications?unread=true', { token: a() });
    assert.equal(after.body.data[0].type, 'deal.won');

    const all = await api('POST', '/notifications/read-all', { token: a() });
    assert.equal(all.status, 200);
    assert.equal((await api('GET', '/notifications/unread-count', { token: a() })).body.data.unread, 0);
  });

  it('notifies the task creator when the assignee changes its status', async () => {
    const task = (await api('POST', '/tasks', { token: o(), body: { title: 'Send contract', assignedTo: agent.user.id } })).body.data;
    await api('PATCH', `/tasks/${task.id}`, { token: a(), body: { status: 'completed' } });
    const list = (await api('GET', '/notifications', { token: o() })).body.data;
    assert.ok(list.some((n) => n.type === 'task.status_changed' && n.entity.id === task.id));
  });

  it('enforces notification preferences', async () => {
    assert.equal((await api('PATCH', '/notifications/preferences', { token: a(), body: {} })).status, 400);
    const prefs = await api('PATCH', '/notifications/preferences', { token: a(), body: { assignment: false } });
    assert.equal(prefs.body.data.assignment, false);
    assert.equal(prefs.body.data.task, true);
    const before = (await api('GET', '/notifications', { token: a() })).body.meta.total;
    await api('POST', '/leads', { token: o(), body: { name: 'Silent', assignedTo: agent.user.id } });
    assert.equal((await api('GET', '/notifications', { token: a() })).body.meta.total, before, 'switched-off category is not delivered');
    await api('PATCH', '/notifications/preferences', { token: a(), body: { assignment: true } });
  });

  it('sends due-soon and overdue reminders once per due date', async () => {
    const soon = new Date(Date.now() + 2 * 3600000).toISOString();
    const late = new Date(Date.now() - 2 * 3600000).toISOString();
    const t1 = (await api('POST', '/tasks', { token: o(), body: { title: 'Soon task', assignedTo: agent.user.id, dueAt: soon, hasDueTime: true } })).body.data;
    const t2 = (await api('POST', '/tasks', { token: o(), body: { title: 'Late task', assignedTo: agent.user.id, dueAt: late, hasDueTime: true } })).body.data;
    await taskReminders.scan();
    await taskReminders.scan();
    const list = (await api('GET', '/notifications?limit=100', { token: a() })).body.data;
    assert.equal(list.filter((n) => n.type === 'task.due_soon' && n.entity.id === t1.id).length, 1);
    assert.equal(list.filter((n) => n.type === 'task.overdue' && n.entity.id === t2.id).length, 1);

    // A date-only task due earlier today is not overdue until that day has ended.
    const dateOnly = new Date().toISOString().slice(0, 10);
    const t3 = (await api('POST', '/tasks', { token: o(), body: { title: 'Today task', assignedTo: agent.user.id, dueAt: dateOnly } })).body.data;
    await taskReminders.scan();
    const again = (await api('GET', '/notifications?limit=100', { token: a() })).body.data;
    assert.equal(again.filter((n) => n.type === 'task.overdue' && n.entity.id === t3.id).length, 0);
  });

  it('builds a role-scoped dashboard', async () => {
    const mgr = await api('GET', '/dashboard', { token: o() });
    assert.equal(mgr.status, 200, JSON.stringify(mgr.body));
    const d = mgr.body.data;
    assert.equal(d.scope, 'workspace');
    assert.deepEqual(mgr.body.meta.errors, []);
    assert.equal(d.pipeline.length, 6);
    assert.ok(d.kpis.openLeads >= 2);
    assert.ok(d.kpis.tasksOverdue >= 1);
    assert.ok(d.generatedAt && d.period.days === 30);
    assert.ok(d.activity.length > 0);

    const mine = await api('GET', '/dashboard', { token: a() });
    assert.equal(mine.status, 200);
    assert.equal(mine.body.data.scope, 'mine');
    assert.ok(mine.body.data.kpis.openLeads < d.kpis.openLeads, 'an agent only counts their own leads');
    assert.ok(mine.body.data.tasks.every((x) => String(x.assignedTo) === agent.user.id));
    assert.equal(mine.body.data.kpis.dealsWon.count, 1);
    if (!process.env.TEST_DB_COMPAT) assert.equal(mine.body.data.kpis.dealsWon.value.NGN, 100);
    assert.equal((await api('GET', '/dashboard')).status, 401);
  });

  it('pushes notifications only to the recipient in real time', async () => {
    const connect = (token) => connectSocket(base, { auth: { token }, transports: ['websocket'], reconnection: false });
    const sockA = connect(a());
    const sockO = connect(o());
    await Promise.all([new Promise((r) => sockA.on('connect', r)), new Promise((r) => sockO.on('connect', r))]);
    let leaked = false;
    sockO.on('notification.created', () => { leaked = true; });
    const got = new Promise((resolve) => sockA.on('notification.created', resolve));
    await api('POST', '/leads', { token: o(), body: { name: 'Live assignment', assignedTo: agent.user.id } });
    const event = await got;
    assert.equal(event.notification.type, 'lead.assigned');
    assert.equal(typeof event.unreadCount, 'number');
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(leaked, false);
    sockA.close();
    sockO.close();
  });
});
