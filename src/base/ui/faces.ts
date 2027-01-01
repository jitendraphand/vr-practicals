// What is drawn on each panel: the guide, the register with the table, and the touch card.
// Sizes are in millimetres.
import type { Choice, Compare, Ideas, Keypad, Result, Sheet, Tone, Welcome } from '../sheet.ts';
import { C, glyphs, HAND, Pen, TONE } from './theme.ts';
import { prefs } from '../prefs.ts';
import type { Face, Panel } from './panel.ts';

/** A small picture for the tone of a message: an arrow for "do this", a tick, or an exclamation mark. */
function badge(p: Pen, x: number, y: number, r: number, tone: Tone) {
  p.disc(x, y, r, TONE[tone]);
  const w = r * 0.26;
  if (tone === 'info') p.line([[x - r * 0.42, y], [x + r * 0.4, y], [x + r * 0.05, y - r * 0.38], [x + r * 0.4, y], [x + r * 0.05, y + r * 0.38]], C.ink, w);
  else if (tone === 'good') p.line([[x - r * 0.42, y + r * 0.05], [x - r * 0.1, y + r * 0.36], [x + r * 0.45, y - r * 0.32]], C.ink, w);
  else {
    p.line([[x, y - r * 0.5], [x, y + r * 0.08]], C.ink, w);
    p.disc(x, y + r * 0.45, w * 0.62, C.ink);
  }
}

/** Whether there is a voice to hear. Without one, its keys are left out. */
export const sounds = { voice: false };

function speaker(p: Pen, x: number, y: number, r: number, color: string, on: boolean) {
  p.line([[x - r, y - r * 0.3], [x - r * 0.5, y - r * 0.3], [x, y - r * 0.8], [x, y + r * 0.8], [x - r * 0.5, y + r * 0.3], [x - r, y + r * 0.3], [x - r, y - r * 0.3]], color, r * 0.2);
  const { g, k } = p;
  if (!on) return void (p.line([[x + r * 0.45, y - r * 0.35], [x + r * 1.1, y + r * 0.35]], color, r * 0.2), p.line([[x + r * 1.1, y - r * 0.35], [x + r * 0.45, y + r * 0.35]], color, r * 0.2));
  for (const q of [0.5, 0.95]) {
    g.beginPath();
    g.arc((x + r * 0.15) * k, y * k, r * q * k, -0.75, 0.75);
    g.stroke();
  }
}
function replay(p: Pen, x: number, y: number, r: number, color: string) {
  const { g, k } = p;
  g.beginPath();
  g.arc(x * k, y * k, r * k, -2.2, 2.9);
  g.strokeStyle = color;
  g.lineWidth = r * 0.24 * k;
  g.stroke();
  const [a, b] = [x + Math.cos(-2.2) * r, y + Math.sin(-2.2) * r];
  p.line([[a - r * 0.1, b - r * 0.62], [a, b], [a + r * 0.62, b - r * 0.02]], color, r * 0.24);
}

/** For measuring words before there is a panel to draw them on. */
const ruler = new Pen(document.createElement('canvas').getContext('2d')!, 1);
const CAPTION = { size: 25, width: 556, lead: 1.27 };
/** A lesson that plays by itself: its title, every word that is spoken, and the keys to go back, hear again and go on. */
const caption = (s: Sheet) => ruler.lines(s.now.detail, CAPTION.size, CAPTION.width, 420);
function lesson(panel: Panel, s: Sheet) {
  const p = panel.pen;
  p.text(s.now.label, 42, 46, 19, { color: s.now.tone === 'good' ? C.mint : C.soft, weight: 500 });
  dots(p, s, 640 - 42, 39, 4.6, 16);
  let size = 44;
  while (p.measure(s.now.title, size, 650) > CAPTION.width) size -= 1;
  p.text(s.now.title, 42, 96, size, { weight: 650 });
  const end = p.text(s.now.detail, 42, 134, CAPTION.size, { color: '#e6eee9', width: CAPTION.width, weight: 420, lead: CAPTION.lead });
  const y = Math.max(end, 134 + CAPTION.size * CAPTION.lead) - 6;
  const key = (id: string, x: number, w: number, strong: boolean, paint: (cx: number, cy: number) => void) => panel.button(id, x, y, w, 54, { fill: strong ? C.marigold : C.ink2, r: 14, paint: () => paint(x + w / 2, y + 27) });
  const word = (t: string, color: string) => (cx: number, cy: number) => p.text(t, cx, cy + 7.5, 21, { align: 'center', weight: 650, color });
  if (s.nav?.back) key('back', 42, 104, false, word('Back', C.white));
  if (sounds.voice) {
    key('again', 158, 168, false, (cx, cy) => (replay(p, cx - 58, cy, 9.5, C.soft), p.text('Hear again', cx - 38, cy + 7, 20, { weight: 600 })));
    key('voice', 338, 140, false, (cx, cy) => (speaker(p, cx - 42, cy, 10.5, C.soft, prefs.voice), p.text(prefs.voice ? 'Voice on' : 'Voice off', cx - 22, cy + 7, 20, { weight: 600 })));
  }
  if (s.nav) key('next', 490, 108, true, word(s.nav.next, C.ink));
}

