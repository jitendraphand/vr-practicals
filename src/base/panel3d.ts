// Draws parts of a Sheet on flat panels inside the headset, and says which button is under a point.
import * as THREE from 'three';
import type { Action, Sheet, Tone } from './sheet.ts';
import { canvas, texture, wrap } from './textures.ts';

const INK = '#1f2421';
const PAPER = '#fbf8ef';
const LINE = '#cfc7b2';
const DEEP = '#24463a';
const RED = '#b3261e';
const TONE: Record<Tone, [string, string]> = { info: ['#e4ece7', DEEP], good: ['#dcefdc', '#1c5a2a'], warn: ['#fbe3d6', '#8c2f12'] };
const FONT = 'system-ui, Roboto, "Noto Sans", sans-serif';

interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  id: Action;
  on: boolean;
}

export class Panel3D {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  hover = new Set<Action>();
  private g: CanvasRenderingContext2D;
  private c: HTMLCanvasElement;
  private tex: THREE.CanvasTexture;
  private spots: Spot[] = [];
  private key = '';
  private w: number;
  private h: number;
  private paint: (p: Panel3D, s: Sheet) => void;

  constructor(widthM: number, heightM: number, pxPerM: number, paint: (p: Panel3D, s: Sheet) => void) {
    this.w = widthM;
    this.h = heightM;
    [this.c, this.g] = canvas(Math.round(widthM * pxPerM), Math.round(heightM * pxPerM));
    this.tex = texture(this.c);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), new THREE.MeshBasicMaterial({ map: this.tex, side: THREE.DoubleSide }));
    this.paint = paint;
  }

  draw(s: Sheet) {
    const key = JSON.stringify(s) + [...this.hover].join();
    if (key === this.key) return;
    this.key = key;
    this.spots = [];
    const { g, c } = this;
    g.fillStyle = PAPER;
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = DEEP;
    g.lineWidth = 8;
    g.strokeRect(4, 4, c.width - 8, c.height - 8);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    this.paint(this, s);
    this.tex.needsUpdate = true;
  }

  at(uv: THREE.Vector2): Action | null {
    const x = uv.x * this.c.width;
    const y = (1 - uv.y) * this.c.height;
    const s = this.spots.find((k) => k.on && x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h);
    return s ? s.id : null;
  }

  /** The middle of a button, in the panel's own space. Used by the tests to aim at it. */
  spot(id: Action): THREE.Vector3 | null {
    const s = this.spots.find((k) => k.id === id && k.on);
    return s ? new THREE.Vector3(((s.x + s.w / 2) / this.c.width - 0.5) * this.w, (0.5 - (s.y + s.h / 2) / this.c.height) * this.h, 0) : null;
  }

  touch(world: THREE.Vector3) {
    const p = this.mesh.worldToLocal(world.clone());
    const inside = Math.abs(p.x) <= this.w / 2 && Math.abs(p.y) <= this.h / 2;
    return { inside, depth: p.z, uv: new THREE.Vector2(p.x / this.w + 0.5, p.y / this.h + 0.5) };
  }

  // ---- drawing helpers ----

  text(t: string, x: number, y: number, size: number, o: { weight?: number; color?: string; width?: number; align?: CanvasTextAlign; lead?: number } = {}) {
    const g = this.g;
    g.font = `${o.weight ?? 400} ${size}px ${FONT}`;
    g.fillStyle = o.color ?? INK;
    g.textAlign = o.align ?? 'left';
    const lines = o.width ? wrap(g, t, o.width) : [t];
    for (const l of lines) {
      g.fillText(l, x, y);
      y += size * (o.lead ?? 1.28);
    }
    g.textAlign = 'left';
    return y;
  }
  lines(t: string, size: number, width: number, weight = 400) {
    this.g.font = `${weight} ${size}px ${FONT}`;
    return wrap(this.g, t, width).length;
  }
  box(x: number, y: number, w: number, h: number, fill: string, stroke?: string, r = 14, lw = 2) {
    const g = this.g;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lw;
      g.stroke();
    }
  }
  button(id: Action, label: string, x: number, y: number, w: number, h: number, o: { on?: boolean; strong?: boolean; size?: number; fill?: string } = {}) {
    const on = o.on ?? true;
    const hot = on && this.hover.has(id);
    this.box(x, y, w, h, !on ? '#ece8dc' : hot ? (o.strong ? '#33624f' : '#dfe9e3') : (o.fill ?? (o.strong ? DEEP : '#ffffff')), on ? DEEP : LINE, 14, hot ? 5 : 2);
    const size = o.size ?? 34;
    this.text(label, x + w / 2, y + h / 2 + size * 0.36, size, { weight: 600, align: 'center', color: !on ? '#8d8878' : o.strong ? '#ffffff' : INK });
    this.spots.push({ x, y, w, h, id, on });
  }
  get width() {
    return this.c.width;
  }
  get height() {
    return this.c.height;
  }
  get ctx() {
    return this.g;
  }
}

