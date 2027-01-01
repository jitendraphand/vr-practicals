// Every picture in the lab is drawn by code, so there are no image files to license or download.
import * as THREE from 'three';
import { seeded } from './random.ts';

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function woodTexture(light: string, dark: string, seed: number) {
  const [c, g] = canvas(1024, 256);
  const r = seeded(seed);
  g.fillStyle = light;
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = dark;
  for (let i = 0; i < 90; i++) {
    const y = r() * 256;
    const bend = (r() - 0.5) * 26;
    g.globalAlpha = 0.06 + r() * 0.2;
    g.lineWidth = 0.6 + r() * 2.2;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(340, y + bend, 680, y - bend, 1024, y + bend * 0.3);
    g.stroke();
  }
  g.globalAlpha = 1;
  return texture(c);
}

export function gritTexture(base: string, seed: number) {
  const [c, g] = canvas(512, 128);
  const r = seeded(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,225,190,.35)' : 'rgba(40,15,5,.4)';
    g.fillRect(r() * 512, r() * 128, 1.4, 1.4);
  }
  return texture(c);
}

export const SCALE_CM = 44;
const PX_PER_MM = 4;

/** A metre-rule style scale, 0 to 42 cm, with every millimetre marked and every centimetre numbered. */
export function scaleTexture() {
  const w = 180;
  const h = SCALE_CM * 10 * PX_PER_MM;
  const [c, g] = canvas(w, h);
  g.fillStyle = '#fbf3da';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1c1a17';
  g.textBaseline = 'middle';
  g.textAlign = 'right';
  const zero = h - PX_PER_MM * 10;
  for (let mm = 0; mm <= 420; mm++) {
    const y = zero - mm * PX_PER_MM;
    const len = mm % 10 === 0 ? 84 : mm % 5 === 0 ? 62 : 42;
    g.fillRect(0, y - (mm % 10 === 0 ? 1 : 0.5), len, mm % 10 === 0 ? 2 : 1);
    if (mm % 10 === 0) {
      g.font = `${mm % 50 === 0 ? '700 38px' : '600 30px'} system-ui, sans-serif`;
      g.fillText(String(mm / 10), w - 14, y + 1);
    }
  }
  const t = texture(c);
  t.anisotropy = 16;
  return t;
}
/** The scale's zero mark sits this far above the bottom edge of the picture, in cm. */
export const SCALE_ZERO_CM = 1;

export function protractorTexture() {
  const s = 640;
  const [c, g] = canvas(s, s);
  const R = 600;
  g.translate(8, s - 8);
  g.fillStyle = 'rgba(255,252,240,.92)';
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, R, 0, (-50 * Math.PI) / 180, true);
  g.closePath();
  g.fill();
  g.strokeStyle = g.fillStyle = '#1c1a17';
  g.font = '600 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let d = 0; d <= 50; d++) {
    const a = (-d * Math.PI) / 180;
    const len = d % 10 === 0 ? 60 : d % 5 === 0 ? 42 : 26;
    g.lineWidth = d % 10 === 0 ? 3 : 1.6;
    g.beginPath();
    g.moveTo(Math.cos(a) * R, Math.sin(a) * R);
    g.lineTo(Math.cos(a) * (R - len), Math.sin(a) * (R - len));
    g.stroke();
    if (d % 10 === 0) g.fillText(`${d}°`, Math.cos(a) * (R - 96), Math.sin(a) * (R - 96) - (d === 0 ? 20 : 0));
  }
  return texture(c);
}

let shade: THREE.Texture | null = null;
/** A soft dark patch under an object. It grounds things on the table at almost no cost to the headset. */
export function shadow(w: number, d: number) {
  if (!shade) {
    const [c, g] = canvas(128, 128);
    const f = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    f.addColorStop(0, 'rgba(30,14,4,.62)');
    f.addColorStop(0.55, 'rgba(30,14,4,.4)');
    f.addColorStop(1, 'rgba(30,14,4,0)');
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
    shade = texture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.0016;
  m.renderOrder = 1;
  return m;
}

export function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export function boardTexture(b: { title: string; aim: string; lines: string[] }) {
  const [c, g] = canvas(1680, 720);
  g.fillStyle = '#24463a';
  g.fillRect(0, 0, 1680, 720);
  g.fillStyle = 'rgba(255,255,255,.03)';
  for (let i = 0; i < 14; i++) g.fillRect(0, i * 52, 1680, 24);
  g.fillStyle = '#f4f1e6';
  g.font = '700 92px "Segoe Print", "Comic Neue", system-ui, sans-serif';
  g.fillText(b.title, 80, 150);
  g.font = '500 56px system-ui, sans-serif';
  let y = 260;
  for (const l of wrap(g, b.aim, 1500)) {
    g.fillText(l, 80, y);
    y += 74;
  }
  y += 50;
  g.fillStyle = '#ffe08a';
  for (const l of b.lines) {
    g.fillText(l, 80, y);
    y += 84;
  }
  return texture(c);
}
