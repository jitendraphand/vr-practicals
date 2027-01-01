import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

test('every line of the script has its clip, no clip is left over, and together they stay small', () => {
  const at = (p: string) => new URL(`../../${p}`, import.meta.url);
  const script = Object.keys(JSON.parse(readFileSync(at('src/practicals/friction/narration.en.json'), 'utf8'))).sort();
  const clips = readdirSync(at('src/assets/voice/en')).map((f) => f.replace('.mp3', '')).sort();
  assert.deepEqual(clips, script);
  assert.ok(clips.reduce((t, c) => t + statSync(at(`src/assets/voice/en/${c}.mp3`)).size, 0) < 1.6e6);
});
