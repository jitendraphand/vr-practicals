// Every word the student reads in this practical. Translate this one file to get a Marathi or Hindi version.

export const TEXT = {
  title: 'Coefficient of static friction',
  method: 'Inclined plane method',
  aim: 'Aim: To determine the coefficient of static friction between two surfaces.',
  boardLines: ['The block just starts to slide when', 'μ = tan θ = h ÷ b'],
  steps: [
    'Lower the plane until it is flat.',
    'Put the block on the start line, with the load the table asks for.',
    'Hold the handle and raise the plane slowly.',
    'Stop as soon as the block slips, and let go. The plane stays up.',
    'Read the height h at the red line and enter it.',
    'Work out μ = h ÷ b and enter it. Here b is 50.0 cm.',
  ],
  cols: ['No.', 'Surface', 'Load', 'h (cm)', 'b (cm)', 'μ = h/b'],
  surface: { wood: 'Wood', sandpaper: 'Sandpaper' },
  load: (g: number) => (g === 0 ? 'None' : `${g} g`),
  foot: 'Readings 1 to 5 are on wood. Reading 6 is on sandpaper.',

  note: {
    flat: 'Lower the plane flat, then put the block back on the start line.',
    place: (load: string) => `Put the block on the start line. Load for this reading: ${load}.`,
    needLoad: (load: string) => `This reading needs a different load on the block: ${load}.`,
    needSand: 'Take the block off, lay the sandpaper on the plane, then put the block on it.',
    needWood: 'This reading is on wood. Take the block off and remove the sandpaper.',
    raise: 'Now raise the plane slowly by its handle, and watch the block.',
    raising: 'Slowly. Stop the moment the block slips.',
    slipped: 'It slipped. Read h at the red line on the scale, then type it in.',
    rushed: 'It slipped early because the plane was raised too fast. Lower it and try again slowly.',
    wrongSetup: 'It slipped, but the surface or load does not match this reading. Set it up again.',
    past: (cm: string) => `The plane is ${cm} cm away from where the block slipped. Lower it and try again slowly.`,
    lookAgain: 'That is not close to the red line. Look at the scale once more.',
    mu: (h: string) => `Good. Now work out μ = ${h} ÷ 50.0, to two decimal places.`,
    muAgain: (h: string) => `Not quite. Divide h by b: ${h} ÷ 50.0. Tip: double h, then divide by 100.`,
    muGiven: (h: string, mu: string) => `${h} ÷ 50.0 = ${mu}. It is filled in for you, and you can go on.`,
    saved: 'Saved. Lower the plane and set up the next reading.',
    sheetBlocked: 'Take the block off the plane before you move the sandpaper.',
    mean: 'All six readings are done. Find the mean of readings 1 to 5.',
    meanAgain: 'Not quite. Divide the sum of the five values by 5.',
    meanGiven: (m: string) => `The mean is ${m}. It is filled in for you.`,
    questions: 'Use your table to answer three short questions.',
    done: 'Practical complete.',
  },

  keypad: {
    h: (n: number) => `Reading ${n}: height h`,
    hHelp: 'Type 2 0 4 for 20.4',
    hWait: 'Opens when the block slips',
    mu: (n: number) => `Reading ${n}: μ = h ÷ b`,
    muHelp: 'Type 4 1 for 0.41',
    mean: 'Mean μ of readings 1 to 5',
    meanHelp: (sum: string) => `Their sum is ${sum}`,
  },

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
  question: (n: number) => `Question ${n} of 3`,
  next: 'Next',
  finish: 'See result',
  again: 'New block, start again',

  result: {
    title: 'Your result',
    mean: 'Your μ, wood on wood',
    real: 'Value built into this block',
    error: 'Difference',
    readings: 'Readings',
    calc: 'Calculations',
    answers: 'Questions',
    summary: (pct: number) =>
      pct <= 5
        ? 'Within 5%, which is careful work for this method.'
        : 'More than 5% away. Raising the plane more slowly usually brings this down.',
  },
};
