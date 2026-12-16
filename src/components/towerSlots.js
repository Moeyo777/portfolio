// Where the fallen pieces go to spell the opening words: rows of bricks laid inside the letters' shapes.
// Pure functions over an alpha mask, so they can be checked without a browser (towerSlots.test.js).

const MIN_SPAN = 0.35; // ink runs shorter than this many brick heights stay empty
const FIT_SLACK = 0.15; // a brick may be this many brick heights wider than the room left; it is squeezed to fit
const SAMPLES = [0.25, 0.5, 0.75]; // lines sampled across each row; ink on most of them counts
const SEARCH_STEPS = 18;
const CUT_GAP = 4; // px left open where one letter meets the next, so touching letters still read apart

// Ink runs [from, to) across one row of the mask, read on the lines `ys`, with gaps under `bridge` closed,
// then split at the letter boundaries `cuts`.
export function bandSpans(alpha, W, ys, min, bridge, cuts = []) {
  const need = Math.ceil(ys.length / 2);
  const runs = [];
  let start = -1;
  for (let x = 0; x <= W; x++) {
    const ink = x < W && ys.filter((y) => alpha[y * W + x] > 127).length >= need;
    if (ink && start < 0) start = x;
    if (!ink && start >= 0) { runs.push([start, x]); start = -1; }
  }
  const merged = runs.reduce((out, run) => {
    const last = out[out.length - 1];
    return last && run[0] - last[1] < bridge ? [...out.slice(0, -1), [last[0], run[1]]] : [...out, run];
  }, []);
  const split = merged.flatMap(([a, b]) => {
    const inside = cuts.filter((c) => c > a && c < b).sort((p, q) => p - q);
    const edges = [a, ...inside.flatMap((c) => [c - CUT_GAP / 2, c + CUT_GAP / 2]), b];
    return edges.flatMap((e, i) => (i % 2 ? [] : [[e, edges[i + 1]]]));
  });
  return split.filter(([a, b]) => b - a >= min);
}

// Rows `h` tall from the bottom of the ink up, each with its centre line and ink runs; cutsAt(y) gives the letter
// boundaries on that line.
export function inkRows(alpha, W, H, h, cutsAt = () => []) {
  let top = -1, bottom = -1;
  for (let y = 0; y < H; y++) {
    let any = false;
    for (let x = 0; x < W && !any; x++) any = alpha[y * W + x] > 127;
    if (any) { if (top < 0) top = y; bottom = y; }
  }
  if (top < 0) return [];
  const rows = [];
  for (let y1 = bottom + 1; y1 > top; y1 -= h) {
    const y0 = y1 - h;
    const ys = SAMPLES.map((f) => Math.min(H - 1, Math.max(0, Math.floor(y0 + f * h))));
    rows.push({ y: y0 + h / 2, spans: bandSpans(alpha, W, ys, MIN_SPAN * h, MIN_SPAN * h, cutsAt(y0 + h / 2)) });
  }
  return rows;
}

// Fill every run with bricks `h` tall, each sized for the unused piece that fits best (pieces keep their aspect;
// the last in a run is squeezed or stretched to close it). Null if it needs more than `budget` pieces.
export function packSlots(rows, aspects, h, budget = aspects.length) {
  const free = aspects.map((a) => a * h).sort((p, q) => p - q);
  const slots = [];
  for (let r = 0; r < rows.length; r++) {
    for (const [a, b] of rows[r].spans) {
      let x = a;
      while (b - x >= MIN_SPAN * h) {
        if (!free.length || slots.length >= budget) return null;
        const room = b - x;
        let k = free.length - 1;
        while (k > 0 && free[k] > room + FIT_SLACK * h) k--;
        const [natural] = free.splice(k, 1);
        let w = Math.min(natural, room);
        if (room - w < MIN_SPAN * h) w = room; // nothing would fit the rest, so this one closes the run
        slots.push({ row: r, x: x + w / 2, y: rows[r].y, w, h, taken: false });
        x += w;
      }
    }
  }
  return slots;
}

// The smallest brick height whose packing fits within `budget` pieces: the finest tower the pieces can build.
export function chooseSlots(rowsAt, aspects, budget, lo, hi) {
  let best = packSlots(rowsAt(hi), aspects, hi, budget) ?? [];
  let h = hi;
  for (let n = 0; n < SEARCH_STEPS; n++) {
    const mid = (lo + hi) / 2;
    const slots = packSlots(rowsAt(mid), aspects, mid, budget);
    if (slots) { best = slots; h = mid; hi = mid; } else lo = mid;
  }
  return { slots: best, h };
}
