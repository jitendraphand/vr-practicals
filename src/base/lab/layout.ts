// The laboratory as plain data: a list of boxes. The light baker (scripts/bake-light.mjs) and the
// headset (room.ts) both read this one list, so the baked light always lines up with what is drawn.
// Distances are in metres. The student stands at z = +0.6 and looks towards -z. Windows are on the left.

export type Mat = 'plaster' | 'dado' | 'line' | 'floor' | 'ceiling' | 'teak' | 'dark' | 'bench' | 'board' | 'chart' | 'paper' | 'metal' | 'books' | 'proxy';

/** Base colours, used by the baker for bounced light and by the headset where there is no picture. */
export const COLOR: Record<Mat, [number, number, number]> = {
  plaster: [0.86, 0.82, 0.74],
  dado: [0.3, 0.45, 0.42],
  line: [0.1, 0.17, 0.16],
  floor: [0.42, 0.44, 0.4],
  ceiling: [0.9, 0.88, 0.83],
  teak: [0.42, 0.21, 0.1],
  dark: [0.17, 0.085, 0.045],
  bench: [0.45, 0.24, 0.12],
  board: [0.035, 0.085, 0.07],
  chart: [0.72, 0.68, 0.58],
  paper: [0.8, 0.76, 0.66],
  metal: [0.3, 0.3, 0.3],
  books: [0.4, 0.24, 0.16],
  proxy: [0.5, 0.5, 0.5],
};

export interface Box {
  mat: Mat;
  /** Centre and size. */
  c: [number, number, number];
  s: [number, number, number];
  /** Light samples per metre. */
  d: number;
  tint?: [number, number, number];
  /** Part of the student's own bench, which is raised or lowered to suit them. */
  own?: boolean;
  /** A stand-in that people cannot walk through. */
  solid?: boolean;
}

/** What stands in the middle of the room: the student's bench, or the five slides. */
export type Setting = 'bench' | 'slides';
/** The five slides, side by side. They run down towards the student. tilt is in radians. */
export const SLIDES = { n: 5, pitch: 0.4, w: 0.32, back: -2.35, front: -0.15, low: 0.5, tilt: (13 * Math.PI) / 180 };
/** Height of the sliding surface at this z. */
export const slideY = (z: number) => SLIDES.low + (SLIDES.front - z) * Math.tan(SLIDES.tilt);

export const ROOM = { x: 4, y: 3.3, zBack: -3.4, zFront: 3.6 };
export const TABLE_Y = 0.76;
export const BENCH = { w: 1.7, d: 0.84, z: 0.0 };
export const WINDOWS = [-2.0, 0, 2.0].map((z) => ({ z, w: 1.34, y0: 1.0, y1: 2.86 }));
/** Direction towards the sun. */
export const SUN: [number, number, number] = norm([-0.66, 0.44, 0.52]);

