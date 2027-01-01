// Turns the laboratory's list of boxes into a few big meshes with baked daylight, and adds the round things.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxes, faces, BENCH, PROPS, ROOM, TABLE_Y, WINDOWS, type Face, type Mat, type Setting } from './layout.ts';
import light from './light.json';
import lightSlides from './light-slides.json';
import { PICTURES, type Pictures } from '../pictures.ts';

/** What each material is tinted with, over its picture. */
const TINT: Record<Mat, string> = {
  plaster: '#f3ecdc',
  dado: '#7fa39b',
  line: '#35504b',
  floor: '#ffffff',
  ceiling: '#f6f1e6',
  teak: '#b08a6c',
  dark: '#6f5440',
  bench: '#ffffff',
  board: '#ffffff',
  paper: '#f2ead6',
  metal: '#8a8a88',
  chart: '#ffffff',
  books: '#8f8a80',
  proxy: '#ffffff',
};
type Sheet = 'paint' | 'stone' | 'wood' | 'top' | 'board';
const SHEET: Record<Mat, Sheet> = {
  plaster: 'paint',
  dado: 'paint',
  line: 'paint',
  ceiling: 'paint',
  paper: 'paint',
  books: 'paint',
  metal: 'paint',
  floor: 'stone',
  teak: 'wood',
  dark: 'wood',
  bench: 'top',
  board: 'board',
  chart: 'board',
  proxy: 'paint',
};
/** How many metres one copy of each picture covers, along the grain and across it. */
const SPAN: Record<Sheet, [number, number]> = { paint: [1.6, 1.6], stone: [1.2, 1.2], wood: [1.5, 0.75], top: [1.7, 0.84], board: [1, 1] };

const len = (v: number[]) => v[0] + v[1] + v[2];

function geometry(list: Face[], W: number, H: number, own: boolean, all = boxes()) {
  const groups = new Map<Sheet, { p: number[]; n: number[]; uv: number[]; lm: number[]; c: number[]; i: number[] }>();
  const colour = new THREE.Color();
  list.forEach((f, k) => {
    const box = all[f.box];
    if (!!box.own !== own) return;
    const name = SHEET[f.mat];
    const g = groups.get(name) ?? groups.set(name, { p: [], n: [], uv: [], lm: [], c: [], i: [] }).get(name)!;
    const at = g.p.length / 3;
    colour.set(TINT[f.mat]).multiply(new THREE.Color(...f.tint));
    const ul = len(f.u);
    const vl = len(f.v);
    const [su, sv] = SPAN[name];
    const turn = name === 'wood' && vl > ul;
    // Every piece of wood starts at a different place in the picture, so no two boards look alike.
    const ou = name === 'wood' ? (k * 0.381) % 1 : 0;
    const ov = name === 'wood' ? (k * 0.617) % 1 : 0;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      g.p.push(f.o[0] + f.u[0] * a + f.v[0] * b, f.o[1] + f.u[1] * a + f.v[1] * b, f.o[2] + f.u[2] * a + f.v[2] * b);
      g.n.push(...f.n);
      // The chalkboard fills the upper part of its picture, the wall chart the lower part.
      if (f.mat === 'board') g.uv.push(a, 0.5 + b * 0.5);
      else if (f.mat === 'chart') g.uv.push(a, b * 0.5);
      else if (name === 'top') g.uv.push(f.n[1] > 0 ? a : (a * ul) / su, f.n[1] > 0 ? 1 - b : (b * vl) / sv);
      else if (name === 'stone') g.uv.push((f.o[0] + f.u[0] * a) / su, (f.o[2] + f.v[2] * b) / sv);
      else if (turn) g.uv.push((b * vl) / su + ou, (a * ul) / sv + ov);
      else g.uv.push((a * ul) / su + ou, (b * vl) / sv + ov);
      g.lm.push((f.x + a * f.w) / W, 1 - (f.y + b * f.h) / H);
      g.c.push(colour.r, colour.g, colour.b);
    }
    // Which way round the corners go depends on which side the face looks to.
    const cross = new THREE.Vector3(...f.u).cross(new THREE.Vector3(...f.v));
    if (cross.dot(new THREE.Vector3(...f.n)) > 0) g.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
    else g.i.push(at, at + 2, at + 1, at, at + 3, at + 2);
  });
  return [...groups].map(([name, g]) => {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
    b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    b.setAttribute('uv1', new THREE.Float32BufferAttribute(g.lm, 2));
    b.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3));
    b.setIndex(g.i);
    return { name, geo: b };
  });
}

