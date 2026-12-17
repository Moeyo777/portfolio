import test from 'node:test';
import assert from 'node:assert/strict';
import { pickDates, formatDate } from './entryDates.js';

test('dates read like 2026.12.17', () => {
  assert.equal(formatDate(new Date(2026, 11, 7)), '2026.12.07');
});

test('the ring always holds the visit day, fifty different days, oldest first', () => {
  for (const today of [new Date(2026, 11, 30, 23, 59), new Date(2024, 1, 29, 0, 1), new Date(2031, 0, 1)]) {
    const { dates, todayIndex } = pickDates(today, 50);
    assert.equal(dates.length, 50);
    assert.equal(new Set(dates).size, 50);
    assert.equal(dates[todayIndex], formatDate(today));
    assert.deepEqual([...dates].sort(), dates);
    for (const d of dates) assert.match(d, /^\d{4}\.\d{2}\.\d{2}$/);
  }
});

test('a random source that repeats itself still ends, with today kept', () => {
  let n = 0;
  const { dates, todayIndex } = pickDates(new Date(2026, 11, 17), 5, () => [0.5, 0.5, 0.1, 0.9, 0.3, 0.7][n++ % 6]);
  assert.equal(dates.length, 5);
  assert.equal(dates[todayIndex], '2026.12.17');
});