/** Behind the apparatus: the one thing to do now. */
export const guide: Face = {
  size: (s) => (s.card && s.card.kind !== 'keypad' ? null : s.now.long ? [640, Math.round(212 + Math.max(1, caption(s)) * CAPTION.size * CAPTION.lead)] : [640, sounds.voice ? 274 : 210]),
  key: (s) => [s.now, s.progress, prefs.voice, s.nav],
  paint(panel, s) {
    if (s.now.long) return lesson(panel, s);
    const p = panel.pen;
    badge(p, 66, 105, 34, s.now.tone);
    const two = p.lines(s.now.detail, 24.5, 492, 420) > 1;
    const y = two ? 0 : 13;
    p.text(s.now.label, 124, 48 + y, 19, { color: C.soft, weight: 500 });
    let size = 46;
    while (p.measure(s.now.title, size, 650) > 486) size -= 1;
    p.text(s.now.title, 124, 101 + y, size, { weight: 650 });
    p.text(s.now.detail, 124, 137 + y, 24.5, { color: '#dfe9e4', width: 492, weight: 420, lead: 1.24 });
    dots(p, s, 640 - 26, 41 + y, 4.4, 15);
    if (!sounds.voice) return;
    panel.button('again', 124, 200, 196, 52, { fill: C.ink2, r: 14, paint: () => (replay(p, 152, 226, 10, C.soft), p.text('Hear again', 174, 233, 20, { color: C.white, weight: 600 })) });
    panel.button('voice', 336, 200, 196, 52, { fill: C.ink2, r: 14, paint: () => (speaker(p, 364, 226, 11, C.soft, prefs.voice), p.text(prefs.voice ? 'Voice on' : 'Voice off', 388, 233, 20, { color: C.white, weight: 600 })) });
  },
};

function dots(p: Pen, s: Sheet, right: number, y: number, r: number, step: number) {
  const { done, total } = s.progress;
  for (let i = 0; i < total; i++) {
    const x = right - (total - 1 - i) * step - r;
    if (i < done) p.disc(x, y, r, C.mint);
    else if (i === done) p.disc(x, y, r, C.marigold);
    else p.disc(x, y, r - 0.7, null, C.edge, 1.4);
  }
}

/** On the bench at the left: how to get about, and how it should feel. */
export const moving: Face = {
  size: (s) => (s.nav ? [300, 240] : [300, 196]),
  key: (s) => [prefs.smooth, prefs.shade, prefs.voice, !!s.nav, s.recentre],
  paint(panel, s) {
    const p = panel.pen;
    p.text('Moving about', 18, 32, 18, { weight: 650 });
    const rows: [string, string][] = [['Left stick', 'walk'], ['Right stick', 'turn'], ['Press a stick', s.nav ? 'back to the slides' : 'back to the bench'], ['Bare hands', 'point at the floor and pinch']];
    rows.forEach(([a, b], i) => {
      p.text(a, 18, 55 + i * 17, 13, { weight: 650 });
      p.text(b, 108, 55 + i * 17, 13, { color: C.soft, weight: 450 });
    });
    const keys: [string, string, string][] = [['smooth', 'Turning', prefs.smooth ? 'Smooth' : 'In steps'], ['shade', 'Edge shade', prefs.shade ? 'On' : 'Off']];
    if (sounds.voice) keys.push(['voice', 'Voice', prefs.voice ? 'On' : 'Off']);
    const w = (264 - 12 * (keys.length - 1)) / keys.length;
    keys.forEach(([id, small, text], i) => {
      const x = 18 + i * (w + 12);
      panel.button(id, x, 126, w, 54, {
        r: 10,
        paint: () => {
          p.text(small, x + w / 2, 146, 12, { align: 'center', color: C.soft, weight: 500 });
          p.text(text, x + w / 2, 167, 16, { align: 'center', weight: 650 });
        },
      });
    });
    // Without the register on its stand, the way to face the apparatus again is here.
    if (s.nav) panel.button('recentre', 18, 190, 264, 36, { r: 10, paint: () => label(p, s.recentre, 150, 208, 14, C.white, 650) });
  },
};

