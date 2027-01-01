// The same Sheet as an ordinary web page, for a phone or laptop without a headset.
import type { Action, Sheet } from './sheet.ts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export class PanelDom {
  private key = '';
  private root: HTMLElement;
  private act: (a: Action) => void;
  constructor(root: HTMLElement, act: (a: Action) => void) {
    this.root = root;
    this.act = act;
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]');
      if (b && !b.disabled) act(b.dataset.a!);
    });
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) act(`key:${e.key}`);
      else if (e.key === 'Backspace') act('key:del');
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) act('key:ok');
    });
  }

  private button(a: Action, text: string, cls = '', on = true) {
    const b = el('button', cls, text);
    b.type = 'button';
    b.dataset.a = a;
    b.disabled = !on;
    return b;
  }

  draw(s: Sheet) {
    const key = JSON.stringify(s);
    if (key === this.key) return;
    this.key = key;
    const had = (document.activeElement as HTMLElement | null)?.dataset?.a;

    const note = el('p', `note ${s.note.tone}`, s.note.text);
    note.setAttribute('role', 'status');

    const work = el('section', 'work');
    const w = s.work;
    if (w.kind === 'keypad') {
      const head = el('div', 'entry');
      const words = el('div');
      words.append(el('h2', '', w.label), el('p', w.enabled ? 'help' : 'help shut', w.help));
      head.append(words, el('output', w.enabled ? '' : 'shut', w.enabled ? `${w.value}${w.unit ? ` ${w.unit}` : ''}` : '--'));
      const pad = el('div', 'pad');
      for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'del', 'ok'])
        pad.append(this.button(`key:${k}`, k === 'del' ? 'Erase' : k === 'ok' ? 'Enter' : k, k === 'ok' ? 'strong' : '', w.enabled));
      work.append(head, pad);
    } else if (w.kind === 'choice') {
      work.append(el('p', 'help', w.title), el('h2', '', w.question));
      const list = el('div', 'options');
      w.options.forEach((o, i) => {
        const cls = w.picked === null ? '' : i === w.correct ? 'right' : i === w.picked ? 'wrong' : '';
        list.append(this.button(`pick:${i}`, o, cls, w.picked === null));
      });
      work.append(list);
      if (w.picked !== null) work.append(el('p', 'why', `${w.picked === w.correct ? 'Correct. ' : 'Not this one. '}${w.explain}`), this.button('next', w.next, 'strong wide'));
    } else {
      const head = el('div', 'entry');
      head.append(el('h2', '', w.title), el('output', 'score', w.score));
      const dl = el('dl');
      for (const l of w.lines) dl.append(el('dt', '', l.label), el('dd', '', l.value));
      work.append(head, dl, el('p', 'why', w.summary), this.button('next', w.next, 'strong wide'));
    }

    const table = el('table');
    const tr = el('tr');
    for (const c of s.table.cols) tr.append(el('th', '', c));
    const thead = el('thead');
    thead.append(tr);
    const body = el('tbody');
    s.table.rows.forEach((r, n) => {
      const row = el('tr', n === s.table.now ? 'now' : '');
      for (const v of r) row.append(el('td', '', v));
      body.append(row);
    });
    table.append(thead, body);

    const steps = el('ol');
    for (const st of s.steps) {
      const li = el('li', st.state, st.text);
      if (st.state === 'now') li.setAttribute('aria-current', 'step');
      steps.append(li);
    }
    const redo = this.button('redo', 'Redo last reading', 'plain', s.canRedo);
    this.root.replaceChildren(note, work, el('h2', '', 'Observation table'), table, el('p', 'help', s.table.foot), redo, el('h2', '', 'Procedure'), steps);
    if (had) this.root.querySelector<HTMLElement>(`[data-a="${had}"]`)?.focus({ preventScroll: true });
  }
}
