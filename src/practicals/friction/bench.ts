// The apparatus: a hinged plane with a scale at b = 50 cm, a wooden block, two 50 g weights and a sheet of sandpaper.
import * as THREE from 'three';
import { TABLE_Y } from '../../base/stage.ts';
import type { Grabbable, Interactor } from '../../base/input.ts';
import { gritTexture, protractorTexture, SCALE_CM, SCALE_ZERO_CM, scaleTexture, shadow, woodTexture } from '../../base/textures.ts';
import { sound } from '../../base/sound.ts';
import { heightCm, InclineModel, MAX_ANGLE, START_S, type Rand } from './physics.ts';
import type { BenchView } from './session.ts';

const HINGE = new THREE.Vector3(-0.36, TABLE_Y + 0.045, 0);
const PLANE_LEN = 0.72;
const PLANE_W = 0.14;
const BLOCK = { l: 0.1, h: 0.045, w: 0.065 };
const SCALE_X = HINGE.x + 0.5;
const ZONE = new THREE.Vector3();

const lambert = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);

/** Anything that can be picked up and put down. If it is let go in the wrong place it returns to its spot on the table. */
class Item implements Grabbable {
  name: string;
  group = new THREE.Group();
  hit: THREE.Mesh;
  home: THREE.Vector3;
  where: 'home' | 'held' | 'used' = 'home';
  ready: () => boolean = () => true;
  onLift: () => void = () => {};
  /** Called on release. Returns true when the thing found its place. */
  onDrop: (at: THREE.Vector3, i: Interactor | null) => boolean = () => false;
  private bench: Bench;
  private mats: THREE.MeshLambertMaterial[] = [];
  private slide: { from: THREE.Vector3; t: number } | null = null;

  constructor(bench: Bench, name: string, home: THREE.Vector3, meshes: THREE.Mesh[], box: THREE.Vector3) {
    this.bench = bench;
    this.name = name;
    this.home = home;
    for (const m of meshes) {
      this.group.add(m);
      this.mats.push(m.material as THREE.MeshLambertMaterial);
    }
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(box.x, box.y, box.z));
    this.hit.position.y = box.y / 2 - 0.004;
    this.hit.visible = false;
    this.hit.name = name;
    this.group.add(this.hit);
    this.group.position.copy(home);
    bench.group.add(this.group);
  }
  glow(on: boolean) {
    for (const m of this.mats) m.emissive.set(on ? '#5a4300' : '#000000');
  }
  grab(i: Interactor) {
    this.onLift();
    this.where = 'held';
    this.slide = null;
    this.bench.group.attach(this.group);
    this.group.rotation.set(0, 0, 0);
    i.offset.copy(this.group.position).sub(this.bench.local(i.point));
  }
  move(i: Interactor) {
    if (i.kind === 'pointer') {
      const p = this.bench.under(i.ray, this);
      if (p) this.group.position.copy(p).add(new THREE.Vector3(0, 0.015, 0));
      return;
    }
    const p = this.bench.local(i.point).add(i.offset);
    p.y = Math.max(TABLE_Y, p.y);
    this.group.position.copy(p);
  }
  release(i: Interactor) {
    if (!this.onDrop(this.group.position.clone(), i)) this.goHome();
  }
  /** On a flat screen a tap does the obvious thing: put it in place, or take it back. */
  tap() {
    if (!this.auto()) this.goHome();
  }
  auto: () => boolean = () => false;
  use(parent: THREE.Object3D, at: THREE.Vector3) {
    this.where = 'used';
    parent.add(this.group);
    this.group.position.copy(at);
    this.group.rotation.set(0, 0, 0);
    sound.place();
  }
  goHome() {
    this.where = 'home';
    this.bench.group.attach(this.group);
    this.group.rotation.set(0, 0, 0);
    this.slide = { from: this.group.position.clone(), t: 0 };
  }
  update(dt: number) {
    if (!this.slide) return;
    this.slide.t = Math.min(1, this.slide.t + dt / 0.22);
    const k = 1 - (1 - this.slide.t) ** 3;
    this.group.position.lerpVectors(this.slide.from, this.home, k);
    if (this.slide.t === 1) {
      this.slide = null;
      sound.place();
    }
  }
}

export class Bench {
  group = new THREE.Group();
  model: InclineModel;
  things: Grabbable[] = [];
  block: Item;
  weights: Item[] = [];
  sand: Item;
  handle: Grabbable;
  onPlaced: () => void = () => {};
  onBlocked: () => void = () => {};
  /** The hand on the plane's handle, so that it can feel the slip. */
  lifting: Interactor | null = null;
  private plane = new THREE.Group();
  private marker = new THREE.Group();
  private lensMap: THREE.Texture;
  private trail: { t: number; a: number }[] = [];
  private clock = 0;
  private caster = new THREE.Raycaster();
  private surfaces: THREE.Mesh[] = [];
  private keyDir = 0;

