// Money is counted in whole cents, so that 0.1 + 0.2 never appears on a receipt.
// The database and the API use strings with two decimals ("1500.00").
const toCents = (value) => Math.round(Number(value ?? 0) * 100);
const fromCents = (cents) => (cents / 100).toFixed(2);

/**
 * The discount on one amount: percentages first, then fixed amounts, and never
 * more than the amount itself (BR-04). discounts: [{ type, value }]
 */
function discountFor(grossCents, discounts) {
  const sum = (type) => discounts.filter((d) => d.type === type).reduce((total, d) => total + toCents(d.value), 0);
  // toCents of 12.5 % is 1250
  const percent = Math.min(sum('percent'), 10_000);
  return Math.min(Math.round((grossCents * percent) / 10_000) + sum('fixed'), grossCents);
}

/**
 * Divides an amount over open lines, in their order (BR-05).
 * Returns { parts: [{ line, cents }], rest }.
 */
function allocate(amountCents, lines) {
  let rest = amountCents;
  const parts = [];
  for (const line of lines) {
    const cents = Math.min(rest, toCents(line.net) - toCents(line.paid));
    if (cents > 0) parts.push({ line, cents });
    rest -= Math.max(cents, 0);
  }
  return { parts, rest };
}

/** BR-08. A line fully covered by a discount has nothing left to pay. */
function lineStatus(netCents, paidCents) {
  if (paidCents >= netCents) return 'paid';
  return paidCents > 0 ? 'partial' : 'unpaid';
}

module.exports = { toCents, fromCents, discountFor, allocate, lineStatus };
