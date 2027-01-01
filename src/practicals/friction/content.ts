// Every word the student reads in this practical. Translate this one file to get a Marathi or Hindi version.
import type { Kind } from '../../base/sheet.ts';

/** say names the clip in narration.en.json that goes with these words. */
type Words = { title: string; detail: string; say: string };
/** Chooses the words that fit the student's hands, controllers or touch screen. */
const by = (k: Kind, hand: string, controller: string, pointer: string) => (k === 'hand' ? hand : k === 'controller' ? controller : pointer);

export const TEXT = {
  title: 'Coefficient of static friction',
  method: 'Inclined plane method',
  aim: 'Aim: To determine the coefficient of static friction between two surfaces.',

  welcome: {
    kicker: 'Class 9 physics practical',
    title: 'When does the block slip?',
    text: 'Tilt the plane until the block just starts to slide. The height at that moment gives you the coefficient of static friction.',
    facts: [
      ['6', 'readings'],
      ['3', 'questions'],
      ['10', 'marks'],
    ] as [string, string][],
    picture: 'slope' as const,
    next: 'Begin',
    other: ['go:lesson', 'Go to the slide race lesson'] as [string, string],
  },

  steps: [
    'Lower the plane until it is flat.',
    'Put the block on the start line, with the load the table asks for.',
    'Hold the handle and raise the plane slowly.',
    'Stop as soon as the block slips, and let go. The plane stays up.',
    'Read the height h at the red line and enter it.',
    'Work out μ = h ÷ b and enter it. Here b is 50.0 cm.',
  ],
  table: 'Observation table',
  cols: ['No.', 'Surface', 'Load', 'h (cm)', 'b (cm)', 'μ = h ÷ b'],
  surface: { wood: 'Wood', sandpaper: 'Sandpaper' },
  load: (g: number) => (g === 0 ? 'None' : `${g} g`),
  foot: 'Readings 1 to 5 on wood, 6 on sandpaper',
  tableResult: (m: string) => `Mean μ, wood on wood = ${m}`,

  label: {
    reading: (n: number, surface: string, load: number) => `Reading ${n} of 6 · ${surface}${load ? ` · ${load} g load` : ''}`,
    mean: 'Mean of readings 1 to 5',
    question: (n: number) => `Question ${n} of 3`,
    result: 'All done',
  },

  now: {
    flat: (k: Kind): Words => ({ say: 'flat',
      title: 'Lower the plane',
      detail: by(k, 'Pinch the red handle and bring it down flat.', 'Hold the trigger on the red handle and bring it down flat.', 'Drag the red handle down until the plane is flat.'),
    }),
    place: (k: Kind): Words => ({ say: 'place',
      title: 'Place the block',
      detail: by(k, 'Pinch the block and set it on the red start line.', 'Pick it up with the trigger and set it on the red start line.', 'Drag the block onto the red start line.'),
    }),
    drop: (k: Kind): Words => ({ say: 'drop',
      title: 'Now let go',
      detail: by(k, 'Open your fingers and the block will settle in place.', 'Release the trigger and the block will settle in place.', 'Lift your finger and the block will settle in place.'),
    }),
    add: (_k: Kind, n: number): Words => ({
      say: n === 50 ? 'add50' : 'add100',
      title: n === 50 ? 'Add a 50 g weight' : 'Add the second weight',
      detail: n === 50 ? 'Rest one brass weight on top of the block.' : 'Rest it beside the first, to make 100 g.',
    }),
    unload: (_k: Kind): Words => ({ say: 'unload', title: 'Take the weight off', detail: 'This reading needs less load on the block.' }),
    blockOff: (k: Kind): Words => ({ say: 'blockOff',
      title: 'Take the block off',
      detail: by(k, 'Lift it back to the tray, to make room for the sandpaper.', 'Lift it back to the tray, to make room for the sandpaper.', 'Drag it back to the tray, to make room for the sandpaper.'),
    }),
    sand: (_k: Kind): Words => ({ say: 'sand', title: 'Lay the sandpaper', detail: 'Spread it along the plane. It will fit itself in place.' }),
    unsand: (_k: Kind): Words => ({ say: 'unsand', title: 'Remove the sandpaper', detail: 'This reading is on plain wood.' }),
    raise: (k: Kind): Words => ({ say: 'raise',
      title: 'Raise the plane slowly',
      detail: by(k, 'Pinch the red handle and lift. Watch the block.', 'Hold the trigger on the red handle and lift. Watch the block.', 'Drag the red handle up. Watch the block.'),
    }),
    raising: (_k: Kind): Words => ({ say: 'raising', title: 'Slow and steady', detail: 'Stop the moment the block slips.' }),
    tooFast: (_k: Kind): Words => ({ say: 'tooFast', title: 'A little slower', detail: 'A quick lift shakes the block loose too early.' }),
    slipped: (_k: Kind): Words => ({ say: 'slipped!', title: 'It slipped! Let go', detail: 'The plane will stay exactly where it is.' }),
    read: (_k: Kind): Words => ({ say: 'read', title: 'Read the height h', detail: 'Find where the red line meets the scale, then type it in.' }),
    mu: (_k: Kind, h: string): Words => ({ say: 'mu', title: 'Work out μ', detail: `Divide h by b: ${h} ÷ 50.0, to two decimal places.` }),
    mean: (_k: Kind): Words => ({ say: 'mean', title: 'Find the mean', detail: 'Average the first five values of μ.' }),
    questions: (_k: Kind): Words => ({ say: 'questions', title: 'What did you find?', detail: 'Your table holds the answers.' }),
    done: (_k: Kind): Words => ({ say: 'done', title: 'Practical complete', detail: 'Well done. Your table is in the register.' }),
  },

  /** When something goes wrong: what happened, and what to do about it. Never a scolding. */
  oops: {
    rushed: { say: 'rushed', title: 'Good try, a bit too quick', detail: 'The quick lift shook the block loose early. Lower the plane and lift more gently.' },
    setup: { say: 'setup', title: 'Almost, but check the set-up', detail: 'The surface or the load does not match this reading. Lower the plane and set it up again.' },
    past: (cm: string) => ({ say: 'past', title: 'The plane moved on', detail: `It is ${cm} cm away from where the block slipped. Lower it and try once more.` }),
    lookAgain: { say: 'lookAgain', title: 'Look once more', detail: 'That is not close to the red line. Check the scale again.' },
    muAgain: (h: string) => ({ say: 'muAgain', title: 'Not quite, try again', detail: `Work out ${h} ÷ 50.0. Tip: double h, then divide by 100.` }),
    muGiven: (h: string, mu: string) => ({ say: 'muGiven', title: 'Here is how it goes', detail: `${h} ÷ 50.0 = ${mu}. I have filled it in, so you can carry on.` }),
    meanAgain: { say: 'meanAgain', title: 'Not quite, try again', detail: 'Divide the sum of the five values by 5.' },
    meanGiven: (m: string) => ({ say: 'meanGiven', title: 'Here is the mean', detail: `It comes to ${m}. I have filled it in for you.` }),
    sheetBlocked: { say: 'sheetBlocked', title: 'Block first, then sandpaper', detail: 'Take the block off before you move the sandpaper.' },
  },
  good: {
    saved: (n: number) => ({ say: 'saved', title: `Reading ${n} saved`, detail: 'Now lower the plane for the next one.' }),
  },

  keypad: {
    h: 'Height h',
    hHelp: 'For 20.4, type 2 0 4',
    mu: 'Your μ',
    muHelp: 'For 0.41, type 4 1',
    muSum: (h: string) => `${h} ÷ 50.0 =`,
    mean: 'Mean μ',
    meanHelp: 'For 0.41, type 4 1',
    meanSum: (sum: string) => `${sum} ÷ 5 =`,
  },
  redo: 'Redo last reading',
  redoNow: 'Measure again',
  recentre: 'Bring bench to me',

  questions: [
    {
      q: 'You added 50 g and then 100 g to the block. What happened to μ?',
      options: ['It stayed nearly the same', 'It increased with the load', 'It decreased with the load'],
      answer: 0,
      explain: 'Load raises the normal reaction and the limiting friction in the same proportion, so their ratio μ does not change.',
    },
    {
      q: 'Which surface had the larger coefficient of static friction?',
      options: ['Wood', 'Sandpaper', 'Both were equal'],
      answer: 1,
      explain: 'The rougher surface needed a steeper plane before the block slipped, so its μ is larger.',
    },
    {
      q: 'When the block just begins to slip, limiting friction is equal to which force?',
      options: ['The whole weight of the block', 'The normal reaction', 'The part of the weight along the plane'],
      answer: 2,
      explain: 'At that angle mg sin θ has just reached the limiting friction μ mg cos θ, which gives μ = tan θ.',
    },
  ],
  right: 'Correct',
  wrong: 'Not quite',
  next: 'Next',
  finish: 'See my result',

  result: {
    kicker: 'Your result',
    title: (pct: number) => (pct <= 2 ? 'Superb measuring' : pct <= 5 ? 'Careful work' : 'A good start'),
    readings: 'Readings',
    calc: 'Calculations',
    answers: 'Questions',
    mean: 'Your mean',
    real: 'True value',
    summary: (pct: number) =>
      pct <= 5 ? `Your mean is within ${pct.toFixed(1)}% of the true value. That is careful work for this method.` : `Your mean is ${pct.toFixed(1)}% from the true value. Raising the plane more slowly usually brings this down.`,
    again: 'Try a new block',
  },
};
