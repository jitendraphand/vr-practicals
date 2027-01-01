// Renderer, laboratory, flat-screen camera and the headset session. Shared by every practical.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildLab, type Lab } from './lab/room.ts';
import { ROOM, TABLE_Y, type Setting } from './lab/layout.ts';
import { furnish } from './lab/floor.ts';
import type { Pictures } from './pictures.ts';

export { TABLE_Y };

// Bright light rolls off softly, as on film, with the warmth and depth of a sunny classroom put back in.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = AgXToneMapping( color );
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c = max( vec3( 0.0 ), l + ( c - l ) * vec3( 1.14, 1.16, 1.2 ) );
    return pow( c, vec3( 1.13 ) ) * vec3( 1.1, 1.09, 1.065 );
  }`,
);

const UP = new THREE.Vector3(0, 1, 0);

/** A place for the flat-screen camera to look at, and how much of it has to fit in the picture. */
export interface View {
  at: [number, number, number];
  from: [number, number, number];
  w: number;
  h: number;
  /** Looks from further along this way on a tall screen. Left out, it is worked out. */
  tall?: number;
}

export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.02, 40);
  controls: OrbitControls;
  pic: Pictures;
  lab: Lab;
  /** Everything on and around the bench. In the headset it is moved to suit the student. */
  bench = new THREE.Group();
  room: THREE.Group;
  onFrame: (dt: number, frame: XRFrame | null) => void = () => {};
  onSession: (on: boolean) => void = () => {};
  /** Where the eyes are, in the bench's own space. Touch panels are placed from here. */
  eye = new THREE.Vector3(0, TABLE_Y + 0.46, 0.6);
  /** What stands in the middle of the room. */
  setting: Setting = 'bench';
  /** For tests: a fixed time step, and drawing switched off while nobody is looking. */
  test = { dt: 0, draw: true };
  /** How much of the flat screen is covered by panels, in pixels. */
  cover = { top: 0, bottom: 0, left: 0, right: 0 };
  /** Between the two eyes, read afresh every frame. */
  private gaze = { at: new THREE.Vector3(0, 1.6, 0), turn: new THREE.Quaternion() };
  private needPlace = false;
  private last = 0;
  private time = 0;
  private glide: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private host: HTMLElement;
  private sun: THREE.DirectionalLight;
  private slow = { frames: 0, time: 0, step: 0 };
  private view: View = { at: [0, TABLE_Y + 0.15, 0.03], from: [0, 0.5, 1], w: 1.2, h: 0.66 };

  constructor(host: HTMLElement, pic: Pictures, chalk: THREE.Texture) {
    this.host = host;
    this.pic = pic;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.CustomToneMapping;
    r.toneMappingExposure = 2.35;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    r.xr.setFramebufferScaleFactor(1.2);
    r.domElement.setAttribute('aria-label', 'The practical bench in 3D');
    host.append(r.domElement);
    r.domElement.style.touchAction = 'none';

    this.scene.background = new THREE.Color('#cfe0e4');
    this.lab = buildLab(pic, chalk);
    this.room = this.lab.room;
    this.bench.add(this.lab.bench);
    this.scene.add(this.bench, this.room);
    this.sun = this.lights();
    this.reflections();

    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.1, minDistance: 0.12, maxDistance: 3.6, maxPolarAngle: 1.62, enablePan: true });
    this.controls.addEventListener('start', () => (this.glide = null));

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    r.setAnimationLoop((t, frame) => this.tick(t, frame ?? null));
  }

  /** Changes what stands in the middle of the room, and the lights that go with it. */
  arrange(setting: Setting) {
    this.setting = setting;
    furnish(setting);
    this.lab.use(setting);
    const big = setting === 'slides';
    const { sun } = this;
    if (big) sun.position.set(-2.3, 3.2, 0.6);
    else sun.position.set(-1.1, TABLE_Y + 1.5, 0.95);
    sun.target.position.set(0, big ? 0.7 : TABLE_Y, big ? -1.2 : 0);
    Object.assign(sun.shadow.camera, big ? { left: -1.7, right: 1.7, top: 1.5, bottom: -1.5, near: 0.6, far: 6 } : { left: -0.72, right: 0.72, top: 0.55, bottom: -0.45, near: 0.6, far: 3 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = big ? -0.0009 : -0.0006;
    sun.shadow.normalBias = big ? 0.006 : 0.0012;
    this.controls.maxDistance = big ? 6 : 3.6;
    this.bench.position.y = big || !this.inVR ? 0 : this.bench.position.y;
    if (this.inVR) this.needPlace = true;
  }

  get inVR() {
    return this.renderer.xr.isPresenting;
  }
  get moving() {
    return !!this.glide;
  }

  /** The room is lit by a picture. These lights are for the apparatus: daylight from the windows, with one soft shadow. */
  private lights() {
    const sun = new THREE.DirectionalLight('#ffedd0', 2.1);
    sun.position.set(-1.1, TABLE_Y + 1.5, 0.95);
    sun.target.position.set(0, TABLE_Y, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const c = sun.shadow.camera;
    Object.assign(c, { left: -0.72, right: 0.72, top: 0.55, bottom: -0.45, near: 0.6, far: 3 });
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.0012;
    this.bench.add(sun, sun.target);
    return sun;
  }

  /** Polished brass and varnish show the real room, photographed once from the middle of the bench. */
  private reflections() {
    const p = new THREE.PMREMGenerator(this.renderer);
    const own = this.lab.bench;
    own.visible = false;
    const env = p.fromScene(this.scene, 0.015, 0.1, 30, { size: 128, position: new THREE.Vector3(0, TABLE_Y + 0.35, 0.1) });
    own.visible = true;
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 1;
    p.dispose();
  }

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    if (this.inVR) return;
    this.renderer.setSize(w, h);
    this.frame();
    if (this.controls) this.look(this.view, true);
  }

  /** Centres the picture in the part of the screen that no panel covers. */
  private frame() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    const { top, bottom, left, right } = this.cover;
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h);
    this.camera.updateProjectionMatrix();
  }

  covered(c: Partial<Stage['cover']>, jump = false) {
    const next = { ...this.cover, ...c };
    if (Object.entries(next).every(([k, v]) => Math.abs(this.cover[k as 'top'] - v) < 2)) return;
    // Never move the picture under a finger that is holding something.
    if (!this.controls.enabled) return;
    this.cover = next;
    this.frame();
    this.look(this.view, jump);
  }

  /** Moves the flat-screen camera so that a given part of the bench fills the free part of the screen. */
  look(v: View, jump = false) {
    this.view = v;
    const W = this.host.clientWidth || 1;
    const H = this.host.clientHeight || 1;
    const { top, bottom, left, right } = this.cover;
    // Five slides side by side need a wider lens on a tall screen, or the camera would have to leave the room.
    const fov = this.setting === 'slides' ? THREE.MathUtils.clamp((2 * Math.atan(0.27 / (W / H)) * 180) / Math.PI, 42, 64) : 42;
    if (fov !== this.camera.fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const tan = Math.tan((fov * Math.PI) / 360);
    const fw = Math.max(0.3, (W - left - right) / W);
    const fh = Math.max(0.25, (H - top - bottom) / H);
    const dist = Math.max(v.h / 2 / tan / fh, v.w / 2 / tan / this.camera.aspect / fw);
    const look = new THREE.Vector3(...v.at);
    // On a tall screen, look from higher up, so that the bench fills it instead of the floor.
    const tall = v.w > 0.6 ? THREE.MathUtils.clamp(1 - (this.camera.aspect * fw) / fh, 0, 0.7) : 0;
    const from = new THREE.Vector3(v.from[0], v.from[1] + tall * (v.tall ?? 0.75), v.from[2]);
    from.normalize();
    // Keep under the ceiling: from a lower place the distance stays the same.
    const most = (ROOM.y - 0.31 - look.y) / dist;
    if (from.y > most) from.set(from.x, 0, from.z).setLength(Math.sqrt(1 - most * most)).setY(most);
    const pos = look.clone().addScaledVector(from, dist);
    pos.z = Math.min(pos.z, ROOM.zFront - 0.31);
    if (jump) {
      this.glide = null;
      this.camera.position.copy(pos);
      this.controls.target.copy(look);
      this.controls.update();
    } else this.glide = { pos, look };
  }

  // ---- headset ----

  async canEnterVR() {
    try {
      return !!(await navigator.xr?.isSessionSupported('immersive-vr'));
    } catch {
      return false;
    }
  }

  async enterVR() {
    const session = await navigator.xr!.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
    });
    session.addEventListener('end', () => {
      this.bench.position.set(0, 0, 0);
      this.room.position.set(0, 0, 0);
      this.bench.rotation.y = this.room.rotation.y = 0;
      this.scene.environmentRotation.y = 0;
      this.onSession(false);
      this.resize();
    });
    await this.renderer.xr.setSession(session);
    this.renderer.xr.setFoveation(0.4);
    // Holding the Meta button to face forward also brings the bench along.
    this.renderer.xr.getReferenceSpace()?.addEventListener('reset', () => this.recentre());
    this.needPlace = true;
    this.onSession(true);
  }

  /** The student's head, in the world. Returns the position. */
  head(at: THREE.Vector3, turn?: THREE.Quaternion) {
    turn?.copy(this.inVR ? this.gaze.turn : this.camera.quaternion);
    return at.copy(this.inVR ? this.gaze.at : this.camera.position);
  }
  /** Walks by this much, measured in the room: everything else moves the other way. */
  shift(dx: number, dz: number) {
    const d = new THREE.Vector3(dx, 0, dz).applyAxisAngle(UP, this.room.rotation.y);
    for (const g of [this.room, this.bench]) {
      g.position.sub(d);
      g.updateMatrixWorld(true);
    }
  }
  /** Turns to the right by this angle, on the spot. */
  turn(angle: number) {
    const h = this.head(new THREE.Vector3());
    for (const g of [this.room, this.bench]) {
      const y = g.position.y;
      g.position.sub(h).applyAxisAngle(UP, angle).add(h).setY(y);
      g.rotation.y += angle;
      g.updateMatrixWorld(true);
    }
    this.scene.environmentRotation.y = this.room.rotation.y;
  }

  /** Brings the bench in front of the student, at a height that suits them, seated or standing. */
  recentre() {
    this.needPlace = true;
  }

  private placeBench(frame: XRFrame) {
    const space = this.renderer.xr.getReferenceSpace();
    const pose = space && frame.getViewerPose(space);
    if (!pose) return;
    const { position: p, orientation: o } = pose.transform;
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(o.x, o.y, o.z, o.w));
    const yaw = Math.atan2(-ahead.x, -ahead.z);
    const slides = this.setting === 'slides';
    const top = slides ? TABLE_Y : THREE.MathUtils.clamp(p.y - 0.46, 0.6, 1.08);
    this.bench.rotation.y = this.room.rotation.y = this.scene.environmentRotation.y = yaw;
    this.bench.position.set(p.x - Math.sin(yaw) * 0.6, top - TABLE_Y, p.z - Math.cos(yaw) * 0.6);
    this.room.position.set(this.bench.position.x, 0, this.bench.position.z);
    this.eye.set(0, slides ? THREE.MathUtils.clamp(p.y, 0.9, 1.9) : TABLE_Y + THREE.MathUtils.clamp(p.y - top, 0.34, 0.6), 0.6);
    this.needPlace = false;
  }

  /** A steady picture matters more than fine detail in a headset, so if it falls behind, leave something out. */
  private keepSteady(real: number) {
    const s = this.slow;
    if (!this.inVR || this.test.dt || real > 0.25) return void Object.assign(s, { frames: 0, time: 0 });
    s.frames++;
    s.time += real;
    if (s.frames < 150) return;
    const rate = s.frames / s.time;
    Object.assign(s, { frames: 0, time: 0 });
    if (rate > 66 || s.step > 2) return;
    s.step++;
    if (s.step === 1) this.renderer.xr.setFoveation(1);
    else if (s.step === 2) for (const o of this.lab.extras) o.visible = false;
    else this.sun.shadow.autoUpdate = false;
  }

  private tick(t: number, frame: XRFrame | null) {
    const real = Math.max(0, (t - this.last) / 1000);
    this.keepSteady(real);
    if (this.slow.step > 2) this.sun.shadow.needsUpdate = Math.round(this.time * 72) % 3 === 0;
    const dt = this.test.dt || Math.min(0.05, real);
    this.last = t;
    this.time += dt;
    if (this.inVR) {
      const space = this.renderer.xr.getReferenceSpace();
      const pose = space && frame?.getViewerPose(space)?.transform;
      if (pose) {
        this.gaze.at.set(pose.position.x, pose.position.y, pose.position.z);
        this.gaze.turn.set(pose.orientation.x, pose.orientation.y, pose.orientation.z, pose.orientation.w);
      }
      if (this.needPlace && frame) this.placeBench(frame);
    } else {
      if (this.glide) {
        const k = 1 - Math.exp(-dt * 6);
        this.camera.position.lerp(this.glide.pos, k);
        this.controls.target.lerp(this.glide.look, k);
        if (this.camera.position.distanceTo(this.glide.pos) < 0.003) this.glide = null;
      }
      this.controls.update();
      // Stay inside the room.
      const c = this.camera.position;
      c.set(THREE.MathUtils.clamp(c.x, -ROOM.x + 0.3, ROOM.x - 0.3), THREE.MathUtils.clamp(c.y, 0.3, ROOM.y - 0.3), THREE.MathUtils.clamp(c.z, ROOM.zBack + 0.8, ROOM.zFront - 0.3));
    }
    this.lab.fan.visible = this.inVR || this.setting === 'bench';
    this.lab.tick(this.time);
    this.scene.updateMatrixWorld();
    this.onFrame(dt, frame);
    if (this.test.draw) this.renderer.render(this.scene, this.camera);
  }
}
