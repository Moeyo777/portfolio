import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const OPEN_S = 0.5;
const CLOSE_S = 0.35;

// A full-screen sheet that rises from the bottom (a project's case, or About) and drops back down to close.
// Esc and the Close button close it; focus moves into it and back to where it was.
// With no title, children fill the sheet themselves (the About reel brings its own heading and scroller).
export default function Panel({ title, font, className, onClosed, reduced, children }) {
  const ref = useRef(null);
  const closing = useRef(false);

  useGSAP(() => {
    if (reduced) { gsap.from(ref.current, { opacity: 0, duration: 0.2 }); return; }
    gsap.from(ref.current, { yPercent: 100, duration: OPEN_S, ease: 'expo.out', clearProps: 'transform' }); // no resting transform: text inside stays crisp
    gsap.from('.panel-body > *', { yPercent: 40, opacity: 0, duration: OPEN_S, ease: 'expo.out', stagger: 0.05, delay: 0.1, clearProps: 'transform,opacity' });
  }, { scope: ref });

  // Bound once on open; it only reads refs and the props of this opening.
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    const out = reduced ? { opacity: 0, duration: 0.2 } : { yPercent: 100, duration: CLOSE_S, ease: 'power3.out' };
    gsap.to(ref.current, { ...out, onComplete: onClosed });
  };

  useEffect(() => {
    const before = document.activeElement;
    ref.current.querySelector('.panel-close').focus();
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);

  return (
    <div className={className ? `panel ${className}` : 'panel'} ref={ref} role="dialog" aria-modal="true" aria-labelledby="panel-title">
      <button type="button" className="panel-close label" onClick={close}>Close ✕</button>
      {title ? (
        <div className="panel-body">
          <h2 id="panel-title" className="panel-title" style={font && { fontFamily: `"${font}"` }}>{title}</h2>
          {children}
        </div>
      ) : children}
    </div>
  );
}

export function Facts({ rows }) {
  return (
    <dl className="facts">
      {rows.map(([k, v]) => (
        <div key={k}><dt className="label">{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}

export function Links({ links }) {
  return (
    <p className="panel-links">
      {links.map(([label, href]) => (
        <a key={href} className="label" href={href} target="_blank" rel="noreferrer">{label} ↗</a>
      ))}
    </p>
  );
}
