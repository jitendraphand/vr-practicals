// The student's own choices, remembered on this device.
export const prefs = {
  /** Hear the instructions read aloud. */
  voice: true,
  /** Turn smoothly instead of in steps. */
  smooth: false,
  /** Darken the edges of the view while moving, which helps most people feel steady. */
  shade: true,
};
const KEY = 'practicals-choices';
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  for (const k of Object.keys(prefs) as (keyof typeof prefs)[]) if (typeof kept[k] === 'boolean') prefs[k] = kept[k];
} catch {
  /* start with the usual choices */
}
export function flip(k: keyof typeof prefs) {
  prefs[k] = !prefs[k];
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* it still holds until the page closes */
  }
}
