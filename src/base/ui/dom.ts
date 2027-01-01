// The same Sheet on a phone or laptop: the lab fills the screen, with one instruction above it and a card that
// slides up only when there is something to type, answer or read.
import type { Action, Compare, Ideas, Result, Sheet, Tone } from '../sheet.ts';
import { numberLine, sounds } from './faces.ts';
import { prefs } from '../prefs.ts';
import { glyphs, Pen } from './theme.ts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = glyphs(text);
  return e;
};
const ICON: Record<Tone | 'del' | 'ok' | 'table' | 'close' | 'again' | 'voice' | 'mute', string> = {
  info: 'M5 12h13M12.5 6.5 18 12l-5.5 5.5',
  good: 'M5 12.5 10 17.5 19 7',
  warn: 'M12 5v9M12 18.4v.2',
  del: 'M3 12l5-6h12v12H8zM11.5 9.5l5 5M16.5 9.5l-5 5',
  ok: 'M5 12.5 10 17.5 19 7',
  table: 'M4 5h16v14H4zM4 10h16M10 5v14',
  close: 'M6 6l12 12M18 6 6 18',
  again: 'M4.5 5v5h5M5 10a8 8 0 1 1-.6 4.5',
  voice: 'M4 9.5h3.5L12 5.5v13L7.5 14.5H4zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  mute: 'M4 9.5h3.5L12 5.5v13L7.5 14.5H4zM16 9.5l5 5M21 9.5l-5 5',
};
const icon = (name: keyof typeof ICON) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute('d', ICON[name]);
  s.append(p);
  return s;
};

export class PanelDom {
  /** How much of the screen the panels cover, so the camera can use the rest. */
  onCover: (c: { top: number; bottom: number; left: number; right: number }) => void = () => {};
  private was: Record<string, string> = {};
  private guide = el('section', 'guide');
  private card = el('section', 'card');
  private register = el('aside', 'register');
  private openTable: HTMLButtonElement;
  private back: HTMLButtonElement;
  private next: HTMLButtonElement;
  private act: (a: Action) => void;