  constructor(parent: THREE.Group, rand: Rand) {
    this.model = new InclineModel(rand);
    parent.add(this.group);
    const table = parent.getObjectByName('table') as THREE.Mesh;

    const brass = lambert({ color: '#c79a3b' });
    const steel = lambert({ color: '#9aa3a8' });
    const teak = lambert({ map: woodTexture('#c8935a', '#8d5a2b', 11) });
    const pale = lambert({ map: woodTexture('#e2bd85', '#a87440', 5) });

    const add = (m: THREE.Mesh, x: number, y: number, z: number, to: THREE.Object3D = this.group) => {
      m.position.set(x, y, z);
      to.add(m);
      return m;
    };
    const box = (x: number, y: number, z: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m);
    const rod = (r: number, l: number, m: THREE.Material) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 20), m);

    // Base board and hinge.
    add(box(0.8, 0.018, 0.2, teak), 0.01, TABLE_Y + 0.009, -0.01);
    // The fixed base, marked on the board from the hinge to the scale.
    const base = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.018), new THREE.MeshBasicMaterial({ map: baseLabel(), transparent: true }));
    base.rotation.x = -Math.PI / 2;
    add(base, HINGE.x + 0.25, TABLE_Y + 0.0186, 0.08);
    const under = shadow(0.98, 0.36);
    under.position.set(0.01, TABLE_Y + 0.0006, 0.0);
    this.group.add(under);
    for (const z of [-0.05, 0.05]) add(box(0.03, 0.024, 0.02, brass), HINGE.x, TABLE_Y + 0.03, z);
    const pin = add(rod(0.005, PLANE_W + 0.02, steel), HINGE.x, HINGE.y - 0.006, 0);
    pin.rotation.x = Math.PI / 2;

    // The plane. Its top surface passes exactly through the hinge line, so h = b tan θ holds exactly.
    this.plane.position.copy(HINGE);
    this.group.add(this.plane);
    const board = add(box(PLANE_LEN, 0.012, PLANE_W, pale), PLANE_LEN / 2, -0.006, 0, this.plane);
    board.name = 'plane';
    add(box(0.012, 0.02, PLANE_W, brass), 0.044, 0.01, 0, this.plane);
    const startMat = new THREE.MeshBasicMaterial({ color: '#b3261e' });
    add(box(0.003, 0.0006, PLANE_W, startMat), START_S + BLOCK.l / 2 + 0.002, 0.0009, 0, this.plane);
    const grip = lambert({ color: '#7a2d1f' });
    const bar = add(rod(0.011, 0.17, grip), PLANE_LEN + 0.03, -0.006, 0, this.plane);
    bar.rotation.x = Math.PI / 2;
    for (const z of [-0.05, 0.05]) add(box(0.03, 0.008, 0.014, brass), PLANE_LEN + 0.012, -0.006, z, this.plane);

    // The scale at b = 50 cm, standing just behind the plane.
    const map = scaleTexture();
    const H = SCALE_CM / 100;
    const zs = -PLANE_W / 2 - 0.012;
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.045, H), new THREE.MeshBasicMaterial({ map })), SCALE_X, HINGE.y - SCALE_ZERO_CM / 100 + H / 2, zs);
    add(box(0.051, H + 0.03, 0.01, teak), SCALE_X, HINGE.y - SCALE_ZERO_CM / 100 + H / 2, zs - 0.0062);

    // A red line that rides on the plane's edge, with a lens to read it by.
    const red = new THREE.MeshBasicMaterial({ color: '#d1170c' });
    add(box(0.05, 0.0006, 0.0006, red), 0, 0, 0, this.marker);
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.014, 3), red);
    tri.rotation.z = -Math.PI / 2;
    add(tri, -0.032, 0, 0, this.marker);
    this.lensMap = map.clone();
    this.lensMap.repeat.set(1, 4.5 / SCALE_CM);
    const lens = new THREE.Group();
    // Up and to the left, where neither the plane nor a block that has slipped can hide it.
    lens.position.set(-0.092, 0.086, 0.006);
    const arm = box(0.05, 0.004, 0.003, brass);
    arm.rotation.z = -0.75;
    add(arm, -0.038, 0.034, 0.002, this.marker);
    add(new THREE.Mesh(new THREE.CircleGeometry(0.056, 48), new THREE.MeshBasicMaterial({ map: this.lensMap })), 0, 0, 0, lens);
    add(box(0.108, 0.0012, 0.0004, red), 0, 0, 0.001, lens);
    add(new THREE.Mesh(new THREE.TorusGeometry(0.057, 0.004, 10, 48), brass), 0, 0, 0, lens);
    this.marker.add(lens);
    this.marker.position.set(SCALE_X, HINGE.y, zs + 0.0012);
    this.group.add(this.marker);

    // Protractor at the hinge.
    const pro = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: protractorTexture(), transparent: true }));
    add(pro, HINGE.x + 0.1 - 0.0025, HINGE.y + 0.1 - 0.0025, zs + 0.002);

    // Loose things on the table.
    const y = TABLE_Y;
    const blockMat = lambert({ map: woodTexture('#b06f3a', '#6d3d18', 8) });
    const body = box(BLOCK.l, BLOCK.h, BLOCK.w, blockMat);
    body.position.y = BLOCK.h / 2;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.007, 0.0018, 8, 20), lambert({ color: '#9aa3a8' }));
    hook.position.set(BLOCK.l / 2 + 0.006, BLOCK.h / 2, 0);
    this.block = new Item(this, 'block', new THREE.Vector3(0.1, y, 0.17), [body, hook], new THREE.Vector3(0.125, 0.065, 0.09));
    this.block.group.add(shadow(0.17, 0.13));
    this.block.onLift = () => this.model.lift();
    this.block.onDrop = (at, i) => {
      if (!this.overPlane(at, i)) return false;
      this.putBlock(ZONE.x);
      return true;
    };
    this.block.auto = () => {
      this.putBlock(START_S);
      return true;
    };

    for (const n of [0, 1]) {
      const metal = lambert({ color: '#c9a24a' });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 32), metal);
      disc.position.y = 0.007;
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.01, 16), metal);
      knob.position.y = 0.019;
      const face = new THREE.Mesh(new THREE.RingGeometry(0.009, 0.0195, 32), lambert({ map: weightFace() }));
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.0143;
      const w = new Item(this, `weight ${n + 1}`, new THREE.Vector3(0.07 + n * 0.06, y, 0.27), [disc, knob, face], new THREE.Vector3(0.05, 0.04, 0.05));
      w.group.add(shadow(0.07, 0.07));
      w.onDrop = (at, i) => {
        const top = this.local(this.block.group.localToWorld(new THREE.Vector3(0, BLOCK.h, 0)));
        const near = i?.kind === 'pointer' ? 0.07 : 0.085;
        return this.block.where !== 'held' && at.distanceTo(top) < near ? this.load(w) : false;
      };
      w.auto = () => this.load(w);
      w.onLift = () => this.settle();
      this.weights.push(w);
    }

    const grit = lambert({ map: gritTexture('#8f4f2c', 21) });
    const sheet = box(0.54, 0.0012, 0.12, grit);
    sheet.position.y = 0.0006;
    this.sand = new Item(this, 'sandpaper', new THREE.Vector3(-0.24, y, 0.23), [sheet], new THREE.Vector3(0.56, 0.022, 0.13));
    this.sand.ready = () => !(this.sand.where === 'used' && this.block.where === 'used');
    this.sand.onLift = () => (this.model.surface = 'wood');
    this.sand.onDrop = (at, i) => {
      if (!this.overPlane(at, i, 0.16)) return false;
      return this.laySand();
    };
    this.sand.auto = () => this.laySand();

    this.handle = this.makeHandle(grip);
    this.things = [this.handle, this.block, ...this.weights, this.sand];
    this.surfaces = [board, body, table];

    addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        this.keyDir = e.key === 'ArrowUp' ? 1 : -1;
        e.preventDefault();
      }
    });
    addEventListener('keyup', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') this.keyDir = 0;
    });
  }

  private makeHandle(mat: THREE.MeshLambertMaterial): Grabbable {
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.19));
    hit.position.set(PLANE_LEN + 0.005, 0, 0);
    hit.visible = false;
    hit.name = 'handle';
    this.plane.add(hit);
    const angle = (i: Interactor) => {
      const p = this.local(i.point);
      return Math.atan2(p.y - HINGE.y, p.x - HINGE.x);
    };
    let start = 0;
    return {
      name: 'handle',
      hit,
      ready: () => true,
      glow: (on) => mat.emissive.set(on ? '#5a2a00' : '#000000'),
      grab: (i) => {
        this.lifting = i;
        this.trail = [];
        start = this.model.target = this.model.theta;
        i.offset.x = this.model.theta - angle(i);
      },
      move: (i) => {
        // On a flat screen the plane moves by how far the finger has travelled, which is finer than following it.
        if (i.kind === 'pointer') this.model.target = Math.atan(Math.max(0, Math.tan(start) - i.drag.dy * 0.0028));
        else this.model.target = angle(i) + i.offset.x;
        this.model.target = Math.max(0, Math.min(MAX_ANGLE, this.model.target));
      },
      release: (i) => {
        this.lifting = null;
        // Opening the fingers always moves the hand a little, so go back to where it was just before.
        const before = [...this.trail].reverse().find((p) => this.clock - p.t > 0.1);
        const a = i.kind !== 'pointer' && before && Math.abs(before.a - this.model.theta) < 0.02 ? before.a : this.model.theta;
        this.model.target = a;
      },
    };
  }

  local(world: THREE.Vector3) {
    return this.group.worldToLocal(world.clone());
  }

  /** Is this point over the plane? Leaves the position along the plane in ZONE.x. */
  private overPlane(at: THREE.Vector3, i: Interactor | null, slack = 0.1) {
    ZONE.copy(this.plane.worldToLocal(this.group.localToWorld(at.clone())));
    const up = i?.kind === 'pointer' ? 0.06 : 0.13;
    return ZONE.x > 0.02 && ZONE.x < PLANE_LEN + 0.04 && Math.abs(ZONE.z) < slack && ZONE.y > -0.06 && ZONE.y < up;
  }

  putBlock(s: number) {
    const at = Math.abs(s - START_S) < 0.07 ? START_S : s;
    this.model.place(at);
    this.block.use(this.plane, new THREE.Vector3(this.model.s, this.lift, 0));
    this.onPlaced();
  }
  private get lift() {
    return this.sand.where === 'used' ? 0.0012 : 0;
  }

  private load(w: Item) {
    const taken = this.weights.find((o) => o !== w && o.where === 'used');
    const x = taken && taken.group.position.x < 0 ? 0.024 : -0.024;
    w.use(this.block.group, new THREE.Vector3(x, BLOCK.h, 0));
    this.settle();
    return true;
  }
  /** Touching the load disturbs the block, so its grip is set afresh. */
  private settle() {
    if (this.model.block === 'resting') {
      this.model.place(this.model.s);
      this.onPlaced();
    }
  }

  private laySand() {
    if (this.block.where === 'used') {
      this.onBlocked();
      return false;
    }
    this.sand.use(this.plane, new THREE.Vector3(0.345, 0, 0));
    this.model.surface = 'sandpaper';
    return true;
  }

  /** Where a finger on a flat screen is pointing: on the plane, the block or the table. */
  under(ray: THREE.Ray, carrying: Item): THREE.Vector3 | null {
    this.caster.ray.copy(ray);
    const skip = carrying.group;
    const hits = this.caster.intersectObjects(
      this.surfaces.filter((m) => m.parent !== skip),
      false,
    );
    return hits[0] ? this.local(hits[0].point) : null;
  }

  newBlock() {
    this.model.newBench();
    this.model.lift();
    for (const w of this.weights) w.goHome();
    this.sand.goHome();
    this.model.surface = 'wood';
    this.block.goHome();
    this.model.target = 0;
  }

  get hCm() {
    return heightCm(this.model.theta);
  }
  view(): BenchView {
    return {
      hCm: this.hCm,
      block: this.model.block,
      surface: this.model.surface,
      loadG: this.weights.filter((w) => w.where === 'used').length * 50,
      raising: !!this.lifting || this.keyDir !== 0,
    };
  }

  update(dt: number) {
    this.clock += dt;
    if (this.keyDir) this.model.target = Math.max(0, Math.min(MAX_ANGLE, this.model.target + this.keyDir * dt * (this.keyDir > 0 ? 0.05 : 0.4)));
    this.model.step(dt);
    this.trail.push({ t: this.clock, a: this.model.theta });
    if (this.trail.length > 60) this.trail.shift();
    this.plane.rotation.z = this.model.theta;
    if (this.block.where === 'used') this.block.group.position.set(this.model.s, this.lift, 0);
    this.marker.position.y = HINGE.y + this.hCm / 100;
    this.lensMap.offset.y = (SCALE_ZERO_CM + this.hCm - 2.25) / SCALE_CM;
    for (const i of [this.block, ...this.weights, this.sand]) i.update(dt);
  }
}

function baseLabel() {
  const c = document.createElement('canvas');
  c.width = 1500;
  c.height = 54;
  const g = c.getContext('2d')!;
  g.fillStyle = g.strokeStyle = '#2a1608';
  g.lineWidth = 5;
  for (const [from, to] of [
    [3, 560],
    [940, 1497],
  ]) {
    g.beginPath();
    g.moveTo(from, 27);
    g.lineTo(to, 27);
    g.stroke();
  }
  for (const x of [3, 1497]) g.fillRect(x - 3, 4, 6, 46);
  g.font = '700 50px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('b = 50.0 cm', 750, 29);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function weightFace() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8b25c';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#3a2a08';
  g.font = '700 24px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('50 g', 64, 120);
  g.fillText('50 g', 64, 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
