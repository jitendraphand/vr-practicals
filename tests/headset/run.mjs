// Plays the whole practical in a pretend Quest 3 (Meta's IWER) inside real Chrome, three ways:
// with controllers, with bare hands, and by touch on a phone screen.
//   CHROME=/path/to/chrome node tests/headset/run.mjs [pictures-folder]
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port: 4310, strictPort: false }, logLevel: 'silent' });
const base = server.resolvedUrls.local[0];
const launch = (...more) =>
  chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...more],
});
const browser = await launch('--disable-frame-rate-limit', '--disable-gpu-vsync');
const phone = await launch();

/** Runs inside the page: a small robot student. */
function robot() {
  const { stage, practical, headset, device, THREE } = window.lab;
  const panels = headset.panels;
  const bench = practical.bench;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  stage.test.dt = 1 / 45;
  stage.test.draw = false;
  let frames = 0;
  const old = stage.onFrame;
  stage.onFrame = (...a) => (old(...a), frames++);
  const frame = (n = 1) =>
    new Promise((done, fail) => {
      const goal = frames + n;
      const t0 = performance.now();
      const look = () => (frames >= goal ? done() : performance.now() - t0 > 20000 ? fail(new Error('no frames')) : setTimeout(look, 4));
      look();
    });
  const until = async (test, what, max = 900) => {
    for (let i = 0; i < max; i++) {
      if (test()) return;
      await frame();
    }
    throw new Error(`waited too long for: ${what}`);
  };
  const world = (p) => bench.group.localToWorld(p.clone());
  const centre = (g) => {
    g.hit.updateWorldMatrix(true, false);
    return V().setFromMatrixPosition(g.hit.matrixWorld);
  };
  const facing = (from, to) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, V(0, 1, 0.001)));
  /** Draws a few frames, takes a picture, and stops drawing again. */
  const picture = async (name) => {
    stage.test.draw = true;
    await frame(3);
    await window.snap(name);
    stage.test.draw = false;
  };
  return { picture, stage, practical, panels, device, THREE, bench, V, frame, until, world, centre, facing, at: V(0.2, 1.1, 0.4) };
}

/** The steps of the practical, written once. `way` supplies the hands. */
async function perform(r, way) {
  const { bench, practical, frame, until } = r;
  const session = () => practical.session;
  const log = [];
  const start = () => r.world(r.V(-0.36 + 0.42, 0.76 + 0.045 + 0.03, 0));
  const top = () => bench.block.group.localToWorld(r.V(0, 0.05, 0));
  const plan = [0, 0, 0, 50, 100, 0];
  if (way.picture) await way.picture('welcome');
  await way.press('begin');
  await frame(20);
  if (way.picture) await way.picture('first');
  const t0 = performance.now();
  const say = (m) => console.info(`${((performance.now() - t0) / 1000).toFixed(1)} s ${m}`);
  for (let n = 0; n < 6; n++) {
    await way.lower();
    if (bench.block.where === 'used') await way.carry(bench.block, () => r.world(r.V(0.1, 0.8, 0.18)));
    await until(() => bench.block.where === 'home', 'the block back on the table');
    await frame(12);
    if (n === 5) {
      for (const w of bench.weights) await way.carry(w, () => r.world(r.V(0.3, 0.8, 0.12)));
      await frame(12);
      await way.carry(bench.sand, () => r.world(r.V(0, 0.83, 0)));
      await until(() => bench.sand.where === 'used', 'sandpaper on the plane');
    }
    const have = bench.view().loadG;
    if (plan[n] > have) {
      await way.carry(bench.weights.find((w) => w.where === 'home'), top);
      await until(() => bench.view().loadG === plan[n], `load ${plan[n]}`);
    }
    await way.carry(bench.block, start);
    await until(() => bench.model.block === 'resting', 'the block resting on the plane');
    await frame(8);
    if (way.picture && !n) await way.picture('placed');
    say('raising');
    const raised = await way.raise();
    say('slipped');
    await until(() => bench.model.block === 'stopped', 'the block at the stop');
    if (!session().canRead) throw new Error(`reading ${n + 1} was not accepted: ${practical.sheet().now.title}`);
    const h = Math.round(bench.hCm * 10) / 10;
    if (way.picture) await way.picture(n);
    say('looked');
    await way.type(String(Math.round(h * 10)));
    await way.type(String(Math.round((h / 50) * 100)));
    if (session().rows[n].mu === null) throw new Error(`row ${n + 1} was not filled: ${practical.sheet().now.title}`);
    say(`reading ${n + 1}: ${h}`);
    log.push({ h, mu: session().rows[n].mu, overshoot: +raised.toFixed(2) });
  }
  await way.type(String(Math.round((session().sum / 5) * 100)));
  for (const a of [0, 1, 2]) {
    if (way.picture && a === 0) await way.picture('question');
    await way.press(`pick:${a}`);
    await frame(12);
    if (way.picture && a === 1) await way.picture('answer');
    await way.press('next');
  }
  await frame(70);
  if (way.picture) await way.picture('result');
  const w = practical.sheet().card;
  return { log, phase: session().phase, score: `${w.score} / ${w.of}`, mean: session().mean, real: bench.model.mu.wood.s, sand: bench.model.mu.sandpaper.s };
}

