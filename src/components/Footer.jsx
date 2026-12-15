import { useEffect, useState } from 'react';

const seoulTime = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Seoul' });

export default function Footer({ projects, current, onPick }) {
  const [time, setTime] = useState(seoulTime);
  useEffect(() => {
    const t = setInterval(() => setTime(seoulTime()), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <footer className="bottom label">
      <span>KR {time}</span>
      <div className="pager" aria-label="Projects">
        {projects.map((p, i) => (
          <button key={p.id} type="button" aria-label={p.secret ? 'Unreleased project' : p.name} aria-current={i === current} onClick={() => onPick(i)}>
            {p.secret ? '?' : String(i + 1).padStart(2, '0')}
          </button>
        ))}
      </div>
      <span className="hint">Scroll for next ↓</span>
    </footer>
  );
}