/** Follows a student who has walked away. */
export const wayBack: Face = {
  size: () => [220, 64],
  key: (s) => s.nav ? 1 : 0,
  paint(panel, s) {
    strong(panel, 'recentre', s.nav ? 'Back to the slides' : 'Back to the bench', 8, 8, 204, 48);
  },
};

/** On its stand at the right: the class register, filled in by hand. */
export const register: Face = {
  size: () => [440, 388],
  key: (s) => [s.table, s.canRedo, s.redo, s.card?.kind],
  paint(panel, s) {
    const p = new Pen(panel.pen.g, panel.pen.k * (440 / 470));
    const t = s.table;
    p.box(0, 0, 470, 415, 3, C.paper);
    for (let y = 44; y < 410; y += 12) p.line([[0, y], [470, y]], 'rgba(90,140,170,.13)', 0.4);
    p.line([[22, 0], [22, 415]], 'rgba(216,50,28,.35)', 0.7);
    p.text(t.title, 34, 45, 24, { weight: 700, color: C.print });
    p.text(s.method, 448, 44, 15.5, { color: '#6b675a', align: 'right', weight: 500 });
    const cut = [0, 0.085, 0.32, 0.47, 0.62, 0.77, 1].map((f) => 34 + f * 414);
    const top = 62;
    const rh = 33;
    p.box(34, top, 414, rh, 0, '#e9dfc4');
    t.cols.forEach((c, i) => p.text(c, (cut[i] + cut[i + 1]) / 2, top + 22, 15.5, { weight: 650, align: 'center', color: C.print }));
    t.rows.forEach((r, n) => {
      const y = top + rh * (n + 1);
      if (n === t.now) p.box(34, y, 414, rh, 0, 'rgba(255,181,46,.34)');
      r.forEach((v, i) => {
        const mine = i === 3 || i === 5;
        p.text(v, (cut[i] + cut[i + 1]) / 2, y + (mine ? 24 : 22), mine ? 23 : 16.5, { align: 'center', color: mine ? C.pen : '#4a483f', family: mine ? HAND : undefined, weight: mine ? 400 : 500 });
      });
    });
    const end = top + rh * (t.rows.length + 1);
    for (let i = 0; i <= t.rows.length + 1; i++) p.line([[34, top + rh * i], [448, top + rh * i]], '#a89a78', i < 2 ? 1 : 0.5, 'butt');
    for (const x of cut) p.line([[x, top], [x, end]], '#a89a78', 0.6, 'butt');
    if (t.result) p.text(t.result, 34, end + 33, 24, { color: C.pen, family: HAND });
    else p.text(t.foot, 34, end + 28, 15.5, { color: '#6b675a', weight: 500 });
    const key = (id: string, text: string, x: number, on: boolean) => {
      const ink = () => label(panel.pen, text, x + 92, 352, 16, on ? '#3b3526' : '#a79b7c', 650);
      if (on) panel.button(id, x, 328, 184, 46, { fill: '#ecdcb4', edge: 'rgba(120,95,40,.45)', r: 10, paint: ink });
      else (panel.pen.box(x, 328, 184, 46, 10, null, '#cfc19a', 0.8), ink());
    };
    key('redo', s.redo, 32, s.canRedo && s.card?.kind !== 'keypad');
    key('recentre', s.recentre, 228, true);
  },
};

const label = (p: Pen, t: string, x: number, y: number, size: number, color = C.ink, weight = 700) => p.text(t, x, y + size * 0.34, size, { align: 'center', weight, color });

function arrowKey(p: Pen, x: number, y: number, s: number, color: string) {
  p.line([[x - s, y], [x - s * 0.4, y - s * 0.62], [x + s, y - s * 0.62], [x + s, y + s * 0.62], [x - s * 0.4, y + s * 0.62], [x - s, y]], color, 0.9);
  p.line([[x - s * 0.1, y - s * 0.25], [x + s * 0.45, y + s * 0.25]], color, 0.9);
  p.line([[x - s * 0.1, y + s * 0.25], [x + s * 0.45, y - s * 0.25]], color, 0.9);
}

