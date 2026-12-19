export const STATUSES = ["present", "absent", "late", "excused"];

/** The colour of each status, the same on every page. */
export const TONES = {
  present: "bg-emerald-700 text-white",
  absent: "bg-red-700 text-white",
  late: "bg-amber-400 text-black",
  excused: "bg-sky-700 text-white",
};

/** A share as text; "—" when there was nothing to count. */
export const percent = (rate) => (rate === null ? "—" : `${rate}%`);
