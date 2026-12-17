// The way into the site, in three.js. A ring of fifty dates stands like a castle wall, one of them today.
// It comes spinning out of the dark like a thrown disc and slows to a crawl as today's date reaches the
// camera; the date lights, time picks up again, and the camera rides along with that one date as the ring
// turns. Then the date leaves the wall and flies into the thin TV standing at the ring's middle; the glass
// bursts, the first project shows through the hole, and the picture tears like a hacked signal into the site.
// Loaded only for a first visit (EntryIntro.jsx), so three.js costs nothing on later ones.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { pickDates } from './entryDates.js';
import { createSound } from './entrySound.js';

const COUNT = 50;
const R = 20; // ring radius
const PANEL = { w: 2.3, h: 2.6, d: 0.28 };
const TV = { w: 4.8, h: 2.7 }; // 16:9 screen
const FOV = 50;
const NEAR = 6; // from the camera to today's date at the reveal
const FAR_Z = -95; // where the ring waits, deep in the fog
const BG = 0x0b0b0b; // --bg in styles.css
const TURNS_IN = 3;
const T = { approach: 3.4, hold: 0.75, release: 2.3, launch: 1.0, dive: 0.8, glitch: 0.6, tick: 0.045 };
const IDLE_SPIN = 0.12; // radians a second while waiting for the press
const RINGS = [0.08, 0.2, 0.38, 0.62, 1.1]; // crack rings, as shares of half the screen diagonal
const RAYS = 9;