/** Within arm's reach, and only when it is needed. */
export const touchCard: Face = {
  size: (s) => {
    const c = s.card;
    if (!c) return null;
    switch (c.kind) {
      case 'welcome':
        return [330, 272];
      case 'keypad':
        return [c.lens ? 262 : 232, 216];
      case 'choice': {
        const q = ruler.lines(c.question, 13.6, 300, 650);
        const why = c.picked === null ? 0 : Math.max(50, 30 + ruler.lines(c.explain, 8.6, 196) * 11.2);
        return [340, Math.round(46 + q * 13.6 * 1.24 - 6 + c.options.length * 37 + 6 + why)];
      }
      case 'result':
        return [370, 268];
      case 'compare':
        return [380, 262];
      case 'ideas':
        return [380, 300];
    }
  },
  key: (s) => [s.card, s.canRedo, s.redo],
  paint(panel, s) {
    const c = s.card!;
    if (c.kind === 'welcome') welcome(panel, c);
    else if (c.kind === 'keypad') keypad(panel, c, s);
    else if (c.kind === 'choice') choice(panel, c);
    else if (c.kind === 'compare') compare(panel, c);
    else if (c.kind === 'ideas') ideas(panel, c);
    else result(panel, c);
  },
};

function strong(panel: Panel, id: string, text: string, x: number, y: number, w: number, h: number) {
  panel.button(id, x, y, w, h, { fill: C.marigold, edge: 'rgba(255,255,255,.45)', r: 8, paint: () => label(panel.pen, text, x + w / 2, y + h / 2, Math.max(11.5, h * 0.36)) });
}

function welcome(panel: Panel, c: Welcome) {
  const p = panel.pen;
  p.text(c.kicker, 20, 29, 8.6, { color: C.marigold, weight: 600 });
  p.text(c.title, 20, 53, 21, { weight: 700 });
  p.text(c.text, 20, 76, 9.8, { color: '#dfe9e4', width: 160, lead: 1.36 });
  if (c.picture === 'slope') slope(p, 196, 66, 114, 96);
  else race(p, 196, 62, 114, 102);
  c.facts.forEach(([n, w], i) => {
    const x = 20 + i * 52;
    const a = p.text(n, x, 160, 18, { weight: 700 }) && p.measure(n, 18, 700);
    p.text(w, x + a + 3, 160, 8.6, { color: C.soft, weight: 500 });
  });
  strong(panel, 'begin', c.next, 20, 180, 290, 36);
  quiet(panel, c.other, 20, 226, 290, 30);
}
function quiet(panel: Panel, [id, text]: [string, string], x: number, y: number, w: number, h: number) {
  panel.button(id, x, y, w, h, { fill: C.ink3, r: 8, paint: () => label(panel.pen, text, x + w / 2, y + h / 2, h * 0.37, C.white, 600) });
}

/** Five slides seen from above, with the balls part of the way down. */
function race(p: Pen, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, 7, 'rgba(0,0,0,.22)');
  const tones = ['#e4e3de', '#d9b27c', '#54807a', '#9a6a34', '#8d8175'];
  const at = [0.8, 0.68, 0.55, 0.42, 0.28];
  const lane = (w - 24) / 5;
  tones.forEach((t, i) => {
    const cx = x + 12 + lane * (i + 0.5);
    p.box(cx - lane * 0.38, y + 11, lane * 0.76, h - 22, 3, t);
    p.line([[cx, y + 15], [cx, y + 11 + (h - 22) * at[i] - 7]], 'rgba(13,35,38,.35)', 1.2);
    p.disc(cx, y + 11 + (h - 22) * at[i], 5.4, C.marigold, C.ink, 1);
  });
}