export interface Lab {
  room: THREE.Group;
  /** The student's own bench. Its top takes real shadows from the apparatus. */
  bench: THREE.Group;
  top: THREE.Mesh;
  /** Seen from above on a phone, it would hang in front of the camera. */
  fan: THREE.Object3D;
  /** Light beams and dust, which a struggling headset can do without. */
  extras: THREE.Object3D[];
  /** Chooses what stands in the middle of the room. */
  use(setting: Setting): void;
  /** Lowers the lights of the room, from 1 to 0. At 0 the room is gone. */
  dim(k: number): void;
  tick(t: number): void;
}

export function buildLab(pic: Pictures, chalk: THREE.Texture): Lab {
  const room = new THREE.Group();
  const bench = new THREE.Group();
  let top!: THREE.Mesh;
  /** The walls, floor and furniture, once for each setting, because the light on them differs. */
  const shells = {} as Record<Setting, THREE.Group>;
  const shell = (setting: Setting) => {
    const g = new THREE.Group();
    const list = boxes(setting);
    const atlas = faces(list);
    const lightMap = setting === 'bench' ? pic.light : pic.lightSlides;
    const glow = (setting === 'bench' ? light : lightSlides).top * Math.PI;
    const maps: Record<Sheet, THREE.Texture> = { paint: pic.plaster, stone: pic.stone, wood: pic.teak, top: pic.benchtop, board: chalk };
    for (const own of [false, true])
      for (const { name, geo } of geometry(atlas.faces, atlas.width, atlas.height, own, list)) {
        const look = { map: maps[name], lightMap, lightMapIntensity: glow, vertexColors: true };
        const m =
          own && name === 'top'
            ? new THREE.MeshStandardMaterial({ ...look, lightMapIntensity: glow * 0.6, roughness: 0.4, metalness: 0, envMapIntensity: 0.42 })
            : new THREE.MeshBasicMaterial(look);
        const mesh = new THREE.Mesh(geo, m);
        mesh.matrixAutoUpdate = own;
        (own ? bench : g).add(mesh);
        if (own && name === 'top') {
          mesh.receiveShadow = true;
          mesh.name = 'table';
          top = mesh;
        }
      }
    room.add(g);
    return g;
  };
  shells.bench = shell('bench');

  // The garden, seen through the windows.
  const garden = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), new THREE.MeshBasicMaterial({ map: pic.garden, color: new THREE.Color(1.5, 1.5, 1.45) }));
  garden.position.set(-ROOM.x - 6, 1.9, -0.5);
  garden.rotation.y = Math.PI / 2;
  room.add(garden);

  room.add(...roundThings());
  const fan = ceilingFan();
  fan.position.set(0, ROOM.y, 0.55);
  room.add(fan);
  const shafts = sunShafts();
  room.add(shafts);
  const dust = motes();
  room.add(dust);
  return {
    fan,
    room,
    bench,
    top,
    extras: [shafts, dust],
    use(setting) {
      shells[setting] ??= shell(setting);
      for (const [name, g] of Object.entries(shells)) g.visible = name === setting;
      bench.visible = setting === 'bench';
    },
    dim(k) {
      room.visible = k > 0.001;
      room.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (!m?.color) return;
        m.userData.full ??= m.color.clone();
        m.color.copy(m.userData.full as THREE.Color).multiplyScalar(k);
      });
      shafts.visible = dust.visible = k > 0.6;
    },
    tick(t) {
      (dust.material as THREE.ShaderMaterial).uniforms.t.value = t;
    },
  };
}

