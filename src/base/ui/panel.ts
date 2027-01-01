// A panel in the headset: a rounded plate with keys that stand out from it and go in when pressed.
// Everything on it is one mesh with one picture, so a whole keypad costs a single draw.
import * as THREE from 'three';
import type { Action, Sheet } from '../sheet.ts';
import { C, Pen } from './theme.ts';

interface Key {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  id: Action;
  /** 0 is up, 1 is fully pressed. */
  down: number;
  goal: number;
  hot: number;
  /** First vertex, and how many. */
  at: number;
  n: number;
}

/** How far a key stands out, and how far in it has to go to count, in metres. */
export const KEY = { up: 0.008, hover: 0.0015, fire: 0.0028 };
const ROUND = 6;
/** Extra reach around each key, in millimetres. */
const SLACK = 4;

export interface Face {
  /** Size in millimetres, decided by what has to be shown. */
  size(s: Sheet): [number, number] | null;
  paint(p: Panel, s: Sheet): void;
  /** What the drawing depends on, so that it is redrawn only when needed. */
  key(s: Sheet): unknown;
}

export class Panel {
  group = new THREE.Group();
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  pen!: Pen;
  w = 0;
  h = 0;
  keys: Key[] = [];
  hover = new Set<Action>();
  shown = 0;
  /** Called when the size changes, so the owner can place the panel. */
  onSize: () => void = () => {};
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private tex: THREE.CanvasTexture | null = null;
  private was = '';
  private face: Face;
  private density: number;
  private want = false;
  private cursor: THREE.Mesh;
  private radius: number;
  private look: { paper?: boolean };
  private settled = false;

