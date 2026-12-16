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
import TvIntro from './components/TvIntro.jsx';
import useReducedMotion from './useReducedMotion.js';

const STEP_LOCK_MS = 1200; // one wheel gesture or swipe moves one project
const SWIPE_PX = 40;

export default function App() {
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState(0);
  const [view, setView] = useState('slider');
  const reduced = useReducedMotion();
  const [panel, setPanel] = useState(null); // null | { type: 'case', project } | { type: 'about' }
  const [intro, setIntro] = useState(!matchMedia('(prefers-reduced-motion: reduce)').matches); // the way into the site; it lands on About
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
          ? <Stage project={PROJECTS[index]} projects={PROJECTS} ready={ready} reduced={reduced}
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
          <AboutReel reduced={reduced} held={intro} />
        </Panel>
      )}
      {ready && intro && <TvIntro onStart={() => setPanel({ type: 'about' })} onDone={() => setIntro(false)} />}
      <Cursor />
    </div>
  );
}
