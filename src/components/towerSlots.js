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

// Rows laid on each word's own ink, bottom first: every word gets an odd number of rows from its foot to its top,
// so the bars at the top, middle and foot of an E or a B each fall on a row of their own. bands: [y0, y1) per word,
// top word first; the gap between two words becomes a row of its own, which only props ever fill.
export function wordRows(alpha, W, bands, h, cutsAt = () => []) {
  const rows = [];
  for (let i = bands.length - 1; i >= 0; i--) {
    const [y0, y1] = bands[i];
    const gap = i < bands.length - 1 ? bands[i + 1][0] - y1 : 0;
    if (gap >= 1) rows.push({ y: y1 + gap / 2, h: gap, spans: [] });
    const n = Math.max(3, 2 * Math.round(((y1 - y0) / h - 1) / 2) + 1);
    const rh = (y1 - y0) / n;
    for (let k = 0; k < n; k++) {
      const top = y1 - (k + 1) * rh;
      const ys = SAMPLES.map((f) => Math.min(y1 - 1, Math.max(y0, Math.floor(top + f * rh))));
      rows.push({ y: top + rh / 2, h: rh, spans: bandSpans(alpha, W, ys, MIN_SPAN * rh, MIN_SPAN * rh, cutsAt(top + rh / 2)) });
    }
  }
  return rows;
}

// Interval lists [a, b), sorted.
const unite = (p, q) => [...p, ...q].map(([a, b]) => [a, b]).sort((m, n) => m[0] - n[0])
  .reduce((out, [a, b]) => (out.length && a <= out.at(-1)[1] ? [...out.slice(0, -1), [out.at(-1)[0], Math.max(out.at(-1)[1], b)]] : [...out, [a, b]]), []);
const minus = (spans, holes) => spans.flatMap(([a, b]) => holes.reduce((parts, [c, d]) => parts.flatMap(([p, q]) =>
  (d <= p || c >= q ? [[p, q]] : [...(c > p ? [[p, c]] : []), ...(d < q ? [[d, q]] : [])])), [[a, b]]));

// The ink rows plus props: wherever a brick would stand over air, the room under it down to whatever holds it is
// filled with prop bricks (flagged true), so every brick is carried while the tower goes up. The props come away
// once it stands. Rows run bottom first, as inkRows gives them.
export function withProps(rows, h) {
  const out = [];
  let above = [];
  for (let r = rows.length - 1; r >= 0; r--) {
    const ink = rows[r].spans;
    const props = minus(above, ink).filter(([a, b]) => b - a >= MIN_SPAN * (rows[r].h ?? h));
    out[r] = { ...rows[r], spans: [...ink.map(([a, b]) => [a, b, false]), ...props.map(([a, b]) => [a, b, true])].sort((m, n) => m[0] - n[0]) };
    above = unite(ink, props);
  }
  return out;
}

// Fill every run with bricks `h` tall (a prop run with a single plank), each sized for the unused piece that fits best (pieces keep their aspect;
// the last in a run is squeezed or stretched to close it). Null if it needs more than `budget` pieces.
export function packSlots(rows, aspects, h, budget = aspects.length) {
  const free = [...aspects].sort((p, q) => p - q); // widths at height 1
  const slots = [];
  for (let r = 0; r < rows.length; r++) {
    const rh = rows[r].h ?? h;
    for (const [a, b, prop = false] of rows[r].spans) {
      if (prop) { // a prop is one plank, the widest piece left stretched across the whole gap: it never shows
        if (!free.length || slots.length >= budget) return null;
        free.pop();
        slots.push({ row: r, x: (a + b) / 2, y: rows[r].y, w: b - a, h: rh, prop, taken: false });
        continue;
      }
      let x = a;
      while (b - x >= MIN_SPAN * rh) {
        if (!free.length || slots.length >= budget) return null;
        const room = b - x;
        let k = free.length - 1;
        while (k > 0 && free[k] * rh > room + FIT_SLACK * rh) k--;
        const natural = free.splice(k, 1)[0] * rh;
        let w = Math.min(natural, room);
        if (room - w < MIN_SPAN * rh) w = room; // nothing would fit the rest, so this one closes the run
        slots.push({ row: r, x: x + w / 2, y: rows[r].y, w, h: rh, prop, taken: false });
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
