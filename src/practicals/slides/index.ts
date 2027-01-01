// Joins the slides (track), the lens, the scenes and the flow of the lesson (session) into one practical.
import * as THREE from 'three';
import type { Grabbable, Interactor } from '../../base/input.ts';
import type { Places, Practical } from '../../base/practical.ts';
import type { Action, Kind, Sheet } from '../../base/sheet.ts';
import type { Stage, View } from '../../base/stage.ts';
import { sound } from '../../base/sound.ts';
import { Petals } from '../../base/petals.ts';
import { clips } from '../../base/voice.ts';
import { ROUGHEST } from './content.ts';
import { Lens } from './lens.ts';
import { Scenes } from './scenes.ts';
import { SlidesSession } from './session.ts';
import { Track } from './track.ts';

const WIDE: View = { at: [0, 0.98, -1.35], from: [0, 0.42, 1], w: 2.2, h: 1.95, tall: 1.1 };
const TABLE: View = { at: [0, 0.9, -1.2], from: [0, 0.3, 1], w: 2.75, h: 1.05, tall: 0.75 };
const SKY: View = { at: [0, 1.15, -1.5], from: [0, 0.04, 1], w: 2.5, h: 1.3, tall: 0 };

export class SlidesPractical implements Practical {
  setting = 'slides' as const;
  places: Places = { guide: { at: [0, 2.2, -2.2], scale: 2.6 }, register: false, moving: { at: [-0.72, 0.92, 0.12], scale: 1 } };
  holder: (item: Grabbable) => Interactor | null = () => null;
  session = new SlidesSession();
  track: Track;
  lens: Lens;
  static narration = clips(import.meta.glob<string>('../../assets/voice/slides/*.mp3', { eager: true, query: '?url', import: 'default' }));
  private scenes: Scenes;
  private stage: Stage;
  private petals: Petals;
  private group = new THREE.Group();
  private scene = 'slides';
  private heard = '';

  constructor(stage: Stage) {
    this.stage = stage;
    stage.bench.add(this.group);
    this.track = new Track(this.group, stage.pic);
    this.lens = new Lens(this.group, stage.pic);
    this.scenes = new Scenes(this.group, stage.pic);
    this.petals = new Petals(this.group, 0.5);
    this.petals.mesh.position.set(0, 0, -0.6);
    this.petals.mesh.scale.set(1.8, 1, 1.5);
  }
  get begun() {
    return this.session.begun;
  }
  get busy() {
    return false;
  }
  get things() {
    return this.lens.group.visible ? [this.lens.thing] : [];
  }
  show(on: boolean) {
    this.group.visible = on;
    this.scene = '';
    if (!on) {
      this.stage.lab.dim(1);
      sound.rumble(0);
    }
  }
  act(a: Action) {
    return this.session.act(a === 'redo' ? 'again:race' : a);
  }
  look() {
    const s = this.session.look().scene;
    this.stage.look(s === 'slides' ? WIDE : s === 'space' ? SKY : TABLE);
  }

  /** Sounds that go with what just happened. */
  private listen(s: Sheet) {
    const c = s.card;
    const now = `${c?.kind}|${c?.kind === 'choice' ? c.question + c.picked : ''}`;
    if (now === this.heard) return;
    const was = this.heard;
    this.heard = now;
    if (!was) return;
    if (c?.kind === 'ideas') (sound.done(), c.score >= 3 && this.petals.fall());
    else if (c?.kind === 'choice' && c.picked !== null) c.picked === c.correct ? sound.good() : sound.oops();
    else if (was.startsWith('welcome')) sound.begin();
  }

  update(dt: number, _kind: Kind, heard: (say: string) => boolean | null) {
    this.session.update(dt, heard);
    const l = this.session.look();
    const eye = this.stage.bench.worldToLocal(this.stage.head(new THREE.Vector3()));
    if (l.scene !== this.scene) {
      this.scene = l.scene;
      const light = this.scenes.show(l.scene);
      this.track.group.visible = l.scene === 'slides';
      this.stage.lab.dim(light);
      this.look();
    }
    this.track.update(dt, l, eye);
    this.scenes.update(l.t, dt);
    this.lens.size = this.stage.inVR ? 1 : 2.1;
    this.lens.both = l.step === 'concept5';
    this.lens.update(dt, l.lens, eye, (a, b) => this.track.find(a, b, l.ice !== null), this.session.sheet().cue?.thing === 'lens');
    this.session.holding = !!this.lens.held;
    const at = this.lens.target;
    if (at >= 0 && at <= ROUGHEST) this.session.seen[at] += dt;
    this.petals.update(dt);
    this.listen(this.session.sheet());
  }
  sheet(): Sheet {
    return this.session.sheet();
  }
}
