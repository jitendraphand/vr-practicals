// How the apparatus behaves: what can be picked up, where it fits, and how the plane follows the hand.
import * as THREE from 'three';
import { TABLE_Y } from '../../base/lab/layout.ts';
import type { Grabbable, Interactor } from '../../base/input.ts';
import type { Pictures } from '../../base/pictures.ts';
import { SCALE_CM, SCALE_ZERO_CM } from '../../base/textures.ts';
import { sound } from '../../base/sound.ts';
import { BLOCK, build, HINGE, HOMES, PLANE, SCALE_X, SCALE_Z, TRAY } from './apparatus.ts';
import { Cues } from './cues.ts';
import type { Cue } from '../../base/sheet.ts';
import { BASE_CM, heightCm, InclineModel, MAX_ANGLE, START_S, type Rand } from './physics.ts';
import type { BenchView } from './session.ts';

const PLANE_LEN = PLANE.len;
const ZONE = new THREE.Vector3();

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
  /** What it sounds like when it is put down. */
  noise: () => void = sound.place;
  private mats: THREE.MeshStandardMaterial[] = [];
  private warm = 0;
  private lit = false;
  private slide: { from: THREE.Vector3; t: number } | null = null;

  constructor(bench: Bench, name: string, home: THREE.Vector3, meshes: THREE.Mesh[], box: THREE.Vector3) {
    this.bench = bench;
    this.name = name;
    this.home = home;
    for (const m of meshes) {
      this.group.add(m);
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.isMeshStandardMaterial) this.mats.push(mat);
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
    this.lit = on;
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
    p.y = Math.max(TRAY.y, p.y);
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
    this.noise();
  }
  goHome() {
    this.where = 'home';
    this.bench.group.attach(this.group);
    this.group.rotation.set(0, 0, 0);
    this.slide = { from: this.group.position.clone(), t: 0 };
  }
  update(dt: number) {
    const goal = this.lit && this.where !== 'held' ? 1 : 0;
    if (Math.abs(goal - this.warm) > 0.004) {
      this.warm += (goal - this.warm) * (1 - Math.exp(-dt / 0.06));
      for (const m of this.mats) m.emissive.setRGB(0.1 * this.warm, 0.05 * this.warm, 0.006 * this.warm);
    }
    if (!this.slide) return;
    this.slide.t = Math.min(1, this.slide.t + dt / 0.22);
    const k = 1 - (1 - this.slide.t) ** 3;
    this.group.position.lerpVectors(this.slide.from, this.home, k);
    if (this.slide.t === 1) {
      this.slide = null;
      this.noise();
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
  /** What the guide is asking for, drawn on the bench as light. */
  cue: Cue | null = null;
  /** Show the b and h triangle, once the block has slipped. */
  triangle = false;
  /** Where the student is looking from, in the bench's space. */
  eye = new THREE.Vector3(0, TABLE_Y + 0.46, 0.6);
  parts: ReturnType<typeof build>;
  private plane: THREE.Group;
  private cues: Cues;
  private trail: { t: number; a: number }[] = [];
  private clock = 0;
  private caster = new THREE.Raycaster();
  private surfaces: THREE.Mesh[] = [];
  private keyDir = 0;
  private cm = 0;
  private fitted = false;
  private flash = 0;
  private handleLit = false;
  private handleWarm = 0;

  constructor(parent: THREE.Group, pic: Pictures, rand: Rand) {
    this.model = new InclineModel(rand);
    parent.add(this.group);
    const table = parent.getObjectByName('table') as THREE.Mesh;
    const a = (this.parts = build(this.group, pic));
    this.plane = a.plane;
    this.cues = new Cues(this.group, a.plane);

    const y = TRAY.y;
    const home = ([x, z]: readonly [number, number]) => new THREE.Vector3(x, y, z);
    this.block = new Item(this, 'block', home(HOMES.block), a.block, new THREE.Vector3(0.125, 0.065, 0.09));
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

    a.weights.forEach((meshes, n) => {
      const w = new Item(this, `weight ${n + 1}`, home(n ? HOMES.weight2 : HOMES.weight1), meshes, new THREE.Vector3(0.05, 0.04, 0.05));
      w.noise = sound.metal;
      w.onDrop = (at, i) => (this.overBlock(at, i) ? this.load(w) : false);
      w.auto = () => this.load(w);
      w.onLift = () => this.settle();
      this.weights.push(w);
    });

    this.sand = new Item(this, 'sandpaper', home(HOMES.sand), a.sand, new THREE.Vector3(0.56, 0.022, 0.13));
    this.sand.noise = sound.paper;
    this.sand.ready = () => !(this.sand.where === 'used' && this.block.where === 'used');
    this.sand.onLift = () => (this.model.surface = 'wood');
    this.sand.onDrop = (at, i) => {
      if (!this.overPlane(at, i, 0.16)) return false;
      return this.laySand();
    };
    this.sand.auto = () => this.laySand();

    this.handle = this.makeHandle();
    this.things = [this.handle, this.block, ...this.weights, this.sand];
    this.surfaces = [a.board, a.block[0], a.felt, table];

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

  private makeHandle(): Grabbable {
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
      glow: (on) => (this.handleLit = on),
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
        // Let go within two centimetres of the bottom, the plane drops the rest of the way and lies flat.
        this.model.target = Math.min(a, this.model.theta) < 0.04 ? 0 : a;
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

  /** Is this point close enough to the top of the block for a weight to rest there? */
  private overBlock(at: THREE.Vector3, i: Interactor | null) {
    const top = this.local(this.block.group.localToWorld(new THREE.Vector3(0, BLOCK.h, 0)));
    return this.block.where !== 'held' && at.distanceTo(top) < (i?.kind === 'pointer' ? 0.07 : 0.085);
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
  get held() {
    return [this.block, ...this.weights, this.sand].find((i) => i.where === 'held') ?? null;
  }
  /** Would letting go now put the thing in its place? */
  private fits(i: Item) {
    const at = i.group.position;
    if (i === this.sand) return this.block.where !== 'used' && this.overPlane(at, this.holder(i), 0.16);
    if (i === this.block) return this.overPlane(at, this.holder(i)) && Math.abs(ZONE.x - START_S) < 0.07;
    return this.overBlock(at, this.holder(i));
  }
  holder: (i: Item) => Interactor | null = () => null;

  view(): BenchView {
    const held = this.held;
    return {
      hCm: this.hCm,
      block: this.model.block,
      surface: this.model.surface,
      loadG: this.weights.filter((w) => w.where === 'used').length * 50,
      raising: !!this.lifting || this.keyDir !== 0,
      fast: this.model.degPerSec > 9.5,
      held: held ? held.name.split(' ')[0] : null,
      fits: this.fitted,
    };
  }

  /** The block lets go: a flash along the red line, dust, a scrape and a buzz. */
  slip() {
    this.flash = 1;
    this.cues.slip(this.model.s);
    sound.slip();
    this.lifting?.pulse(1, 130);
  }

  update(dt: number) {
    this.clock += dt;
    if (this.keyDir) this.model.target = Math.max(0, Math.min(MAX_ANGLE, this.model.target + this.keyDir * dt * (this.keyDir > 0 ? 0.05 : 0.4)));
    this.model.step(dt);
    this.trail.push({ t: this.clock, a: this.model.theta });
    if (this.trail.length > 60) this.trail.shift();
    this.plane.rotation.z = this.model.theta;
    if (this.block.where === 'used') this.block.group.position.set(this.model.s, this.lift, 0);
    const { marker, lensMap, lacquer, red } = this.parts;
    marker.position.y = HINGE.y + this.hCm / 100;
    lensMap.offset.y = (SCALE_ZERO_CM + this.hCm - 2.7) / SCALE_CM;
    for (const i of [this.block, ...this.weights, this.sand]) i.update(dt);

    // A soft click and a touch in the hand for every centimetre.
    const cm = Math.round(this.hCm);
    if (cm !== this.cm) {
      this.cm = cm;
      if (this.lifting || this.keyDir) {
        sound.tick(cm);
        this.lifting?.pulse(0.14, 8);
      }
    }
    const warm = this.handleLit || this.lifting ? 1 : 0;
    this.handleWarm += (warm - this.handleWarm) * (1 - Math.exp(-dt / 0.06));
    lacquer.emissive.setRGB(0.16 * this.handleWarm, 0.04 * this.handleWarm, 0.004);
    this.flash = Math.max(0, this.flash - dt / 0.7);
    red.color.set('#d8321c').lerp(WHITE, this.flash * 0.75);

    const held = this.held;
    const fits = !!held && this.fits(held);
    if (fits && !this.fitted) {
      sound.ready();
      this.holder(held)?.pulse(0.35, 18);
    }
    this.fitted = fits;
    this.drawCue(dt, held, fits);
  }

  private drawCue(dt: number, held: Item | null, fits: boolean) {
    const c = this.cue;
    const face = Math.atan2(this.eye.x - 0.1, this.eye.z);
    const o: Parameters<Cues['update']>[1] = { face, ready: fits };
    if (this.triangle) o.triangle = this.hCm / 100;
    if (c) {
      const item = held ?? (c.thing === 'block' ? this.block : c.thing === 'sandpaper' ? this.sand : c.thing === 'weight' ? this.nextWeight(c.to) : null);
      const where = (i: Item) => this.local(i.group.getWorldPosition(new THREE.Vector3()));
      if (item) {
        const ghost = item === this.sand ? 'sandpaper' : item === this.block ? 'block' : 'weight';
        if (c.to !== 'tray') {
          o.ghost = ghost;
          o.at = item === this.sand ? new THREE.Vector3(0.345, 0.001, 0) : item === this.block ? new THREE.Vector3(START_S, this.lift, 0) : this.restOnBlock(item);
          const up = new THREE.Vector3(0, item === this.sand ? 0.01 : item === this.block ? 0.03 : 0.02, 0);
          o.to = ghost === 'weight' ? o.at.clone().add(up) : this.local(this.plane.localToWorld(o.at.clone().add(up)));
        } else if (item.where !== 'home') o.to = item.home.clone().add(new THREE.Vector3(0, 0.02, 0));
        if (!held) {
          o.from = where(item).add(new THREE.Vector3(0, 0.0012, 0));
          o.size = item === this.block ? 0.19 : item === this.sand ? 0.2 : 0.085;
          if (item.where !== 'home') o.from.y += 0.004;
        } else delete o.to;
      } else if (c.thing === 'handle')
        o.handle = { at: this.local(this.plane.localToWorld(new THREE.Vector3(PLANE_LEN + 0.03, 0, 0.0))), way: c.to as 'up' };
    }
    this.cues.update(dt, o);
  }
  private nextWeight(to: string) {
    return to === 'tray' ? (this.weights.find((w) => w.where === 'used') ?? null) : (this.weights.find((w) => w.where === 'home') ?? null);
  }
  private restOnBlock(w: Item) {
    const taken = this.weights.find((o) => o !== w && o.where === 'used');
    const x = taken ? (taken.group.position.x < 0 ? 0.024 : -0.024) : -0.024;
    return this.local(this.block.group.localToWorld(new THREE.Vector3(x, BLOCK.h, 0)));
  }
}
const WHITE = new THREE.Color('#fff3df');
/** Where to look from, and at, for a close view of the scale. */
export const scaleView = (hCm: number) => ({ at: [SCALE_X - 0.035, HINGE.y + hCm / 100 + 0.02, SCALE_Z] as [number, number, number], from: [0.05, 0.1, 1] as [number, number, number], w: 0.25, h: 0.2 });
export { BASE_CM };
