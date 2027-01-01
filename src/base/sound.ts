// Every sound is made on the spot with Web Audio, so there are no sound files.
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;
let roll: { g: GainNode; f: BiquadFilterNode } | null = null;
let rolled = 0;

/** Browsers allow sound only after a press, so this is called from one. */
export function wakeSound() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      // A short, soft echo puts every sound in the same room.
      out = ctx.createGain();
      const room = ctx.createConvolver();
      const n = Math.round(ctx.sampleRate * 0.5);
      const b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (const c of [0, 1]) {
        const d = b.getChannelData(c);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4 * 0.35;
      }
      room.buffer = b;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      out.connect(ctx.destination);
      out.connect(room).connect(wet).connect(ctx.destination);
    }
    void ctx.resume();
  } catch {
    ctx = null;
  }
}
/** The sound system, once a press has allowed it. */
export const audio = () => (ctx ? { ctx } : null);
/** Lowers every other sound while someone is speaking. */
export function duck(on: boolean) {
  if (ctx && out) out.gain.setTargetAtTime(on ? 0.32 : 1, ctx.currentTime, on ? 0.05 : 0.25);
}
const live = () => (ctx && out && ctx.state === 'running' ? ctx : null);

function burst(seconds: number, freq: number, gain: number, o: { attack?: number; q?: number; to?: number; delay?: number } = {}) {
  const c = live();
  if (!c) return;
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = c.createBiquadFilter();
  const t = c.currentTime + (o.delay ?? 0);
  f.type = 'bandpass';
  f.frequency.setValueAtTime(freq, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + seconds);
  f.Q.value = o.q ?? 0.9;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + (o.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0006, t + seconds);
  src.connect(f).connect(g).connect(out!);
  src.start(t, Math.random());
  src.stop(t + seconds + 0.02);
}

function tone(freq: number, seconds: number, gain: number, o: { type?: OscillatorType; delay?: number; to?: number } = {}) {
  const c = live();
  if (!c) return;
  const s = c.createOscillator();
  s.type = o.type ?? 'sine';
  const t = c.currentTime + (o.delay ?? 0);
  s.frequency.setValueAtTime(freq, t);
  if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + seconds);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0005, t + seconds);
  s.connect(g).connect(out!);
  s.start(t);
  s.stop(t + seconds + 0.02);
}
/** A warm wooden bar, like a marimba. */
const bar = (freq: number, gain = 0.16, delay = 0) => {
  tone(freq, 0.55, gain, { delay });
  tone(freq * 3.93, 0.12, gain * 0.28, { delay });
};

export const sound = {
  hover: () => tone(1500, 0.03, 0.018),
  key: () => {
    burst(0.03, 2600, 0.1);
    tone(520, 0.06, 0.07, { to: 430 });
  },
  grab: () => burst(0.05, 700, 0.2),
  place: () => {
    burst(0.07, 380, 0.4);
    tone(150, 0.09, 0.18, { to: 95 });
  },
  metal: () => {
    for (const [f, a, d] of [[2350, 0.05, 0.5], [3790, 0.03, 0.35], [5480, 0.016, 0.22]]) tone(f, d, a);
    burst(0.03, 3200, 0.1);
  },
  paper: () => burst(0.22, 3600, 0.12, { attack: 0.05, q: 0.6 }),
  /** Lining something up before letting go. */
  ready: () => tone(880, 0.09, 0.05),
  /** One for every centimetre that the plane rises or falls. */
  tick: (cm: number) => burst(0.014, 1900 + cm * 26, 0.05, { q: 5 }),
  /** The block lets go: a scrape along the wood, over a low note. */
  slip: () => {
    burst(0.55, 620, 0.42, { attack: 0.02, to: 1500, q: 0.8 });
    tone(120, 0.3, 0.16, { to: 70 });
  },
  thud: (speed: number) => {
    burst(0.14, 190, Math.min(0.9, 0.3 + speed * 0.5));
    tone(110, 0.16, 0.25, { to: 60 });
    sound.metal();
  },
  /** A soft shoe on stone. */
  step: () => {
    burst(0.06, 260, 0.13, { q: 0.7 });
    burst(0.05, 1500, 0.025, { delay: 0.018 });
  },
  /** A shoe that slips. */
  skid: () => burst(0.5, 2100, 0.1, { attack: 0.08, to: 900, q: 2.2, delay: 0.5 }),
  turn: () => burst(0.07, 520, 0.06, { attack: 0.02, to: 900 }),
  /** A pen on paper. */
  write: () => [0, 0.09, 0.17, 0.27].forEach((d, i) => burst(0.07, 4200 + (i % 2) * 900, 0.05, { delay: d, attack: 0.015, q: 1.4 })),
  /** The brass gate drops and lets the balls go. */
  gate: () => {
    burst(0.09, 900, 0.34, { to: 300 });
    for (const [f, a, d] of [[1480, 0.05, 0.4], [2610, 0.03, 0.3]]) tone(f, d, a);
  },
  /** A ball is home. Earlier ones ring higher. */
  home: (n: number) => bar([880, 784, 659, 587, 523][n] ?? 523, 0.17),
  /** Balls rolling: 0 is silence. Call it every frame. */
  rumble: (k: number) => {
    const c = live();
    if (!c || (!roll && k <= 0)) return;
    if (!roll) {
      burst(0.01, 200, 0.0001);
      const src = c.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 260;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(out!);
      src.start();
      roll = { g, f };
    }
    if (Math.abs(k - rolled) < 0.004 && k > 0) return;
    rolled = k;
    roll.g.gain.setTargetAtTime(k * 0.55, c.currentTime, 0.05);
    roll.f.frequency.setTargetAtTime(180 + k * 420, c.currentTime, 0.05);
  },
  good: () => (bar(587, 0.15), bar(880, 0.15, 0.1)),
  oops: () => (bar(392, 0.11), bar(349, 0.11, 0.13)),
  done: () => [523, 659, 784, 1047].forEach((f, i) => bar(f, 0.15, i * 0.11)),
  begin: () => (bar(440, 0.12), bar(659, 0.14, 0.09)),
};