/** Left: what to do, step by step, and a line of help. */
export function paintSteps(p: Panel3D, s: Sheet) {
  const W = p.width;
  let y = p.text(s.title, 44, 78, 46, { weight: 700, color: DEEP, width: W - 88 });
  p.text(s.method, 44, y - 6, 32, { color: '#5a6059' });
  y += 44;
  s.steps.forEach((st, i) => {
    const now = st.state === 'now';
    const rows = p.lines(st.text, 32, W - 170, now ? 600 : 400);
    const h = rows * 41 + 20;
    if (now) p.box(28, y, W - 56, h, '#fff2c4', '#d9a514', 12, 3);
    p.text(st.state === 'done' ? '✓' : String(i + 1), 66, y + 44, 34, { weight: 700, align: 'center', color: st.state === 'done' ? '#1c5a2a' : now ? RED : '#7d7a6d' });
    p.text(st.text, 106, y + 43, 32, { weight: now ? 600 : 400, width: W - 170, color: st.state === 'done' ? '#7d7a6d' : INK });
    y += h + 7;
  });
  const [bg, ink] = TONE[s.note.tone];
  const h = 190;
  p.box(28, p.height - h - 28, W - 56, h, bg, ink, 14, 3);
  p.text(s.note.text, 52, p.height - h + 24, 33, { weight: 600, color: ink, width: W - 104 });
}

/** Middle: the observation table. */
export function paintTable(p: Panel3D, s: Sheet) {
  const W = p.width;
  p.text('Observation table', 40, 74, 44, { weight: 700, color: DEEP });
  const at = [0, 0.09, 0.33, 0.5, 0.67, 0.83, 1].map((f) => 32 + f * (W - 64));
  const top = 104;
  const rowH = 72;
  const g = p.ctx;
  g.fillStyle = '#e4ece7';
  g.fillRect(32, top, W - 64, rowH);
  s.table.cols.forEach((c, i) => p.text(c, (at[i] + at[i + 1]) / 2, top + 47, 31, { weight: 700, align: 'center', color: DEEP }));
  s.table.rows.forEach((r, n) => {
    const y = top + rowH * (n + 1);
    if (n === s.table.now) {
      g.fillStyle = '#fff2c4';
      g.fillRect(32, y, W - 64, rowH);
    }
    r.forEach((v, i) => p.text(v, (at[i] + at[i + 1]) / 2, y + 48, 34, { weight: i === 5 ? 700 : 400, align: 'center' }));
  });
  g.strokeStyle = '#8c9a90';
  g.lineWidth = 2;
  const end = top + rowH * (s.table.rows.length + 1);
  for (let i = 0; i <= s.table.rows.length + 1; i++) {
    g.beginPath();
    g.moveTo(32, top + rowH * i);
    g.lineTo(W - 32, top + rowH * i);
    g.stroke();
  }
  for (const x of at) {
    g.beginPath();
    g.moveTo(x, top);
    g.lineTo(x, end);
    g.stroke();
  }
  p.text(s.table.foot, 40, end + 50, 32, { weight: 500, color: '#3d453f', width: W - 80 });
}

