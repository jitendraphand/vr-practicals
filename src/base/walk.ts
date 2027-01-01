// Moving about the laboratory in the headset.
//   Controllers: left stick walks where the student is looking, right stick turns, pressing a stick goes back to the bench.
//   Bare hands, or a trigger: point at the floor and pinch to go there.
// The room moves around the student, so hands, panels and everything held stay in the same space as before.
import * as THREE from 'three';
import type { Stage } from './stage.ts';
import type { Interactor } from './input.ts';
import { crowded, floorAt, step } from './lab/floor.ts';
import { prefs } from './prefs.ts';
import { sound } from './sound.ts';
import { C } from './ui/theme.ts';

/** An ordinary walking pace, in metres a second. Meta advises matching real life. */
const PACE = 1.25;
const SNAP = Math.PI / 4;
const SPIN = (80 * Math.PI) / 180;
const DEAD = 0.18;

export class Walk {
  /** True while the stick is being used or the view is fading. */
  moving = false;
  private stage: Stage;
  private speed = new THREE.Vector2();
  private spin = 0;
  private armed = true;
  private clicked = false;
  private shade: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private edge = 0;
  private stride = 0;
  private blink: { t: number; go: () => void; done: boolean } | null = null;
  private ring: THREE.Mesh;
  private target: { x: number; z: number; t: number; by: Interactor | null } = { x: 0, z: 0, t: 0, by: null };
  private head = new THREE.Vector3();
  private turn = new THREE.Quaternion();

