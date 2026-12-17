import Matter from 'matter-js';
import { MARGIN, QUOTE_DENSITY, random, place } from './quotePile.js';
import { wordRows, withProps, chooseSlots } from './towerSlots.js';
import { at, aim, dragOf, fallTime, speedY } from './towerFlight.js';

// The end of the About reel, start to finish. The My Man letters drop one by one and punch through the heap of
// quotes, the floor gives way and the heap comes down, while the camera pulls back to take in the whole fall.
// Everything lands, bottom row first, on a tower in the shape of the next opening's VIBE CODER, with grey props
// under whatever would hang over air. Each piece flies under the same gravity, slowed by drag for its size, from the
// moment something knocks it loose, with the launch speed that brings it down on its brick after the bricks it rests
// on. Once the tower stands the props tip away backwards, the camera comes in on the words, and a short glitch swaps
// the bricks for the real words. Positions are in the heap section's own coordinates; the camera is a transform
// over the reel's copies.
const { Engine, Bodies, Body, Composite, Events, Query, Sleeping } = Matter;

const STEP = 1000 / 60;
const GRAVITY = 0.003; // px/ms²: matter-js's gravity scale is in the same unit, so the heap and the flights share one g
const RELEASE_EVERY_MS = 65; // one letter after another
const DROP_SPEED = 9 / STEP; // px/ms a letter leaves at
const SPREAD = 3 / STEP; // px/ms of sideways drift, so the holes spread out
const KNOCK = 0.55; // share of the hitter's speed a struck quote takes with it
const SPIN = 0.18 / STEP; // rad/ms
const FACE_AT = 8; // the avatar drops after this many letters
const FLOOR_TILES = 12;
const DRAIN_AT_MS = 2400; // the floor gives way, outwards from the holes
const DRAIN_STEP_MS = 90;
const LET_GO_AT_MS = 4000; // whatever is still up there is shaken loose
const MIN_FLIGHT_MS = 220;
const SET_GAP_MS = 15; // a brick comes down at least this long after the bricks it rests on
const MAX_TOSS = 0.9; // px/ms a launch may slow a piece by, or throw it up, so it lands after the bricks under it
const ASPECT_COST = 0.35; // px/ms of launch change worth one e-fold of mismatch between piece and brick shape
const ROW_COST = 0.01;
const LAND_TILT = 0.07; // rad a piece may land off flat before it rocks down
const HEAVY_PX = 170; // size (√area) from which a piece counts as fully heavy
const BOUNCE = [0.2, 0.04]; // share of its landing speed a light / heavy piece bounces back up with
const SETTLE_MS = 260;
const SQUASH = 0.18;
const JOLT_MS = 260; // a brick landing shakes the bricks it lands on
const BRICK_GAP = 2;
const USE_SHARE = 0.9; // share of the pieces the tower is planned with; the spares fall on past it
const BUILD_BY_MS = 6500;
const PROPS_AFTER_MS = 300; // the finished tower stands this long before the props come away
const PROP_SPREAD_MS = 260;
const TIP = 0.0016; // deg/ms²: a prop tips over backwards, faster and faster, flat in about a third of a second
const PROP_FADE = 'opacity 0.3s ease-in';
const RETURN_MS = 600; // a scroll that ran past the stop eases back to it first
const ZOOM_OUT_AT_MS = 350;
const ZOOM_OUT_MS = 1500;
const ZOOM_IN_AFTER_MS = 420; // after the props start to go
const ZOOM_IN_MS = 1000;
const ZOOM = [0.4, 0.72]; // how far the camera may pull back
const CLOSE_AT_MS = 2600; // once the heap is mostly down, the camera eases towards the tower
const CLOSE_MS = 1800;
const CLOSE_ZOOM = 0.62;
const HOLD_MS = 350; // the words stand this long before the glitch
const GLITCH_MS = 460;
const GLITCH_TICK_MS = 40;
const WATCHDOG_MS = 13000; // whatever happens, the scroll is handed back by then
const HEAP = 0x1, FLOOR = 0x2, DROP = 0x4;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const smooth = (u) => u * u * (3 - 2 * u);
const draw = (el, x, y, a, w, h, sx = 1, sy = 1) => {
  el.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${a}rad) scale(${sx}, ${sy})`;
};

// Runs the whole sequence; the scroll must already be locked. Returns a function that ends it at once, tidied up.
// stopAt: the scrollTop the fall is framed for; the page may have run past it, and the camera eases back.
export function runFall({ scroller, pile, quoteEls, items, driftPx, stopAt, onDone }) {
  const copy = pile.closest('.reel-copy');
  const next = copy.nextElementSibling;
  const hero = next.querySelector('.reel-hero');
  const big = hero.querySelector('.reel-big');
  const layer = pile.querySelector('.pile-layer');
  const origin = pile.getBoundingClientRect();
  const W = pile.clientWidth, H = pile.clientHeight;
  const V = scroller.clientHeight, VW = scroller.clientWidth;
  const view = scroller.getBoundingClientRect().top;
  const from = scroller.scrollTop;
  const atHeap = from + origin.top - view;
  const atHero = from + next.getBoundingClientRect().top - view;
  const copies = [...scroller.querySelectorAll('.reel-copy')];
  const copyTops = copies.map((c) => from + c.getBoundingClientRect().top - view);
  const rand = random(23);

  pile.classList.add('falling');
  copy.classList.add('reel-front'); // the falling pieces pass over the next copy
  hero.classList.add('building');
  const quotes = items.map((it, i) => ({ el: quoteEls[i], w: it.w, h: it.h, x: it.x, y: it.y, a: it.a, state: 'heap' }));
  const { letters, sources } = cutLetters(copy, layer, origin);
  // where each hero word will stand once the camera stops on the opening (its line's client top then)
  const settled = (word, line) => driftPx(word, view + line.top - origin.top - (atHero - atHeap), line.height, scroller.clientHeight) ?? 0;
  const { slots } = planTower(next, origin, W, settled, [...quotes, ...letters.filter((p) => !p.round)]);
  for (const s of slots) { // the bricks in the row below that it rests on
    s.below = slots.filter((o) => o.row === s.row - 1 && o.x - o.w / 2 < s.x + s.w / 2 - 1 && o.x + o.w / 2 > s.x - s.w / 2 + 1);
  }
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
  const openTile = (k) => {
    if (!tiles[k]) return;
    Composite.remove(engine.world, tiles[k]);
    tiles[k] = null;
    wake({ min: { x: k * tileW, y: -H }, max: { x: (k + 1) * tileW, y: H } }, 30);
  };
  // A letter passing through a quote knocks it out; the knock is taken after the step, outside matter-js's loop.
  Events.on(engine, 'collisionStart', (e) => {
    for (const { bodyA, bodyB } of e.pairs) {
      const hitter = ofBody.get(bodyA)?.letter ? bodyA : ofBody.get(bodyB)?.letter ? bodyB : null;
      const struck = ofBody.get(hitter === bodyA ? bodyB : bodyA);
      if (hitter && struck?.state === 'heap') struck.hit = Math.max(struck.hit ?? 0, hitter.velocity.y / STEP);
    }
  });

  // The brick a piece goes to: one whose bricks below are all spoken for, reached with the smallest change to the
  // way it was already going, landing after them. Null if none can be reached: it falls on past the tower.
  const choose = (p, f, t) => {
    let best = null, cost = Infinity;
    const shape = p.w / p.h;
    for (const s of slots) {
      if (s.taken || s.below.some((b) => !b.taken)) continue;
      const ready = s.below.reduce((m, b) => Math.max(m, b.landAt + SET_GAP_MS), t + MIN_FLIGHT_MS) - t;
      const T = Math.max(fallTime(f, s.y), ready);
      if (!Number.isFinite(T)) continue;
      const v = aim(f, s.x, s.y, T);
      if (v.vy < f.vy - MAX_TOSS) continue;
      const c = Math.hypot(v.vx - f.vx, v.vy - f.vy) + ASPECT_COST * Math.abs(Math.log(s.w / (shape * s.h))) + ROW_COST * s.row;
      if (c < cost) { cost = c; best = { slot: s, T, ...v }; }
    }
    return best;
  };
  // Knocked loose: from here on the piece flies on its own (letters stay in the world as sensors, driven by it).
  // A letter first falls free, and only takes its brick where it punches through the heap's floor, the height
  // where every other piece takes its own, so they come down in the order they took them.
  const launch = (p, t, { x, y }, vx, vy, a0, spin, aimed = true) => {
    if (!p.letter) Composite.remove(engine.world, p.body);
    const f = { at: t, x0: x, y0: y, vx, vy, k: dragOf(p.w, p.h), g: GRAVITY, a0, spin };
    if (!aimed) { p.state = 'free'; p.f = f; return; }
    const pick = p.round ? null : choose(p, f, t);
    if (!pick) {
      p.state = 'spare';
      p.f = f;
      p.el.style.transition = 'opacity 0.5s ease-out 0.4s';
      p.el.style.opacity = '0';
      return;
    }
    const s = pick.slot;
    Object.assign(s, { taken: true, landAt: t + pick.T, piece: p });
    const tilt = (rand() - 0.5) * 2 * LAND_TILT;
    const turns = Math.round((a0 + spin * pick.T - tilt) / (2 * Math.PI)); // keeps its spin, and comes down near flat
    p.f = {
      ...f, vx: pick.vx, vy: pick.vy, T: pick.T, slot: s, tilt, spin: (tilt + turns * 2 * Math.PI - a0) / pick.T,
      sx: (s.w - BRICK_GAP) / p.w, sy: (s.h - BRICK_GAP) / p.h, heavy: clamp(Math.sqrt(p.w * p.h) / HEAVY_PX, 0, 1),
    };
    p.state = 'fly';
  };
  let stirred = false;
  const knock = (q, t, speed) => {
    if (!stirred) { // the first hit shakes the whole heap awake: from then on nothing rests in the air over a hole
      stirred = true;
      engine.enableSleeping = false;
      quotes.forEach((o) => { if (o.state === 'heap') Sleeping.set(o.body, false); });
    }
    launch(q, t, q.body.position, q.body.velocity.x / STEP + (rand() - 0.5) * 0.25, Math.max(speed * KNOCK, 0.24), q.body.angle, (rand() - 0.5) * SPIN);
  };

  const order = letters.filter((p) => !p.round).sort(() => rand() - 0.5);
  order.splice(FACE_AT, 0, ...letters.filter((p) => p.round)); // early, so it has fallen past before the tower stands
  const release = (p, t) => {
    const opts = { isSensor: true, frictionAir: 0, angle: p.a, collisionFilter: { category: DROP, mask: HEAP } };
    p.body = p.round ? Bodies.circle(p.x, p.y, p.w / 2, opts) : Bodies.rectangle(p.x, p.y, p.w, p.h, opts);
    Composite.add(engine.world, p.body);
    ofBody.set(p.body, p);
    p.inWorld = true;
    launch(p, t, p, (rand() - 0.5) * SPREAD * 2, DROP_SPEED, p.a, (rand() - 0.5) * SPIN, false);
  };

  // Drawing each state. A flight eases into its brick's size on the way down; a landing bounces by the piece's
  // weight (light pieces hop, heavy ones thud and shake what they land on), squashes and rocks flat.
  const brick = (p, dy = 0) => draw(p.el, p.f.slot.x, p.f.slot.y + dy, 0, p.w, p.h, p.f.sx, p.f.sy);
  const land = (p) => {
    const f = p.f;
    p.state = 'land';
    p.landAt = f.at + f.T;
    f.impact = speedY(f, f.T);
    p.el.classList.add(f.slot.prop ? 'brick-prop' : f.slot.look);
    for (const b of f.slot.below) if (b.piece) b.piece.jolt = { at: p.landAt, amp: (0.5 + 2.5 * f.heavy) * Math.min(1, f.impact / 1.5) };
  };
  const fly = (p, t) => {
    const f = p.f, dt = t - f.at;
    if (dt < f.T) {
      const q = at(f, dt), e = smooth(dt / f.T);
      draw(p.el, q.x, q.y, f.a0 + f.spin * dt, p.w, p.h, 1 + (f.sx - 1) * e, 1 + (f.sy - 1) * e);
      return;
    }
    if (p.state === 'fly') land(p);
    const s = f.slot, k = t - p.landAt;
    const up = (BOUNCE[0] + (BOUNCE[1] - BOUNCE[0]) * f.heavy) * f.impact;
    const hopMs = (2 * up) / GRAVITY;
    const hop = k < hopMs ? up * k - (GRAVITY * k * k) / 2 : 0;
    const squash = Math.min(SQUASH, f.impact * 0.08) * Math.exp(-k / 45) * Math.cos(k / 20);
    draw(p.el, s.x, s.y - hop + (squash * (s.h - BRICK_GAP)) / 2, f.tilt * Math.exp(-k / 70) * Math.cos(k / 30),
      p.w, p.h, f.sx * (1 + squash * 0.5), f.sy * (1 - squash));
    if (k >= Math.max(hopMs, SETTLE_MS)) { p.state = 'set'; brick(p); }
  };
  const shaken = (p, t) => {
    const k = t - p.jolt.at;
    if (k >= JOLT_MS) { p.jolt = null; brick(p); return; }
    if (k >= 0) brick(p, p.jolt.amp * Math.exp(-k / 60) * Math.sin(k / 14));
  };
  const spare = (p, t) => {
    const q = at(p.f, t - p.f.at);
    draw(p.el, q.x, q.y, p.f.a0 + p.f.spin * (t - p.f.at), p.w, p.h);
  };
  const tip = (p, t) => {
    const k = t - p.tipAt;
    if (k < 0) return;
    if (!p.fading) { p.fading = true; p.el.style.transition = PROP_FADE; p.el.style.opacity = '0'; }
    const s = p.f.slot, deg = Math.min(90, (TIP * k * k) / 2);
    p.el.style.transform = `translate(${s.x - p.w / 2}px, ${s.y - p.h / 2}px) perspective(${8 * s.h}px) rotateX(${deg}deg) scale(${p.f.sx}, ${p.f.sy})`;
  };

  // The camera: pulled back while the heap comes down, so the fall and the tower are on screen together, then in
  // again to where the opening stands. It is a transform on every copy, so the page itself never scrolls meanwhile.
  const was = { cy: from + V / 2, s: 1 }; // where the page actually stood
  const near = { cy: (stopAt ?? from) + V / 2, s: 1 };
  const home = { cy: atHero + V / 2, s: 1 };
  const top = atHeap - V * 0.15, bottom = atHero + V * 0.85; // the heap and the opening, and room to fall between
  const far = { cy: (top + bottom) / 2, s: clamp(V / (bottom - top), ZOOM[0], ZOOM[1]) };
  const close = { cy: atHero + V / 2, s: Math.max(far.s, CLOSE_ZOOM) };
  const mix = (a, b, u) => ({ cy: a.cy + (b.cy - a.cy) * u, s: a.s + (b.s - a.s) * u });
  let cam = near, back = null;
  const shoot = ({ cy, s }) => copies.forEach((c, i) => {
    c.style.transformOrigin = '0 0';
    c.style.transform = `translate(${(VW / 2) * (1 - s)}px, ${from + V / 2 - cy * s - copyTops[i] * (1 - s)}px) scale(${s})`;
  });
  const unshoot = () => copies.forEach((c) => { c.style.transform = ''; c.style.transformOrigin = ''; });
  const camera = (t) => {
    if (t < zoomInAt) {
      const start = mix(was, near, 1 - (1 - clamp(t / RETURN_MS, 0, 1)) ** 3);
      const out = mix(start, far, easeInOut(clamp((t - ZOOM_OUT_AT_MS) / ZOOM_OUT_MS, 0, 1)));
      cam = mix(out, close, easeInOut(clamp((t - CLOSE_AT_MS) / CLOSE_MS, 0, 1)));
    }
    else cam = mix(back ??= cam, home, easeInOut(clamp((t - zoomInAt) / ZOOM_IN_MS, 0, 1)));
    shoot(cam);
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
    quotes.forEach((q) => { q.el.style.opacity = ''; q.el.style.transition = ''; q.el.classList.remove('brick-solid', 'brick-line', 'brick-prop'); });
    place(quoteEls, items);
    layer.style.opacity = '';
    layer.style.transform = '';
    for (const k of ['visibility', 'clipPath', 'transform', 'filter']) big.style[k] = '';
    unshoot();
    pile.classList.remove('falling');
    copy.classList.remove('reel-front');
    hero.classList.remove('building');
    scroller.scrollTop = atHero;
    const reveals = [...hero.querySelectorAll('[data-reveal]')]; // play the kicker and lead in again
    reveals.forEach((n) => n.classList.remove('in'));
    void hero.offsetWidth;
    reveals.forEach((n) => n.classList.add('in'));
    onDone();
  };

  const start = performance.now();
  let last = start, raf = 0, dropped = 0, drained = false, letGo = false, phase = 'build';
  let propsAt = Infinity, zoomInAt = Infinity, homeAt = Infinity;
  const drainQueue = [];
  const step = (t, now) => {
    while (dropped < order.length && t >= dropped * RELEASE_EVERY_MS) release(order[dropped++], t);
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
      quotes.filter((q) => q.state === 'heap').forEach((q) => knock(q, t, 0));
    }
    for (const p of letters) { // the sensors go where their flights say, so they knock out what they pass
      if (!p.inWorld) continue;
      const dt = t - p.f.at, q = at(p.f, dt);
      if (q.y > H + 100) { Composite.remove(engine.world, p.body); p.inWorld = false; continue; }
      Body.setPosition(p.body, q);
      Body.setVelocity(p.body, { x: 0, y: speedY(p.f, dt) * STEP });
      if (!p.holed && q.y > H) {
        p.holed = true;
        openTile(clamp(Math.floor(q.x / tileW), 0, FLOOR_TILES - 1));
        const f = p.f, e = Math.exp(-f.k * dt);
        if (p.state === 'free') launch(p, t, q, f.vx * e, speedY(f, dt), f.a0 + f.spin * dt, f.spin);
      }
    }
    Engine.update(engine, Math.min(now - last, STEP)); // matter-js wants steps of a frame or less
    for (const q of quotes) {
      if (q.state !== 'heap') continue;
      if (q.hit !== undefined) knock(q, t, q.hit);
      else if (q.body.position.y > H) { // dropped through the open floor: on its own from here
        const v = q.body.velocity;
        launch(q, t, q.body.position, v.x / STEP, v.y / STEP, q.body.angle, q.body.angularVelocity / STEP);
      }
    }
  };
  const paint = (t) => {
    for (const p of pieces) {
      if (p.state === 'heap') draw(p.el, p.body.position.x, p.body.position.y, p.body.angle, p.w, p.h);
      else if (p.state === 'fly' || p.state === 'land') fly(p, t);
      else if (p.state === 'set' && p.jolt) shaken(p, t);
      else if (p.state === 'spare' || p.state === 'free') spare(p, t);
      else if (p.state === 'tip') tip(p, t);
    }
  };
  // The tower stands (or time is up): the props come away, then the camera comes in.
  const standUp = (t) => {
    for (const p of pieces) {
      if (p.state === 'fly' || p.state === 'land') { if (p.state === 'fly') land(p); p.state = 'set'; brick(p); }
    }
    propsAt = Math.max(t, ZOOM_OUT_AT_MS + ZOOM_OUT_MS) + PROPS_AFTER_MS;
    zoomInAt = propsAt + ZOOM_IN_AFTER_MS;
    homeAt = zoomInAt + ZOOM_IN_MS;
    phase = 'props';
  };
  const frame = (now) => {
    if (done) return; // ended early (watchdog, panel closed): draw nothing more
    try {
      const t = now - start;
      if (phase === 'glitch') {
        if (glitch(t)) raf = requestAnimationFrame(frame);
        else finish();
        return;
      }
      step(t, now);
      last = now;
      if (phase === 'build') {
        const built = slots.every((s) => s.taken) && !pieces.some((p) => p.state === 'fly' || p.state === 'land');
        if (built || t >= BUILD_BY_MS) standUp(t);
      }
      if (phase === 'props' && t >= propsAt) {
        for (const p of pieces) if (p.f?.slot?.prop && p.state === 'set') { p.state = 'tip'; p.tipAt = propsAt + rand() * PROP_SPREAD_MS; }
        phase = 'zoom';
      }
      paint(t);
      if (t >= homeAt) { // the camera is home: the page scroll takes over from the transform, unseen
        unshoot();
        scroller.scrollTop = atHero;
        if (t >= homeAt + HOLD_MS) { phase = 'glitch'; glitchAt = t; }
      } else {
        if (Math.abs(scroller.scrollTop - from) > 1) scroller.scrollTop = from; // a scroll the browser was still easing stops here: the camera does the moving
        camera(t);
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

// Bricks inside the next opening's words (and props under their overhangs), drawn from their real font, where they will stand when the camera stops.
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
  const bands = inkBands(alpha, width, height, boxes[0].top + boxes[0].height - top);
  const { slots, h } = chooseSlots((rh) => withProps(wordRows(alpha, width, bands, rh, cutsAt), rh), aspects, Math.floor(pieces.length * USE_SHARE), 4, height / 2);
  const between = (bands[0][1] + bands[1][0]) / 2; // bricks above it build the solid first word, below it the outlined second
  return { slots: slots.map((s) => ({ ...s, y: s.y + top, look: s.y < between ? 'brick-solid' : 'brick-line' })), h };
}

// The two words' ink, top and foot, split at the empty line between them (or at `at`, where they touch).
function inkBands(alpha, W, H, at) {
  const inked = Array.from({ length: H }, (_, y) => alpha.subarray(y * W, (y + 1) * W).some((a) => a > 127));
  const first = inked.indexOf(true), last = inked.lastIndexOf(true) + 1;
  let gap = [at, at];
  for (let y = first, run = -1; y < last; y++) {
    if (!inked[y] && run < 0) run = y;
    if (inked[y] && run >= 0) { if (y - run > gap[1] - gap[0]) gap = [run, y]; run = -1; }
  }
  return [[first, gap[0]], [gap[1], last]];
}
