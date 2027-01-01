import type { Interactor, Grabbable } from './input.ts';
import type { Setting } from './lab/layout.ts';
import type { Action, Kind, Sheet } from './sheet.ts';

/** Where the panels stand in the headset, in metres, and how large they are. */
export interface Places {
  guide: { at: [number, number, number]; scale: number };
  /** The table on its stand. Left out when the apparatus shows the results itself. */
  register: boolean;
  moving: { at: [number, number, number]; scale: number };
}

/** All that the shared base needs from a practical. Write one of these and it runs in the headset and on a phone. */
export interface Practical {
  /** What it needs in the middle of the room. */
  setting: Setting;
  places: Places;
  /** What can be picked up or moved. */
  things: Grabbable[];
  /** A scale to show magnified on the touch card: its picture, and the reading to centre on. */
  scale?: { picture: HTMLCanvasElement; hCm: number };
  /** The student has pressed Begin. */
  readonly begun: boolean;
  /** True while walking off would wrench something out of place. */
  readonly busy: boolean;
  /** Puts the apparatus out, or clears it away for another practical. */
  show(on: boolean): void;
  /** Who is holding this thing, if anyone. */
  holder: (item: Grabbable) => Interactor | null;
  /** A button was pressed. Returns true if it did something. */
  act(a: Action): boolean;
  /** kind: how the student is working. heard: whether this line has been read to its end, or null when there is no voice. */
  update(dt: number, kind: Kind, heard: (say: string) => boolean | null): void;
  /** Points the flat-screen camera at some part of the apparatus. */
  look(where: string): void;
  /** What to show now: the one next step, the table, and the card to type or answer on. */
  sheet(): Sheet;
}
