import test from 'node:test';
import assert from 'node:assert/strict';
import { at, aim, dragOf, fallTime, speedY } from './towerFlight.js';

const G = 0.003;
const flight = (w, h, vx = 0, vy = 0) => ({ x0: 0, y0: 0, vx, vy, k: dragOf(w, h), g: G });

test('a big piece falls like a stone: almost exactly g t² / 2', () => {
  const f = flight(300, 120);
  const t = 800;
  assert.ok(Math.abs(at(f, t).y - (G * t * t) / 2) / ((G * t * t) / 2) < 0.05);
});

test('a small letter falls more slowly than a big quote and tops out at a steady speed', () => {
  const small = flight(9, 16), big = flight(300, 120);
  assert.ok(fallTime(small, 1000) > fallTime(big, 1000) * 1.1);
  const v1 = speedY(small, 3000), v2 = speedY(small, 6000);
  assert.ok(Math.abs(v1 - v2) / v2 < 0.05, 'terminal speed');
});

test('aiming lands the centre exactly on the brick at the chosen time', () => {
  for (const [w, h, T] of [[9, 16, 900], [300, 120, 600], [60, 40, 1400]]) {
    const f0 = flight(w, h, 0.3, 0.5);
    const f = { ...f0, ...aim(f0, 240, 900, T) };
    const p = at(f, T);
    assert.ok(Math.abs(p.x - 240) < 1e-6 && Math.abs(p.y - 900) < 1e-6);
    assert.ok(Math.abs(fallTime(f, 900) - T) < 0.5, 'and that is when it first comes down through that height');
  }
});

test('a piece tossed upwards comes down through its start height later', () => {
  const f = flight(100, 50, 0, -0.6);
  assert.ok(fallTime(f, 0) > 300);
  assert.equal(fallTime(flight(100, 50), -10), 0);
});
