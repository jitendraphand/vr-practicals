// Printed things that must be exact: the scale, the protractor, and the chalkboard. Drawn by code.
import * as THREE from 'three';
import { C, HAND, Pen, SANS, glyphs } from './ui/theme.ts';

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export function texture(c: HTMLCanvasElement, sharp = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = sharp;
  return t;
}

export const SCALE_CM = 44;
/** The scale's zero mark sits this far above the bottom edge of the picture, in cm. */
export const SCALE_ZERO_CM = 1;
const PX_PER_MM = 4;

/** An enamel scale, 0 to 42 cm, with every millimetre marked and every centimetre numbered. */
export function scaleCanvas() {
  const w = 180;
  const h = SCALE_CM * 10 * PX_PER_MM;
  const [c, g] = canvas(w, h);
  g.fillStyle = '#fffaf0';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#16130f';
  g.textBaseline = 'middle';
  g.textAlign = 'right';
  const zero = h - PX_PER_MM * 10;
  for (let mm = 0; mm <= 420; mm++) {
    const y = zero - mm * PX_PER_MM;
    const len = mm % 10 === 0 ? 84 : mm % 5 === 0 ? 62 : 42;
    g.fillRect(0, y - (mm % 10 === 0 ? 1 : 0.5), len, mm % 10 === 0 ? 2 : 1);
    if (mm % 10 === 0) {
      g.font = `${mm % 50 === 0 ? '750 40px' : '600 32px'} ${SANS}`;
      g.fillStyle = mm % 50 === 0 ? C.red : '#16130f';
      g.fillText(String(mm / 10), w - 12, y + 3);
      g.fillStyle = '#16130f';
    }
  }
  return c;
}

