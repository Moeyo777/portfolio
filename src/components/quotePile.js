import Matter from 'matter-js';

// The heap of quotes at the end of the About reel, and the fall that knocks it down.
// Both are real 2D physics (matter-js): the heap is dropped and left to settle once per screen size,
// so no two quotes overlap; on cue, the My Man pieces fall into it, the floor gives way and it all tumbles out.
const { Engine, Bodies, Body, Composite, Events } = Matter;

const STEP = 1000 / 60;
const SETTLE_STEPS = 420;
const FILL = { wide: 0.5, narrow: 0.6 }; // share of the screen the heap covers; phones fill more to keep text legible
const GAP = 14; // px between quotes as they are first laid in rows
const TILT = 0.32; // radians either way a quote may start at
const MARGIN = 5; // px of invisible padding round each quote body, so resting quotes never touch or sink into each other
const FIT_TRIES = 5;
const SHRINK = 0.9;
const DROP_SPEED = 30; // px per step the falling pieces bring in
const PIECE_DENSITY = 0.03; // heavy, so they scatter the light quotes
const QUOTE_DENSITY = 0.0012;
const RIPPLE = 3.4; // px per ms the break-up spreads from the point of impact
const KICK = 6; // px per step a quote is flung as it breaks loose
const SPIN = 0.16;
const FALL_GRAVITY = 0.003; // matter-js default is 0.001; three times that reads as a hard fall at screen scale
const FADE_AT_MS = 650;
const DONE_MS = 1450;
const NO_HIT_MS = 1400; // if nothing lands by then, collapse anyway

// Small seeded random, so the heap looks the same on every visit.
function random(seed) {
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

// pieces: [{ el, x, y, w, h, round }] in the heap's coordinates (they start above it, off screen).
// The heap is held in place until something lands; from the point of impact outwards each quote breaks loose
// with a small kick, so it crumbles one by one instead of dropping as a block. Returns a stop function.
export function collapse({ layer, quoteEls, items, pieces, W, H, onDone }) {
  const engine = Engine.create({ positionIterations: 8, velocityIterations: 6 });
  engine.gravity.scale = FALL_GRAVITY;
  const quotes = items.map((it) => {
    const body = Bodies.rectangle(it.x, it.y, it.w + MARGIN * 2, it.h + MARGIN * 2, { angle: it.a, friction: 0.4, restitution: 0.2, density: QUOTE_DENSITY });
    Body.setStatic(body, true); // held until its turn to fall
    return body;
  });
  const rand = random(5);
  const falling = pieces.map((p) => {
    const opts = { friction: 0.3, restitution: 0.35, density: PIECE_DENSITY };
    const body = p.round ? Bodies.circle(p.x, p.y, p.w / 2, opts) : Bodies.rectangle(p.x, p.y, p.w, p.h, opts);
    Body.setVelocity(body, { x: (rand() - 0.5) * 4, y: DROP_SPEED });
    Body.setAngularVelocity(body, (rand() - 0.5) * 0.08);
    put(p.el, { x: p.x, y: p.y, a: 0, w: p.w, h: p.h }); // in place before the first frame, never at the corner
    return body;
  });
  Composite.add(engine.world, [...quotes, ...falling]);

  const start = performance.now();
  let hitAt = null;
  let impact = { x: W / 2, y: 0 };
  const onHit = (at) => { if (hitAt === null) { hitAt = performance.now(); if (at) impact = at; } };
  Events.on(engine, 'collisionStart', (e) => {
    const pair = e.pairs.find((p) => falling.includes(p.bodyA) || falling.includes(p.bodyB));
    if (pair) onHit(pair.collision.supports?.[0] ?? pair.bodyA.position);
  });

  // A quote breaks loose once the ripple from the impact (RIPPLE px per ms) reaches it.
  const released = items.map(() => false);
  const release = (i) => {
    const b = quotes[i];
    Body.setStatic(b, false);
    const away = Math.sign(b.position.x - impact.x) || 1;
    Body.setVelocity(b, { x: away * (2 + rand() * KICK) , y: -rand() * KICK * 0.5 });
    Body.setAngularVelocity(b, (rand() - 0.5) * SPIN);
    released[i] = true;
  };

  let raf = 0, last = start, fading = false;
  const frame = (now) => {
    const dt = Math.min(now - last, STEP * 2);
    last = now;
    if (hitAt === null && now - start > NO_HIT_MS) onHit();
    if (hitAt !== null) {
      const since = now - hitAt;
      for (let i = 0; i < quotes.length; i++) {
        if (!released[i] && since * RIPPLE >= Math.hypot(items[i].x - impact.x, items[i].y - impact.y)) release(i);
      }
      if (!fading && since > FADE_AT_MS) { layer.classList.add('fading'); fading = true; }
      if (since > DONE_MS) { onDone(); return; }
    }
    Engine.update(engine, dt);
    quotes.forEach((b, i) => put(quoteEls[i], { x: b.position.x, y: b.position.y, a: b.angle, w: items[i].w, h: items[i].h }));
    falling.forEach((b, i) => put(pieces[i].el, { x: b.position.x, y: b.position.y, a: b.angle, w: pieces[i].w, h: pieces[i].h }));
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); Engine.clear(engine); };
}
