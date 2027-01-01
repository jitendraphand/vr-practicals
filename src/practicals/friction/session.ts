// The record sheet: which reading comes next, what the student typed, and the marks.
// It knows nothing about three.js, so a whole practical can be replayed in a unit test.

import { DigitEntry, type Action, type Sheet, type Tone, type Work } from '../../base/sheet.ts';
import { BASE_CM, type BenchMu, type BlockState, type SlipEvent, type Surface } from './physics.ts';
import { TEXT as T } from './content.ts';

export interface BenchView {
  hCm: number;
  block: BlockState;
  surface: Surface;
  loadG: number;
  raising: boolean;
}

interface Row {
  surface: Surface;
  loadG: number;
  h: number | null;
  mu: number | null;
  /** What the scale really showed when h was typed. */
  hActual: number;
  hMark: number;
  muMark: number;
}

const plan = (): Row[] =>
  (
    [
      ['wood', 0],
      ['wood', 0],
      ['wood', 0],
      ['wood', 50],
      ['wood', 100],
      ['sandpaper', 0],
    ] as [Surface, number][]
  ).map(([surface, loadG]) => ({ surface, loadG, h: null, mu: null, hActual: 0, hMark: 0, muMark: 0 }));

/** How far the plane may be from the slip point for the reading still to count. */
const DRIFT_CM = 1.5;

export class FrictionSession {
  rows = plan();
  phase: 'readings' | 'mean' | 'questions' | 'result' = 'readings';
  mean: number | null = null;
  meanMark = 0;
  picked: (number | null)[] = [null, null, null];
  question = 0;
  trueMu: () => BenchMu;

  private entry = new DigitEntry(1, 3);
  private field: 'h' | 'mu' = 'h';
  private tries = 0;
  private looked = false;
  private slipAt: number | null = null;
  private trouble: 'rushed' | 'setup' | null = null;
  private flash: { text: string; tone: Tone } | null = null;
  private view: BenchView = { hCm: 0, block: 'off', surface: 'wood', loadG: 0, raising: false };

  constructor(trueMu: () => BenchMu) {
    this.trueMu = trueMu;
  }

  get rowIndex() {
    const i = this.rows.findIndex((r) => r.mu === null);
    return i < 0 ? this.rows.length : i;
  }
  private get row() {
    return this.rows[Math.min(this.rowIndex, this.rows.length - 1)];
  }

  // ---- what the bench tells us ----

  observe(v: BenchView) {
    this.view = v;
  }
  placed() {
    this.slipAt = null;
    this.trouble = null;
    this.flash = null;
  }
  slipped(e: SlipEvent) {
    if (this.phase !== 'readings') return;
    this.flash = null;
    this.slipAt = e.hCm;
    const match = this.view.surface === this.row.surface && this.view.loadG === this.row.loadG;
    this.trouble = !match ? 'setup' : e.rushed ? 'rushed' : null;
  }
  say(text: string, tone: Tone = 'warn') {
    this.flash = { text, tone };
  }

  get drift() {
    return this.slipAt === null ? 0 : Math.abs(this.view.hCm - this.slipAt);
  }
  /** True while the scale shows a slip point that may be written down. */
  get canRead() {
    return this.phase === 'readings' && this.field === 'h' && this.slipAt !== null && !this.trouble && this.drift <= DRIFT_CM;
  }
  get entryOpen() {
    return this.phase === 'mean' || (this.phase === 'readings' && (this.field === 'mu' || this.canRead));
  }

  // ---- what the student presses ----

  act(a: Action): boolean {
    if (a.startsWith('key:')) return this.key(a.slice(4));
    if (a.startsWith('pick:') && this.phase === 'questions' && this.picked[this.question] === null) {
      this.picked[this.question] = Number(a.slice(5));
      return true;
    }
    if (a === 'next' && this.phase === 'questions' && this.picked[this.question] !== null) {
      if (this.question < 2) this.question++;
      else this.phase = 'result';
      return true;
    }
    if (a === 'redo' && this.canRedo) {
      if (this.phase === 'readings' && this.field === 'mu') this.openField('h', 1, 3);
      else {
        const last = this.rows[this.rowIndex - 1];
        last.h = last.mu = null;
        last.hMark = last.muMark = 0;
        this.phase = 'readings';
        this.openField('h', 1, 3);
      }
      this.row.h = null;
      this.slipAt = null;
      this.flash = null;
      return true;
    }
    return false;
  }