export async function createEntry(host, { project, onReveal, onDone }) {
  const W = () => host.clientWidth, H = () => host.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(W(), H());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 18, 110);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(4, 10, 8);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(FOV, W() / H(), 0.05, 200);

  await Promise.all([
    document.fonts.load('700 80px "Familjen Grotesk"'),
    document.fonts.load('500 20px "IBM Plex Mono"'),
    document.fonts.load(`500 80px "${project.font}"`),
  ]).catch(() => {}); // a missing face falls back to the system one

  const { dates, todayIndex } = pickDates(new Date(), COUNT);
  const ring = new THREE.Group();
  scene.add(ring);
  const edge = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.6, metalness: 0.4 });
  const box = new THREE.BoxGeometry(PANEL.w, PANEL.h, PANEL.d);
  const faces = dates.map((text, i) => {
    const tex = dateTexture(text, i === todayIndex ? 1024 : 320);
    const face = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.5 });
    const panel = new THREE.Mesh(box, [edge, edge, edge, edge, face, face]);
    const a = (i / COUNT) * Math.PI * 2;
    panel.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    panel.rotation.y = a;
    ring.add(panel);
    return { panel, face, a };
  });
  const today = faces[todayIndex];
  const lamp = new THREE.PointLight(0xffffff, 0, 9);
  lamp.position.set(0, 0, 3);
  today.panel.add(lamp);

  // the TV: a thin black OLED slab on a low stand, standing where the ring is centred, facing the camera
  const tv = new THREE.Group();
  scene.add(tv);
  const metal = new THREE.MeshStandardMaterial({ color: 0x202020, roughness: 0.35, metalness: 0.85 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(TV.w + 0.05, TV.h + 0.05, 0.04), metal);
  const back = new THREE.Mesh(new THREE.BoxGeometry(TV.w * 0.7, TV.h * 0.45, 0.2), metal);
  back.position.set(0, -TV.h * 0.18, -0.12);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.06), metal);
  neck.position.set(0, -TV.h / 2 - 0.25, -0.12);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 0.55), metal);
  foot.position.set(0, -TV.h / 2 - 0.55, -0.1);
  const onScreen = dayScreen(dates[todayIndex]);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(TV.w, TV.h), new THREE.MeshPhysicalMaterial({
    color: 0x050505, roughness: 0.08, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05,
    emissive: 0xffffff, emissiveMap: onScreen, emissiveIntensity: 0,
  }));
  glass.position.z = 0.024;
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(TV.w, TV.h), new THREE.MeshBasicMaterial({ map: await projectScreen(project), toneMapped: false }));
  inside.position.z = 0.021; // just in front of the slab's face, behind the glass
  inside.visible = false;
  tv.add(slab, back, neck, foot, glass, inside);
  const shards = crack(onScreen);
  shards.forEach((s) => { s.mesh.visible = false; tv.add(s.mesh); });

  // everything the timeline moves; the frame loop draws from it
  const s = {
    ringZ: FAR_Z, spin: 0, tilt: 0.95, roll: 0.3, follow: false, base: 0,
    d: NEAR, lat: 0, h: 0, glow: 0.3, dim: 0.3, lamp: 0, tvOn: 0,
    flying: false, panelZ: 0, camZ: 0, burst: -1,
  };
  let playing = false, raf = 0, last = performance.now();
  const target = new THREE.Vector3();

  const frame = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (!playing) s.spin += IDLE_SPIN * dt;
    ring.position.z = s.ringZ;
    tv.position.z = s.ringZ;
    ring.rotation.set(s.tilt, s.spin, s.roll, 'YXZ');
    faces.forEach((f) => { f.face.emissiveIntensity = f === today ? s.glow : s.dim; });
    lamp.intensity = s.lamp;
    glass.material.emissiveIntensity = s.tvOn;
    if (s.flying) { today.panel.position.set(0, 0, s.panelZ); today.panel.rotation.set(0, 0, 0); } // square on the TV
    if (s.burst >= 0) shards.forEach((p) => p.at(s.burst));
    aim();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };

  // the camera: still at the start, then riding with today's date round the ring, then on the TV's axis
  const aim = () => {
    if (s.flying) {
      camera.position.set(0, s.h, s.camZ);
      camera.lookAt(0, 0, s.ringZ);
      return;
    }
    if (!s.follow) {
      camera.position.set(0, 0, 0);
      camera.lookAt(0, 0, -1);
      return;
    }
    const a = s.spin + today.a - s.base; // how far today's date has turned past the front
    const sin = Math.sin(a), cos = Math.cos(a);
    camera.position.set(sin * (R + s.d) + cos * s.lat, s.h, s.ringZ + cos * (R + s.d) - sin * s.lat);
    camera.lookAt(target.set(sin * R, 0, s.ringZ + cos * R));
  };

  const resize = () => {
    renderer.setSize(W(), H());
    camera.aspect = W() / H();
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();
  raf = requestAnimationFrame(frame);

  let tl = null, sound = null;
  const play = () => {
    playing = true;
    try { sound = window.AudioContext ? createSound() : null; } catch { sound = null; } // no sound is no reason to stop
    const cue = (name, ...args) => () => sound?.[name](...args);
    const turn = Math.PI * 2;
    const reveal = -today.a + turn * Math.ceil((s.spin + TURNS_IN * turn + today.a) / turn); // today's date faces the camera
    const front = -(R + NEAR);
    tl = gsap.timeline({ onComplete: finish });

    // in from the dark, spinning, and slowing to a crawl
    tl.call(cue('whoosh', T.approach, 180, 1400, 7, 0.6), null, 0);
    tl.to(s, { ringZ: front, duration: T.approach, ease: 'power2.out' }, 0);
    tl.to(s, { spin: reveal, duration: T.approach, ease: 'expo.out' }, 0);
    tl.to(s, { tilt: 0, roll: 0, duration: T.approach * 0.9, ease: 'power3.out' }, 0);
    const lit = T.approach - 0.25;
    tl.call(cue('slowDown'), null, lit - 0.5);
    tl.call(cue('ding'), null, lit);
    tl.to(s, { glow: 2.4, lamp: 7, duration: 0.5, ease: 'power2.out' }, lit);
    tl.to(s, { dim: 0.12, duration: 0.8, ease: 'power2.out' }, lit);
    tl.to(s, { spin: `+=0.012`, duration: T.hold, ease: 'none' }, T.approach);

    // time picks up; the camera rides with the date as the ring turns once more
    const go = T.approach + T.hold;
    tl.call(() => { s.follow = true; s.base = s.spin + today.a; }, null, go);
    tl.call(cue('speedUp', T.release * 0.6), null, go);
    tl.call(cue('whoosh', T.release, 250, 2600, 1, 3, 0.45), null, go);
    tl.to(s, { spin: reveal + turn, duration: T.release, ease: 'power2.inOut' }, go); // ends square on the camera again
    tl.to(s, { d: 4.6, duration: T.release, ease: 'power1.inOut' }, go);
    tl.to(s, { lat: -1.6, h: 0.7, duration: T.release / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, go);

    // the date leaves the wall for the TV; the camera stays on its tail
    const out = go + T.release;
    const screenZ = front + 0.024; // the TV stands at the ring's centre
    tl.call(() => {
      scene.attach(today.panel); // off the wall, keeping where it stands
      s.flying = true;
      s.panelZ = front + R;
      s.camZ = front + R + 4.6;
    }, null, out);
    tl.call(cue('whoosh', T.launch, 500, 4000, 4, 4, 0.5), null, out);
    tl.to(s, { panelZ: screenZ + PANEL.d / 2 + 0.03, duration: T.launch, ease: 'power2.in' }, out);
    tl.to(s, { camZ: screenZ + 3.6, duration: T.launch, ease: 'power3.in' }, out); // hangs back, so the date is seen going and the TV ahead
    tl.to(s, { lamp: 0, duration: T.launch * 0.5 }, out);
    tl.to(s, { h: 3, duration: T.launch / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, out); // up a little, so the TV shows over the date
    tl.call(cue('powerOn'), null, out + T.launch * 0.4);
    tl.to(s, { tvOn: 1.2, duration: 0.3, ease: 'power2.out' }, out + T.launch * 0.4);
    tl.to(s, { dim: 0, duration: T.launch }, out);

    // the break
    const hit = out + T.launch;
    tl.call(() => {
      sound?.impact();
      today.panel.visible = false;
      glass.visible = false;
      inside.visible = true;
      shards.forEach((p) => { p.mesh.visible = true; });
    }, null, hit);
    tl.fromTo(s, { burst: 0 }, { burst: 1.4, duration: 1.4, ease: 'none', immediateRender: false }, hit);
    tl.fromTo(host.querySelector('.entry-flash'), { opacity: 0.85 }, { opacity: 0, duration: 0.35, ease: 'power2.out', immediateRender: false }, hit);
    tl.to(s, { camZ: () => screenZ + cover(), duration: T.dive, ease: 'power2.inOut' }, hit + 0.1);

    // hacked for a moment, then the site itself
    const tear = hit + 0.1 + T.dive;
    tl.call(() => { host.style.background = 'transparent'; onReveal(); }, null, tear);
    const canvas = renderer.domElement, snow = host.querySelector('.entry-snow');
    const ticks = Math.round(T.glitch / T.tick);
    for (let k = 0; k < ticks; k++) {
      const calm = 1 - k / ticks;
      const cut = Math.random() * 80;
      tl.call(() => { if (Math.random() < 0.7) sound?.glitch(T.tick); }, null, tear + k * T.tick);
      tl.set(canvas, {
        opacity: Math.random() < 0.35 + (1 - calm) * 0.5 ? 0 : 1,
        x: (Math.random() - 0.5) * 50 * calm,
        clipPath: Math.random() < 0.6 ? `inset(${cut}% 0 ${Math.max(0, 70 - cut)}% 0)` : 'inset(0% 0 0% 0)',
      }, tear + k * T.tick);
      tl.set(snow, { opacity: Math.random() < 0.5 ? 0.35 * calm : 0 }, tear + k * T.tick);
    }
    tl.set([canvas, snow], { opacity: 0 }, tear + T.glitch);
    sound?.close(tear + T.glitch + 3); // the last glass and the room fade out over the site
  };

  // how near the screen the camera can come with the whole screen still in view (on a wide window, it fills it)
  const cover = () => {
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    return Math.max(TV.h / (2 * tan), TV.w / (2 * tan * camera.aspect)) * 0.98;
  };

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    onDone();
  };

  return {
    play,
    dispose() {
      cancelAnimationFrame(raf);
      tl?.kill();
      removeEventListener('resize', resize);
      scene.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [].concat(o.material ?? [])) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }
      });
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

