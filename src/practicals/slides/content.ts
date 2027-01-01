// Every word of the slide race lesson. The spoken lines are the teacher's own script.
import { timeFor, type Surface } from './physics.ts';

export const SURFACES: Surface[] = [
  { id: 'marble', name: 'Polished marble', k: 0.02 },
  { id: 'wood', name: 'Smooth wood', k: 0.07 },
  { id: 'rubber', name: 'Rubber mat', k: 0.11 },
  { id: 'coir', name: 'Coir mat', k: 0.15 },
  { id: 'gravel', name: 'Rough gravel', k: 0.19 },
];
export const ICE: Surface = { id: 'ice', name: 'Ice', k: 0.01 };
export const ROUGHEST = 4;

export type Scene = 'slides' | 'train' | 'shoe' | 'space' | 'mission';
export interface Step {
  /** Also the name of the clip that is read aloud. */
  id: string;
  part: number;
  title: string;
  text: string;
  scene: Scene;
}
export interface Case {
  title: string;
  /** The concept tag. */
  idea: string;
  /** Where to look again. */
  again: string;
  q: string;
  options: string[];
  answer: number;
  explain: string;
}

const step = (id: string, part: number, title: string, text: string, scene: Scene = 'slides'): Step => ({ id, part, title, text, scene });

export const PARTS = ['Introduction', 'What is friction?', 'The slide race', 'Do you know?', 'What if?', 'Case closed', 'Final Quiz'];

export const STEPS: Step[] = [
  step('intro1', 0, 'Why do things stop?', 'Have you ever wondered why a rolling ball, or your bicycle, slowly comes to a stop?'),
  step('intro2', 0, 'The secret of friction', 'Welcome to the QuestLearn VR Lab! Today, let’s uncover the secret of friction.'),
  step('intro3', 0, 'Five slides, five balls', 'In front of you are five slides, each made of a different surface, with one ball waiting on each.'),
  step('intro4', 0, 'Your mission', 'Your mission: release the balls and see what each surface does.'),
  step('concept1', 1, 'What is friction?', 'Friction is a force that opposes motion between two surfaces that touch each other.'),
  step('concept2', 1, 'It pushes back', 'It always pushes back against the way something slides or rolls, so it slows things down.'),
  step('concept3', 1, 'A tug-of-war', 'Think of a tug-of-war: gravity drags the ball down the slide, and friction drags it back.'),
  step('concept4', 1, 'Tiny hills and valleys', 'Why does friction exist? Zoom in with the Friction Lens: even the smoothest surface is a landscape of tiny hills and valleys.'),
  step('concept5', 1, 'The bumps lock together', 'When two surfaces touch, their bumps lock into each other, like two brushes pressed bristle to bristle. A rougher surface has bigger bumps, so more friction.'),
  step('concept6', 1, 'The friction value', 'Scientists measure it with a friction value: the higher the value, the more friction. Now let’s test it on five different surfaces!'),
  step('race1', 2, 'Only the surface is different', 'Five slides, five surfaces, and one identical ball on each, all at the same height. Only the surface is different.'),
  step('race2', 2, 'Ready?', 'Ready? 3, 2, 1, release!'),
  step('race3', 2, 'First home', 'The first ball home is on the slide with the lowest friction value. Little friction means little pull back.'),
  step('race4', 2, 'One by one', 'The others follow one by one, and the more friction, the later they arrive.'),
  step('race5', 2, 'Last home', 'The last ball is on the roughest slide: the most friction, the strongest pull back, the longest time.'),
  step('race6', 2, 'Friction was the culprit!', 'Same ball, same height, five different times. The higher the friction value, the longer the ball takes. Friction was the culprit!'),
  step('know1', 3, 'Air is a brake too', 'Even air is a brake! Aeroplanes, ships and high-speed trains have smooth, streamlined shapes so that air or water drags on them less.', 'train'),
  step('know2', 3, 'Friction can be a hero', 'Friction is also a hero. With every step, your shoe pushes back on the ground and friction pushes you forward. On ice there is too little friction to push against, so your foot slips.', 'shoe'),
  step('know3', 3, 'Without it, motion never stops', 'In deep space, where there is almost no friction, a ball you push once keeps drifting in a straight line at the same speed, forever. On Earth, friction is why things stop.', 'space'),
  step('whatif', 4, 'What if?', ''),
  step('icerun', 4, 'Watch the ice', ''),
  step('outro1', 5, 'Case closed, Investigator!', 'Case closed, Investigator! The culprit was friction, the invisible brake behind every time on those stopwatches.'),
  step('outro2', 5, 'Friend or foe?', 'Is friction a friend or a foe? It slows the ball, yet it lets you walk, write and brake your bicycle. It is both.'),
  step('outro3', 5, 'Home mission', 'Home mission: slide a book or pencil box over the floor, a mat and a towel. Predict where it stops soonest, then test it.', 'mission'),
  step('outro4', 5, 'Ready for the Final Quiz?', 'Now let’s see what you remember in the Final Quiz!'),
  step('case1', 6, '', ''),
  step('case2', 6, '', ''),
  step('case3', 6, '', ''),
  step('case4', 6, '', ''),
  step('case5', 6, '', ''),
  step('finish', 6, '', ''),
];

