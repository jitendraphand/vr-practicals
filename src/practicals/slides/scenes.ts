// The scenes that leave the slides behind for a moment: a streamlined train, a shoe on floor and on ice, a ball in deep
// space, and the things for the home mission. The viewer always stays still. Only the models move.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Pictures } from '../../base/pictures.ts';
import { sound } from '../../base/sound.ts';
import { canvas, texture } from '../../base/textures.ts';
import { C } from '../../base/ui/theme.ts';
import type { Scene } from './content.ts';
import { coir, ease, glowing, ice, loft, merge, mesh, plate, put, rnd, std, towel, Arrow } from './shapes.ts';
import { FRICTION } from './track.ts';

const AT = new THREE.Vector3(0, 0.78, -1.25);
const PUSH = '#6cb8ff';

interface Act {
  group: THREE.Group;
  /** How bright the room is meanwhile. */
  room: number;
  play(t: number, dt: number): void;
}

export class Scenes {
  group = new THREE.Group();
  private acts: Partial<Record<Scene, Act>> = {};
  private pic: Pictures;
  private stand: THREE.Group;
  private lamp = new THREE.DirectionalLight('#fff4e2', 2.4);
  private now: Scene = 'slides';

  constructor(parent: THREE.Object3D, pic: Pictures) {
    this.pic = pic;
    parent.add(this.group);
    this.stand = podium();
    this.group.add(this.stand);
    // A soft lamp from the student's side, as in a museum.
    this.lamp.position.set(1.4, 2.6, 1.6);
    this.lamp.target.position.copy(AT);
    this.group.add(this.lamp, this.lamp.target);
    this.group.visible = false;
  }

  /** Returns how bright the room should be. */
  show(scene: Scene): number {
    this.now = scene;
    this.group.visible = scene !== 'slides';
    if (scene === 'slides') return 1;
    this.acts[scene] ??= this.build(scene);
    for (const [name, a] of Object.entries(this.acts)) a.group.visible = name === scene;
    this.stand.visible = this.lamp.visible = scene !== 'space';
    return this.acts[scene]!.room;
  }
  update(t: number, dt: number) {
    if (this.now !== 'slides') this.acts[this.now]?.play(t, dt);
  }
  private build(scene: Scene): Act {
    const a = scene === 'train' ? train() : scene === 'shoe' ? shoe(this.pic) : scene === 'space' ? space() : mission(this.pic);
    this.group.add(a.group);
    return a;
  }
}

/** An oval table of dark lacquer with a brass edge. */
function podium() {
  const g = new THREE.Group();
  const dark = std({ color: '#12312f', roughness: 0.3, metalness: 0.1 });
  const brass = std({ color: '#d9a441', metalness: 1, roughness: 0.27 });
  const top = mesh(new THREE.CylinderGeometry(1, 1, 0.05, 96).scale(1.36, 1, 0.56), dark, g);
  const rim = mesh(new THREE.TorusGeometry(1, 0.009, 10, 128).rotateX(Math.PI / 2).scale(1.362, 1, 0.562), brass, g, false);
  const leg = mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.7, 48), dark, g);
  top.position.set(0, AT.y - 0.025, AT.z);
  rim.position.set(0, AT.y - 0.004, AT.z);
  leg.position.set(0, 0.35, AT.z);
  return g;
}

// ---- a high-speed train, with the air slipping past it ----

