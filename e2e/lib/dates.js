// Dates the tests use, counted from today, so that they pass on any day of the year.
const DAY = 86_400_000;

/** YYYY-MM-DD on this computer, as the web app counts it. */
const local = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

export const TODAY = local(new Date());
export const YEAR = Number(TODAY.slice(0, 4));
/** The two digits of the year in student numbers: TIJAABO-26-0001. */
export const YY = TODAY.slice(2, 4);

export const addDays = (iso, days) => local(new Date(Date.parse(`${iso}T12:00:00`) + days * DAY));
export const weekday = (iso) => new Date(`${iso}T12:00:00`).getDay();

/** The first day of the month that is `months` away from the month of `iso`. */
export const monthStart = (iso, months = 0) => {
  const [year, month] = iso.split("-").map(Number);
  return local(new Date(year, month - 1 + months, 1, 12));
};
export const monthEnd = (iso, months = 0) => addDays(monthStart(iso, months + 1), -1);

/** DD/MM/YYYY, as the app shows a date. */
export const shown = (iso) => iso.split("-").reverse().join("/");

const SOMALI_MONTHS = ["Janaayo", "Febraayo", "Maarso", "Abriil", "Maajo", "Juun", "Luulyo", "Agoosto", "Sebtembar", "Oktoobar", "Nofembar", "Disembar"];
/** "Disembar 2026" */
export const somaliMonth = (iso) => `${SOMALI_MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** "26 Nehasse 2018", as the app writes a date in the Ethiopian calendar. */
export const ethiopian = (iso) => {
  const parts = new Intl.DateTimeFormat("en-u-ca-ethiopic", { day: "numeric", month: "long", year: "numeric" }).formatToParts(new Date(iso));
  return ["day", "month", "year"].map((type) => parts.find((part) => part.type === type).value).join(" ");
};

/**
 * The school year of the test school: it began four months ago and ends in eight,
 * so today is always in it, in its first term, with past days to look back on.
 */
export const SCHOOL_YEAR = (() => {
  const start = monthStart(TODAY, -4);
  const end = monthEnd(TODAY, 7);
  return {
    name: `${start.slice(0, 4)}/${Number(start.slice(0, 4)) + 1}`,
    start,
    end,
    months: 12,
    /** Where this month is in the list of the year's months */
    thisMonth: 4,
    terms: [
      { name: "Teeramka 1", start_date: start, end_date: monthEnd(start, 5) },
      { name: "Teeramka 2", start_date: monthStart(start, 6), end_date: end },
    ],
  };
})();
