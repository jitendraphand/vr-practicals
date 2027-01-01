// The physics of the inclined-plane method, with no graphics in it, so that it can be tested on its own.
//
// A block on a plane tilted by θ starts to slide when  tan θ > μs.
// With a fixed base b and the height h read on the scale above it,  tan θ = h / b,  so  μs = h / b.

import type { Rand } from '../../base/random.ts';

export type { Rand };
export { seeded } from '../../base/random.ts';

export const G = 9.81;
export const BASE_CM = 50;
export const MAX_ANGLE = (39.8 * Math.PI) / 180;
/** Position of the block's centre along the plane, in metres from the hinge. */
export const START_S = 0.42;
export const STOP_S = 0.1;

export type Surface = 'wood' | 'sandpaper';

export interface Mu { s: number; k: number }
export type BenchMu = Record<Surface, Mu>;

/** Every new bench gets its own friction values, so an answer cannot be remembered from last time. */
export function makeBench(rand: Rand): BenchMu {
  const between = (lo: number, hi: number) => lo + (hi - lo) * rand();
  const wood = between(0.34, 0.46);
  const sand = between(0.58, 0.72);
  return { wood: { s: wood, k: wood * 0.72 }, sandpaper: { s: sand, k: sand * 0.78 } };
}

/** The same surfaces never grip exactly alike twice: about 2.5% spread, never more than 5%. */
export function placementFactor(rand: Rand): number {
  const gauss = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  return 1 + Math.max(-0.05, Math.min(0.05, gauss * 0.025));
}

/** Raising the plane in a hurry shakes the block loose early. Below 9° a second there is no effect. */
export function disturbance(degPerSec: number): number {
  return Math.max(0, Math.min(0.2, (degPerSec - 9) / 40));
}

export const heightCm = (theta: number) => BASE_CM * Math.tan(theta);

export type BlockState = 'off' | 'resting' | 'sliding' | 'stopped';
export interface SlipEvent { theta: number; hCm: number; rushed: boolean }

export class InclineModel {
  theta = 0;
  target = 0;
  surface: Surface = 'wood';
  block: BlockState = 'off';
  s = START_S;
  v = 0;
  mu: BenchMu;
  onSlip: (e: SlipEvent) => void = () => {};
  onStop: (speed: number) => void = () => {};
  private factor = 1;
  private rate = 0;
  private rand: Rand;

  constructor(rand: Rand) {
    this.rand = rand;
    this.mu = makeBench(rand);
  }

  newBench() {
    this.mu = makeBench(this.rand);
  }

  place(s: number) {
    this.s = Math.max(STOP_S + 0.02, Math.min(0.62, s));
    this.v = 0;
    this.factor = placementFactor(this.rand);
    this.block = 'resting';
  }

  lift() {
    this.block = 'off';
    this.v = 0;
  }

  /** How fast the plane is rising, smoothed. */
  get degPerSec() {
    return this.rate;
  }

  /** The friction coefficient this placement of the block will really show. */
  get muNow() {
    return this.mu[this.surface].s * this.factor;
  }

  step(dt: number) {
    if (dt <= 0) return;
    const before = this.theta;
    // The plane follows the hand with a little inertia and can never jump.
    const want = Math.max(0, Math.min(MAX_ANGLE, this.target));
    let d = (want - before) * (1 - Math.exp(-dt / 0.06));
    const cap = ((40 * Math.PI) / 180) * dt;
    d = Math.max(-cap, Math.min(cap, d));
    this.theta = before + d;
    const degPerSec = (((this.theta - before) / dt) * 180) / Math.PI;
    this.rate += (degPerSec - this.rate) * (1 - Math.exp(-dt / 0.15));

    const tan = Math.tan(this.theta);
    if (this.block === 'resting') {
      const shake = disturbance(this.rate);
      if (tan > this.muNow * (1 - shake)) {
        this.block = 'sliding';
        this.onSlip({ theta: this.theta, hCm: heightCm(this.theta), rushed: shake > 0.03 });
      }
    } else if (this.block === 'sliding') {
      const a = G * (Math.sin(this.theta) - this.mu[this.surface].k * Math.cos(this.theta));
      this.v = Math.max(0, this.v + a * dt);
      this.s -= this.v * dt;
      if (this.s <= STOP_S) {
        this.s = STOP_S;
        const speed = this.v;
        this.v = 0;
        this.block = 'stopped';
        this.onStop(speed);
      } else if (this.v === 0 && a < 0) {
        this.block = 'stopped';
        this.onStop(0);
      }
    }
  }
}
