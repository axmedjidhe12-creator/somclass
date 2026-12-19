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

export const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase() || "?";
