// The five slides, their balls, the gate, the force arrows and the board with the friction values and stopwatches.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SLIDES, slideY } from '../../base/lab/layout.ts';
import type { Pictures } from '../../base/pictures.ts';
import { sound } from '../../base/sound.ts';
import { canvas, texture } from '../../base/textures.ts';
import { C, Pen } from '../../base/ui/theme.ts';
import { ICE, ROUGHEST, SURFACES } from './content.ts';
import { along, BALL_R, RUN, timeFor } from './physics.ts';
import type { Look } from './session.ts';
import { Arrow, coir, ease, glowing, ice, marble, merge, mesh, plate, put, rnd, rubber, std, stones } from './shapes.ts';

/** Where the ball waits, measured from the top edge along the slide. */
const START = 0.14;
const LEN = 2.36;
const { n: N, pitch: PITCH, w: W } = SLIDES;
export const laneX = (i: number) => (i - (N - 1) / 2) * PITCH;
export const GRAVITY = '#6cb8ff';
export const FRICTION = C.coral;
const BOARD = { w: 2.06, h: 0.44, y: 1.47, z: SLIDES.back - 0.07 };

export class Track {
  group = new THREE.Group();
  /** Follows the slope: z runs down the slides, y stands straight up from them. */
  deck = new THREE.Group();
  private balls: THREE.Mesh[] = [];
  private gate: THREE.Group = new THREE.Group();
  private drop = 0;
  private gravel = new THREE.Group();
  private iceTop: THREE.Mesh;
  private frost: THREE.Points;
  private bars: THREE.Mesh[] = [];
  private arrows: { friction: Arrow; gravity: Arrow }[] = [];
  private names: { friction: THREE.Mesh; gravity: THREE.Mesh };
  private fade = { friction: 0, gravity: 0, values: 0, clocks: 0, ahead: 0 };
  private focus = SURFACES.map(() => 0);
  private board: { c: HTMLCanvasElement; pen: Pen; map: THREE.CanvasTexture; was: string };
  private s = SURFACES.map(() => 0);
  private home = SURFACES.map(() => true);
  private heard = '';
  private was = '';

  constructor(parent: THREE.Object3D, pic: Pictures) {
    parent.add(this.group);
    this.group.add(this.deck);
    this.deck.position.set(0, slideY(SLIDES.back), SLIDES.back);
    this.deck.rotation.x = SLIDES.tilt;
    const brass = std({ color: '#d9a441', metalness: 1, roughness: 0.27 });
    const teak = std({ map: pic.teak, color: '#a87a58', roughness: 0.42 });
    const walnut = std({ map: pic.walnut, color: '#c9a78d', roughness: 0.46 });
    const box = (x: number, y: number, z: number, r = 0.008) => {
      const g = new RoundedBoxGeometry(x, y, z, 2, r);
      // Life-size grain, running the long way.
      const p = g.getAttribute('position');
      const q = g.getAttribute('normal');
      const uv = g.getAttribute('uv');
      const long = z > x ? 'getZ' : 'getX';
      const wide = z > x ? 'getX' : 'getZ';
      for (let i = 0; i < p.count; i++) uv.setXY(i, p[long](i) / 0.9, (Math.abs(q.getY(i)) > 0.5 ? p[wide](i) : p.getY(i)) / 0.45 + 0.3);
      return g;
    };
    const full = N * PITCH;

    // ---- frame ----
    const rails: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= N; i++) rails.push(put(box(PITCH - W - 0.012, 0.105, LEN + 0.04), (i - N / 2) * PITCH, -0.015, LEN / 2));
    rails.push(put(box(full + 0.08, 0.13, 0.05), 0, -0.005, LEN + 0.03), put(box(full + 0.08, 0.13, 0.05), 0, -0.005, -0.03));
    mesh(merge(...rails), teak, this.deck);
    mesh(put(box(full, 0.022, LEN), 0, -0.052, LEN / 2), walnut, this.deck);
    const legs: THREE.BufferGeometry[] = [];
    const feet: THREE.BufferGeometry[] = [];
    for (const z of [SLIDES.back + 0.1, SLIDES.front - 0.14]) {
      const h = slideY(z) - 0.07;
      for (const x of [-full / 2 + 0.06, full / 2 - 0.06]) {
        legs.push(put(box(0.07, h, 0.07), x, h / 2 + 0.01, z));
        feet.push(put(new THREE.CylinderGeometry(0.046, 0.05, 0.022, 24), x, 0.011, z));
      }
      legs.push(put(box(full - 0.12, 0.05, 0.035), 0, 0.2, z));
    }
    for (const x of [-full / 2 + 0.06, full / 2 - 0.06]) legs.push(put(box(0.035, 0.05, SLIDES.front - SLIDES.back - 0.24), x, 0.2, (SLIDES.front + SLIDES.back) / 2 - 0.02));
    mesh(merge(...legs), teak, this.group);
    mesh(merge(...feet), brass, this.group);

