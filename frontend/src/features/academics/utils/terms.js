const DAY = 86_400_000;
const iso = (time) => new Date(time).toISOString().slice(0, 10);

/** Splits a year into `count` terms of about the same length, without gaps. */
export function splitIntoTerms(start, end, count, nameOf) {
  const from = Date.parse(start);
  const days = Math.round((Date.parse(end) - from) / DAY) + 1;
  // Too short, or the wrong way round: the API says what is wrong.
  if (!(days >= count * 2)) return [];
  const startOf = (index) => from + Math.round((days * index) / count) * DAY;
  return Array.from({ length: count }, (_, index) => ({
    name: nameOf(index + 1),
    start_date: iso(startOf(index)),
    end_date: iso(startOf(index + 1) - DAY),
  }));
}
