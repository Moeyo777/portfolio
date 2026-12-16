import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const STEP_DEG = 30; // angle between neighbours on the curve
const STEP_LOCK_MS = 700;
const SWIPE_PX = 40;

// The projects on the outside of a drum: the focused one faces you, the others turn away and recede.
// Wheel, arrow keys or a click turn the band; clicking the focused one opens it.
export default function ListView({ projects, current, onOpen, reduced }) {
  const scope = useRef(null);
  const [focus, setFocus] = useState(current);
  const count = projects.length;

  useEffect(() => {
    let lockedUntil = 0;
    const turn = (dir) => {
      const now = performance.now();
      if (now < lockedUntil) return;
      lockedUntil = now + STEP_LOCK_MS;
      setFocus((f) => Math.min(count - 1, Math.max(0, f + dir)));
    };
    const onWheel = (e) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) > 4) turn(Math.sign(d));
    };
    const onKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') turn(1);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') turn(-1);
    };
    let touchX = null;
    const onTouchStart = (e) => { touchX = e.touches[0].clientX; };
    const onTouchEnd = (e) => {
      if (touchX === null) return;
      const dx = touchX - e.changedTouches[0].clientX;
      if (Math.abs(dx) > SWIPE_PX) turn(Math.sign(dx));
      touchX = null;
    };
    addEventListener('wheel', onWheel, { passive: true });
    addEventListener('keydown', onKey);
    addEventListener('touchstart', onTouchStart, { passive: true });
    addEventListener('touchend', onTouchEnd);
    return () => {
      removeEventListener('wheel', onWheel);
      removeEventListener('keydown', onKey);
      removeEventListener('touchstart', onTouchStart);
      removeEventListener('touchend', onTouchEnd);
    };
  }, [count]);

  useGSAP(() => {
    if (reduced) return;
    // the buttons, not the li: the li carries the curve transform in CSS
    gsap.from('.ring button', { opacity: 0, yPercent: 12, duration: 0.6, ease: 'expo.out', stagger: 0.06, clearProps: 'transform,opacity' });
  }, { scope });

  return (
    <div className="list" ref={scope}>
      <ul className="ring">
        {projects.map((p, i) => {
          const angle = (i - focus) * STEP_DEG; // later projects sit to the right
          return (
            <li key={p.id} style={{ '--angle': `${angle}deg` }} data-focus={i === focus || undefined}>
              <button
                type="button"
                aria-current={i === current}
                aria-label={p.secret ? 'Unreleased project' : p.name}
                onClick={() => (i === focus ? onOpen(i) : setFocus(i))}
              >
                <span className={p.secret ? 'thumb secret-thumb' : 'thumb'}>
                  {p.image ? <img src={p.image} alt="" /> : p.secret && '?'}
                </span>
                <span className="label">{p.secret ? '?' : String(i + 1).padStart(2, '0')} {p.secret ? 'Unreleased' : p.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