function norm(v: [number, number, number]): [number, number, number] {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function boxes(setting: Setting = 'bench'): Box[] {
  const out: Box[] = [];
  const add = (mat: Mat, c: Box['c'], s: Box['s'], d: number, tint?: Box['tint']) => out.push({ mat, c, s, d, tint });
  /** From corner to corner, which is easier for walls. */
  const span = (mat: Mat, a: Box['c'], b: Box['c'], d: number, tint?: Box['tint']) =>
    add(mat, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])], d, tint);
  const { x: X, y: Y, zBack: B, zFront: F } = ROOM;
  const T = 0.24;
  const DADO = 1.02;

  span('floor', [-X - T, -0.1, B - T], [X + T, 0, F + T], 36);
  span('ceiling', [-X - T, Y, B - T], [X + T, Y + 0.1, F + T], 16);
  // Walls in two tones, as in most school buildings here: washable paint below, lime white above.
  const wall = (a: [number, number], b: [number, number], y0: number, y1: number) => {
    const part = (mat: Mat, lo: number, hi: number) => {
      const p = Math.max(lo, y0);
      const q = Math.min(hi, y1);
      if (q > p) span(mat, [a[0], p, a[1]], [b[0], q, b[1]], 30);
    };
    part('dado', 0, DADO);
    part('line', DADO, DADO + 0.035);
    part('plaster', DADO + 0.035, Y);
  };
  wall([-X - T, B - T], [X + T, B], 0, Y);
  wall([-X - T, F], [X + T, F + T], 0, Y);
  wall([X, B], [X + T, F], 0, Y);
  // The window wall, built around its three openings.
  let z = B;
  for (const w of WINDOWS) {
    wall([-X - T, z], [-X, w.z - w.w / 2], 0, Y);
    // These two reach a little behind their neighbours, so that no crack can show between them.
    wall([-X - T, w.z - w.w / 2 - 0.01], [-X - 0.0003, w.z + w.w / 2 + 0.01], 0, w.y0);
    wall([-X - T, w.z - w.w / 2 - 0.01], [-X - 0.0003, w.z + w.w / 2 + 0.01], w.y1, Y);
    z = w.z + w.w / 2;
  }
  wall([-X - T, z], [-X, F], 0, Y);
  for (const w of WINDOWS) {
    const x = -X - 0.13;
    const h = w.y1 - w.y0;
    span('teak', [-X - T, w.y0 - 0.03, w.z - w.w / 2 - 0.05], [-X + 0.07, w.y0 + 0.01, w.z + w.w / 2 + 0.05], 40);
    for (const s of [-1, 1]) add('teak', [x, w.y0 + h / 2, w.z + (s * (w.w - 0.06)) / 2], [0.07, h, 0.06], 24);
    for (const y of [w.y0 + 0.03, w.y0 + h * 0.68, w.y1 - 0.03]) add('teak', [x, y, w.z], [0.07, 0.06, w.w], 24);
    add('teak', [x, w.y0 + h / 2, w.z], [0.05, h, 0.045], 24);
    for (const s of [-1, 1]) add('teak', [x, w.y0 + h * 0.34, w.z + (s * w.w) / 4], [0.03, h * 0.68, 0.022], 20);
  }
  // Skirting.
  span('line', [-X, 0, B], [X, 0.12, B + 0.018], 20);
  span('line', [X - 0.018, 0, B], [X, 0.12, F], 20);
  span('line', [-X, 0, B], [-X + 0.018, 0.12, F], 20);
  // Ceiling beams.
  for (const bz of [-2.3, -0.35, 1.6]) add('dark', [0, Y - 0.1, bz], [2 * X, 0.2, 0.16], 14);

  if (setting === 'bench') {
    // The student's bench. Its plinth runs below the floor, so it can be raised without floating.
    const by = TABLE_Y;
    const first = out.length;
    add('bench', [0, by - 0.022, BENCH.z], [BENCH.w, 0.044, BENCH.d], 170);
    add('teak', [0, by - 0.09, BENCH.z], [BENCH.w - 0.14, 0.092, BENCH.d - 0.12], 40);
    for (const sx of [-1, 1]) {
      add('teak', [sx * (BENCH.w / 2 - 0.25), by - 0.36, BENCH.z - 0.06], [0.42, 0.46, BENCH.d - 0.22], 40);
      add('dark', [sx * (BENCH.w / 2 - 0.25), by - 0.84, BENCH.z - 0.06], [0.38, 0.56, BENCH.d - 0.3], 30);
    }
    for (const b of out.slice(first)) b.own = true;
    add('proxy', [0, TABLE_Y + 0.01, -0.06], [0.8, 0.02, 0.2], 8);
  } else {
    // The slides are drawn with their own materials. These stand in for them, so that the room gets their shadow.
    const half = (SLIDES.n * SLIDES.pitch) / 2;
    const parts = 11;
    for (let i = 0; i < parts; i++) {
      const step = (SLIDES.front - SLIDES.back) / parts;
      const z = SLIDES.back + step * (i + 0.5);
      add('proxy', [0, slideY(z) - 0.045, z], [half * 2, 0.06, step], 8);
    }
    for (const z of [SLIDES.back + 0.08, SLIDES.front - 0.2]) for (const x of [-half + 0.06, half - 0.06]) add('proxy', [x, slideY(z) / 2 - 0.05, z], [0.06, slideY(z) - 0.1, 0.06], 8);
    for (const b of out) if (b.mat === 'proxy') b.solid = true;
  }

  // Counter along the back wall, kept plain in the middle so that the apparatus stands out.
  add('bench', [0.1, 0.89, B + 0.3], [4.5, 0.04, 0.62], 60);
  add('teak', [0.1, 0.46, B + 0.28], [4.4, 0.82, 0.54], 34);
  for (let i = 0; i < 8; i++) add('dark', [-1.83 + i * 0.552, 0.5, B + 0.553], [0.49, 0.66, 0.012], 34, [1.5, 1.45, 1.4]);
  add('dark', [0.1, 0.04, B + 0.25], [4.3, 0.08, 0.5], 24);

  // Tall glass-fronted cabinet at the left.
  const cx = -3.05;
  const cw = 1.3;
  add('teak', [cx, 1.1, B + 0.02], [cw, 2.2, 0.04], 36);
  for (const s of [-1, 1]) add('teak', [cx + (s * (cw - 0.04)) / 2, 1.1, B + 0.22], [0.04, 2.2, 0.42], 36);
  for (const y of [0.05, 0.62, 1.14, 1.66, 2.2]) add('teak', [cx, y, B + 0.22], [cw - 0.02, y === 2.2 ? 0.07 : 0.03, 0.42], 40);
  add('teak', [cx, 1.1, B + 0.43], [0.035, 2.2, 0.02], 24);
  const shelf = (y: number, from: number, n: number, seed: number) => {
    let bx = cx - cw / 2 + from;
    for (let i = 0; i < n; i++) {
      const r = (k: number) => Math.abs(Math.sin((i + 1) * 12.9898 * k + seed) * 43758.5453) % 1;
      const w = 0.03 + r(1) * 0.025;
      const h = 0.25 + r(2) * 0.1;
      const hue = [
        [0.9, 0.35, 0.22],
        [0.35, 0.6, 0.62],
        [1.3, 0.95, 0.5],
        [0.5, 0.55, 0.3],
        [0.8, 0.75, 0.65],
      ][Math.floor(r(3) * 5)] as [number, number, number];
      add('books', [bx + w / 2, y + h / 2 + 0.015, B + 0.2], [w - 0.003, h, 0.2], 50, hue);
      bx += w;
    }
  };
  shelf(0.62, 0.1, 11, 3.1);
  shelf(1.14, 0.7, 9, 7.7);
  shelf(1.66, 0.1, 8, 1.9);

  // Chalkboard on the right of the back wall.
  add('teak', [2.95, 1.78, B + 0.02], [1.72, 1.2, 0.04], 40);
  add('board', [2.95, 1.79, B + 0.043], [1.6, 1.08, 0.008], 50);
  add('teak', [2.95, 1.185, B + 0.07], [1.72, 0.025, 0.11], 40);

  // Neighbouring benches with stools, so the room feels like a class.
  const side = (sx: number, sz: number) => {
    add('bench', [sx, 0.75, sz], [1.3, 0.04, 0.75], 40);
    add('teak', [sx, 0.69, sz], [1.16, 0.08, 0.62], 26);
    for (const a of [-1, 1]) for (const b of [-1, 1]) add('dark', [sx + a * 0.55, 0.33, sz + b * 0.28], [0.07, 0.66, 0.07], 26);
    add('teak', [sx, 0.2, sz], [1.1, 0.03, 0.5], 26);
  };
  side(-2.55, 1.0);
  side(2.6, 0.5);
  side(2.6, 2.5);
  side(-2.55, 2.75);
  side(0, 2.75);
  const stool = (sx: number, sz: number) => {
    add('teak', [sx, 0.47, sz], [0.32, 0.035, 0.32], 50);
    for (const a of [-1, 1]) for (const b of [-1, 1]) add('dark', [sx + a * 0.12, 0.225, sz + b * 0.12], [0.035, 0.45, 0.035], 24);
    add('dark', [sx, 0.17, sz], [0.24, 0.02, 0.02], 20);
  };
  stool(1.72, 0.55);
  stool(-1.68, 0.85);
  stool(2.9, -0.35);
  stool(-2.2, -0.1);

  // Door on the right.
  add('teak', [X - 0.01, 1.05, 2.3], [0.05, 2.1, 1.0], 30);
  add('dark', [X - 0.04, 1.05, 2.3], [0.03, 1.9, 0.82], 30, [1.6, 1.5, 1.4]);
  // Framed chart on the right wall.
  add('dark', [X - 0.015, 1.75, -1.2], [0.03, 1.0, 1.36], 30);
  add('chart', [X - 0.032, 1.75, -1.2], [0.006, 0.9, 1.26], 30);

  // Stand-ins for round things on the counter, so that they still cast soft shadows.
  for (const [px, ph, pw] of PROPS.map((p) => [p.x, p.h, p.w])) add('proxy', [px, 0.91 + ph / 2, B + 0.28], [pw, ph, pw], 8);
  return out;
}