  get canRedo() {
    return (this.phase === 'readings' && (this.field === 'mu' || this.rowIndex > 0)) || this.phase === 'mean';
  }

  private openField(f: 'h' | 'mu', decimals: number, max: number) {
    this.field = f;
    this.entry = new DigitEntry(decimals, max);
    this.tries = 0;
    this.looked = false;
  }

  private key(k: string): boolean {
    if (!this.entryOpen) return false;
    if (k !== 'ok') {
      this.entry.press(k);
      return true;
    }
    if (this.entry.empty) return false;
    const value = this.entry.value;
    if (this.phase === 'mean') this.enterMean(value);
    else if (this.field === 'h') this.enterHeight(value);
    else this.enterMu(value);
    return true;
  }

  private enterHeight(h: number) {
    const actual = this.view.hCm;
    const off = Math.abs(h - actual);
    if (off > 2 && !this.looked) {
      this.looked = true;
      this.entry.digits = '';
      this.say(T.note.lookAgain);
      return;
    }
    const r = this.row;
    r.h = h;
    r.hActual = actual;
    r.hMark = off <= 0.5 ? 0.5 : 0;
    this.openField('mu', 2, 3);
    this.say(T.note.mu(h.toFixed(1)), 'good');
  }

  private enterMu(mu: number) {
    const r = this.row;
    const right = r.h! / BASE_CM;
    if (Math.abs(mu - right) <= 0.0101) {
      r.muMark = this.tries === 0 ? 0.5 : 0.25;
      this.finishRow(mu, T.note.saved, 'good');
    } else if (this.tries === 0) {
      this.tries = 1;
      this.entry.digits = '';
      this.say(T.note.muAgain(r.h!.toFixed(1)));
    } else {
      const shown = Math.round(right * 100) / 100;
      this.finishRow(shown, T.note.muGiven(r.h!.toFixed(1), shown.toFixed(2)), 'info');
    }
  }

  private finishRow(mu: number, text: string, tone: Tone) {
    this.row.mu = mu;
    this.slipAt = null;
    if (this.rowIndex >= this.rows.length) {
      this.phase = 'mean';
      this.openField('mu', 2, 3);
      this.say(T.note.mean, 'good');
    } else {
      this.openField('h', 1, 3);
      this.say(text, tone);
    }
  }

  get sum() {
    return this.rows.slice(0, 5).reduce((t, r) => t + (r.mu ?? 0), 0);
  }

  private enterMean(m: number) {
    const right = this.sum / 5;
    if (Math.abs(m - right) <= 0.0101) this.meanMark = this.tries === 0 ? 1 : 0.5;
    else if (this.tries === 0) {
      this.tries = 1;
      this.entry.digits = '';
      this.say(T.note.meanAgain);
      return;
    }
    this.mean = this.meanMark ? m : Math.round(right * 100) / 100;
    this.phase = 'questions';
    this.say(this.meanMark ? T.note.questions : T.note.meanGiven(this.mean.toFixed(2)), 'info');
  }

  // ---- marks: 3 for readings, 4 for calculations, 3 for questions ----

  get marks() {
    const readings = this.rows.reduce((t, r) => t + r.hMark, 0);
    const calc = this.rows.reduce((t, r) => t + r.muMark, 0) + this.meanMark;
    const answers = this.picked.filter((p, i) => p === T.questions[i].answer).length;
    return { readings, calc, answers, total: readings + calc + answers };
  }

  // ---- what to show ----

  /** Which of the six steps the student is on, counted from 0. */
  get step(): number {
    if (this.phase !== 'readings') return 6;
    if (this.field === 'mu') return 5;
    const v = this.view;
    if (this.slipAt !== null) return this.canRead ? (v.raising ? 3 : 4) : 0;
    if (v.block === 'resting') return v.hCm > 1.5 || v.raising ? 2 : this.setupOk ? 2 : 1;
    return v.hCm > 1.5 ? 0 : 1;
  }
  private get setupOk() {
    return this.view.surface === this.row.surface && this.view.loadG === this.row.loadG;
  }

