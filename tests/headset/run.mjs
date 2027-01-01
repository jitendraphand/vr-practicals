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
  return { now: () => frames, picture, stage, practical, panels, device, THREE, bench, V, frame, until, world, centre, facing, at: V(0.2, 1.1, 0.4) };
}

/** The steps of the practical, written once. `way` supplies the hands. */
async function perform(r, way) {
  const { bench, practical, frame, until } = r;
  const session = () => practical.session;
  const log = [];
  // Every line of narration that is asked for, in order.
  const said = [];
  const { clips } = window.lab;
  const { play, stop } = clips;
  // The pretend student lives faster than real time, so here a line lasts a set number of frames and not its real length.
  let ends = 0;
  clips.play = (n) => (said.push(n), (ends = r.now() + 60), play(n));
  clips.stop = () => ((ends = 0), stop());
  clips.playing = () => r.now() < ends;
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
    // Long enough to glance at the card, so that the next line has time to start.
    await frame(24);
    if (n === 5) {
      for (const w of bench.weights) await way.carry(w, () => r.world(r.V(0.3, 0.8, 0.12)));
      await frame(24);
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
    await frame(80);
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
  return { log, said, phase: session().phase, score: `${w.score} / ${w.of}`, mean: session().mean, real: bench.model.mu.wood.s, sand: bench.model.mu.sandpaper.s };
}

/** The lesson, from the menu to the last card: lifts the lens, watches the race twice, answers, and visits the other practical. */
async function lessonRun(r, way, wrong) {
  const { frame, until, V, stage, practical } = r;
  const { clips } = window.lab;
  const s = practical.session;
  stage.test.dt = 1 / 30;
  const said = [];
  const ids = [];
  const { play, stop } = clips;
  let ends = 0;
  clips.play = (n) => (said.push(n), (ends = r.now() + 60), play(n));
  clips.stop = () => ((ends = 0), stop());
  clips.playing = () => r.now() < ends;
  const old = stage.onFrame;
  stage.onFrame = (...a) => (old(...a), ids.at(-1) !== s.id && ids.push(s.id));
  const shot = async (n) => way.picture && way.picture(n);
  // Listening goes by in longer strides than doing.
  const reach = async (id) => {
    stage.test.dt = 1 / 15;
    await until(() => s.id === id, id, 6000);
    stage.test.dt = 1 / 30;
  };
  await shot('menu');
  await way.press('begin');
  await reach('concept4');
  await until(() => practical.sheet().cue?.thing === 'lens', 'the words that ask for the lens', 900);
  await shot('lens-asked');
  const lens = practical.lens;
  const over = async (i) => {
    const eye = stage.head(V());
    const to = practical.track.deck.localToWorld(V((i - 2) * 0.4, 0, 1.4));
    await way.steer(lens.group, eye.clone().lerp(to, stage.inVR ? 0.36 / eye.distanceTo(to) : 0.45));
    await until(() => lens.target === i, `the lens over slide ${i + 1}, not ${lens.target + 1}`, 60);
  };
  await way.grab(lens.thing);
  if (!lens.held) throw new Error('could not pick up the lens');
  await over(0);
  await frame(30);
  await shot('lens-marble');
  await reach('concept5');
  if (!lens.held) throw new Error('the lens was lost between two steps');
  await over(4);
  await frame(30);
  await shot('lens-gravel');
  await reach('concept6');
  await way.letGo();
  const card = () => practical.sheet().card;
  await until(() => card()?.kind === 'compare', 'the five times', 6000);
  await frame(20);
  await shot('times');
  await way.press('again:race');
  await reach('race3');
  await until(() => card()?.kind === 'compare', 'the five times once more', 6000);
  await frame(20);
  await way.press('next');
  await until(() => card()?.kind === 'choice', 'the what-if question', 6000);
  const answer = (c, miss) => {
    const q = card();
    const good = { whatif: 2, case1: 2, case2: 3, case3: 1, case4: 2, case5: 0 }[c];
    return miss ? (good + 1) % q.options.length : good;
  };
  await frame(20);
  await shot('whatif');
  await way.press(`pick:${answer('whatif', wrong.includes('whatif'))}`);
  await reach('outro1');
  for (let n = 1; n <= 5; n++) {
    await reach(`case${n}`);
    await frame(20);
    const miss = wrong.includes(`case${n}`);
    await way.press(`pick:${answer(`case${n}`, miss)}`);
    await frame(12);
    const q = card();
    if ((q.picked === q.correct) === miss) throw new Error(`case ${n} was marked wrongly`);
    if (n === 2) await shot('case2');
    await way.press('next');
  }
  await reach('finish');
  await frame(60);
  await shot('finish');
  const end = card();
  const heard = [...said];
  await way.press('go:measure');
  await until(() => window.lab.practical !== practical, 'the measuring practical', 200);
  await frame(40);
  await shot('measure');
  if (window.lab.practical.begun) throw new Error('the measuring practical should open on its first page');
  await way.press('go:lesson');
  await until(() => window.lab.practical === practical, 'the lesson again', 200);
  await frame(30);
  const back = s.id;
  await way.press('next');
  await frame(4);
  if (s.id !== 'intro1') throw new Error('the lesson did not start again');
  return { said: heard, ids, score: end.score, ideas: end.ideas.map((x) => x.right), back };
}

/** The student's hands in the headset: real controllers or bare hands. */
async function withHands(r, kind) {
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
    async grab(item) {
      await go(r.centre(item));
      await hold();
    },
    /** Moves the hand so that what it holds comes to this place. */
    async steer(group, to) {
      for (let i = 0; i < 3; i++) await go(r.at.clone().add(to.clone().sub(group.getWorldPosition(V()))), 6);
    },
    letGo: open,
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
  return way;
}

/** One finger on a phone. */
function withTouch(r) {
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
  let finger = [0, 0];
  const way = {
    async grab(item) {
      await settle();
      fire('pointerdown', (finger = xy(r.centre(item))));
      await frame(4);
    },
    async steer(group, to) {
      for (let i = 0; i < 3; i++) {
        const a = xy(group.getWorldPosition(V()));
        const b = xy(to);
        finger = [finger[0] + b[0] - a[0], finger[1] + b[1] - a[1]];
        fire('pointermove', finger);
        await frame(20);
      }
    },
    async letGo() {
      fire('pointerup', finger);
      await frame(4);
    },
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
      if (id === 'begin' || id.startsWith('go:')) {
        const b = document.querySelector(`#sheet [data-a="${id}"]`) ?? document.querySelector(`#landing [data-begin="${id === 'begin' ? (window.lab.practical.setting === 'slides' ? 'lesson' : 'measure') : id.slice(3)}"]`);
        b.click();
        return frame(4);
      }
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
  return way;
}

const inHeadset = async (kind, seed, lesson = null) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => (m.type() === 'error' ? errors.push(m.text()) : process.env.VERBOSE && console.log(`     ${m.text()}`)));
  await page.goto(`${base}?emulate=1&seed=${seed}${lesson ? '' : '&open=measure'}`);
  await page.waitForSelector('body.ready', { timeout: 90000 });
  await page.click('#enter');
  await page.waitForSelector('body.in-vr', { timeout: 90000 });
  await page.exposeFunction('snap', async (n) => out && page.screenshot({ path: `${out}/${lesson ? 'lesson-' : ''}${kind}-${n}.png` }));
  const result = await page.evaluate(
    async ([robotSrc, performSrc, waySrc, wrong, kind]) => {
      const r = new Function(`return (${robotSrc})()`)();
      const perform = new Function(`return ${performSrc}`)();
      const way = await new Function(`return ${waySrc}`)()(r, kind);
      return perform(r, way, wrong);
    },
    [robot.toString(), (lesson ? lessonRun : perform).toString(), withHands.toString(), lesson, kind],
  );
  await page.close();
  return { kind, ...result, errors };
};

