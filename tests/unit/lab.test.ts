import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boxes, faces, stamp } from '../../src/base/lab/layout.ts';

for (const [setting, file] of [['bench', 'light'], ['slides', 'light-slides']] as const) {
  test(`${setting}: the baked light belongs to this layout of the room`, () => {
    const light = JSON.parse(readFileSync(new URL(`../../src/base/lab/${file}.json`, import.meta.url), 'utf8'));
    assert.equal(light.stamp, stamp(faces(boxes(setting))), 'the room has changed: run  npm run light');
  });

  test(`${setting}: no two faces share a place in the light picture, and all of them fit`, () => {
    const { faces: all, width, height } = faces(boxes(setting));
    const used = new Uint8Array(width * height);
    for (const f of all) {
      assert.ok(f.x >= 2 && f.y >= 2 && f.x + f.w + 2 <= width && f.y + f.h + 2 <= height);
      for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) assert.equal(used[y * width + x]++, 0);
    }
  });
}
