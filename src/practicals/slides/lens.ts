// The Friction Lens. Held up in front of a slide, it shows its surface as if it were magnified thousands of times:
// hills and valleys, and on the second look the ball's own bumps riding over them and catching.
import * as THREE from 'three';
import type { Grabbable, Interactor } from '../../base/input.ts';
import type { Pictures } from '../../base/pictures.ts';
import { canvas, texture } from '../../base/textures.ts';
import { C, Pen } from '../../base/ui/theme.ts';
import { ICE, SURFACES } from './content.ts';
import { ease, glowing, merge, mesh, put, std } from './shapes.ts';

/** How each surface looks up close: height of the hills, how jagged, and its colour. */
const CLOSE: Record<string, [number, number, string]> = {
  marble: [0.045, 0, '#d9d9d4'],
  wood: [0.1, 0.15, '#c99a5e'],
  rubber: [0.14, 0.1, '#54807a'],
  coir: [0.21, 0.45, '#9a6a34'],
  gravel: [0.34, 1, '#8d8175'],
  ice: [0.02, 0, '#bfe6f5'],
};
const R = 0.078;
const HOME = new THREE.Vector3(0.46, 1.0, 0.12);

export class Lens {
  group = new THREE.Group();
  stand = new THREE.Group();
  thing: Grabbable;
  /** The slide seen through it, or -1. */
  target = -1;
  held: Interactor | null = null;
  /** Show the ball's bumps too. */
  both = false;
  /** Larger on a flat screen, where nobody can bring it to their eye. */
  size = 1;
  private glass: THREE.ShaderMaterial;
  private ring: THREE.Mesh;
  private tag: THREE.Mesh;
  private tags: THREE.Texture;
  private shown = 0;
  private lit = false;
  private t = 0;
  private at = HOME.clone();

  constructor(parent: THREE.Object3D, pic: Pictures) {
    parent.add(this.group, this.stand);
    const brass = std({ color: '#d9a441', metalness: 1, roughness: 0.24 });
    const wood = std({ map: pic.walnut, color: '#c9a78d', roughness: 0.4 });
    mesh(merge(new THREE.TorusGeometry(R + 0.005, 0.0075, 16, 64), put(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 20), 0, -R - 0.022, 0), put(new THREE.SphereGeometry(0.0125, 20, 14), 0, -R - 0.15, 0)), brass, this.group);
    mesh(new THREE.LatheGeometry([[0.008, 0], [0.0125, 0.015], [0.011, 0.06], [0.014, 0.1], [0.009, 0.115]].map(([x, y]) => new THREE.Vector2(x, y)), 28).translate(0, -R - 0.15, 0), wood, this.group);

