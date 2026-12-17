import { useEffect, useState } from 'react';
import { PROJECTS } from './projects.js';
import Loader from './components/Loader.jsx';
import Header from './components/Header.jsx';
import Stage from './components/Stage.jsx';
import ListView from './components/ListView.jsx';
import Footer from './components/Footer.jsx';
import Cursor from './components/Cursor.jsx';
import Panel, { Facts, Links } from './components/Panel.jsx';
import AboutReel from './components/AboutReel.jsx';
import EntryIntro from './components/EntryIntro.jsx';
import useReducedMotion from './useReducedMotion.js';

const STEP_LOCK_MS = 1200; // one wheel gesture or swipe moves one project
const SWIPE_PX = 40;
const SEEN_KEY = 'moeyo777-entered'; // set once the way in has played to the end

// A first visit: never played here before, and motion is welcome. Storage can be blocked; then it is a first visit.
function firstVisit() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try { return !localStorage.getItem(SEEN_KEY); } catch { return true; }
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState(0);
  const [view, setView] = useState('slider');
  const reduced = useReducedMotion();
  const [panel, setPanel] = useState(null); // null | { type: 'case', project } | { type: 'about' }
  const [intro, setIntro] = useState(firstVisit); // the way in is on screen
  const [shown, setShown] = useState(() => !intro); // the site underneath may play its own entrance
  const count = PROJECTS.length;

  useEffect(() => {
    if (view !== 'slider' || !ready || panel || intro) return undefined;
    let lockedUntil = 0;
    let touchY = null;
    const step = (dir) => {
      const now = performance.now();
      if (now < lockedUntil) return;
      lockedUntil = now + STEP_LOCK_MS;
      setIndex((i) => (i + dir + count) % count);
    };
    const onWheel = (e) => { if (Math.abs(e.deltaY) > 4) step(Math.sign(e.deltaY)); };
    const onKey = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') step(-1);
    };
    const onTouchStart = (e) => { touchY = e.touches[0].clientY; };
    const onTouchEnd = (e) => {
      if (touchY === null) return;
      const dy = touchY - e.changedTouches[0].clientY;
      if (Math.abs(dy) > SWIPE_PX) step(Math.sign(dy));
      touchY = null;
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
  }, [view, ready, panel, intro, count]);

  const open = (i) => { setIndex(i); setView('slider'); };

  return (
    <div className={ready ? 'app ready' : 'app'}>
      {!ready && <Loader onDone={() => setReady(true)} />}
      <Header view={view} onView={setView} count={count} onAbout={() => setPanel({ type: 'about' })} />
      <main>
        {view === 'slider'
          ? <Stage project={PROJECTS[index]} projects={PROJECTS} ready={ready && shown} reduced={reduced}
              onCase={(project) => setPanel({ type: 'case', project })} />
          : <ListView projects={PROJECTS} current={index} onOpen={open} reduced={reduced} />}
      </main>
      <Footer projects={PROJECTS} current={index} onPick={open} />
      {panel?.type === 'case' && (
        <Panel title={panel.project.name} font={panel.project.font} reduced={reduced} onClosed={() => setPanel(null)}>
          <p className="panel-lead">{panel.project.summary}</p>
          <Facts rows={panel.project.facts} />
          <Links links={panel.project.links} />
        </Panel>
      )}
      {panel?.type === 'about' && (
        <Panel className="reel" reduced={reduced} onClosed={() => setPanel(null)}>
          <AboutReel reduced={reduced} />
        </Panel>
      )}
      {intro && (
        <EntryIntro project={PROJECTS[0]} ready={ready} onReveal={() => setShown(true)}
          onDone={() => {
            try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked: it plays again next time */ }
            setIntro(false);
          }} />
      )}
      <Cursor />
    </div>
  );
}
