import test from 'node:test';
import assert from 'node:assert/strict';
import { inkRows, packSlots, chooseSlots } from './towerSlots.js';

// A W x H mask with ink in the given rectangles [x0, y0, x1, y1).
function mask(W, H, rects) {
  const alpha = new Uint8Array(W * H);
  for (const [x0, y0, x1, y1] of rects) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) alpha[y * W + x] = 255;
  return alpha;
}

test('bricks fill each row of a shape edge to edge, without overlapping and without leaving it', () => {
  const W = 120, H = 60;
  const alpha = mask(W, H, [[10, 10, 110, 50]]);
  const { slots } = chooseSlots((h) => inkRows(alpha, W, H, h), Array(40).fill(2), 40, 4, 40);
  assert.ok(slots.length > 0 && slots.length <= 40);
  const rows = Map.groupBy(slots, (s) => s.row);
  for (const row of rows.values()) {
    const sorted = row.toSorted((a, b) => a.x - b.x);
    assert.ok(Math.abs(sorted[0].x - sorted[0].w / 2 - 10) < 1e-6, 'starts at the left edge');
    assert.ok(Math.abs(sorted.at(-1).x + sorted.at(-1).w / 2 - 110) < 1e-6, 'ends at the right edge');
    sorted.slice(1).forEach((s, i) => assert.ok(sorted[i].x + sorted[i].w / 2 <= s.x - s.w / 2 + 1e-6, 'no overlap'));
  }
});

test('two separate strokes get separate bricks, and the first row is the bottom one', () => {
  const W = 100, H = 40;
  const alpha = mask(W, H, [[0, 0, 30, 40], [60, 0, 100, 40]]);
  const rows = inkRows(alpha, W, H, 10);
  assert.deepEqual(rows[0].spans, [[0, 30], [60, 100]]);
  assert.ok(rows[0].y > rows.at(-1).y);
});

test('packing gives up when the pieces run out', () => {
  const rows = [{ y: 5, spans: [[0, 100]] }];
  assert.equal(packSlots(rows, [1, 1], 10), null);
  assert.ok(packSlots(rows, Array(12).fill(1), 10));
});

test('a letter boundary splits a run, with a gap, even where the letters touch', () => {
  const W = 100, H = 20;
  const alpha = mask(W, H, [[0, 0, 100, 20]]);
  const [row] = inkRows(alpha, W, H, 20, () => [50]);
  assert.deepEqual(row.spans, [[0, 48], [52, 100]]);
});
