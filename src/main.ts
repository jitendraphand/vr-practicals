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
import { SlidesPractical } from './practicals/slides/index.ts';
import { STEPS } from './practicals/slides/content.ts';
import type { Practical } from './base/practical.ts';
import { seeded } from './base/random.ts';
import { Walk } from './base/walk.ts';
import { Narrator } from './base/narrator.ts';
import { voice } from './base/voice.ts';
import { flip, prefs } from './base/prefs.ts';
import { sounds } from './base/ui/faces.ts';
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
  const rand = seeded(seed ? Number(seed) : crypto.getRandomValues(new Uint32Array(1))[0]);
  // The lesson and the measuring practical share the room, the panels and the voice. Each is built when it is first opened.
  type Name = 'lesson' | 'measure';
  const built: Partial<Record<Name, Practical>> = {};
  const build = (n: Name): Practical => (n === 'lesson' ? new SlidesPractical(stage) : new FrictionPractical(stage, rand));
  let practical!: Practical;
  const headset = new Headset(stage);
  const walk = new Walk(stage);
  const clips = voice({ ...FrictionPractical.narration, ...SlidesPractical.narration });
  const narrator = new Narrator(clips);
  narrator.on = prefs.voice;
  sounds.voice = clips.files.length > 0;

  const open = (n: Name) => {
    if (practical === built[n] && practical) return;
    practical?.show(false);
    practical = built[n] ??= build(n);
    practical.holder = (item) => [input.pointer, ...input.hands].find((i) => i.held === item) ?? null;
    stage.arrange(practical.setting);
    practical.show(true);
    headset.use(practical.places);
    narrator.forget();
    document.body.dataset.lab = n;
    practical.look('bench');
    if (lab) lab.practical = practical;
  };
  const act = (a: string) => {
    if (a.startsWith('go:')) {
      sound.key();
      return walk.jump(() => open(a.slice(3) as Name));
    }
    if (a === 'recentre') return walk.home();
    if (a === 'again') {
      if (!prefs.voice) flip('voice');
      return narrator.again();
    }
    if (a === 'voice' || a === 'smooth' || a === 'shade') {
      flip(a);
      sound.key();
      if (a === 'voice') narrator.set(prefs.voice);
      return;
    }
    if (practical.act(a)) sound.key();
  };
  const dom = new PanelDom($('sheet'), act);
  const input = new Input(stage, () => practical.things, () => headset.panels, act, wakeSound);
  input.onEmpty = (i) => void walk.go(i);
  dom.onCover = (c) => stage.covered(c);

  let lab: Record<string, unknown> | null = null;
  const first = query.get('open');
  open(first === 'measure' ? 'measure' : 'lesson');

  stage.onFrame = (dt) => {
    walk.update(dt, input.hands, practical.busy);
    input.update();
    walk.point(dt, input.hands, (i) => input.idle.has(i));
    practical.update(dt, input.kind, (say) => narrator.over(say));
    headset.away = stage.inVR && walk.away;
    const s = practical.sheet();
    // The first screen of a phone has its own words, and may not make a sound before it is touched.
    if (stage.inVR || practical.begun) narrator.update(s.now.say, input.kind, dt);
    headset.update(s, practical.scale, stage.inVR, dt);
    if (!stage.inVR) dom.draw(s);
  };

  const hint = $('hint');
  stage.onSession = (on) => {
    input.kind = on ? 'controller' : 'pointer';
    document.body.classList.toggle('in-vr', on);
    narrator.forget();
    if (!on) clips.stop();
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
  const begins = [...document.querySelectorAll<HTMLButtonElement>('button[data-begin]')];
  enter.addEventListener('click', go);
  enter2.addEventListener('click', go);
  for (const b of begins)
    b.addEventListener('click', () => {
      wakeSound();
      open(b.dataset.begin as Name);
      act('begin');
    });
  const looks = [...document.querySelectorAll<HTMLButtonElement>('button[data-look]')];
  for (const b of looks)
    b.addEventListener('click', () => {
      practical.look(b.dataset.look!);
      for (const x of looks) x.hidden = x === b;
    });

  const ok = await stage.canEnterVR();
  enter.hidden = enter2.hidden = !ok;
  for (const b of begins) b.disabled = false;
  document.body.classList.toggle('has-vr', ok);
  hint.textContent = ok ? 'Sit or stand with your arms free, then press Enter VR.' : 'For VR, open this page in the browser of a Meta\u00a0Quest\u00a03.';
  // Installed on the headset as an app, it should open straight into VR.
  if (ok && 'getDigitalGoodsService' in window) void go();

  if (query.has('emulate') || query.has('test')) Object.assign(window, { lab: (lab = { input, stage, practical, headset, walk, narrator, clips, prefs, device, THREE, TABLE_Y, open }), STEPS: STEPS.map((x) => x.id) });
  document.body.classList.add('ready');
  if (import.meta.env.PROD && 'serviceWorker' in navigator && !query.has('emulate') && !query.has('test')) void keepOffline(clips.files);
}

start().catch((e) => {
  console.error(e);
  $('hint').textContent = 'The 3D view could not start in this browser. Try Chrome, or the Quest 3 browser.';
  for (const b of document.querySelectorAll<HTMLElement>('button[data-begin]')) b.hidden = true;
});

/** Keeps everything the practical needs on the device, including the hands and controllers that load only in VR. */
async function keepOffline(more: string[]) {
  try {
    await navigator.serviceWorker.register('./sw.js');
    const ready = await navigator.serviceWorker.ready;
    const seen = performance.getEntriesByType('resource').map((e) => e.name);
    const files = [...seen, ...[...Object.values(MODELS), ...more].map((u) => new URL(u, location.href).href)].filter((u) => u.startsWith(location.origin) && !u.includes('sw.js'));
    ready.active?.postMessage([location.href.split(/[?#]/)[0], ...new Set(files)]);
  } catch {
    /* works online all the same */
  }
}
