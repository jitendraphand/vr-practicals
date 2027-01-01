import test from 'node:test';
import assert from 'node:assert/strict';
import { FrictionSession, type BenchView } from '../../src/practicals/friction/session.ts';
import { DigitEntry } from '../../src/base/sheet.ts';

const MU = { wood: { s: 0.41, k: 0.3 }, sandpaper: { s: 0.65, k: 0.5 } };
const fresh = () => new FrictionSession(() => MU);
const type = (s: FrictionSession, digits: string) => {
  for (const d of digits) s.act(`key:${d}`);
  s.act('key:ok');
};
const see = (s: FrictionSession, v: Partial<BenchView>) =>
  s.observe({ hCm: 0, block: 'resting', surface: 'wood', loadG: 0, raising: false, ...v });

function takeReading(s: FrictionSession, h: number, setup: Partial<BenchView> = {}) {
  s.placed();
  see(s, { hCm: h, block: 'sliding', ...setup });
  s.slipped({ theta: Math.atan(h / 50), hCm: h, rushed: false });
  type(s, String(Math.round(h * 10)));
  type(s, String(Math.round((h / 50) * 100)));
}
const setups = [{}, {}, {}, { loadG: 50 }, { loadG: 100 }, { surface: 'sandpaper' as const }];
const heights = [20.4, 20.9, 20.1, 20.6, 20.3, 32.5];

test('a careful run scores 10 out of 10 and reports the mean', () => {
  const s = fresh();
  heights.forEach((h, i) => takeReading(s, h, setups[i]));
  assert.equal(s.phase, 'mean');
  type(s, String(Math.round((s.sum / 5) * 100)));
  for (const a of [0, 1, 2]) {
    s.act(`pick:${a}`);
    s.act('next');
  }
  assert.equal(s.phase, 'result');
  assert.equal(s.marks.total, 10);
  assert.equal(s.mean, 0.41);
  const w = s.sheet().card;
  assert.ok(w?.kind === 'result' && w.score === 10 && w.of === 10);
});

test('the keypad stays shut until the block slips', () => {
  const s = fresh();
  see(s, { hCm: 15, raising: true });
  assert.equal(s.act('key:2'), false);
  assert.equal(s.sheet().card?.kind, 'welcome');
  s.act('begin');
  assert.equal(s.sheet().card, null);
  assert.equal(s.act('key:2'), false);
});

test('a slip with the wrong load, in a rush, or overshot cannot be written down', () => {
  for (const bad of ['load', 'rush', 'overshoot']) {
    const s = fresh();
    s.placed();
    see(s, { hCm: 20, block: 'sliding', loadG: bad === 'load' ? 50 : 0 });
    s.slipped({ theta: 0.38, hCm: 20, rushed: bad === 'rush' });
    if (bad === 'overshoot') see(s, { hCm: 23, block: 'sliding' });
    assert.equal(s.canRead, false, bad);
    assert.equal(s.sheet().now.tone, 'warn', bad);
  }
});

test('a misread scale gets one second look, then loses the mark', () => {
  const s = fresh();
  s.placed();
  see(s, { hCm: 20.4, block: 'sliding' });
  s.slipped({ theta: 0.387, hCm: 20.4, rushed: false });
  type(s, '304');
  assert.equal(s.rows[0].h, null);
  type(s, '304');
  assert.equal(s.rows[0].h, 30.4);
  assert.equal(s.rows[0].hMark, 0);
});

test('a wrong division gets a tip, then the answer is filled in without the mark', () => {
  const s = fresh();
  s.placed();
  see(s, { hCm: 20.4, block: 'sliding' });
  s.slipped({ theta: 0.387, hCm: 20.4, rushed: false });
  type(s, '204');
  type(s, '60');
  assert.equal(s.rows[0].mu, null);
  type(s, '70');
  assert.equal(s.rows[0].mu, 0.41);
  assert.equal(s.rows[0].muMark, 0);
});

test('redo clears the last reading', () => {
  const s = fresh();
  takeReading(s, 20.4);
  assert.equal(s.rowIndex, 1);
  s.act('redo');
  assert.equal(s.rowIndex, 0);
  assert.equal(s.rows[0].h, null);
});

test('redo while working out μ goes back to the height, not past it', () => {
  const s = fresh();
  takeReading(s, 20.4);
  s.placed();
  see(s, { hCm: 21, block: 'sliding' });
  s.slipped({ theta: 0.397, hCm: 21, rushed: false });
  type(s, '210');
  s.act('redo');
  assert.equal(s.rowIndex, 1);
  assert.equal(s.rows[0].mu, 0.41);
  assert.equal(s.rows[1].h, null);
});

test('there is always exactly one next thing to do, and it points at the right object', () => {
  const s = fresh();
  s.act('begin');
  const cue = () => `${s.sheet().cue?.thing} ${s.sheet().cue?.to}`;
  see(s, { block: 'off' });
  assert.equal(cue(), 'block start');
  see(s, { block: 'off', held: 'block', fits: true });
  assert.equal(cue(), 'block here');
  s.placed();
  see(s, {});
  assert.equal(cue(), 'handle up');
  see(s, { hCm: 12, raising: true, fast: true });
  assert.equal(s.sheet().now.tone, 'warn');
  for (let i = 0; i < 3; i++) takeReading(s, 20);
  see(s, { hCm: 20, block: 'stopped' });
  assert.equal(cue(), 'handle down');
  see(s, { block: 'stopped' });
  assert.equal(cue(), 'weight block');
  takeReading(s, 20, { loadG: 50 });
  takeReading(s, 20, { loadG: 100 });
  see(s, { block: 'stopped', loadG: 100 });
  assert.equal(cue(), 'block tray');
  see(s, { block: 'off', loadG: 100 });
  assert.equal(cue(), 'sandpaper plane');
  see(s, { block: 'off', loadG: 100, surface: 'sandpaper' });
  assert.equal(cue(), 'weight tray');
});

test('the words fit the way the student is working', () => {
  const s = fresh();
  s.act('begin');
  const says = (k: 'hand' | 'controller' | 'pointer') => ((s.kind = k), s.sheet().now.detail);
  assert.match(says('hand'), /Pinch/);
  assert.match(says('controller'), /trigger/);
  assert.match(says('pointer'), /Drag/);
});

test('digits fill from the right', () => {
  const e = new DigitEntry(1, 3);
  for (const k of ['2', '0', '4', '9']) e.press(k);
  assert.equal(e.text, '20.4');
  e.press('del');
  assert.equal(e.text, '2.0');
});
