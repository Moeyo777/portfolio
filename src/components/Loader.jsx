import { useEffect, useState } from 'react';

const TICK_MS = 40;
const LIFT_MS = 900; // matches the .loader.gone clip-path transition

// Counts 000% -> 100%, lifts away, then calls onDone.
export default function Loader({ onDone }) {
  const [pct, setPct] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 100 : 0));
  const done = pct >= 100;

  useEffect(() => {
    if (!done) {
      const t = setTimeout(() => setPct((p) => Math.min(100, p + Math.ceil((100 - p) / 8))), TICK_MS);
      return () => clearTimeout(t);
    }
    const t = setTimeout(onDone, LIFT_MS);
    return () => clearTimeout(t);
  }, [pct, done, onDone]);

  return (
    <div className={done ? 'loader gone' : 'loader'} aria-hidden="true">
      <span className="loader-name label">Moeyo777</span>
      <span className="label">{String(pct).padStart(3, '0')}%</span>
      <span className="loader-bar" style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}
