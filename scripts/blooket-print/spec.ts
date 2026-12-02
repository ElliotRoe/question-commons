/**
 * The Blooket sets built to test the Blooket worksheet reader: what each set
 * holds, question by question, as Blooket's set editor stores it. The same
 * spec builds the sets (build.ts writes a Blooket spreadsheet per set, and the
 * steps a Spreadsheet import can't take) and is the truth the printed
 * worksheets and answer keys are checked against.
 *
 * A set is printed from its Question Set Worksheet page,
 * dashboard.blooket.com/set/<id>/print, as a worksheet (`Print Worksheet`)
 * and as an answer key (`Print Answer Key`), with that page's three switches:
 * Show description, Show images and Shuffle answers (all on by default).
 */

export type Answer = { text: string; correct?: boolean }

export type Question =
  | {
      type: 'mc'
      text: string
      answers: Answer[]
      /** Seconds; Blooket's default is 20. */
      time?: number
      /** The editor's per-question Shuffle switch, on by default. */
      shuffle?: false
      media?: Media
    }
  | {
      type: 'typing'
      text: string
      /** Accepted answers, each matched exactly or by containing it. */
      accepted: { text: string; contains?: true }[]
      time?: number
      media?: Media
    }

/** What the editor's Media box holds: a picture or an equation. (A sound
 *  needs Blooket Plus.) */
export type Media = { image?: true; math?: string }

export type SetSpec = {
  /** The fixture's file name, without `.<kind>.pdf`. */
  key: string
  title: string
  description?: string
  questions: Question[]
  /** The title and description typed over on the print page before printing. */
  printHeader?: { title?: string; description?: string }
}

const mc = (text: string, answers: string[], correct: number | number[], extra: Partial<Extract<Question, { type: 'mc' }>> = {}): Question => {
  const right = new Set(Array.isArray(correct) ? correct : [correct])
  return { type: 'mc', text, answers: answers.map((a, i) => ({ text: a, ...(right.has(i) ? { correct: true } : {}) })), ...extra }
}

const typing = (text: string, accepted: (string | { text: string; contains: true })[], extra: Partial<Extract<Question, { type: 'typing' }>> = {}): Question => ({
  type: 'typing',
  text,
  accepted: accepted.map((a) => (typeof a === 'string' ? { text: a } : a)),
  ...extra,
})

export const LOREM =
  'Photosynthesis takes place mostly in the leaves, where chloroplasts capture light energy and use it to turn carbon dioxide and water into glucose and oxygen. ' +
  'The light-dependent reactions happen in the thylakoid membranes, and the Calvin cycle happens in the stroma. '

const long = (n: number) => Array.from({ length: n }, () => LOREM).join('').trim()

/** Blooket refuses a question longer than 600 characters; this one is 600. */
const AT_LIMIT = `${long(3)}`.slice(0, 597).trimEnd().padEnd(597, '.') + ' Q?'

/** 120 questions: page breaks everywhere, and numbers past 9 and 99. */
const longSet: Question[] = Array.from({ length: 120 }, (_, index) => {
  const n = index + 1
  if (n % 9 === 0) return mc(`Question ${n}: ${long(2)} Which organelle is described?`, ['Chloroplast', 'Mitochondrion', 'Nucleus', 'Ribosome'], 0)
  if (n % 10 === 0) return mc(`Which two numbers are multiples of ${n}?`, [String(n * 2), String(n * 2 + 1), String(n * 3), String(n * 3 - 1)], [0, 2])
  if (n % 13 === 0) return mc(`Is ${n} even?`, ['True', 'False'], n % 2 === 0 ? 0 : 1)
  if (n % 11 === 0) return mc(`${n} × 3 = ?`, [`${n * 3}, because ${long(1)}`, `${n * 3 + 1}, because ${long(1)}`, `${n * 3 - 1}`], 0)
  return mc(`What is ${n} × 3?`, [String(n * 3 - 3), String(n * 3), String(n * 3 + 3), String(n * 3 + 6)], 1)
})