/** The five values and times side by side. */
function compare(panel: Panel, c: Compare) {
  const p = panel.pen;
  p.text(c.title, 20, 32, 17, { weight: 700 });
  const longest = Math.max(...c.rows.map((r) => r.time));
  const most = Math.max(...c.rows.map((r) => r.value));
  p.text(c.cols[0], 20, 52, 8.6, { color: C.soft, weight: 500 });
  p.text(c.cols[1], 128, 52, 8.6, { color: C.soft, weight: 500 });
  p.text(c.cols[2], 246, 52, 8.6, { color: C.soft, weight: 500 });
  c.rows.forEach((r, i) => {
    const y = 60 + i * 29;
    p.box(14, y, 352, 25, 6, i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.075)');
    p.text(r.name, 20, y + 16.4, 10.6, { weight: 600 });
    const bar = (x: number, w: number, part: number, text: string, color: string) => {
      p.box(x, y + 7.5, w, 10, 5, 'rgba(0,0,0,.3)');
      p.box(x, y + 7.5, Math.max(10, w * part), 10, 5, color);
      p.text(text, x + w + 6, y + 16.6, 11, { weight: 700 });
    };
    bar(128, 74, r.value / most, r.value.toFixed(2), C.coral);
    bar(246, 74, r.time / longest, `${r.time.toFixed(2)} s`, C.mint);
  });
  quiet(panel, ['again:race', c.again], 14, 214, 118, 36);
  strong(panel, 'next', c.next, 142, 214, 224, 36);
}

/** How the Final Quiz went, one line for each idea. */
function ideas(panel: Panel, c: Ideas) {
  const p = panel.pen;
  p.text(c.kicker, 20, 28, 8.6, { color: C.marigold, weight: 600 });
  p.text(c.title, 20, 50, 18, { weight: 700 });
  p.text(c.summary, 20, 65, 8.8, { color: '#dfe9e4', width: 236, lead: 1.32 });
  ring(p, 322, 50, 32, c.score / c.of);
  p.text(String(c.score), 322, 55, 25, { align: 'center', weight: 750 });
  p.text(`out of ${c.of}`, 322, 66, 7.4, { align: 'center', color: C.soft, weight: 500 });
  c.ideas.forEach((d, i) => {
    const y = 94 + i * 29;
    p.box(14, y, 352, 25, 6, 'rgba(255,255,255,.06)');
    p.disc(28, y + 12.5, 7.4, d.right ? C.mint : C.coral);
    if (d.right) p.line([[24.6, y + 12.8], [27, y + 15.3], [31.6, y + 9.8]], C.ink, 1.5);
    else p.line([[28, y + 8.9], [28, y + 12.9]], C.ink, 1.6), p.disc(28, y + 15.9, 0.95, C.ink);
    p.text(d.name, 42, y + 16.2, 10.4, { weight: 650 });
    let size = 9;
    while (p.measure(d.note, size, 500) > 168) size -= 0.2;
    p.text(d.note, 358, y + 16, size, { align: 'right', color: d.right ? C.mint : '#ffb7a4', weight: 500 });
  });
  quiet(panel, c.other, 14, 250, 166, 36);
  strong(panel, 'next', c.next, 190, 250, 176, 36);
}

/** The idea of the whole practical in one drawing. */
function slope(p: Pen, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, 7, 'rgba(0,0,0,.22)');
  const a: [number, number] = [x + 11, y + h - 15];
  const b: [number, number] = [x + w - 13, y + h - 15];
  const t: [number, number] = [x + w - 13, y + 24];
  p.line([a, b, t], C.soft, 0.9);
  p.line([a, t], C.white, 1.8);
  const ang = Math.atan2(t[1] - a[1], t[0] - a[0]);
  const { g, k } = p;
  g.save();
  g.translate((a[0] + (t[0] - a[0]) * 0.66) * k, (a[1] + (t[1] - a[1]) * 0.66) * k);
  g.rotate(ang);
  g.fillStyle = C.marigold;
  g.beginPath();
  g.roundRect(-11 * k, -12.4 * k, 22 * k, 11 * k, 1.6 * k);
  g.fill();
  g.restore();
  g.beginPath();
  g.arc(a[0] * k, a[1] * k, 20 * k, ang, 0);
  g.strokeStyle = C.coral;
  g.lineWidth = 1 * k;
  g.stroke();
  p.text('θ', a[0] + 23, a[1] - 3.2, 9, { color: C.coral, weight: 600 });
  p.text('b', (a[0] + b[0]) / 2, a[1] + 10, 9, { align: 'center', color: C.soft, weight: 600 });
  p.text('h', b[0] + 5.6, (b[1] + t[1]) / 2 + 6, 9, { align: 'center', color: C.soft, weight: 600 });
  p.text('μ = tan θ = h ÷ b', x + w / 2, y + 12.5, 8.6, { align: 'center', weight: 600 });
}

