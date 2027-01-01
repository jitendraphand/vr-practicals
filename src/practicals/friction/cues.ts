// Silent guidance on the bench: a ring under the thing to touch, dots that travel to where it goes, a ghost of it
// waiting there, arrows beside the handle, and the right-angled triangle that appears when the block slips.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvas, texture } from '../../base/textures.ts';
import { C, Pen } from '../../base/ui/theme.ts';
import { BLOCK, HINGE, PLANE, SCALE_X, SCALE_Z } from './apparatus.ts';

const glowing = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false, depthWrite: false });
const DOTS = 11;

export class Cues {
  group = new THREE.Group();
  private t = 0;
  private ring: THREE.Mesh;
  private ghosts: Record<string, THREE.Group> = {};
  private dots: THREE.InstancedMesh;
  private arrows = new THREE.Group();
  private arrow: THREE.Mesh[] = [];
  private fade = { ring: 0, ghost: 0, dots: 0, arrows: 0, tri: 0 };
  private tri = new THREE.Group();
  private lines: Record<'b' | 'h' | 's', THREE.Mesh>;
  private tags: Record<'b' | 'h', THREE.Mesh>;
  private puff: THREE.Points;
  private puffT = 9;
  private m = new THREE.Matrix4();

  constructor(parent: THREE.Group, plane: THREE.Group) {
    parent.add(this.group);
    const halo = canvas(128, 128);
    const g = halo[1].createRadialGradient(64, 64, 30, 64, 64, 63);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.62, 'rgba(255,255,255,.16)');
    g.addColorStop(0.8, 'rgba(255,255,255,1)');
    g.addColorStop(0.86, 'rgba(255,255,255,.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    halo[1].fillStyle = g;
    halo[1].fillRect(0, 0, 128, 128);
    const ringMat = glowing(C.marigold);
    ringMat.map = texture(halo[0]);
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ringMat);
    this.ring.renderOrder = 3;
    this.group.add(this.ring);