function train(): Act {
  const g = new THREE.Group();
  g.position.copy(AT);
  const L = 2.15;
  const H = 0.4;
  const body = (u: number) => {
    // A long pointed nose at the left that rises smoothly into the roof.
    const k = Math.min(1, u / 0.4);
    const rise = k ** 0.62 * (1.06 - 0.06 * k);
    return { w: 0.145 * Math.min(1, (0.1 + k * 1.16) ** 0.62), y0: 0.045 + 0.03 * (1 - k) ** 2, y1: 0.085 + (H - 0.085) * Math.min(1, rise) };
  };
  const [c, p] = canvas(2048, 512);
  const grad = p.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#dfe6e4');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(1, '#dfe6e4');
  p.fillStyle = grad;
  p.fillRect(0, 0, 2048, 512);
  // v goes from the underside (0) up the far side to the roof (0.5) and down the near side to the underside (1).
  for (const side of [0, 1]) {
    const y = (v: number) => 512 - 512 * (side ? 1 - v : v);
    const bar = (x0: number, x1: number, v0: number, v1: number, color: string, r = 0) => {
      p.fillStyle = color;
      p.beginPath();
      p.roundRect(x0, Math.min(y(v0), y(v1)), x1 - x0, Math.abs(y(v1) - y(v0)), r);
      p.fill();
    };
    bar(0, 2048, 0, 0.115, '#22423f');
    p.fillStyle = '#e2562f';
    p.beginPath();
    p.moveTo(40, y(0.17));
    p.quadraticCurveTo(460, y(0.15), 820, y(0.2));
    p.lineTo(2048, y(0.2));
    p.lineTo(2048, y(0.15));
    p.lineTo(820, y(0.15));
    p.quadraticCurveTo(460, y(0.12), 40, y(0.17));
    p.fill();
    for (let x = 900; x < 2000; x += 104) bar(x, x + 76, 0.245, 0.315, '#16302f', 12);
    bar(836, 840, 0.13, 0.36, '#b9c4c1');
  }
  // The driver's window, wrapped over the nose.
  p.fillStyle = '#122625';
  p.beginPath();
  p.ellipse(452, 256, 104, 96, 0, 0, 7);
  p.fill();
  for (const v of [-1, 1]) {
    p.fillStyle = '#fff3c4';
    p.beginPath();
    p.ellipse(132, 256 + v * 122, 42, 11, v * 0.1, 0, 7);
    p.fill();
  }
  const shell = mesh(loft(L, body, { n: 90, m: 48, square: 2.9 }), std({ map: texture(c), roughness: 0.16, envMapIntensity: 1.1 }), g);
  shell.position.y = 0.05;
  const end = mesh(put(new RoundedBoxGeometry(0.03, H - 0.06, 0.27, 3, 0.012), L / 2, H / 2 + 0.07, 0), std({ color: '#22423f', roughness: 0.5 }), g);
  end.castShadow = false;
  // Bogies, rails and sleepers. The sleepers slide back, so the train seems to run.
  mesh(merge(...[-0.45, 0.28, 0.85].flatMap((x) => [put(new THREE.BoxGeometry(0.3, 0.05, 0.2), x, 0.07, 0), ...[-0.08, 0.08].map((d) => put(new THREE.CylinderGeometry(0.036, 0.036, 0.23, 24).rotateX(Math.PI / 2), x + d, 0.056, 0))])), std({ color: '#2b3331', roughness: 0.5, metalness: 0.5 }), g);
  mesh(merge(...[-0.095, 0.095].map((z) => put(new THREE.BoxGeometry(2.5, 0.014, 0.014), 0, 0.017, z))), std({ color: '#c9ced0', metalness: 1, roughness: 0.3 }), g);
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.01, 0.3), std({ color: '#7d6a58', roughness: 0.9 }), 22);
  ties.receiveShadow = true;
  g.add(ties);

  // Streams of air: they meet the nose, part, and close again behind without being torn.
  const lines: THREE.BufferGeometry[] = [];
  const add = (y0: number, z0: number, phase: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const x = -1.62 + (i / 60) * 3.24;
      const at = (q: number) => {
        const u = (q + L / 2) / L;
        const b = body(Math.max(0, Math.min(1, u)));
        const on = ease((u + 0.16) / 0.3);
        return { half: b.w * on, top: 0.05 + b.y1 * on, mid: 0.05 + (b.y0 + b.y1) / 2 };
      };
      const b = at(x);
      const side = Math.sign(z0) || 0;
      // Lines over the roof are lifted by its height, and lines at the sides are pushed out by its width.
      const y = side ? y0 * (0.55 + 0.45 * ease((x + 1.2) / 0.7)) + 0.04 : Math.max(y0, b.top + 0.025 + (y0 - 0.28) * 0.55);
      const z = side ? side * Math.max(Math.abs(z0) * 0.5, b.half + 0.028 + Math.abs(z0) * 0.28) : z0;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.0036, 6);
    const n = t.getAttribute('position').count;
    t.setAttribute('ph', new THREE.BufferAttribute(new Float32Array(n).fill(phase), 1));
    lines.push(t);
  };
  for (let i = 0; i < 4; i++) for (const z of i % 2 ? [-0.06, 0.06] : [0]) add(0.29 + i * 0.06, z, rnd(i * 3 + z * 40, 2));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add(0.13 + i * 0.078, s * (i % 2 ? 0.2 : 0.08), rnd(i * 7 + s * 3, 3));
  const air = new THREE.Mesh(
    mergeLines(lines),
    new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: 'attribute float ph; varying float u; varying float q; void main(){ u = uv.x; q = ph; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float t; varying float u; varying float q; void main(){ float k = fract(u * 1.7 - t * 0.85 + q);
        float a = smoothstep(0.0, 0.5, k) * (1.0 - smoothstep(0.9, 1.0, k)); a = (0.14 + 0.86 * a) * smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.86, 1.0, u));
        gl_FragColor = vec4(mix(vec3(0.44, 0.78, 0.98), vec3(0.92, 0.99, 1.0), a), a * 0.9); }`,
    }),
  );
  air.renderOrder = 4;
  g.add(air);
  const m = new THREE.Matrix4();
  return {
    group: g,
    room: 0.15,
    play(t) {
      (air.material as THREE.ShaderMaterial).uniforms.t.value = t;
      for (let i = 0; i < 22; i++) {
        const x = (((i * 0.115 + t * 1.3) % 2.53) + 2.53) % 2.53 - 1.265;
        const k = Math.min(1, (1.265 - Math.abs(x)) * 9);
        ties.setMatrixAt(i, m.makeScale(1, 1, k).setPosition(x, 0.005, 0));
      }
      ties.instanceMatrix.needsUpdate = true;
      shell.position.y = 0.05 + Math.sin(t * 21) * 0.0008;
    },
  };
}
function mergeLines(list: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const ph: number[] = [];
  const idx: number[] = [];
  for (const g of list) {
    const at = pos.length / 3;
    pos.push(...(g.getAttribute('position').array as Float32Array));
    uv.push(...(g.getAttribute('uv').array as Float32Array));
    ph.push(...(g.getAttribute('ph').array as Float32Array));
    for (const i of g.index!.array) idx.push(at + i);
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 1));
  out.setIndex(idx);
  return out;
}

// ---- a shoe that grips the floor, and slips on ice ----

function shoe(pic: Pictures): Act {
  const g = new THREE.Group();
  g.position.copy(AT);
  const slab = (x: number, w: number, m: THREE.Material) => mesh(put(new RoundedBoxGeometry(w, 0.06, 0.62, 3, 0.008), x, 0.032, 0), m, g);
  const tile = pic.stone.clone();
  tile.repeat.set(0.62, 0.34);
  tile.offset.set(0.1, 0.1);
  slab(-0.58, 1.12, std({ map: tile, roughness: 0.75 }));
  const frozen = ice();
  frozen.rotation = Math.PI / 2;
  slab(0.58, 1.12, std({ map: frozen, color: '#9fd3e8', roughness: 0.05, envMapIntensity: 1.4, emissive: '#7fc4de', emissiveIntensity: 0.12 }));
  const TOP = 0.062;
  const floor = plate('Floor', C.white, 0.07);
  const cold = plate('Ice', '#bfe6f5', 0.07);
  floor.position.set(-0.2, 0.115, -0.29);
  cold.position.set(0.98, 0.115, -0.29);
  g.add(floor, cold);

  // The shoe stands with its toe at x = 0, so that it can rock on its toe. It points to the right.
  const LEN = 0.52;
  const foot = new THREE.Group();
  const upper = (u: number) => {
    const w = 0.07 + 0.03 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.72) - 0.05 * Math.max(0, u - 0.84) ** 1.2 * 3 - 0.035 * Math.max(0, 0.08 - u) * 10;
    const collar = 0.225 - 0.02 * Math.sin(Math.min(1, u / 0.36) * Math.PI);
    const slope = collar + (0.1 - collar) * ease((u - 0.34) / 0.46);
    return { w: Math.max(0.012, w), y0: 0.03, y1: Math.max(0.05, slope - 0.04 * Math.max(0, u - 0.86) * 7) };
  };
  const canvasShoe = (() => {
    const [c, p] = canvas(1024, 512);
    p.fillStyle = '#1f6a62';
    p.fillRect(0, 0, 1024, 512);
    p.fillStyle = '#f4ecd9';
    p.fillRect(880, 0, 144, 512);
    for (const s of [0, 1]) {
      const y = (v: number) => 512 * (s ? v : 1 - v);
      p.strokeStyle = '#f4ecd9';
      p.lineWidth = 20;
      p.lineCap = 'round';
      for (const x of [330, 390, 450]) {
        p.beginPath();
        p.moveTo(x, y(0.14));
        p.lineTo(x + 86, y(0.33));
        p.stroke();
      }
    }
    return texture(c);
  })();
  const up = mesh(loft(LEN, upper, { n: 60, m: 40, square: 2.3 }), std({ map: canvasShoe, roughness: 0.66 }), foot);
  up.position.x = -LEN / 2;
  const outline = new THREE.Shape();
  for (let i = 0; i <= 64; i++) {
    const u = i <= 32 ? i / 32 : 2 - i / 32;
    const w = (upper(u).w + 0.009) * (i <= 32 ? 1 : -1) * Math.min(1, Math.sqrt(Math.max(0, 1 - Math.abs(u * 2 - 1) ** 9)) + 0.02);
    if (i) outline.lineTo(u * (LEN + 0.016) - LEN - 0.008, w);
    else outline.moveTo(-LEN - 0.008, w);
  }
  mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.032, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 2, steps: 1 }).rotateX(-Math.PI / 2).translate(0, 0.004, 0), std({ color: '#f6f0e2', roughness: 0.7 }), foot);
  const laces: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const u = 0.4 + i * 0.075;
    laces.push(put(new THREE.CapsuleGeometry(0.0065, 0.075, 4, 10).rotateX(Math.PI / 2).rotateY(i % 2 ? 0.28 : -0.28), u * LEN - LEN, upper(u).y1 + 0.003, 0));
  }
  mesh(merge(...laces), std({ color: '#fbf6ea', roughness: 0.8 }), foot);
  // A sock and the end of a trouser leg, which leans forward with each push.
  const leg = new THREE.Group();
  leg.position.set(-LEN + 0.105, 0.17, 0);
  mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.14, 30).translate(0, 0.07, 0), std({ color: '#fbf6ea', roughness: 0.9 }), leg);
  mesh(new THREE.CylinderGeometry(0.098, 0.088, 0.36, 34, 1).translate(0.01, 0.29, 0), std({ color: '#2b3f5c', roughness: 0.9 }), leg);
  foot.add(leg);
  g.add(foot);

  const back = new Arrow(PUSH, 0.07);
  const ahead = new Arrow(FRICTION, 0.07);
  back.group.rotation.y = -Math.PI / 2;
  ahead.group.rotation.y = Math.PI / 2;
  g.add(back.group, ahead.group);
  const words = { push: plate('Shoe pushes back', PUSH, 0.062), grip: plate('Friction pushes forward', FRICTION, 0.062), slip: plate('Too little friction', FRICTION, 0.062) };
  for (const w of Object.values(words)) g.add(w);
  const hide = (m: THREE.Mesh, on: number) => {
    m.visible = on > 0.02;
    (m.material as THREE.MeshBasicMaterial).opacity = on;
  };
  let beat = -1;
  return {
    group: g,
    room: 0.15,
    play(t) {
      // Two steps across the floor, then tries to push off from the ice and slips. Then it starts again.
      const cycle = 15.5;
      const q = t % cycle;
      const onIce = q > 7.9;
      let toe = 0;
      let lift = 0;
      let bend = 0;
      let force = 0;
      let word = 0;
      if (!onIce) {
        // Each step: press and push off (1.9 s), then swing through (1.1 s).
        const n = Math.min(1, Math.floor((q - 0.6) / 3.5));
        const k = q - 0.6 - Math.max(0, n) * 3.5;
        const from = -0.62 + Math.max(0, n) * 0.5;
        const push = ease(k / 0.7) * (1 - ease((k - 2.15) / 0.3));
        const swing = ease((k - 2.2) / 0.95);
        force = q > 0.6 ? push : 0;
        word = force;
        bend = ease((k - 0.5) / 1.6) * (1 - ease((k - 2.5) / 0.6));
        lift = Math.sin(Math.max(0, Math.min(1, (k - 2.2) / 0.95)) * Math.PI) * 0.07;
        toe = from + (q > 0.6 ? swing * (n ? 0.98 : 0.5) : 0);
      } else {
        const k = (q - 7.9) % 3.6;
        const push = ease(k / 0.35) * (1 - ease((k - 0.95) / 0.3));
        const slide = ease((k - 0.55) / 0.5) * (1 - ease((k - 2.5) / 0.9));
        force = push * 0.999;
        word = ease(k / 0.35) * (1 - ease((k - 2.3) / 0.3));
        bend = ease((k - 0.15) / 0.5) * 0.55 * (1 - ease((k - 2.3) / 0.8));
        toe = 0.86 - slide * 0.4 + Math.sin(k * 16) * 0.006 * slide * (1 - ease((k - 1.1) / 0.8));
      }
      foot.position.set(toe, TOP + lift, 0);
      foot.rotation.z = -bend * 0.5;
      leg.rotation.z = -0.08 + bend * 0.3;
      back.group.position.set(toe - 0.04, TOP + 0.01, 0.17);
      ahead.group.position.set(toe - 0.14, TOP + 0.01, 0.27);
      back.set(0.34 * ease(force), force);
      ahead.set((onIce ? 0.1 : 0.4) * ease(force), force);
      words.push.position.set(Math.max(-1.0, toe - 0.3), TOP + 0.13, 0.2);
      words.grip.position.set(toe + 0.5, TOP + 0.05, 0.31);
      words.slip.position.set(toe + 0.02, TOP + 0.05, 0.36);
      hide(words.push, onIce ? 0 : word);
      hide(words.grip, onIce ? 0 : word);
      hide(words.slip, onIce ? word : 0);
      const b = onIce ? 10 + Math.floor((q - 7.9) / 3.6) : Math.floor((q - 0.2) / 3.5);
      if (b !== beat) {
        beat = b;
        if (t > 0.3) onIce ? sound.skid() : sound.step();
      }
    },
  };
}

// ---- a ball that nothing slows down ----

function space(): Act {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(18, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){ vec3 v = normalize(d); float b = dot(v, normalize(vec3(0.35, 0.82, 0.3))); float cloud = n(v * 4.0) * 0.55 + n(v * 9.0) * 0.3 + n(v * 21.0) * 0.15;
          float band = exp(-b * b * 9.0) * smoothstep(0.28, 0.78, cloud);
          vec3 c = vec3(0.008, 0.014, 0.034) + band * mix(vec3(0.10, 0.13, 0.26), vec3(0.34, 0.24, 0.27), n(v * 3.0 + 7.0)) * 0.72; gl_FragColor = vec4(pow(c, vec3(0.72)), 1.0); }`,
    }),
  );
  dome.renderOrder = -5;
  dome.frustumCulled = false;
  g.add(dome);
  const n = 1500;
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = rnd(i, 1.1) * Math.PI * 2;
    const y = rnd(i, 2.3) * 2 - 1;
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r * 17, y * 17, Math.sin(a) * r * 17], i * 3);
    size[i] = 1.1 + rnd(i, 3.7) ** 7 * 4.2;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('s', new THREE.BufferAttribute(size, 1));
  const stars = new THREE.Points(
    sg,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: 'attribute float s; varying float a; void main(){ a = min(1.0, s * 0.42); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = s * 1.7; }',
      fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.97, 0.9), smoothstep(0.5, 0.05, d) * a); }',
    }),
  );
  stars.renderOrder = -4;
  stars.frustumCulled = false;
  g.add(stars);
  // A floor to stand on: without one, an empty sky can feel like falling.
  const deck = new THREE.Mesh(new THREE.CircleGeometry(1.15, 72).rotateX(-Math.PI / 2), glowing('#16363a', 0.72));
  const rim = new THREE.Mesh(new THREE.RingGeometry(1.13, 1.16, 96).rotateX(-Math.PI / 2), glowing(C.edge, 0.9));
  deck.position.set(0, 0.002, 0.6);
  rim.position.set(0, 0.004, 0.6);
  deck.renderOrder = -3;
  rim.renderOrder = -2;
  g.add(deck, rim);

  const R = 0.11;
  const SPEED = 0.2;
  const from = new THREE.Vector3(-1.45, 1.12, -1.5);
  const way = new THREE.Vector3(1, 0.07, 0.02).normalize();
  const lamp = new THREE.DirectionalLight('#fff3dc', 2.6);
  lamp.position.set(-3, 3, 2);
  g.add(lamp);
  const [c, p] = canvas(512, 256);
  p.fillStyle = '#f4ecd9';
  p.fillRect(0, 0, 512, 256);
  p.fillStyle = '#1f6a62';
  p.fillRect(104, 0, 48, 256);
  p.fillRect(360, 0, 48, 256);
  const ball = mesh(new THREE.SphereGeometry(R, 48, 32), std({ map: texture(c), roughness: 0.45, envMapIntensity: 0.35 }), g);
  // A mark is left behind every second and a half. They are evenly spaced, because the speed never changes.
  const EVERY = 1.5;
  const marks: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(R * 0.9, R * 0.98, 48), glowing(C.mint, 0));
    m.position.copy(from).addScaledVector(way, SPEED * EVERY * i);
    m.renderOrder = 2;
    marks.push(m);
    g.add(m);
  }
  const arrow = new Arrow(C.mint, 0.06);
  arrow.group.rotation.set(Math.PI / 2, 0, 0);
  arrow.group.lookAt(way);
  g.add(arrow.group);
  const same = plate('Same speed', C.mint, 0.075);
  g.add(same);
  return {
    group: g,
    room: 0,
    play(t) {
      ball.position.copy(from).addScaledVector(way, SPEED * t);
      ball.rotation.set(t * 0.22, t * 0.3, 0);
      marks.forEach((m, i) => {
        const age = t - i * EVERY;
        (m.material as THREE.MeshBasicMaterial).opacity = age > 0.35 ? 0.6 * ease((age - 0.35) / 0.5) : 0;
      });
      const on = ease((t - 0.6) / 0.6);
      arrow.group.position.copy(ball.position).addScaledVector(way, R + 0.03);
      arrow.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), way).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2 - 0.5));
      arrow.set(0.3, on);
      same.position.copy(ball.position).add(new THREE.Vector3(0, 0.24, 0));
      (same.material as THREE.MeshBasicMaterial).opacity = on;
    },
  };
}

