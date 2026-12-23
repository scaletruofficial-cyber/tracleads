// Platform adapters. To add a platform, implement { getTopic, verify, parse } and register it here;
// the sync engine, webhook route and integration settings work for it unchanged.
module.exports = {
  shopify: require('./shopify'),
};
