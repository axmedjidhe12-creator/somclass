const pad = (value) => String(value).padStart(2, "0");

/** DD/MM/YYYY, in every language. */
export function formatDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatDateTime(value) {
  const day = formatDate(value);
  if (!day) return "";
  const date = new Date(value);
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "1500.00" as "1,500 ETB"; cents only when there are any. */
export function formatMoney(value, currency) {
  const amount = Number(value ?? 0);
  const digits = Number.isInteger(amount) ? 0 : 2;
  const text = amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: 2 });
  return currency ? `${text} ${currency}` : text;
}

/** Today as YYYY-MM-DD on this device. */
export const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export const whatsappLink = (phone, text) =>
  `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase() || "?";