export function protractorTexture() {
  const s = 640;
  const [c, g] = canvas(s, s);
  const R = 600;
  g.translate(8, s - 8);
  g.fillStyle = 'rgba(236,246,240,.5)';
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, R, 0, (-50 * Math.PI) / 180, true);
  g.closePath();
  g.fill();
  g.strokeStyle = g.fillStyle = '#10201f';
  g.lineWidth = 3;
  g.stroke();
  g.font = `650 38px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let d = 0; d <= 50; d++) {
    const a = (-d * Math.PI) / 180;
    const len = d % 10 === 0 ? 60 : d % 5 === 0 ? 42 : 26;
    g.lineWidth = d % 10 === 0 ? 4 : 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * R, Math.sin(a) * R);
    g.lineTo(Math.cos(a) * (R - len), Math.sin(a) * (R - len));
    g.stroke();
    if (d % 10 === 0) g.fillText(`${d}°`, Math.cos(a) * (R - 100), Math.sin(a) * (R - 100) - (d === 0 ? 22 : 0));
  }
  return texture(c);
}

/** One picture for two things on the walls: the chalkboard above, the framed chart below. */
export function wallTexture() {
  const [c, g] = canvas(1280, 1792);
  const board = 896;
  g.fillStyle = '#1f3f38';
  g.fillRect(0, 0, 1280, board);
  // Traces of old lessons, wiped away.
  for (let i = 0; i < 26; i++) {
    g.save();
    g.translate((i * 397) % 1280, (i * 251) % board);
    g.rotate(((i * 37) % 60) / 100 - 0.3);
    g.fillStyle = 'rgba(235,240,230,.018)';
    for (let k = 0; k < 7; k++) g.fillRect(-260, k * 15, 520, 9);
    g.restore();
  }
  const chalk = (pts: [number, number][], color = '#f3f1e6', w = 6) => {
    for (const [dx, a, lw] of [
      [0, 0.85, w],
      [1.5, 0.4, w * 0.6],
      [-1.5, 0.35, w * 0.5],
    ]) {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dx) : g.moveTo(x + dx, y + dx)));
      g.strokeStyle = color;
      g.globalAlpha = a;
      g.lineWidth = lw;
      g.lineCap = 'round';
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const write = (t: string, x: number, y: number, size: number, color = '#f3f1e6') => {
    g.font = `400 ${size}px ${HAND}`;
    g.fillStyle = color;
    g.globalAlpha = 0.92;
    g.fillText(glyphs(t), x, y);
    g.globalAlpha = 1;
  };
  write('Friction on an incline', 90, 130, 84, '#ffe3a1');
  chalk([[90, 160], [800, 166]], '#ffe3a1', 4);
  const [ax, ay, bx, ty] = [150, 720, 800, 380];
  chalk([[ax, ay], [bx, ay], [bx, ty], [ax, ay]]);
  const th = Math.atan2(ty - ay, bx - ax);
  const at = (d: number, n: number): [number, number] => [ax + Math.cos(th) * d + Math.sin(th) * n, ay + Math.sin(th) * d - Math.cos(th) * n];
  chalk([at(330, 0), at(330, 78), at(470, 78), at(470, 0)], '#ffc46b');
  const mid = at(400, 39);
  const arrow = (x: number, y: number, dx: number, dy: number, color: string) => {
    const l = Math.hypot(dx, dy);
    const [ux, uy] = [dx / l, dy / l];
    const [ex, ey] = [x + dx, y + dy];
    chalk([[x, y], [ex, ey]], color, 5);
    chalk([[ex - ux * 20 - uy * 12, ey - uy * 20 + ux * 12], [ex, ey], [ex - ux * 20 + uy * 12, ey - uy * 20 - ux * 12]], color, 5);
  };
  arrow(mid[0], mid[1], 0, 190, '#f3f1e6');
  write('mg', mid[0] + 16, mid[1] + 190, 46);
  arrow(mid[0], mid[1], Math.sin(th) * 170, -Math.cos(th) * 170, '#9fe0c4');
  write('N', mid[0] + Math.sin(th) * 170 - 58, mid[1] - Math.cos(th) * 170 + 6, 50, '#9fe0c4');
  const f = at(470, 20);
  arrow(f[0], f[1], Math.cos(th) * 150, Math.sin(th) * 150, '#ff9f86');
  write('f', f[0] + Math.cos(th) * 150 - 44, f[1] + Math.sin(th) * 150 - 24, 50, '#ff9f86');
  g.beginPath();
  g.arc(ax, ay, 110, th, 0);
  g.strokeStyle = 'rgba(243,241,230,.8)';
  g.lineWidth = 5;
  g.stroke();
  g.font = `500 54px ${SANS}`;
  g.fillStyle = '#f3f1e6';
  g.fillText('θ', ax + 124, ay - 18);
  write('b', 470, 784, 56);
  write('h', 826, 570, 56);
  write('f = μ N', 920, 420, 66);
  write('μ = h ÷ b', 920, 540, 66, '#ffe3a1');

  // The chart: three surfaces under a magnifying glass.
  const p = new Pen(g, 1);
  g.translate(0, board);
  g.fillStyle = '#f4ead2';
  g.fillRect(0, 0, 1280, 896);
  p.text('What makes friction?', 84, 128, 80, { weight: 700, color: '#1f4a45' });
  p.text('Every surface is rough when you look closely.', 86, 190, 38, { color: '#5c5646', weight: 500 });
  [
    ['Polished wood', 10, '#c98d4e'],
    ['Plain wood', 24, '#a8683a'],
    ['Sandpaper', 52, '#9b4a2c'],
  ].forEach(([name, rough, color], i) => {
    const cx = 230 + i * 372;
    const cy = 480;
    g.save();
    g.beginPath();
    g.arc(cx, cy, 158, 0, 7);
    g.clip();
    g.fillStyle = '#dcebe4';
    g.fillRect(cx - 170, cy - 170, 340, 340);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx - 180, cy + side * 200);
      for (let x = -180; x <= 180; x += 9) {
        const n = Math.sin(x * 0.11 + i * 2 + side) * 0.5 + Math.sin(x * 0.27 + side * 2) * 0.35 + Math.sin(x * 0.53 + i) * 0.25;
        g.lineTo(cx + x, cy + side * 7 + n * (rough as number) * 0.62);
      }
      g.lineTo(cx + 180, cy + side * 200);
      g.closePath();
      g.fillStyle = side < 0 ? '#7c5233' : (color as string);
      g.fill();
    }
    g.restore();
    p.disc(cx, cy, 158, null, '#b58a3c', 14);
    p.text(name as string, cx, 730, 44, { align: 'center', weight: 650, color: '#2b2a25' });
  });
  return texture(c);
}
