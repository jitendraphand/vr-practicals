// One way of handling things for tracked hands, controllers, and a finger or mouse on a flat screen.
//   Hands:       pinch on an object to hold it, or point and pinch from further away. Poke a panel with a fingertip.
//   Controllers: trigger or grip, near or by pointing.
//   Flat screen: drag an object, or drag empty space to look around.
import * as THREE from 'three';
import type { Stage } from './stage.ts';
import { KEY, type Panel } from './ui/panel.ts';
import { C } from './ui/theme.ts';
import { sound } from './sound.ts';
import { controllerModel, HandSkin } from './hands.ts';
import type { Action, Kind } from './sheet.ts';

export interface Grabbable {
  name: string;
  /** An invisible box, a little bigger than the object, used for reach and pointing. */
  hit: THREE.Mesh;
  ready(): boolean;
  grab(i: Interactor): void;
  move(i: Interactor): void;
  release(i: Interactor): void;
  tap?(): void;
  glow(on: boolean): void;
}

export class Interactor {
  kind: Kind = 'controller';
  connected = false;
  /** Where the pinch or the controller tip is, in the world. */
  near = new THREE.Vector3();
  ray = new THREE.Ray();
  /** The point being held, in the world. */
  point = new THREE.Vector3();
  held: Grabbable | null = null;
  /** Flat screen only: how far the finger has moved since it went down, in pixels. */
  drag = { dx: 0, dy: 0 };
  reach = 0;
  offset = new THREE.Vector3();
  tip = new THREE.Vector3();
  tipTracked = false;
  /** A press waits for this frame's hand pose, because a closing pinch moves the fingertips. */
  pressed = false;
  armed = new Map<Panel, string>();
  pulse: (strength: number, ms: number) => void = () => {};
  buzz(strength: number, ms: number) {
    this.pulse(strength, ms);
  }
  /** Draws the beam to a spot on the floor. */
  land(_height: number, at: THREE.Vector3) {
    if (!this.line) return;
    this.line.visible = true;
    this.line.position.copy(this.ray.origin);
    this.line.quaternion.setFromUnitVectors(AHEAD, this.ray.direction);
    this.line.scale.set(1, 1, at.distanceTo(this.ray.origin));
    (this.line.material as THREE.MeshBasicMaterial).opacity = 0.6;
  }
  line: THREE.Mesh | null = null;
  dot: THREE.Mesh | null = null;
}

const NEAR = 0.045;
const AHEAD = new THREE.Vector3(0, 0, -1);

export class Input {
  hands: Interactor[] = [];
  pointer = new Interactor();
  private stage: Stage;
  private things: () => Grabbable[];
  private panels: () => Panel[];
  private onAction: (a: Action) => void;
  private caster = new THREE.Raycaster();
  private lit = new Set<Grabbable>();
  private wasHot = '';
  /** A press with nothing under it, which may be a wish to go somewhere. */
  onEmpty: (i: Interactor) => void = () => {};
  /** Hands and controllers that are pointing at nothing. */
  idle = new Set<Interactor>();
  /** What the student used last, for the words on the guide. */
  kind: Kind = 'pointer';

  constructor(stage: Stage, things: () => Grabbable[], panels: () => Panel[], onAction: (a: Action) => void, onPress: () => void) {
    this.stage = stage;
    this.things = things;
    this.panels = panels;
    this.onAction = onAction;
    for (const n of [0, 1]) this.addHand(n, onPress);
    this.addPointer(onPress);
  }

  // ---- headset ----

