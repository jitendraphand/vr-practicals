// Small sounds made on the spot with Web Audio.
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

/** Browsers allow sound only after a press, so this is called from one. */
export function wakeSound() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    ctx = null;
  }
}

function burst(seconds: number, freq: number, gain: number, attack = 0.005) {
  if (!ctx || ctx.state !== 'running') return;
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.9;
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t + seconds);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + seconds + 0.02);
}

export const sound = {
  slip: () => burst(0.5, 900, 0.35, 0.03),
  thud: (speed: number) => burst(0.14, 170, Math.min(0.9, 0.25 + speed * 0.5)),
  place: () => burst(0.07, 420, 0.35),
  key: () => burst(0.03, 2200, 0.12),
};