    this.glass = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: 0 }, amp: { value: 0 }, jag: { value: 0 }, on: { value: 0 }, both: { value: 0 }, roll: { value: 0 }, low: { value: new THREE.Color() }, top: { value: new THREE.Color('#f4ead2') } },
      vertexShader: `uniform float t, amp, jag, both, roll; varying vec2 p; varying float rise;
        ${NOISE}
        void main(){ p = position.xy / ${R.toFixed(4)}; float c = -1.0;
          for (int i = 0; i < 40; i++) { float x = -1.0 + float(i) / 19.5; c = max(c, hills(x) - under(x)); }
          rise = c; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float t, amp, jag, on, both, roll; uniform vec3 low, top; varying vec2 p; varying float rise;
        ${NOISE}
        void main(){ float d = length(p); vec3 air = mix(vec3(0.80, 0.90, 0.88), vec3(0.93, 0.97, 0.94), p.y * 0.5 + 0.5);
          float h = hills(p.x); vec3 c = air; float e = 0.012;
          float deep = clamp((h - p.y) * 1.6, 0.0, 1.0);
          float grain = 0.94 + 0.12 * fract(sin(dot(floor(p * vec2(38.0, 52.0)) , vec2(12.9, 78.2))) * 43758.5);
          vec3 ground = low * (1.06 - 0.5 * deep) * grain;
          c = mix(c, ground, smoothstep(-e, e, h - p.y));
          c = mix(c, low * 0.42, (1.0 - smoothstep(0.0, 0.03, abs(h - p.y))) * 0.9);
          if (both > 0.01) { float u = under(p.x) + rise + (1.0 - both) * 1.4; vec3 ball = top * (0.92 + 0.14 * clamp((p.y - u), 0.0, 1.0));
            c = mix(c, ball, smoothstep(-e, e, p.y - u)); c = mix(c, vec3(0.42, 0.36, 0.26), (1.0 - smoothstep(0.0, 0.026, abs(u - p.y))) * 0.9);
            float gap = u - h; float touch = (1.0 - smoothstep(0.0, 0.07, gap)) * (1.0 - smoothstep(0.0, 0.2, abs(p.y - h)));
            c = mix(c, vec3(1.0, 0.42, 0.28), touch * both * 0.95); }
          c *= 1.0 - 0.32 * smoothstep(0.78, 1.0, d);
          c += 0.16 * smoothstep(0.24, 0.0, length(p - vec2(-0.42, 0.56)));
          float clear = 0.13 + 0.16 * smoothstep(0.6, 1.0, d);
          gl_FragColor = vec4(mix(vec3(0.85, 0.96, 0.95), c, on), mix(clear, 1.0, on)); }`,
    });
    const pane = new THREE.Mesh(new THREE.CircleGeometry(R, 56), this.glass);
    pane.renderOrder = 7;
    this.group.add(pane);

    // The name of what is being looked at.
    const names = [...SURFACES, ICE].map((s) => s.name);
    const [c, g] = canvas(512, 96 * names.length);
    const p = new Pen(g, 1);
    names.forEach((n, i) => {
      p.box(4, i * 96 + 6, 504, 84, 30, C.ink, C.edge, 3);
      p.text(n, 256, i * 96 + 64, 46, { align: 'center', weight: 650 });
    });
    this.tags = texture(c);
    this.tags.repeat.y = 1 / names.length;
    this.tag = new THREE.Mesh(new THREE.PlaneGeometry(0.128, 0.024), new THREE.MeshBasicMaterial({ map: this.tags, transparent: true, toneMapped: false, depthWrite: false }));
    this.tag.position.set(0, R + 0.03, 0.002);
    this.tag.renderOrder = 8;
    this.group.add(this.tag);

    const halo = glowing(C.marigold, 0);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(R + 0.018, R + 0.027, 64), halo);
    this.ring.renderOrder = 6;
    this.group.add(this.ring);

    // A slim brass stand within arm's reach.
    mesh(
      merge(
        put(new THREE.CylinderGeometry(0.006, 0.006, 0.8, 14), 0, 0.4, 0),
        put(new THREE.LatheGeometry([[0, 0.024], [0.03, 0.02], [0.1, 0.008], [0.11, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 36), 0, 0, 0),
        put(new THREE.TorusGeometry(0.016, 0.004, 10, 28).rotateX(Math.PI / 2), 0, 0.806, 0),
      ),
      brass,
      this.stand,
    );
    this.stand.position.set(HOME.x, 0, HOME.z - 0.012);

    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.07).translate(0, -0.05, 0), new THREE.MeshBasicMaterial());
    hit.visible = false;
    this.group.add(hit);
    this.thing = {
      name: 'lens',
      hit,
      ready: () => this.shown > 0.5,
      glow: (on) => (this.lit = on),
      grab: (i) => {
        this.held = i;
        // Taken by hand, the handle stays in the hand. From further away the glass follows the finger or the beam.
        const at = this.group.getWorldPosition(new THREE.Vector3());
        i.offset.copy(at).sub(i.point);
        if (i.kind === 'pointer') i.offset.y += 0.05;
      },
      move: (i) => {
        if (i.kind === 'pointer') i.point.copy(i.ray.origin).addScaledVector(i.ray.direction, i.reach);
        // Held by a beam, it floats at a comfortable distance instead of staying on its stand.
        if (i.reach && i.kind !== 'pointer') i.reach += (0.45 - i.reach) * 0.1;
        // Wherever it was taken, the handle settles into the hand, so that fingers never cover the glass.
        if (!i.reach && i.kind !== 'pointer') i.offset.lerp(new THREE.Vector3(0, R + 0.09, 0).applyQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion())), 0.12);
        this.at.copy(this.group.parent!.worldToLocal(i.point.clone().add(i.offset)));
      },
      release: () => (this.held = null),
    };
  }

  /** eye: the student's eyes, in the same space as the slides. find: which slide a ray from the eye meets. */
  update(dt: number, on: boolean, eye: THREE.Vector3, find: (from: THREE.Vector3, through: THREE.Vector3) => number, hint: boolean) {
    this.t += dt;
    this.shown += ((on ? 1 : 0) - this.shown) * (1 - Math.exp(-dt / 0.16));
    const seen = this.shown > 0.02;
    this.group.visible = this.stand.visible = seen;
    if (!seen) return void (this.target = -1);
    const g = this.group;
    if (!this.held) this.at.copy(HOME);
    g.position.lerp(this.at, this.held ? 1 - Math.exp(-dt / 0.03) : 1 - Math.exp(-dt / 0.14));
    const d = eye.clone().sub(g.position);
    g.rotation.set(-Math.atan2(d.y, Math.hypot(d.x, d.z)), Math.atan2(d.x, d.z), 0, 'YXZ');
    g.scale.setScalar(this.size * (0.6 + 0.4 * ease(this.shown)) * (this.lit || this.held ? 1.04 : 1));
    this.target = this.held ? find(eye, g.position) : -1;
    const u = this.glass.uniforms;
    u.t.value = this.t;
    u.roll.value += dt * 0.16 * u.both.value;
    const to = (k: string, v: number, s = 0.09) => (u[k].value += (v - u[k].value) * (1 - Math.exp(-dt / s)));
    to('on', this.target >= 0 ? 1 : 0, 0.07);
    to('both', this.both ? 1 : 0, 0.3);
    if (this.target >= 0) {
      const list = [...SURFACES, ICE];
      const [amp, jag, color] = CLOSE[list[this.target].id];
      to('amp', amp);
      to('jag', jag);
      (u.low.value as THREE.Color).lerp(new THREE.Color(color), 1 - Math.exp(-dt / 0.06));
      this.tags.offset.y = 1 - (this.target + 1) / list.length;
    }
    (this.tag.material as THREE.MeshBasicMaterial).opacity = u.on.value as number;
    const h = this.ring.material as THREE.MeshBasicMaterial;
    h.opacity += ((hint && !this.held ? 0.55 + 0.45 * Math.sin(this.t * 3.4) : 0) - h.opacity) * (1 - Math.exp(-dt / 0.1));
  }
}

// The same hills in both halves of the shader. hills: the slide. under: the underside of the ball, which is curved and has bumps of its own.
const NOISE = `
  float tri(float x){ return abs(fract(x) - 0.5) * 4.0 - 1.0; }
  float wave(float x){ return 0.55 * sin(x * 5.1) + 0.3 * sin(x * 9.7 + 1.3) + 0.15 * sin(x * 17.3 + 0.4); }
  float peaks(float x){ return 0.5 * tri(x * 1.23 + 0.1) + 0.32 * tri(x * 2.71 + 0.37) + 0.18 * tri(x * 5.3 + 0.2); }
  float hills(float x){ float q = x + roll; return -0.22 + amp * mix(wave(q * mix(1.9, 1.2, clamp(amp * 5.0, 0.0, 1.0))), peaks(q), jag); }
  float under(float x){ return 0.16 * x * x + 0.075 * (sin(x * 11.0 - t * 0.9) + 0.6 * tri(x * 2.9 - t * 0.28)); }
`;
