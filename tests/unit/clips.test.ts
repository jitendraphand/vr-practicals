import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { STEPS, CASES, TEXT } from '../../src/practicals/slides/content.ts';

const at = (p: string) => new URL(`../../${p}`, import.meta.url);
const script = (name: string) => Object.keys(JSON.parse(readFileSync(at(`src/practicals/${name}/narration.en.json`), 'utf8'))).sort();

for (const [name, folder, most] of [['friction', 'en', 1.6e6], ['slides', 'slides', 2e6]] as const)
  test(`${name}: every line of the script has its clip, no clip is left over, and together they stay small`, () => {
    const clips = readdirSync(at(`src/assets/voice/${folder}`)).map((f) => f.replace('.mp3', '')).sort();
    assert.deepEqual(clips, script(name));
    assert.ok(clips.reduce((t, c) => t + statSync(at(`src/assets/voice/${folder}/${c}.mp3`)).size, 0) < most);
  });

test('the two scripts share no line name, and every step of the lesson is spoken', () => {
  const lines = script('slides');
  assert.ok(!script('friction').some((x) => lines.includes(x) && x !== 'menu'));
  // The ice replay is watched in silence: the line before it has just explained it.
  for (const s of STEPS) assert.ok(lines.includes(s.id) || s.id === 'icerun', s.id);
  for (let i = 1; i <= CASES.length; i++) for (const e of ['right', 'wrong']) assert.ok(lines.includes(`case${i}.${e}`), `case${i}.${e}`);
  for (const x of [TEXT.lens.first, TEXT.lens.first2, TEXT.lens.last]) assert.ok(lines.includes(x.say), x.say);
});
