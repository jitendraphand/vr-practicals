// Plays the recorded narration, and turns the other sounds down while it speaks.
import { audio, duck } from './sound.ts';
import type { Player } from './narrator.ts';

/** files: clip name to web address. A Marathi or Hindi set is just another list. */
export function voice(files: Record<string, string>): Player & { files: string[] } {
  const ready = new Map<string, Promise<AudioBuffer>>();
  let now: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  let turn = 0;
  let loading = false;
  const load = (name: string, ctx: AudioContext) =>
    ready.get(name) ??
    ready
      .set(
        name,
        fetch(files[name])
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
          .then((b) => ctx.decodeAudioData(b)),
      )
      .get(name)!;
  const stop = () => {
    turn++;
    loading = false;
    const a = audio();
    if (now && a) {
      now.gain.gain.cancelScheduledValues(a.ctx.currentTime);
      now.gain.gain.setTargetAtTime(0, a.ctx.currentTime, 0.035);
      now.src.stop(a.ctx.currentTime + 0.2);
    }
    now = null;
    duck(false);
  };
  return {
    files: Object.values(files),
    has: (n) => n in files,
    playing: () => !!now || loading,
    stop,
    play(name) {
      stop();
      const a = audio();
      if (!a) return;
      const mine = turn;
      loading = true;
      load(name, a.ctx).then(
        (buffer) => {
          // Something else may have happened while it was loading.
          if (mine !== turn) return;
          loading = false;
          const src = a.ctx.createBufferSource();
          const gain = a.ctx.createGain();
          src.buffer = buffer;
          src.connect(gain).connect(a.ctx.destination);
          now = { src, gain };
          duck(true);
          src.onended = () => {
            if (now?.src !== src) return;
            now = null;
            duck(false);
          };
          src.start();
        },
        () => {
          ready.delete(name);
          if (mine === turn) loading = false;
        },
      );
    },
  };
}

/** Turns the files found by import.meta.glob into a list of clips by name. */
export const clips = (found: Record<string, string>) => Object.fromEntries(Object.entries(found).map(([path, url]) => [path.split('/').pop()!.replace('.mp3', ''), url]));
