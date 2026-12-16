import { useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import Screen from './Screen.jsx';

gsap.registerPlugin(useGSAP);

const ENTER = { duration: 1.1, ease: 'expo.out', stagger: 0.04 };
const EXIT = { duration: 0.45, ease: 'power3.out', stagger: 0.02 };
const HIDDEN = 160; // % of a letter's height: far enough to clear the title's padded (shadow) mask

// The monitor plus the big title and meta line. When the project changes, the letters leave upward,
// then the next project's letters rise in. The picture starts its own swap at once.
export default function Stage({ project, projects, ready, reduced, onCase }) {
  const scope = useRef(null);
  const latest = useRef(project);
  latest.current = project;
  const [shown, setShown] = useState({ project, n: 0 });
  const p = shown.project;
  const letters = [...p.name].map((c, i) => <span className="ch" key={`${shown.n}-${i}`}>{c}</span>);

  useGSAP(() => {
    const parts = gsap.utils.toArray('.ch');
    if (!ready) { gsap.set(parts, { yPercent: HIDDEN }); return; }
    if (reduced) { gsap.fromTo(parts, { yPercent: 0, opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' }); return; }
    gsap.fromTo(parts, { yPercent: HIDDEN, opacity: 1 }, { yPercent: 0, ...ENTER, clearProps: 'transform' }); // a resting transform keeps the letters on a layer with softer text
  }, { scope, dependencies: [shown, ready, reduced] });

  useGSAP(() => {
    if (!ready || project.id === shown.project.id) return;
    const parts = gsap.utils.toArray('.ch');
    const swap = () => setShown((s) => ({ project: latest.current, n: s.n + 1 }));
    if (reduced) { gsap.to(parts, { opacity: 0, duration: 0.2, overwrite: true, onComplete: swap }); return; }
    gsap.to(parts, { yPercent: -HIDDEN, ...EXIT, overwrite: true, onComplete: swap });
  }, { scope, dependencies: [project] });

  return (
    <div ref={scope} className={p.secret ? 'secret' : undefined}
      style={{ '--title-font': `"${p.font}"`, '--title-track': p.track }}>
      <div className="stage">
        <div className="screen">
          <Screen project={project} projects={projects} reduced={reduced} />
        </div>
      </div>
      <div className="title">
        <h1 aria-label={p.secret ? 'Unreleased project' : p.name}>
          <span className="mask" aria-hidden="true">{letters}</span>
        </h1>
      </div>
      <p className="meta label">
        <span className="mask"><span className="ch">
          {p.kind} · {p.stack} · {p.year}
          {!p.secret && <><span className="case-sep"> · </span><button type="button" className="case-link" onClick={() => onCase(p)}>View case</button></>}
        </span></span>
      </p>
    </div>
  );
}
