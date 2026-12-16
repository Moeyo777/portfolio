import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

// The monitor's picture, drawn with plain WebGL (no 3D library: one rectangle and one shader).
// The shader blends the shown project into the next one through a noise displacement.
// mode: 0 screenshot, 1 static (unreleased project), 2 empty desk.
const MODE = { image: 0, static: 1, empty: 2 };
const SWAP_S = 1.0;
const SWAP_REDUCED_S = 0.3;
const STRENGTH = 0.35;
const MAX_DPR = 2;

const vertex = /* glsl */ `
attribute vec2 position;
varying vec2 vUv;
void main() { vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }`;

const fragment = /* glsl */ `
precision highp float;
uniform sampler2D uFrom, uTo;
uniform float uFromAspect, uToAspect, uFromMode, uToMode;
uniform float uProgress, uTime, uAspect, uStrength;
varying vec2 vUv;
const float RADIUS = 0.03;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec3 desk(vec2 uv) {
  float d = distance(uv * vec2(uAspect, 1.0), vec2(0.2 * uAspect, 0.9));
  return mix(vec3(0.29), vec3(0.067), smoothstep(0.0, 1.3, d));
}
vec3 tvStatic(vec2 uv) {
  float t = floor(uTime * 12.0);
  // hash12 (Dave Hoskins): even grain without the diagonal streaks of the sin hash
  vec3 p3 = fract(vec3((floor(uv * vec2(uAspect, 1.0) * 240.0) + t * vec2(37.0, 17.0)).xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  float grain = fract((p3.x + p3.y) * p3.z);
  float band = 0.65 + 0.35 * smoothstep(0.0, 0.12, abs(fract(uv.y * 0.6 - uTime * 0.05) - 0.5));
  float scan = 0.88 + 0.12 * sin(uv.y * 700.0);
  return vec3(0.06 + grain * 0.32 * band * scan);
}
vec3 layer(sampler2D tex, float aspect, float mode, vec2 uv) {
  if (mode > 1.5) return desk(uv);
  if (mode > 0.5) return tvStatic(uv);
  float s = 0.86; // the screenshot sits inside the desk, like a window
  vec2 size = aspect > uAspect ? vec2(s, s * uAspect / aspect) : vec2(s * aspect / uAspect, s);
  vec2 iuv = (uv - 0.5) / size + 0.5;
  // rounded corners: distance to a rounded box, measured in desk heights
  vec2 q = abs((uv - 0.5) * vec2(uAspect, 1.0)) - (size * 0.5 * vec2(uAspect, 1.0) - RADIUS);
  float outside = length(max(q, 0.0)) - RADIUS;
  if (outside > 0.0) return desk(uv);
  return vec3(dot(texture2D(tex, iuv).rgb, vec3(0.299, 0.587, 0.114)));
}
void main() {
  float p = uProgress;
  float n = noise(vUv * vec2(uAspect, 1.0) * 2.5);
  vec3 a = layer(uFrom, uFromAspect, uFromMode, vUv + vec2(0.0, n * p * uStrength));
  vec3 b = layer(uTo, uToAspect, uToMode, vUv - vec2(0.0, n * (1.0 - p) * uStrength));
  float m = smoothstep(0.0, 1.0, clamp(p * 1.4 - 0.2 + (n - 0.5) * 0.4, 0.0, 1.0));
  gl_FragColor = vec4(mix(a, b, m), 1.0);
}`;

const UNIFORMS = ['uFrom', 'uTo', 'uFromAspect', 'uToAspect', 'uFromMode', 'uToMode', 'uProgress', 'uTime', 'uAspect', 'uStrength'];

function compile(gl) {
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const loc = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)]));
  return { program, buffer, loc };
}

// A screenshot bigger than the screen is scaled down once by the browser's own high-quality resampler:
// without mipmaps (WebGL1, non-power-of-two) the shader would skip pixels and text would shimmer.
// shortcut: sized for the canvas at load time; a much larger window later gets the same picture.
function shrink(img, width) {
  if (!width || img.naturalWidth <= width) return img;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round(width * img.naturalHeight / img.naturalWidth);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function makeTexture(gl, img) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  // screenshots are not power-of-two sizes: no mipmaps, clamp at the edges
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return t;
}

