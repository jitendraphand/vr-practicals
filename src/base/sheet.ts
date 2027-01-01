// What a practical shows the student, described once as plain data.
// The same sheet is drawn on panels inside the headset (panel3d.ts) and as an ordinary web page
// on a phone or laptop (paneldom.ts). A new practical only has to produce a Sheet.

export type Tone = 'info' | 'good' | 'warn';

export interface Keypad {
  kind: 'keypad';
  label: string;
  help: string;
  value: string;
  unit: string;
  enabled: boolean;
}
export interface Choice {
  kind: 'choice';
  title: string;
  question: string;
  options: string[];
  picked: number | null;
  correct: number | null;
  explain: string;
  next: string;
}
export interface Result {
  kind: 'result';
  title: string;
  score: string;
  lines: { label: string; value: string }[];
  summary: string;
  next: string;
}
export type Work = Keypad | Choice | Result;

export interface Sheet {
  title: string;
  method: string;
  steps: { text: string; state: 'done' | 'now' | 'todo' }[];
  note: { text: string; tone: Tone };
  table: { cols: string[]; rows: string[][]; now: number; foot: string };
  work: Work;
  canRedo: boolean;
}

/** Everything a button can ask for: 'key:7', 'key:del', 'key:ok', 'pick:1', 'next', 'redo', 'recentre'. */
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