// One wall panel: the date across the middle, on a thin time line that runs top to bottom.
function dateTexture(text, width) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((width * PANEL.h) / PANEL.w);
  const g = c.getContext('2d');
  const u = width / 320;
  g.fillStyle = '#111';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#2b2b2b';
  g.lineWidth = 2 * u;
  g.strokeRect(u, u, c.width - 2 * u, c.height - 2 * u);
  g.fillStyle = '#6a6a6a';
  g.fillRect(c.width / 2 - 0.75 * u, 14 * u, 1.5 * u, c.height - 28 * u);
  g.font = `700 ${40 * u}px "Familjen Grotesk", system-ui, sans-serif`;
  g.letterSpacing = `${-1 * u}px`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const fitW = c.width * 0.86, wide = g.measureText(text).width;
  if (wide > fitW) g.font = `700 ${(40 * u * fitW) / wide}px "Familjen Grotesk", system-ui, sans-serif`;
  g.fillStyle = '#111';
  g.fillRect(c.width * 0.05, c.height / 2 - 28 * u, c.width * 0.9, 56 * u); // a gap in the line for the date
  g.fillStyle = '#e4e4e4';
  g.fillText(text, c.width / 2, c.height / 2);
  return canvasTexture(c);
}

// What the TV shows as the date comes at it: that date, big, white on black.
function dayScreen(text) {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const g = c.getContext('2d');
  const img = g.createImageData(c.width, c.height); // faint snow, so the lit screen reads round the date
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 14 + Math.random() * 34;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.font = '700 210px "Familjen Grotesk", system-ui, sans-serif';
  g.letterSpacing = '-8px';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, c.width / 2, c.height / 2);
  return canvasTexture(c);
}