const inHeadset = async (kind, seed) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => (m.type() === 'error' ? errors.push(m.text()) : process.env.VERBOSE && console.log(`     ${m.text()}`)));
  await page.goto(`${base}?emulate=1&seed=${seed}`);
  await page.waitForSelector('body.ready');
  await page.click('#enter');
  await page.waitForSelector('body.in-vr');
  await page.exposeFunction('snap', async (n) => out && page.screenshot({ path: `${out}/${kind}-${n}.png` }));
  const result = await page.evaluate(
    async ([robotSrc, performSrc, kind]) => {
      const r = new Function(`return (${robotSrc})()`)();
      const perform = new Function(`return ${performSrc}`)();
      const { picture, device, V, frame, panels, bench, until } = r;
      if (kind === 'hands') device.primaryInputMode = 'hand';
      // Look a little down at the bench, as a student would.
      device.quaternion.set(Math.sin(-0.16), 0, 0, Math.cos(-0.16));
      await frame(10);
      const c = kind === 'hands' ? device.hands.right : device.controllers.right;
      const other = kind === 'hands' ? device.hands.left : device.controllers.left;
      const q = new r.THREE.Quaternion();
      if (kind === 'hands') other.setPin({ anchor: 'wrist', target: [-0.5, 0.7, 0.9] });
      else other.position.set(-0.5, 0.7, 0.9);
      const down = (on) => (kind === 'hands' ? c.updatePinchValue(on ? 1 : 0) : c.updateButtonValue('trigger', on ? 1 : 0));
      let anchor = 'grasp';
      const put = (p) => {
        r.at.copy(p);
        if (kind === 'hands') c.setPin({ anchor, target: [p.x, p.y, p.z] });
        else {
          // The holding point of a controller is 2 cm in front of it.
          const dir = V(0, 0, -1).applyQuaternion(q);
          c.position.set(p.x - dir.x * 0.02, p.y - dir.y * 0.02, p.z - dir.z * 0.02);
          c.quaternion.set(q.x, q.y, q.z, q.w);
        }
      };
      const go = async (to, steps = 6) => {
        const from = r.at.clone();
        for (let i = 1; i <= steps; i++) {
          put(from.clone().lerp(to, i / steps));
          await frame();
        }
        await frame(2);
      };
      q.setFromEuler(new r.THREE.Euler(-0.7, 0, 0));
      const hold = async () => {
        down(true);
        await frame(4);
      };
      const open = async () => {
        down(false);
        await frame(4);
      };
      const way = {
        async carry(item, to) {
          await go(r.centre(item));
          await hold();
          if (item.where !== 'held') throw new Error(`could not pick up ${item.name}; holding ${window.lab.input?.hands.map((h) => h.held?.name)}, ${window.lab.input?.hands.map((h) => h.near.distanceTo(r.centre(item)).toFixed(3))}`);
          const lift = r.centre(item).sub(item.group.getWorldPosition(V()));
          await go(r.at.clone().add(V(0, 0.12, 0)), 4);
          await go(to().add(lift), 8);
          await open();
        },
        async lower() {
          if (bench.hCm < 0.5) return;
          await go(r.centre(bench.handle));
          await hold();
          await go(r.at.clone().add(V(0.05, -0.5, 0)), 10);
          await until(() => bench.hCm < 0.3, 'the plane flat');
          await open();
        },
        async raise() {
          await go(r.centre(bench.handle));
          await hold();
          if (!bench.lifting) throw new Error('could not hold the handle');
          const a0 = Math.atan2(0, 1);
          let a = a0;
          const from = r.at.clone();
          const hinge = r.world(V(-0.36, 0.805, 0));
          const arm = from.clone().sub(hinge);
          let slip = null;
          while (bench.model.block === 'resting') {
            a += 0.0017; // about 4.4 degrees a second at 45 frames a second
            put(hinge.clone().add(arm.clone().applyAxisAngle(V(0, 0, 1), a)));
            await frame();
            if (a > 0.8) throw new Error('never slipped');
          }
          slip = bench.hCm;
          await frame(6);
          await open();
          await frame(12);
          return bench.hCm - slip;
        },
        async press(id) {
          await until(() => panels.some((k) => k.shown === 1 && k.spot(id)), `the key ${id}`, 60);
          const p = panels.find((k) => k.spot(id));
          const s = p.spot(id);
          const out = V(0, 0, 1).transformDirection(p.mesh.matrixWorld);
          if (kind === 'hands') {
            anchor = 'index-tip';
            await go(s.clone().addScaledVector(out, 0.035), 4);
            await go(s.clone().addScaledVector(out, -0.009), 4);
            await go(s.clone().addScaledVector(out, 0.035), 2);
            anchor = 'grasp';
          } else {
            const from = s.clone().addScaledVector(out, 0.3);
            q.copy(r.facing(from, s));
            await go(from, 3);
            await hold();
            await open();
            q.setFromEuler(new r.THREE.Euler(-0.7, 0, 0));
          }
        },
        async type(digits) {
          for (const d of digits) await this.press(`key:${d}`);
          await this.press('key:ok');
        },
        async picture(n) {
          await picture(typeof n === 'number' ? `reading-${n}` : n);
        },
      };
      return perform(r, way);
    },
    [robot.toString(), perform.toString(), kind],
  );
  await page.close();
  return { kind, ...result, errors };
};

