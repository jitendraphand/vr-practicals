// The look of the apparatus: shapes, woods, brass and printed parts. How it behaves is in bench.ts.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TABLE_Y } from '../../base/lab/layout.ts';
import type { Pictures } from '../../base/pictures.ts';
import { canvas, protractorTexture, SCALE_CM, SCALE_ZERO_CM, scaleCanvas, texture } from '../../base/textures.ts';
import { C, Pen } from '../../base/ui/theme.ts';
import { START_S } from './physics.ts';

export const HINGE = new THREE.Vector3(-0.36, TABLE_Y + 0.045, 0);
export const PLANE = { len: 0.72, w: 0.14 };
export const BLOCK = { l: 0.1, h: 0.045, w: 0.065 };
export const WEIGHT = { r: 0.02, h: 0.014 };
export const SCALE_X = HINGE.x + 0.5;
export const SCALE_Z = -PLANE.w / 2 - 0.012;
export const TRAY = { x: -0.145, z: 0.222, w: 0.79, d: 0.216, y: TABLE_Y + 0.0035 };
export const HOMES = { block: [0.1, 0.17], weight1: [0.07, 0.268], weight2: [0.13, 0.268], sand: [-0.24, 0.228] } as const;

const round = (x: number, y: number, z: number, r = 0.003) => new RoundedBoxGeometry(x, y, z, 2, r);
const lathe = (pts: [number, number][], n = 36) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

/** Scales a picture on a box so that the grain is life size, and starts it somewhere new. */
function grain(g: THREE.BufferGeometry, per: number, shift = 0) {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const [ax, ay] = [Math.abs(n.getX(i)), Math.abs(n.getY(i))];
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    if (ax > 0.7) uv.setXY(i, z / per + shift, (y / per) * 2 + shift);
    else if (ay > 0.5) uv.setXY(i, x / per + shift, (z / per) * 2 + shift);
    else uv.setXY(i, x / per + shift, (y / per) * 2 + 0.37 + shift);
  }
  return g;
}
const put = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const merge = (...g: THREE.BufferGeometry[]) => {
  const all = g.map(flat);
  for (const x of all) for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k);
  return mergeGeometries(all);
};