// What waits behind the glass: the site's first screen, roughly: the project's picture in its monitor and its name.
async function projectScreen(project) {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 900;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0b0b';
  g.fillRect(0, 0, c.width, c.height);
  const img = new Image();
  img.src = project.image;
  try {
    await img.decode();
    const w = 900, h = (w * img.height) / img.width;
    g.fillStyle = '#1c1c1c';
    g.beginPath();
    g.roundRect((c.width - w) / 2 - 18, (c.height - h) / 2 - 18, w + 36, h + 36, 22);
    g.fill();
    g.globalAlpha = 0.55;
    g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
    g.globalAlpha = 1;
  } catch { /* no picture: the name alone */ }
  g.font = `500 250px "${project.font}", system-ui, sans-serif`;
  g.letterSpacing = '-2px';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f2f2f2';
  g.fillText(project.name.toUpperCase(), c.width / 2, c.height / 2);
  return canvasTexture(c);
}

function canvasTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The glass in pieces: a web of cracks round the middle. Each piece flies out toward the camera, turning,
// and falls; at(t) puts it where it is t seconds after the hit.
function crack(map) {
  const reach = Math.hypot(TV.w, TV.h) / 2;
  const ring = RINGS.map((r) => Array.from({ length: RAYS }, (_, i) => {
    const a = ((i + gsap.utils.random(-0.3, 0.3)) / RAYS) * Math.PI * 2;
    const d = r * reach * gsap.utils.random(0.85, 1.15);
    return [Math.cos(a) * d, Math.sin(a) * d];
  }));
  const shapes = [];
  for (let i = 0; i < RAYS; i++) {
    const j = (i + 1) % RAYS;
    shapes.push([[0, 0], ring[0][i], ring[0][j]]);
    for (let r = 1; r < RINGS.length; r++) shapes.push([ring[r - 1][i], ring[r - 1][j], ring[r][j], ring[r][i]]);
  }
  const material = new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 1, color: 0x222222,
    metalness: 0.6, roughness: 0.15, side: THREE.DoubleSide,
  });
  return shapes.map((pts) => {
    const cut = pts.map( // pieces are cut to the screen's edge
     ([x, y]) => [THREE.MathUtils.clamp(x, -TV.w / 2, TV.w / 2), THREE.MathUtils.clamp(y, -TV.h / 2, TV.h / 2)]);
    const mx = cut.reduce((a, p) => a + p[0], 0) / cut.length, my = cut.reduce((a, p) => a + p[1], 0) / cut.length;
    const shape = new THREE.Shape(cut.map(([x, y]) => new THREE.Vector2(x - mx, y - my)));
    const geo = new THREE.ShapeGeometry(shape);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + mx) / TV.w + 0.5, (pos.getY(i) + my) / TV.h + 0.5);
    const mesh = new THREE.Mesh(geo, material);
    const far = Math.hypot(mx, my) / reach; // the middle took the hit, so it flies hardest
    const v = new THREE.Vector3(mx * gsap.utils.random(1.2, 2.6), my * gsap.utils.random(1.2, 2.6) + 0.6, gsap.utils.random(2, 5) * (1.4 - far));
    const spin = new THREE.Vector3(gsap.utils.random(-9, 9), gsap.utils.random(-9, 9), gsap.utils.random(-5, 5));
    const at = (t) => {
      mesh.position.set(mx + v.x * t, my + v.y * t - 4.5 * t * t, 0.025 + v.z * t);
      mesh.rotation.set(spin.x * t, spin.y * t, spin.z * t);
    };
    at(0);
    return { mesh, at };
  });
}
