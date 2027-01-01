// The lesson from the first question to the last case, as plain data: which step it is, what has been answered, and when
// to go on. The voice sets the pace. With the voice off, each step stays long enough to be read.
import type { Action, Card, Cue, Sheet, Tone } from '../../base/sheet.ts';
import { CASES, ICE, PARTS, ROUGHEST, STEPS, SURFACES, TEXT as T, WHATIF, type Scene } from './content.ts';
import { timeFor } from './physics.ts';

const index = (id: string) => STEPS.findIndex((s) => s.id === id);
const RACE = index('race2');
const LAST_TIME = Math.max(...SURFACES.map((s) => timeFor(s.k)));
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
/** A breath between one step and the next. */
const PAUSE = 0.9;
/** Seconds of looking through the lens that make a proper look. */
const LOOK = 3;

/** What the scene should look like at this moment. */
export interface Look {
  scene: Scene;
  step: string;
  /** Seconds since the step began. */
  t: number;
  /** Seconds since the gate dropped. Below zero the balls are waiting. */
  race: number;
  arrows: 'none' | 'friction' | 'both';
  /** Whether the friction values are lit on the board. */
  values: boolean;
  /** Whether stopwatches are on the board. */
  clocks: boolean;
  /** Slides to point out. */
  focus: number[];
  /** Seconds since the roughest slide began to turn to ice, or null. */
  ice: number | null;
  /** Seconds since the ball on the ice was let go. Below zero it is waiting. */
  iceRace: number;
  /** The number being counted down. */
  count: string;
  lens: boolean;
}

export class SlidesSession {
  begun = false;
  i = 0;
  t = 0;
  private rest = 0;
  private asked = false;
  private last: { title: string; text: string; say: string } | null = null;
  private card1 = false;
  whatif: number | null = null;
  picked: (number | null)[] = CASES.map(() => null);
  /** How long each slide has been looked at through the lens, in this step. */
  seen = SURFACES.map(() => 0);
  /** The lens is in the student's hand. */
  holding = false;
  raced = false;
  private gate = 0;

  get step() {
    return STEPS[this.i];
  }
  get id() {
    return this.step.id;
  }
  private go(i: number) {
    this.i = Math.max(0, Math.min(STEPS.length - 1, i));
    this.t = this.rest = 0;
    this.asked = this.card1 = false;
    this.seen.fill(0);
    if (this.i === RACE) this.raced = false;
    if (this.i > RACE) this.raced = true;
    this.gate = T.count[3];
  }
  private get caseNo() {
    return this.id.startsWith('case') ? Number(this.id.slice(4)) - 1 : -1;
  }
  get score() {
    return this.picked.filter((p, i) => p === CASES[i].answer).length;
  }
  /** Which slide the lens still has to be held over, if any. */
  private get wanted() {
    return this.id === 'concept4' && this.seen[0] < LOOK ? 0 : this.id === 'concept5' && this.seen[ROUGHEST] < LOOK ? ROUGHEST : -1;
  }

  act(a: Action): boolean {
    if (!this.begun) {
      if (a !== 'begin') return false;
      this.begun = true;
      this.go(0);
      return true;
    }
    if (a.startsWith('pick:')) {
      const n = Number(a.slice(5));
      const c = this.caseNo;
      if (this.id === 'whatif' && this.whatif === null) this.whatif = n;
      else if (c >= 0 && this.picked[c] === null) this.picked[c] = n;
      else return false;
      this.t = this.rest = 0;
      return true;
    }
    if (a === 'again:race') {
      this.go(RACE);
      return true;
    }
    if (a === 'next') {
      if (this.id === 'finish') {
        this.whatif = null;
        this.picked.fill(null);
        this.raced = false;
        this.go(0);
      } else if ((this.id === 'whatif' && this.whatif === null) || (this.caseNo >= 0 && this.picked[this.caseNo] === null)) return false;
      // The five times are the heart of the lesson, so the last step of the race always ends on them.
      else if (this.id === 'race6' && !this.card1) this.card1 = true;
      else this.go(this.i + 1);
      return true;
    }
    if (a === 'back') {
      if (!this.canGoBack) return false;
      this.go(this.i - 1);
      return true;
    }
    return false;
  }
  private get canGoBack() {
    return this.i > 0 && !this.card() && !['whatif', 'finish'].includes(STEPS[this.i - 1].id) && !STEPS[this.i - 1].id.startsWith('case');
  }

  /** heard: whether the present line has been read to its end, or null when there is no voice. */
  update(dt: number, heard: (say: string) => boolean | null) {
    if (!this.begun) return;
    this.t += dt;
    const text = this.caption();
    const h = heard(this.say());
    const n = words(text);
    const told = h === null ? this.t > 1.6 + n / 2.5 : h && this.t > n / 4;
    if (!this.ready(!!told)) return void (this.rest = 0);
    this.rest += dt;
    if (this.rest > PAUSE) this.advance();
  }
  /** Whether everything in this step has happened. */
  private ready(told: boolean) {
    if (this.card1 || this.caseNo >= 0 || this.id === 'finish') return false;
    if (this.id === 'whatif') return this.whatif !== null && told;
    if (this.id === 'race2') return this.t > this.gate + LAST_TIME + 0.9;
    if (this.id === 'race4' && this.t < 3.4) return false;
    if (this.id === 'icerun') return this.t > 2.4 + timeFor(ICE.k) + 3.6;
    if (this.id === 'concept4' || this.id === 'concept5') {
      if (this.wanted < 0) return told || this.asked;
      if (told) this.asked = true;
      return false;
    }
    return told;
  }
  private advance() {
    if (this.id === 'race6') this.card1 = true;
    else this.go(this.i + 1);
  }