// One frame: fit the canvas to its box, set the uniforms, draw the rectangle.
function draw(gl, ctx, state) {
  const c = gl.canvas;
  const dpr = Math.min(devicePixelRatio, MAX_DPR);
  const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
  const { loc } = ctx;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, state.from.tex); gl.uniform1i(loc.uFrom, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, state.to.tex); gl.uniform1i(loc.uTo, 1);
  gl.uniform1f(loc.uFromAspect, state.from.aspect); gl.uniform1f(loc.uFromMode, state.from.mode);
  gl.uniform1f(loc.uToAspect, state.to.aspect); gl.uniform1f(loc.uToMode, state.to.mode);
  gl.uniform1f(loc.uProgress, state.progress); gl.uniform1f(loc.uTime, state.time);
  gl.uniform1f(loc.uAspect, w / h || 1.6); gl.uniform1f(loc.uStrength, state.strength);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

export default function Screen({ project, projects, reduced }) {
  const canvas = useRef(null);
  const ctx = useRef(null); // { gl, program, buffer, loc, blank, textures }
  const state = useRef(null); // what the shader shows: from, to, progress, time, strength
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  useEffect(() => {
    const gl = canvas.current.getContext('webgl', { antialias: false });
    if (!gl) { setFailed(true); return undefined; }
    let c;
    try { c = { gl, ...compile(gl), blank: makeTexture(gl, null), textures: {} }; } catch { setFailed(true); return undefined; }
    ctx.current = c;
    const empty = { tex: c.blank, aspect: 1, mode: MODE.empty };
    state.current = { from: empty, to: empty, progress: 1, time: 0, strength: STRENGTH };

    let alive = true;
    projects.filter((p) => p.image).forEach((p) => {
      const img = new Image();
      img.onload = () => {
        if (!alive) return;
        c.textures[p.id] = { tex: makeTexture(gl, shrink(img, Math.round(gl.canvas.clientWidth * Math.min(devicePixelRatio, MAX_DPR)))), aspect: img.naturalWidth / img.naturalHeight };
        setLoaded((n) => n + 1);
      };
      img.src = p.image;
    });

    let raf = 0, last = performance.now();
    const frame = (now) => {
      const s = state.current;
      if (!reducedRef.current) s.time += (now - last) / 1000;
      s.strength = reducedRef.current ? 0 : STRENGTH;
      last = now;
      draw(gl, c, s);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      gsap.killTweensOf(state.current);
      [c.blank, ...Object.values(c.textures).map((t) => t.tex)].forEach((t) => gl.deleteTexture(t));
      gl.deleteBuffer(c.buffer);
      gl.deleteProgram(c.program);
      ctx.current = null;
    };
  }, [projects]);

  useEffect(() => {
    const c = ctx.current, s = state.current;
    if (!c) return;
    const img = c.textures[project.id];
    let slot = { tex: c.blank, aspect: 1, mode: MODE.empty };
    if (project.secret) slot = { tex: c.blank, aspect: 1, mode: MODE.static };
    else if (img) slot = { ...img, mode: MODE.image };
    if (slot.tex === s.to.tex && slot.mode === s.to.mode) return; // another picture finished loading
    // Start from whatever is mostly on screen now, so a fast scroll carries on instead of jumping back.
    if (s.progress >= 0.5) s.from = s.to;
    s.to = slot;
    gsap.fromTo(s, { progress: 0 }, {
      progress: 1, duration: reduced ? SWAP_REDUCED_S : SWAP_S, ease: 'power3.inOut', overwrite: true,
    });
  }, [project, loaded, reduced]);

  const label = project.secret ? 'Unreleased project, screen shows static' : `${project.name} screenshot`;
  return (
    <div className="desk" role="img" aria-label={label}>
      <canvas ref={canvas} />
      {failed && project.image && <img className="desk-fallback" src={project.image} alt="" />}
    </div>
  );
}
