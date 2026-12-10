/**
 * Алгоритм генерації вільних часових слотів 
 * Вільний час = робочий графік \ об'єднання зайнятих інтервалів 
 * Усі значення — хвилини від початку доби. Чисті функції без доступу до БД.
 */

export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const toHHMM = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Віднімає від базового інтервалу [start,end] набір зайнятих інтервалів; повертає вільні. */
export function subtractIntervals(base, busy) {
  const [baseStart, baseEnd] = base;
  const sorted = busy
    .filter(([s, e]) => e > baseStart && s < baseEnd)
    .sort((a, b) => a[0] - b[0]);
  const free = [];
  let cursor = baseStart;
  for (const [s, e] of sorted) {
    if (s > cursor) free.push([cursor, Math.min(s, baseEnd)]);
    cursor = Math.max(cursor, e);
    if (cursor >= baseEnd) break;
  }
  if (cursor < baseEnd) free.push([cursor, baseEnd]);
  return free;
}

/** Початки слотів тривалістю duration у вільних інтервалах, вирівняні по сітці step. */
export function slotStarts(free, duration, step, earliest = 0) {
  const starts = [];
  for (const [s, e] of free) {
    let t = Math.ceil(Math.max(s, earliest) / step) * step;
    for (; t + duration <= e; t += step) starts.push(t);
  }
  return starts;
}

/**
 * Доступні слоти за всіма постами (bays). Слот доступний, якщо вільний хоча б один пост.
 * bays: [{ id, busy: [[start,end], ...] }]
 * Повертає [{ start, time, bayId }] — bayId = перший вільний пост для цього часу.
 */
export function availableSlots({ workStart, workEnd, step, duration, bays, earliest = 0 }) {
  const byStart = new Map();
  for (const bay of bays) {
    const free = subtractIntervals([workStart, workEnd], bay.busy);
    for (const start of slotStarts(free, duration, step, earliest)) {
      if (!byStart.has(start)) byStart.set(start, bay.id);
    }
  }
  return [...byStart.entries()]
    .sort(([a], [b]) => a - b)
    .map(([start, bayId]) => ({ start, time: toHHMM(start), bayId }));
}

/**
 * Перший пост, на якому інтервал [start, start+duration) повністю вільний (для замовлень без запису).
 * bays: [{ id, busy: [[start,end], ...] }]. Повертає id поста або null.
 */
export function findFreeBay(bays, start, duration) {
  const end = start + duration;
  const bay = bays.find((b) => b.busy.every(([s, e]) => e <= start || s >= end));
  return bay ? bay.id : null;
}
