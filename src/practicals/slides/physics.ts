// A ball rolling down a slide whose surface holds it back. No graphics here, so it can be tested on its own.
//
// The friction value k says how strongly a surface holds back a ball that rolls on it: it pushes back with k times the
// force between the ball and the slide. A solid ball that rolls without slipping then gains speed at
//   a = (5/7) g (sin θ − k cos θ)
// so a higher value always means a longer time, and the time follows from the value. Nothing is made up for show.
// (This is rolling resistance. It is not the μ of a sliding block, which the other practical measures.)
import { SLIDES } from '../../base/lab/layout.ts';

const G = 9.81;
/** Metres from the gate to the finish line, measured along the slide. */
export const RUN = 2.0;
export const BALL_R = 0.06;

export interface Surface {
  id: 'marble' | 'wood' | 'rubber' | 'coir' | 'gravel' | 'ice';
  name: string;
  k: number;
}

export const gain = (k: number, tilt = SLIDES.tilt) => Math.max(0, (5 / 7) * G * (Math.sin(tilt) - k * Math.cos(tilt)));
/** Seconds from the gate to the finish line. */
export const timeFor = (k: number, run = RUN, tilt = SLIDES.tilt) => {
  const a = gain(k, tilt);
  return a ? Math.sqrt((2 * run) / a) : Infinity;
};
/** How far along the ball is, t seconds after the gate drops. Past the line it runs into a soft stop. */
export function along(k: number, t: number): number {
  if (t <= 0) return 0;
  const end = timeFor(k);
  if (t <= end) return 0.5 * gain(k) * t * t;
  const v = gain(k) * end;
  const room = 0.1;
  return RUN + room * (1 - Math.exp((-v * (t - end)) / room));
}
