// Works out how daylight falls in the laboratory and saves it as one picture: src/assets/light.webp with the
// student's bench in the room, or src/assets/light-slides.webp with the slides.
// The headset then only has to multiply two pictures, so the room looks soft and real at almost no cost.
// Run it again after changing src/base/lab/layout.ts:   npm run light   (takes about three minutes, needs ffmpeg)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { boxes, faces, stamp, COLOR, WINDOWS, ROOM, SUN, PAD } from '../src/base/lab/layout.ts';

const SUN_LIGHT = [8.4, 6.8, 4.9];
const SKY = (y) => (y > 0.02 ? [1.5 + 0.9 * (1 - y), 1.75 + 0.75 * (1 - y), 2.15 + 0.35 * (1 - y)] : [0.62, 0.66, 0.44]);
/** The brightest value the picture can hold. */
const TOP = 4;

const setting = process.argv[3] ?? 'bench';
const list = boxes(setting);
const atlas = faces(list);
const { width: W, height: H } = atlas;
const N = W * H;

// ---- a small tree of boxes for quick ray tests ----
const lo = new Float64Array(list.length * 3);
const hi = new Float64Array(list.length * 3);
list.forEach((b, i) => {
  for (let k = 0; k < 3; k++) {
    lo[i * 3 + k] = b.c[k] - b.s[k] / 2;
    hi[i * 3 + k] = b.c[k] + b.s[k] / 2;
  }
});
const nodes = [];
(function build(ids) {
  const n = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], ids: null, a: -1, b: -1 };
  const at = nodes.push(n) - 1;
  for (const i of ids) for (let k = 0; k < 3; k++) {
    n.lo[k] = Math.min(n.lo[k], lo[i * 3 + k]);
    n.hi[k] = Math.max(n.hi[k], hi[i * 3 + k]);
  }
  if (ids.length <= 3) n.ids = ids;
  else {
    const s = [0, 1, 2].map((k) => n.hi[k] - n.lo[k]);
    const k = s.indexOf(Math.max(...s));
    ids.sort((a, b) => lo[a * 3 + k] + hi[a * 3 + k] - lo[b * 3 + k] - hi[b * 3 + k]);
    const m = ids.length >> 1;
    n.a = nodes.length;
    build(ids.slice(0, m));
    n.b = nodes.length;
    build(ids.slice(m));
  }
  return at;
})(list.map((_, i) => i));

const stack = new Int32Array(64);
const hit = { box: -1, t: 0, axis: 0, sign: 0 };
function trace(ox, oy, oz, dx, dy, dz, far, any) {
  const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
  let best = far, top = 0;
  hit.box = -1;
  stack[top++] = 0;
  while (top) {
    const n = nodes[stack[--top]];
    let a = (n.lo[0] - ox) * ix, b = (n.hi[0] - ox) * ix;
    let t0 = Math.min(a, b), t1 = Math.max(a, b);
    a = (n.lo[1] - oy) * iy; b = (n.hi[1] - oy) * iy;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    a = (n.lo[2] - oz) * iz; b = (n.hi[2] - oz) * iz;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t1 < 0 || t0 > t1 || t0 > best) continue;
    if (!n.ids) { stack[top++] = n.a; stack[top++] = n.b; continue; }
    for (const i of n.ids) {
      const x0 = (lo[i * 3] - ox) * ix, x1 = (hi[i * 3] - ox) * ix;
      const y0 = (lo[i * 3 + 1] - oy) * iy, y1 = (hi[i * 3 + 1] - oy) * iy;
      const z0 = (lo[i * 3 + 2] - oz) * iz, z1 = (hi[i * 3 + 2] - oz) * iz;
      const tx = Math.min(x0, x1), ty = Math.min(y0, y1), tz = Math.min(z0, z1);
      const near = Math.max(tx, ty, tz);
      const away = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));
      if (near > away || near < 1e-6 || near >= best) continue;
      if (any) return true;
      best = near;
      hit.box = i;
      hit.axis = near === tx ? 0 : near === ty ? 1 : 2;
      hit.sign = (hit.axis === 0 ? dx : hit.axis === 1 ? dy : dz) > 0 ? 0 : 1;
    }
  }
  hit.t = best;
  return hit.box >= 0;
}

