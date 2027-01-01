// One look for every panel. Marigold always means "do this next", and nothing else uses it.
import anek from '../../assets/fonts/anek.woff2';
import kalam from '../../assets/fonts/kalam.woff2';
import theta from '../../assets/fonts/theta.woff2';
import type { Tone } from '../sheet.ts';

export const C = {
  ink: '#0d2326',
  ink2: '#16363a',
  ink3: '#21494d',
  edge: '#3b6669',
  white: '#fbf6ea',
  soft: '#b9cdc8',
  marigold: '#ffb52e',
  coral: '#ff7a5c',
  mint: '#6fd9a4',
  paper: '#fbf4e2',
  rule: '#d9cdb0',
  print: '#2a2a26',
  pen: '#1b3f8f',
  red: '#d8321c',
};
export const TONE: Record<Tone, string> = { info: C.marigold, good: C.mint, warn: C.coral };
export const SANS = '"Anek", "Theta", system-ui, sans-serif';
export const HAND = '"Kalam", "Anek", cursive';

/** The fonts come with the practical, so it reads the same everywhere and works with no internet. */
export async function loadFonts() {
  const all = [new FontFace('Anek', `url(${anek})`, { weight: '100 800' }), new FontFace('Kalam', `url(${kalam})`), new FontFace('Theta', `url(${theta})`, { weight: '100 900' })];
  await Promise.all(
    all.map(async (f) => {
      try {
        document.fonts.add(await f.load());
      } catch {
        /* the system font will do */
      }
    }),
  );
}
/** The fonts hold µ as the unit sign, which looks the same as the Greek letter. */
export const glyphs = (t: string) => t.replaceAll('μ', 'µ');

export function wrap(g: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** A pen with the theme's fonts in it. Sizes are in millimetres, so what is written is what is seen in the headset. */
export class Pen {
  g: CanvasRenderingContext2D;
  /** Pixels per millimetre. */
  k: number;
  constructor(g: CanvasRenderingContext2D, k: number) {
    this.g = g;
    this.k = k;
  }
  font(size: number, weight = 400, family = SANS) {
    this.g.font = `${weight} ${size * this.k}px ${family}`;
  }
  text(
    t: string,
    x: number,
    y: number,
    size: number,
    o: { weight?: number; color?: string; width?: number; align?: CanvasTextAlign; lead?: number; family?: string; alpha?: number } = {},
  ) {
    const { g, k } = this;
    this.font(size, o.weight, o.family);
    g.fillStyle = o.color ?? C.white;
    g.textAlign = o.align ?? 'left';
    g.textBaseline = 'alphabetic';
    g.globalAlpha = o.alpha ?? 1;
    const s = glyphs(t);
    for (const l of o.width ? wrap(g, s, o.width * k) : [s]) {
      g.fillText(l, x * k, y * k);
      y += size * (o.lead ?? 1.22);
    }
    g.textAlign = 'left';
    g.globalAlpha = 1;
    return y;
  }
  lines(t: string, size: number, width: number, weight = 400) {
    this.font(size, weight);
    return wrap(this.g, glyphs(t), width * this.k).length;
  }
  measure(t: string, size: number, weight = 400, family = SANS) {
    this.font(size, weight, family);
    return this.g.measureText(glyphs(t)).width / this.k;
  }
  box(x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient | null, stroke?: string, lw = 0.5) {
    const { g, k } = this;
    g.beginPath();
    g.roundRect(x * k, y * k, w * k, h * k, r * k);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lw * k;
      g.stroke();
    }
  }
  line(pts: [number, number][], color: string, w: number, cap: CanvasLineCap = 'round') {
    const { g, k } = this;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)));
    g.strokeStyle = color;
    g.lineWidth = w * k;
    g.lineCap = cap;
    g.lineJoin = 'round';
    g.stroke();
  }
  disc(x: number, y: number, r: number, fill: string | null, stroke?: string, w = 0.5) {
    const { g, k } = this;
    g.beginPath();
    g.arc(x * k, y * k, r * k, 0, 7);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = w * k;
      g.stroke();
    }
  }
}
