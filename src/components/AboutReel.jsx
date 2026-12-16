import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ABOUT } from '../projects.js';
import { measure, layoutPile, place } from './quotePile.js';
import { runFall } from './towerFall.js';
import TvIntro from './TvIntro.jsx';
import '../about.css';

const COPIES = 3; // the middle copy is the real one; the outer two let the scroll wrap without a visible seam
const DRIFT_VW = 18; // how far the hero words slide apart across their section
const SKEW_MAX = 8; // degrees the marquee leans at full scroll speed
const COUNT_S = 1.4;
const SHOW_AT = 0.25; // share of a block on screen before it plays
const LAYOUT_DELAY_MS = 600; // after the panel has risen, so the physics never stalls the opening
const RESIZE_MS = 250;
const TRIGGER_AT = 0.5; // the heap's section halfway up the screen: My Man is still in view as its letters start to drop
const GLIDE_ZONE = 1; // screens before the stop where the wheel is taken over, so the scroll can never run past it
const GLIDE = 0.2; // share of the way left covered each frame
const QUOTE_SIZES = [54, 15, 22, 13, 34, 17, 12, 26, 14, 40, 16, 12, 20, 13, 30, 18, 12, 24, 15, 46]; // px at scale 1
const LONG_QUOTE = 36; // characters; longer ones stay small
const QUOTE_LOOKS = ['solid', 'dark', 'line', 'dark', 'ghost'];

// How far a hero word slides, from where its line sits on screen (top in client px): whole pixels keep the big words sharp.
const driftPx = (d, top, height, vh) => {
  const progress = (vh - top) / (vh + height); // 0 entering at the bottom, 1 leaving at the top
  return progress < 0 || progress > 1 ? null : Math.round(((progress - 0.5) * DRIFT_VW * Number(d.dataset.drift) * innerWidth) / 100);
};
const quoteSize = (q, i) => (q.length > LONG_QUOTE ? Math.min(QUOTE_SIZES[i % QUOTE_SIZES.length], 20) : QUOTE_SIZES[i % QUOTE_SIZES.length]);

