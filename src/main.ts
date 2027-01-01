import * as THREE from 'three';
import { Stage, TABLE_Y } from './base/stage.ts';
import { Input } from './base/input.ts';
import { Panel3D, paintSteps, paintTable, paintWork } from './base/panel3d.ts';
import { PanelDom } from './base/paneldom.ts';
import { sound, wakeSound } from './base/sound.ts';
import { FrictionPractical } from './practicals/friction/index.ts';
import { seeded } from './base/random.ts';
import './style.css';

/** True in the one-file copy made for a quick look on a phone, which has no VR and no offline mode. */
const PREVIEW = import.meta.env.MODE === 'single';
const query = new URLSearchParams(location.search);

async function start() {
  // ?emulate=1 pretends to be a Quest 3, for testing on a computer. Real visitors never download this part.
  let device: unknown = null;
  document.body.classList.toggle('emulate', query.has('emulate'));
  if (query.has('emulate')) device = await (await import('./base/emulator.ts')).pretendQuest3();

  const stage = new Stage(document.getElementById('view')!, FrictionPractical.board);
  const seed = query.get('seed');
  const practical = new FrictionPractical(stage, seeded(seed ? Number(seed) : crypto.getRandomValues(new Uint32Array(1))[0]));

  const steps = new Panel3D(0.46, 0.57, 1800, paintSteps);
  const table = new Panel3D(0.56, 0.38, 1800, paintTable);
  const work = new Panel3D(0.27, 0.27, 3100, paintWork);
  steps.mesh.position.set(-0.58, TABLE_Y + 0.56, -0.26);
  steps.mesh.rotation.y = 0.5;
  table.mesh.position.set(0.6, TABLE_Y + 0.6, -0.26);
  table.mesh.rotation.y = -0.5;
  work.mesh.position.set(0.4, TABLE_Y + 0.105, 0.24);
  work.mesh.rotation.set(-0.85, -0.22, 0, 'YXZ');
  const panels = [steps, table, work];
  for (const p of panels) {
    p.mesh.visible = false;
    stage.bench.add(p.mesh);
  }

  const act = (a: string) => {
    if (a === 'recentre') return stage.recentre();
    if (practical.act(a)) sound.key();
  };
  const dom = new PanelDom(document.getElementById('sheet')!, act);
  const input = new Input(stage, () => practical.things, () => panels, act, wakeSound);

  stage.onFrame = (dt) => {
    input.update();
    practical.update(dt);
    const s = practical.sheet();
    if (stage.inVR) for (const p of panels) p.draw(s);
    else dom.draw(s);
  };

  const enter = document.getElementById('enter') as HTMLButtonElement;
  const hint = document.getElementById('hint')!;
  stage.onSession = (on) => {
    for (const p of panels) p.mesh.visible = on;
    document.body.classList.toggle('in-vr', on);
  };
  const go = async () => {
    wakeSound();
    try {
      await stage.enterVR();
    } catch (e) {
      hint.textContent = 'VR did not start. Close other VR apps and press the button again.';
      console.warn(e);
    }
  };
  enter.addEventListener('click', go);
  for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-look]'))
    b.addEventListener('click', () => stage.look(b.dataset.look as 'bench' | 'scale', false, practical.bench.hCm / 100));

  const ok = await stage.canEnterVR();
  enter.hidden = !ok;
  const flat = 'Drag the block, the weights and the red handle.';
  hint.textContent = ok ? 'Put on the headset, then press Enter VR.' : PREVIEW ? `Phone preview. ${flat}` : `${flat} For VR, open this link in the Quest 3 browser.`;
  // Installed on the headset as an app, it should open straight into VR.
  if (ok && 'getDigitalGoodsService' in window) void go();

  if (query.has('emulate') || query.has('test')) Object.assign(window, { lab: { input, stage, practical, panels: { steps, table, work }, device, THREE } });
  document.body.classList.add('ready');
}

start().catch((e) => {
  console.error(e);
  const h = document.getElementById('hint');
  if (h) h.textContent = 'The 3D view could not start in this browser. Try Chrome, or the Quest 3 browser.';
});

if (!PREVIEW && import.meta.env.PROD && 'serviceWorker' in navigator && !query.has('emulate') && !query.has('test')) {
  addEventListener('load', () => void keepOffline());
}

async function keepOffline() {
  try {
    await navigator.serviceWorker.register('./sw.js');
    const ready = await navigator.serviceWorker.ready;
    const files = [...document.querySelectorAll<HTMLElement>('script[src], link[href]')].map((e) => (e as HTMLScriptElement).src || (e as HTMLLinkElement).href);
    ready.active?.postMessage([location.href.split(/[?#]/)[0], ...files]);
  } catch {
    /* works online all the same */
  }
}
