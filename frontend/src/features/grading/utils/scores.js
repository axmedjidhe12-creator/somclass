/** "7,5" → 7.5, "" → null, and undefined for what is not a score of 0 to max in halves. */
export function readScore(text, max) {
  const typed = text.trim().replace(",", ".");
  if (!typed) return null;
  if (!/^\d{1,3}(\.\d*)?$/.test(typed)) return undefined;
  const score = Number(typed);
  return score <= max && Number.isInteger(score * 2) ? score : undefined;
}

/** Sum of the scores that are there; null when there are none. */
export function addUp(scores) {
  const entered = scores.filter((score) => score !== null && score !== undefined);
  return {
    total: entered.length ? entered.reduce((sum, score) => sum + score, 0) : null,
    complete: entered.length === scores.length,
  };
}

/** Names of totals for a school that has not chosen its own. [{ min, key }] */
export const usualBands = (passMark) => [
  ...[
    { min: 90, key: "excellent" },
    { min: 80, key: "veryGood" },
    { min: 70, key: "good" },
  ].filter(({ min }) => min > passMark),
  { min: passMark, key: "pass" },
  { min: 0, key: "fail" },
];