// ---- round things ----

const paint = (g: THREE.BufferGeometry, hex: string, shade: [number, number] = [1, 1]) => {
  const c = new THREE.Color(hex);
  const p = g.getAttribute('position');
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = shade[0] + (shade[1] - shade[0]) * ((p.getY(i) - min.y) / (max.y - min.y || 1));
    out.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const turned = (pts: [number, number][], n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

function roundThings() {
  const solid: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const Y = 0.91;
  const Z = ROOM.zBack + 0.3;
  for (const p of PROPS) {
    const { x, h, w } = p;
    const r = w / 2;
    if (p.kind === 'globe') {
      const ball = at(new THREE.SphereGeometry(r, 32, 20), 0, 0, 0);
      const pos = ball.getAttribute('position');
      paintGlobe(ball, pos);
      solid.push(at(ball, x, Y + h - r, Z));
      solid.push(at(paint(new THREE.TorusGeometry(r + 0.012, 0.005, 8, 36, Math.PI * 1.1).rotateZ(-Math.PI * 0.75), '#b98a3a'), x, Y + h - r, Z));
      solid.push(at(paint(turned([[0, 0], [0.075, 0], [0.07, 0.014], [0.018, 0.03], [0.012, 0.1]]), '#4a2c18'), x, Y, Z));
      continue;
    }
    const shape: [number, number][] =
      p.kind === 'flask'
        ? [[r, 0.004], [r, 0.012], [r * 0.32, h * 0.66], [r * 0.3, h * 0.96], [r * 0.38, h]]
        : p.kind === 'beaker'
          ? [[r, 0.004], [r, h * 0.94], [r * 1.07, h]]
          : Array.from({ length: 14 }, (_, i): [number, number] => {
              const a = -1.35 + (i / 13) * 2.6;
              return [Math.cos(a) * r, r + Math.sin(a) * r];
            }).concat([[r * 0.26, h * 0.97], [r * 0.34, h]]);
    glass.push(at(paint(turned(shape), '#dff2ee'), x, Y, Z));
    const level = p.kind === 'round' ? 0.5 : 0.45;
    const fill: [number, number][] = [[0, 0.006]];
    for (const [a, b] of shape) if (b <= h * level) fill.push([a * 0.95, Math.max(0.006, b)]);
    const last = fill[fill.length - 1];
    const cut = h * level;
    const k = p.kind === 'flask' ? 1 - ((cut - 0.012) / (h * 0.66)) * 0.68 : last[0] / (r * 0.95);
    fill.push([r * 0.95 * k, cut], [0, cut]);
    solid.push(at(paint(turned(fill), p.tint, [0.75, 1.15]), x, Y, Z));
  }
  // Pendant lamps: enamel shades, white inside, on long rods.
  for (const [lx, lz] of [
    [-2.3, -1.2],
    [2.3, -1.2],
    [-2.3, 2.2],
    [2.3, 2.2],
  ]) {
    const y = 2.35;
    solid.push(at(paint(turned([[0.018, 0.2], [0.05, 0.19], [0.07, 0.12], [0.2, 0.0]], 32), '#1f5a50', [0.8, 1.1]), lx, y, lz));
    solid.push(at(paint(turned([[0.196, 0.0], [0.066, 0.115], [0, 0.12]], 32), '#fff3d4', [1, 0.9]), lx, y, lz));
    solid.push(at(paint(new THREE.CylinderGeometry(0.006, 0.006, 0.75, 8), '#26302e'), lx, y + 0.57, lz));
  }
  const body = new THREE.Mesh(mergeGeometries(solid), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide }));
  const clear = new THREE.Mesh(
    mergeGeometries(glass),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2 }),
  );
  return [body, clear];
}

