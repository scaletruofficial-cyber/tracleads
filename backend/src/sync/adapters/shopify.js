const crypto = require('crypto');

const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''));

const contactFrom = (c) =>
  clean({
    kind: 'contact',
    externalId: String(c.id),
    name: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.email || 'Shopify customer',
    email: c.email,
    phone: c.phone,
  });

/**
 * Shopify adapter. Webhook-first: subscribe the shop to customers/create, customers/update and
 * orders/paid, pointing at the integration's webhook URL. Shopify signs the raw body with HMAC-SHA256
 * (base64) using the app's secret.
 */
module.exports = {
  getTopic: (headers) => headers['x-shopify-topic'],

  verify(rawBody, headers, secret) {
    const received = headers['x-shopify-hmac-sha256'];
    if (!rawBody || typeof received !== 'string') return false;
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('base64');
    const a = Buffer.from(expected);
    const b = Buffer.from(received);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  // Returns normalised records: { kind: 'contact' | 'deal', externalId, ... }
  parse(topic, payload) {
    if (topic === 'customers/create' || topic === 'customers/update') return [contactFrom(payload)];

    if (topic === 'orders/paid') {
      const records = [];
      // The customer embedded in an order is only a snapshot: it may create a missing contact, never overwrite one.
      if (payload.customer?.id) records.push({ ...contactFrom(payload.customer), insertOnly: true });
      records.push(
        clean({
          kind: 'deal',
          externalId: `order:${payload.id}`,
          title: `Order #${payload.order_number ?? payload.id}`,
          value: Number(payload.total_price) || 0,
          currency: payload.currency,
          contactExternalId: payload.customer?.id ? String(payload.customer.id) : undefined,
        })
      );
      return records;
    }
    return []; // unsubscribed or irrelevant topics are acknowledged and ignored
  },
};
