import type { Grabbable } from './input.ts';
import type { Action, Sheet } from './sheet.ts';

/** All that the shared base needs from a practical. Write one of these and it runs in the headset and on a phone. */
export interface Practical {
  /** What can be picked up or moved. */
  things: Grabbable[];
  /** A button was pressed. Returns true if it did something. */
  act(a: Action): boolean;
  update(dt: number): void;
  /** What to show now: steps, a line of help, the table, and the place to type or answer. */
  sheet(): Sheet;
}