    // Ghosts show exactly where a thing will rest.
    const ghost = (name: string, geo: THREE.BufferGeometry, to: THREE.Object3D) => {
      const o = new THREE.Group();
      const body = new THREE.Mesh(geo, glowing(C.marigold, 0.22));
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 40), new THREE.LineBasicMaterial({ color: C.marigold, transparent: true, toneMapped: false }));
      body.renderOrder = edge.renderOrder = 3;
      o.add(body, edge);
      o.visible = false;
      to.add(o);
      this.ghosts[name] = o;
    };
    ghost('block', new THREE.BoxGeometry(BLOCK.l, BLOCK.h, BLOCK.w).translate(0, BLOCK.h / 2, 0), plane);
    ghost('weight', new THREE.CylinderGeometry(0.02, 0.02, 0.016, 32).translate(0, 0.008, 0), this.group);
    ghost('sandpaper', new THREE.BoxGeometry(0.54, 0.004, 0.12).translate(0, 0.002, 0), plane);

    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0034, 10, 8), glowing(C.marigold), DOTS);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 3;
    this.group.add(this.dots);

    const v = new THREE.Shape();
    v.moveTo(-0.02, -0.009).lineTo(0, 0.009).lineTo(0.02, -0.009).lineTo(0.02, -0.0025).lineTo(0, 0.0155).lineTo(-0.02, -0.0025);
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Mesh(new THREE.ShapeGeometry(v), glowing(C.marigold));
      a.material.side = THREE.DoubleSide;
      a.renderOrder = 3;
      this.arrow.push(a);
      this.arrows.add(a);
    }
    this.group.add(this.arrows);

    // b, h and the slope, drawn as light.
    const bar = (color: string) => {
      const x = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 1, 0.2).translate(0.5, 0, 0), glowing(color));
      x.renderOrder = 4;
      this.tri.add(x);
      return x;
    };
    this.lines = { b: bar(C.white), h: bar(C.marigold), s: bar(C.white) };
    const tag = (t: string, color: string) => {
      const [c, q] = canvas(96, 96);
      const p = new Pen(q, 1);
      p.disc(48, 48, 44, C.ink, color, 5);
      p.text(t, 48, 66, 56, { align: 'center', weight: 700, color });
      const x = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.036), new THREE.MeshBasicMaterial({ map: texture(c), transparent: true, toneMapped: false, depthWrite: false }));
      x.renderOrder = 5;
      this.tri.add(x);
      return x;
    };
    this.tags = { b: tag('b', C.white), h: tag('h', C.marigold) };
    this.group.add(this.tri);

    const pg = new THREE.BufferGeometry();
    const n = 26;
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) seed[i] = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
    pg.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    this.puff = new THREE.Points(
      pg,
      new THREE.ShaderMaterial({
        uniforms: { t: { value: 9 } },
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float t; varying float a; void main(){ vec3 s = position; vec3 p = vec3((s.x - 0.5) * 0.11, 0.002, (s.y - 0.5) * 0.07);
          p += vec3((s.x - 0.35) * 0.09, 0.018 + 0.05 * s.z, (s.y - 0.5) * 0.09) * (1.0 - exp(-t * 3.0)); a = (1.0 - smoothstep(0.2, 0.9, t)) * 0.5;
          vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (5.0 + 9.0 * t) / max(0.15, -v.z) * (0.6 + s.z); gl_Position = projectionMatrix * v; }`,
        fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.93, 0.82, 0.66, smoothstep(0.5, 0.05, d) * a * 0.55); }',
      }),
    );
    this.puff.frustumCulled = false;
    this.puff.visible = false;
    plane.add(this.puff);
  }

  /** The instant the block lets go. */
  slip(s: number) {
    this.puff.position.set(s, 0, 0);
    this.puffT = 0;
  }

  /**
   * from: where the glowing ring goes. size: its width. ghost: which ghost, and where in its own space.
   * to: where the dots lead, in the bench's space. ready: letting go now puts the thing in place.
   */
  update(
    dt: number,
    o: {
      from?: THREE.Vector3;
      size?: number;
      ghost?: string;
      at?: THREE.Vector3;
      to?: THREE.Vector3;
      ready?: boolean;
      handle?: { at: THREE.Vector3; way: 'up' | 'down' | 'slow' };
      triangle?: number;
      face: number;
    },
  ) {
    this.t += dt;
    const ease = (k: keyof Cues['fade'], on: boolean, s = 0.14) => (this.fade[k] += ((on ? 1 : 0) - this.fade[k]) * (1 - Math.exp(-dt / s)));
    const tint = o.ready ? C.mint : C.marigold;
    const beat = 0.5 + 0.5 * Math.sin(this.t * 3.4);

    const r = ease('ring', !!o.from);
    this.ring.visible = r > 0.01;
    if (o.from) this.ring.position.copy(o.from);
    if (o.size) this.ring.scale.setScalar(o.size * (1 + 0.07 * beat));
    (this.ring.material as THREE.MeshBasicMaterial).opacity = r * (0.6 + 0.4 * beat);

    const gh = ease('ghost', !!o.ghost);
    for (const [name, g] of Object.entries(this.ghosts)) {
      g.visible = name === o.ghost && gh > 0.01;
      if (!g.visible) continue;
      if (o.at) g.position.copy(o.at);
      const [body, edge] = g.children as [THREE.Mesh, THREE.LineSegments];
      const bm = body.material as THREE.MeshBasicMaterial;
      bm.color.set(tint);
      bm.opacity = gh * (o.ready ? 0.42 : 0.14 + 0.14 * beat);
      const em = edge.material as THREE.LineBasicMaterial;
      em.color.set(tint);
      em.opacity = gh;
    }

    const d = ease('dots', !!o.to && !!o.from);
    this.dots.visible = d > 0.01;
    if (o.to && o.from) {
      const lift = 0.05 + o.from.distanceTo(o.to) * 0.35;
      for (let i = 0; i < DOTS; i++) {
        const k = (i + ((this.t * 1.4) % 1)) / DOTS;
        const p = o.from.clone().lerp(o.to, k);
        p.y += Math.sin(k * Math.PI) * lift;
        const size = Math.sin(k * Math.PI) ** 0.5 * d * (0.55 + 0.6 * k);
        this.dots.setMatrixAt(i, this.m.makeScale(size, size, size).setPosition(p));
      }
      this.dots.instanceMatrix.needsUpdate = true;
    }

    const a = ease('arrows', !!o.handle);
    this.arrows.visible = a > 0.01;
    if (o.handle) {
      const { at, way } = o.handle;
      this.arrows.position.copy(at);
      this.arrows.rotation.set(0, o.face, way === 'down' ? Math.PI : 0);
      this.arrow.forEach((x, i) => {
        const k = ((this.t * (way === 'slow' ? 0.45 : 0.8) + i / 3) % 1 + 1) % 1;
        x.position.y = 0.035 + k * 0.06;
        x.material = x.material as THREE.MeshBasicMaterial;
        (x.material as THREE.MeshBasicMaterial).color.set(way === 'slow' ? C.coral : C.marigold);
        (x.material as THREE.MeshBasicMaterial).opacity = a * Math.sin(k * Math.PI);
      });
    }

    // The triangle draws itself: along b, up h, and back down the slope.
    const on = o.triangle !== undefined;
    const tr = ease('tri', on, on ? 0.5 : 0.1);
    this.tri.visible = tr > 0.02;
    if (on) {
      const h = o.triangle!;
      const w = 0.0026;
      const z = SCALE_Z + 0.008;
      const part = (a: number, b: number) => THREE.MathUtils.smoothstep(tr, a, b);
      const { b, h: up, s } = this.lines;
      b.position.set(HINGE.x, HINGE.y, z);
      b.scale.set(0.5268 * part(0, 0.45) + 1e-4, w, w);
      up.position.set(SCALE_X + 0.0268, HINGE.y, z);
      up.rotation.z = Math.PI / 2;
      up.scale.set(h * 1.0536 * part(0.4, 0.75) + 1e-4, w * 1.5, w);
      s.position.set(SCALE_X + 0.0268, HINGE.y + h * 1.0536, z);
      s.rotation.z = Math.PI + Math.atan2(h, 0.5);
      s.scale.set(Math.hypot(0.5, h) * 1.0536 * part(0.7, 1) + 1e-4, w, w);
      this.tags.b.position.set(HINGE.x + 0.34, HINGE.y - 0.0005, z + 0.004);
      this.tags.h.position.set(SCALE_X + 0.05, HINGE.y + h / 2, z + 0.004);
      for (const x of [this.tags.b, this.tags.h]) x.rotation.y = o.face;
    }
    for (const x of Object.values(this.lines)) (x.material as THREE.MeshBasicMaterial).opacity = on ? 0.95 : tr;
    (this.tags.b.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.smoothstep(tr, 0.3, 0.6);
    (this.tags.h.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.smoothstep(tr, 0.7, 0.95);

    this.puffT += dt;
    this.puff.visible = this.puffT < 1;
    (this.puff.material as THREE.ShaderMaterial).uniforms.t.value = this.puffT;
  }
}

export { PLANE };