export function build(parent: THREE.Group, pic: Pictures) {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const brass = std({ color: '#d9a441', metalness: 1, roughness: 0.27 });
  const steel = std({ color: '#c9ced0', metalness: 1, roughness: 0.3 });
  const teak = std({ map: pic.teak, color: '#a87a58', roughness: 0.42 });
  const beech = std({ map: pic.beech, color: '#f3e6d2', roughness: 0.5 });
  const walnut = std({ map: pic.walnut, color: '#c9a78d', roughness: 0.46 });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, cast = true) => {
    const x = new THREE.Mesh(g, m);
    x.castShadow = cast;
    x.receiveShadow = true;
    to.add(x);
    return x;
  };

  // ---- fixed parts ----
  const fixed = new THREE.Group();
  parent.add(fixed);
  const zs = SCALE_Z;
  const H = SCALE_CM / 100;
  const scaleY = HINGE.y - SCALE_ZERO_CM / 100 + H / 2;
  mesh(
    merge(
      put(grain(round(0.82, 0.018, 0.205, 0.004), 0.6), 0.02, TABLE_Y + 0.011, -0.01),
      put(grain(round(0.054, H + 0.045, 0.012, 0.003), 0.5, 0.3), SCALE_X, scaleY - 0.0035, zs - 0.0072),
    ),
    teak,
    fixed,
  );
  const screws: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-0.375, 0.078], [-0.375, -0.098], [0.415, 0.078], [0.415, -0.098]]) screws.push(put(lathe([[0, 0.0016], [0.004, 0.001], [0.0052, 0]], 16), x, TABLE_Y + 0.02, z));
  const ears = [-0.047, 0.047].flatMap((z) => [
    put(round(0.034, 0.006, 0.026, 0.0015), HINGE.x, TABLE_Y + 0.022, z),
    put(round(0.012, 0.024, 0.008, 0.002), HINGE.x, TABLE_Y + 0.032, z),
    put(new THREE.CylinderGeometry(0.0085, 0.0085, 0.02, 20).rotateX(Math.PI / 2), HINGE.x, HINGE.y - 0.006, z),
  ]);
  mesh(
    merge(
      ...screws,
      ...ears,
      // A clamp at the foot of the scale and a small turned knob on top.
      put(round(0.07, 0.016, 0.026, 0.003), SCALE_X, TABLE_Y + 0.027, zs - 0.006),
      put(lathe([[0, 0.026], [0.005, 0.0245], [0.0075, 0.019], [0.005, 0.013], [0.0035, 0.009], [0.009, 0.004], [0.01, 0]], 24), SCALE_X, scaleY + H / 2 + 0.018, zs - 0.0072),
    ),
    brass,
    fixed,
  );
  mesh(put(new THREE.CylinderGeometry(0.0045, 0.0045, PLANE.w + 0.024, 20).rotateX(Math.PI / 2), HINGE.x, HINGE.y - 0.006, 0), steel, fixed);

  const scale = scaleCanvas();
  const scaleMap = texture(scale, 16);
  const face = mesh(put(new THREE.PlaneGeometry(0.045, H), SCALE_X, scaleY, zs), std({ map: scaleMap, roughness: 0.3, emissiveMap: scaleMap, emissive: '#ffffff', emissiveIntensity: 0.28 }), fixed, false);
  face.name = 'scale';

  const pro = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: protractorTexture(), transparent: true, toneMapped: false, depthWrite: false }));
  pro.position.set(HINGE.x + 0.0975, HINGE.y + 0.0975, zs + 0.002);
  fixed.add(pro);

  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.018), new THREE.MeshBasicMaterial({ map: baseLabel(), transparent: true, depthWrite: false }));
  label.rotation.x = -Math.PI / 2;
  label.position.set(HINGE.x + 0.25, TABLE_Y + 0.0206, 0.0815);
  fixed.add(label);

  // The tray: a felt-lined place for every loose thing.
  const { x: tx, z: tz, w: tw, d: td } = TRAY;
  mesh(
    merge(
      ...[-1, 1].map((s) => put(grain(round(tw, 0.012, 0.009, 0.003), 0.5, s * 0.2), tx, TABLE_Y + 0.006, tz + (s * (td - 0.009)) / 2)),
      ...[-1, 1].map((s) => put(grain(round(0.009, 0.012, td - 0.012, 0.003), 0.5, s * 0.1), tx + (s * (tw - 0.009)) / 2, TABLE_Y + 0.006, tz)),
    ),
    walnut,
    fixed,
  );
  const felt = mesh(put(new THREE.PlaneGeometry(tw - 0.012, td - 0.012).rotateX(-Math.PI / 2), tx, TRAY.y - 0.0005, tz), std({ map: trayTexture(), roughness: 1, envMapIntensity: 0.35 }), fixed, false);
  felt.name = 'tray';

  // ---- the plane, whose top surface passes exactly through the hinge line, so that h = b tan θ holds exactly ----
  const plane = new THREE.Group();
  plane.position.copy(HINGE);
  parent.add(plane);
  const L = PLANE.len;
  const board = mesh(put(grain(round(L - 0.006, 0.012, PLANE.w, 0.0025), 0.62), L / 2 + 0.003, -0.006, 0), beech, plane);
  board.name = 'plane';
  const stop = put(round(0.012, 0.022, PLANE.w - 0.004, 0.003), 0.044, 0.0108, 0);
  const arms = [-0.052, 0.052].map((z) => put(round(0.05, 0.0075, 0.014, 0.0025), L + 0.008, -0.0062, z));
  const caps = [-1, 1].map((s) => put(new THREE.CylinderGeometry(0.0125, 0.0125, 0.012, 24).rotateX(Math.PI / 2), L + 0.03, -0.006, s * 0.052));
  mesh(merge(stop, ...arms, ...caps), brass, plane);
  // A turned handle, lacquered red like a good tool.
  const turn: [number, number][] = [[0, -0.094], [0.007, -0.0935], [0.0115, -0.09], [0.013, -0.083], [0.0112, -0.073], [0.0098, -0.062], [0.0098, -0.058]];
  const body: [number, number][] = [[0.0098, -0.046], [0.0125, -0.03], [0.0138, 0], [0.0125, 0.03], [0.0098, 0.046]];
  const lacquer = std({ color: '#a81f12', roughness: 0.22, envMapIntensity: 1.25 });
  mesh(
    merge(...[turn, body, turn.map(([r, y]): [number, number] => [r, -y]).reverse()].map((p) => put(lathe(p, 32).rotateX(Math.PI / 2), L + 0.03, -0.006, 0))),
    lacquer,
    plane,
  );
  const start = new THREE.Mesh(new THREE.PlaneGeometry(0.06, PLANE.w - 0.004).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: startTexture(), transparent: true, depthWrite: false }));
  start.position.set(START_S + BLOCK.l / 2 + 0.0295, 0.0006, 0);
  start.renderOrder = 1;
  plane.add(start);

  // ---- the red line that rides on the plane's edge, with a lens to read it by ----
  const marker = new THREE.Group();
  const red = new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false });
  marker.add(new THREE.Mesh(merge(new THREE.BoxGeometry(0.05, 0.0007, 0.0006), put(new THREE.ConeGeometry(0.006, 0.014, 3).rotateZ(-Math.PI / 2), -0.032, 0, 0)), red));
  const lensMap = texture(scale, 16);
  // The numbers are brought in from the rim, so the round glass never cuts one off.
  lensMap.repeat.set(1.2, 5.4 / SCALE_CM);
  const lens = new THREE.Group();
  // Up and to the left, where neither the plane nor a block that has slipped can hide it.
  lens.position.set(-0.092, 0.086, 0.006);
  lens.add(new THREE.Mesh(put(new THREE.CircleGeometry(0.056, 48), 0, 0, 0), new THREE.MeshBasicMaterial({ map: lensMap, toneMapped: false })));
  lens.add(new THREE.Mesh(put(new THREE.PlaneGeometry(0.108, 0.0012), 0, 0, 0.0008), red));
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.17, 32, 8, 0, Math.PI * 2, 0, 0.336).rotateX(Math.PI / 2).translate(0, 0, -0.157), std({ color: '#ffffff', roughness: 0.03, transparent: true, opacity: 0.1, envMapIntensity: 2.4, depthWrite: false }));
  lens.add(glass);
  const arm = new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 12).rotateZ(Math.PI / 2 - 0.75);
  mesh(merge(new THREE.TorusGeometry(0.0575, 0.0045, 14, 56), put(arm, 0.054, -0.052, -0.004)), brass, lens);
  marker.add(lens);
  marker.position.set(SCALE_X, HINGE.y, zs + 0.0012);
  parent.add(marker);

  // ---- loose things ----
  const own = <T extends THREE.MeshStandardMaterial>(m: T) => m.clone() as T;
  const blockWood = own(walnut);
  const blockBrass = own(brass);
  const block = [
    new THREE.Mesh(put(grain(round(BLOCK.l, BLOCK.h, BLOCK.w, 0.0035), 0.34, 0.13), 0, BLOCK.h / 2, 0), blockWood),
    new THREE.Mesh(
      merge(
        put(new THREE.TorusGeometry(0.0075, 0.0017, 12, 24), BLOCK.l / 2 + 0.008, BLOCK.h / 2, 0),
        put(lathe([[0, 0.004], [0.006, 0.0035], [0.0075, 0]], 20).rotateZ(-Math.PI / 2), BLOCK.l / 2, BLOCK.h / 2, 0),
      ),
      blockBrass,
    ),
  ];
  const weights = [0, 1].map(() => {
    const m = own(brass);
    const r = WEIGHT.r;
    const h = WEIGHT.h;
    const shape: [number, number][] = [[0, 0], [r - 0.0015, 0], [r, 0.0015], [r, h - 0.0018], [r - 0.0018, h], [0.0095, h], [0.0058, h + 0.0015], [0.0045, h + 0.005], [0.0072, h + 0.0085], [0.0066, h + 0.0115], [0, h + 0.0125]];
    const top = new THREE.Mesh(put(new THREE.RingGeometry(0.0096, r - 0.0019, 40).rotateX(-Math.PI / 2), 0, h + 0.0002, 0), new THREE.MeshBasicMaterial({ map: weightFace(), transparent: true, depthWrite: false }));
    return [new THREE.Mesh(lathe(shape, 44), m), top];
  });
  const grit = std({ map: pic.sandpaper, roughness: 0.95, envMapIntensity: 0.5 });
  const sheet = new THREE.BoxGeometry(0.54, 0.0012, 0.12);
  const sand = [new THREE.Mesh(put(sheet, 0, 0.0006, 0), grit)];
  for (const m of [...block, ...weights.map((w) => w[0]), ...sand]) m.castShadow = m.receiveShadow = true;

  return { plane, board, marker, lensMap, scale, block, weights, sand, lacquer, red, felt };
}

