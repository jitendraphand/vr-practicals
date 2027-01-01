// One way of handling things for tracked hands, controllers, and a finger or mouse on a flat screen.
//   Hands:       pinch on an object to hold it, or point and pinch from further away. Poke a panel with a fingertip.
//   Controllers: trigger or grip, near or by pointing.
//   Flat screen: drag an object, or drag empty space to look around.
import * as THREE from 'three';
import type { Stage } from './stage.ts';
import type { Panel3D } from './panel3d.ts';
import type { Action } from './sheet.ts';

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
  kind: 'hand' | 'controller' | 'pointer' = 'controller';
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
  wasDepth = new Map<Panel3D, number>();
  pulse: (strength: number, ms: number) => void = () => {};
  line: THREE.Line | null = null;
  dot: THREE.Mesh | null = null;
}

const NEAR = 0.045;
const UP = new THREE.Vector3(0, 1, 0);

export class Input {
  hands: Interactor[] = [];
  pointer = new Interactor();
  private stage: Stage;
  private things: () => Grabbable[];
  private panels: () => Panel3D[];
  private onAction: (a: Action) => void;
  private caster = new THREE.Raycaster();
  private lit = new Set<Grabbable>();

  constructor(stage: Stage, things: () => Grabbable[], panels: () => Panel3D[], onAction: (a: Action) => void, onPress: () => void) {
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
    const model = controllerModel();
    const skin = new HandModel(hand);
    grip.add(model);
    scene.add(ray, grip, hand);

    i.line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: '#b3261e', transparent: true, opacity: 0.7 }),
    );
    i.line.frustumCulled = false;
    i.dot = new THREE.Mesh(new THREE.SphereGeometry(0.005, 12, 8), new THREE.MeshBasicMaterial({ color: '#b3261e' }));
    i.line.visible = i.dot.visible = false;
    scene.add(i.line, i.dot);

    const on = (type: string, fn: (e: { data: XRInputSource }) => void) =>
      (ray as unknown as { addEventListener(t: string, f: typeof fn): void }).addEventListener(type, fn);
    on('connected', (e) => {
      i.connected = true;
      i.kind = e.data.hand ? 'hand' : 'controller';
      model.visible = i.kind === 'controller';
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
      skin.update(i.connected && i.kind === 'hand');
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

  private aim(i: Interactor): { g?: Grabbable; panel?: Panel3D; id?: Action | null; at: THREE.Vector3; d: number } | null {
    this.caster.ray.copy(i.ray);
    this.caster.far = 3;
    let best: ReturnType<Input['aim']> = null;
    for (const p of this.panels()) {
      if (!p.mesh.visible) continue;
      const h = this.caster.intersectObject(p.mesh, false)[0];
      if (h && (!best || h.distance < best.d)) best = { panel: p, id: p.at(h.uv!), at: h.point, d: h.distance };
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
    if (i.tipTracked && this.panels().some((p) => p.mesh.visible && p.touch(i.tip).inside && Math.abs(p.touch(i.tip).depth) < 0.05)) return;
    const a = this.aim(i);
    if (a?.panel && a.id) {
      this.onAction(a.id);
      i.pulse(0.3, 20);
    } else if (a?.g) this.take(i, a.g, a.at, a.d);
  }

  private take(i: Interactor, g: Grabbable, at: THREE.Vector3, reach: number) {
    i.held = g;
    i.reach = reach;
    i.point.copy(at);
    i.drag.dx = i.drag.dy = 0;
    g.grab(i);
    i.pulse(0.4, 25);
  }

  private drop(i: Interactor) {
    i.pressed = false;
    const g = i.held;
    i.held = null;
    g?.release(i);
  }

  update() {
    const glowing = new Set<Grabbable>();
    for (const p of this.panels()) p.hover.clear();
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
      this.poke(i);
      const g = this.nearest(i);
      if (g) glowing.add(g);
      const a = g ? null : this.aim(i);
      if (a?.panel) a.panel.hover.add(a.id ?? '');
      if (a?.g) glowing.add(a.g);
      i.line!.visible = i.dot!.visible = !!a;
      if (a) {
        i.line!.position.copy(i.ray.origin);
        i.line!.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), i.ray.direction);
        i.line!.scale.setScalar(a.d);
        i.dot!.position.copy(a.at);
      }
    }
    if (this.pointer.held) glowing.add(this.pointer.held);
    for (const g of this.lit) if (!glowing.has(g)) g.glow(false);
    for (const g of glowing) if (!this.lit.has(g)) g.glow(true);
    this.lit = glowing;
  }

  /** Pressing a panel button with a fingertip: the tip has to come from the front and pass through. */
  private poke(i: Interactor) {
    if (!i.tipTracked) return i.wasDepth.clear();
    for (const p of this.panels()) {
      if (!p.mesh.visible) continue;
      const t = p.touch(i.tip);
      const was = i.wasDepth.get(p);
      if (!t.inside || t.depth > 0.08 || t.depth < -0.04) {
        i.wasDepth.delete(p);
        continue;
      }
      if (t.depth < 0.04) p.hover.add(p.at(t.uv) ?? '');
      if (t.depth > 0.012) i.wasDepth.set(p, t.depth);
      else if (was !== undefined && t.depth <= 0.002) {
        i.wasDepth.delete(p);
        const id = p.at(t.uv);
        if (id) this.onAction(id);
      }
    }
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

function controllerModel() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.075, 4, 12), new THREE.MeshLambertMaterial({ color: '#3a3f45' }));
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.02;
  const ring = new THREE.Mesh(new THREE.SphereGeometry(0.021, 16, 12), new THREE.MeshLambertMaterial({ color: '#e9e6df' }));
  ring.position.z = -0.03;
  g.add(body, ring);
  return g;
}

