// Where the panels stand in the headset.
//   Guide:     behind the apparatus, a good metre away, at eye level. One instruction.
//   Register:  on a stand at the back right, for looking things up.
//   Card:      within arm's reach and facing the eyes, only while there is something to press.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Places } from '../practical.ts';
import type { Sheet } from '../sheet.ts';
import type { Stage } from '../stage.ts';
import { TABLE_Y } from '../lab/layout.ts';
import { texture, SCALE_CM, SCALE_ZERO_CM } from '../textures.ts';
import { guide, LENS, moving, register, touchCard, wayBack } from './faces.ts';
import { Panel } from './panel.ts';
import { C } from './theme.ts';

const UP = new THREE.Vector3(0, 1, 0);

export class Headset {
  guide = new Panel(guide, 1.5, { radius: 26 });
  register = new Panel(register, 2.2, { radius: 3, paper: true });
  card = new Panel(touchCard, 4, { radius: 13 });
  moving = new Panel(moving, 2.2, { radius: 14 });
  back = new Panel(wayBack, 3, { radius: 16 });
  panels = [this.guide, this.register, this.card, this.moving, this.back];
  /** Set when the student has walked off. */
  away = false;
  /** Where this practical wants its panels. */
  places: Places = { guide: { at: [-0.2, TABLE_Y + 0.44, -0.46], scale: 1 }, register: true, moving: { at: [-0.66, TABLE_Y + 0.1, -0.1], scale: 1 } };
  private stage: Stage;
  private stand = new THREE.Group();
  private lens: THREE.Group | null = null;
  private lensMap: THREE.Texture | null = null;
  private kind = '';
  private from = new THREE.Vector3();
  /** Where the card was last set out from, and how long the student has stood still somewhere else. */
  private stand0 = new THREE.Vector3();
  private still = 0;
  private now = new THREE.Vector3();
  private was = new THREE.Vector3();

  constructor(stage: Stage) {
    this.stage = stage;
    for (const p of this.panels) stage.bench.add(p.group);
    stage.bench.add(this.stand);
    this.buildStand();
    this.place();
    this.card.onSize = () => this.place();
    this.stand.visible = false;
  }

  private face(o: THREE.Object3D, at: THREE.Vector3, eye: THREE.Vector3) {
    o.position.copy(at);
    const d = eye.clone().sub(at);
    o.rotation.set(-Math.atan2(d.y, Math.hypot(d.x, d.z)), Math.atan2(d.x, d.z), 0, 'YXZ');
  }

  /** Sets the panels out for another practical. */
  use(places: Places) {
    this.places = places;
    this.place();
  }

  /** Everything is set out from where the eyes are, so it suits a tall student and a short one. */
  place() {
    const e = this.stage.eye;
    this.from.copy(e);
    const g = this.places.guide;
    this.face(this.guide.group, new THREE.Vector3(g.at[0], g.scale > 1 ? g.at[1] : Math.max(g.at[1], e.y + 0.02), g.at[2]), e);
    this.guide.group.scale.setScalar(g.scale);
    const book = new THREE.Vector3(0.53, TABLE_Y + 0.235, -0.31);
    this.face(this.register.group, book, e);
    this.stand.position.copy(this.register.group.position);
    this.stand.rotation.copy(this.register.group.rotation);
    this.face(this.moving.group, new THREE.Vector3(...this.places.moving.at), e);
    this.moving.group.scale.setScalar(this.places.moving.scale);
    this.reach();
  }

  /** Puts the touch card within arm's reach of where the student really stands, looking towards the bench. */
  private reach() {
    const e = this.standing();
    this.stand0.copy(e);
    const turn = Math.atan2(e.x - 0, e.z + 0.02);
    // The keypad sits just under the place where the red line meets the scale, a little to the right.
    const at: Record<string, [number, number, number]> = { welcome: [0, -0.12, -0.43], keypad: [0.14, -0.3, -0.315], choice: [-0.085, -0.06, -0.43], result: [-0.085, -0.13, -0.43], compare: [0, -0.12, -0.43], ideas: [0, -0.1, -0.43] };
    const dir = new THREE.Vector3(...(at[this.kind] ?? at.choice));
    // A question grows downwards when its answer appears, so that the options stay where they were.
    if (this.kind === 'choice') dir.y -= this.card.h / 2000;
    dir.applyAxisAngle(UP, Math.abs(e.x) < 0.3 && e.z > 0 ? 0 : turn);
    this.face(this.card.group, e.clone().add(dir), e);
  }
  /** The student's eyes in the bench's space, or the usual place when they are not beside the bench. */
  private standing() {
    const p = this.now;
    const d = Math.hypot(p.x, this.places.register ? p.z : p.z - 0.55);
    if (!this.places.register) return d < 1 && Math.abs(p.y - this.stage.eye.y) < 0.5 ? p.clone() : this.stage.eye.clone();
    return d > 0.3 && d < 1.45 && Math.abs(p.y - this.stage.eye.y) < 0.5 ? p.clone() : this.stage.eye.clone();
  }

