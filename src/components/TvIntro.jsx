import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import '../tvIntro.css';

// The way into the site: a dark room with an old TV far away. "Press play" (a click or any key) unlocks sound,
// opens About underneath, and the TV flickers on while the view drifts slowly up to it as PROGRESS and
// REGRESSION flash across the whole screen. Right at the glass the screen bursts with a far-off, echoing
// crash, THE GAMBLER cuts in, and a hacked glitch hands over to the VIBE CODER opening underneath.
// Built in CSS 3D (no WebGL library); the crash is synthesised, so there is no sound file to load.
// Once playing, a click or any key skips it.

const START = 0.45; // after the About panel has risen underneath
const PERSPECTIVE = 1200; // px, also in tvIntro.css
const FAR_Z = -2900;
const APPROACH_S = 3.9;
const FILL = 1.12; // the screen ends a little larger than the view, so no frame shows at the break
const WORDS_AT = [1.5, 2.9]; // PROGRESS, REGRESSION
const BREAK_PAUSE_S = 0.12; // the view comes to rest at the glass, then it goes
const TITLE_HOLD_S = 1.6;
const GLITCH_S = 0.56;
const GLITCH_TICK_S = 0.045;
const NOISE_W = 320, NOISE_H = 240;
const RINGS = [0.07, 0.19, 0.36, 0.62, 1.08]; // crack rings, as shares of half the screen diagonal
const RAYS = 9;
const CRASH_DIST_HZ = 3800; // a far-off crash loses its top
const CRASH_GAIN = 0.5;
const ECHO_S = 0.32, ECHO_FEEDBACK = 0.42, ECHO_TAIL_S = 3.2;
const ROOM_S = 2.6; // reverb length

