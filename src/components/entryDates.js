// The dates on the ring of the way in: random days within YEARS either side of today, oldest first,
// always holding today itself (the visitor's own calendar day, by their clock).

const YEARS = 10;
const DAY_MS = 86400000;

// 2026.12.17
export const formatDate = (d) =>
  `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;

/**
 * @param {Date} today
 * @param {number} count
 * @param {() => number} random
 * @returns {{ dates: string[], todayIndex: number }}
 */
export function pickDates(today, count, random = Math.random) {
  const noon = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12); // noon: no daylight-saving edge can shift the day
  const span = YEARS * 365;
  const offsets = new Set([0]); // days from today; distinct offsets are distinct days
  while (offsets.size < count) offsets.add(Math.round((random() * 2 - 1) * span));
  const sorted = [...offsets].sort((a, b) => a - b);
  return {
    dates: sorted.map((o) => formatDate(new Date(noon.getTime() + o * DAY_MS))),
    todayIndex: sorted.indexOf(0),
  };
}
