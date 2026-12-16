import Matter from 'matter-js';
import { MARGIN, QUOTE_DENSITY, random, place } from './quotePile.js';
import { inkRows, chooseSlots } from './towerSlots.js';

// The end of the About reel, start to finish. The My Man letters drop one by one and punch through the heap of
// quotes; what is left slides into the holes and drains out through the floor; everything that comes down stacks
// up, row by row from the bottom, into the VIBE CODER of the next opening; a short glitch swaps the bricks for the
// real words. Positions are in the heap section's own coordinates, so the camera can scroll underneath.
const { Engine, Bodies, Body, Composite, Events, Query, Sleeping } = Matter;

const STEP = 1000 / 60;
const GRAVITY = 0.003; // matter-js default is 0.001; three times that reads as a hard fall at screen scale
const CAMERA_OUT_AT_MS = 1000; // the screen holds still where the scroll stopped, then follows the pieces down to the opening
const CAMERA_OUT_MS = 900;
const RELEASE_EVERY_MS = 22; // one letter after another
const DROP_SPEED = 9; // px per step a letter leaves at
const SPREAD = 3; // px per step of sideways drift, so the holes spread out
const KNOCK = 0.55; // share of the hitter's speed a struck quote takes with it
const SPIN = 0.18;
const FACE_AT = 8; // the avatar drops after this many letters
const FLOOR_TILES = 12;
const DRAIN_AT_MS = 1250; // the floor gives way, outwards from the holes
const DRAIN_STEP_MS = 30;
const LET_GO_AT_MS = 1800; // whatever is still up there falls straight through
const ARRIVE_BELOW = 24; // px under the heap's floor where a piece starts flying to its brick
const FLIGHT_G = 0.004; // px per ms², the pull on a spare falling out of sight
const FLIGHT_MS = [320, 620];
const FLIGHT_MS_PER_PX = 0.45;
const LAND_FROM = 70; // px above its brick a piece comes down from, so it lands on the stack rather than sliding in
const SETTLE_MS = 240; // the squash and wobble after landing
const SQUASH = 0.16;
const BRICK_GAP = 2;
const USE_SHARE = 0.9; // share of the pieces the tower is planned with; the spares fall away, so a straggler never leaves a hole
const BUILD_BY_MS = 3000;
const HOLD_MS = 350; // the finished tower stands this long before the glitch
const GLITCH_MS = 460;
const GLITCH_TICK_MS = 40;
const WATCHDOG_MS = 7000; // whatever happens, the scroll is handed back by then
const HEAP = 0x1, FLOOR = 0x2, DROP = 0x4;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const easeOut = (u) => 1 - (1 - u) ** 3;
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const bezier = (p0, p1, p2, p3, u) => (1 - u) ** 3 * p0 + 3 * (1 - u) ** 2 * u * p1 + 3 * (1 - u) * u * u * p2 + u ** 3 * p3;
const draw = (el, x, y, a, w, h, sx = 1, sy = 1) => {
  el.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${a}rad) scale(${sx}, ${sy})`;
};

// Runs the whole sequence; the scroll must already be locked. Returns a function that ends it at once, tidied up.
export function runFall({ scroller, pile, quoteEls, items, driftPx, onDone }) {
  const copy = pile.closest('.reel-copy');
  const next = copy.nextElementSibling;
  const hero = next.querySelector('.reel-hero');
  const big = hero.querySelector('.reel-big');
  const layer = pile.querySelector('.pile-layer');
  const origin = pile.getBoundingClientRect();
  const W = pile.clientWidth, H = pile.clientHeight;
  const view = scroller.getBoundingClientRect().top;
  const from = scroller.scrollTop;
  const atHeap = from + origin.top - view;
  const atHero = from + next.getBoundingClientRect().top - view;
  const rand = random(23);

  pile.classList.add('falling');
  hero.classList.add('building');
  const quotes = items.map((it, i) => ({ el: quoteEls[i], w: it.w, h: it.h, x: it.x, y: it.y, a: it.a, state: 'heap' }));
  const { letters, sources } = cutLetters(copy, layer, origin);
  // where each hero word will stand once the camera stops on the opening (its line's client top then)
  const settled = (word, line) => driftPx(word, view + line.top - origin.top - (atHero - atHeap), line.height, scroller.clientHeight) ?? 0;
  const { slots } = planTower(next, origin, W, settled, [...quotes, ...letters.filter((p) => !p.round)]);
  const rows = Math.max(0, ...slots.map((s) => s.row)) + 1;
  const freeInRow = Array.from({ length: rows }, (_, r) => slots.filter((s) => s.row === r).length);
  let lowRow = 0;
  const pieces = [...quotes, ...letters];

  // Physics: the heap rests asleep on a floor of tiles; letters are sensors that knock out whatever they touch.
  const engine = Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 6 });
  engine.gravity.scale = GRAVITY;
  const edge = { isStatic: true, collisionFilter: { category: FLOOR, mask: HEAP } };
  const tileW = W / FLOOR_TILES;
  const tiles = Array.from({ length: FLOOR_TILES }, (_, k) => Bodies.rectangle((k + 0.5) * tileW, H + 50, tileW + 1, 100, edge));
  Composite.add(engine.world, [...tiles, Bodies.rectangle(-50, H, 100, H * 12, edge), Bodies.rectangle(W + 50, H, 100, H * 12, edge)]);
  for (const q of quotes) {
    q.body = Bodies.rectangle(q.x, q.y, q.w + MARGIN * 2, q.h + MARGIN * 2, {
      angle: q.a, friction: 0.3, frictionStatic: 0.6, restitution: 0.1, density: QUOTE_DENSITY,
      collisionFilter: { category: HEAP, mask: HEAP | FLOOR | DROP },
    });
  }
  Composite.add(engine.world, quotes.map((q) => q.body));
  quotes.forEach((q) => Sleeping.set(q.body, true));
  const ofBody = new Map(quotes.map((q) => [q.body, q]));

  const wake = (b, pad) => {
    const region = { min: { x: b.min.x - pad, y: b.min.y - pad }, max: { x: b.max.x + pad, y: b.max.y + pad } };
    const resting = quotes.filter((q) => q.state === 'heap').map((q) => q.body);
    for (const body of Query.region(resting, region)) Sleeping.set(body, false);
  };
  // Knocked out: it stops touching anything and drops through, and its neighbours wake to slide into the hole.
  const knock = (q, speed) => {
    q.state = 'fall';
    Sleeping.set(q.body, false);
    q.body.collisionFilter.mask = 0;
    Body.setVelocity(q.body, { x: q.body.velocity.x + (rand() - 0.5) * 4, y: Math.max(speed * KNOCK, 4) });
    Body.setAngularVelocity(q.body, (rand() - 0.5) * SPIN);
    wake(q.body.bounds, 60);
  };
  const openTile = (k) => {
    if (!tiles[k]) return;
    Composite.remove(engine.world, tiles[k]);
    tiles[k] = null;
    wake({ min: { x: k * tileW, y: -H }, max: { x: (k + 1) * tileW, y: H } }, 30);
  };
  Events.on(engine, 'collisionStart', (e) => {
    for (const { bodyA, bodyB } of e.pairs) {
      const hitter = ofBody.get(bodyA)?.letter ? bodyA : ofBody.get(bodyB)?.letter ? bodyB : null;
      const struck = ofBody.get(hitter === bodyA ? bodyB : bodyA);
      if (hitter && struck?.state === 'heap') knock(struck, hitter.velocity.y);
    }
  });

  const order = letters.filter((p) => !p.round).sort(() => rand() - 0.5);
  order.splice(FACE_AT, 0, ...letters.filter((p) => p.round)); // early, so it has fallen past before the tower stands
  const release = (p) => {
    const opts = { isSensor: true, frictionAir: 0, angle: p.a, collisionFilter: { category: DROP, mask: HEAP } };
    p.body = p.round ? Bodies.circle(p.x, p.y, p.w / 2, opts) : Bodies.rectangle(p.x, p.y, p.w, p.h, opts);
    Body.setVelocity(p.body, { x: (rand() - 0.5) * SPREAD * 2, y: DROP_SPEED });
    Body.setAngularVelocity(p.body, (rand() - 0.5) * SPIN);
    Composite.add(engine.world, p.body);
    ofBody.set(p.body, p);
    p.state = 'fall';
  };

  // The tower: a piece that has fallen clear takes the best-sized free brick in the lowest two unfinished rows.
  const take = (aspect, h) => {
    while (lowRow < rows && freeInRow[lowRow] === 0) lowRow++;
    let best = null, cost = Infinity;
    for (const s of slots) {
      if (s.taken || s.row > lowRow + 1) continue;
      const c = Math.abs(Math.log(s.w / (aspect * h)));
      if (c < cost) { best = s; cost = c; }
    }
    if (best) { best.taken = true; freeInRow[best.row]--; }
    return best;
  };
  const arrive = (p, t) => {
    const b = p.body;
    Composite.remove(engine.world, b);
    const vy = Math.max(0, b.velocity.y) / STEP; // px per ms
    const flight = { start: t, x0: b.position.x, y0: b.position.y, a0: wrapAngle(b.angle), vx: b.velocity.x / STEP, vy, spin: b.angularVelocity / STEP };
    const slot = p.round || !slots.length ? null : take(p.w / p.h, slots[0].h);
    if (!slot) { // a spare: it falls on out of sight
      p.state = 'spare';
      p.flight = flight;
      p.el.style.transition = 'opacity 0.3s ease-out';
      p.el.style.opacity = '0';
      return;
    }
    const T = clamp(FLIGHT_MS[0] + Math.hypot(slot.x - flight.x0, slot.y - flight.y0) * FLIGHT_MS_PER_PX, FLIGHT_MS[0], FLIGHT_MS[1]);
    p.state = 'fly';
    // a curve that leaves with the speed the piece fell at and comes down onto its brick from above
    p.flight = { ...flight, T, slot, cx: flight.x0 + (flight.vx * T) / 3, cy: flight.y0 + (vy * T) / 3, lx: slot.x, ly: slot.y - LAND_FROM };
  };
  const fly = (p, t) => {
    const f = p.flight, s = f.slot, u = clamp((t - f.start) / f.T, 0, 1), e = easeOut(u);
    const sx = (s.w - BRICK_GAP) / p.w, sy = (s.h - BRICK_GAP) / p.h;
    if (u < 1) {
      const a = (f.a0 + f.spin * (t - f.start) * (1 - u)) * (1 - e); // keeps tumbling, then rights itself on the way down
      draw(p.el, bezier(f.x0, f.cx, f.lx, s.x, u), bezier(f.y0, f.cy, f.ly, s.y, u), a, p.w, p.h, 1 + (sx - 1) * e, 1 + (sy - 1) * e);
      return;
    }
    if (p.state === 'fly') { p.state = 'land'; p.landAt = t; p.el.classList.add(s.look); }
    const k = Math.min(1, (t - p.landAt) / SETTLE_MS);
    const d = k === 1 ? 0 : Math.exp(-5 * k) * Math.cos(11 * k); // a damped bounce: squashed on impact, springing back
    const h = s.h - BRICK_GAP;
    draw(p.el, s.x, s.y + (SQUASH * d * h) / 2, 0, p.w, p.h, sx * (1 + SQUASH * 0.5 * d), sy * (1 - SQUASH * d));
    if (k === 1) p.state = 'set';
  };
  const drift = (p, t) => {
    const f = p.flight, dt = t - f.start;
    draw(p.el, f.x0 + f.vx * dt, f.y0 + f.vy * dt + (FLIGHT_G * dt * dt) / 2, f.a0, p.w, p.h);
  };

  const camera = (t) => {
    scroller.scrollTop = from + (atHero - from) * easeInOut(clamp((t - CAMERA_OUT_AT_MS) / CAMERA_OUT_MS, 0, 1));
  };

  // Hacked for a moment: the bricks jitter and flicker out while the real words cut in, in slices.
  let glitchAt = 0, lastTick = -1;
  const glitch = (t) => {
    const u = (t - glitchAt) / GLITCH_MS;
    if (u >= 1) return false;
    const tick = Math.floor((t - glitchAt) / GLITCH_TICK_MS);
    if (tick === lastTick) return true;
    lastTick = tick;
    const r = random(tick + 7);
    const calm = 1 - u;
    layer.style.opacity = r() < 0.35 + u * 0.6 ? String(0.15 * calm) : '1';
    layer.style.transform = `translateX(${Math.round((r() - 0.5) * 36 * calm)}px)`;
    big.style.visibility = r() < 0.25 + u ? 'visible' : 'hidden';
    const cut = r() * 80;
    big.style.clipPath = r() < 0.5 ? `inset(${cut}% 0 ${Math.max(0, 65 - cut)}% 0)` : '';
    const dx = Math.round((r() - 0.5) * 20 * calm);
    big.style.transform = `translateX(${dx}px) skewX(${((r() - 0.5) * 12 * calm).toFixed(1)}deg)`;
    big.style.filter = `drop-shadow(${-dx}px 0 rgba(255,255,255,0.5)) drop-shadow(${dx}px 0 rgba(130,130,130,0.6))`; // echoes the outline, never fills it
    return true;
  };

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    clearTimeout(watchdog);
    Events.off(engine);
    Engine.clear(engine);
    letters.forEach((p) => p.el.remove());
    sources.forEach((s) => { s.style.visibility = ''; });
    quotes.forEach((q) => { q.el.style.opacity = ''; q.el.style.transition = ''; q.el.classList.remove('brick-solid', 'brick-line'); });
    place(quoteEls, items);
    layer.style.opacity = '';
    layer.style.transform = '';
    for (const k of ['visibility', 'clipPath', 'transform', 'filter']) big.style[k] = '';
    pile.classList.remove('falling');
    hero.classList.remove('building');
    scroller.scrollTop = atHero;
    const reveals = [...hero.querySelectorAll('[data-reveal]')]; // play the kicker and lead in again
    reveals.forEach((n) => n.classList.remove('in'));
    void hero.offsetWidth;
    reveals.forEach((n) => n.classList.add('in'));
    onDone();
  };

  const start = performance.now();
  let last = start, raf = 0, dropped = 0, drained = false, letGo = false, phase = 'fall', builtAt = Infinity;
  const drainQueue = [];
  const frame = (now) => {
    if (done) return; // ended early (watchdog, panel closed): draw nothing more
    try {
      const t = now - start;
      if (phase === 'glitch') {
        if (glitch(t)) raf = requestAnimationFrame(frame);
        else finish();
        return;
      }
      camera(t);
      while (dropped < order.length && t >= dropped * RELEASE_EVERY_MS) release(order[dropped++]);
      if (!drained && t >= DRAIN_AT_MS) {
        drained = true;
        const open = tiles.flatMap((tile, k) => (tile ? [] : [k]));
        const gap = (k) => (open.length ? Math.min(...open.map((o) => Math.abs(o - k))) : Math.abs(k - (FLOOR_TILES - 1) / 2));
        tiles.flatMap((tile, k) => (tile ? [k] : [])).sort((a, b) => gap(a) - gap(b))
          .forEach((k, n) => drainQueue.push({ at: DRAIN_AT_MS + n * DRAIN_STEP_MS, k }));
      }
      while (drainQueue.length && drainQueue[0].at <= t) openTile(drainQueue.shift().k);
      if (!letGo && t >= LET_GO_AT_MS) {
        letGo = true;
        quotes.filter((q) => q.state === 'heap').forEach((q) => knock(q, 0));
      }
      Engine.update(engine, Math.min(now - last, STEP)); // matter-js wants steps of a frame or less
      last = now;
      for (const p of letters) {
        if (p.state === 'fall' && !p.holed && p.body.position.y > H) {
          p.holed = true;
          openTile(clamp(Math.floor(p.body.position.x / tileW), 0, FLOOR_TILES - 1));
        }
      }
      for (const p of pieces) {
        if ((p.state === 'heap' || p.state === 'fall') && p.body.position.y > H + ARRIVE_BELOW) arrive(p, t);
        if (p.state === 'heap' || p.state === 'fall') draw(p.el, p.body.position.x, p.body.position.y, p.body.angle, p.w, p.h);
        else if (p.state === 'fly' || p.state === 'land') fly(p, t);
        else if (p.state === 'spare') drift(p, t);
      }
      if (builtAt === Infinity && slots.every((s) => s.taken) && !pieces.some((p) => p.state === 'fly' || p.state === 'land')) builtAt = t;
      if (t >= Math.max(builtAt, CAMERA_OUT_AT_MS + CAMERA_OUT_MS) + HOLD_MS || t >= BUILD_BY_MS) {
        pieces.filter((p) => p.state === 'fly' || p.state === 'land').forEach((p) => { p.landAt = -Infinity; p.state = 'land'; p.el.classList.add(p.flight.slot.look); fly(p, Infinity); });
        scroller.scrollTop = atHero;
        phase = 'glitch';
        glitchAt = t;
      }
      raf = requestAnimationFrame(frame);
    } catch (err) {
      finish();
      throw err;
    }
  };
  raf = requestAnimationFrame(frame);
  const watchdog = setTimeout(finish, WATCHDOG_MS);
  return finish;
}

// Copies of every letter in the My Man section (and the avatar), laid exactly over the originals, which hide.
function cutLetters(copy, layer, origin) {
  const letters = [], sources = [];
  const add = (el, r, a = 0, round = false) => {
    layer.append(el);
    const p = { el, w: r.width, h: r.height, x: r.left + r.width / 2 - origin.left, y: r.top + r.height / 2 - origin.top, a, round, letter: true, state: 'wait' };
    draw(el, p.x, p.y, a, p.w, p.h);
    letters.push(p);
  };
  const hide = (node) => { node.style.visibility = 'hidden'; sources.push(node); };
  const range = document.createRange();
  for (const sel of ['.reel-kicker', '.man-name', '.man-go']) {
    const node = copy.querySelector(`.reel-man ${sel}`);
    const text = node.firstChild;
    const cs = getComputedStyle(node);
    for (let i = 0; i < text.length; i++) {
      if (!text.data[i].trim()) continue;
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      const r = range.getBoundingClientRect();
      if (r.width) add(letterEl(text.data[i], cs, cs.fontSize, cs.color, r.width, r.height), r);
    }
    hide(node);
  }
  const ring = copy.querySelector('.man-ring text');
  const ctm = ring.getScreenCTM(); // its own units to the screen, spin included
  const scale = Math.hypot(ctm.a, ctm.b), turn = Math.atan2(ctm.b, ctm.a);
  const cs = getComputedStyle(ring);
  const size = parseFloat(cs.fontSize) * scale;
  const chars = ring.textContent;
  for (let i = 0; i < ring.getNumberOfChars(); i++) {
    if (!chars[i].trim()) continue;
    const box = ring.getExtentOfChar(i);
    const c = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2).matrixTransform(ctm);
    const w = ring.getSubStringLength(i, 1) * scale, h = size * 1.2;
    const r = { left: c.x - w / 2, top: c.y - h / 2, width: w, height: h };
    add(letterEl(chars[i], cs, `${size}px`, cs.fill, w, h), r, (ring.getRotationOfChar(i) * Math.PI) / 180 + turn);
  }
  hide(ring);
  const img = copy.querySelector('.man-ring img');
  const face = img.cloneNode();
  face.className = 'piece piece-face';
  face.removeAttribute('loading');
  const r = img.getBoundingClientRect();
  Object.assign(face.style, { width: `${r.width}px`, height: `${r.height}px` });
  add(face, r, 0, true);
  hide(img);
  return { letters, sources };
}

function letterEl(ch, cs, size, color, w, h) {
  const el = document.createElement('span');
  el.className = 'piece piece-letter';
  el.textContent = ch;
  Object.assign(el.style, {
    width: `${w}px`, height: `${h}px`, lineHeight: `${h}px`, color,
    fontFamily: cs.fontFamily, fontWeight: cs.fontWeight, fontSize: size, textTransform: cs.textTransform,
  });
  return el;
}

// Bricks inside the next opening's words, drawn from their real font, where they will stand when the camera stops.
function planTower(next, origin, W, settled, pieces) {
  const boxes = [...next.querySelectorAll('.reel-big [data-drift]')].map((el) => {
    const r = el.getBoundingClientRect();
    const now = new DOMMatrix(getComputedStyle(el).transform).m41;
    return { el, left: r.left - now + settled(el, el.parentElement.getBoundingClientRect()) - origin.left, top: r.top - origin.top, height: r.height };
  });
  const top = Math.floor(Math.min(...boxes.map((b) => b.top))) - 8;
  const height = Math.ceil(Math.max(...boxes.map((b) => b.top + b.height))) + 8 - top;
  const width = Math.ceil(W);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const cuts = [];
  for (const b of boxes) {
    const cs = getComputedStyle(b.el);
    const text = b.el.textContent.toUpperCase();
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    ctx.letterSpacing = cs.letterSpacing;
    const m = ctx.measureText(text);
    const lead = (b.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    ctx.fillText(text, b.left, b.top - top + lead + m.fontBoundingBoxAscent);
    for (let k = 1; k < text.length; k++) cuts.push({ x: b.left + ctx.measureText(text.slice(0, k)).width, y0: b.top - top, y1: b.top - top + b.height });
  }
  const cutsAt = (y) => cuts.filter((c) => y >= c.y0 && y < c.y1).map((c) => c.x);
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const alpha = new Uint8Array(width * height).map((_, i) => rgba[i * 4 + 3]);
  const aspects = pieces.map((p) => p.w / p.h);
  const { slots, h } = chooseSlots((rh) => inkRows(alpha, width, height, rh, cutsAt), aspects, Math.floor(pieces.length * USE_SHARE), 4, height / 2);
  const split = boxes[0].top + boxes[0].height; // bricks above it build the solid first word, below it the outlined second
  return { slots: slots.map((s) => ({ ...s, y: s.y + top, look: s.y + top < split ? 'brick-solid' : 'brick-line' })), h };
}
