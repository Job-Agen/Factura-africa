// Toutes les dates « jour » sont des clés locales AAAA-MM-JJ.
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function fromKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date, n) {
  const r = new Date(date);
  r.setDate(r.getDate() + n);
  return r;
}

export function sameDay(a, b) {
  return dayKey(a) === dayKey(b);
}

const fmtLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmtShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const fmtTime = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

export const formatLong = (d) => fmtLong.format(d);
export const formatShort = (d) => fmtShort.format(d);
export const formatTime = (d) => fmtTime.format(d);

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