  private note(): { text: string; tone: Tone } {
    const n = T.note;
    const v = this.view;
    if (this.phase === 'result') return { text: n.done, tone: 'good' };
    if (this.phase === 'readings' && this.field === 'h' && this.slipAt !== null) {
      if (this.trouble === 'setup') return { text: n.wrongSetup, tone: 'warn' };
      if (this.trouble === 'rushed') return { text: n.rushed, tone: 'warn' };
      if (this.drift > DRIFT_CM) return { text: n.past(this.drift.toFixed(1)), tone: 'warn' };
      return this.flash ?? { text: n.slipped, tone: 'good' };
    }
    if (this.flash) return this.flash;
    if (this.phase === 'mean') return { text: n.mean, tone: 'info' };
    if (this.phase === 'questions') return { text: n.questions, tone: 'info' };
    const load = T.load(this.row.loadG).toLowerCase();
    if (v.surface !== this.row.surface) return { text: this.row.surface === 'sandpaper' ? n.needSand : n.needWood, tone: 'info' };
    if (v.block === 'resting') {
      if (v.loadG !== this.row.loadG) return { text: n.needLoad(load), tone: 'info' };
      return { text: v.raising ? n.raising : n.raise, tone: 'info' };
    }
    if (v.hCm > 1.5) return { text: n.flat, tone: 'info' };
    return { text: n.place(load), tone: 'info' };
  }

  private work(): Work {
    if (this.phase === 'questions') {
      const q = T.questions[this.question];
      const picked = this.picked[this.question];
      return {
        kind: 'choice',
        title: T.question(this.question + 1),
        question: q.q,
        options: q.options,
        picked,
        correct: picked === null ? null : q.answer,
        explain: picked === null ? '' : q.explain,
        next: this.question < 2 ? T.next : T.finish,
      };
    }
    if (this.phase === 'result') {
      const real = this.trueMu().wood.s;
      const pct = (Math.abs(this.mean! - real) / real) * 100;
      const m = this.marks;
      const f = (x: number) => String(Math.round(x * 100) / 100);
      return {
        kind: 'result',
        title: T.result.title,
        score: `${f(m.total)} / 10`,
        lines: [
          { label: T.result.mean, value: this.mean!.toFixed(2) },
          { label: T.result.real, value: real.toFixed(2) },
          { label: T.result.error, value: `${pct.toFixed(1)}%` },
          { label: T.result.readings, value: `${f(m.readings)} / 3` },
          { label: T.result.calc, value: `${f(m.calc)} / 4` },
          { label: T.result.answers, value: `${m.answers} / 3` },
        ],
        summary: T.result.summary(pct),
        next: T.again,
      };
    }
    const k = T.keypad;
    const n = this.rowIndex + 1;
    if (this.phase === 'mean')
      return { kind: 'keypad', label: k.mean, help: k.meanHelp(this.sum.toFixed(2)), value: this.entry.text, unit: '', enabled: true };
    if (this.field === 'mu')
      return { kind: 'keypad', label: k.mu(n), help: k.muHelp, value: this.entry.text, unit: '', enabled: true };
    return { kind: 'keypad', label: k.h(n), help: this.canRead ? k.hHelp : k.hWait, value: this.entry.text, unit: 'cm', enabled: this.canRead };
  }

  sheet(): Sheet {
    const step = this.step;
    return {
      title: T.title,
      method: T.method,
      steps: T.steps.map((text, i) => ({ text, state: i < step ? 'done' : i === step ? 'now' : 'todo' })),
      note: this.note(),
      table: {
        cols: T.cols,
        rows: this.rows.map((r, i) => [
          String(i + 1),
          T.surface[r.surface],
          T.load(r.loadG),
          r.h === null ? '' : r.h.toFixed(1),
          r.h === null ? '' : BASE_CM.toFixed(1),
          r.mu === null ? '' : r.mu.toFixed(2),
        ]),
        now: this.phase === 'readings' ? this.rowIndex : -1,
        foot: this.mean === null ? T.foot : `Mean μ, wood on wood = ${this.mean.toFixed(2)}`,
      },
      work: this.work(),
      canRedo: this.canRedo,
    };
  }
}
