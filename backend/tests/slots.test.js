import test from 'node:test';
import assert from 'node:assert/strict';
import { subtractIntervals, slotStarts, availableSlots, findFreeBay, toMinutes, toHHMM } from '../src/utils/slots.js';

const h = (s) => toMinutes(s);

test('subtractIntervals: без зайнятих інтервалів повертає весь робочий день', () => {
  assert.deepEqual(subtractIntervals([540, 1080], []), [[540, 1080]]);
});

test('subtractIntervals: інтервал у середині ділить день на два', () => {
  assert.deepEqual(subtractIntervals([540, 1080], [[600, 660]]), [[540, 600], [660, 1080]]);
});

test('subtractIntervals: зайняті інтервали, що перетинаються або йдуть упритул, об\'єднуються', () => {
  const free = subtractIntervals([540, 1080], [[630, 720], [600, 660], [720, 780]]);
  assert.deepEqual(free, [[540, 600], [780, 1080]]);
});

test('subtractIntervals: інтервали поза графіком ігноруються, а ті що виходять за межі — обрізаються', () => {
  assert.deepEqual(subtractIntervals([540, 1080], [[0, 500], [1100, 1200]]), [[540, 1080]]);
  assert.deepEqual(subtractIntervals([540, 1080], [[500, 600], [1050, 1200]]), [[600, 1050]]);
});

test('subtractIntervals: повністю зайнятий день не має вільного часу', () => {
  assert.deepEqual(subtractIntervals([540, 1080], [[540, 1080]]), []);
});

test('slotStarts: враховує тривалість та вирівнювання по сітці', () => {
  assert.deepEqual(slotStarts([[540, 660]], 60, 30), [540, 570, 600]);
  assert.deepEqual(slotStarts([[545, 660]], 60, 30), [570, 600]); // 09:05 -> 09:30
});

test('slotStarts: параметр earliest відсікає минулий час', () => {
  assert.deepEqual(slotStarts([[540, 660]], 30, 30, 590), [600, 630]);
});

test('availableSlots: слот доступний, якщо вільний хоча б один пост', () => {
  const slots = availableSlots({
    workStart: h('09:00'), workEnd: h('11:00'), step: 30, duration: 60,
    bays: [
      { id: 1, busy: [[h('09:00'), h('10:00')]] },
      { id: 2, busy: [] },
    ],
  });
  assert.deepEqual(slots.map((s) => s.time), ['09:00', '09:30', '10:00']);
  assert.equal(slots[0].bayId, 2); // 09:00 вільне лише на другому посту
  assert.equal(slots[2].bayId, 1); // 10:00 — перший вільний пост
});

test('availableSlots: тривала послуга не вміщується у короткі проміжки', () => {
  const slots = availableSlots({
    workStart: h('09:00'), workEnd: h('12:00'), step: 30, duration: 120,
    bays: [{ id: 1, busy: [[h('10:30'), h('11:00')]] }],
  });
  assert.deepEqual(slots, []);
});

test('toHHMM / toMinutes взаємно обернені', () => {
  assert.equal(toHHMM(toMinutes('07:05')), '07:05');
});

test('findFreeBay: повертає перший пост, де інтервал повністю вільний', () => {
  const bays = [
    { id: 1, busy: [[h('09:00'), h('10:00')]] },
    { id: 2, busy: [[h('11:00'), h('12:00')]] },
  ];
  assert.equal(findFreeBay(bays, h('09:30'), 60), 2); // пост 1 зайнятий до 10:00
  assert.equal(findFreeBay(bays, h('10:00'), 60), 1); // упритул до 11:00 на посту 2 — але пост 1 вільний
  assert.equal(findFreeBay(bays, h('09:30'), 150), null); // на обох постах є перетин
});
