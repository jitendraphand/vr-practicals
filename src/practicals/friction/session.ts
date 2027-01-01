// The record sheet: which reading comes next, what the student typed, and the marks.
// It knows nothing about three.js, so a whole practical can be replayed in a unit test.

import { DigitEntry, type Action, type Card, type Cue, type Kind, type Sheet, type Tone } from '../../base/sheet.ts';
import { BASE_CM, type BenchMu, type BlockState, type SlipEvent, type Surface } from './physics.ts';
import { TEXT as T } from './content.ts';

export interface BenchView {
  hCm: number;
  block: BlockState;
  surface: Surface;
  loadG: number;
  raising: boolean;
  /** The plane is rising fast enough to shake the block. */
  fast?: boolean;
  /** What the student is holding, and whether letting go now would put it in place. */
  held?: string | null;
  fits?: boolean;
}

type Words = { title: string; detail: string; say: string };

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
  /** False while the welcome card is up. Simply starting to work also puts it away. */
  begun = false;
  /** Hands, controllers or a touch screen. It only changes the words. */
  kind: Kind = 'pointer';

  private entry = new DigitEntry(1, 3);
  private field: 'h' | 'mu' = 'h';
  private tries = 0;
  private looked = false;
  private slipAt: number | null = null;
  private trouble: 'rushed' | 'setup' | null = null;
  private flash: (Words & { tone: Tone }) | null = null;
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
    // Praise, and a note about the set-up, have done their work once the student has acted on them.
    const was = this.view;
    if (this.phase === 'readings' && this.field === 'h' && this.slipAt === null && this.flash)
      if ((this.flash.tone !== 'warn' && v.hCm < 0.8) || (this.flash.tone === 'warn' && v.block !== was.block)) this.flash = null;
    this.view = v;
  }
  placed() {
    this.begun = true;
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
  tell(words: Words, tone: Tone = 'warn') {
    this.flash = { ...words, tone };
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
    if (a === 'begin' && !this.begun) return (this.begun = true);
    if (a.startsWith('key:')) return this.key(a.slice(4));
    if (a.startsWith('pick:') && this.phase === 'questions' && this.picked[this.question] === null) {
      this.picked[this.question] = Number(a.slice(5));
      this.flash = null;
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
      this.tell(T.oops.lookAgain);
      return;
    }
    const r = this.row;
    r.h = h;
    r.hActual = actual;
    r.hMark = off <= 0.5 ? 0.5 : 0;
    this.openField('mu', 2, 3);
    this.flash = null;
  }

  private enterMu(mu: number) {
    const r = this.row;
    const right = r.h! / BASE_CM;
    if (Math.abs(mu - right) <= 0.0101) {
      r.muMark = this.tries === 0 ? 0.5 : 0.25;
      this.finishRow(mu, T.good.saved(this.rowIndex + 1), 'good');
    } else if (this.tries === 0) {
      this.tries = 1;
      this.entry.digits = '';
      this.tell(T.oops.muAgain(r.h!.toFixed(1)));
    } else {
      const shown = Math.round(right * 100) / 100;
      this.finishRow(shown, T.oops.muGiven(r.h!.toFixed(1), shown.toFixed(2)), 'info');
    }
  }

  private finishRow(mu: number, words: Words, tone: Tone) {
    this.row.mu = mu;
    this.slipAt = null;
    if (this.rowIndex >= this.rows.length) {
      this.phase = 'mean';
      this.openField('mu', 2, 3);
      this.flash = null;
      if (tone === 'info') this.tell(words, tone);
    } else {
      this.openField('h', 1, 3);
      this.tell(words, tone);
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
      this.tell(T.oops.meanAgain);
      return;
    }
    this.mean = this.meanMark ? m : Math.round(right * 100) / 100;
    this.phase = 'questions';
    this.flash = null;
    if (!this.meanMark) this.tell(T.oops.meanGiven(this.mean.toFixed(2)), 'info');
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

  /** The one thing to do now, and what should glow on the bench while it is being done. */
  private next(): { words: Words; tone: Tone; cue: Cue | null } {
    const n = T.now;
    const k = this.kind;
    const v = this.view;
    const info = (words: Words, thing?: string, to?: string) => ({ words, tone: 'info' as Tone, cue: thing ? { thing, to: to! } : null });
    const warn = (words: Words, thing?: string, to?: string) => ({ ...info(words, thing, to), tone: 'warn' as Tone });
    if (this.phase === 'result') return { ...info(n.done(k)), tone: 'good' };
    if (this.phase === 'questions') return this.flash ? { words: this.flash, tone: this.flash.tone, cue: null } : info(n.questions(k));
    if (this.phase === 'mean') return this.flash ? { words: this.flash, tone: this.flash.tone, cue: null } : info(n.mean(k));
    if (this.field === 'mu') return this.flash ? { words: this.flash, tone: this.flash.tone, cue: null } : info(n.mu(k, this.row.h!.toFixed(1)));

    if (this.slipAt !== null) {
      if (this.trouble === 'setup') return warn(T.oops.setup, 'handle', 'down');
      if (this.trouble === 'rushed') return warn(T.oops.rushed, 'handle', 'down');
      if (this.drift > DRIFT_CM) return warn(T.oops.past(this.drift.toFixed(1)), 'handle', 'down');
      if (v.raising) return { ...info(n.slipped(k)), tone: 'good' };
      return this.flash ? { words: this.flash, tone: this.flash.tone, cue: { thing: 'scale', to: 'read' } } : info(n.read(k), 'scale', 'read');
    }
    const row = this.row;
    const up = v.hCm > 0.8;
    const job = (): { words: Words; tone: Tone; cue: Cue | null } => {
      if (v.held && v.fits) return { ...info(n.drop(k), v.held, 'here'), tone: 'good' };
      const ready = v.block === 'resting' && this.setupOk;
      if (v.raising && v.block === 'resting' && up) {
        if (!this.setupOk) return warn(T.oops.setup, 'handle', 'down');
        return v.fast ? warn(n.tooFast(k), 'handle', 'slow') : info(n.raising(k), 'handle', 'up');
      }
      if (ready) return info(n.raise(k), 'handle', 'up');
      if (up) return info(n.flat(k), 'handle', 'down');
      if (v.surface !== row.surface) {
        if (v.block !== 'off' && v.held !== 'block') return info(n.blockOff(k), 'block', 'tray');
        return row.surface === 'sandpaper' ? info(n.sand(k), 'sandpaper', 'plane') : info(n.unsand(k), 'sandpaper', 'tray');
      }
      if (v.loadG < row.loadG && v.held !== 'block') return info(n.add(k, row.loadG), 'weight', 'block');
      if (v.loadG > row.loadG && v.held !== 'block') return info(n.unload(k), 'weight', 'tray');
      return info(n.place(k), 'block', 'start');
    };
    const now = job();
    return this.flash ? { words: this.flash, tone: this.flash.tone, cue: now.cue } : now;
  }

  /** The name of what should be read aloud now. */
  private say(words: Words): string {
    if (!this.begun) return 'welcome';
    if (this.phase === 'questions') {
      const n = this.question + 1;
      const picked = this.picked[this.question];
      if (picked !== null) return `${picked === T.questions[this.question].answer ? 'right' : 'wrong'}${n}`;
      return this.flash?.say ?? `question${n}`;
    }
    if (this.phase === 'result') return `result.${this.off <= 2 ? 'superb' : this.off <= 5 ? 'careful' : 'start'}`;
    return words.say;
  }
  /** How far the student's mean is from the true value, in percent. */
  private get off() {
    const real = this.trueMu().wood.s;
    return (Math.abs(this.mean! - real) / real) * 100;
  }

  private label(): string {
    if (this.phase === 'mean') return T.label.mean;
    if (this.phase === 'questions') return T.label.question(this.question + 1);
    if (this.phase === 'result') return T.label.result;
    const r = this.row;
    return T.label.reading(this.rowIndex + 1, T.surface[r.surface], r.loadG);
  }

  private card(): Card | null {
    if (!this.begun) return { kind: 'welcome', ...T.welcome };
    if (this.phase === 'questions') {
      const q = T.questions[this.question];
      const picked = this.picked[this.question];
      return {
        kind: 'choice',
        title: T.label.question(this.question + 1),
        question: q.q,
        options: q.options,
        picked,
        correct: picked === null ? null : q.answer,
        verdict: picked === null ? '' : picked === q.answer ? T.right : T.wrong,
        explain: picked === null ? '' : q.explain,
        next: this.question < 2 ? T.next : T.finish,
      };
    }
    if (this.phase === 'result') {
      const real = this.trueMu().wood.s;
      const pct = this.off;
      const m = this.marks;
      const R = T.result;
      return {
        kind: 'result',
        kicker: R.kicker,
        title: R.title(pct),
        score: m.total,
        of: 10,
        marks: [
          { label: R.readings, got: m.readings, of: 3 },
          { label: R.calc, got: m.calc, of: 4 },
          { label: R.answers, got: m.answers, of: 3 },
        ],
        line: { values: this.rows.slice(0, 5).map((r) => r.mu!), mean: this.mean!, real, from: 0.3, to: 0.5, meanLabel: R.mean, realLabel: R.real },
        summary: R.summary(pct),
        next: R.again,
      };
    }
    const k = T.keypad;
    const e = { kind: 'keypad' as const, value: this.entry.text, empty: this.entry.digits === '' };
    if (this.phase === 'mean') return { ...e, label: k.mean, help: k.meanHelp, unit: '', lens: false, sum: k.meanSum(this.sum.toFixed(2)) };
    if (this.field === 'mu') return { ...e, label: k.mu, help: k.muHelp, unit: '', lens: false, sum: k.muSum(this.row.h!.toFixed(1)) };
    // The keys wait until the handle is let go, so that the card never appears under a busy hand.
    return this.canRead && !this.view.raising ? { ...e, label: k.h, help: k.hHelp, unit: 'cm', lens: true, sum: '' } : null;
  }

  sheet(): Sheet {
    const step = this.step;
    const { words, tone, cue } = this.next();
    const done = this.rowIndex + (this.mean === null ? 0 : 1) + this.picked.filter((p) => p !== null).length;
    return {
      title: T.title,
      method: T.method,
      now: { label: this.label(), title: words.title, detail: words.detail, tone, say: this.say(words) },
      progress: { done, total: this.rows.length + 1 + T.questions.length },
      cue: this.begun ? cue : null,
      steps: T.steps.map((text, i) => ({ text, state: i < step ? 'done' : i === step ? 'now' : 'todo' })),
      table: {
        title: T.table,
        cols: T.cols,
        rows: this.rows.map((r, i) => [
          String(i + 1),
          T.surface[r.surface],
          T.load(r.loadG),
          r.h === null ? '' : r.h.toFixed(1),
          r.h === null ? '' : BASE_CM.toFixed(1),
          r.mu === null ? '' : r.mu.toFixed(2),
        ]),
        now: this.phase === 'readings' && this.begun ? this.rowIndex : -1,
        foot: T.foot,
        result: this.mean === null ? '' : T.tableResult(this.mean.toFixed(2)),
      },
      card: this.card(),
      canRedo: this.canRedo,
      redo: this.phase === 'readings' && this.field === 'mu' ? T.redoNow : T.redo,
      recentre: T.recentre,
    };
  }
}
