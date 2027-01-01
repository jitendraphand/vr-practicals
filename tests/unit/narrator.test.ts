import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Narrator, type Player } from '../../src/base/narrator.ts';
import { FrictionSession } from '../../src/practicals/friction/session.ts';
import { TEXT } from '../../src/practicals/friction/content.ts';

const script: Record<string, string> = JSON.parse(readFileSync(new URL('../../src/practicals/friction/narration.en.json', import.meta.url), 'utf8'));

function stage() {
  const said: string[] = [];
  let now = '';
  const player: Player & { end(): void } = {
    has: (n) => n in script,
    play: (n) => void said.push((now = n)),
    stop: () => void (now && said.push('stop'), (now = '')),
    playing: () => !!now,
    end: () => void (now = ''),
  };
  const n = new Narrator(player);
  const run = (id: string, s = 1, kind: 'hand' | 'controller' | 'pointer' = 'hand') => {
    for (let t = 0; t < s; t += 0.05) n.update(id, kind, 0.05);
  };
  return { n, said, run, player };
}

test('each step is read once, in the words for hands, controllers or a screen', () => {
  const { said, run } = stage();
  run('place', 5);
  assert.deepEqual(said, ['place.hand']);
  run('raise', 1, 'controller');
  assert.deepEqual(said, ['place.hand', 'stop', 'raise.controller']);
});

test('a passing change is not read, and moving on stops the old line', () => {
  const { said, run } = stage();
  run('place', 1);
  run('drop', 0.1);
  run('place', 1);
  assert.deepEqual(said, ['place.hand']);
  run('raising', 1);
  assert.deepEqual(said, ['place.hand'], 'a step with nothing to say lets the line finish');
  run('read', 1);
  assert.deepEqual(said, ['place.hand', 'stop', 'read']);
});

test('after twice in full, a step is read in short, and hear again gives the full words', () => {
  const { n, said, run, player } = stage();
  for (let i = 0; i < 3; i++) {
    run('raise');
    player.end();
    run('read', 10);
    player.end();
  }
  assert.deepEqual(said.filter((s) => s.startsWith('raise')), ['raise.hand', 'raise.hand', 'raise.short']);
  run('raise');
  n.again();
  assert.equal(said.at(-1), 'raise.hand');
});

test('muted means silent, and turning it on reads the step in hand', () => {
  const { n, said, run } = stage();
  n.set(false);
  run('place', 2);
  assert.deepEqual(said, []);
  n.set(true);
  assert.deepEqual(said, ['place.hand']);
});

test('the slip is called out at once, and the next step waits for it to finish', () => {
  const { n, said, run, player } = stage();
  run('raise', 1);
  n.update('slipped!', 'hand', 1 / 72);
  assert.deepEqual(said, ['raise.hand', 'stop', 'slipped']);
  run('read', 1);
  assert.equal(said.at(-1), 'slipped');
  player.end();
  run('read', 1);
  assert.equal(said.at(-1), 'read');
});

test('every message that can appear has a recording for hands, controllers and a screen', () => {
  const T = TEXT as unknown as { now: Record<string, (...a: unknown[]) => { say: string }>; oops: Record<string, { say: string } | ((...a: string[]) => { say: string })> };
  const ids = new Set<string>();
  for (const f of Object.values(T.now)) ids.add(f('hand', 50).say).add(f('hand', 100).say);
  for (const o of Object.values(T.oops)) ids.add((typeof o === 'function' ? o('1', '1') : o).say);
  ids.add(TEXT.good.saved(1).say);
  // Silence while the plane rises, and where the card itself has its own lines.
  for (const quiet of ['raising', 'questions', 'done']) ids.delete(quiet);
  for (const id of [...ids].map((i) => i.replace('!', ''))) for (const k of ['hand', 'controller', 'pointer']) assert.ok(script[`${id}.${k}`] ?? script[id], `${id} for ${k}`);
  for (const n of [1, 2, 3]) for (const w of ['question', 'right', 'wrong']) assert.ok(script[w + n]);
});

test('the record sheet names the right line from the welcome to the result', () => {
  const s = new FrictionSession(() => ({ wood: { s: 0.4, k: 0.3 }, sandpaper: { s: 0.65, k: 0.5 } }));
  const say = () => s.sheet().now.say;
  assert.equal(say(), 'welcome');
  s.act('begin');
  assert.equal(say(), 'place');
  s.observe({ hCm: 0, block: 'resting', surface: 'wood', loadG: 0, raising: false });
  s.placed();
  assert.equal(say(), 'raise');
  s.observe({ hCm: 20, block: 'sliding', surface: 'wood', loadG: 0, raising: true });
  s.slipped({ theta: 0.38, hCm: 20, rushed: false });
  assert.equal(say(), 'slipped!');
  s.observe({ hCm: 20, block: 'stopped', surface: 'wood', loadG: 0, raising: false });
  assert.equal(say(), 'read');
  for (const k of ['2', '0', '0', 'ok']) s.act(`key:${k}`);
  assert.equal(say(), 'mu');
  for (const k of ['4', '0', 'ok']) s.act(`key:${k}`);
  assert.equal(say(), 'saved');
  s.observe({ hCm: 0, block: 'stopped', surface: 'wood', loadG: 0, raising: false });
  assert.equal(say(), 'place');
});
