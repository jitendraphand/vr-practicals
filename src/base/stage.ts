// Renderer, room, flat-screen camera and the headset session. Shared by every practical.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { woodTexture, boardTexture } from './textures.ts';

export const TABLE_Y = 0.76;

export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.02, 30);
  controls: OrbitControls;
  /** Everything on and around the bench. In the headset it is moved to suit the student. */
  bench = new THREE.Group();
  room = new THREE.Group();
  onFrame: (dt: number, frame: XRFrame | null) => void = () => {};
  onSession: (on: boolean) => void = () => {};
  /** For tests: a fixed time step, and drawing switched off while nobody is looking. */
  test = { dt: 0, draw: true };
  private needPlace = false;
  private last = 0;
  private glide: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private host: HTMLElement;

  constructor(host: HTMLElement, board: { title: string; aim: string; lines: string[] }) {
    this.host = host;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    r.xr.setFramebufferScaleFactor(1.2);
    r.domElement.setAttribute('aria-label', 'The practical bench in 3D');
    host.append(r.domElement);
    r.domElement.style.touchAction = 'none';

    this.scene.background = new THREE.Color('#dfe5df');
    this.scene.add(this.bench, this.room);
    this.buildRoom(board);

    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.12, minDistance: 0.12, maxDistance: 3, maxPolarAngle: 1.62, enablePan: true });
    this.controls.addEventListener('start', () => (this.glide = null));

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.look('bench', true);
    r.setAnimationLoop((t, frame) => this.tick(t, frame ?? null));
  }

  get inVR() {
    return this.renderer.xr.isPresenting;
  }

  private buildRoom(board: { title: string; aim: string; lines: string[] }) {
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#b9ad97', 2.1));
    const sun = new THREE.DirectionalLight('#fff4e0', 1.9);
    sun.position.set(-1.5, 3, 2);
    this.scene.add(sun);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshLambertMaterial({ color: '#b8a58a' }));
    floor.rotation.x = -Math.PI / 2;
    const wall = new THREE.MeshLambertMaterial({ color: '#dfe5df' });
    const skirt = new THREE.MeshLambertMaterial({ color: '#5d7a6c' });
    for (const [x, z, ry] of [
      [0, -2.6, 0],
      [-3.4, 0, Math.PI / 2],
      [3.4, 0, -Math.PI / 2],
      [0, 3.4, Math.PI],
    ]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.2), wall);
      w.position.set(x, 1.6, z);
      w.rotation.y = ry;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.9), skirt);
      s.position.set(x, 0.45, z).add(new THREE.Vector3(0, 0, 0.01).applyEuler(w.rotation));
      s.rotation.y = ry;
      this.room.add(w, s);
    }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.3, 0.04), new THREE.MeshLambertMaterial({ color: '#8a5a33' }));
    frame.position.set(0, 2.05, -2.56);
    const slate = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.2), new THREE.MeshBasicMaterial({ map: boardTexture(board) }));
    slate.position.set(0, 2.05, -2.53);
    this.room.add(floor, frame, slate);

    const wood = new THREE.MeshLambertMaterial({ map: woodTexture('#a9713f', '#7d4c26', 3) });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.035, 0.76), wood);
    top.position.set(0, TABLE_Y - 0.0175, 0.04);
    top.name = 'table';
    const leg = new THREE.MeshLambertMaterial({ color: '#6b4525' });
    // The legs run below the floor, so the bench can be raised for a tall student without floating.
    for (const x of [-0.62, 0.62])
      for (const z of [-0.28, 0.36]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.4, 0.05), leg);
        l.position.set(x, TABLE_Y - 0.035 - 0.7, z);
        this.bench.add(l);
      }
    this.bench.add(top);
  }

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    if (this.inVR) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.controls) return;
    this.look('bench', true);
  }

  /** Flat-screen camera: 'bench' shows the whole apparatus, 'scale' goes up close to the ruler. */
  look(where: 'bench' | 'scale', jump = false, height = 0.2) {
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const fit = (w: number, h: number) => Math.max(h / 2 / tan, w / 2 / tan / this.camera.aspect);
    let look: THREE.Vector3, dir: THREE.Vector3, dist: number;
    if (where === 'bench') {
      look = new THREE.Vector3(0.0, TABLE_Y + 0.13, 0.06);
      dir = new THREE.Vector3(0, 0.55, 1).normalize();
      dist = fit(1.2, 0.62);
    } else {
      look = new THREE.Vector3(0.085, TABLE_Y + 0.09 + height, -0.06);
      dir = new THREE.Vector3(0, 0.12, 1).normalize();
      dist = fit(0.27, 0.2);
    }
    const pos = look.clone().addScaledVector(dir, dist);
    if (jump) {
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
      this.bench.rotation.y = this.room.rotation.y = 0;
      this.room.position.set(0, 0, 0);
      this.onSession(false);
      this.resize();
    });
    await this.renderer.xr.setSession(session);
    this.renderer.xr.setFoveation(0.5);
    this.needPlace = true;
    this.onSession(true);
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
    const top = THREE.MathUtils.clamp(p.y - 0.46, 0.6, 1.08);
    this.bench.rotation.y = this.room.rotation.y = yaw;
    this.bench.position.set(p.x - Math.sin(yaw) * 0.6, top - TABLE_Y, p.z - Math.cos(yaw) * 0.6);
    this.room.position.set(this.bench.position.x, 0, this.bench.position.z);
    this.needPlace = false;
  }

  private tick(t: number, frame: XRFrame | null) {
    const dt = this.test.dt || Math.min(0.05, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    if (this.inVR) {
      if (this.needPlace && frame) this.placeBench(frame);
    } else {
      if (this.glide) {
        const k = 1 - Math.exp(-dt * 7);
        this.camera.position.lerp(this.glide.pos, k);
        this.controls.target.lerp(this.glide.look, k);
        if (this.camera.position.distanceTo(this.glide.pos) < 0.003) this.glide = null;
      }
      this.controls.update();
    }
    this.scene.updateMatrixWorld();
    this.onFrame(dt, frame);
    if (this.test.draw) this.renderer.render(this.scene, this.camera);
  }
}