  private prompt() {
    if (!this.asked) return null;
    // Once it is done, the words stay until the next step, so that the line before is not read a second time.
    if (this.wanted < 0) return this.last;
    return (this.last = this.wanted === 0 ? T.lens.first : this.holding ? T.lens.last : T.lens.first2);
  }
  private say(): string {
    if (!this.begun) return 'menu';
    if (this.id === 'whatif') return this.whatif === null ? 'whatif' : this.whatif === WHATIF.answer ? 'whatif.right' : 'whatif.wrong';
    const c = this.caseNo;
    if (c >= 0) return this.picked[c] === null ? this.id : `${this.id}.${this.picked[c] === CASES[c].answer ? 'right' : 'wrong'}`;
    return this.prompt()?.say ?? this.id;
  }
  private caption(): string {
    if (this.id === 'whatif') return this.whatif === null ? WHATIF.q : this.whatif === WHATIF.answer ? WHATIF.right : WHATIF.wrong;
    if (this.id === 'icerun') return this.look().iceRace > timeFor(ICE.k) ? T.ice.done() : T.ice.wait;
    return this.prompt()?.text ?? this.step.text;
  }

  look(): Look {
    const { id, t } = this;
    const on = this.begun;
    const from = (x: string) => on && this.i >= index(x);
    const race = id === 'race2' ? t - this.gate : this.raced && this.i < index('whatif') ? 99 : -1;
    const ice = id === 'icerun' ? t : on && this.i > index('icerun') ? 99 : null;
    const n = T.count.filter((c) => t >= c).length;
    return {
      scene: on ? this.step.scene : 'slides',
      step: on ? id : '',
      t,
      race,
      arrows: id === 'concept2' ? 'friction' : id === 'concept3' ? 'both' : 'none',
      values: from('concept6'),
      clocks: from('race1'),
      focus: !on ? [] : id === 'race3' ? [0] : id === 'race4' ? [1, 2, 3].filter((_, k) => t > k * 1.1 + 0.2) : id === 'race5' ? [ROUGHEST] : id === 'whatif' || id === 'icerun' ? [ROUGHEST] : [],
      ice,
      iceRace: id === 'icerun' ? t - 2.4 : ice ? 99 : -1,
      count: id === 'race2' && n > 0 && t < this.gate + 0.9 ? ['3', '2', '1', 'Go!'][n - 1] : '',
      lens: on && (id === 'concept4' || id === 'concept5'),
    };
  }

  private card(): Card | null {
    if (!this.begun) return { kind: 'welcome', ...T.welcome };
    if (this.id === 'whatif') {
      const p = this.whatif;
      const good = p === WHATIF.answer;
      return { kind: 'choice', title: WHATIF.title, question: WHATIF.q, options: WHATIF.options, picked: p, correct: p === null ? null : WHATIF.answer, verdict: p === null ? '' : good ? T.yes : T.wrong, explain: p === null ? '' : good ? WHATIF.right : WHATIF.wrong, next: T.watch };
    }
    const c = this.caseNo;
    if (c >= 0) {
      const q = CASES[c];
      const p = this.picked[c];
      return { kind: 'choice', title: q.title, question: q.q, options: q.options, picked: p, correct: p === null ? null : q.answer, verdict: p === null ? '' : p === q.answer ? T.right : T.wrong, explain: p === null ? '' : q.explain, next: c < CASES.length - 1 ? T.nextCase : T.finish };
    }
    if (this.id === 'finish') {
      const R = T.result;
      return {
        kind: 'ideas',
        kicker: R.kicker,
        title: R.title(this.score),
        summary: R.summary(this.score),
        score: this.score,
        of: CASES.length,
        ideas: CASES.map((q, i) => ({ name: q.idea, note: this.picked[i] === q.answer ? R.good : R.look(q.again), right: this.picked[i] === q.answer })),
        next: R.again,
        other: R.other,
      };
    }
    if (this.card1) return { kind: 'compare', title: T.compare.title, cols: T.compare.cols, rows: SURFACES.map((s) => ({ name: s.name, color: '', value: s.k, time: timeFor(s.k) })), again: T.compare.again, next: T.compare.next };
    return null;
  }

  sheet(): Sheet {
    const look = this.look();
    const prompt = this.prompt();
    const tone: Tone = this.id === 'race6' || (this.id === 'icerun' && look.iceRace > timeFor(ICE.k)) ? 'good' : 'info';
    const cue: Cue | null = prompt && this.wanted >= 0 && !this.holding ? { thing: 'lens', to: '' } : null;
    const part = this.step.part;
    const shown = (i: number) => (look.clocks && this.raced ? timeFor(SURFACES[i].k).toFixed(2) + ' s' : '');
    return {
      title: T.title,
      method: '',
      now: { label: T.label(part), title: prompt?.title ?? (look.count ? look.count : this.step.title), detail: this.caption(), tone, say: this.say(), long: true },
      progress: { done: part, total: PARTS.length },
      cue,
      steps: PARTS.map((text, i) => ({ text, state: i < part ? 'done' : i === part ? 'now' : 'todo' })),
      table: {
        title: T.table,
        cols: T.cols,
        rows: [...SURFACES.map((s, i) => [s.name, look.values ? s.k.toFixed(2) : '', shown(i)]), ...(look.ice !== null && look.iceRace > timeFor(ICE.k) ? [[ICE.name, ICE.k.toFixed(2), timeFor(ICE.k).toFixed(2) + ' s']] : [])],
        now: -1,
        foot: T.foot,
        result: '',
      },
      card: this.card(),
      canRedo: this.begun && this.raced && this.i < index('whatif'),
      redo: T.redo,
      recentre: T.recentre,
      nav: this.begun ? { back: this.canGoBack, next: T.next } : undefined,
    };
  }
}
