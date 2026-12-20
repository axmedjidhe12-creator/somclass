// All dates are stored in the Gregorian calendar; this is only for reading (BR-20).
const ETHIOPIAN = new Intl.DateTimeFormat('en-u-ca-ethiopic', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** YYYY-MM-DD as 25/03/2026, or as 16 Megabit 2018 in the Ethiopian calendar. */
function showDate(date, calendar) {
  const [year, month, day] = date.split('-');
  if (calendar !== 'ethiopian') return `${day}/${month}/${year}`;
  const parts = ETHIOPIAN.formatToParts(new Date(`${date}T00:00:00Z`));
  const part = (type) => parts.find((item) => item.type === type).value;
  return `${part('day')} ${part('month')} ${part('year')}`;
}

module.exports = { showDate };