/** Round things along the back counter. */
export const PROPS = [
  { kind: 'flask', x: -1.78, h: 0.2, w: 0.1, tint: '#2c7a8c' },
  { kind: 'beaker', x: -1.56, h: 0.13, w: 0.09, tint: '#d98a1e' },
  { kind: 'round', x: -1.3, h: 0.24, w: 0.13, tint: '#a8402a' },
  { kind: 'globe', x: 1.62, h: 0.34, w: 0.22, tint: '' },
  { kind: 'flask', x: 1.9, h: 0.17, w: 0.09, tint: '#5d8f3c' },
  { kind: 'beaker', x: 2.1, h: 0.15, w: 0.1, tint: '#3d6fae' },
] as const;

// ---- faces and their places in the light picture ----

export interface Face {
  mat: Mat;
  box: number;
  /** A corner, two edges and the outward normal. */
  o: [number, number, number];
  u: [number, number, number];
  v: [number, number, number];
  n: [number, number, number];
  tint: [number, number, number];
  /** Place in the light picture, in pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
}

const ATLAS_W = 1024;
export const PAD = 2;

export function faces(list = boxes()): { faces: Face[]; width: number; height: number } {
  const out: Face[] = [];
  const { x: X, y: Y, zBack: B, zFront: F } = ROOM;
  list.forEach((b, i) => {
    if (b.mat === 'proxy') return;
    for (let axis = 0; axis < 3; axis++)
      for (const sign of [-1, 1]) {
        const [p, q] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
        const at = b.c[axis] + (sign * b.s[axis]) / 2;
        // Leave out faces nobody can ever see.
        if (axis === 0 && ((sign < 0 && at <= -X - 0.2) || (sign > 0 && at >= X + 0.001))) continue;
        if (axis === 2 && ((sign < 0 && at <= B + 0.001) || (sign > 0 && at >= F + 0.001))) continue;
        if (axis === 1 && ((sign < 0 && at <= 0.001) || (sign > 0 && at >= Y))) continue;
        if (axis === 1 && sign < 0 && b.own && b.mat !== 'bench') continue;
        const o: Face['o'] = [...b.c];
        o[axis] = at;
        o[p] -= b.s[p] / 2;
        o[q] -= b.s[q] / 2;
        const u: Face['u'] = [0, 0, 0];
        const v: Face['v'] = [0, 0, 0];
        const n: Face['n'] = [0, 0, 0];
        u[p] = b.s[p];
        v[q] = b.s[q];
        n[axis] = sign;
        out.push({
          mat: b.mat,
          box: i,
          o,
          u,
          v,
          n,
          tint: b.tint ?? [1, 1, 1],
          x: 0,
          y: 0,
          w: Math.max(2, Math.min(ATLAS_W - 2 * PAD, Math.round(b.s[p] * b.d))),
          h: Math.max(2, Math.round(b.s[q] * b.d)),
        });
      }
  });
  // Shelf packing, tallest first.
  let x = 0;
  let y = 0;
  let row = 0;
  for (const f of [...out].sort((a, b) => b.h - a.h || b.w - a.w)) {
    if (x + f.w + 2 * PAD > ATLAS_W) {
      x = 0;
      y += row;
      row = 0;
    }
    f.x = x + PAD;
    f.y = y + PAD;
    x += f.w + 2 * PAD;
    row = Math.max(row, f.h + 2 * PAD);
  }
  const height = Math.ceil((y + row) / 4) * 4;
  return { faces: out, width: ATLAS_W, height };
}

/** A short fingerprint of the layout, so a test can tell when the baked light is out of date. */
export function stamp(a: ReturnType<typeof faces>): string {
  let h = 2166136261;
  for (const c of JSON.stringify(a.faces.map((f) => [f.o, f.u, f.v, f.x, f.y]))) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h.toString(16);
}