/** On the bench: where the student types and answers. */
export function paintWork(p: Panel3D, s: Sheet) {
  const W = p.width;
  const H = p.height;
  const w = s.work;
  if (w.kind === 'keypad') {
    p.text(w.label, 36, 64, 40, { weight: 700, color: DEEP });
    p.text(w.help, 36, 108, 31, { color: w.enabled ? '#3d453f' : '#8c2f12', weight: w.enabled ? 400 : 600 });
    p.box(36, 130, W - 72, 110, w.enabled ? '#ffffff' : '#ece8dc', w.enabled ? DEEP : LINE, 12, 3);
    p.text(w.enabled ? w.value : '--', W / 2, 208, 72, { weight: 700, align: 'center', color: w.enabled ? INK : '#8d8878' });
    if (w.unit) p.text(w.unit, W - 70, 204, 38, { align: 'right', color: '#5a6059' });
    const keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'del', '0', 'ok'];
    const gap = 14;
    const kw = (W - 72 - gap * 2) / 3;
    const kh = (H - 262 - 96 - gap * 3) / 4;
    keys.forEach((k, i) => {
      const label = k === 'del' ? 'Erase' : k === 'ok' ? 'Enter' : k;
      p.button(`key:${k}`, label, 36 + (i % 3) * (kw + gap), 262 + Math.floor(i / 3) * (kh + gap), kw, kh, { on: w.enabled, strong: k === 'ok', size: k.length > 1 ? 38 : 50 });
    });
  } else if (w.kind === 'choice') {
    p.text(w.title, 36, 60, 34, { weight: 600, color: '#5a6059' });
    let y = p.text(w.question, 36, 108, 38, { weight: 700, width: W - 72 }) + 2;
    w.options.forEach((o, i) => {
      const done = w.picked !== null;
      const fill = !done ? '#ffffff' : i === w.correct ? '#dcefdc' : i === w.picked ? '#fbe3d6' : '#ffffff';
      const hot = !done && p.hover.has(`pick:${i}`);
      const h = p.lines(o, 34, W - 120, 600) * 42 + 34;
      if (done) {
        p.box(36, y, W - 72, h, fill, i === w.correct ? '#1c5a2a' : LINE, 12, 3);
      } else p.button(`pick:${i}`, '', 36, y, W - 72, h, { fill: hot ? '#dfe9e3' : fill });
      p.text(o, 60, y + 48, 34, { weight: 600, width: W - 120 });
      y += h + 12;
    });
    if (w.explain) p.text(`${w.picked === w.correct ? 'Correct. ' : 'Not this one. '}${w.explain}`, 36, y + 34, 31, { width: W - 72, color: '#3d453f' });
    if (w.picked !== null) p.button('next', w.next, W - 36 - 300, H - 84 - 84, 300, 74, { strong: true });
  } else {
    p.text(w.title, 36, 72, 42, { weight: 700, color: DEEP });
    p.text(w.score, W - 36, 78, 60, { weight: 700, align: 'right', color: RED });
    let y = 128;
    for (const l of w.lines) {
      p.text(l.label, 36, y + 34, 34);
      p.text(l.value, W - 36, y + 34, 36, { weight: 700, align: 'right' });
      y += 54;
    }
    p.text(w.summary, 36, y + 44, 32, { width: W - 72, color: '#3d453f' });
    p.button('next', w.next, 36, H - 84 - 92, W - 72, 82, { strong: true });
  }
  p.button('redo', 'Redo last reading', 36, H - 80, (W - 86) / 2, 56, { on: s.canRedo, size: 29 });
  p.button('recentre', 'Move bench to me', 50 + (W - 86) / 2, H - 80, (W - 86) / 2, 56, { size: 29 });
}
