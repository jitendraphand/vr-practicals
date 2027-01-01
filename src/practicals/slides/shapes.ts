// Small helpers for building things in code: lofted bodies, flat arrows, word plates and painted surfaces.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, texture } from '../../base/textures.ts';
import { C, Pen } from '../../base/ui/theme.ts';

export const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
export const glowing = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false, depthWrite: false });
export const put = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
export const merge = (...g: THREE.BufferGeometry[]) =>
  mergeGeometries(
    g.map((x) => {
      const f = x.index ? x.toNonIndexed() : x;
      for (const k of Object.keys(f.attributes)) if (!['position', 'normal', 'uv'].includes(k)) f.deleteAttribute(k);
      return f;
    }),
  );
/** Always the same "random" numbers, so that everyone sees the same gravel. */
export const rnd = (n: number, k = 1) => Math.abs(Math.sin((n + 1) * 12.9898 * k + k * 4.1) * 43758.5453) % 1;
export const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, cast = true) => {
  const x = new THREE.Mesh(g, m);
  x.castShadow = cast;
  x.receiveShadow = true;
  to.add(x);
  return x;
};
export const ease = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

/** A smooth body: rings of points along x. ring(u) gives its half width, its bottom and its top at u from 0 to 1. */
export function loft(length: number, ring: (u: number) => { w: number; y0: number; y1: number }, o: { n?: number; m?: number; square?: number; flat?: number } = {}) {
  const { n = 48, m = 36, square = 2.6, flat = 0 } = o;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const pow = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const { w, y0, y1 } = ring(u);
    for (let j = 0; j <= m; j++) {
      const a = (j / m) * Math.PI * 2 - Math.PI / 2;
      const s = pow(Math.sin(a));
      pos.push((u - 0.5) * length, Math.max(y0 + (y1 - y0) * flat, (y0 + y1) / 2 + (s * (y1 - y0)) / 2), pow(Math.cos(a)) * w);
      uv.push(u, j / m);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j;
      const b = a + m + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A broad flat arrow that lies in the x-z plane and points along +z. Its length can change without its head stretching. */
export class Arrow {
  group = new THREE.Group();
  private shaft: THREE.Mesh;
  private head: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  constructor(color: string, width = 0.05) {
    this.mat = glowing(color);
    this.mat.side = THREE.DoubleSide;
    const edge = glowing(C.ink, 0.55);
    edge.side = THREE.DoubleSide;
    const tri = (k: number) => {
      const s = new THREE.Shape();
      s.moveTo(-width * k, 0).lineTo(width * k, 0).lineTo(0, width * 1.5 * k);
      return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2);
    };
    this.shaft = new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, 0.006, 1).translate(0, 0, 0.5), this.mat);
    this.head = new THREE.Mesh(merge(tri(1.15), put(tri(1.15), 0, 0.006, 0), put(tri(1.15), 0, -0.003, 0)), this.mat);
    this.shaft.renderOrder = this.head.renderOrder = 4;
    this.group.add(this.shaft, this.head);
  }
  set(length: number, opacity: number) {
    this.group.visible = opacity > 0.01 && length > 0.01;
    this.shaft.scale.z = Math.max(0.001, length - 0.07);
    this.head.position.z = Math.max(0.001, length - 0.07);
    this.mat.opacity = opacity;
  }
}

/** A word on a small dark plate that can be turned to face the student. */
export function plate(text: string, color: string, h = 0.06) {
  const [c, g] = canvas(8, 8);
  const p = new Pen(g, 1);
  const w = p.measure(text, 64, 700) + 64;
  c.width = Math.ceil(w);
  c.height = 104;
  p.box(3, 3, w - 6, 98, 30, C.ink, color, 5);
  p.text(text, w / 2, 75, 64, { align: 'center', weight: 700, color });
  const m = new THREE.Mesh(new THREE.PlaneGeometry((h * w) / 104, h), new THREE.MeshBasicMaterial({ map: texture(c), transparent: true, toneMapped: false, depthWrite: false }));
  m.renderOrder = 6;
  return m;
}

// ---- painted surfaces ----

const speckle = (g: CanvasRenderingContext2D, w: number, h: number, n: number, paint: (i: number, x: number, y: number) => void) => {
  for (let i = 0; i < n; i++) paint(i, rnd(i, 1.3) * w, rnd(i, 2.7) * h);
};
const done = (c: HTMLCanvasElement) => {
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

export function marble() {
  const [c, g] = canvas(512, 1024);
  g.fillStyle = '#e9e7e1';
  g.fillRect(0, 0, 512, 1024);
  speckle(g, 512, 1024, 60, (i, x, y) => {
    const r = 60 + rnd(i, 3) * 120;
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, i % 2 ? 'rgba(160,168,170,.16)' : 'rgba(255,255,255,.35)');
    q.addColorStop(1, 'rgba(200,200,200,0)');
    g.fillStyle = q;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  });
  for (let v = 0; v < 15; v++) {
    let x = rnd(v, 5) * 512;
    let y = -20;
    const lean = rnd(v, 6) * 1.6 - 0.8;
    g.beginPath();
    g.moveTo(x, y);
    while (y < 1050) {
      y += 16;
      x += lean * 10 + (rnd(y + v, 7) - 0.5) * 30;
      g.lineTo(x, y);
    }
    g.strokeStyle = `rgba(92,104,112,${0.1 + rnd(v, 8) * 0.3})`;
    g.lineWidth = 0.8 + rnd(v, 9) * 3.2;
    g.stroke();
  }
  return done(c);
}

