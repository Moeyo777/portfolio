import { useEffect, useRef, useState } from 'react';
import '../entryIntro.css';

// The way into the site, for a first visit only (App.jsx decides). The 3D scene (entryScene.js) and three.js
// load in the background while the loader counts; "Press play" waits for the press that lets a browser make
// sound. Once playing it runs to the end: no skipping. If WebGL or the download fails, the site just opens.

export default function EntryIntro({ project, ready, onReveal, onDone }) {
  const host = useRef(null);
  const entry = useRef(null);
  const [state, setState] = useState('loading'); // loading | waiting | playing
  const done = useRef(onDone);
  done.current = onDone;
  const reveal = useRef(onReveal);
  reveal.current = onReveal;

  useEffect(() => {
    let gone = false;
    const bail = () => { reveal.current(); done.current(); };
    import('./entryScene.js')
      .then(({ createEntry }) => createEntry(host.current, {
        project,
        onReveal: () => reveal.current(),
        onDone: () => done.current(),
      }))
      .then((e) => {
        if (gone) { e.dispose(); return; }
        entry.current = e;
        setState('waiting');
      })
      .catch(() => { if (!gone) bail(); });
    return () => { gone = true; entry.current?.dispose(); entry.current = null; };
  }, [project]);

  const play = () => {
    if (state !== 'waiting' || !ready) return;
    setState('playing');
    entry.current.play();
  };

  return (
    <div className="entry" ref={host}>
      <div className="entry-snow" />
      <div className="entry-flash" />
      {state === 'waiting' && ready && (
        <button className="entry-press label" type="button" autoFocus onClick={play}>Press play</button>
      )}
    </div>
  );
}