  private addHand(n: number, onPress: () => void) {
    const { renderer, scene } = this.stage;
    const i = new Interactor();
    const ray = renderer.xr.getController(n);
    const grip = renderer.xr.getControllerGrip(n);
    const hand = renderer.xr.getHand(n);
    scene.add(ray, grip, hand);
    let model: THREE.Group | null = null;
    let skin: HandSkin | null = null;

    i.line = new THREE.Mesh(beam(), new THREE.MeshBasicMaterial({ color: C.white, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
    i.line.frustumCulled = false;
    i.dot = new THREE.Mesh(new THREE.RingGeometry(0.55, 1, 28), new THREE.MeshBasicMaterial({ color: C.white, transparent: true, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));
    i.line.renderOrder = 7;
    i.dot.renderOrder = 9;
    i.line.visible = i.dot.visible = false;
    scene.add(i.line, i.dot);

    const on = (type: string, fn: (e: { data: XRInputSource }) => void) =>
      (ray as unknown as { addEventListener(t: string, f: typeof fn): void }).addEventListener(type, fn);
    on('connected', (e) => {
      i.connected = true;
      i.kind = e.data.hand ? 'hand' : 'controller';
      const side = e.data.handedness === 'left' ? 'left' : 'right';
      if (i.kind === 'hand')
        void HandSkin.load(side).then((h) => {
          skin = h;
          hand.add(h.model);
        }, console.warn);
      else
        void controllerModel(side).then((m) => {
          model = m;
          grip.add(m);
        }, console.warn);
      const actuator = (e.data.gamepad as unknown as { hapticActuators?: { pulse?(s: number, d: number): void }[] })?.hapticActuators?.[0];
      i.pulse = (s, ms) => {
        try {
          actuator?.pulse?.(s, ms);
        } catch {
          /* no motor in this controller */
        }
      };
    });
    on('disconnected', () => {
      this.drop(i);
      i.connected = false;
      i.line!.visible = i.dot!.visible = false;
    });
    for (const t of ['selectstart', 'squeezestart']) on(t, () => (onPress(), (i.pressed = true)));
    for (const t of ['selectend', 'squeezeend']) on(t, () => this.drop(i));

    const q = new THREE.Quaternion();
    (i as unknown as { update: () => void }).update = () => {
      ray.matrixWorld.decompose(i.ray.origin, q, new THREE.Vector3());
      i.ray.direction.set(0, 0, -1).applyQuaternion(q);
      i.tipTracked = false;
      const joints = (hand as unknown as { joints: Record<string, THREE.Object3D> }).joints;
      const index = joints?.['index-finger-tip'];
      const thumb = joints?.['thumb-tip'];
      if (i.kind === 'hand' && index?.visible && thumb) {
        i.tip.setFromMatrixPosition(index.matrixWorld);
        i.near.setFromMatrixPosition(thumb.matrixWorld).add(i.tip).multiplyScalar(0.5);
        i.tipTracked = true;
      } else i.near.copy(i.ray.origin).addScaledVector(i.ray.direction, 0.02);
      if (skin) {
        skin.model.visible = i.kind === 'hand' && !!index;
        if (skin.model.visible) skin.follow(joints);
      }
      if (model) model.visible = i.kind === 'controller';
    };
    this.hands.push(i);
  }

  private distance(g: Grabbable, p: THREE.Vector3) {
    const box = (g.hit.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(g.hit.geometry.getAttribute('position') as THREE.BufferAttribute));
    return box.distanceToPoint(g.hit.worldToLocal(p.clone()));
  }

  private nearest(i: Interactor): Grabbable | null {
    let best: Grabbable | null = null;
    let bestD = NEAR;
    for (const g of this.things()) {
      if (!g.ready() || this.isHeld(g)) continue;
      const d = this.distance(g, i.near);
      // Inside two boxes at once: take the smaller thing, such as a weight sitting on the block.
      const size = g.hit.geometry.boundingSphere?.radius ?? (g.hit.geometry.computeBoundingSphere(), g.hit.geometry.boundingSphere!.radius);
      const score = d + size * 0.02;
      if (d < NEAR && score < bestD) {
        bestD = score;
        best = g;
      }
    }
    return best;
  }

  private isHeld(g: Grabbable) {
    return this.pointer.held === g || this.hands.some((h) => h.held === g);
  }

  private aim(i: Interactor): { g?: Grabbable; panel?: Panel; key?: ReturnType<Panel['hit']>; at: THREE.Vector3; d: number } | null {
    this.caster.ray.copy(i.ray);
    this.caster.far = 3;
    let best: ReturnType<Input['aim']> = null;
    for (const p of this.panels()) {
      if (!p.visible) continue;
      const h = this.caster.intersectObject(p.mesh, false)[0];
      if (h && (!best || h.distance < best.d)) best = { panel: p, key: h.uv ? p.hit(h.uv) : null, at: h.point, d: h.distance };
    }
    for (const g of this.things()) {
      if (!g.ready() || this.isHeld(g)) continue;
      const h = this.caster.intersectObject(g.hit, false)[0];
      if (h && (!best || h.distance < best.d)) best = { g, at: h.point, d: h.distance };
    }
    return best;
  }

  private press(i: Interactor) {
    if (i.held) return;
    const g = this.nearest(i);
    if (g) return this.take(i, g, i.near, 0);
    // A fingertip this close to a panel is about to poke it, so its pinch is not a press.
    if (i.tipTracked && this.panels().some((p) => p.visible && p.touch(i.tip).inside && Math.abs(p.touch(i.tip).depth) < 0.06)) return;
    const a = this.aim(i);
    if (a?.panel && a.key) {
      a.panel.tap(a.key);
      i.pulse(0.5, 18);
      this.kind = i.kind;
      this.onAction(a.key.id);
    } else if (a?.g) this.take(i, a.g, a.at, a.d);
    else if (!a) this.onEmpty(i);
  }

  private take(i: Interactor, g: Grabbable, at: THREE.Vector3, reach: number) {
    i.held = g;
    i.reach = reach;
    i.point.copy(at);
    i.drag.dx = i.drag.dy = 0;
    this.kind = i.kind;
    g.grab(i);
    i.pulse(0.6, 30);
    sound.grab();
  }

  private drop(i: Interactor) {
    i.pressed = false;
    const g = i.held;
    i.held = null;
    g?.release(i);
  }

  update() {
    const glowing = new Set<Grabbable>();
    let hot = '';
    this.idle.clear();
    for (const p of this.panels()) {
      p.hover.clear();
      p.hideCursor();
      for (const k of p.keys) k.goal = 0;
    }
    for (const i of this.hands) {
      if (!i.connected || !this.stage.inVR) {
        if (i.line) i.line.visible = i.dot!.visible = false;
        continue;
      }
      (i as unknown as { update: () => void }).update();
      if (i.pressed) {
        i.pressed = false;
        this.press(i);
      }
      if (i.held) {
        if (i.reach) i.point.copy(i.ray.origin).addScaledVector(i.ray.direction, i.reach);
        else i.point.copy(i.near);
        i.held.move(i);
        i.line!.visible = i.dot!.visible = false;
        continue;
      }
      this.kind = i.kind;
      const touching = this.poke(i);
      const g = touching ? null : this.nearest(i);
      if (g) glowing.add(g);
      const a = g || touching ? null : this.aim(i);
      if (!g && !touching && !a) this.idle.add(i);
      if (a?.panel && a.key) {
        a.panel.hover.add(a.key.id);
        hot += a.key.id;
      }
      if (a?.g) glowing.add(a.g);
      for (const x of [g, a?.g]) if (x && !this.lit.has(x)) i.pulse(0.18, 12);
      i.line!.visible = i.dot!.visible = !!a && (!!a.g || !!a.key || i.kind === 'controller');
      if (a && i.line!.visible) {
        const live = !!a.g || !!a.key;
        i.line!.position.copy(i.ray.origin);
        i.line!.quaternion.setFromUnitVectors(AHEAD, i.ray.direction);
        i.line!.scale.set(1, 1, a.d);
        (i.line!.material as THREE.MeshBasicMaterial).opacity = live ? 0.95 : 0.35;
        const dot = i.dot!;
        dot.position.copy(a.at).addScaledVector(i.ray.direction, -0.004);
        dot.quaternion.copy(i.line!.quaternion);
        dot.scale.setScalar((live ? 0.0068 : 0.0045) * Math.max(0.6, a.d));
        (dot.material as THREE.MeshBasicMaterial).color.set(live ? C.marigold : C.white);
      }
    }
    if (hot && hot !== this.wasHot) sound.hover();
    this.wasHot = hot;
    if (this.pointer.held) glowing.add(this.pointer.held);
    for (const g of this.lit) if (!glowing.has(g)) g.glow(false);
    for (const g of glowing) if (!this.lit.has(g)) g.glow(true);
    this.lit = glowing;
  }

  /** Pressing a key with a fingertip. The key follows the finger in, and counts when it is most of the way down. */
  private poke(i: Interactor) {
    if (!i.tipTracked) {
      i.armed.clear();
      return false;
    }
    let near = false;
    for (const p of this.panels()) {
      if (!p.visible) continue;
      const t = p.touch(i.tip);
      if (!t.inside || t.depth > 0.09 || t.depth < -0.05) {
        i.armed.delete(p);
        continue;
      }
      near = true;
      p.showCursor(t.x, t.y, t.depth);
      const k = p.at(t.x, t.y);
      if (k && t.depth < 0.045) p.hover.add(k.id);
      // The finger has to come from the front, so that a hand reaching past the card presses nothing.
      if (t.depth > KEY.up + 0.002) i.armed.set(p, 'yes');
      if (!k) continue;
      const armed = i.armed.get(p);
      if (armed && t.depth < KEY.up) k.goal = Math.min(1, (KEY.up - t.depth) / KEY.up);
      if (armed === 'yes' && t.depth <= KEY.fire) {
        i.armed.set(p, 'done');
        k.goal = k.down = 1;
        i.pulse(0.5, 18);
        this.onAction(k.id);
      }
    }
    return near;
  }

  // ---- flat screen ----

  private addPointer(onPress: () => void) {
    const el = this.stage.renderer.domElement;
    const i = this.pointer;
    i.kind = 'pointer';
    let id = -1;
    let x0 = 0;
    let y0 = 0;
    const aimAt = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      this.caster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.stage.camera);
      i.ray.copy(this.caster.ray);
    };
    // Registered before OrbitControls sees the event, so an object can be dragged without the view turning.
    el.addEventListener(
      'pointerdown',
      (e) => {
        onPress();
        if (this.stage.inVR || i.held) return;
        aimAt(e);
        this.kind = 'pointer';
        const a = this.aim(i);
        if (!a?.g) return;
        id = e.pointerId;
        x0 = e.clientX;
        y0 = e.clientY;
        this.stage.controls.enabled = false;
        try {
          el.setPointerCapture(id);
        } catch {
          /* a pointer made by a test */
        }
        this.take(i, a.g, a.at, a.d);
      },
      { capture: true },
    );
    el.addEventListener('pointermove', (e) => {
      if (!this.stage.inVR && !i.held && e.pointerType === 'mouse') {
        aimAt(e);
        el.style.cursor = this.aim(i)?.g ? 'grab' : '';
      }
      if (!i.held || e.pointerId !== id) return;
      aimAt(e);
      i.drag.dx = e.clientX - x0;
      i.drag.dy = e.clientY - y0;
      i.held.move(i);
    });
    const up = (e: PointerEvent) => {
      if (!i.held || e.pointerId !== id) return;
      const g = i.held;
      const still = Math.hypot(i.drag.dx, i.drag.dy) < 6;
      this.drop(i);
      if (still && e.type === 'pointerup') g.tap?.();
      id = -1;
      this.stage.controls.enabled = true;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
}

/** A beam that starts clear and fades with distance. One metre long, along -z. */
function beam() {
  const g = new THREE.CylinderGeometry(0.0009, 0.0014, 1, 8, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const z = -p.getZ(i);
    c.set([1, 1, 1, Math.max(0, Math.min(1, z * 8)) * (0.75 - 0.45 * z)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return g;
}
