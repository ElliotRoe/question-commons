import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { getDocumentProxy } from 'unpdf'
import { SETS, printsFor, type Question, type SetSpec } from '../scripts/blooket-print/spec'
import FIXTURES from '../scripts/blooket-print/fixtures.json'
import { fixture } from './helpers'

/**
 * Checks the Blooket printouts against spec.ts, before any reader uses them:
 * each one is the set it says it is, printed the way its name says. A failure
 * here means a fixture or the spec is wrong, not the reader.
 */

type Item = { text: string; font: string; x: number; y: number; page: number }

async function items(name: string): Promise<{ items: Item[]; pages: number }> {
  const pdf = await getDocumentProxy(fixture(`blooket-print/${name}.pdf`))
  const out: Item[] = []
  for (let page = 1; page <= pdf.numPages; page++) {
    const content = await (await pdf.getPage(page)).getTextContent()
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue
      out.push({ text: item.str, font: item.fontName, x: item.transform[4]!, y: item.transform[5]!, page })
    }
  }
  return { items: out, pages: pdf.numPages }
}

const flat = (text: string) => text.replace(/\s+/g, ' ').trim()
/** Text with no spaces at all: PDF.js puts spaces of its own between some
 *  glyphs (“√ 16”) and wrapped lines join with one. */
const bare = (text: string) => text.replace(/\s+/g, '')
const has = (text: string, part: string) => bare(text).includes(bare(part))

/** Blooket's print style sets a question's text 800px wide, wider than a
 *  Letter or A4 page's printable width, so a question longer than a line loses
 *  its words at the page's right edge. Only its first line is checked, except
 *  on a page scaled down enough to fit. */
const FIRST_LINE = 60
const stem = (text: string, paper?: string) => (paper === 'scaled' || text.length <= FIRST_LINE ? text : text.slice(0, FIRST_LINE))
/** The printout's text on one line: wrapped lines joined, as words. */
const words = (all: Item[]) => flat(all.map((item) => item.text).join(' '))

/** Text a fixture doesn't hold as the spec has it (fixtures.json says why). */
const UNPRINTABLE = /[؀-ۿ]|withoutanyspaces/

/** The questions of a printout, each with its answers' text and fonts. An
 *  answer runs from its letter to the next answer or question on its line,
 *  since a glyph in a fallback font (π, ≥) is an item of its own; its font is
 *  that of its first piece of text after the letter. */
function questions(all: Item[]) {
  const found: { number: number; text: string; answers: { text: string; font: string; y: number; page: number }[] }[] = []
  for (const item of all) {
    const question = /^(\d+)\. (.*)/.exec(item.text)
    const answer = /^([a-d])\) ?(.*)/.exec(item.text)
    const last = found[found.length - 1]
    const open = last?.answers[last.answers.length - 1]
    if (question && (!last || Number(question[1]) === last.number + 1)) found.push({ number: Number(question[1]), text: question[2]!, answers: [] })
    else if (answer && last) last.answers.push({ text: answer[2]!, font: answer[2]!.trim() ? item.font : '', y: item.y, page: item.page })
    else if (open && open.page === item.page && Math.abs(open.y - item.y) < 2) {
      open.text += item.text
      open.font ||= item.font
    }
  }
  return found
}

const answersOf = (question: Question) => (question.type === 'mc' ? question.answers.filter((answer) => answer.text) : [])

describe('The Blooket fixtures', () => {
  test('are every printout printsFor names, and no others', () => {
    const names = SETS.flatMap(printsFor).map((print) => print.name)
    expect(names.length).toBe(96)
    for (const name of names) expect(existsSync(new URL(`./fixtures/blooket-print/${name}.pdf`, import.meta.url))).toBe(true)
  })

  test('note every set built, with its Blooket id', () => {
    expect(FIXTURES.sets.map((set) => set.key).sort()).toEqual(SETS.map((set) => set.key).sort())
    for (const set of FIXTURES.sets) expect(set.id).toMatch(/^[0-9a-f]{24}$/)
  })
})

for (const set of SETS) {
  describe(`Blooket printout of “${set.key}”`, () => {
    for (const { name, print, paper } of printsFor(set)) {
      test(name, async () => {
        const { items: all } = await items(name)
        const text = words(all)

        // The page's own heading says which it is.
        if (print.kind === 'key') expect(has(text, 'Blooket | Question Set - Answer Key')).toBe(true)
        else expect(text).not.toContain('Answer Key')

        // The title, and the description unless switched off.
        const title = set.printHeader?.title ?? set.title
        const description = set.printHeader?.description ?? set.description
        expect(has(text, title)).toBe(true)
        if (description) expect(has(text, description)).toBe(print.description !== false)

        // Every question, numbered in the set's order, with every answer.
        for (const [index, question] of set.questions.entries()) {
          if (!UNPRINTABLE.test(question.text)) expect(has(text, `${index + 1}. ${stem(question.text, paper)}`)).toBe(true)
          for (const answer of answersOf(question)) if (!UNPRINTABLE.test(answer.text)) expect(has(text, answer.text)).toBe(true)
          // A typing question's accepted answers are never printed.
          if (question.type === 'typing') for (const accepted of question.accepted) if (accepted.text.length > 3) expect(text).not.toContain(`) ${accepted.text}`)
        }

        if (paper === 'headers') expect(text).toContain('dashboard.blooket.com/set/')
        if (!paper) checkAnswers(set, all, print.kind, print.shuffle !== false)
      })
    }
  })
}

/** A multiple choice question's answers, lettered a) to d): in the set's order
 *  when not shuffled, and in an answer key the right ones, only, in their own
 *  (bold) font. */
function checkAnswers(set: SetSpec, all: Item[], kind: 'worksheet' | 'key', shuffled: boolean) {
  const printed = questions(all)
  expect(printed.map((question) => question.number)).toEqual(set.questions.map((_, index) => index + 1))
  for (const [index, question] of set.questions.entries()) {
    const answers = answersOf(question)
    const got = printed[index]!.answers
    if (question.type === 'typing') {
      expect(got).toEqual([])
      continue
    }
    if (answers.some((answer) => UNPRINTABLE.test(answer.text) || answer.text.length > 40)) continue
    const want = answers.map((answer) => bare(answer.text))
    const have = got.map((answer) => bare(answer.text))
    // The page's Shuffle answers shuffles every question, its own Shuffle switch or not.
    if (shuffled) expect([...have].sort()).toEqual([...want].sort())
    else expect(have).toEqual(want)
    // Fonts are compared only for answers in plain Latin text: emoji, CJK and
    // math symbols come in fallback fonts of their own.
    const latin = got.filter((answer) => /^[\x20-\x7e]+$/.test(answer.text))
    const isRight = (answer: { text: string }) => answers.find((a) => bare(a.text) === bare(answer.text))?.correct === true
    const right = new Set(latin.filter(isRight).map((answer) => answer.font))
    const wrong = new Set(latin.filter((answer) => !isRight(answer)).map((answer) => answer.font))
    if (kind === 'worksheet' || !wrong.size) {
      // A worksheet sets every answer alike; so does a key whose answers are all right.
      expect(new Set(latin.map((answer) => answer.font)).size).toBeLessThanOrEqual(1)
    } else {
      expect([...right].some((font) => wrong.has(font))).toBe(false)
    }
  }
}
