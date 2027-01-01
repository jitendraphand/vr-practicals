// A handful of marigold petals for a finished practical. They fall once, over the bench, and are gone.
import * as THREE from 'three';

const N = 90;
const LASTS = 6.5;

export class Petals {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private t = LASTS;
  constructor(parent: THREE.Object3D, tableY: number) {
    const s = new THREE.Shape();
    s.moveTo(0, -0.011).bezierCurveTo(0.009, -0.004, 0.008, 0.009, 0, 0.011).bezierCurveTo(-0.008, 0.009, -0.009, -0.004, 0, -0.011);
    const g = new THREE.InstancedBufferGeometry();
    const flat = new THREE.ShapeGeometry(s, 5);
    g.index = flat.index;
    g.setAttribute('position', flat.getAttribute('position'));
    const r = new Float32Array(N * 4);
    for (let i = 0; i < r.length; i++) r[i] = Math.abs(Math.sin((i + 1) * 91.17) * 43758.5453) % 1;
    g.setAttribute('r', new THREE.InstancedBufferAttribute(r, 4));
    g.instanceCount = N;
    const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, floor: { value: tableY + 0.003 } },
      side: THREE.DoubleSide,
      transparent: true,
      vertexShader: `attribute vec4 r; uniform float t; uniform float floor; varying vec3 c; varying float a;
        mat3 rot(vec3 k, float q){ float s = sin(q), c = cos(q), o = 1.0 - c; return mat3(o*k.x*k.x+c, o*k.x*k.y-k.z*s, o*k.z*k.x+k.y*s, o*k.x*k.y+k.z*s, o*k.y*k.y+c, o*k.y*k.z-k.x*s, o*k.z*k.x-k.y*s, o*k.y*k.z+k.x*s, o*k.z*k.z+c); }
        void main(){ float q = max(0.0, t - r.w * 1.4); float y = floor + 0.75 + r.y * 0.7 - q * (0.26 + 0.14 * r.z); float landed = step(y, floor); y = max(y, floor + r.x * 0.002);
          float fall = min(q, (0.75 + r.y * 0.7) / (0.26 + 0.14 * r.z));
          vec3 p = vec3((r.x - 0.5) * 1.25 + 0.05 * sin(fall * 2.1 + r.w * 9.0), y, -0.34 + r.z * 0.62 + 0.04 * cos(fall * 1.7 + r.x * 9.0));
          vec3 v = landed > 0.5 ? rot(vec3(1.0, 0.0, 0.0), 1.5708) * (rot(vec3(0.0, 0.0, 1.0), r.w * 6.3) * position) : rot(normalize(vec3(r.x - 0.5, r.y - 0.5, r.z - 0.4)), fall * (2.0 + 3.0 * r.w) + r.x * 6.0) * position;
          c = mix(vec3(0.98, 0.52, 0.04), vec3(1.0, 0.74, 0.16), r.w) * (0.82 + 0.3 * (position.y / 0.011 * 0.5 + 0.5)); a = step(0.001, q) * (1.0 - smoothstep(${(LASTS - 1).toFixed(1)}, ${LASTS.toFixed(1)}, t));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p + v * (0.8 + 0.5 * r.y), 1.0); }`,
      fragmentShader: 'varying vec3 c; varying float a; void main(){ gl_FragColor = vec4(c, a); }',
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    parent.add(this.mesh);
  }
  fall() {
    this.t = 0;
  }
  update(dt: number) {
    this.t = Math.min(LASTS, this.t + dt);
    this.mesh.visible = this.t < LASTS;
    this.mesh.material.uniforms.t.value = this.t;
  }
}