    // ---- five surfaces ----
    const top = (i: number, m: THREE.Material, h = 0.02) => {
      const g = new THREE.BoxGeometry(W, h, LEN).translate(laneX(i), -h / 2, LEN / 2);
      const p = g.getAttribute('position');
      const uv = g.getAttribute('uv');
      for (let v = 0; v < p.count; v++) uv.setXY(v, (p.getX(v) - laneX(i)) / W + 0.5, p.getZ(v) / (W * 2));
      const x = mesh(g, m, this.deck, false);
      return x;
    };
    top(0, std({ map: marble(), roughness: 0.1, envMapIntensity: 0.9 }));
    const plank = pic.beech.clone();
    plank.rotation = Math.PI / 2;
    plank.repeat.set(0.62, 0.5);
    top(1, std({ map: plank, color: '#f0dcc0', roughness: 0.42 }));
    const r = rubber();
    for (const t of [r.map, r.bump]) t.repeat.set(2, 4);
    top(2, std({ map: r.map, bumpMap: r.bump, bumpScale: 3, roughness: 0.72 }));
    const c = coir();
    for (const t of [c.map, c.bump]) t.repeat.set(1, 2);
    top(3, std({ map: c.map, bumpMap: c.bump, bumpScale: 5, roughness: 1, envMapIntensity: 0.6 }));
    const bed = top(ROUGHEST, std({ color: '#6c6157', roughness: 1 }));
    bed.position.y = -0.004;
    this.deck.remove(bed);
    this.gravel.add(bed);
    const pebbles = mesh(stones(W, LEN - 0.01, 1150), std({ vertexColors: true, roughness: 0.92, flatShading: true }), this.gravel, false);
    pebbles.position.set(laneX(ROUGHEST), 0, 0.005);
    this.deck.add(this.gravel);
    this.iceTop = top(ROUGHEST, std({ map: ice(), color: '#8ecbe4', roughness: 0.05, envMapIntensity: 0.9, emissive: '#7fc4de', emissiveIntensity: 0.1, transparent: true }));
    this.iceTop.visible = false;