export const LENS = { x: 14, y: 46, w: 84, h: 120 };

function keypad(panel: Panel, c: Keypad, s: Sheet) {
  const p = panel.pen;
  const left = c.lens ? LENS.x + LENS.w + 14 : 104;
  const keyW = 38;
  const gap = 8;
  p.text(c.label, 14, 26, 14, { weight: 700 });
  if (c.lens) {
    // The live scale is a small window of its own, placed here by the headset view.
    p.box(LENS.x - 1, LENS.y - 1, LENS.w + 2, LENS.h + 2, 7, '#f4ead0');
    p.text(c.help, 14, 37.5, 7.4, { color: C.soft, weight: 500 });
  } else {
    p.text(c.help, 14, 41, 7.4, { color: C.soft, weight: 500 });
    const sum = glyphs(c.sum);
    p.text(sum, 14, 78, Math.min(11.5, (11.5 * 82) / p.measure(sum, 11.5, 600)), { weight: 600, color: C.white });
  }
  const shown = c.empty ? '' : c.value;
  const box = c.lens ? { x: left, y: 12, w: keyW * 3 + gap * 2, h: 32 } : { x: 14, y: 88, w: 78, h: 40 };
  p.box(box.x, box.y, box.w, box.h, 7, 'rgba(0,0,0,.3)', C.marigold, 1);
  const unit = c.unit ? p.measure(c.unit, 10, 500) + 4 : 0;
  p.text(shown || c.value, box.x + (box.w - unit) / 2, box.y + box.h / 2 + 7.8, 22, { align: 'center', weight: 700, color: shown ? C.white : '#5f8385' });
  if (c.unit) p.text(c.unit, box.x + box.w - 9, box.y + box.h / 2 + 7, 10, { align: 'right', color: C.soft, weight: 500 });
  const top = c.lens ? 54 : 14;
  const keyH = c.lens ? 32.5 : 41;
  const gy = c.lens ? 7 : 8;
  ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'del', '0', 'ok'].forEach((k, i) => {
    const x = left + (i % 3) * (keyW + gap);
    const y = top + Math.floor(i / 3) * (keyH + gy);
    const on = k !== 'ok' || !c.empty;
    panel.button(`key:${k}`, x, y, keyW, keyH, {
      fill: k === 'ok' ? (on ? C.marigold : '#4f5d4c') : k === 'del' ? C.ink2 : C.ink3,
      r: 7,
      paint: () => {
        const cx = x + keyW / 2;
        const cy = y + keyH / 2;
        if (k === 'del') arrowKey(p, cx, cy, 6.4, C.soft);
        else if (k === 'ok') p.line([[cx - 6, cy + 0.6], [cx - 1.6, cy + 5], [cx + 6.6, cy - 4.6]], on ? C.ink : '#8d9a86', 2);
        else label(p, k, cx, cy, 17, C.white, 600);
      },
    });
  });
  if (s.canRedo) {
    const y = c.lens ? 178 : 172;
    const w = c.lens ? LENS.w : 78;
    panel.button('redo', 14, y, w, 26, { fill: C.ink2, r: 7, paint: () => label(p, s.redo, 14 + w / 2, y + 13, s.redo.length > 14 ? 7.6 : 8.6, C.soft, 600) });
  } else if (c.lens) p.text('Live view of the scale', LENS.x, 180, 7.4, { color: C.soft, weight: 500 });
}

function choice(panel: Panel, c: Choice) {
  const p = panel.pen;
  p.text(c.title, 20, 27, 8.6, { color: C.marigold, weight: 600 });
  let y = p.text(c.question, 20, 46, 13.6, { weight: 650, width: 300, lead: 1.24 }) - 6;
  const done = c.picked !== null;
  const h = 30;
  c.options.forEach((o, i) => {
    const good = done && i === c.correct;
    const bad = done && i === c.picked && !good;
    const draw = () => {
      const tint = good ? C.mint : bad ? C.coral : C.soft;
      if (good) p.line([[31, y + 15.4], [34.2, y + 18.6], [40, y + 11.8]], C.ink, 1.7);
      else if (bad) (p.line([[32, y + 11.6], [39, y + 18.4]], C.ink, 1.7), p.line([[39, y + 11.6], [32, y + 18.4]], C.ink, 1.7));
      else p.disc(35.5, y + 15, 4.4, null, tint, 1);
      p.text(o, 50, y + 18.6, Math.min(10.6, (10.6 * 262) / p.measure(o, 10.6, 600)), { weight: 600, color: good || bad ? C.ink : done ? '#8fa8a5' : C.white });
    };
    if (done) {
      p.box(20, y, 300, h, 7, good ? C.mint : bad ? C.coral : 'rgba(255,255,255,.05)');
      draw();
    } else panel.button(`pick:${i}`, 20, y, 300, h, { r: 7, paint: draw });
    y += h + 7;
  });
  if (!done) return;
  y += 6;
  const right = c.picked === c.correct;
  p.text(c.verdict, 20, y + 4, 10.6, { weight: 700, color: right ? C.mint : C.coral });
  p.text(c.explain, 20, y + 17, 8.6, { color: '#dfe9e4', width: 196, lead: 1.3 });
  strong(panel, 'next', c.next, 232, y + 2, 88, 32);
}

