import test from 'node:test';
import assert from 'node:assert/strict';
import { along, gain, RUN, timeFor } from '../../src/practicals/slides/physics.ts';
import { CASES, ICE, ROUGHEST, STEPS, SURFACES, WHATIF } from '../../src/practicals/slides/content.ts';
import { SlidesSession } from '../../src/practicals/slides/session.ts';

const DT = 1 / 30;
/** A student who listens to everything, holds the lens where it is asked for, and answers with `answer`. */
function play(answer: (i: number) => number, voice = true) {
  const s = new SlidesSession();
  const ids: string[] = [];
  const said: string[] = [];
  let time = 0;
  let line = '';
  let since = 0;
  assert.ok(s.act('begin'));
  while (s.id !== 'finish') {
    if (ids.at(-1) !== s.id) ids.push(s.id);
    const say = s.sheet().now.say;
    if (say !== line) ((line = say), (since = 0), said.push(say));
    since += DT;
    time += DT;
    s.update(DT, (x) => (voice ? x === line && since > 5 : null));
    if (s.id === 'concept4' && s.t > 8) s.seen[0] += DT;
    if (s.id === 'concept5' && s.t > 8) s.seen[ROUGHEST] += DT;
    if (ids.at(-1) !== s.id) ids.push(s.id);
    const c = s.sheet().card;
    if (c?.kind === 'compare') assert.ok(s.act('next'));
    if (c?.kind === 'choice' && c.picked === null) {
      assert.equal(s.act('next'), false, 'a question cannot be skipped');
      const n = s.id === 'whatif' ? -1 : Number(s.id.slice(4)) - 1;
      assert.ok(s.act(`pick:${answer(n)}`));
      assert.equal(s.act('pick:0'), false, 'an answer cannot be changed');
      if (n >= 0) assert.ok(s.act('next'));
    }
    assert.ok(time < 600, `stuck at ${s.id}`);
  }
  return { s, ids, said, time };
}
const right = (i: number) => (i < 0 ? WHATIF.answer : CASES[i].answer);

test('a higher friction value always means a longer time, and every ball reaches the bottom', () => {
  const t = SURFACES.map((s) => timeFor(s.k));
  for (let i = 1; i < t.length; i++) assert.ok(SURFACES[i].k > SURFACES[i - 1].k && t[i] > t[i - 1] + 0.15, 'differences that can be seen');
  assert.ok(t.every((x) => x > 1 && x < 5));
  assert.equal(ROUGHEST, SURFACES.length - 1);
  assert.ok(timeFor(ICE.k) < t[0], 'ice is the quickest of all');
  assert.ok(!SURFACES.some((s) => s.id === ICE.id));
});

test('the ball moves as its speed says, crosses the line at its time, and stops soon after', () => {
  for (const { k } of [...SURFACES, ICE]) {
    assert.ok(Math.abs(along(k, timeFor(k)) - RUN) < 1e-9);
    const h = 1e-4;
    const a = (along(k, 0.5 + h) - 2 * along(k, 0.5) + along(k, 0.5 - h)) / (h * h);
    assert.ok(Math.abs(a - gain(k)) < 1e-3);
    assert.ok(along(k, 60) < RUN + 0.11);
  }
});

test('both balls of case 3 really roll down a slide of this tilt, and the one on Slide B takes longer', () => {
  const [a, b] = [...CASES[2].q.matchAll(/0\.\d+/g)].map((m) => Number(m[0]));
  assert.ok(timeFor(a) < timeFor(b) && timeFor(b) < Infinity);
  assert.ok(CASES[2].explain.includes(`Slide B (${b})`) && CASES[2].explain.includes(`Slide A (${a})`));
});

test('the whole lesson plays itself in the order of the script, with every answer right', () => {
  const { s, ids, said, time } = play(right);
  assert.deepEqual(ids, STEPS.slice(0, -1).map((x) => x.id));
  assert.equal(s.score, 5);
  assert.equal(new Set(said).size, said.length, `nothing is read twice: ${said}`);
  assert.ok(said.includes('whatif.right') && said.includes('case5') && !said.some((x) => x.endsWith('.wrong')));
  assert.ok(time > 120 && time < 420, `${time} s`);
  const c = s.sheet().card;
  assert.ok(c?.kind === 'ideas' && c.ideas.length === 5 && c.ideas.every((x) => x.right));
});

test('wrong answers are explained, and the last card names the ideas to look at again', () => {
  const { s, said } = play((i) => (right(i) + (i === -1 || i === 1 || i === 3 ? 1 : 0)) % 4);
  assert.equal(s.score, 3);
  assert.ok(said.includes('whatif.wrong'));
  const c = s.sheet().card;
  assert.ok(c?.kind === 'ideas');
  assert.deepEqual(c.ideas.map((x) => x.right), [true, false, true, false, true]);
  assert.ok(s.act('next'), 'play again');
  assert.equal(s.id, 'intro1');
  assert.ok(s.picked.every((p) => p === null));
});

test('without the voice the lesson waits long enough to be read', () => {
  const { time } = play(right, false);
  assert.ok(time > 150 && time < 420, `${time} s`);
});

test('the lens step waits for the lens, says what to do, and can be skipped', () => {
  const s = new SlidesSession();
  s.act('begin');
  while (s.id !== 'concept4') s.act('next');
  for (let i = 0; i < 900; i++) s.update(DT, () => true);
  assert.equal(s.id, 'concept4');
  assert.equal(s.sheet().cue?.thing, 'lens');
  s.act('next');
  assert.equal(s.id, 'concept5');
  s.act('back');
  assert.equal(s.id, 'concept4');
});

test('the race can be run again, and the times come back', () => {
  const s = new SlidesSession();
  s.act('begin');
  while (s.id !== 'race6') s.act('next');
  s.act('next');
  assert.equal(s.sheet().card?.kind, 'compare');
  assert.ok(s.act('again:race'));
  assert.equal(s.id, 'race2');
  assert.equal(s.raced, false);
});