  constructor(root: HTMLElement, act: (a: Action) => void) {
    this.act = act;
    this.guide.setAttribute('role', 'status');
    this.register.setAttribute('aria-label', 'Observation table');
    this.openTable = this.button('table', '', 'chip');
    this.openTable.append(icon('table'), el('span', '', 'Table'));
    this.back = this.button('back', 'Back', 'chip nav');
    this.next = this.button('next', 'Next', 'chip nav on');
    document.getElementById('tools')!.prepend(this.openTable, this.back, this.next);
    root.append(this.guide, this.card, this.register);
    addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]');
      if (!b || b.disabled) return;
      const a = b.dataset.a!;
      if (a === 'table') this.showTable(!document.body.classList.contains('table-open'));
      else this.act(a);
    });
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) act(`key:${e.key}`);
      else if (e.key === 'Backspace') act('key:del');
      else if (e.key === 'Escape') this.showTable(false);
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) act('key:ok');
    });
    const look = new ResizeObserver(() => this.measure());
    for (const x of [this.guide, this.card, root]) look.observe(x);
  }

  showTable(on: boolean) {
    document.body.classList.toggle('table-open', on);
    this.openTable.setAttribute('aria-expanded', String(on));
    if (on) this.register.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  private measure() {
    const box = { top: this.guide.offsetTop };
    const card = this.card.classList.contains('up') ? this.card.getBoundingClientRect() : null;
    const wide = innerWidth >= 900;
    const land = document.querySelector('#landing > div')!.getBoundingClientRect();
    if (document.body.dataset.card === 'welcome') return this.onCover(wide ? { top: 20, bottom: 20, left: land.right * 0.72, right: 0 } : { top: 20, bottom: innerHeight - land.top - 10, left: 0, right: 0 });
    // The lesson's caption differs in length from step to step; a steady allowance keeps the picture from shifting with it.
    const lesson = document.body.dataset.lab === 'lesson';
    const caption = card ? 12 : Math.min(250, Math.max(wide ? 140 : 168, box.top + this.guide.offsetHeight));
    this.onCover({ top: lesson ? caption : wide ? 70 : Math.min(140, box.top + 128), bottom: card && !wide ? card.height : lesson && !card ? 74 : 12, left: 0, right: card && wide ? card.width + 24 : 0 });
  }

  private button(a: Action, text: string, cls = '', on = true) {
    const b = el('button', cls, text);
    b.type = 'button';
    b.dataset.a = a;
    b.disabled = !on;
    return b;
  }
  private fresh(name: string, value: unknown) {
    const now = JSON.stringify(value);
    if (now === this.was[name]) return false;
    this.was[name] = now;
    return true;
  }

  draw(s: Sheet) {
    const c = s.card;
    if (this.fresh('now', [s.now, s.progress, prefs.voice, s.nav])) this.drawGuide(s);
    if (this.fresh('card', [c, s.canRedo, s.redo])) this.drawCard(s);
    if (this.fresh('table', [s.table, s.steps, s.canRedo])) this.drawRegister(s);
    const kind = c?.kind ?? 'none';
    if (document.body.dataset.card !== kind) {
      document.body.dataset.card = kind;
      this.measure();
    }
  }

  private drawGuide(s: Sheet) {
    const dot = el('span', `badge ${s.now.tone}`);
    dot.append(icon(s.now.tone));
    const words = el('div');
    const row = el('div', 'where');
    const dots = el('span', 'dots');
    dots.setAttribute('aria-label', `${s.progress.done} of ${s.progress.total} done`);
    for (let i = 0; i < s.progress.total; i++) dots.append(el('i', i < s.progress.done ? 'done' : i === s.progress.done ? 'now' : ''));
    row.append(el('span', '', s.now.label), dots);
    words.append(row, el('h2', '', s.now.title), el('p', '', s.now.detail));
    this.guide.replaceChildren(dot, words);
    this.guide.classList.toggle('long', !!s.now.long);
    this.back.disabled = !s.nav?.back;
    if (s.nav) this.next.textContent = s.nav.next;
    if (!sounds.voice) return;
    const keys = el('div', 'sound');
    for (const [a, name, label] of [
      ['again', 'again', 'Hear this step again'],
      ['voice', prefs.voice ? 'voice' : 'mute', prefs.voice ? 'Turn the voice off' : 'Turn the voice on'],
    ] as const) {
      const b = this.button(a, '', 'small');
      b.append(icon(name));
      b.setAttribute('aria-label', label);
      b.title = label;
      keys.append(b);
    }
    this.guide.append(keys);
  }

  private drawCard(s: Sheet) {
    const c = s.card;
    const box = this.card;
    const up = !!c && c.kind !== 'welcome';
    box.classList.toggle('up', up);
    box.inert = !up;
    if (!c || !up) return this.measure();
    const had = (document.activeElement as HTMLElement | null)?.dataset?.a;
    box.dataset.kind = c.kind;
    const out: HTMLElement[] = [];
    if (c.kind === 'keypad') {
      const head = el('div', 'entry');
      const words = el('div');
      words.append(el('h3', '', c.label), el('p', 'help', c.sum || c.help));
      const value = el('output', c.empty ? 'empty' : '', c.value);
      if (c.unit) value.append(el('small', '', c.unit));
      head.append(words, value);
      const pad = el('div', 'pad');
      for (const k of ['1', '2', '3', '4', '5', 'del', '6', '7', '8', '9', '0', 'ok']) {
        const b = this.button(`key:${k}`, k.length === 1 ? k : '', k === 'ok' ? 'strong' : k === 'del' ? 'quiet' : '', k !== 'ok' || !c.empty);
        if (k.length > 1) {
          b.append(icon(k as 'ok'));
          b.setAttribute('aria-label', k === 'ok' ? 'Enter' : 'Erase');
        }
        pad.append(b);
      }
      out.push(head, pad);
      if (s.canRedo) out.push(this.button('redo', s.redo, 'text'));
    } else if (c.kind === 'choice') {
      out.push(el('p', 'kicker', c.title), el('h3', '', c.question));
      const list = el('div', 'options');
      c.options.forEach((o, i) => {
        const cls = c.picked === null ? '' : i === c.correct ? 'right' : i === c.picked ? 'wrong' : 'other';
        const b = this.button(`pick:${i}`, '', cls, c.picked === null);
        const mark = el('span', 'mark');
        if (cls === 'right') mark.append(icon('good'));
        if (cls === 'wrong') mark.append(icon('close'));
        b.append(mark, el('span', '', o));
        list.append(b);
      });
      out.push(list);
      if (c.picked !== null) {
        const why = el('p', 'why');
        why.append(el('b', c.picked === c.correct ? 'yes' : 'no', `${c.verdict}. `), glyphs(c.explain));
        out.push(why, this.button('next', c.next, 'strong wide'));
      }
    } else if (c.kind === 'result') out.push(...this.result(c));
    else if (c.kind === 'compare') out.push(...this.compare(c));
    else if (c.kind === 'ideas') out.push(...this.ideas(c));
    box.replaceChildren(...out);
    if (had) box.querySelector<HTMLElement>(`[data-a="${had}"]`)?.focus({ preventScroll: true });
    this.measure();
  }

  private result(c: Result) {
    const f = (x: number) => String(Math.round(x * 100) / 100);
    const head = el('div', 'entry');
    const words = el('div');
    words.append(el('p', 'kicker', c.kicker), el('h3', 'big', c.title), el('p', 'help', c.summary));
    const ring = el('div', 'ring');
    ring.style.setProperty('--part', String(c.score / c.of));
    ring.append(el('b', '', f(c.score)), el('small', '', `out of ${c.of}`));
    head.append(words, ring);
    const line = el('canvas', 'line');
    line.width = 1320;
    line.height = 248;
    line.setAttribute('role', 'img');
    line.setAttribute('aria-label', `${c.line.meanLabel} ${c.line.mean.toFixed(2)}, ${c.line.realLabel} ${c.line.real.toFixed(2)}`);
    numberLine(new Pen(line.getContext('2d')!, 4), c, 0, 0, 330, 62);
    const marks = el('dl');
    for (const m of c.marks) {
      const d = el('div');
      const bar = el('i');
      bar.style.setProperty('--part', String(m.got / m.of));
      d.append(el('dt', '', m.label), el('dd', '', `${f(m.got)} / ${m.of}`), bar);
      marks.append(d);
    }
    return [head, line, marks, this.button('next', c.next, 'strong wide')];
  }

  private pair(...b: HTMLButtonElement[]) {
    const d = el('div', 'pair');
    d.append(...b);
    return d;
  }
  private compare(c: Compare) {
    const list = el('div', 'bars');
    const head = el('div', 'head');
    head.append(...c.cols.map((t) => el('span', '', t)));
    list.append(head);
    const [v, t] = [Math.max(...c.rows.map((r) => r.value)), Math.max(...c.rows.map((r) => r.time))];
    for (const r of c.rows) {
      const row = el('div');
      const bar = (text: string, part: number, color: string) => {
        const d = el('span', '', text);
        const i = el('i');
        i.style.setProperty('--part', String(part));
        i.style.setProperty('--c', color);
        d.append(i);
        return d;
      };
      row.append(el('span', '', r.name), bar(r.value.toFixed(2), r.value / v, 'var(--coral)'), bar(`${r.time.toFixed(2)} s`, r.time / t, 'var(--mint)'));
      list.append(row);
    }
    return [el('h3', '', c.title), list, this.pair(this.button('again:race', c.again, 'other'), this.button('next', c.next, 'strong'))];
  }
  private ideas(c: Ideas) {
    const head = el('div', 'entry');
    const words = el('div');
    words.append(el('p', 'kicker', c.kicker), el('h3', 'big', c.title), el('p', 'help', c.summary));
    const ring = el('div', 'ring');
    ring.style.setProperty('--part', String(c.score / c.of));
    ring.append(el('b', '', String(c.score)), el('small', '', `out of ${c.of}`));
    head.append(words, ring);
    const list = el('div', 'ideas');
    for (const d of c.ideas) {
      const row = el('div', d.right ? 'yes' : 'no');
      const mark = el('span');
      mark.append(icon(d.right ? 'good' : 'warn'));
      row.append(mark, el('b', '', d.name), el('small', '', d.note));
      list.append(row);
    }
    return [head, list, this.button('next', c.next, 'strong wide'), this.button(c.other[0], c.other[1], 'other wide')];
  }

  private drawRegister(s: Sheet) {
    const head = el('header');
    const shut = this.button('table', '', 'round');
    shut.append(icon('close'));
    shut.setAttribute('aria-label', 'Close the table');
    head.append(el('h2', '', s.table.title), shut);
    const table = el('table');
    const tr = el('tr');
    for (const c of s.table.cols) tr.append(el('th', '', c));
    const thead = el('thead');
    thead.append(tr);
    const body = el('tbody');
    s.table.rows.forEach((r, n) => {
      const row = el('tr', n === s.table.now ? 'now' : '');
      r.forEach((v, i) => row.append(el('td', s.table.cols.length > 3 && (i === 3 || i === 5) ? 'pen' : '', v)));
      body.append(row);
    });
    table.append(thead, body);
    const foot = s.table.result ? el('p', 'pen', s.table.result) : el('p', 'foot', s.table.foot);
    const steps = el('ol');
    for (const st of s.steps) {
      const li = el('li', st.state, st.text);
      if (st.state === 'now') li.setAttribute('aria-current', 'step');
      steps.append(li);
    }
    this.register.replaceChildren(head, table, foot, this.button('redo', s.redo, 'paper', s.canRedo), el('h2', '', 'Procedure'), steps);
  }
}