export const SETS: SetSpec[] = [
  {
    key: 'mc-basic',
    title: 'Grade 6 Math Check-in',
    description: 'Eight multiple choice questions. Pick the one best answer.',
    questions: [
      mc('What is 7 × 8?', ['54', '56', '64', '48'], 1),
      mc('Which fraction equals 0.5?', ['1/3', '2/5', '1/2'], 2),
      mc('What is the area of a 3 by 4 rectangle?', ['7', '12'], 1),
      mc('Round 4.67 to the nearest tenth.', ['4.6', '4.7', '5.0', '4.67'], 1, { time: 60 }),
      mc('Which is a prime number?', ['21', '27', '29', '33'], 2),
      mc('What is 15% of 200?', ['15', '30', '20'], 1, { time: 5 }),
      mc('How many sides does a hexagon have?', ['5', '6', '7', '8'], 1, { time: 300 }),
      mc('Which is the greatest?', ['0.8', '0.75', '0.09', '0.799'], 0),
    ],
  },
  {
    key: 'multi-answer',
    title: 'Pick Every Right Answer',
    description: 'Some questions have more than one right answer.',
    questions: [
      mc('Which are mammals?', ['Whale', 'Shark', 'Bat', 'Trout'], [0, 2]),
      mc('Which are even?', ['2', '3', '4', '6'], [0, 2, 3]),
      mc('Which are primary colors of light?', ['Red', 'Green', 'Blue', 'Yellow'], [0, 1, 2]),
      mc('Which are true of every square?', ['Four sides', 'Four right angles', 'Equal sides', 'A rectangle'], [0, 1, 2, 3]),
      mc('Which is a noun?', ['Run', 'Table', 'Quickly'], 1),
      mc('Which are planets?', ['Mars', 'Pluto'], [0]),
      mc('Pick both.', ['This one', 'That one'], [0, 1]),
    ],
  },
  {
    key: 'true-false',
    title: 'True or False Warm-up',
    questions: [
      mc('The sun is a star.', ['True', 'False'], 0),
      mc('Spiders are insects.', ['True', 'False'], 1),
      mc('Water boils at 100 °C at sea level.', ['False', 'True'], 1),
      mc('Is 9 a square number?', ['Yes', 'No'], 0),
      mc('Bats are blind.', ['T', 'F'], 1),
    ],
  },
  {
    key: 'typing',
    title: 'Spelling and Vocabulary',
    description: 'Type each answer.',
    questions: [
      typing('Spell the word for a baby cat.', ['kitten']),
      typing('What is the capital of France?', ['Paris']),
      typing('Name a primary color.', ['red', 'blue', 'yellow']),
      typing('What gas do plants take in?', [{ text: 'carbon dioxide', contains: true }, 'CO2']),
      typing('What is 12 × 12?', ['144'], { time: 45 }),
      typing('Write the chemical symbol for gold.', ['Au']),
    ],
  },
  {
    key: 'teacher-mix',
    title: 'Unit 3 Review: Ecosystems',
    description: 'Review for Friday’s test. Mixed question types.',
    questions: [
      mc('Which organism is a producer?', ['Grass', 'Rabbit', 'Hawk', 'Mushroom'], 0),
      typing('What do we call an animal that eats only plants?', ['herbivore']),
      mc('Which are decomposers?', ['Fungi', 'Bacteria', 'Deer', 'Oak tree'], [0, 1]),
      mc('Energy pyramids get smaller at each level.', ['True', 'False'], 0),
      mc('About how much energy passes to the next level?', ['1%', '10%', '50%', '90%'], 1, { shuffle: false }),
      typing('Name the process plants use to make food.', ['photosynthesis']),
      mc('A food web shows…', ['many food chains linked together', 'one animal’s diet', 'the water cycle'], 0),
      mc('Which is abiotic?', ['Sunlight', 'Moss', 'Beetle'], 0),
      typing('What is the role of a wolf in a food chain? (one word)', [{ text: 'predator', contains: true }, 'consumer']),
      mc('Which biome gets the least rain?', ['Desert', 'Rainforest', 'Tundra', 'Grassland'], 0),
    ],
  },
  {
    key: 'tricky-text',
    title: 'Tricky Text — Ünïcödé & Symbols',
    description: 'Accents, symbols, scripts, quotes and text that looks like numbering.',
    questions: [
      mc('Which is equal to √16 + 2³?', ['12', '10', '24', '8 + 4 = 12'], 0),
      mc('Pick the inequality that is true: π ≥ 3.14 or π ≤ 3?', ['π ≥ 3.14', 'π ≤ 3', 'Neither'], 0),
      mc('Which emoji is a planet? 🌍🌙⭐', ['🌍', '🌙', '⭐'], 0),
      mc('Which word is Arabic for “book”?', ['كتاب', 'قلم', 'باب'], 0),
      mc('Which is Chinese for “water”?', ['水', '火', '山'], 0),
      mc('Answers that look like numbering', ['1. First', 'a) Second', '(c) Third', 'b) Fourth'], 2),
      mc('1. Does this question start with a number?', ['Yes', 'No'], 0),
      mc('a) Does this one start with a letter?', ['Yes', 'No'], 0),
      mc('Which statement is right?', ['All of the above', 'None of the above', 'Both a) and b)'], 1),
      mc('Visit https://example.com/quiz?q=1&a=2 — what does q equal?', ['1', '2'], 0),
      mc('“Smart quotes”, ‘apostrophes’ and "straight" ones — and dashes – work?', ['Yes', 'No'], 0),
      mc('Numbers as answers', ['0', '-1', '3.14', '1,000'], 3),
      mc('Is <b>this</b> bold & is 5 > 3?', ['<b>yes</b>', 'no & never'], 0),
      mc('Accents: café, naïve, façade. Which is French for “coffee”?', ['café', 'thé', 'lait'], 0),
      mc('Supercalifragilisticexpialidociousandthensomemorelettersthatneverbreak?', ['Antidisestablishmentarianismwithoutanyspaces', 'short'], 1),
      typing('Type the Greek letter for 3.14159…', ['π', 'pi']),
    ],
  },
  {
    key: 'huge-stem',
    title: 'Reading Passage Questions',
    // Blooket allows up to 600 characters in a question.
    questions: [
      mc(`Read the passage. ${long(2)} What is the main idea?`, ['Plants make food from light', 'Leaves change color', 'Roots take in water'], 0),
      mc('Which sentence is the best summary?', [long(1), `Not quite: ${long(1)}`, 'Leaves are green.', `Also wrong: ${LOREM.trim()}`], 0),
      typing(`${long(2)} In one word, where?`, ['stroma']),
      mc(AT_LIMIT, ['A', 'B'], 1),
      mc('Short question after long ones.', ['A', 'B'], 1),
    ],
  },
  {
    key: 'long-set',
    title: 'Long Review: 120 Questions',
    description: 'A long set that runs across many printed pages.',
    questions: longSet,
  },
  {
    key: 'answer-counts',
    title: 'Answer Counts',
    description: 'Two, three and four answers. (Blooket needs at least two.)',
    questions: [
      mc('Two answers.', ['First', 'Second'], 1),
      mc('Three answers.', ['First', 'Second', 'Third'], 2),
      mc('Four answers.', ['First', 'Second', 'Third', 'Fourth'], 3),
      mc('Answers 1 and 3 only: the editor’s answer 2 is left empty.', ['First', '', 'Third'], 2),
    ],
  },
  {
    key: 'media',
    title: 'Pictures and Equations',
    description: 'Questions with a picture or an equation from the set editor.',
    // A free account can put a picture or an equation on a question only:
    // audio, and pictures or equations in answers, need Blooket Plus.
    questions: [
      mc('Which shape is shown?', ['Square', 'Circle', 'Triangle'], 0, { media: { image: true } }),
      mc('Solve for x.', ['x = 2', 'x = 3', 'x = 4'], 1, { media: { math: '2x+1=7' } }),
      mc('Which formula is shown?', ['The quadratic formula', 'Einstein’s equation', 'Neither'], 0, { media: { math: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}' } }),
      typing('What color is the square?', ['red'], { media: { image: true } }),
      mc('No media in this one.', ['Okay', 'Fine'], 0),
    ],
  },
  {
    key: 'print-header',
    title: 'Set Title in the Editor',
    description: 'The set’s own description.',
    printHeader: { title: 'Period 3 Quiz — edited on the print page', description: 'Edited on the print page too.' },
    questions: [
      mc('Which is a vowel?', ['b', 'e', 'k'], 1),
      typing('Write any vowel.', ['a', 'e', 'i', 'o']),
    ],
  },
  {
    key: 'one-question',
    title: 'One Question',
    questions: [mc('Is this the only question?', ['Yes', 'No'], 0)],
  },
  {
    key: 'empty',
    title: 'Empty Set',
    description: 'A set with no questions yet.',
    questions: [],
  },
]

/** How each set is printed. Every set is printed as a worksheet and an answer
 *  key with the page's defaults, and with Shuffle answers off and Show
 *  description off (`printsFor`); the media set also with Show images off,
 *  and the answer keys of the VARIED sets on other paper. The switches are the
 *  page's own: its URL's `?shuffleAnswers=false` and so on are ignored. */
export type PrintVariant = {
  /** The fixture's name after the set's key, e.g. `key.noshuffle`. */
  suffix: string
  kind: 'worksheet' | 'key'
  description?: boolean
  images?: boolean
  shuffle?: boolean
}

export const PRINTS: PrintVariant[] = [
  { suffix: 'worksheet', kind: 'worksheet' },
  { suffix: 'key', kind: 'key' },
  { suffix: 'key.noshuffle', kind: 'key', shuffle: false },
  { suffix: 'key.nodescription', kind: 'key', description: false },
  { suffix: 'worksheet.noshuffle', kind: 'worksheet', shuffle: false },
]

/** Only the media set is printed without its images too. */
export const MEDIA_PRINTS: PrintVariant[] = [
  { suffix: 'key.noimages', kind: 'key', images: false },
  { suffix: 'worksheet.noimages', kind: 'worksheet', images: false },
]

/** Sets whose answer keys are also rendered on other paper (as render.mjs
 *  does for Google Forms): A4, scaled to 70%, no margins, landscape, and with
 *  Chrome's header and footer. */
export const VARIED = new Set(['mc-basic', 'teacher-mix', 'tricky-text', 'huge-stem', 'long-set', 'media', 'multi-answer'])

/** Every printout of a set, by fixture name without `.pdf`. */
export function printsFor(set: SetSpec): { name: string; print: PrintVariant; paper?: string }[] {
  const prints = set.printHeader || !set.questions.length ? PRINTS.slice(0, 2) : set.key === 'media' ? [...PRINTS, ...MEDIA_PRINTS] : PRINTS
  const papers = VARIED.has(set.key) ? ['a4', 'headers', 'landscape', 'nomargin', 'scaled'] : []
  return [
    ...prints.map((print) => ({ name: `${set.key}.${print.suffix}`, print })),
    ...papers.map((paper) => ({ name: `${set.key}.key.${paper}`, print: PRINTS[1]!, paper })),
  ]
}
