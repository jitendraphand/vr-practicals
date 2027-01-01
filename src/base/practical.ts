import type { Grabbable } from './input.ts';
import type { Action, Sheet } from './sheet.ts';

/** All that the shared base needs from a practical. Write one of these and it runs in the headset and on a phone. */
export interface Practical {
  /** What can be picked up or moved. */
  things: Grabbable[];
  /** A scale to show magnified on the touch card: its picture, and the reading to centre on. */
  scale?: { picture: HTMLCanvasElement; hCm: number };
  /** A button was pressed. Returns true if it did something. */
  act(a: Action): boolean;
  update(dt: number): void;
  /** What to show now: the one next step, the table, and the card to type or answer on. */
  sheet(): Sheet;
}
