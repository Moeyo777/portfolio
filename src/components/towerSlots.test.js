import test from 'node:test';
import assert from 'node:assert/strict';
import { packSlots, chooseSlots, withProps, wordRows } from './towerSlots.js';

// A W x H mask with ink in the given rectangles [x0, y0, x1, y1).
function mask(W, H, rects) {
  const alpha = new Uint8Array(W * H);
  for (const [x0, y0, x1, y1] of rects) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) alpha[y * W + x] = 255;
  return alpha;
}

test('bricks fill each row of a shape edge to edge, without overlapping and without leaving it', () => {
  const W = 120, H = 60;
  const alpha = mask(W, H, [[10, 10, 110, 50]]);
  const { slots } = chooseSlots((h) => wordRows(alpha, W, [[10, 50]], h), Array(40).fill(2), 40, 4, 40);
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
  const rows = wordRows(alpha, W, [[0, H]], 10);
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
  const [row] = wordRows(alpha, W, [[0, H]], 20, () => [50]);
  assert.deepEqual(row.spans, [[0, 48], [52, 100]]);
});

test('an E gets props under its arms, down to the arm below, and none beside its open sky', () => {
  const W = 60, H = 50; // spine 0-10, arms to 60 at rows 0-10, 20-30, 40-50 (top to bottom)
  const alpha = mask(W, H, [[0, 0, 10, 50], [0, 0, 60, 10], [0, 20, 60, 30], [0, 40, 60, 50]]);
  const rows = withProps(wordRows(alpha, W, [[0, H]], 10), 10); // bottom first: 40-50, 30-40, 20-30, 10-20, 0-10
  const props = (r) => rows[r].spans.filter((s) => s[2]).map(([a, b]) => [a, b]);
  assert.deepEqual(props(1), [[10, 60]], 'under the middle arm');
  assert.deepEqual(props(3), [[10, 60]], 'under the top arm');
  assert.deepEqual(props(0), [], 'the bottom arm stands on the floor');
  assert.deepEqual(props(4), [], 'nothing above the top');
  const slots = packSlots(rows, Array(40).fill(2), 10);
  assert.equal(slots.filter((s) => s.prop).length, 2, 'one plank under each arm');
  assert.ok(slots.some((s) => !s.prop));
});

test('each word gets an odd number of rows on its own ink, so every bar of an E has a row', () => {
  const W = 60, H = 120; // an E 53px tall (bars 11px) over a gap, above a 40px block
  const alpha = mask(W, H, [[0, 0, 10, 53], [0, 0, 60, 11], [0, 21, 60, 32], [0, 42, 60, 53], [0, 70, 60, 110]]);
  const rows = wordRows(alpha, W, [[0, 53], [70, 110]], 12);
  const block = rows.slice(0, 3), gap = rows[3], e = rows.slice(4);
  assert.equal(block.length, 3);
  assert.equal(gap.spans.length, 0);
  assert.ok(Math.abs(gap.h - 17) < 1e-9);
  assert.equal(e.length, 5, 'odd: foot, gap, middle, gap, top');
  assert.deepEqual([0, 2, 4].map((k) => e[k].spans), [[[0, 60]], [[0, 60]], [[0, 60]]], 'all three bars');
  assert.deepEqual([1, 3].map((k) => e[k].spans), [[[0, 10]], [[0, 10]]], 'only the spine between them');
});