/** A plain hand made from the 25 tracked joints: a ball at each joint and a rod along each bone. */
class HandModel {
  private balls: THREE.InstancedMesh;
  private rods: THREE.InstancedMesh;
  private hand: THREE.XRHandSpace;
  private static bones = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'].flatMap((f) => {
    const j = f === 'thumb' ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'] : ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
    return j.map((n, k) => [k ? `${f}-${j[k - 1]}` : 'wrist', `${f}-${n}`]);
  });
  private m = new THREE.Matrix4();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private q = new THREE.Quaternion();

  constructor(hand: THREE.XRHandSpace) {
    this.hand = hand;
    const skin = new THREE.MeshLambertMaterial({ color: '#c99a78' });
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), skin, 25);
    this.rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), skin, HandModel.bones.length);
    for (const x of [this.balls, this.rods]) {
      x.frustumCulled = false;
      x.visible = false;
      x.matrixAutoUpdate = false;
      hand.parent?.add(x);
    }
  }
  update(show: boolean) {
    const joints = this.hand.joints as unknown as Record<string, THREE.Object3D & { jointRadius?: number }>;
    const ready = show && !!joints['wrist'] && !!joints['index-finger-tip'];
    if (ready && !this.balls.parent) this.hand.parent?.add(this.balls, this.rods);
    this.balls.visible = this.rods.visible = ready;
    if (!ready) return;
    let n = 0;
    for (const j of Object.values(joints)) {
      const r = (j.jointRadius ?? 0.008) * 0.92;
      this.a.setFromMatrixPosition(j.matrixWorld);
      this.balls.setMatrixAt(n++, this.m.makeScale(r, r, r).setPosition(this.a));
    }
    this.balls.count = n;
    HandModel.bones.forEach(([from, to], k) => {
      const A = joints[from];
      const B = joints[to];
      if (!A || !B) return;
      this.a.setFromMatrixPosition(A.matrixWorld);
      this.b.setFromMatrixPosition(B.matrixWorld);
      const r = Math.min(A.jointRadius ?? 0.008, B.jointRadius ?? 0.008) * 0.9;
      const len = this.a.distanceTo(this.b);
      const mid = this.a.clone().add(this.b).multiplyScalar(0.5);
      this.q.setFromUnitVectors(UP, this.b.sub(this.a).normalize());
      this.rods.setMatrixAt(k, this.m.compose(mid, this.q, new THREE.Vector3(r, len, r)));
    });
    this.balls.instanceMatrix.needsUpdate = this.rods.instanceMatrix.needsUpdate = true;
  }
}
