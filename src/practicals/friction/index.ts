// Joins the apparatus (bench), the record sheet (session) and the words (content) into one practical.
import type { Action, Sheet } from '../../base/sheet.ts';
import type { Practical } from '../../base/practical.ts';
import type { Stage, View } from '../../base/stage.ts';
import { TABLE_Y } from '../../base/lab/layout.ts';
import { sound } from '../../base/sound.ts';
import { Bench, scaleView } from './bench.ts';
import { TEXT } from './content.ts';
import { Petals } from './petals.ts';
import type { Rand } from './physics.ts';
import { FrictionSession } from './session.ts';

const clips = (found: Record<string, string>) => Object.fromEntries(Object.entries(found).map(([path, url]) => [path.split('/').pop()!.replace('.mp3', ''), url]));

const WIDE: View = { at: [-0.035, TABLE_Y + 0.185, 0.05], from: [0, 0.5, 1], w: 1.02, h: 0.72 };

export class FrictionPractical implements Practical {
  bench: Bench;
  session: FrictionSession;
  private stage: Stage;
  /** Recorded narration, by name. Another language is another folder of clips with the same names. */
  static narration = clips(import.meta.glob<string>('../../assets/voice/en/*.mp3', { eager: true, query: '?url', import: 'default' }));
  private petals: Petals;
  private close = false;
  private heard = '';

  constructor(stage: Stage, rand: Rand) {
    this.stage = stage;
    this.petals = new Petals(stage.bench, TABLE_Y);
    const b = (this.bench = new Bench(stage.bench, stage.pic, rand));
    this.session = new FrictionSession(() => b.model.mu);
    b.onPlaced = () => this.session.placed();
    b.onBlocked = () => this.session.tell(TEXT.oops.sheetBlocked);
    b.model.onSlip = (e) => {
      this.session.observe(b.view());
      this.session.slipped(e);
      b.slip();
    };
    b.model.onStop = (v) => sound.thud(v);
    stage.look(WIDE, true);
  }
  get things() {
    return this.bench.things;
  }
  get scale() {
    return { picture: this.bench.parts.scale, hCm: this.bench.hCm };
  }
  act(a: Action) {
    if (a === 'next' && this.session.phase === 'result') {
      this.bench.newBlock();
      this.session = new FrictionSession(() => this.bench.model.mu);
      this.session.begun = true;
      return true;
    }
    return this.session.act(a);
  }
  /** Sounds that go with what just happened on the record sheet. */
  private listen(s: Sheet) {
    const c = s.card;
    const now = `${s.progress.done}|${c?.kind}|${s.now.tone === 'warn' ? s.now.title : ''}|${c?.kind === 'choice' ? c.verdict : ''}`;
    if (now === this.heard) return;
    const [done, kind, warn, verdict] = this.heard.split('|');
    const was = this.heard;
    this.heard = now;
    if (!was) return;
    if (c?.kind === 'result' && kind !== 'result') (sound.done(), this.petals.fall());
    else if (c?.kind === 'choice' && c.verdict && c.verdict !== verdict) c.picked === c.correct ? sound.good() : sound.oops();
    else if (Number(done) < s.progress.done && this.session.phase !== 'questions') (sound.write(), sound.good());
    else if (s.now.tone === 'warn' && s.now.title !== warn && !this.bench.lifting) sound.oops();
    else if (kind === 'welcome' && c?.kind !== 'welcome') sound.begin();
  }
  update(dt: number) {
    const s = this.sheet();
    this.bench.cue = s.cue;
    this.bench.triangle = this.session.canRead || (this.session.phase === 'readings' && s.card?.kind === 'keypad');
    this.bench.eye.copy(this.stage.eye);
    this.bench.update(dt);
    this.petals.update(dt);
    this.session.observe(this.bench.view());
    this.listen(s);
    // On a flat screen, go up to the scale when there is something to read there, and come back after.
    const close = this.session.canRead && !this.bench.lifting && this.bench.model.block === 'stopped';
    if (close !== this.close) {
      this.close = close;
      if (!this.stage.inVR) this.look(close ? 'scale' : 'bench');
    }
  }
  look(where: 'bench' | 'scale') {
    this.stage.look(where === 'scale' ? scaleView(this.bench.hCm) : WIDE);
  }
  sheet(): Sheet {
    return this.session.sheet();
  }
}