function paintGlobe(g: THREE.BufferGeometry, pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const c = new Float32Array(pos.count * 3);
  const sea = new THREE.Color('#5aa0b5');
  const land = new THREE.Color('#d9bd7b');
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i) * 9, pos.getY(i) * 9, pos.getZ(i) * 9];
    const n = Math.sin(x * 2.3 + y * 1.1) + Math.sin(y * 3.1 - z * 2.2) + Math.sin(z * 2.7 + x * 1.3);
    const k = n > 0.5 ? land : sea;
    c.set([k.r, k.g, k.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  if (g.index) {
    const flat = g.toNonIndexed();
    g.index = null;
    for (const k of Object.keys(flat.attributes)) g.setAttribute(k, flat.attributes[k]);
  }
}

function ceilingFan() {
  const parts = [
    at(paint(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 10), '#ece4d2'), 0, -0.21, 0),
    at(paint(turned([[0, -0.07], [0.07, -0.065], [0.11, -0.02], [0.1, 0.03], [0.03, 0.05], [0, 0.05]], 28), '#f3ecdc'), 0, -0.46, 0),
    at(paint(new THREE.CylinderGeometry(0.114, 0.114, 0.012, 28), '#b98a3a'), 0, -0.478, 0),
  ];
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.BoxGeometry(0.56, 0.006, 0.13).rotateX(0.16).translate(0.4, -0.46, 0).rotateY((i * Math.PI * 2) / 3 + 0.4);
    parts.push(paint(blade, '#efe6d3'));
  }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
}

/** Faint beams from the windows, along the same direction as the baked sun. */
function sunShafts() {
  const pos: number[] = [];
  const f: number[] = [];
  const idx: number[] = [];
  const S = new THREE.Vector3(-0.66, 0.44, 0.52).normalize();
  for (const w of WINDOWS)
    for (const s of [-1, 0, 1]) {
      const z = w.z + (s * w.w) / 3.2;
      const n = pos.length / 3;
      for (const [y, edge] of [
        [w.y0 + 0.95, 0],
        [(w.y0 + w.y1) / 2 + 0.3, 1],
        [w.y1, 0],
      ]) {
        const a = new THREE.Vector3(-ROOM.x + 0.02, y, z);
        const b = a.clone().addScaledVector(S, -y / S.y);
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
        f.push(edge, edge * 0.15);
      }
      idx.push(n, n + 1, n + 3, n, n + 3, n + 2, n + 2, n + 3, n + 5, n + 2, n + 5, n + 4);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('f', new THREE.Float32BufferAttribute(f, 1));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float f; varying float v; void main(){ v = f; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float v; void main(){ gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * v * v * 0.085, 1.0); }',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 4;
  return mesh;
}

/** A little dust in the sunlight. It drifts slowly, all worked out on the graphics chip. */
function motes() {
  const n = 90;
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = (k: number) => Math.abs(Math.sin((i + 1) * 78.233 * k) * 43758.5453) % 1;
    const y = 0.3 + r(1) * 2.2;
    p.set([-3.9 + r(2) * 3.2, y, -2.6 + r(3) * 3.4], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float t; varying float a; void main(){ vec3 p = position; float k = p.x * 37.0 + p.z * 91.0;
      p += 0.16 * vec3(sin(t * 0.11 + k), sin(t * 0.07 + k * 1.7), cos(t * 0.09 + k * 0.6)); a = 0.35 + 0.35 * sin(t * 0.6 + k * 3.0);
      vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(9.0 / -v.z, 1.5, 6.0); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * smoothstep(0.5, 0.0, d) * a * 0.55, 1.0); }',
  });
  return new THREE.Points(g, m);
}

export { BENCH, PICTURES, TABLE_Y };