const faceOf = new Int32Array(list.length * 6).fill(-1);
atlas.faces.forEach((f, i) => {
  const axis = f.n[0] ? 0 : f.n[1] ? 1 : 2;
  faceOf[f.box * 6 + axis * 2 + (f.n[axis] > 0 ? 1 : 0)] = i;
});
const paint = atlas.faces.map((f) => COLOR[f.mat].map((c, k) => Math.min(0.92, c * f.tint[k])));

let seed = 1;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const inside = (x, y, z, self) => {
  for (let i = 0; i < list.length; i++)
    if (i !== self && x > lo[i * 3] && x < hi[i * 3] && y > lo[i * 3 + 1] && y < hi[i * 3 + 1] && z > lo[i * 3 + 2] && z < hi[i * 3 + 2]) return true;
  return false;
};

function direct(f, px, py, pz, out) {
  const [nx, ny, nz] = f.n;
  // The sun, a little larger than life so that the edges of its patches are soft.
  const c = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
  let s = 0;
  if (c > 0)
    for (let i = 0; i < 24; i++) {
      const r = 0.014;
      if (!trace(px, py, pz, SUN[0] + (rnd() - 0.5) * 2 * r, SUN[1] + (rnd() - 0.5) * 2 * r, SUN[2] + (rnd() - 0.5) * 2 * r, 40, true)) s += 1 / 24;
    }
  out[0] = s * c * SUN_LIGHT[0];
  out[1] = s * c * SUN_LIGHT[1];
  out[2] = s * c * SUN_LIGHT[2];
  // The sky, seen through each window.
  for (const w of WINDOWS) {
    const g = 5;
    for (let a = 0; a < g; a++) for (let b = 0; b < g; b++) {
      const qx = -ROOM.x - 0.25;
      const qy = w.y0 + ((a + rnd()) / g) * (w.y1 - w.y0);
      const qz = w.z - w.w / 2 + ((b + rnd()) / g) * w.w;
      let dx = qx - px, dy = qy - py, dz = qz - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      const d = Math.sqrt(d2);
      dx /= d; dy /= d; dz /= d;
      const cs = nx * dx + ny * dy + nz * dz;
      if (cs <= 0 || dx >= 0) continue;
      if (trace(px, py, pz, dx, dy, dz, d, true)) continue;
      const k = ((cs * -dx) / d2) * ((w.w * (w.y1 - w.y0)) / (g * g)) / Math.PI;
      const sky = SKY(dy);
      out[0] += k * sky[0] * 3.6;
      out[1] += k * sky[1] * 3.6;
      out[2] += k * sky[2] * 3.6;
    }
  }
}

function gather(f, px, py, pz, rays, light, out) {
  const n = f.n;
  const axis = n[0] ? 0 : n[1] ? 1 : 2;
  const g = Math.round(Math.sqrt(rays));
  out[0] = out[1] = out[2] = 0;
  const d = [0, 0, 0];
  for (let a = 0; a < g; a++) for (let b = 0; b < g; b++) {
    const r = Math.sqrt((a + rnd()) / g);
    const t = ((b + rnd()) / g) * 6.283185;
    const up = Math.sqrt(Math.max(0, 1 - r * r));
    d[axis] = up * n[axis];
    d[(axis + 1) % 3] = r * Math.cos(t);
    d[(axis + 2) % 3] = r * Math.sin(t);
    if (!trace(px, py, pz, d[0], d[1], d[2], 40, false)) continue;
    const fi = faceOf[hit.box * 6 + hit.axis * 2 + hit.sign];
    if (fi < 0) continue;
    const q = atlas.faces[fi];
    const hx = px + d[0] * hit.t - q.o[0], hy = py + d[1] * hit.t - q.o[1], hz = pz + d[2] * hit.t - q.o[2];
    const ul = q.u[0] + q.u[1] + q.u[2], vl = q.v[0] + q.v[1] + q.v[2];
    const u = (q.u[0] ? hx : q.u[1] ? hy : hz) / ul;
    const v = (q.v[0] ? hx : q.v[1] ? hy : hz) / vl;
    const i = ((q.y + Math.min(q.h - 1, Math.max(0, (v * q.h) | 0))) * W + q.x + Math.min(q.w - 1, Math.max(0, (u * q.w) | 0))) * 3;
    const c = paint[fi];
    out[0] += light[i] * c[0];
    out[1] += light[i + 1] * c[1];
    out[2] += light[i + 2] * c[2];
  }
  const k = 1 / (g * g);
  out[0] *= k; out[1] *= k; out[2] *= k;
}

