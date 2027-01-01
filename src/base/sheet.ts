// What a practical shows the student, described once as plain data.
// The same sheet is drawn on panels inside the headset (base/ui) and as an ordinary web page on a phone or
// laptop (base/ui/dom.ts). A new practical only has to produce a Sheet.

export type Tone = 'info' | 'good' | 'warn';
/** How the student is working, so that the words can say "pinch", "hold the trigger" or "drag". */
export type Kind = 'hand' | 'controller' | 'pointer';

/** The one thing to do now. Everything else on show is for looking up. */
export interface Now {
  /** Where we are, such as "Reading 2 of 6". */
  label: string;
  title: string;
  detail: string;
  tone: Tone;
  /** The name of the clip to read aloud. */
  say: string;
  /** Show the whole text, as captions, instead of a short hint. */
  long?: boolean;
}

/** What should glow on the bench, and where it should go. The practical decides what the names mean. */
export interface Cue {
  thing: string;
  to: string;
}

export interface Welcome {
  kind: 'welcome';
  kicker: string;
  title: string;
  text: string;
  facts: [string, string][];
  /** Which small drawing goes with it. */
  picture: 'slope' | 'slides';
  next: string;
  /** Another practical to go to instead: its action and its name. */
  other: [Action, string];
}
export interface Keypad {
  kind: 'keypad';
  label: string;
  help: string;
  value: string;
  unit: string;
  empty: boolean;
  /** Show the magnified scale beside the keys. */
  lens: boolean;
  /** The sum to work out, when there is one. */
  sum: string;
}
export interface Choice {
  kind: 'choice';
  title: string;
  question: string;
  options: string[];
  picked: number | null;
  correct: number | null;
  verdict: string;
  explain: string;
  /** Empty when the lesson goes on by itself. */
  next: string;
}
export interface Result {
  kind: 'result';
  kicker: string;
  title: string;
  score: number;
  of: number;
  marks: { label: string; got: number; of: number }[];
  /** The readings on a number line, with the true value. */
  line: { values: number[]; mean: number; real: number; from: number; to: number; meanLabel: string; realLabel: string };
  summary: string;
  next: string;
}
/** Several things measured the same way, as bars side by side. */
export interface Compare {
  kind: 'compare';
  title: string;
  cols: [string, string, string];
  rows: { name: string; color: string; value: number; time: number }[];
  again: string;
  next: string;
}
/** How a quiz went, idea by idea. */
export interface Ideas {
  kind: 'ideas';
  kicker: string;
  title: string;
  summary: string;
  score: number;
  of: number;
  ideas: { name: string; note: string; right: boolean }[];
  next: string;
  other: [Action, string];
}
export type Card = Welcome | Keypad | Choice | Result | Compare | Ideas;

export interface Sheet {
  title: string;
  method: string;
  now: Now;
  progress: { done: number; total: number };
  cue: Cue | null;
  steps: { text: string; state: 'done' | 'now' | 'todo' }[];
  table: { title: string; cols: string[]; rows: string[][]; now: number; foot: string; result: string };
  /** The touch card, shown only while there is something to type, answer or read. */
  card: Card | null;
  canRedo: boolean;
  redo: string;
  recentre: string;
  /** For a lesson that plays by itself: ways to go back a step or on to the next one. */
  nav?: { back: boolean; next: string };
}

/** Everything a button can ask for: 'begin', 'key:7', 'key:del', 'key:ok', 'pick:1', 'next', 'redo'. The base adds 'recentre', 'again', 'voice', 'smooth' and 'shade'. */
export type Action = string;

/** Types digits from the right, like a shop's card machine, so nobody has to press a decimal point. */
export class DigitEntry {
  digits = '';
  decimals: number;
  max: number;
  constructor(decimals: number, max: number) {
    this.decimals = decimals;
    this.max = max;
  }
  press(key: string) {
    if (key === 'del') this.digits = this.digits.slice(0, -1);
    else if (/^\d$/.test(key) && this.digits.length < this.max) this.digits = (this.digits + key).replace(/^0+(?=\d)/, '');
  }
  get empty() {
    return this.digits === '' || Number(this.digits) === 0;
  }
  get value() {
    return Number(this.digits || '0') / 10 ** this.decimals;
  }
  get text() {
    return this.value.toFixed(this.decimals);
  }
}