export const WHATIF = {
  title: 'What if?',
  q: 'We swap the roughest slide for ice. What happens to its ball’s time?',
  options: ['It takes more time', 'It stays the same', 'It takes less time', 'The ball does not roll at all'],
  answer: 2,
  right: 'Ice has far less friction, so the brakes are almost off. Watch!',
  wrong: 'Less friction means a weaker pull back, so the ball speeds down. Watch!',
};

export const CASES: Case[] = [
  {
    title: 'Case 1: The Boundary',
    idea: 'Friction slows things down',
    again: 'It pushes back',
    q: 'A cricket ball rolls along the ground and stops before the boundary. What stopped it?',
    options: ['Gravity pulling it backward', 'It used up all its push', 'Friction between the ball and the ground', 'The ball’s own weight pushing it forward'],
    answer: 2,
    explain: 'Friction from the ground pushes back against the rolling ball until it stops.',
  },
  {
    title: 'Case 2: The Smooth Surface',
    idea: 'Why friction exists',
    again: 'Tiny hills and valleys',
    q: 'A surface feels perfectly smooth. Does it have friction?',
    options: ['No, smooth surfaces have no friction', 'Yes, but only when it is wet', 'Yes, but only when it is pushed very hard', 'Yes, tiny bumps on it still catch on the other surface'],
    answer: 3,
    explain: 'Even smooth-looking surfaces have tiny bumps that lock into each other.',
  },
  {
    title: 'Case 3: The Numbers',
    idea: 'Friction value and time',
    again: 'The slide race',
    q: 'Slide A has friction value 0.05 and Slide B has 0.2. The same ball starts from the same height on each. Which ball takes longer to reach the bottom?',
    options: ['Both take the same time', 'The ball on Slide B', 'The ball on Slide A', 'We cannot tell from the friction values'],
    answer: 1,
    explain: 'A higher friction value means a stronger pull back, so the ball on Slide B (0.2) is slower than the ball on Slide A (0.05).',
  },
  {
    title: 'Case 4: The Icy Step',
    idea: 'Friction gives us grip',
    again: 'Friction can be a hero',
    q: 'Why is it so easy to slip on ice or a polished floor?',
    options: ['There is too much friction under your feet', 'You weigh less on ice', 'There is very little friction under your feet', 'The air pushes you sideways'],
    answer: 2,
    explain: 'Very smooth surfaces give your feet very little friction to grip.',
  },
  {
    title: 'Case 5: The Astronaut',
    idea: 'Motion without friction',
    again: 'Without it, motion never stops',
    q: 'An astronaut pushes a ball once in deep space, where there is almost no friction. What does the ball do?',
    options: ['Keeps moving in a straight line at the same speed', 'Stops after a few metres', 'Slows down gradually and stops', 'Speeds up more and more'],
    answer: 0,
    explain: 'With almost no friction, nothing slows the ball, so it keeps going.',
  },
];

const s = (t: number) => `${t.toFixed(2)} s`;

export const TEXT = {
  title: 'The slide race',
  welcome: {
    kicker: 'QuestLearn VR Lab',
    title: 'The slide race',
    text: 'Five slides, five surfaces and five balls. Release them, and uncover the secret of friction.',
    facts: [
      ['5', 'slides'],
      ['3', 'facts'],
      ['5', 'cases'],
    ] as [string, string][],
    picture: 'slides' as const,
    next: 'Start the lesson',
    other: ['go:measure', 'Measure friction instead'] as [string, string],
  },
  /** When to show each number, in seconds after the step begins. The last one drops the gate. */
  count: [1.3, 1.9, 2.4, 2.75],
  lens: {
    first: { title: 'Lift the Friction Lens', text: 'Pick up the lens, and look through it at the marble slide.', say: 'lens1' },
    last: { title: 'Now the roughest slide', text: 'Look through the lens at the gravel slide.', say: 'lens2' },
    first2: { title: 'Lift the Friction Lens', text: 'Pick up the lens, and look through it at the gravel slide.', say: 'lens2' },
  },
  ice: {
    wait: 'The roughest slide turns to ice. Keep your eye on its ball.',
    done: () => `Ice took ${s(timeFor(ICE.k))}. Rough gravel took ${s(timeFor(SURFACES[ROUGHEST].k))}.`,
  },
  label: (part: number) => `${part + 1} of ${PARTS.length} · ${PARTS[part]}`,
  compare: { title: 'Higher value, longer time', cols: ['Surface', 'Friction value', 'Time'] as [string, string, string], again: 'Race again', next: 'Do you know?' },
  right: 'Correct',
  yes: 'Yes!',
  wrong: 'Not quite',
  watch: 'Watch',
  nextCase: 'Next case',
  finish: 'See my result',
  result: {
    kicker: 'Final Quiz',
    title: (n: number) => (n === 5 ? 'Every case solved!' : n >= 3 ? 'Well done, Investigator!' : 'Good start, Investigator!'),
    summary: (n: number) => (n === 5 ? 'You know friction inside out.' : 'Play the lesson again and watch the parts marked below.'),
    good: 'Solved',
    look: (part: string) => `See again: ${part}`,
    again: 'Play the lesson again',
    other: ['go:measure', 'Measure friction yourself'] as [string, string],
  },
  table: 'The five slides',
  cols: ['Surface', 'Friction value', 'Time'],
  foot: 'Same ball, same height, same slope',
  redo: 'Race again',
  recentre: 'Back to the slides',
  next: 'Next',
};
