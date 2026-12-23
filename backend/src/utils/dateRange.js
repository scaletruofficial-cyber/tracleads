const AppError = require('./AppError');

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value, field) {
  if (value === undefined || value === '') return undefined;
  const date = new Date(value);
  if (typeof value !== 'string' || Number.isNaN(date.getTime())) {
    throw new AppError(400, 'VALIDATION_ERROR', `"${field}" must be a valid date.`);
  }
  return date;
}

// Reads ?from=&to= from a query. Defaults to the last defaultDays days ending now.
function parseRange(query, { defaultDays = 30, maxDays = 366 } = {}) {
  const to = parseDate(query.to, 'to') || new Date();
  const from = parseDate(query.from, 'from') || new Date(to.getTime() - defaultDays * DAY_MS);

  if (from > to) throw new AppError(400, 'VALIDATION_ERROR', '"from" must be before "to".');
  if (to - from > maxDays * DAY_MS) throw new AppError(400, 'VALIDATION_ERROR', `Range cannot exceed ${maxDays} days.`);
  return { from, to };
}

module.exports = { parseRange };
