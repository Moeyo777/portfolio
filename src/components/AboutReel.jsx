import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ABOUT } from '../projects.js';
import '../about.css';

const COPIES = 3; // the middle copy is the real one; the outer two let the scroll wrap without a visible seam
const DRIFT_VW = 18; // how far the hero words slide apart across their section
const SKEW_MAX = 8; // degrees the marquee leans at full scroll speed
const COUNT_S = 1.4;
const SHOW_AT = 0.25; // share of a block on screen before it plays

// About, as one reel that never ends: scroll past the last section and the first one is there again.
// Reveals replay on every pass; nothing here moves unless its own section is on screen.
export default function AboutReel({ reduced }) {
  const scroller = useRef(null);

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
      if (el.scrollTop < height * 0.5) { el.scrollTop += height; carry(el, 0, 1); } // first half of copy 0 becomes copy 1
      else if (el.scrollTop > height * 1.5) { el.scrollTop -= height; carry(el, 1, 0); } // second half of copy 1 becomes copy 0
      const delta = el.scrollTop - lastTop;
      if (Math.abs(delta) < height * 0.5) velocity = delta; // ignore the wrap jump itself
      lastTop = el.scrollTop;
    };
    el.addEventListener('scroll', onScroll, { passive: true });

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

    if (reduced) {
      return () => { el.removeEventListener('scroll', onScroll); io.disconnect(); ro.disconnect(); };
    }

    // Scroll-linked motion, written straight to each element's transform.
    const drifts = [...el.querySelectorAll('[data-drift]')];
    const skews = [...el.querySelectorAll('.marquee')];
    let raf = 0;
    let skew = 0;
    const tick = () => {
      const vh = el.clientHeight;
      for (const d of drifts) {
        const r = d.parentElement.getBoundingClientRect();
        const progress = (vh - r.top) / (vh + r.height); // 0 entering at the bottom, 1 leaving at the top
        if (progress < 0 || progress > 1) continue;
        d.style.transform = `translateX(${(progress - 0.5) * DRIFT_VW * Number(d.dataset.drift)}vw)`;
      }
      skew += (gsap.utils.clamp(-SKEW_MAX, SKEW_MAX, velocity * 0.25) - skew) * 0.12;
      velocity *= 0.85;
      for (const m of skews) m.style.transform = `skewX(${-skew}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
      io.disconnect();
      ro.disconnect();
    };
  }, [reduced]);

  return (
    <div className="reel-scroll" ref={scroller}>
      {Array.from({ length: COPIES }, (_, i) => (
        <Copy key={i} real={i === 1} />
      ))}
    </div>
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
  const { lead, marquee, loop, stats, principles, myMan, links } = ABOUT;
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
        <p className="label reel-kicker">My man</p>
        <a className="man-card" tabIndex={tab} href={myMan.href} target="_blank" rel="noreferrer">
          <span className="man-ring" aria-hidden="true">
            <svg viewBox="0 0 200 200">
              <path id={real ? 'ring-path' : undefined} fill="none" d="M100,100 m-84,0 a84,84 0 1,1 168,0 a84,84 0 1,1 -168,0" />
              <text><textPath href="#ring-path" textLength="526" lengthAdjust="spacing">MY MAN · MY MAN · MY MAN · MY MAN · </textPath></text>
            </svg>
            <img src={myMan.avatar} alt="" loading="lazy" />
          </span>
          <span className="man-name">{myMan.login}</span>
          <span className="label man-go">GitHub ↗</span>
        </a>
      </section>

      <section className="reel-end">
        <p className="reel-again" data-reveal>Again <span aria-hidden="true">↓</span></p>
        <p className="panel-links">
          {links.map(([label, href]) => (
            <a key={href} className="label" tabIndex={tab} href={href} target="_blank" rel="noreferrer">{label} ↗</a>
          ))}
        </p>
      </section>
    </div>
  );
}