// About, as one reel that never ends. It closes on a heap of quotes: scrolling on from My Man drops its letters
// through the heap, and what falls stacks into the opening words of the next pass (towerFall.js).
// Reveals replay on every pass; nothing here moves unless its own section is on screen.
export default function AboutReel({ reduced }) {
  const scroller = useRef(null);
  const [intro, setIntro] = useState(!reduced);

  // The opening plays over the reel with the scroll held; then the first words play in as if just reached.
  useEffect(() => {
    const el = scroller.current;
    el.style.overflowY = intro ? 'hidden' : '';
    if (intro) return;
    const reveals = [...el.querySelectorAll('.reel-hero')[1].querySelectorAll('[data-reveal]')];
    reveals.forEach((n) => n.classList.remove('in'));
    void el.offsetWidth;
    reveals.forEach((n) => n.classList.add('in'));
  }, [intro]);

  useEffect(() => {
    const el = scroller.current;
    const copy = el.querySelector('.reel-copy');
    let height = copy.offsetHeight;
    el.scrollTop = height;

    const ro = new ResizeObserver(() => { height = copy.offsetHeight; });
    ro.observe(copy);

    // Wrap by exactly one copy, so the jump lands on identical content.
    let lastTop = el.scrollTop;
    let velocity = 0;
    const onScroll = () => {
      const wrap = el.scrollTop < height * 0.5 ? height : el.scrollTop > height * 1.5 ? -height : 0;
      if (wrap) {
        el.scrollTop += wrap;
        if (glide !== null) glide += wrap; // an ease into the stop carries over to the same place in the other copy
        carry(el, wrap > 0 ? 0 : 1, wrap > 0 ? 1 : 0); // half of one copy becomes the same half of the other
      }
      const delta = el.scrollTop - lastTop;
      if (Math.abs(delta) < height * 0.5) velocity = delta; // ignore the wrap jump itself
      lastTop = el.scrollTop;
      if (!reduced && !running && items && velocity > 0) {
        const view = el.getBoundingClientRect().top;
        const stopAt = el.clientHeight * TRIGGER_AT;
        const pile = piles.find((p) => {
          const top = p.getBoundingClientRect().top - view;
          return top <= stopAt + 1 && top > -el.clientHeight * 0.5 && p.closest('.reel-copy').nextElementSibling;
        });
        if (pile) {
          el.scrollTop += pile.getBoundingClientRect().top - view - stopAt; // a touch or key scroll that ran past comes back to the stop
          fall(pile);
        }
      }
    };

    // The heap: measured and settled once per screen size, then the same layout is placed in every copy.
    const piles = [...el.querySelectorAll('.reel-pile')];
    const quotesOf = (pile) => [...pile.querySelectorAll('.quote')];
    let items = null;
    let running = null; // ends the fall early, while it plays
    let alive = true;
    const lay = () => {
      if (!alive || running) return;
      const pile = piles[1];
      items = layoutPile(measure(quotesOf(pile)), pile.clientWidth, pile.clientHeight);
      piles.forEach((p) => { place(quotesOf(p), items); p.classList.add('ready'); });
    };
    const layTimer = setTimeout(() => document.fonts.ready.then(lay), LAYOUT_DELAY_MS);
    let resizeTimer = 0;
    const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(lay, RESIZE_MS); };
    addEventListener('resize', onResize);

    // The fall: the scroll is held while it plays, and always handed back when it ends.
    const fall = (pile) => {
      glide = null;
      el.style.overflowY = 'hidden';
      running = runFall({
        scroller: el, pile, quoteEls: quotesOf(pile), items, driftPx,
        onDone: () => { running = null; el.style.overflowY = ''; lastTop = el.scrollTop; velocity = 0; },
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });

    // Near the stop the wheel is ours: the scroll eases down to exactly where the letters start to fall, and no further.
    let glide = null; // the scrollTop being eased to
    const nextStop = () => {
      const view = el.getBoundingClientRect().top;
      const stops = piles.filter((p) => p.closest('.reel-copy').nextElementSibling)
        .map((p) => el.scrollTop + p.getBoundingClientRect().top - view - el.clientHeight * TRIGGER_AT)
        .filter((s) => s >= el.scrollTop - 1);
      return stops.length ? Math.min(...stops) : null;
    };
    const onWheel = (e) => {
      if (reduced || running || !items || el.style.overflowY === 'hidden') return;
      if (e.deltaY <= 0) { glide = null; return; }
      const stop = nextStop();
      if (stop === null) return;
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1);
      const target = Math.min(stop, (glide ?? el.scrollTop) + px);
      if (target < stop - el.clientHeight * GLIDE_ZONE) { glide = null; return; } // still far off: the browser scrolls as usual
      e.preventDefault();
      glide = target;
    };
    el.addEventListener('wheel', onWheel, { passive: false });

    // Reveals: play once as a block comes into view; reset only when it is fully off screen, so the next pass plays it again.
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const t = e.target;
        if (!e.isIntersecting) { t.classList.remove('in'); continue; }
        if (e.intersectionRatio < SHOW_AT || t.classList.contains('in')) continue;
        t.classList.add('in');
        if (t.dataset.count !== undefined) countUp(t, reduced);
      }
    }, { root: el, threshold: [0, SHOW_AT] });
    el.querySelectorAll('[data-reveal]').forEach((n) => io.observe(n));

    const teardown = () => {
      alive = false;
      clearTimeout(layTimer);
      clearTimeout(resizeTimer);
      removeEventListener('resize', onResize);
      running?.();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('wheel', onWheel);
      io.disconnect();
      ro.disconnect();
    };
    if (reduced) return teardown;

    // Scroll-linked motion, written straight to each element's transform.
    const drifts = [...el.querySelectorAll('[data-drift]')];
    const skews = [...el.querySelectorAll('.marquee')];
    let raf = 0;
    let skew = 0;
    const tick = () => {
      const vh = el.clientHeight;
      if (glide !== null) {
        const left = glide - el.scrollTop;
        if (running || Math.abs(left) < 1) { if (!running) el.scrollTop = glide; glide = null; }
        else el.scrollTop += Math.sign(left) * Math.max(1, Math.abs(left) * GLIDE);
      }
      for (const d of drifts) {
        const r = d.parentElement.getBoundingClientRect();
        const x = driftPx(d, r.top, r.height, vh);
        if (x !== null) d.style.transform = `translateX(${x}px)`;
      }
      skew += (gsap.utils.clamp(-SKEW_MAX, SKEW_MAX, velocity * 0.25) - skew) * 0.12;
      velocity *= 0.85;
      for (const m of skews) m.style.transform = `skewX(${-skew}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => { cancelAnimationFrame(raf); teardown(); };
  }, [reduced]);

  return (
    <>
      <div className="reel-scroll" ref={scroller}>
        {Array.from({ length: COPIES }, (_, i) => (
          <Copy key={i} real={i === 1} />
        ))}
      </div>
      {intro && <TvIntro onDone={() => setIntro(false)} />}
    </>
  );
}

// After a wrap the reader sees copy `to` where copy `from` was: give it the same reveal state, with transitions off for that frame.
function carry(scroller, from, to) {
  const copies = scroller.querySelectorAll('.reel-copy');
  const src = copies[from].querySelectorAll('[data-reveal]');
  const dst = copies[to].querySelectorAll('[data-reveal]');
  scroller.classList.add('no-anim');
  dst.forEach((n, i) => {
    n.classList.toggle('in', src[i].classList.contains('in'));
    if (n.dataset.count !== undefined) n.querySelector('.stat-num').textContent = n.dataset.count;
  });
  void scroller.offsetHeight; // apply the new state before transitions come back
  scroller.classList.remove('no-anim');
}

function countUp(node, reduced) {
  const to = Number(node.dataset.count);
  const out = node.querySelector('.stat-num');
  if (reduced || to === 0) { out.textContent = to; return; }
  const state = { v: 0 };
  gsap.fromTo(state, { v: 0 }, {
    v: to, duration: COUNT_S, ease: 'expo.out', overwrite: true,
    onUpdate: () => { out.textContent = Math.round(state.v); },
  });
}

// One full pass of the reel. The reader scrolls through copies 0 and 1, so both take clicks;
// only the real copy is reachable by keyboard and screen readers.
function Copy({ real }) {
  const hidden = real ? {} : { 'aria-hidden': true };
  const tab = real ? undefined : -1;
  const { lead, marquee, loop, stats, principles, myMan, quotes } = ABOUT;
  return (
    <div className="reel-copy" {...hidden}>
      <section className="reel-hero">
        <p className="label reel-kicker" data-reveal>About · Moeyo777</p>
        <h2 className="reel-big" id={real ? 'panel-title' : undefined}>
          <span className="drift-line"><span data-drift="-1">Vibe</span></span>
          <span className="drift-line"><span data-drift="1">Coder</span></span>
        </h2>
        <p className="reel-lead" data-reveal>{lead}</p>
      </section>

      <section className="reel-band" aria-label="How a tool gets made">
        {marquee.map((words, row) => (
          <div className="marquee" key={row}>
            <div className={row % 2 ? 'marquee-track reverse' : 'marquee-track'}>
              {[0, 1].map((dup) => (
                <span key={dup} aria-hidden={dup === 1 || undefined}>
                  {words.map((w) => <span key={w}>{w}<i>✦</i></span>)}
                </span>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="reel-loop">
        <p className="label reel-kicker" data-reveal>The loop</p>
        <ol>
          {loop.map((title, n) => (
            <li key={title} data-reveal style={{ '--i': n }}>
              <span className="label loop-no">0{n + 1}</span>
              <span className="loop-title"><span>{title}</span></span>
            </li>
          ))}
        </ol>
      </section>

      <section className="reel-stats">
        {stats.map(([n, label]) => (
          <div className="stat" key={label} data-reveal data-count={n}>
            <span className="stat-num">{n}</span>
            <span className="label">{label}</span>
          </div>
        ))}
      </section>

      <section className="reel-principles">
        <p className="label reel-kicker" data-reveal>What I hold to</p>
        {principles.map((word) => (
          <div className="principle" key={word} data-reveal>
            <span className="principle-word" data-text={word}>{word}</span>
          </div>
        ))}
      </section>

      <section className="reel-man" data-reveal>
        <p className="label reel-kicker">Shout out to</p>
        <a className="man-card" tabIndex={tab} href={myMan.href} target="_blank" rel="noreferrer">
          <span className="man-ring" aria-hidden="true">
            <svg viewBox="0 0 200 200">
              <path id={real ? 'ring-path' : undefined} fill="none" d="M100,100 m-84,0 a84,84 0 1,1 168,0 a84,84 0 1,1 -168,0" />
              <text><textPath href="#ring-path" textLength="523" lengthAdjust="spacing">MY MAN · MY MAN · MY MAN · MY MAN · </textPath></text>
            </svg>
            <img src={myMan.avatar} alt="" loading="lazy" />
          </span>
          <span className="man-name">{myMan.login}</span>
          <span className="label man-go">GitHub ↗</span>
        </a>
      </section>

      <section className="reel-pile" aria-label="Quotes I keep around">
        <div className="pile-layer">
          {quotes.map((q, i) => (
            <p key={q} className={`quote q-${QUOTE_LOOKS[i % QUOTE_LOOKS.length]}`} style={{ '--fs': quoteSize(q, i) }}>{q}</p>
          ))}
        </div>
      </section>
    </div>
  );
}
