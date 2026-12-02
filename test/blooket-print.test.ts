import { describe, expect, test } from 'bun:test'
import { QuestionFileError, plainText, readQuestionFile, type Question } from '../src'
import { SETS, printsFor, type PrintVariant, type Question as SpecQuestion, type SetSpec } from '../scripts/blooket-print/spec'
import { fixture, readAt } from './helpers'

/**
 * The Blooket worksheet reader, against every printout of every set in
 * spec.ts: which questions come in, as what, and why each other one was left
 * out.
 */

const read = (name: string) => readQuestionFile({ name: `${name}.pdf`, bytes: fixture(`blooket-print/${name}.pdf`) }, { readAt })

const set = (key: string) => SETS.find((spec) => spec.key === key)!

/** A question whose text is longer than a line, which a page too narrow for
 *  Blooket's question box (not scaled down, nor landscape) cuts at its edge. */
const wraps = (question: SpecQuestion) => question.text.length > 80
/** An answer with a word too long for its column, cut at the column's edge. */
const longWord = (question: SpecQuestion) => question.type === 'mc' && question.answers.some((answer) => /\S{35}/.test(answer.text))

/** Why a question is left out of a printout, by the reader's issue code, or
 *  null when it comes in. */
function leftOut(question: SpecQuestion, print: PrintVariant, paper?: string): string | null {
  if (wraps(question) && paper !== 'scaled' && paper !== 'landscape') return 'text-cut-off'
  if (longWord(question)) return 'text-cut-off'
  if (question.media?.image && print.images !== false) return 'picture-missing'
  if (question.media?.math) return 'math-not-read'
  if (question.type === 'typing') return 'no-accepted-answers'
  if (print.kind === 'worksheet') return 'no-answer-key'
  return null
}

/** A question as it should come in: its answers sorted, as shuffled answers
 *  are, unless the page printed them in order. */
type Shown = { type: string; answer?: boolean; choices?: (readonly [string, boolean])[] }

function expected(question: Extract<SpecQuestion, { type: 'mc' }>, shuffled: boolean): Shown {
  // Blooket prints no empty answer.
  const answers = question.answers.filter((answer) => answer.text)
  const right = answers.filter((answer) => answer.correct)
  if (answers.length === 2 && right.length === 1 && answers.every((answer) => /^(true|false)$/i.test(answer.text))) {
    return { type: 'true-false', answer: right[0]!.text.toLowerCase() === 'true' }
  }
  const choices = answers.map((answer) => [answer.text, answer.correct === true] as const)
  return { type: right.length > 1 ? 'multiple-answer' : 'multiple-choice', choices: shuffled ? [...choices].sort() : choices }
}

function got(question: Question, shuffled: boolean): Shown {
  if (question.type === 'true-false') return { type: question.type, answer: question.answer }
  if (question.type !== 'multiple-choice' && question.type !== 'multiple-answer') return { type: question.type }
  const choices = question.choices.map((choice) => [plainText(choice.content), choice.correct] as const)
  return { type: question.type, choices: shuffled ? [...choices].sort() : choices }
}

function check(spec: SetSpec, name: string, print: PrintVariant, paper?: string) {
  test(name, async () => {
    if (!spec.questions.length) {
      await expect(read(name)).rejects.toThrow(QuestionFileError)
      return
    }
    const reading = await read(name)
    expect(reading.format).toBe('blooket-print')
    const [bank] = reading.banks
    expect(bank!.name).toBe(spec.printHeader?.title ?? spec.title)
    const description = spec.printHeader?.description ?? spec.description
    expect(bank!.description).toBe(description && print.description !== false ? description : undefined)

    const shuffled = print.shuffle !== false
    const comesIn = spec.questions.flatMap((question, index) => (leftOut(question, print, paper) ? [] : [{ question, number: index + 1 }]))
    expect(bank!.questions.map((question) => plainText(question.stem))).toEqual(comesIn.map(({ question }) => question.text))
    bank!.questions.forEach((question, index) => {
      const want = comesIn[index]!.question
      if (want.type === 'mc') expect(got(question, shuffled)).toEqual(expected(want, shuffled))
    })

    const issues = spec.questions.flatMap((question, index) => {
      const code = leftOut(question, print, paper)
      return code ? [[index + 1, code]] : []
    })
    expect(reading.issues.map((issue) => [Number(/^Question (\d+):/.exec(issue.message)?.[1]), issue.code])).toEqual(issues)
  })
}

for (const spec of SETS) {
  describe(`Blooket printout of “${spec.key}”`, () => {
    for (const { name, print, paper } of printsFor(spec)) check(spec, name, print, paper)
  })
}

describe('A Blooket printout', () => {
  test('is read as one bank labelled as a Blooket worksheet', async () => {
    const reading = await read('mc-basic.key')
    expect(reading.banks).toHaveLength(1)
    expect(reading.banks[0]!.provenance.formatLabel).toBe('Blooket worksheet or answer key')
  })

  test('says why a worksheet’s questions are left out, and that its answer key has them', async () => {
    const reading = await read('mc-basic.worksheet')
    expect(reading.issues[0]!.message).toBe('Question 1: a Blooket worksheet doesn’t show which answer is right, so it was left out. Its answer key does.')
    expect(reading.issues[0]!.excerpt).toBe('What is 7 × 8?')
  })

  test('is not mistaken for a Google Forms printout, nor one for it', async () => {
    expect((await read('true-false.key')).candidates.find((candidate) => candidate.format === 'google-forms-print')?.score ?? 0).toBe(0)
    const forms = await readQuestionFile({ name: 'mc-basic.pdf', bytes: fixture('google-forms/mc-basic.pdf') }, { readAt })
    expect(forms.format).toBe('google-forms-print')
    expect(forms.candidates.find((candidate) => candidate.format === 'blooket-print')?.score ?? 0).toBe(0)
  })

  test('reads every answer of a long set across its pages', async () => {
    const reading = await read('long-set.key.scaled')
    expect(reading.banks[0]!.questions).toHaveLength(set('long-set').questions.length)
  })
})