const onPhone = async (seed) => {
  const page = await phone.newPage({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => (m.type() === 'error' ? errors.push(m.text()) : process.env.VERBOSE && console.log(`     ${m.text()}`)));
  await page.goto(`${base}?test=1&seed=${seed}`);
  await page.waitForSelector('body.ready');
  await page.exposeFunction('snap', async (n) => out && page.screenshot({ path: `${out}/phone-${n}.png` }));
  const result = await page.evaluate(
    async ([robotSrc, performSrc]) => {
      const r = new Function(`return (${robotSrc})()`)();
      const perform = new Function(`return ${performSrc}`)();
      const { picture, stage, V, frame, bench, until } = r;
      const el = stage.renderer.domElement;
      const xy = (w) => {
        const p = w.clone().project(stage.camera);
        const b = el.getBoundingClientRect();
        return [b.left + ((p.x + 1) / 2) * b.width, b.top + ((1 - p.y) / 2) * b.height];
      };
      const fire = (type, [x, y]) => el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
      const settle = async () => {
        r.practical.look('bench');
        await until(() => !stage.glide, 'the camera', 300);
      };
      const way = {
        async carry(item, to) {
          await settle();
          const a = xy(r.centre(item));
          const b = xy(to());
          fire('pointerdown', a);
          await frame();
          if (item.where !== 'held') throw new Error(`could not pick up ${item.name}`);
          for (let i = 1; i <= 8; i++) {
            fire('pointermove', [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]);
            await frame();
          }
          fire('pointerup', b);
          await frame(3);
        },
        async lower() {
          if (bench.hCm < 0.5) return;
          await settle();
          const a = xy(r.centre(bench.handle));
          fire('pointerdown', a);
          for (let i = 0; i < 12; i++) {
            fire('pointermove', [a[0], a[1] + i * 40]);
            await frame();
          }
          await until(() => bench.hCm < 0.3, 'the plane flat');
          fire('pointerup', [a[0], a[1] + 480]);
        },
        async raise() {
          await settle();
          const a = xy(r.centre(bench.handle));
          fire('pointerdown', a);
          await frame();
          if (!bench.lifting) throw new Error('could not hold the handle');
          let y = 0;
          while (bench.model.block === 'resting') {
            fire('pointermove', [a[0], a[1] - (y += 0.6)]);
            await frame();
            if (y > 420) throw new Error('never slipped');
          }
          const slip = bench.hCm;
          await frame(6);
          fire('pointerup', [a[0], a[1] - y]);
          await frame(6);
          return bench.hCm - slip;
        },
        async press(id) {
          if (id === 'begin') return document.getElementById('begin').click(), frame(4);
          const b = document.querySelector(`#sheet [data-a="${id}"]`);
          if (!b || b.disabled) throw new Error(`no button ${id}`);
          b.click();
          await frame(2);
        },
        async type(digits) {
          for (const d of digits) await this.press(`key:${d}`);
          await this.press('key:ok');
        },
        async picture(n) {
          await frame(20);
          await until(() => !stage.glide, 'the camera', 300);
          await new Promise((f) => setTimeout(f, 600));
          await picture(typeof n === 'number' ? `reading-${n}` : n);
        },
      };
      return perform(r, way);
    },
    [robot.toString(), perform.toString()],
  );
  await page.close();
  return { kind: 'phone', ...result, errors };
};

let failed = 0;
const only = process.env.ONLY;
const jobs = { controllers: () => inHeadset('controllers', 5), hands: () => inHeadset('hands', 8), phone: () => onPhone(12) };
await Promise.all(
  Object.entries(jobs)
    .filter(([name]) => !only || name === only)
    .map(async ([name, job]) => {
    const t = Date.now();
    try {
      const r = await job();
      assert.equal(r.phase, 'result');
      assert.equal(r.score, '10 / 10');
      assert.ok(Math.abs(r.mean / r.real - 1) < 0.06, `mean ${r.mean} against ${r.real}`);
      assert.ok(r.log[5].mu > r.log[0].mu + 0.05, 'sandpaper grips more than wood');
      assert.deepEqual(r.errors, []);
      console.log(`ok   ${name}: 6 readings, mean μ ${r.mean}, built-in μ ${r.real.toFixed(3)}, score ${r.score}, ${((Date.now() - t) / 1000).toFixed(0)} s`);
      console.log('    ', r.log.map((x) => `${x.h}→${x.mu}`).join('  '));
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}: ${e.message.split('\n')[0]}`);
    }
  }),
);
await browser.close();
await phone.close();
await server.close();
process.exit(failed ? 1 : 0);
