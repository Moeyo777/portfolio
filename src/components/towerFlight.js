// How a piece falls: gravity plus air drag that grows as the piece gets smaller, so a small letter flutters down
// slowly and a big quote drops like a brick. Pure functions over a flight { x0, y0, vx, vy, k, g } (px, ms),
// checked by towerFlight.test.js.

const DRAG = 0.012; // drag rate (1/ms) times the piece's size (px): a 10px letter tops out near 2.8 px/ms

export const dragOf = (w, h) => DRAG / Math.sqrt(Math.max(1, w * h));

// Velocity decays by e^(-kt) under drag; E is the time integral of that, F the double integral, with the
// drag-free limits (t, t²/2) where k*t is too small to divide by.
const E = (k, t) => (k * t < 1e-6 ? t - (k * t * t) / 2 : (1 - Math.exp(-k * t)) / k);
const F = (k, t) => (k * t < 1e-4 ? (t * t) / 2 - (k * t ** 3) / 6 : (t - E(k, t)) / k);

export const at = (f, t) => ({ x: f.x0 + f.vx * E(f.k, t), y: f.y0 + f.vy * E(f.k, t) + f.g * F(f.k, t) });
export const speedY = (f, t) => f.vy * Math.exp(-f.k * t) + f.g * E(f.k, t);

// When the piece's centre comes down through height y (Infinity if it never does).
export function fallTime(f, y) {
  const apex = f.vy < 0 ? Math.log1p((-f.vy * f.k) / f.g) / f.k || -f.vy / f.g : 0;
  if (at(f, apex).y >= y) return apex;
  let lo = apex, hi = apex + 64;
  while (at(f, hi).y < y) {
    lo = hi;
    hi *= 2;
    if (hi > 1e6) return Infinity;
  }
  for (let n = 0; n < 40; n++) {
    const mid = (lo + hi) / 2;
    if (at(f, mid).y < y) lo = mid; else hi = mid;
  }
  return hi;
}

// The launch velocity that puts the piece's centre on (x, y) exactly t ms later.
export function aim(f, x, y, t) {
  const e = E(f.k, t);
  return { vx: (x - f.x0) / e, vy: (y - f.y0 - f.g * F(f.k, t)) / e };
}
