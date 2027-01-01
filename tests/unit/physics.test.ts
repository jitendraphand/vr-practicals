import test from 'node:test';
import assert from 'node:assert/strict';
import { InclineModel, seeded, heightCm, G, START_S, STOP_S, type SlipEvent } from '../../src/practicals/friction/physics.ts';

const DEG = Math.PI / 180;

/** Raises the plane at a steady rate until the block slips, and returns the slip. */
function raise(m: InclineModel, degPerSec: number, dt = 1 / 72): SlipEvent {
  m.target = m.theta = 0;
  for (let i = 0; i < 400; i++) m.step(dt);
  m.place(START_S);
  let slip: SlipEvent | null = null;
  m.onSlip = (e) => (slip = e);
  for (let i = 0; i < 72 * 60 && !slip; i++) {
    m.target += degPerSec * DEG * dt;
    m.step(dt);
  }
  assert.ok(slip, 'the block never slipped');
  return slip;
}

test('a slow lift gives the right coefficient, on 200 different benches', () => {
  const errors: number[] = [];
  for (let seed = 1; seed <= 200; seed++) {
    const m = new InclineModel(seeded(seed));
    const mus = [1, 2, 3, 4, 5].map(() => raise(m, 3).hCm / 50);
    const mean = mus.reduce((a, b) => a + b) / 5;
    errors.push(mean / m.mu.wood.s - 1);
  }
  const bias = errors.reduce((a, b) => a + b) / errors.length;
  assert.ok(Math.abs(bias) < 0.005, `bias ${bias}`);
  assert.ok(Math.max(...errors.map(Math.abs)) < 0.04, 'worst five-reading mean is within 4%');
});

test('single readings vary a little, as real ones do, but by 5% at most', () => {
  const m = new InclineModel(seeded(7));
  const mus = Array.from({ length: 60 }, () => raise(m, 3).hCm / 50 / m.mu.wood.s);
  const sd = Math.sqrt(mus.reduce((t, x) => t + (x - 1) ** 2, 0) / mus.length);
  assert.ok(sd > 0.012 && sd < 0.035, `sd ${sd}`);
  assert.ok(mus.every((x) => x > 0.945 && x < 1.06));
});

test('the same seed replays the same bench', () => {
  const run = () => {
    const m = new InclineModel(seeded(42));
    return [raise(m, 3).hCm, raise(m, 3).hCm];
  };
  assert.deepEqual(run(), run());
});

test('a fast lift slips early and says so; a slow one does not', () => {
  const m = new InclineModel(seeded(3));
  const slow = raise(m, 3);
  const fast = raise(m, 20);
  assert.equal(slow.rushed, false);
  assert.equal(fast.rushed, true);
  assert.ok(fast.hCm < slow.hCm * 0.95);
});

test('sandpaper always needs a steeper plane than wood, and both fit on the scale', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const m = new InclineModel(seeded(seed));
    const wood = raise(m, 3).hCm;
    m.surface = 'sandpaper';
    const sand = raise(m, 3).hCm;
    assert.ok(sand > wood + 4 && sand < 40, `${wood} ${sand}`);
  }
});

test('the result does not depend on the frame rate', () => {
  const at = (fps: number) => raise(new InclineModel(seeded(11)), 3, 1 / fps).hCm;
  assert.ok(Math.abs(at(72) - at(120)) < 0.15);
  assert.ok(Math.abs(at(72) - at(30)) < 0.3);
});

test('once moving, the block accelerates at g(sin θ − μk cos θ)', () => {
  const m = new InclineModel(seeded(5));
  raise(m, 3);
  m.target = m.theta;
  const a = G * (Math.sin(m.theta) - m.mu.wood.k * Math.cos(m.theta));
  const dt = 1 / 1000;
  m.v = 0;
  const s0 = m.s;
  for (let i = 0; i < 300; i++) m.step(dt);
  assert.ok(Math.abs(m.v - a * 0.3) < 0.01);
  assert.ok(Math.abs(s0 - m.s - 0.5 * a * 0.09) < 0.005);
  for (let i = 0; i < 3000; i++) m.step(dt);
  assert.equal(m.block, 'stopped');
  assert.equal(m.s, STOP_S);
});

test('a block on a flat or gently tilted plane stays put', () => {
  const m = new InclineModel(seeded(9));
  m.place(START_S);
  m.target = 12 * DEG;
  for (let i = 0; i < 7200; i++) m.step(1 / 72);
  assert.equal(m.block, 'resting');
  assert.ok(Math.abs(heightCm(m.theta) - 50 * Math.tan(12 * DEG)) < 0.01);
});
