// Reads each new step aloud, once. The words on the cards stay, so nothing depends on hearing it.
// What to say comes from the practical as a name, such as "raise". The clip is the first of these that exists:
//   raise.short (once the full one has been heard), raise.hand / raise.controller / raise.pointer, raise
// A name that ends with "!" is for a moment that cannot wait: it is said at once, and the next step lets it finish.
import type { Kind } from './sheet.ts';

/** What plays the clips. The real one is in voice.ts; the tests use a pretend one. */
export interface Player {
  has(name: string): boolean;
  play(name: string): void;
  /** Fades out quickly. */
  stop(): void;
  playing(): boolean;
}

/** A step has to stay for this long before it is read, so that quick changes are not chattered about. */
const SETTLE = 0.3;
/** The same step is not read again this soon. */
const AGAIN = 9;
/** Heard in full this many times, a step is then read in its short form. */
const FULL = 2;

export class Narrator {
  on = true;
  private player: Player;
  private clock = 0;
  private id = '';
  private speaking = '';
  private since = 0;
  private held = 0;
  private done = true;
  private kind: Kind = 'pointer';
  private heard = new Map<string, { times: number; at: number }>();
  constructor(player: Player) {
    this.player = player;
  }

  private clip(id: string, full: boolean) {
    const h = this.heard.get(id);
    id = id.replace('!', '');
    const names = [`${id}.${this.kind}`, id];
    if (!full && h && h.times >= FULL) names.unshift(`${id}.short`);
    return names.find((n) => this.player.has(n));
  }
  private speak(full = false) {
    const name = this.clip(this.id, full);
    this.done = true;
    if (!name) return;
    const h = this.heard.get(this.id) ?? { times: 0, at: 0 };
    this.heard.set(this.id, { times: h.times + 1, at: this.clock });
    this.speaking = this.id;
    this.player.play(name);
  }

  update(id: string, kind: Kind, dt: number) {
    this.clock += dt;
    this.kind = kind;
    if (id !== this.id) {
      this.id = id;
      this.since = this.held = 0;
      const h = this.heard.get(id);
      this.done = !!h && this.clock - h.at < AGAIN;
      if (!this.done && this.on && id.endsWith('!')) {
        if (this.player.playing()) this.player.stop();
        this.speak();
      }
    } else if (this.speaking.endsWith('!') && this.speaking !== id && this.player.playing() && this.held < 3) {
      this.held += dt;
      return;
    } else this.since += dt;
    if (this.since < SETTLE) return;
    // The student has moved on, so an old instruction would only be in the way. A step with nothing to say lets it finish.
    if (this.since - dt < SETTLE && this.speaking !== id && this.clip(id, true) && this.player.playing()) this.player.stop();
    if (!this.done && this.on) this.speak();
  }
  /** Whether this line has been read to its end. null: the voice is off, or there is no clip for it. */
  over(id: string): boolean | null {
    if (!this.on || !this.clip(id, true)) return null;
    return this.id === id && this.done && this.since >= SETTLE && !(this.speaking === id && this.player.playing());
  }
  /** Hear the current step again, in full. */
  again() {
    this.on = true;
    this.player.stop();
    this.speak(true);
  }
  /** Turns the voice on or off. Turning it on reads the current step. */
  set(on: boolean) {
    this.on = on;
    if (on) this.again();
    else this.player.stop();
  }
  /** A new start, or the student has put the headset on: the full forms are useful again. */
  forget() {
    this.heard.clear();
    this.done = false;
    this.since = 0;
  }
}