// ---- small printed parts ----

function baseLabel() {
  const [c, g] = canvas(1500, 54);
  const p = new Pen(g, 1);
  for (const [a, b] of [[3, 590], [910, 1497]]) p.line([[a, 27], [b, 27]], 'rgba(255,236,200,.85)', 4, 'butt');
  for (const x of [4, 1496]) p.line([[x, 4], [x, 50]], 'rgba(255,236,200,.85)', 5, 'butt');
  p.text('b = 50.0 cm', 750, 43, 48, { align: 'center', weight: 650, color: '#ffeccb' });
  return texture(c);
}

function startTexture() {
  const [c, g] = canvas(240, 544);
  const p = new Pen(g, 1);
  p.box(0, 0, 9, 544, 0, C.red);
  g.translate(66, 272);
  g.rotate(Math.PI / 2);
  g.letterSpacing = '5px';
  p.text('START', 0, 12, 40, { align: 'center', weight: 700, color: 'rgba(170,40,20,.85)' });
  return texture(c);
}

function weightFace() {
  const [c, g] = canvas(256, 256);
  const p = new Pen(g, 1);
  p.disc(128, 128, 121, null, 'rgba(70,42,4,.55)', 3);
  g.translate(128, 128);
  for (const turn of [0, Math.PI]) {
    g.rotate(turn);
    p.text('50 g', 0, 108, 46, { align: 'center', weight: 750, color: 'rgba(60,34,2,.9)' });
  }
  return texture(c);
}

