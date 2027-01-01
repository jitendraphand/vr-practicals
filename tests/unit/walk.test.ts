import test from 'node:test';
import assert from 'node:assert/strict';
import { crowded, floorAt, furnish, step } from '../../src/base/lab/floor.ts';
import { boxes, ROOM, SLIDES } from '../../src/base/lab/layout.ts';
import { seeded } from '../../src/base/random.ts';

test('the usual place at the bench can always be left, in every open direction', () => {
  assert.deepEqual(step(0, 0.6, 0, 0.02), [0, 0.62]);
  assert.deepEqual(step(0, 0.6, 0, -0.02), [0, 0.6]);
});

test('ten thousand wandering steps never end inside furniture or a wall', () => {
  const r = seeded(4);
  let [x, z, a] = [0, 0.7, 0];
  const seen = new Set<string>();
  for (let i = 0; i < 10000; i++) {
    a += (r() - 0.5) * 0.9;
    [x, z] = step(x, z, Math.cos(a) * 0.06, Math.sin(a) * 0.06);
    assert.equal(crowded(x, z), 0, `${x}, ${z}`);
    assert.ok(Math.abs(x) < ROOM.x && z > ROOM.zBack && z < ROOM.zFront);
    for (const b of boxes()) if (b.mat === 'bench' || b.mat === 'teak') assert.ok(b.c[1] > 1.7 || Math.abs(x - b.c[0]) > b.s[0] / 2 || Math.abs(z - b.c[2]) > b.s[2] / 2 || b.c[1] + b.s[1] / 2 < 0.12);
    seen.add(`${Math.round(x)} ${Math.round(z)}`);
  }
  assert.ok(seen.size > 18, `only reached ${seen.size} parts of the room`);
});

test('walking into a table slides along it instead of sticking', () => {
  let [x, z] = [1.3, 1.6];
  const from = z;
  for (let i = 0; i < 60; i++) [x, z] = step(x, z, 0.02, -0.012);
  assert.ok(from - z > 0.3 || x > 1.6);
  assert.equal(crowded(x, z), 0);
});

test('pointing at the floor works in the open, and not through furniture', () => {
  const eye: [number, number, number] = [0, 1.6, 0.7];
  const to = (x: number, y: number, z: number): [number, number, number] => {
    const d = [x - eye[0], y - eye[1], z - eye[2]];
    const l = Math.hypot(...d);
    return [d[0] / l, d[1] / l, d[2] / l];
  };
  const open = floorAt(eye, to(1.2, 0, 1.6));
  assert.ok(open && Math.abs(open[0] - 1.2) < 1e-6 && Math.abs(open[1] - 1.6) < 1e-6);
  assert.equal(floorAt(eye, to(0, 0, -0.6)), null);
  assert.equal(floorAt(eye, to(1, 1.6, -3)), null);
});

test('in the lesson nobody can walk through the slides, and the way round them is open', () => {
  furnish('slides');
  assert.ok(crowded(0, -1) > 0, 'the slides are solid');
  assert.equal(crowded(0, 0.6), 0, 'the usual place is free');
  let [x, z] = [0, 0.6];
  for (let i = 0; i < 200; i++) [x, z] = step(x, z, 0, -0.03);
  assert.ok(z > SLIDES.front, `walked into the slides: ${z}`);
  const r = seeded(9);
  let a = 0;
  let far = 0;
  for (let i = 0; i < 10000; i++) {
    a += (r() - 0.5) * 0.9;
    [x, z] = step(x, z, Math.cos(a) * 0.06, Math.sin(a) * 0.06);
    assert.equal(crowded(x, z), 0, `${x}, ${z}`);
    far = Math.min(far, z);
  }
  assert.ok(far < -1.2, `could not walk along the side of the slides: ${far}`);
  furnish('bench');
});
