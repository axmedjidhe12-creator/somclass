// Months of an academic year, in the Gregorian or the Ethiopian calendar. Dates
// are always stored and returned as Gregorian YYYY-MM-DD.
const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const fromDayNumber = (number) => new Date(number * DAY_MS).toISOString().slice(0, 10);
const addDays = (date, days) => fromDayNumber(dayNumber(date) + days);

const GREGORIAN = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  so: ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luulyo', 'Agoosto', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Disembar'],
};
const ETHIOPIAN = ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase'];

/** Day number of an Ethiopian date. Every fourth year ends with a sixth Pagume day. */
const EPOCH = 1724221 - 2440588; // 1 Meskerem 1, counted from 1970-01-01
const ethiopian = (year, month, day) =>
  EPOCH + 365 * (year - 1) + Math.floor(year / 4) + 30 * (month - 1) + day - 1;

const CALENDARS = {
  gregorian: (year, month, lang) => ({
    name: `${GREGORIAN[lang][month - 1]} ${year}`,
    from: Date.UTC(year, month - 1, 1) / DAY_MS,
    to: Date.UTC(year, month, 0) / DAY_MS,
  }),
  // The 5 or 6 days of Pagume belong to Nehase: nobody bills them apart.
  ethiopian: (year, month) => ({
    name: `${ETHIOPIAN[month - 1]} ${year}`,
    from: ethiopian(year, month, 1),
    to: month === 12 ? ethiopian(year + 1, 1, 1) - 1 : ethiopian(year, month, 30),
  }),
};

// A few days at the edge of a school year are not a month to pay for.
const MIN_DAYS = 15;

/** The months between two dates as [{ name, start_date, end_date }]. */
function monthsBetween(startDate, endDate, calendar, lang) {
  const monthOf = CALENDARS[calendar];
  const [first, last] = [dayNumber(startDate), dayNumber(endDate)];
  // Ethiopian years run 7 or 8 behind
  const offset = calendar === 'ethiopian' ? -8 : 0;
  const months = [];
  for (let year = Number(startDate.slice(0, 4)) + offset; year <= Number(endDate.slice(0, 4)); year++) {
    for (let month = 1; month <= 12; month++) {
      const { name, from, to } = monthOf(year, month, lang);
      const [start, end] = [Math.max(from, first), Math.min(to, last)];
      if (end - start + 1 < MIN_DAYS) continue;
      months.push({ name, start_date: fromDayNumber(start), end_date: fromDayNumber(end) });
    }
  }
  return months;
}

module.exports = { addDays, monthsBetween };