  constructor(face: Face, pxPerMm: number, look: { radius?: number; paper?: boolean } = {}) {
    this.face = face;
    this.density = pxPerMm;
    this.radius = look.radius ?? 12;
    this.look = look;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true }));
    this.mesh.renderOrder = 6;
    this.group.add(this.mesh);
    this.group.visible = false;
    // A ring that closes on the fingertip, so that depth is easy to judge.
    this.cursor = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 32), new THREE.MeshBasicMaterial({ color: C.white, transparent: true, depthTest: false, toneMapped: false }));
    this.cursor.renderOrder = 9;
    this.cursor.visible = false;
    this.group.add(this.cursor);
  }

  get visible() {
    return this.group.visible && this.want;
  }

  /** Draws the sheet if anything changed, and eases the panel and its keys along. */
  update(s: Sheet, on: boolean, dt: number) {
    const size = on ? this.face.size(s) : null;
    this.want = !!size;
    if (size) {
      const now = JSON.stringify(this.face.key(s));
      if (now !== this.was || size[0] !== this.w || size[1] !== this.h) {
        this.was = now;
        this.draw(s, size);
      }
    }
    this.shown = on ? Math.max(0, Math.min(1, this.shown + (this.want ? dt / 0.24 : -dt / 0.12))) : 0;
    this.group.visible = this.shown > 0;
    if (!this.group.visible) return;
    const k = 1 - (1 - this.shown) ** 3;
    this.mesh.scale.setScalar(0.9 + 0.1 * k);
    this.mesh.position.y = (1 - k) * -0.02;
    this.mesh.material.opacity = k;
    this.move(dt);
  }

  private draw(s: Sheet, [w, h]: [number, number]) {
    const D = this.density;
    if (w !== this.w || h !== this.h || !this.tex) {
      this.w = w;
      this.h = h;
      this.canvas.width = Math.round(w * D);
      this.canvas.height = Math.round(h * D);
      this.tex?.dispose();
      this.tex = new THREE.CanvasTexture(this.canvas);
      this.tex.colorSpace = THREE.SRGBColorSpace;
      this.tex.anisotropy = 8;
      this.mesh.material.map = this.tex;
      this.mesh.material.needsUpdate = true;
      this.onSize();
    }
    const old = this.keys;
    this.keys = [];
    this.pen = new Pen(this.g, D);
    const g = this.g;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.look.paper) {
      const bg = g.createLinearGradient(0, 0, 0, this.canvas.height);
      bg.addColorStop(0, C.ink2);
      bg.addColorStop(1, C.ink);
      g.fillStyle = bg;
      g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.pen.box(0.6, 0.6, w - 1.2, h - 1.2, this.radius - 0.6, null, C.edge, 0.8);
    }
    this.face.paint(this, s);
    this.tex.needsUpdate = true;
    for (const k of this.keys) {
      const o = old.find((x) => x.id === k.id);
      if (o) [k.down, k.goal, k.hot] = [o.down, o.goal, o.hot];
    }
    if (old.length !== this.keys.length || old.some((o, i) => o.id !== this.keys[i].id || o.x !== this.keys[i].x || o.y !== this.keys[i].y || o.w !== this.keys[i].w || o.h !== this.keys[i].h) || !this.mesh.geometry.getAttribute('position') || this.built !== `${w} ${h}`) this.build();
    else this.keys.forEach((k, i) => ((k.at = old[i].at), (k.n = old[i].n)));
    this.settled = false;
  }

  /** Draws a key and remembers where it is. */
  button(id: Action, x: number, y: number, w: number, h: number, o: { fill?: string; edge?: string; r?: number; paint?: () => void } = {}) {
    const g = this.g;
    const r = o.r ?? 6;
    g.save();
    g.shadowColor = 'rgba(0,0,0,.55)';
    g.shadowBlur = 5 * this.density;
    g.shadowOffsetY = 2 * this.density;
    this.pen.box(x, y, w, h, r, o.fill ?? C.ink3);
    g.restore();
    this.pen.box(x + 0.35, y + 0.35, w - 0.7, h - 0.7, r - 0.35, null, o.edge ?? 'rgba(255,255,255,.16)', 0.7);
    o.paint?.();
    this.keys.push({ x, y, w, h, r, id, down: 0, goal: 0, hot: 0, at: 0, n: 0 });
  }

  // ---- shape ----

  private built = '';
  private build() {
    const pos: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const { w: W, h: H } = this;
    const X = (x: number) => (x - W / 2) / 1000;
    const Y = (y: number) => (H / 2 - y) / 1000;
    const slab = (x: number, y: number, w: number, h: number, r: number, zTop: number, zBase: number, shade: number, back = false) => {
      const from = pos.length / 3;
      const rim: [number, number][] = [];
      for (const [cx, cy, a0] of [
        [x + w - r, y + r, -Math.PI / 2],
        [x + w - r, y + h - r, 0],
        [x + r, y + h - r, Math.PI / 2],
        [x + r, y + r, Math.PI],
      ])
        for (let i = 0; i <= ROUND; i++) {
          const a = a0 + (i / ROUND) * (Math.PI / 2);
          rim.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
      const put = (px: number, py: number, z: number, c: number, inset = 0) => {
        pos.push(X(px), Y(py), z);
        // Edges take their colour from just inside the drawing.
        const ux = px + Math.sign(x + w / 2 - px) * inset;
        const uy = py + Math.sign(y + h / 2 - py) * inset;
        uv.push(ux / W, 1 - uy / H);
        col.push(c, c, c);
      };
      const n = rim.length;
      put(x + w / 2, y + h / 2, zTop, 1);
      for (const [a, b] of rim) put(a, b, zTop, 1);
      for (const [a, b] of rim) put(a, b, zTop, shade, 1.5);
      for (const [a, b] of rim) put(a, b, zBase, shade * 0.6, 1.5);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        idx.push(from, from + 1 + j, from + 1 + i);
        const [a, b, c, d] = [from + 1 + n + i, from + 1 + n + j, from + 1 + 2 * n + i, from + 1 + 2 * n + j];
        idx.push(a, b, c, b, d, c);
      }
      if (back) {
        // Seen from behind, a panel is a plain dark board.
        const b = pos.length / 3;
        for (const [q, r] of [[x + w / 2, y + h / 2], ...rim]) {
          pos.push(X(q), Y(r), zBase);
          uv.push(3 / W, 0.5);
          col.push(0.5, 0.5, 0.5);
        }
        for (let i = 0; i < n; i++) idx.push(b, b + 1 + i, b + 1 + ((i + 1) % n));
      }
      return [from, pos.length / 3 - from];
    };
    slab(0, 0, W, H, this.radius, 0, -0.008, 0.7, true);
    for (const k of this.keys) [k.at, k.n] = slab(k.x, k.y, k.w, k.h, k.r, KEY.up, 0, 0.62);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.built = `${W} ${H}`;
  }

  private move(dt: number) {
    let busy = !this.settled;
    for (const k of this.keys) {
      const hot = this.hover.has(k.id) ? 1 : 0;
      if (Math.abs(k.goal - k.down) > 0.002 || Math.abs(hot - k.hot) > 0.01) busy = true;
      k.down += (k.goal - k.down) * (1 - Math.exp(-dt / 0.03));
      k.hot += (hot - k.hot) * (1 - Math.exp(-dt / 0.05));
    }
    if (!busy) return;
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const rim = 4 * (ROUND + 1);
    for (const k of this.keys) {
      const z = KEY.up + KEY.hover * k.hot - (KEY.up - 0.0006 + KEY.hover * k.hot) * k.down;
      const c = 1 + 0.28 * k.hot + 0.2 * k.down;
      for (let i = 0; i <= 2 * rim; i++) pos.setZ(k.at + i, z);
      for (let i = 0; i <= rim; i++) col.setXYZ(k.at + i, c, c, c);
    }
    pos.needsUpdate = col.needsUpdate = true;
    this.settled = true;
  }

  // ---- touch ----

  at(x: number, y: number): Key | null {
    let best: Key | null = null;
    let bestD = SLACK;
    for (const k of this.keys) {
      const d = Math.max(k.x - x, x - k.x - k.w, k.y - y, y - k.y - k.h);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    return best;
  }
  /** Where a point in the world is on this panel, in millimetres, and how far in front of the plate in metres. */
  touch(world: THREE.Vector3) {
    const p = this.mesh.worldToLocal(world.clone());
    const x = p.x * 1000 + this.w / 2;
    const y = this.h / 2 - p.y * 1000;
    return { inside: x > -8 && y > -8 && x < this.w + 8 && y < this.h + 8, depth: p.z, x, y };
  }
  hit(uv: THREE.Vector2) {
    return this.at(uv.x * this.w, (1 - uv.y) * this.h);
  }
  /** A press from a distance goes in and comes back by itself. */
  tap(k: Key) {
    k.down = 1;
    k.goal = 0;
  }
  showCursor(x: number, y: number, depth: number) {
    const near = Math.max(0, Math.min(1, 1 - (depth - KEY.up) / 0.07));
    this.cursor.visible = near > 0 && depth > KEY.up - 0.004;
    if (!this.cursor.visible) return;
    this.cursor.position.set((x - this.w / 2) / 1000, (this.h / 2 - y) / 1000, KEY.up + 0.003);
    this.cursor.scale.setScalar(0.0045 + 0.012 * (1 - near));
    (this.cursor.material as THREE.MeshBasicMaterial).opacity = near * 0.9;
  }
  hideCursor() {
    this.cursor.visible = false;
  }
  /** The middle of a key, in the world. Used by the tests to aim at it. */
  spot(id: Action): THREE.Vector3 | null {
    const k = this.visible && this.keys.find((x) => x.id === id);
    return k ? this.mesh.localToWorld(new THREE.Vector3((k.x + k.w / 2 - this.w / 2) / 1000, (this.h / 2 - k.y - k.h / 2) / 1000, KEY.up)) : null;
  }
}
