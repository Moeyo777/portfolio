import { useEffect, useRef } from 'react';

const FOLLOW = 0.18; // share of the gap closed each frame

export default function Cursor() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    let x = 0, y = 0, cx = 0, cy = 0, raf = 0;
    const onMove = (e) => {
      x = e.clientX; y = e.clientY;
      el.classList.add('on');
      el.classList.toggle('over', Boolean(e.target.closest('a, button')));
    };
    const onLeave = () => el.classList.remove('on');
    const follow = () => {
      cx += (x - cx) * FOLLOW;
      cy += (y - cy) * FOLLOW;
      el.style.left = `${cx}px`;
      el.style.top = `${cy}px`;
      raf = requestAnimationFrame(follow);
    };
    addEventListener('mousemove', onMove);
    document.documentElement.addEventListener('mouseleave', onLeave);
    follow();
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, []);
  return <div className="cursor" ref={ref} aria-hidden="true" />;
}