/** Walks about with the sticks and by pointing at the floor, and checks that everything is still in reach afterwards. */
const walking = async (seed) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${base}?emulate=1&seed=${seed}&open=measure`);
  await page.waitForSelector('body.ready', { timeout: 90000 });
  await page.click('#enter');
  await page.waitForSelector('body.in-vr', { timeout: 90000 });
  await page.exposeFunction('snap', async (n) => out && page.screenshot({ path: `${out}/walk-${n}.png` }));
  const result = await page.evaluate(
    async ([robotSrc]) => {
      const r = new Function(`return (${robotSrc})()`)();
      const { device, V, frame, bench, until, picture, THREE, stage, practical } = r;
      const { walk, headset, prefs } = window.lab;
      const near = (a, b, e, what) => {
        if (Math.abs(a - b) > e) throw new Error(`${what}: ${a.toFixed(3)} instead of ${b.toFixed(3)}`);
      };
      const turn = () => {
        const q = new THREE.Quaternion();
        stage.head(V(), q);
        const a = V(0, 0, -1).applyQuaternion(q).applyAxisAngle(V(0, 1, 0), -stage.room.rotation.y);
        return Math.atan2(-a.x, -a.z);
      };
      const L = device.controllers.left;
      const R = device.controllers.right;
      const stick = (c, x, y) => c.updateAxes('thumbstick', x, y);
      const rest = async (n = 20) => (stick(L, 0, 0), stick(R, 0, 0), await frame(n));
      R.position.set(0.3, 1.1, -0.2);
      L.position.set(-0.3, 1.1, -0.2);
      await frame(12);
      practical.act('begin');
      await frame(10);
      const start = walk.where();
      const tall = stage.head(V()).y;
      near(start.x, 0, 0.05, 'the starting place');

      // Walking: about 1.25 m in a second, straight back from the bench.
      stick(L, 0, 1);
      await frame(45);
      await rest();
      let p = walk.where();
      near(p.z - start.z, 1.25, 0.15, 'one second of walking');
      near(p.x, start.x, 0.03, 'walking straight');
      near(stage.head(V()).y, tall, 0.01, 'the height of the eyes');
      if (!headset.away) throw new Error('the way back was not offered');
      await picture('back');

      // Turning in steps: one push is one step, however long it is held.
      const a = turn();
      stick(R, 1, 0);
      await frame(30);
      await rest();
      near(turn() - a, -Math.PI / 4, 0.02, 'one step of turning');
      const q = walk.where();
      near(Math.hypot(q.x - p.x, q.z - p.z), 0, 0.02, 'turning on the spot');
      await picture('turned');

      // Forward is now where the student faces.
      stick(L, 0, -1);
      await frame(20);
      await rest();
      p = walk.where();
      if (!(p.x > q.x + 0.25 && p.z < q.z - 0.25)) throw new Error('did not walk the way they were facing');

      // Walls and furniture stop the way: push in every direction for a long time.
      for (const [x, y] of [[1, 0], [0, -1], [-1, 0], [0, 1], [0.7, -0.7], [-0.7, 0.7]]) {
        stick(L, x, y);
        await frame(200);
        p = walk.where();
        if (Math.abs(p.x) > 3.7 || p.z < -3.1 || p.z > 3.3) throw new Error(`walked out of the room at ${p.x}, ${p.z}`);
      }
      await rest();
      await picture('corner');

      // Smooth turning, when it is chosen.
      prefs.smooth = true;
      const s0 = turn();
      stick(R, -1, 0);
      await frame(23);
      await rest();
      if (Math.abs(Math.atan2(Math.sin(turn() - s0), Math.cos(turn() - s0))) < 0.45) throw new Error('smooth turning did not turn');
      prefs.smooth = false;

      // Pressing a stick goes home, and the bench is in front again.
      L.updateButtonValue('thumbstick', 1);
      await frame(3);
      L.updateButtonValue('thumbstick', 0);
      await frame(30);
      p = walk.where();
      near(p.x, 0, 0.03, 'back at the bench');
      near(p.z, 0.6, 0.03, 'back at the bench');
      near(turn(), 0, 0.02, 'facing the bench');

      // A thing in the hand comes along, keeps its place in the hand, and can still be put down properly.
      const grip = async (to) => {
        R.position.set(to.x, to.y + 0.02, to.z);
        R.quaternion.set(Math.sin(-0.75), 0, 0, Math.cos(-0.75));
        await frame(6);
      };
      await grip(r.centre(bench.block));
      R.updateButtonValue('trigger', 1);
      await frame(6);
      if (bench.block.where !== 'held') throw new Error('could not pick up the block');
      const gap = () => r.centre(bench.block).distanceTo(V().copy(R.position));
      const g0 = gap();
      stick(L, 0, 1);
      for (let i = 0; i < 30; i++) {
        await frame();
        near(gap(), g0, 0.012, 'the block in the hand while walking');
      }
      await rest(4);
      stick(R, 1, 0);
      await frame(6);
      stick(R, 0, 0);
      await frame(4);
      near(gap(), g0, 0.012, 'the block in the hand after turning');
      R.updateButtonValue('trigger', 0);
      await until(() => bench.block.where === 'home', 'the block back on its tray');

      // Standing at the side of the bench, the keypad comes within reach of the new place.
      L.updateButtonValue('thumbstick', 1);
      await frame(3);
      L.updateButtonValue('thumbstick', 0);
      await frame(30);
      stick(L, 1, 0);
      await frame(14);
      await rest(10);
      bench.putBlock(0.42);
      await frame(4);
      while (bench.model.block === 'resting') {
        bench.model.target = bench.model.theta + 0.006;
        await frame();
      }
      bench.model.target = bench.model.theta;
      await until(() => headset.card.shown === 1, 'the keypad', 200);
      await frame(40);
      const far = headset.card.group.getWorldPosition(V()).distanceTo(stage.head(V()));
      near(far, 0.46, 0.08, 'the keypad within reach');
      await picture('keypad');

      // Bare hands, and a trigger: point at the floor and go there.
      stick(L, 0, 1);
      await frame(30);
      await rest(30);
      const b4 = walk.where();
      R.position.set(0.25, 1.2, -0.15);
      const spot = stage.room.localToWorld(V(b4.x + 0.2, 0, b4.z + 0.62));
      const look = r.facing(V().copy(R.position), spot);
      R.quaternion.set(look.x, look.y, look.z, look.w);
      await frame(20);
      await picture('floor');
      R.updateButtonValue('trigger', 1);
      await frame(3);
      R.updateButtonValue('trigger', 0);
      await frame(30);
      p = walk.where();
      near(p.z, b4.z + 0.62, 0.12, 'going to the spot on the floor');
      return { at: [p.x.toFixed(2), p.z.toFixed(2)] };
    },
    [robot.toString()],
  );
  await page.close();
  assert.deepEqual(errors, []);
  return result;
};

const onPhone = async (seed, lesson = null) => {
  const page = await phone.newPage({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => (m.type() === 'error' ? errors.push(m.text()) : process.env.VERBOSE && console.log(`     ${m.text()}`)));
  await page.goto(`${base}?test=1&seed=${seed}${lesson ? '' : '&open=measure'}`);
  await page.waitForSelector('body.ready', { timeout: 90000 });
  await page.exposeFunction('snap', async (n) => out && page.screenshot({ path: `${out}/${lesson ? 'lesson-' : ''}phone-${n}.png` }));
  const result = await page.evaluate(
    async ([robotSrc, performSrc, waySrc, wrong]) => {
      const r = new Function(`return (${robotSrc})()`)();
      const perform = new Function(`return ${performSrc}`)();
      const way = await new Function(`return ${waySrc}`)()(r);
      return perform(r, way, wrong);
    },
    [robot.toString(), (lesson ? lessonRun : perform).toString(), withTouch.toString(), lesson],
  );
  await page.close();
  return { kind: 'phone', ...result, errors };
};

let failed = 0;
const only = process.env.ONLY;
const MISSED = { 'lesson-controllers': [], 'lesson-hands': ['whatif', 'case1', 'case2', 'case3', 'case4', 'case5'], 'lesson-phone': ['case2', 'case4'] };
const jobs = {
  walking: () => walking(5),
  'lesson-controllers': () => inHeadset('controllers', 5, MISSED['lesson-controllers']),
  'lesson-hands': () => inHeadset('hands', 8, MISSED['lesson-hands']),
  'lesson-phone': () => onPhone(12, MISSED['lesson-phone']),
  controllers: () => inHeadset('controllers', 5), hands: () => inHeadset('hands', 8), phone: () => onPhone(12),
};
// Two at a time: each one draws without a graphics card, and more than that starves a small test machine.
const queue = Object.entries(jobs).filter(([name]) => !only || name.startsWith(only));
const work = async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [name, job] = next;
    const t = Date.now();
    try {
      const r = await job();
      if (name === 'walking') {
        console.log(`ok   walking: sticks, turning, walls, things in hand, keypad and floor, ${((Date.now() - t) / 1000).toFixed(0)} s`);
        continue;
      }
      if (name.startsWith('lesson')) {
        assert.deepEqual(r.errors, []);
        const wrong = MISSED[name];
        const right = [1, 2, 3, 4, 5].map((n) => !wrong.includes(`case${n}`));
        assert.deepEqual(r.ideas, right);
        assert.equal(r.score, right.filter(Boolean).length);
        assert.ok(r.said.includes(wrong.includes('whatif') ? 'whatif.wrong' : 'whatif.right'));
        for (const line of ['intro1', 'concept3', 'lens1', 'race2', 'race6', 'know1', 'know2', 'know3', 'outro4', 'finish']) assert.ok(r.said.includes(line), `never said "${line}": ${r.said}`);
        for (const n of [1, 2, 3, 4, 5]) assert.ok(r.said.includes(`case${n}`));
        assert.ok(!r.said.some((x, i) => x === r.said[i - 1]), `said twice in a row: ${r.said}`);
        console.log(`ok   ${name}: whole lesson, ${r.score} of 5 cases, the lens, two races and a visit to the other practical, ${((Date.now() - t) / 1000).toFixed(0)} s`);
        continue;
      }
      assert.equal(r.phase, 'result');
      assert.equal(r.score, '10 / 10');
      assert.ok(Math.abs(r.mean / r.real - 1) < 0.06, `mean ${r.mean} against ${r.real}`);
      assert.ok(r.log[5].mu > r.log[0].mu + 0.05, 'sandpaper grips more than wood');
      assert.deepEqual(r.errors, []);
      const way = { controllers: 'controller', hands: 'hand', phone: 'pointer' }[name];
      for (const line of [`place.${way}`, `raise.${way}`, 'slipped', 'read', 'saved', 'sand', 'question1']) assert.ok(r.said.includes(line), `never said "${line}": ${r.said}`);
      // The pretend student is so quick that one of the two lines about the weights can be skipped.
      assert.ok(r.said.some((s) => /^add/.test(s)));
      assert.match(r.said.at(-1), /^result/);
      for (const n of ['place', 'raise', 'flat']) assert.ok(r.said.filter((s) => s.startsWith(`${n}.`) && !s.endsWith('.short')).length <= 2, `${n} was read in full too often`);
      assert.ok(!r.said.some((s, i) => s === r.said[i - 1]), `said twice in a row: ${r.said}`);
      console.log(`ok   ${name}: 6 readings, mean μ ${r.mean}, built-in μ ${r.real.toFixed(3)}, score ${r.score}, ${((Date.now() - t) / 1000).toFixed(0)} s`);
      console.log('    ', r.log.map((x) => `${x.h}→${x.mu}`).join('  '));
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}: ${e.message.split('\n')[0]}`);
    }
  }
};
await Promise.all([work(), work()]);
await browser.close();
await phone.close();
await server.close();
process.exit(failed ? 1 : 0);
