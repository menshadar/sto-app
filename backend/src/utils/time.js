/** Поточні дата та хвилини від початку доби у часовому поясі СТО. */
export function nowLocal(timeZone) {
  const s = new Date().toLocaleString('sv-SE', { timeZone }); // 'YYYY-MM-DD HH:MM:SS'
  return { date: s.slice(0, 10), minutes: Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16)) };
}

export function isRealDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str;
}

export const weekday = (str) => new Date(`${str}T00:00:00Z`).getUTCDay(); // 0 = неділя

export function addDays(str, days) {
  const d = new Date(`${str}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
