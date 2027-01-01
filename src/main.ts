import * as THREE from 'three';
import { Stage, TABLE_Y } from './base/stage.ts';
import { Input } from './base/input.ts';
import { Headset } from './base/ui/headset.ts';
import { PanelDom } from './base/ui/dom.ts';
import { loadFonts } from './base/ui/theme.ts';
import { loadPictures } from './base/pictures.ts';
import { wallTexture } from './base/textures.ts';
import { MODELS } from './base/hands.ts';
import { sound, wakeSound } from './base/sound.ts';
import { FrictionPractical } from './practicals/friction/index.ts';
import { seeded } from './base/random.ts';
import './style.css';

const query = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function start() {
  // ?emulate=1 pretends to be a Quest 3, for testing on a computer. Real visitors never download this part.
  let device: unknown = null;
  document.body.classList.toggle('emulate', query.has('emulate'));
  if (query.has('emulate')) device = await (await import('./base/emulator.ts')).pretendQuest3();

  const [pictures] = await Promise.all([loadPictures(), loadFonts()]);
  const stage = new Stage($('view'), pictures, wallTexture());
  const seed = query.get('seed');
  const practical = new FrictionPractical(stage, seeded(seed ? Number(seed) : crypto.getRandomValues(new Uint32Array(1))[0]));
  const headset = new Headset(stage);

  const act = (a: string) => {
    if (a === 'recentre') return stage.recentre();
    practical.session.kind = input.kind;
    if (practical.act(a)) sound.key();
  };
  const dom = new PanelDom($('sheet'), act);
  const input = new Input(stage, () => practical.things, () => headset.panels, act, wakeSound);
  practical.bench.holder = (item) => [input.pointer, ...input.hands].find((i) => i.held === item) ?? null;
  dom.onCover = (c) => stage.covered(c);

  stage.onFrame = (dt) => {
    input.update();
    practical.session.kind = input.kind;
    practical.update(dt);
    const s = practical.sheet();
    headset.update(s, practical.scale, stage.inVR, dt);
    if (!stage.inVR) dom.draw(s);
  };

  const hint = $('hint');
  stage.onSession = (on) => {
    input.kind = on ? 'controller' : 'pointer';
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
  const enter = $<HTMLButtonElement>('enter');
  const enter2 = $<HTMLButtonElement>('enter2');
  const begin = $<HTMLButtonElement>('begin');
  enter.addEventListener('click', go);
  enter2.addEventListener('click', go);
  begin.addEventListener('click', () => {
    wakeSound();
    act('begin');
  });
  const looks = [...document.querySelectorAll<HTMLButtonElement>('button[data-look]')];
  for (const b of looks)
    b.addEventListener('click', () => {
      practical.look(b.dataset.look as 'bench' | 'scale');
      for (const x of looks) x.hidden = x === b;
    });

  const ok = await stage.canEnterVR();
  enter.hidden = enter2.hidden = !ok;
  begin.disabled = false;
  begin.textContent = ok ? 'Use this screen' : 'Begin';
  begin.classList.toggle('second', ok);
  hint.textContent = ok ? 'Sit or stand with your arms free, then press Enter VR.' : 'For VR, open this page in the browser of a Meta\u00a0Quest\u00a03.';
  // Installed on the headset as an app, it should open straight into VR.
  if (ok && 'getDigitalGoodsService' in window) void go();

  if (query.has('emulate') || query.has('test')) Object.assign(window, { lab: { input, stage, practical, headset, device, THREE, TABLE_Y } });
  document.body.classList.add('ready');
  if (import.meta.env.PROD && 'serviceWorker' in navigator && !query.has('emulate') && !query.has('test')) void keepOffline();
}

start().catch((e) => {
  console.error(e);
  $('hint').textContent = 'The 3D view could not start in this browser. Try Chrome, or the Quest 3 browser.';
  $('begin').hidden = true;
});

/** Keeps everything the practical needs on the device, including the hands and controllers that load only in VR. */
async function keepOffline() {
  try {
    await navigator.serviceWorker.register('./sw.js');
    const ready = await navigator.serviceWorker.ready;
    const seen = performance.getEntriesByType('resource').map((e) => e.name);
    const files = [...seen, ...Object.values(MODELS).map((u) => new URL(u, location.href).href)].filter((u) => u.startsWith(location.origin) && !u.includes('sw.js'));
    ready.active?.postMessage([location.href.split(/[?#]/)[0], ...new Set(files)]);
  } catch {
    /* works online all the same */
  }
}
