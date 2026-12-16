import Matter from 'matter-js';

// The heap of quotes at the end of the About reel.
// Real 2D physics (matter-js): the heap is dropped and left to settle once per screen size, so no two quotes overlap.
// What knocks it down is towerFall.js.
const { Engine, Bodies, Composite } = Matter;

const STEP = 1000 / 60;
const SETTLE_STEPS = 420;
const FILL = { wide: 0.5, narrow: 0.6 }; // share of the screen the heap covers; phones fill more to keep text legible
const GAP = 14; // px between quotes as they are first laid in rows
const TILT = 0.32; // radians either way a quote may start at
export const MARGIN = 5; // px of invisible padding round each quote body, so resting quotes never touch or sink into each other
const FIT_TRIES = 5;
const SHRINK = 0.9;
export const QUOTE_DENSITY = 0.0012;

// Small seeded random, so the heap looks the same on every visit.
export function random(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Natural size of every quote at scale 1 (they carry their own font size and em padding, so size scales linearly).
export function measure(quoteEls) {
  quoteEls.forEach((q) => q.style.setProperty('--k', 1));
  return quoteEls.map((q) => ({ w: q.offsetWidth, h: q.offsetHeight }));
}

// Lay the quotes in loose rows from the floor up, tilted a little, then let gravity settle them.
function settle(base, W, H, scale) {
  const engine = Engine.create({ enableSleeping: true, positionIterations: 10, velocityIterations: 8 });
  const solid = { isStatic: true, friction: 1 };
  Composite.add(engine.world, [
    Bodies.rectangle(W / 2, H + 50, W + 400, 100, solid),
    Bodies.rectangle(-50, H / 2, 100, H * 8, solid),
    Bodies.rectangle(W + 50, H / 2, 100, H * 8, solid),
  ]);
  const rand = random(17);
  const order = base.map((_, i) => i).sort(() => rand() - 0.5);
  const bodies = [];
  let x = 0, floor = H, rowTall = 0;
  for (const i of order) {
    const k = Math.min(scale, (W * 0.86) / base[i].w);
    const w = base[i].w * k, h = base[i].h * k;
    const angle = (rand() - 0.5) * 2 * TILT;
    const bw = Math.abs((w + MARGIN * 2) * Math.cos(angle)) + Math.abs((h + MARGIN * 2) * Math.sin(angle));
    const bh = Math.abs((w + MARGIN * 2) * Math.sin(angle)) + Math.abs((h + MARGIN * 2) * Math.cos(angle));
    if (x + bw > W) { x = 0; floor -= rowTall + GAP; rowTall = 0; }
    x += rand() * GAP * 2;
    const body = Bodies.rectangle(x + bw / 2, floor - bh / 2 - 1, w + MARGIN * 2, h + MARGIN * 2, { angle, friction: 0.9, frictionStatic: 1, restitution: 0, density: QUOTE_DENSITY });
    bodies[i] = { body, w, h, k };
    x += bw + GAP;
    rowTall = Math.max(rowTall, bh);
  }
  Composite.add(engine.world, bodies.map((b) => b.body));
  for (let n = 0; n < SETTLE_STEPS; n++) Engine.update(engine, STEP);
  const top = Math.min(...bodies.map((b) => b.body.bounds.min.y));
  return { top, items: bodies.map(({ body, w, h, k }) => ({ x: body.position.x, y: body.position.y, a: body.angle, w, h, k })) };
}

// Scale the heap to cover its share of the screen, shrinking until the whole of it is on screen.
export function layoutPile(base, W, H) {
  const area = base.reduce((n, b) => n + b.w * b.h, 0);
  let scale = Math.sqrt(((W < 760 ? FILL.narrow : FILL.wide) * W * H) / area);
  let result = null;
  for (let t = 0; t < FIT_TRIES; t++, scale *= SHRINK) {
    result = settle(base, W, H, scale);
    if (result.top >= GAP) break;
  }
  return result.items;
}

function put(el, { x, y, a, w, h }) {
  el.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${a}rad)`;
}

export function place(quoteEls, items) {
  quoteEls.forEach((q, i) => {
    q.style.setProperty('--k', items[i].k);
    put(q, items[i]);
  });
}