// ---- things to try at home ----

function mission(pic: Pictures): Act {
  const g = new THREE.Group();
  g.position.copy(AT);
  const tile = pic.stone.clone();
  tile.repeat.set(0.3, 0.62);
  const mat = coir();
  const cloth = towel();
  const strip = (x: number, h: number, m: THREE.Material, name: string) => {
    mesh(put(new RoundedBoxGeometry(0.6, h, 0.86, 3, Math.min(0.01, h / 2.2)), x, h / 2 + 0.002, 0), m, g);
    const label = plate(name, C.white, 0.07);
    label.position.set(x, 0.045, 0.49);
    g.add(label);
    const q = plate('?', C.marigold, 0.1);
    q.position.set(x, 0.34, -0.3);
    g.add(q);
    return q;
  };
  const marks = [
    strip(-0.68, 0.02, std({ map: tile, roughness: 0.7 }), 'Floor'),
    strip(0, 0.022, std({ map: mat.map, bumpMap: mat.bump, bumpScale: 4, roughness: 1 }), 'Mat'),
    strip(0.68, 0.026, std({ map: cloth, roughness: 1 }), 'Towel'),
  ];
  const things: THREE.Group[] = [];
  const book = (color: string) => {
    const b = new THREE.Group();
    mesh(merge(put(new RoundedBoxGeometry(0.2, 0.006, 0.27, 2, 0.002), 0, 0.003, 0), put(new RoundedBoxGeometry(0.2, 0.006, 0.27, 2, 0.002), 0, 0.039, 0), put(new RoundedBoxGeometry(0.008, 0.042, 0.27, 2, 0.003), -0.098, 0.021, 0)), std({ color, roughness: 0.55 }), b);
    mesh(put(new THREE.BoxGeometry(0.186, 0.03, 0.256), 0.002, 0.021, 0), std({ color: '#f5ecd8', roughness: 0.9 }), b);
    mesh(put(new THREE.BoxGeometry(0.11, 0.001, 0.07), 0.01, 0.0425, -0.04), std({ color: '#f5ecd8', roughness: 0.8 }), b);
    return b;
  };
  const box = () => {
    const b = new THREE.Group();
    mesh(put(new RoundedBoxGeometry(0.24, 0.046, 0.09, 4, 0.016), 0, 0.024, 0), std({ color: '#d8553a', roughness: 0.4 }), b);
    mesh(put(new RoundedBoxGeometry(0.242, 0.004, 0.092, 2, 0.001), 0, 0.03, 0), std({ color: '#f4ecd9', roughness: 0.5 }), b);
    return b;
  };
  for (const [x, b] of [[-0.68, book('#1f6a62')], [0, box()], [0.68, book('#b9772a')]] as const) {
    b.position.x = x;
    g.add(b);
    things.push(b);
  }
  const arrows = things.map((b) => {
    const a = new Arrow(PUSH, 0.05);
    a.group.rotation.y = Math.PI;
    a.group.position.set(b.position.x, 0.05, 0);
    g.add(a.group);
    return a;
  });
  return {
    group: g,
    room: 0.3,
    play(t) {
      // A small nudge only. Where each thing stops is for the student to find out.
      const k = (t % 2.6) / 2.6;
      const nudge = ease(k / 0.3) * (1 - ease((k - 0.7) / 0.3));
      things.forEach((b) => b.position.set(b.position.x, 0.026, 0.17 - nudge * 0.06));
      arrows.forEach((a) => a.set(0.24, ease(t / 0.5) * (0.5 + 0.5 * nudge)));
      marks.forEach((m, i) => (m.position.y = 0.34 + 0.014 * Math.sin(t * 2.2 + i)));
    },
  };
}