/** Green felt with an outline and a name for each thing that lives there. */
function trayTexture() {
  const k = 1600;
  const { x, z, w, d } = TRAY;
  const [c, g] = canvas(Math.round((w - 0.012) * k), Math.round((d - 0.012) * k));
  g.fillStyle = '#1d4a42';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 26000; i++) {
    const r = (n: number) => Math.abs(Math.sin((i + 1) * n) * 43758.5453) % 1;
    g.fillStyle = r(3.1) > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.07)';
    g.fillRect(r(12.9898) * c.width, r(78.233) * c.height, 3, 1.5);
  }
  const p = new Pen(g, k / 1000);
  const X = (v: number) => (v - x) * 1000 + (w * 1000 - 12) / 2;
  const Z = (v: number) => (v - z) * 1000 + (d * 1000 - 12) / 2;
  const ink = 'rgba(240,226,190,.62)';
  const [bx, bz] = HOMES.block;
  p.box(X(bx) - 55, Z(bz) - 37, 118, 74, 5, null, ink, 0.7);
  p.text('Block', X(bx) + 78, Z(bz) + 4, 11, { color: ink, weight: 600 });
  for (const [wx, wz] of [HOMES.weight1, HOMES.weight2]) p.disc(X(wx), Z(wz), 24, null, ink, 0.7);
  p.text('Weights', X(HOMES.weight2[0]) + 32, Z(HOMES.weight2[1]) + 4, 11, { color: ink, weight: 600 });
  const [sx, sz] = HOMES.sand;
  p.box(X(sx) - 275, Z(sz) - 65, 550, 130, 5, null, ink, 0.7);
  p.text('Sandpaper', X(sx), Z(sz) - 74, 11, { color: ink, weight: 600, align: 'center' });
  return texture(c);
}