export default function TvIntro({ onStart, onDone }) {
  const root = useRef(null);

  useEffect(() => {
    const el = root.current;
    const tv = el.querySelector('.tv');
    const screen = el.querySelector('.tv-screen');
    const canvas = screen.querySelector('canvas');
    const shardBox = el.querySelector('.tv-shards');
    const [progress, regression, title] = el.querySelectorAll('.tv-word');
    const W = el.clientWidth, H = el.clientHeight;

    fit(progress, W * 0.98, H * 0.96);
    fit(regression, W * 0.98, H * 0.96);
    fit(title, W * 0.92, null);
    const shards = crack(shardBox, W, H);

    // where the TV must stand for its screen to fill the view: perspective scale is p / (p - z)
    const scale = FILL * Math.max(W / screen.offsetWidth, H / screen.offsetHeight);
    const front = parseFloat(getComputedStyle(tv).getPropertyValue('--d')) / 2; // the front face sits this far forward
    const end = {
      x: -(screen.offsetLeft + screen.offsetWidth / 2 - tv.offsetWidth / 2),
      y: -(screen.offsetTop + screen.offsetHeight / 2 - tv.offsetHeight / 2),
      z: PERSPECTIVE * (1 - 1 / scale) - front,
    };

    let done = false, playing = false, audio = null, stopNoise = () => {};
    let ringUntil = 0; // the echo runs on over the opening, unless the intro was skipped
    const finish = () => {
      if (done) return;
      done = true;
      onDone();
    };

    const tl = gsap.timeline({ paused: true, delay: START, onComplete: finish });
    gsap.set(tv, { x: 0, y: 60, z: FAR_Z, rotationY: -28, rotationX: 7 });

    // power: a few dead blinks, then the picture opens out from a line
    const lit = el.querySelectorAll('.tv-picture, .tv-glow');
    [[0, 1], [0.06, 0], [0.16, 0.8], [0.2, 0], [0.42, 1]].forEach(([t, v]) => tl.set(lit, { opacity: v }, t));
    tl.fromTo(screen.querySelector('.tv-picture'), { scaleY: 0.02, filter: 'brightness(3)' },
      { scaleY: 1, filter: 'brightness(1)', duration: 0.28, ease: 'expo.out', immediateRender: false }, 0.42);

    tl.to(tv, { ...end, rotationY: 0, rotationX: 0, duration: APPROACH_S, ease: 'power2.inOut' }, 0.3);
    [progress, regression].forEach((word, i) => flicker(tl, word, screen, WORDS_AT[i]));

    // the break
    const at = 0.3 + APPROACH_S + BREAK_PAUSE_S;
    tl.call(() => {
      shardBox.style.setProperty('--frame', `url(${canvas.toDataURL()})`);
      stopNoise();
      if (audio) ringUntil = crash(audio);
    }, null, at);
    tl.set(tv, { autoAlpha: 0 }, at);
    tl.set(shardBox, { autoAlpha: 1 }, at);
    tl.fromTo(el.querySelector('.tv-flash'), { opacity: 0.9 }, { opacity: 0, duration: 0.35, ease: 'power2.out', immediateRender: false }, at);
    shards.forEach(({ node, dx, dy, ring }) => {
      const push = 1 - ring / RINGS.length; // the middle took the hit, so it flies hardest
      tl.to(node, {
        x: dx * (0.6 + push) * gsap.utils.random(0.7, 1.3), y: dy * (0.6 + push) * gsap.utils.random(0.7, 1.3),
        z: gsap.utils.random(200, 700) * (0.5 + push),
        rotationX: gsap.utils.random(-160, 160), rotationY: gsap.utils.random(-160, 160), rotationZ: gsap.utils.random(-90, 90),
        opacity: 0, duration: gsap.utils.random(0.8, 1.3), ease: 'power3.out',
      }, at + gsap.utils.random(0, 0.05));
    });
    tl.fromTo(title, { autoAlpha: 0, scale: 1.25 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'expo.out' }, at + 0.06);

    // hacked for a moment, then the opening underneath shows through
    const glitchAt = at + 0.06 + TITLE_HOLD_S;
    const ticks = Math.round(GLITCH_S / GLITCH_TICK_S);
    for (let k = 0; k < ticks; k++) {
      const calm = 1 - k / ticks;
      const cut = Math.random() * 80;
      tl.set(el, { opacity: Math.random() < 0.3 + (1 - calm) * 0.6 ? 0.12 * calm : 1, x: (Math.random() - 0.5) * 40 * calm }, glitchAt + k * GLITCH_TICK_S);
      tl.set(title, {
        x: (Math.random() - 0.5) * 60 * calm,
        clipPath: Math.random() < 0.6 ? `inset(${cut}% 0 ${Math.max(0, 70 - cut)}% 0)` : 'inset(0% 0 0% 0)',
      }, glitchAt + k * GLITCH_TICK_S);
    }
    tl.set(el, { opacity: 0 }, glitchAt + GLITCH_S);

    // the press is what lets a browser make sound; it also opens About underneath
    const play = () => {
      playing = true;
      el.classList.add('playing');
      stopNoise = noise(canvas);
      audio = window.AudioContext ? new AudioContext() : null;
      audio?.resume().catch(() => {});
      onStart();
      tl.play();
    };
    const skip = (e) => {
      if (e.type === 'keydown' && (e.repeat || e.metaKey || e.ctrlKey || e.altKey)) return;
      if (!playing) { play(); return; }
      tl.kill();
      ringUntil = 0;
      finish();
    };
    el.addEventListener('pointerdown', skip);
    addEventListener('keydown', skip);
    return () => {
      tl.kill();
      shardBox.replaceChildren();
      stopNoise();
      const close = () => audio?.close().catch(() => {});
      if (audio && ringUntil > audio.currentTime) setTimeout(close, (ringUntil - audio.currentTime) * 1000);
      else close();
      el.removeEventListener('pointerdown', skip);
      removeEventListener('keydown', skip);
    };
  }, []);

  return (
    <div className="tv-intro" ref={root} aria-hidden="true">
      <div className="tv-stage">
        <div className="tv">
          <i className="tv-face tv-back" /><i className="tv-face tv-left" /><i className="tv-face tv-right" />
          <i className="tv-face tv-top" /><i className="tv-face tv-bottom" />
          <i className="tv-ear" /><i className="tv-ear" />
          <div className="tv-face tv-front">
            <div className="tv-glow" />
            <div className="tv-screen">
              <div className="tv-picture"><canvas width={NOISE_W} height={NOISE_H} /></div>
            </div>
            <div className="tv-controls"><i className="tv-knob" /><i className="tv-knob" /><i className="tv-grille" /></div>
          </div>
        </div>
      </div>
      <div className="tv-shards" />
      <div className="tv-flash" />
      <p className="tv-word"><span>Progress</span></p>
      <p className="tv-word"><span>Regression</span></p>
      <p className="tv-word tv-title"><span>The Gambler</span></p>
      <p className="tv-press label">Press play</p>
    </div>
  );
}

// Analog snow, redrawn every frame until stopped.
function noise(canvas) {
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(canvas.width, canvas.height);
  const px = new Uint32Array(img.data.buffer);
  let raf = 0;
  const draw = () => {
    for (let i = 0; i < px.length; i++) {
      const v = (Math.random() * 230) | 0;
      px[i] = 0xff000000 | (v << 16) | (v << 8) | v;
    }
    ctx.putImageData(img, 0, 0);
    raf = requestAnimationFrame(draw);
  };
  draw();
  return () => cancelAnimationFrame(raf);
}

