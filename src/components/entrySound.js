// The sounds of the way in (entryScene.js), all synthesised with the Web Audio API, so there is no file to load.
// Everything runs through one muffle filter, which the slow motion closes down and the release opens again.
// Each cue starts now, on the audio clock; the scene's timeline calls them at its own beats.

const OPEN_HZ = 18000, MUFFLED_HZ = 520;
const MASTER = 0.8;

export function createSound() {
  const ctx = new AudioContext();
  ctx.resume().catch(() => {}); // made inside the press, so a browser lets it play

  const master = ctx.createGain();
  master.gain.value = MASTER;
  const muffle = ctx.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = OPEN_HZ;
  const limit = ctx.createDynamicsCompressor(); // stacked cues never clip
  master.connect(muffle).connect(limit).connect(ctx.destination);

  const room = ctx.createConvolver();
  room.buffer = roomTail(ctx, 2.4);
  const roomOut = ctx.createGain();
  roomOut.gain.value = 0.5;
  room.connect(roomOut).connect(master);

  const white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const wd = white.getChannelData(0);
  for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;

  const now = () => ctx.currentTime;
  const out = (node, wet = 0) => {
    node.connect(master);
    if (wet) { const send = ctx.createGain(); send.gain.value = wet; node.connect(send).connect(room); }
  };
  const env = (gain, at, peak, attack, hold, release) => {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.setValueAtTime(peak, at + attack + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  };
  const noise = (at, dur) => {
    const src = ctx.createBufferSource();
    src.buffer = white;
    src.loop = true;
    src.start(at, Math.random());
    src.stop(at + dur);
    return src;
  };
  const tone = (type, at, dur, from, to) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    osc.start(at);
    osc.stop(at + dur + 0.05);
    return osc;
  };

  return {
    // air rushing past, beating at the rate the ring turns (wubFrom -> wubTo per second)
    whoosh(dur, fromHz, toHz, wubFrom, wubTo, level = 0.5) {
      const at = now();
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 1.1;
      band.frequency.setValueAtTime(fromHz, at);
      band.frequency.exponentialRampToValueAtTime(toHz, at + dur);
      const g = ctx.createGain();
      env(g, at, level, dur * 0.35, dur * 0.3, dur * 0.35);
      const beat = ctx.createGain();
      beat.gain.value = 0.55;
      const lfo = tone('sine', at, dur, wubFrom, wubTo);
      const depth = ctx.createGain();
      depth.gain.value = 0.45;
      lfo.connect(depth).connect(beat.gain);
      noise(at, dur).connect(band).connect(g).connect(beat);
      out(beat, 0.3);
    },

    // everything goes under water: a suck-in swell, a deep drop, a slow heartbeat
    slowDown() {
      const at = now();
      muffle.frequency.cancelScheduledValues(at);
      muffle.frequency.setValueAtTime(OPEN_HZ, at);
      muffle.frequency.exponentialRampToValueAtTime(MUFFLED_HZ, at + 0.45);
      const swell = ctx.createGain();
      env(swell, at - 0.0, 0.5, 0.4, 0, 0.05);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2500;
      noise(at, 0.5).connect(hp).connect(swell);
      out(swell);
      const drop = ctx.createGain();
      env(drop, at + 0.35, 0.9, 0.02, 0.2, 1.8);
      tone('sine', at + 0.35, 2, 95, 30).connect(drop);
      out(drop, 0.4);
      for (const t of [0.95, 1.2]) {
        const beat = ctx.createGain();
        env(beat, at + t, 0.7, 0.01, 0.03, 0.18);
        tone('sine', at + t, 0.25, 70, 45).connect(beat);
        out(beat);
      }
    },

    // the date lights: a clear bell that the muffle cannot hold (it goes around it)
    ding() {
      const at = now();
      for (const [hz, peak] of [[1760, 0.22], [2640, 0.12], [3520, 0.05]]) {
        const g = ctx.createGain();
        env(g, at, peak, 0.004, 0, 1.4);
        tone('sine', at, 1.5, hz, hz).connect(g);
        g.connect(limit);
        const send = ctx.createGain();
        send.gain.value = 0.6;
        g.connect(send).connect(room);
      }
    },

    // the water drains: the muffle opens over dur seconds
    speedUp(dur) {
      const at = now();
      muffle.frequency.cancelScheduledValues(at);
      muffle.frequency.setValueAtTime(MUFFLED_HZ, at);
      muffle.frequency.exponentialRampToValueAtTime(OPEN_HZ, at + dur);
    },

    // the screen wakes: a soft thump and a short electric buzz
    powerOn() {
      const at = now();
      const thump = ctx.createGain();
      env(thump, at, 0.6, 0.005, 0.02, 0.25);
      tone('sine', at, 0.3, 120, 50).connect(thump);
      out(thump);
      const buzz = ctx.createGain();
      env(buzz, at, 0.12, 0.01, 0.15, 0.15);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = 5;
      tone('sawtooth', at, 0.35, 100, 100).connect(band).connect(buzz);
      out(buzz);
    },

    // the date goes through the glass: a body blow, the crack, and the pieces raining down
    impact() {
      const at = now();
      const thud = ctx.createGain();
      env(thud, at, 1, 0.003, 0.05, 0.7);
      tone('sine', at, 0.8, 80, 28).connect(thud);
      out(thud, 0.3);
      const len = Math.floor(ctx.sampleRate * 0.6);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
      const hit = ctx.createBufferSource();
      hit.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1200;
      const crackGain = ctx.createGain();
      crackGain.gain.value = 0.9;
      hit.connect(hp).connect(crackGain);
      out(crackGain, 0.5);
      hit.start(at);
      for (let k = 0; k < 26; k++) {
        const t = at + 0.03 + Math.pow(Math.random(), 1.5) * 0.9;
        const g = ctx.createGain();
        env(g, t, 0.05 + Math.random() * 0.16, 0.002, 0, 0.06 + Math.random() * 0.25);
        tone('sine', t, 0.35, 2400 + Math.random() * 5200, 2400 + Math.random() * 5200).connect(g);
        out(g, 0.4);
      }
    },

    // one tear of a hacked signal: crushed noise at a random pitch
    glitch(dur) {
      const at = now();
      const crush = ctx.createWaveShaper();
      crush.curve = steps(6);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 300 + Math.random() * 3500;
      band.Q.value = 2;
      const g = ctx.createGain();
      env(g, at, 0.35, 0.002, dur, 0.02);
      noise(at, dur + 0.05).connect(crush).connect(band).connect(g);
      tone('square', at, dur, 60 + Math.random() * 400, 60 + Math.random() * 400).connect(band);
      out(g);
    },

    close(afterS) {
      setTimeout(() => ctx.close().catch(() => {}), afterS * 1000);
    },
  };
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

// A staircase transfer curve: the signal snapped to a few levels, like a broken converter.
function steps(levels) {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.round(x * levels) / levels;
  }
  return curve;
}