function result(panel: Panel, c: Result) {
  const p = panel.pen;
  p.text(c.kicker, 20, 28, 8.6, { color: C.marigold, weight: 600 });
  p.text(c.title, 20, 50, 19, { weight: 700 });
  p.text(c.summary, 20, 66, 8.8, { color: '#dfe9e4', width: 196, lead: 1.32 });
  ring(p, 302, 56, 39, c.score / c.of);
  const f = (x: number) => String(Math.round(x * 100) / 100);
  p.text(f(c.score), 302, 62, 29, { align: 'center', weight: 750 });
  p.text(`out of ${c.of}`, 302, 75, 8.4, { align: 'center', color: C.soft, weight: 500 });
  numberLine(p, c, 20, 108, 330, 62);
  c.marks.forEach((m, i) => {
    const x = 20 + i * 113;
    p.text(m.label, x, 192, 8.6, { color: C.soft, weight: 500 });
    p.text(`${f(m.got)} / ${m.of}`, x + 104, 192, 9.4, { weight: 700, align: 'right' });
    p.box(x, 197, 104, 4, 2, 'rgba(255,255,255,.14)');
    if (m.got) p.box(x, 197, (104 * m.got) / m.of, 4, 2, C.mint);
  });
  strong(panel, 'next', c.next, 20, 216, 330, 34);
}

function ring(p: Pen, x: number, y: number, r: number, part: number) {
  const { g, k } = p;
  p.disc(x, y, r, null, 'rgba(255,255,255,.13)', 5);
  if (part <= 0) return;
  g.beginPath();
  g.arc(x * k, y * k, r * k, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(0.9999, part));
  g.strokeStyle = C.mint;
  g.lineWidth = 5 * k;
  g.lineCap = 'round';
  g.stroke();
}

/** The student's five values as dots, their mean, and the true value they were hunting for. */
export function numberLine(p: Pen, c: Result, x: number, y: number, w: number, h: number) {
  const l = c.line;
  p.box(x, y, w, h, 7, 'rgba(0,0,0,.25)');
  const X = (v: number) => x + 16 + ((Math.max(l.from, Math.min(l.to, v)) - l.from) / (l.to - l.from)) * (w - 32);
  const base = y + h - 17;
  p.line([[x + 12, base], [x + w - 12, base]], C.edge, 0.9);
  for (let v = l.from; v <= l.to + 1e-9; v += 0.05) {
    p.line([[X(v), base - 2], [X(v), base + 2]], C.edge, 0.9);
    p.text(v.toFixed(2), X(v), base + 11, 7.4, { align: 'center', color: C.soft });
  }
  const stack = new Map<string, number>();
  for (const v of l.values) {
    const key = v.toFixed(2);
    const n = stack.get(key) ?? 0;
    stack.set(key, n + 1);
    p.disc(X(v), base - 6 - n * 7, 2.9, C.soft);
  }
  const left = l.mean <= l.real;
  const flag = (v: number, text: string, color: string, toLeft: boolean) => {
    p.line([[X(v), base + 1], [X(v), y + 9]], color, 1.3);
    p.text(text, X(v) + (toLeft ? -3 : 3), y + 13, 8.4, { align: toLeft ? 'right' : 'left', color, weight: 650 });
  };
  flag(l.real, `${l.realLabel} ${l.real.toFixed(2)}`, C.marigold, !left);
  flag(l.mean, `${l.meanLabel} ${l.mean.toFixed(2)}`, C.mint, left);
}
