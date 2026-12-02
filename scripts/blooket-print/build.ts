import { SETS, type Question } from './spec'

/**
 * Writes, for every set in spec.ts, the Blooket spreadsheet its questions are
 * imported from (Edit Set → Spreadsheet → Upload CSV), and the edits the
 * spreadsheet can't carry, which are made by hand in the set editor after:
 * typing questions (imported as multiple choice, then switched to Typing
 * Answer, which keeps the answers as accepted answers), “Contains” answers,
 * the per-question Shuffle switch, and media.
 *
 *   bun scripts/blooket-print/build.ts > <scratch>/blooket-sets.json
 */

const cell = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

const HEADER = [
  '"Blooket\nImport Template",,,,,,,',
  'Question #,Question Text,Answer 1,Answer 2,"Answer 3\n(Optional)","Answer 4\n(Optional)","Time Limit (sec)\n(Max: 300 seconds)","Correct Answer(s)\n(Only include Answer #)"',
]

/** Blooket's importer refuses a row with fewer than two answers, so a typing
 *  question with one accepted answer is imported with this one too, and it is
 *  deleted when the question is switched to Typing Answer. */
export const PLACEHOLDER = 'qc-placeholder'

/** Blooket's importer refuses text that looks like HTML; such a question is
 *  imported with stand-in text and typed in by hand in the editor. */
const looksLikeHtml = (text: string) => /<\/?[a-z]/i.test(text)

function row(question: Question, number: number): string {
  const answers = question.type === 'mc' ? question.answers.map((answer) => answer.text) : question.accepted.map((answer) => answer.text)
  if (question.type === 'typing' && answers.length === 1) answers.push(PLACEHOLDER)
  if (answers.length > 4) throw new Error(`Question ${number} has more than four answers`)
  const correct =
    question.type === 'mc'
      ? question.answers.flatMap((answer, index) => (answer.correct ? [index + 1] : [])).join(',')
      : question.accepted.map((_, index) => index + 1).join(',')
  const html = looksLikeHtml(question.text) || answers.some(looksLikeHtml)
  const padded = [...answers.map((answer, index) => (html ? `qc-answer-${index + 1}` : answer)), '', '', '', ''].slice(0, 4)
  return [String(number), html ? `qc-retype-${number}` : question.text, ...padded, String(question.time ?? 20), correct].map(cell).join(',')
}

function fixups(questions: Question[]): string[] {
  return questions.flatMap((question, index) => {
    const n = index + 1
    const steps: string[] = []
    const answers = question.type === 'mc' ? question.answers.map((answer) => answer.text) : question.accepted.map((answer) => answer.text)
    if (looksLikeHtml(question.text) || answers.some(looksLikeHtml)) steps.push(`Q${n}: type the question and answers in the editor (HTML-like text)`)
    if (question.type === 'typing') {
      steps.push(`Q${n}: switch to Typing Answer`)
      if (question.accepted.length === 1) steps.push(`Q${n}: delete accepted answer 2 (${PLACEHOLDER})`)
      question.accepted.forEach((answer, i) => answer.contains && steps.push(`Q${n}: accepted answer ${i + 1} → Contains`))
    }
    if (question.type === 'mc' && question.shuffle === false) steps.push(`Q${n}: Shuffle off`)
    if (question.media?.image) steps.push(`Q${n}: media image (red square)`)
    if (question.media?.math) steps.push(`Q${n}: media math ${question.media.math}`)
    return steps
  })
}

const out = SETS.map((set) => ({
  key: set.key,
  title: set.title,
  description: set.description ?? '',
  csv: set.questions.length ? [...HEADER, ...set.questions.map((question, index) => row(question, index + 1))].join('\n') : '',
  fixups: fixups(set.questions),
  printHeader: set.printHeader,
}))

console.log(JSON.stringify(out, null, 2))