  constructor(stage: Stage) {
    this.stage = stage;
    this.shade = new THREE.Mesh(
      new THREE.SphereGeometry(2, 40, 24),
      new THREE.ShaderMaterial({
        uniforms: { k: { value: 0 }, all: { value: 0 } },
        side: THREE.BackSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 p; uniform float k; uniform float all; void main(){ float a = acos(clamp(-normalize(p).z, -1.0, 1.0));
          float from = mix(1.1, 0.46, k); gl_FragColor = vec4(0.02, 0.06, 0.07, max(all, k * 0.92 * smoothstep(from, from + 0.36, a))); }`,
      }),
    );
    this.shade.renderOrder = 50;
    this.shade.frustumCulled = false;
    this.shade.visible = false;
    stage.scene.add(this.shade);
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.245, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: C.marigold, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }),
    );
    this.ring.renderOrder = 3;
    this.ring.visible = false;
    stage.room.add(this.ring);
  }

  /** Where the student stands, in the room's own space. */
  where() {
    return this.stage.room.worldToLocal(this.stage.head(new THREE.Vector3()));
  }
  /** Far enough from the bench to want a quick way back. */
  get away() {
    const p = this.where();
    if (this.stage.setting === 'slides') return Math.hypot(p.x, p.z - 0.6) > 1.1;
    return Math.hypot(Math.max(0, Math.abs(p.x) - 0.85), Math.max(0, Math.abs(p.z) - 0.42)) > 0.95;
  }

  /** A short fade hides a jump, which is gentler than seeing it. */
  jump(go: () => void) {
    if (!this.stage.inVR) return go();
    if (!this.blink) this.blink = { t: 0, go, done: false };
  }
  home() {
    this.jump(() => this.stage.recentre());
  }
  /** A trigger or a pinch, with nothing else under the ray. */
  go(i: Interactor) {
    if (!this.ring.visible || this.target.by !== i || this.target.t < 0.2) return false;
    const { x, z } = this.target;
    this.jump(() => {
      const p = this.where();
      this.stage.shift(x - p.x, z - p.z);
    });
    sound.step();
    return true;
  }

  /** Before the hands are read, so that what they hold moves with them. busy: a hand is on the handle, where walking off would wrench the plane. */
  update(dt: number, hands: Interactor[], busy: boolean) {
    const st = this.stage;
    const session = st.renderer.xr.getSession();
    if (!st.inVR || !session) {
      this.shade.visible = this.ring.visible = false;
      this.speed.set(0, 0);
      return;
    }
    st.head(this.head, this.turn);

    let x = 0;
    let y = 0;
    let r = 0;
    let click = false;
    for (const s of session.inputSources) {
      const g = s.gamepad;
      if (!g || s.hand || g.axes.length < 4) continue;
      if (s.handedness === 'right') r = g.axes[2];
      else {
        x = g.axes[2];
        y = g.axes[3];
      }
      click ||= !!g.buttons[3]?.pressed;
    }
    if (click && !this.clicked) this.home();
    this.clicked = click;

    // ---- walking, with a soft start and stop ----
    const push = Math.hypot(x, y);
    const k = busy || this.blink ? 0 : Math.max(0, Math.min(1, (push - DEAD) / (1 - DEAD)));
    const want = new THREE.Vector2(push ? (x / push) * k * PACE : 0, push ? (y / push) * k * PACE : 0);
    this.speed.lerp(want, 1 - Math.exp(-dt / 0.07));
    if (this.speed.length() < 0.02 && !k) this.speed.set(0, 0);
    let gone = 0;
    if (this.speed.x || this.speed.y) {
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(this.turn);
      // Looking straight down at the bench still leaves a clear direction to walk in.
      if (Math.hypot(ahead.x, ahead.z) < 0.25) ahead.set(0, ahead.y > 0 ? -1 : 1, 0).applyQuaternion(this.turn);
      const yaw = Math.atan2(-ahead.x, -ahead.z) - st.room.rotation.y;
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      const dx = (this.speed.x * c + this.speed.y * s) * dt;
      const dz = (-this.speed.x * s + this.speed.y * c) * dt;
      const p = this.where();
      const [nx, nz] = step(p.x, p.z, dx, dz);
      gone = Math.hypot(nx - p.x, nz - p.z);
      if (gone) st.shift(nx - p.x, nz - p.z);
      this.stride += gone;
      if (this.stride > 0.62) {
        this.stride = 0;
        sound.step();
      }
    }

    // ---- turning ----
    const held = busy || this.blink ? 0 : r;
    if (prefs.smooth) {
      const w = Math.abs(held) > DEAD ? Math.sign(held) * ((Math.abs(held) - DEAD) / (1 - DEAD)) ** 1.5 * SPIN : 0;
      this.spin += (w - this.spin) * (1 - Math.exp(-dt / 0.06));
      if (Math.abs(this.spin) > 0.01) this.rotate(this.spin * dt, hands);
    } else {
      this.spin = 0;
      if (Math.abs(held) < 0.4) this.armed = true;
      else if (this.armed && Math.abs(held) > 0.65) {
        this.armed = false;
        this.rotate(Math.sign(held) * SNAP, hands);
        sound.turn();
      }
    }

    // ---- comfort ----
    const rush = Math.max(gone / (PACE * dt), Math.abs(this.spin) / SPIN);
    this.edge += ((prefs.shade ? Math.min(1, rush) : 0) - this.edge) * (1 - Math.exp(-dt / (rush ? 0.12 : 0.25)));
    let all = 0;
    if (this.blink) {
      const b = this.blink;
      b.t += dt;
      if (b.t > 0.14 && !b.done) {
        b.done = true;
        b.go();
      }
      all = b.t < 0.14 ? b.t / 0.14 : Math.max(0, 1 - (b.t - 0.2) / 0.2);
      if (b.t > 0.4) this.blink = null;
    }
    this.moving = gone > 0 || !!this.blink || Math.abs(this.spin) > 0.01;
    this.shade.visible = this.edge > 0.01 || all > 0;
    this.shade.position.copy(this.head);
    this.shade.quaternion.copy(this.turn);
    this.shade.material.uniforms.k.value = this.edge;
    this.shade.material.uniforms.all.value = Math.min(1, all);
  }

  /** After the hands are read: shows where a pinch or a trigger on the floor would lead. */
  point(dt: number, hands: Interactor[], free: (i: Interactor) => boolean) {
    const st = this.stage;
    if (!st.inVR) return;
    let by: Interactor | null = null;
    const up = new THREE.Matrix4().copy(st.room.matrixWorld).invert();
    for (const i of hands) {
      if (!i.connected || i.held || this.moving || !free(i)) continue;
      const o = i.ray.origin.clone().applyMatrix4(up);
      const d = i.ray.direction.clone().transformDirection(up);
      const f = floorAt([o.x, o.y, o.z], [d.x, d.y, d.z]);
      if (!f || crowded(f[0], f[1]) > 0) continue;
      const p = this.where();
      if (Math.hypot(f[0] - p.x, f[1] - p.z) < 0.5) continue;
      by = i;
      const T = this.target;
      // Count only time spent on roughly one spot, so that a hand passing by does nothing.
      T.t = T.by === i && Math.hypot(f[0] - T.x, f[1] - T.z) < 0.5 ? T.t + dt : 0;
      Object.assign(T, { x: f[0], z: f[1], by: i });
      this.ring.position.set(f[0], 0.012, f[1]);
      (this.ring.material as THREE.MeshBasicMaterial).opacity = Math.min(1, T.t / 0.2) * 0.9;
      i.land(o.y, this.ring.getWorldPosition(new THREE.Vector3()));
      break;
    }
    if (!by) this.target.by = null;
    this.ring.visible = !!by;
  }

  private rotate(angle: number, hands: Interactor[]) {
    this.stage.turn(angle);
    // A held thing keeps its place in the hand as the student turns with it.
    for (const i of hands) if (i.held) i.offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -angle);
  }
}
