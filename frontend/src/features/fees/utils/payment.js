const toCents = (value) => Math.round(Number(value || 0) * 100);
const fromCents = (cents) => (cents / 100).toFixed(2);

/**
 * Where an amount will go: open lines in the order the API returns them, oldest
 * first. Only a preview; the API divides the real payment by the same rule.
 */
export function previewPayment(amount, lines) {
  let rest = toCents(amount);
  const parts = lines
    .filter(({ status }) => status === "unpaid" || status === "partial")
    .map((line) => {
      const open = toCents(line.net) - toCents(line.paid);
      const part = Math.min(rest, open);
      rest -= part;
      return { ...line, open: fromCents(open), part: fromCents(part), left: fromCents(open - part) };
    });
  return { parts, credit: fromCents(rest) };
}

export const isAmount = (text) => /^\d{1,9}(\.\d{1,2})?$/.test(text.trim()) && Number(text) > 0;

/** A random id. crypto.randomUUID is missing when the site is opened without https. */
export function newKey() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** Today as YYYY-MM-DD on this device. */
export const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

/** The billing period of today, else the last one that has begun, else the first. */
export const currentPeriod = (periods = []) =>
  periods.findLast(({ start_date }) => start_date <= today()) ?? periods[0];

export const whatsappLink = (phone, text) =>
  `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
