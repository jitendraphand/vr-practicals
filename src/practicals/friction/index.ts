// Joins the apparatus (bench), the record sheet (session) and the words (content) into one practical.
import type { Action, Sheet } from '../../base/sheet.ts';
import type { Practical } from '../../base/practical.ts';
import type { Stage } from '../../base/stage.ts';
import { sound } from '../../base/sound.ts';
import { Bench } from './bench.ts';
import { TEXT } from './content.ts';
import type { Rand } from './physics.ts';
import { FrictionSession } from './session.ts';

export class FrictionPractical implements Practical {
  static board = { title: TEXT.title, aim: TEXT.aim, lines: TEXT.boardLines };
  bench: Bench;
  session: FrictionSession;
  private stage: Stage;
  private zoomed = false;

  constructor(stage: Stage, rand: Rand) {
    this.stage = stage;
    const b = (this.bench = new Bench(stage.bench, rand));
    this.session = new FrictionSession(() => b.model.mu);
    b.onPlaced = () => this.session.placed();
    b.onBlocked = () => this.session.say(TEXT.note.sheetBlocked);
    b.model.onSlip = (e) => {
      this.session.observe(b.view());
      this.session.slipped(e);
      sound.slip();
      b.lifting?.pulse(0.9, 90);
    };
    b.model.onStop = (v) => sound.thud(v);
  }
  get things() {
    return this.bench.things;
  }
  act(a: Action) {
    if (a === 'next' && this.session.phase === 'result') {
      this.bench.newBlock();
      this.session = new FrictionSession(() => this.bench.model.mu);
      return true;
    }
    return this.session.act(a);
  }
  update(dt: number) {
    this.bench.update(dt);
    this.session.observe(this.bench.view());
    // On a flat screen, go up to the scale when there is something to read there, and come back after.
    const zoom = this.session.canRead && !this.bench.lifting && this.bench.model.block === 'stopped';
    if (zoom !== this.zoomed) {
      this.zoomed = zoom;
      if (!this.stage.inVR) this.stage.look(zoom ? 'scale' : 'bench', false, this.bench.hCm / 100);
    }
  }
  sheet(): Sheet {
    return this.session.sheet();
  }
}