// One word sized to the width (and, given a height, stretched to it).
function fit(word, width, height) {
  const span = word.firstChild;
  word.style.fontSize = '100px';
  word.style.fontSize = `${(100 * width) / span.offsetWidth}px`;
  if (height) gsap.set(word, { scaleY: height / span.offsetHeight });
}

// A word that flashes up once over everything, tearing as it goes, with the TV picture flaring behind it.
function flicker(tl, word, screen, at) {
  const steps = [
    [0, { autoAlpha: 1, x: -18, clipPath: 'inset(0% 0 52% 0)' }],
    [0.05, { x: 12, clipPath: 'inset(34% 0 0% 0)' }],
    [0.09, { autoAlpha: 0 }],
    [0.13, { autoAlpha: 1, x: 0, clipPath: 'inset(0% 0 0% 0)' }],
    [0.3, { x: 8, clipPath: 'inset(0% 0 18% 0)' }],
    [0.34, { autoAlpha: 0, x: 0 }],
  ];
  steps.forEach(([t, v]) => tl.set(word, v, at + t));
  tl.fromTo(screen, { filter: 'brightness(2.2)' }, { filter: 'brightness(1)', duration: 0.4, ease: 'power2.out', immediateRender: false }, at);
}

// The glass in pieces: a web of cracks around the middle, each piece a full-view layer clipped to its shape.
function crack(box, W, H) {
  const cx = W / 2, cy = H / 2, reach = Math.hypot(W, H) / 2;
  const ring = RINGS.map((r) => Array.from({ length: RAYS }, (_, i) => {
    const a = ((i + gsap.utils.random(-0.3, 0.3)) / RAYS) * Math.PI * 2;
    const d = r * reach * gsap.utils.random(0.85, 1.15);
    return [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
  }));
  const shapes = [];
  for (let i = 0; i < RAYS; i++) {
    const j = (i + 1) % RAYS;
    shapes.push({ ring: 0, pts: [[cx, cy], ring[0][i], ring[0][j]] });
    for (let r = 1; r < RINGS.length; r++) shapes.push({ ring: r, pts: [ring[r - 1][i], ring[r - 1][j], ring[r][j], ring[r][i]] });
  }
  return shapes.map(({ ring: r, pts }) => {
    const node = document.createElement('i');
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    node.style.clipPath = `polygon(${pts.map(([x, y]) => `${x}px ${y}px`).join(',')})`;
    node.style.transformOrigin = `${mx}px ${my}px`;
    box.append(node);
    const len = Math.hypot(mx - cx, my - cy) || 1;
    const fly = reach * 0.6; // far enough to clear the view, slow enough to be seen going
    return { node, ring: r, dx: ((mx - cx) / len) * fly, dy: ((my - cy) / len) * fly };
  });
}

// Glass going in a far room: a hard noise burst and bright shards ringing off, heard through a wall of
// distance (top cut, quieter) with a room reverb and a slapback echo trailing away. Returns when it fades.
function crash(ctx) {
  const at = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = CRASH_GAIN;
  out.connect(ctx.destination);
  const far = ctx.createBiquadFilter();
  far.type = 'lowpass';
  far.frequency.value = CRASH_DIST_HZ;
  const dry = ctx.createGain();
  dry.gain.value = 0.35; // far away: mostly the room, little of the hit itself
  far.connect(dry).connect(out);

  const room = ctx.createConvolver();
  room.buffer = roomTail(ctx, ROOM_S);
  const wet = ctx.createGain();
  wet.gain.value = 0.9;
  far.connect(room).connect(wet).connect(out);

  const echo = ctx.createDelay(1);
  echo.delayTime.value = ECHO_S;
  const back = ctx.createGain();
  back.gain.value = ECHO_FEEDBACK;
  const dull = ctx.createBiquadFilter(); // each repeat a little darker
  dull.type = 'lowpass';
  dull.frequency.value = 2400;
  far.connect(echo).connect(dull).connect(back).connect(echo);
  dull.connect(out);

  // the hit: white noise, high-passed, snapping shut
  const len = Math.floor(ctx.sampleRate * 0.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const hit = ctx.createBufferSource();
  hit.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1400;
  hit.connect(hp).connect(far);
  hit.start(at);

  // the shards: short bright pings scattered over the first half second, as pieces land
  for (let k = 0; k < 18; k++) {
    const t = at + Math.pow(Math.random(), 1.6) * 0.6;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = 2500 + Math.random() * 4500;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18 * Math.random() + 0.04, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08 + Math.random() * 0.25);
    osc.connect(g).connect(far);
    osc.start(t);
    osc.stop(t + 0.4);
  }
  return at + ECHO_TAIL_S;
}

// A reverb tail made from decaying noise, one per channel so it spreads.
function roomTail(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
  }
  return buf;
}