    // A puff of frost while the gravel turns to ice.
    const fg = new THREE.BufferGeometry();
    const seed = new Float32Array(240 * 3);
    for (let i = 0; i < seed.length; i++) seed[i] = rnd(i, 1.7);
    fg.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    this.frost = new THREE.Points(
      fg,
      new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 } },
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float t; varying float a; void main(){ vec3 s = position; float q = clamp(t * 1.5 - s.y * 1.2, 0.0, 1.0);
          vec3 p = vec3((s.x - 0.5) * ${(W * 0.95).toFixed(3)}, 0.01 + q * 0.16 * (0.3 + s.z), s.y * ${LEN.toFixed(2)}); a = q > 0.0 ? (1.0 - q) : 0.0;
          vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(26.0 / -v.z, 2.0, 22.0) * (0.4 + s.z); gl_Position = projectionMatrix * v; }`,
        fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.9, 0.98, 1.0, smoothstep(0.5, 0.0, d) * a * 0.8); }',
      }),
    );
    this.frost.position.x = laneX(ROUGHEST);
    this.frost.frustumCulled = false;
    this.deck.add(this.frost);

    // ---- start, finish and the soft stop ----
    const check = canvas(64 * N * 2, 32);
    for (let i = 0; i < N * 8; i++) for (const y of [0, 1]) {
      check[1].fillStyle = (i + y) % 2 ? '#15211f' : '#fbf6ea';
      check[1].fillRect(i * 16, y * 16, 16, 16);
    }
    const lineMap = texture(check[0]);
    for (let i = 0; i < N; i++) {
      const g = new THREE.PlaneGeometry(W, 0.045).rotateX(-Math.PI / 2);
      const line = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: lineMap, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
      line.position.set(laneX(i), i === ROUGHEST ? 0.011 : 0.0012, START + RUN);
      line.receiveShadow = true;
      this.deck.add(line);
    }
    mesh(put(new RoundedBoxGeometry(full - 0.02, 0.07, 0.03, 3, 0.012), 0, 0.03, LEN - 0.01), std({ color: '#1f5a4c', roughness: 0.95 }), this.deck);
    mesh(merge(put(new THREE.CylinderGeometry(0.008, 0.008, full, 16).rotateZ(Math.PI / 2), 0, 0.06, 0), ...[-1, 1].map((s) => put(new THREE.SphereGeometry(0.015, 18, 12), (s * full) / 2, 0.06, 0))), brass, this.gate);
    this.gate.position.set(0, 0, START + BALL_R + 0.008);
    this.deck.add(this.gate);

    // ---- balls ----
    const ballGeo = new THREE.SphereGeometry(BALL_R, 40, 28);
    const ballMat = std({ map: ballPicture(), roughness: 0.3, envMapIntensity: 0.9 });
    for (let i = 0; i < N; i++) {
      const b = mesh(ballGeo, ballMat, this.deck);
      this.balls.push(b);
      const bar = new THREE.Mesh(merge(...[-1, 1].map((s) => put(new THREE.BoxGeometry(0.012, 0.004, LEN), (s * (W + 0.022)) / 2, 0.041, LEN / 2))), glowing(C.mint, 0));
      bar.position.x = laneX(i);
      bar.renderOrder = 3;
      this.bars.push(bar);
      this.deck.add(bar);
      const pair = { friction: new Arrow(FRICTION, 0.075), gravity: new Arrow(GRAVITY, 0.075) };
      pair.friction.group.rotation.y = Math.PI;
      this.deck.add(pair.friction.group, pair.gravity.group);
      this.arrows.push(pair);
    }
    this.names = { friction: plate('Friction', FRICTION, 0.085), gravity: plate('Gravity', GRAVITY, 0.085) };
    this.deck.add(this.names.friction, this.names.gravity);

    // ---- board ----
    const [bc, bg] = canvas(Math.round(BOARD.w * 1000), Math.round(BOARD.h * 1000));
    this.board = { c: bc, pen: new Pen(bg, 1), map: texture(bc, 8), was: '' };
    const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), new THREE.MeshBasicMaterial({ map: this.board.map, toneMapped: false }));
    face.position.set(0, BOARD.y, BOARD.z + 0.016);
    this.group.add(face);
    const f = 0.035;
    mesh(
      merge(
        put(box(BOARD.w + f * 2, BOARD.h + f * 2, 0.024), 0, BOARD.y, BOARD.z - 0.001),
        ...[-1, 1].map((s) => put(box(0.05, BOARD.y, 0.035), s * (BOARD.w / 2 - 0.12), BOARD.y / 2, BOARD.z - 0.02)),
      ),
      teak,
      this.group,
    );
    this.paint(SURFACES.map(() => null), SURFACES.map(() => 0));
  }

  /** Which slide a line from the eye through a point first meets, or -1. */
  find(eye: THREE.Vector3, through: THREE.Vector3, ice: boolean): number {
    const a = this.deck.worldToLocal(this.group.localToWorld(eye.clone()));
    const b = this.deck.worldToLocal(this.group.localToWorld(through.clone()));
    const k = a.y / (a.y - b.y);
    if (!(k > 1)) return -1;
    const x = a.x + (b.x - a.x) * k;
    const z = a.z + (b.z - a.z) * k;
    if (z < -0.15 || z > LEN + 0.25) return -1;
    const i = Math.round(x / PITCH + (N - 1) / 2);
    return i < 0 || i >= N ? -1 : i === ROUGHEST && ice ? N : i;
  }

  private paint(times: (number | null)[], glow: number[], over?: { ice: boolean; was: string }) {
    const { values, clocks } = this.fade;
    const key = JSON.stringify([times.map((t) => t?.toFixed(2)), glow.map((g) => Math.round(g * 8)), Math.round(values * 12), Math.round(clocks * 12), over]);
    if (key === this.board.was) return;
    this.board.was = key;
    const p = this.board.pen;
    const H = BOARD.h * 1000;
    p.box(0, 0, BOARD.w * 1000, H, 0, '#0b1e21');
    SURFACES.forEach((s, i) => {
      const x = BOARD.w * 500 + laneX(i) * 1000;
      const iced = i === ROUGHEST && over?.ice;
      const w = 372;
      p.box(x - w / 2, 16, w, H - 32, 26, C.ink2);
      if (glow[i] > 0.02) {
        p.g.globalAlpha = glow[i];
        p.box(x - w / 2 + 3, 19, w - 6, H - 38, 24, 'rgba(111,217,164,.13)', C.mint, 6);
        p.g.globalAlpha = 1;
      }
      const name = iced ? ICE.name : s.name;
      const up = Math.max(0, 1 - Math.max(values, clocks));
      const mid = 16 + (H - 32) / 2;
      let size = 48;
      while (p.measure(name, size, 650) > w - 36) size -= 1;
      p.text(name, x, 78 + (mid + 16 - 78) * up, size, { align: 'center', weight: 650 });
      if (values > 0.01) {
        const k = iced ? ICE.k : s.k;
        p.text('friction value', x, 126, 30, { align: 'center', color: C.soft, weight: 500, alpha: values });
        p.text(k.toFixed(2), x, 222, 96, { align: 'center', weight: 750, alpha: values });
      }
      if (clocks > 0.01) {
        const t = times[i];
        p.g.globalAlpha = clocks;
        p.box(x - w / 2 + 26, 258, w - 52, 104, 22, 'rgba(0,0,0,.34)');
        p.g.globalAlpha = 1;
        clock(p, x - 108, 314, 27, t === null ? C.edge : C.mint, clocks);
        p.text(t === null ? '0.00' : t.toFixed(2), x + 24, 336, 70, { align: 'center', weight: 700, color: t === null ? '#5f8385' : C.white, alpha: clocks });
        p.text('s', x + 110, 336, 36, { color: C.soft, weight: 500, alpha: clocks });
        if (i === ROUGHEST && over?.was) p.text(over.was, x, 398, 28, { align: 'center', color: C.soft, weight: 500 });
      }
    });
    this.board.map.needsUpdate = true;
  }

  update(dt: number, l: Look, eye: THREE.Vector3) {
    const to = (k: keyof Track['fade'], v: number, s = 0.2) => (this.fade[k] += (v - this.fade[k]) * (1 - Math.exp(-dt / s)));
    to('friction', l.arrows === 'none' ? 0 : 1);
    to('gravity', l.arrows === 'both' ? 1 : 0);
    to('values', l.values ? 1 : 0, 0.35);
    to('clocks', l.clocks ? 1 : 0, 0.35);
    // For the lesson on forces the balls are brought half way down, where the arrows are easy to see.
    to('ahead', l.arrows === 'none' ? 0 : 1, 0.45);

    // ---- the gate ----
    const open = l.race >= 0 || l.iceRace >= 0;
    const before = this.drop;
    this.drop += ((open ? 1 : 0) - this.drop) * (1 - Math.exp(-dt / (open ? 0.035 : 0.3)));
    if (before < 0.02 && this.drop >= 0.02) sound.gate();
    this.gate.position.y = -0.1 * this.drop;
    this.gate.visible = this.drop < 0.97 && this.fade.ahead < 0.05;

    // ---- the balls ----
    const iced = l.ice !== null && l.ice > 0.9;
    let rush = 0;
    const times = SURFACES.map((s, i): number | null => {
      const onIce = i === ROUGHEST && l.ice !== null;
      const clock = onIce ? l.iceRace : l.race;
      const k = onIce ? ICE.k : s.k;
      const end = timeFor(k);
      const want = along(k, clock) + this.fade.ahead * 0.72;
      const was = this.s[i];
      // Going back to the start is quick and smooth; racing down follows the physics exactly.
      this.s[i] = clock > 0 && clock < 90 ? want : was + (want - was) * (1 - Math.exp(-dt / 0.22));
      const v = (this.s[i] - was) / dt;
      if (clock > 0 && clock < end) rush += v * (0.5 + k * 3);
      const bump = i === ROUGHEST && !iced ? 0.008 + 0.003 * Math.abs(Math.sin(this.s[i] * 47)) * Math.min(1, Math.abs(v) * 3) : i === 3 ? 0.0015 * Math.abs(Math.sin(this.s[i] * 61)) * Math.min(1, Math.abs(v) * 3) : 0;
      this.balls[i].position.set(laneX(i), BALL_R + bump, START + this.s[i]);
      this.balls[i].rotation.set(this.s[i] / BALL_R + 0.5, 0, 0);
      const home = clock >= end;
      if (home && !this.home[i] && clock < 90) sound.home(i);
      this.home[i] = home;
      if (l.step === 'race2' || onIce) return clock <= 0 ? null : Math.min(clock, end);
      return l.clocks && (l.race >= 90 || l.ice !== null || l.step === 'whatif') ? end : null;
    });
    sound.rumble(Math.min(1, rush / 4));

    // ---- a count before the start ----
    if (l.count !== this.heard) {
      if (l.count && l.count !== 'Go!') sound.key();
      this.heard = l.count;
    }

    // ---- arrows: gravity pulls each ball alike, and friction pulls back by as much as the surface is rough ----
    const beat = 1 + 0.05 * Math.sin(l.t * 4);
    this.arrows.forEach((a, i) => {
      const b = this.balls[i].position;
      a.friction.group.position.set(b.x, BALL_R * 1.1, b.z - BALL_R - 0.015);
      a.gravity.group.position.set(b.x, BALL_R * 1.1, b.z + BALL_R + 0.015);
      a.friction.set((0.2 + SURFACES[i].k * 1.9) * beat * ease(this.fade.friction), this.fade.friction);
      a.gravity.set(0.56 * ease(this.fade.gravity), this.fade.gravity);
    });
    const face = (m: THREE.Mesh, at: THREE.Vector3, on: number) => {
      m.visible = on > 0.02;
      m.position.copy(at);
      const e = this.deck.worldToLocal(this.group.localToWorld(eye.clone()));
      const d = e.sub(at);
      m.rotation.set(-Math.atan2(d.y, Math.hypot(d.x, d.z)), Math.atan2(d.x, d.z), 0, 'YXZ');
      (m.material as THREE.MeshBasicMaterial).opacity = on;
    };
    const mid = this.balls[2].position;
    face(this.names.friction, new THREE.Vector3(mid.x, 0.3, mid.z - 0.34), this.fade.friction);
    face(this.names.gravity, new THREE.Vector3(mid.x, 0.17, mid.z + 0.46), this.fade.gravity);

    // ---- what to look at ----
    this.focus = this.focus.map((f, i) => f + ((l.focus.includes(i) ? 1 : 0) - f) * (1 - Math.exp(-dt / 0.12)));
    const now = l.focus.join();
    if (now !== this.was) {
      if (now.length > this.was.length && l.step.startsWith('race')) sound.home(Math.max(...l.focus));
      this.was = now;
    }
    this.bars.forEach((b, i) => {
      b.visible = this.focus[i] > 0.02;
      (b.material as THREE.MeshBasicMaterial).opacity = this.focus[i] * 0.95;
    });

    // ---- gravel to ice ----
    const q = l.ice === null ? 0 : ease(l.ice / 1.3);
    this.gravel.position.y = -0.05 * q;
    this.gravel.visible = q < 0.98;
    this.iceTop.visible = q > 0.01;
    (this.iceTop.material as THREE.MeshStandardMaterial).opacity = q;
    this.frost.visible = l.ice !== null && l.ice < 1.8;
    (this.frost.material as THREE.ShaderMaterial).uniforms.t.value = l.ice ?? 0;

    this.paint(times, this.focus, l.ice !== null ? { ice: q > 0.5, was: `gravel took ${timeFor(SURFACES[ROUGHEST].k).toFixed(2)} s` } : undefined);
  }
}

function clock(p: Pen, x: number, y: number, r: number, color: string, alpha: number) {
  p.g.globalAlpha = alpha;
  p.disc(x, y, r, null, color, 5);
  p.line([[x, y], [x, y - r * 0.56]], color, 5);
  p.line([[x, y], [x + r * 0.4, y + r * 0.1]], color, 5);
  p.line([[x - r * 0.22, y - r * 1.36], [x + r * 0.22, y - r * 1.36]], color, 6);
  p.g.globalAlpha = 1;
}

/** Ivory with teal bands and dots, so that its rolling can be seen. */
function ballPicture() {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#f4ecd9';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#1f6a62';
  for (const x of [0, 256]) g.fillRect(x + 104, 0, 48, 256);
  g.fillStyle = '#e0a03a';
  for (const x of [0, 256]) {
    g.beginPath();
    g.arc(x, 128, 27, 0, 7);
    g.arc(x + 512, 128, 27, 0, 7);
    g.fill();
  }
  return texture(c);
}