  /** A small walnut stand with a brass clip, like the ones used for music. */
  private buildStand() {
    const { teak, walnut } = this.stage.pic;
    const wood = new THREE.MeshStandardMaterial({ map: walnut, color: '#c9a78d', roughness: 0.5 });
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.42, 0.012, 2, 0.005), wood);
    back.position.set(0, 0.0, -0.0145);
    const ledge = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.014, 0.04, 2, 0.004), new THREE.MeshStandardMaterial({ map: teak, color: '#a87a58', roughness: 0.45 }));
    ledge.position.set(0, -0.204, 0.004);
    const brass = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.28 });
    const clip = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.022, 0.008, 2, 0.003), brass);
    clip.position.set(0, 0.196, 0.003);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.3, 16), brass);
    leg.position.set(0, -0.12, -0.085);
    leg.rotation.x = 0.55;
    for (const m of [back, ledge, clip, leg]) {
      m.castShadow = m.receiveShadow = true;
      this.stand.add(m);
    }
  }

  /** The magnified scale on the card moves with the plane. */
  private window(scale: { picture: HTMLCanvasElement; hCm: number }) {
    if (!this.lens) {
      this.lensMap = texture(scale.picture, 16);
      const w = LENS.w / 1000;
      const h = LENS.h / 1000;
      this.lensMap.repeat.set(1, (4.5 * (h / w)) / SCALE_CM);
      this.lens = new THREE.Group();
      const view = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.lensMap, toneMapped: false }));
      const line = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.0011), new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false }));
      line.position.z = 0.0006;
      const tip = new THREE.Mesh(new THREE.CircleGeometry(0.005, 3), line.material);
      tip.position.set(-w / 2 + 0.003, 0, 0.0007);
      view.renderOrder = 7;
      line.renderOrder = tip.renderOrder = 8;
      this.lens.add(view, line, tip);
      this.card.mesh.add(this.lens);
    }
    const c = this.card;
    this.lens.position.set((LENS.x + LENS.w / 2 - c.w / 2) / 1000, (c.h / 2 - LENS.y - LENS.h / 2) / 1000, 0.0015);
    this.lensMap!.offset.y = (SCALE_ZERO_CM + scale.hCm) / SCALE_CM - this.lensMap!.repeat.y / 2;
  }

  private follow(dt: number) {
    const st = this.stage;
    this.now.copy(st.bench.worldToLocal(st.head(new THREE.Vector3())));
    // Once the student has settled in a new place, the card comes to them. It never moves while they do.
    this.still = this.now.distanceTo(this.was) < 0.25 * dt + 0.0005 ? this.still + dt : 0;
    this.was.copy(this.now);
    const e = this.standing();
    if (this.still > 0.35 && Math.hypot(e.x - this.stand0.x, e.z - this.stand0.z) > 0.22) this.reach();
    // The guide turns to whoever is reading it.
    const g = this.guide.group;
    const d = this.now.clone().sub(g.position);
    if (Math.hypot(d.x, d.z) > 0.35) {
      const yaw = Math.atan2(d.x, d.z);
      g.rotation.y += Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)) * (1 - Math.exp(-dt / 0.25));
      g.rotation.x = -Math.atan2(d.y, Math.hypot(d.x, d.z));
    }
    // The way back floats low and ahead, and catches up gently instead of being fixed to the face.
    if (!this.away) return;
    const q = new THREE.Quaternion();
    const h = st.head(new THREE.Vector3(), q);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(q).setY(0).normalize();
    const want = st.bench.worldToLocal(h.addScaledVector(ahead, 1.0).setY(h.y - 0.42));
    const b = this.back.group;
    if (!b.visible || b.position.distanceTo(want) > 1.5) b.position.copy(want);
    else if (b.position.distanceTo(want) > 0.18) b.position.lerp(want, 1 - Math.exp(-dt / 0.35));
    this.face(b, b.position.clone(), this.now);
  }

  update(s: Sheet, scale: { picture: HTMLCanvasElement; hCm: number } | undefined, on: boolean, dt: number) {
    if ((s.card && s.card.kind !== this.kind) || !this.from.equals(this.stage.eye)) {
      this.kind = s.card?.kind ?? this.kind;
      this.place();
    }
    const book = on && this.places.register;
    this.stand.visible = book;
    if (on) this.follow(dt);
    for (const p of this.panels) p.update(s, p === this.back ? on && this.away : p === this.register ? book : on, dt);
    if (scale) this.window(scale);
    if (this.lens) this.lens.visible = s.card?.kind === 'keypad' && s.card.lens;
  }
}
