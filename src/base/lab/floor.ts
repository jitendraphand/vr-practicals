// Where a person can stand. It uses the same list of boxes as the room, so new furniture blocks the way by itself.
import { boxes, ROOM, type Box, type Setting } from './layout.ts';

const thing = (b: Box) => b.solid || !['plaster', 'dado', 'line', 'ceiling', 'floor', 'books', 'proxy', 'board', 'chart'].includes(b.mat);
/** Everything between shin and head height, seen from above: [x from, x to, z from, z to, room to leave around it]. */
const plan = (setting: Setting) => {
  const all = boxes(setting);
  return {
    all,
    blocks: all
      .filter((b) => thing(b) && b.c[1] + b.s[1] / 2 > 0.12 && b.c[1] - b.s[1] / 2 < 1.7)
      .map((b): [number, number, number, number, number] => [b.c[0] - b.s[0] / 2, b.c[0] + b.s[0] / 2, b.c[2] - b.s[2] / 2, b.c[2] + b.s[2] / 2, b.own || b.solid ? 0.16 : 0.24]),
  };
};
let { all, blocks } = plan('bench');
/** Call this when something else is put in the middle of the room. */
export function furnish(setting: Setting) {
  ({ all, blocks } = plan(setting));
}
const WALL = 0.34;

/** How deep into something a standing person would be at this spot, in metres. Zero means there is room. */
export function crowded(x: number, z: number): number {
  let deep = Math.max(0, Math.abs(x) - (ROOM.x - WALL), ROOM.zBack + WALL - z, z - (ROOM.zFront - WALL));
  for (const [x0, x1, z0, z1, r] of blocks) {
    const dx = Math.max(x0 - x, 0, x - x1);
    const dz = Math.max(z0 - z, 0, z - z1);
    const d = Math.hypot(dx, dz);
    if (d >= r) continue;
    const inside = d > 0 ? 0 : Math.min(x - x0, x1 - x, z - z0, z1 - z);
    deep = Math.max(deep, r - d + inside);
  }
  return deep;
}

/**
 * Takes a step and slides along whatever is in the way. Someone who has leaned over the bench, or walked into a table
 * with their own feet, can always step back out.
 */
export function step(x: number, z: number, dx: number, dz: number): [number, number] {
  const now = crowded(x, z);
  for (const [a, b] of [
    [dx, dz],
    [dx, 0],
    [0, dz],
  ]) {
    if (!a && !b) continue;
    const then = crowded(x + a, z + b);
    if (then === 0 || then < now - 1e-6) return [x + a, z + b];
  }
  return [x, z];
}

/** Where a ray first meets the floor, or null if furniture or a wall is in the way. Everything is in the room's space. */
export function floorAt(o: [number, number, number], d: [number, number, number], far = 7): [number, number] | null {
  if (d[1] > -0.05) return null;
  const t = -o[1] / d[1];
  if (t <= 0 || t > far) return null;
  for (const b of all) {
    if (b.mat === 'floor' || (b.mat === 'proxy' && !b.solid)) continue;
    let near = -Infinity;
    let away = Infinity;
    for (let k = 0; k < 3; k++) {
      const a = (b.c[k] - b.s[k] / 2 - o[k]) / (d[k] || 1e-9);
      const c = (b.c[k] + b.s[k] / 2 - o[k]) / (d[k] || 1e-9);
      near = Math.max(near, Math.min(a, c));
      away = Math.min(away, Math.max(a, c));
    }
    if (near <= away && away > 0 && near < t - 0.01) return null;
  }
  return [o[0] + d[0] * t, o[2] + d[2] * t];
}
