const User = require('../models/User');
const env = require('../config/env');
const { hashToken } = require('./tokenService');
const securityService = require('./securityService');
const emailService = require('./emailService');

const HISTORY_SIZE = 10;

// Coarse "location": the /24 of an IPv4 address (first three groups for IPv6). No GeoIP dependency.
function ipPrefix(ip = '') {
  const v4 = ip.replace(/^::ffff:/, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) return v4.split('.').slice(0, 3).join('.');
  return ip.split(':').slice(0, 3).join(':');
}

function isOddHour(hour) {
  const { RISK_ODD_HOUR_START: start, RISK_ODD_HOUR_END: end } = env;
  return start > end ? hour >= start || hour < end : hour >= start && hour < end;
}

// Adds this device and location to the user's history (newest 10 kept).
async function remember(user, { ip, userAgent }) {
  const device = hashToken(userAgent || 'unknown');
  const prefix = ipPrefix(ip);
  const push = {};
  if (!user.knownDevices.includes(device)) push.knownDevices = { $each: [device], $slice: -HISTORY_SIZE };
  if (!user.knownIpPrefixes.includes(prefix)) push.knownIpPrefixes = { $each: [prefix], $slice: -HISTORY_SIZE };
  if (Object.keys(push).length) await User.updateOne({ _id: user._id }, { $push: push });
}

/**
 * Evaluates a successful login. Signals are detected, logged and emailed, but never block the
 * login (blocking needs step-up verification, which is not built yet).
 */
async function check(user, { ip, userAgent }) {
  const flags = [];
  const hasHistory = user.knownDevices.length > 0;

  if (hasHistory && !user.knownDevices.includes(hashToken(userAgent || 'unknown'))) flags.push('new_device');
  if (hasHistory && !user.knownIpPrefixes.includes(ipPrefix(ip))) flags.push('new_location');
  if (isOddHour(new Date().getUTCHours())) flags.push('odd_hour');

  await remember(user, { ip, userAgent });

  if (flags.length) {
    await securityService.log('login_flagged', {
      ip,
      userAgent,
      userId: user._id,
      workspaceId: user.workspaceId,
      metadata: { flags },
    });
    // Skipped for odd hours alone to avoid alert fatigue; device or location changes are emailed.
    if (flags.some((f) => f !== 'odd_hour')) {
      void emailService.sendLoginAlert({ to: user.email, name: user.name, flags, ip });
    }
  }
  return flags;
}

module.exports = { check, remember };