/** Rubber with rows of low round studs. The second picture is its height. */
export function rubber() {
  const [c, g] = canvas(256, 256);
  const [d, k] = canvas(256, 256);
  g.fillStyle = '#35504e';
  g.fillRect(0, 0, 256, 256);
  k.fillStyle = '#404040';
  k.fillRect(0, 0, 256, 256);
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++) {
      const [x, y] = [32 + a * 64, 32 + b * 64];
      g.fillStyle = '#43625f';
      g.beginPath();
      g.arc(x, y, 20, 0, 7);
      g.fill();
      const q = k.createRadialGradient(x, y, 13, x, y, 22);
      q.addColorStop(0, '#ffffff');
      q.addColorStop(1, '#404040');
      k.fillStyle = q;
      k.beginPath();
      k.arc(x, y, 22, 0, 7);
      k.fill();
    }
  const h = done(d);
  h.colorSpace = THREE.NoColorSpace;
  return { map: done(c), bump: h };
}

export function coir() {
  const [c, g] = canvas(512, 512);
  const [d, k] = canvas(512, 512);
  g.fillStyle = '#7b5228';
  g.fillRect(0, 0, 512, 512);
  k.fillStyle = '#303030';
  k.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 5200, (i, x, y) => {
    const a = rnd(i, 4) * Math.PI;
    const l = 7 + rnd(i, 5) * 13;
    const v = rnd(i, 6);
    for (const [ctx, col] of [
      [g, `hsl(${27 + v * 9} ${42 + v * 18}% ${24 + v * 34}%)`],
      [k, `rgb(${60 + v * 195},${60 + v * 195},${60 + v * 195})`],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l);
      ctx.quadraticCurveTo(x + 4, y - 4, x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
  });
  const h = done(d);
  h.colorSpace = THREE.NoColorSpace;
  return { map: done(c), bump: h };
}

export function ice() {
  const [c, g] = canvas(512, 1024);
  const q = g.createLinearGradient(0, 0, 512, 1024);
  q.addColorStop(0, '#d5eef7');
  q.addColorStop(0.5, '#b4dcec');
  q.addColorStop(1, '#dcf3fa');
  g.fillStyle = q;
  g.fillRect(0, 0, 512, 1024);
  for (let v = 0; v < 26; v++) {
    let x = rnd(v, 5) * 512;
    let y = rnd(v, 6) * 1024;
    const a = rnd(v, 7) * 6.3;
    g.beginPath();
    g.moveTo(x, y);
    for (let n = 0; n < 9; n++) {
      x += Math.cos(a + (rnd(v * 9 + n, 3) - 0.5) * 1.5) * 34;
      y += Math.sin(a + (rnd(v * 9 + n, 3) - 0.5) * 1.5) * 34;
      g.lineTo(x, y);
    }
    g.strokeStyle = `rgba(255,255,255,${0.25 + rnd(v, 8) * 0.5})`;
    g.lineWidth = 0.8 + rnd(v, 9) * 2.4;
    g.stroke();
  }
  speckle(g, 512, 1024, 160, (i, x, y) => {
    g.fillStyle = 'rgba(255,255,255,.45)';
    g.beginPath();
    g.arc(x, y, 0.6 + rnd(i, 4) * 2.6, 0, 7);
    g.fill();
  });
  return done(c);
}

export function towel() {
  const [c, g] = canvas(256, 512);
  g.fillStyle = '#f1e6d2';
  g.fillRect(0, 0, 256, 512);
  for (const [y, h, col] of [[40, 34, '#c8553d'], [84, 10, '#c8553d'], [418, 10, '#c8553d'], [438, 34, '#c8553d']] as const) {
    g.fillStyle = col;
    g.fillRect(0, y, 256, h);
  }
  speckle(g, 256, 512, 5000, (i, x, y) => {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.22)' : 'rgba(90,60,30,.13)';
    g.fillRect(x, y, 2, 3);
  });
  return done(c);
}

/** Loose stones pressed into a bed. Flat faces catch the light like broken rock. */
export function stones(w: number, len: number, n: number) {
  const parts: THREE.BufferGeometry[] = [];
  const col: number[] = [];
  const shade = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const r = 0.009 + rnd(i, 1.1) ** 2 * 0.011;
    const g = new THREE.IcosahedronGeometry(r, 0);
    const p = g.getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      // Corners that belong together move together.
      const key = Math.round(p.getX(v) * 4e4) * 7 + Math.round(p.getY(v) * 4e4) * 13 + Math.round(p.getZ(v) * 4e4) * 29 + i * 101;
      const k = 0.72 + 0.5 * rnd(key, 0.37);
      p.setXYZ(v, p.getX(v) * k, p.getY(v) * k * 0.72, p.getZ(v) * k);
    }
    g.rotateY(rnd(i, 3) * 6.3);
    g.translate((rnd(i, 4) - 0.5) * (w - 0.02), -r * 0.35 + rnd(i, 6) * 0.003, rnd(i, 5) * len);
    g.computeVertexNormals();
    parts.push(g);
    shade.setHSL(0.07 + rnd(i, 7) * 0.05, 0.06 + rnd(i, 8) * 0.14, 0.24 + rnd(i, 9) * 0.34);
    for (let v = 0; v < p.count; v++) col.push(shade.r, shade.g, shade.b);
  }
  const out = mergeGeometries(parts)!;
  out.deleteAttribute('uv');
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