function eachTexel(f, fn) {
  for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
    const a = (i + 0.5) / f.w, b = (j + 0.5) / f.h;
    fn(
      (f.y + j) * W + f.x + i,
      f.o[0] + f.u[0] * a + f.v[0] * b + f.n[0] * 0.0015,
      f.o[1] + f.u[1] * a + f.v[1] * b + f.n[1] * 0.0015,
      f.o[2] + f.u[2] * a + f.v[2] * b + f.n[2] * 0.0015,
    );
  }
}

if (!isMainThread) {
  const { D, L, I, V } = workerData;
  const dir = new Float32Array(D), light = new Float32Array(L), ind = new Float32Array(I), ok = new Uint8Array(V);
  const out = [0, 0, 0];
  parentPort.on('message', ({ job, ids, rays }) => {
    seed = ids[0] * 7919 + rays;
    for (const id of ids) {
      const f = atlas.faces[id];
      eachTexel(f, (k, x, y, z) => {
        if (job === 'direct') {
          // The plinth of the student's bench goes on below the floor, where there is no light to find.
          ok[k] = y < -0.001 || inside(x, y, z, f.box) ? 2 : 1;
          if (ok[k] === 2) return;
          direct(f, x, y, z, out);
          dir.set(out, k * 3);
        } else if (ok[k] === 1) {
          gather(f, x, y, z, rays, light, out);
          ind.set(out, k * 3);
        }
      });
    }
    parentPort.postMessage('done');
  });
} else {
  const rays = Number(process.argv[2] ?? 256);
  const shared = (bytes) => new SharedArrayBuffer(bytes);
  const D = shared(N * 12), L = shared(N * 12), I = shared(N * 12), V = shared(N);
  const dir = new Float32Array(D), light = new Float32Array(L), ind = new Float32Array(I), ok = new Uint8Array(V);
  const crew = cpus().map(() => new Worker(fileURLToPath(import.meta.url), { argv: process.argv.slice(2), workerData: { D, L, I, V } }));
  const run = (job, rays = 0) => {
    const bags = [];
    let bag = [], size = 0;
    atlas.faces.forEach((f, i) => {
      bag.push(i);
      size += f.w * f.h;
      if (size > 3000) { bags.push(bag); bag = []; size = 0; }
    });
    if (bag.length) bags.push(bag);
    return Promise.all(crew.map((w) => new Promise((done) => {
      const next = () => {
        const ids = bags.pop();
        if (!ids) { w.off('message', next); return done(); }
        w.postMessage({ job, ids, rays });
      };
      w.on('message', next);
      next();
    })));
  };
  const t = Date.now();
  await run('direct');
  light.set(dir);
  // A big face with no usable texel, such as the whole floor, means a mistake above and not a dark corner.
  for (const f of atlas.faces) {
    let n = 0;
    eachTexel(f, (k) => void (n += ok[k] === 1));
    if (f.w * f.h > 9000 && !n) throw new Error(`no light was worked out for a face of ${f.w} x ${f.h}`);
  }
  for (const n of [36, 36, 64, rays]) {
    await run('gather', n);
    for (let i = 0; i < N * 3; i++) light[i] = dir[i] + ind[i];
    console.log(`bounce, ${n} rays, ${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
  await Promise.all(crew.map((w) => w.terminate()));

  // Smooth the bounced light inside each face, then fill hidden texels and the padding from their neighbours.
  const soft = new Float32Array(ind);
  for (const f of atlas.faces) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
    const k = (f.y + j) * W + f.x + i;
    if (ok[k] !== 1) continue;
    let s = 0, r = [0, 0, 0];
    const R = Math.min(5, Math.max(2, Math.min(f.w, f.h) >> 5));
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      const x = i + a, y = j + b;
      if (x < 0 || y < 0 || x >= f.w || y >= f.h) continue;
      const m = (f.y + y) * W + f.x + x;
      if (ok[m] !== 1) continue;
      const w = Math.exp(-(a * a + b * b) / (2 * R));
      s += w;
      for (let c = 0; c < 3; c++) r[c] += ind[m * 3 + c] * w;
    }
    for (let c = 0; c < 3; c++) soft[k * 3 + c] = r[c] / s;
  }
  const rgb = new Float32Array(N * 3);
  const good = new Uint8Array(N);
  for (let k = 0; k < N; k++) if (ok[k] === 1) {
    good[k] = 1;
    for (let c = 0; c < 3; c++) rgb[k * 3 + c] = dir[k * 3 + c] + soft[k * 3 + c];
  }
  for (let pass = 0; pass < 12; pass++) {
    const was = Uint8Array.from(good);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (was[k]) continue;
      let n = 0;
      const r = [0, 0, 0];
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const X = x + a, Y = y + b;
        if (X < 0 || Y < 0 || X >= W || Y >= H || !was[Y * W + X]) continue;
        n++;
        for (let c = 0; c < 3; c++) r[c] += rgb[(Y * W + X) * 3 + c];
      }
      if (!n) continue;
      good[k] = 1;
      for (let c = 0; c < 3; c++) rgb[k * 3 + c] = r[c] / n;
    }
  }
  // Parts that nothing can see still get a believable shade, in case a hair of them shows at a joint.
  for (const f of atlas.faces) {
    const m = [0, 0, 0, 0];
    for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
      const k = (f.y + j) * W + f.x + i;
      if (!good[k]) continue;
      m[3]++;
      for (let c = 0; c < 3; c++) m[c] += rgb[k * 3 + c];
    }
    for (let j = -PAD; j < f.h + PAD; j++) for (let i = -PAD; i < f.w + PAD; i++) {
      const k = (f.y + j) * W + f.x + i;
      if (k >= 0 && k < N && !good[k]) for (let c = 0; c < 3; c++) rgb[k * 3 + c] = m[3] ? m[c] / m[3] : [0.3, 0.29, 0.27][c];
    }
  }
  const bytes = Buffer.alloc(N * 3);
  const s = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  for (let i = 0; i < N * 3; i++) bytes[i] = Math.round(255 * Math.min(1, s(Math.min(1, rgb[i] / TOP)) + (Math.random() - 0.5) / 255 > 0 ? Math.min(1, Math.max(0, s(Math.min(1, rgb[i] / TOP)))) : 0));
  const file = fileURLToPath(new URL(`../src/assets/light${setting === 'bench' ? '' : `-${setting}`}.webp`, import.meta.url));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-c:v', 'libwebp', '-quality', '93', '-compression_level', '6', file], { input: bytes, maxBuffer: 1e9 });
  if (r.status) throw new Error(String(r.stderr));
  writeFileSync(new URL(`../src/base/lab/light${setting === 'bench' ? '' : `-${setting}`}.json`, import.meta.url), JSON.stringify({ stamp: stamp(atlas), top: TOP }) + '\n');
  console.log(`saved ${W} x ${H} in ${((Date.now() - t) / 1000).toFixed(0)} s`);
}
