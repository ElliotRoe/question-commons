import type { PdfImage, PdfPage, PdfRun } from '../pdf'
import type { FormatInput, FormatSpec, ImportIssue, ParseResult, ReaderQuestion } from '../reader'
import { plainBlocks } from '../rich-text'
import { excerpt } from '../text'

/**
 * A Blooket worksheet or answer key: the PDF a teacher saves from a set's
 * Question Set Worksheet page (the set's ⋯ menu → Print), with Print
 * Worksheet or Print Answer Key (ADR-0008). It shows “Blooket | Question
 * Set”, the set's title and description (which the teacher may have typed
 * over), then each question numbered, with its answers lettered a) to d) in
 * two columns. An answer key's heading ends “- Answer Key”, and sets each
 * right answer in bold with a check mark.
 *
 * Only an answer key says which answer is right, so a worksheet's questions
 * are left out. A typing question prints as a blank line, in an answer key
 * too, never showing its accepted answers, so it is left out as well. A
 * question showing a picture or an equation is left out, as the picture
 * isn't in the text and the equation is set as math, not written as text.
 *
 * Blooket's print style sets a question's text 800px wide, wider than a
 * Letter or A4 page can print, so on most paper a question longer than a
 * line loses its last words on each line at the page's edge. Such a
 * question is left out, saying so: printed scaled down, it fits.
 *
 * Everything is read from where the text stands on the page. Chrome's own
 * header and footer, printed in the page margins, are no part of it.
 */

const LOGO = 'Blooket'
const HEADING = /^\|\s*Question Set(\s*-\s*Answer Key)?$/
const QUESTION = /^(\d+)\.\s/
const LABEL = /^([a-d])\)\s?/
/** Blooket sets a question's text in a box 800px wide in 18px type: 44⅓
 *  times its type size, however the page was scaled. */
const STEM_BOX = 800 / 18
/** How wide a label's “)” is for its type size: wider in the bold a right
 *  answer is set in (0.358) than in an answer's regular type (0.317). */
const BOLD_PAREN = 0.34

type Line = { pageIndex: number; y: number; runs: PdfRun[] }

const lineText = (runs: PdfRun[]) => runs.map((run) => run.text).join('').replaceAll(' ', ' ')
const left = (runs: PdfRun[]) => runs[0]!.x
const right = (runs: PdfRun[]) => Math.max(...runs.map((run) => run.x + run.width))
const sizeOf = (runs: PdfRun[]) => Math.max(...runs.map((run) => run.size))
const near = (a: number, b: number, by = 2) => Math.abs(a - b) < by

/** Chrome prints its header and footer in small type in the page's margin,
 *  where the worksheet itself never prints. */
const chromeMargin = (run: PdfRun, page: PdfPage) => run.size < 7 && (run.y < 40 || run.y > page.height - 40)

/** Every line of text on every page, top to bottom; a line's runs left to
 *  right. */
function pageLines(pages: PdfPage[]): Line[] {
  return pages.flatMap((page, pageIndex) => {
    const runs = page.runs.filter((run) => !chromeMargin(run, page)).sort((a, b) => a.y - b.y || a.x - b.x)
    const lines: Line[] = []
    for (const run of runs) {
      const line = lines.at(-1)
      if (line && Math.abs(line.y - run.y) < 1) line.runs.push(run)
      else lines.push({ pageIndex, y: run.y, runs: [run] })
    }
    for (const line of lines) {
      line.runs.sort((a, b) => a.x - b.x)
      while (line.runs.length && !line.runs[0]!.text.trim()) line.runs.shift()
    }
    return lines.filter((line) => line.runs.length)
  })
}

type Heading = { line: Line; index: number; key: boolean; x: number; size: number }

/** The worksheet's heading, “Blooket | Question Set”, on its first page. */
function findHeading(lines: Line[]): Heading | null {
  for (const [index, line] of lines.entries()) {
    if (line.pageIndex > 0) break
    const logo = line.runs.findIndex((run) => run.text.trim() === LOGO)
    if (logo < 0) continue
    const rest = lineText(line.runs.slice(logo + 1).filter((run) => run.x < line.runs[logo]!.x + 400)).trim()
    const heading = HEADING.exec(rest)
    if (heading) return { line, index, key: Boolean(heading[1]), x: line.runs[logo]!.x, size: line.runs[logo]!.size }
  }
  return null
}

/** Lines of one passage joined as they were wrapped: at a space, or after a
 *  hyphen. */
function joinLines(lines: PdfRun[][]): string {
  let text = ''
  for (const runs of lines) {
    const content = lineText(runs).trim()
    text = !text ? content : /\S[-‐/]$/.test(text) ? text + content : `${text} ${content}`
  }
  return text
}

/** How far a line's first word reaches, from where the line starts. */
function firstWordWidth(runs: PdfRun[]): number {
  const start = runs[0]!.x
  for (const run of runs) {
    for (const glyph of run.glyphs) if (glyph.text === ' ' && glyph.x > start) return glyph.x - start
  }
  return right(runs) - start
}

type Answer = { x: number; right: boolean; size: number; lines: PdfRun[][] }

type Printed = {
  number: number
  stem: string
  answers: { text: string; right: boolean }[]
  picture: boolean
  equation: boolean
  cut: boolean
  /** An answer too long for its column was cut at its edge. */
  answerCut: boolean
  /** Where each line of its text ends, and its type size. */
  stemRight: number[]
  stemSize: number
}

/** Whether a label is set in bold: its “)” is wider for its size. */
function isBold(label: PdfRun): boolean {
  const paren = label.glyphs.find((glyph) => glyph.text === ')')
  return Boolean(paren && paren.width / label.size > BOLD_PAREN)
}

/** Where a question's room on the pages ends: where the next question's
 *  number stands, or the end of the last page. */
type Until = { pageIndex: number; y: number }

/**
 * One question: its number line and the lines after it. Its text is in the
 * question's type, then come any equation (in other type, on lines with no
 * question text) and its answers, each from its label to the next label in
 * its column.
 */
function readQuestion(number: number, lines: Line[], pages: PdfPage[], questionX: number, until: Until): Printed {
  const first = lines[0]!
  const stemFont = first.runs[0]!.font
  const stemSize = first.runs[0]!.size
  const stemLines: PdfRun[][] = []
  const answers: Answer[] = []
  let equation = false
  for (const line of lines) {
    const labels = line.runs.filter((run) => LABEL.test(run.text) && run.size < stemSize - 0.5)
    if (labels.length) {
      // A line of answers: each label starts one, and its text runs to the next.
      for (const [index, label] of labels.entries()) {
        const end = labels[index + 1]?.x ?? Number.POSITIVE_INFINITY
        const runs = line.runs.filter((run) => run.x >= label.x && run.x < end)
        answers.push({ x: label.x, right: isBold(label), size: label.size, lines: [runs] })
      }
      continue
    }
    if (answers.length) {
      // An answer's wrapped line, in the column of the latest answer that starts left of it.
      for (const run of line.runs) {
        const owner = answers.filter((answer) => answer.x <= run.x + 1).at(-1)
        if (!owner) continue
        const last = owner.lines.at(-1)!
        if (last[0] && near(last[0].y, run.y, 1)) last.push(run)
        else owner.lines.push([run])
      }
      continue
    }
    if (line.runs.some((run) => run.font === stemFont && near(run.size, stemSize, 0.5))) stemLines.push(line.runs)
    else equation = true
  }

  // The question's text box reaches 44⅓ of its type size past where it
  // starts. A line was wrapped there, so the next line's first word would
  // have run past it; when it would have fitted, or the line runs off the
  // page, the line was cut at the page's edge.
  const page = pages[first.pageIndex]!
  const boxRight = questionX + STEM_BOX * stemSize
  const cut = stemLines.some((runs, index) => {
    const next = stemLines[index + 1]
    if (right(runs) > page.width - 0.5) return true
    return Boolean(next && right(runs) + stemSize * 0.3 + firstWordWidth(next) < boxRight - 1)
  })

  // Answers stand in two columns, each cut off on the right 14px (in 12px
  // type) short of the next: a word too long for its column runs to there
  // and is cut.
  const columns = [...new Set(answers.map((answer) => Math.round(answer.x)))].sort((a, b) => a - b)
  const column = columns.length > 1 ? columns[1]! - columns[0]! : 0
  const answerCut = Boolean(column) && answers.some((answer) => {
    const edge = answer.x + column - (14 / 12) * answer.size
    return answer.lines.some((runs, index) => {
      const text = (index ? lineText(runs) : lineText(runs).replace(LABEL, '')).trim()
      return !/\s/.test(text) && right(runs) >= edge - 1.5
    })
  })

  // A picture stands below the question's text, anywhere up to the next question.
  const top = first.y - stemSize
  const picture = pages.some((page, index) =>
    page.images.some((image: PdfImage) => {
      if (index < first.pageIndex || index > until.pageIndex) return false
      const from = index === first.pageIndex ? top : 0
      const to = index === until.pageIndex ? until.y : page.height
      return image.y >= from && image.y < to
    }),
  )

  return {
    number,
    stem: joinLines(stemLines).replace(QUESTION, ''),
    answers: answers.map((answer) => ({
      text: joinLines(answer.lines).replace(LABEL, ''),
      right: answer.right,
    })),
    picture,
    equation,
    cut,
    answerCut,
    stemRight: stemLines.map(right),
    stemSize,
  }
}

type Sheet = { key: boolean; title: string; description: string; questions: Printed[] }

function readSheet(pages: PdfPage[]): Sheet | null {
  const lines = pageLines(pages)
  const heading = findHeading(lines)
  if (!heading) return null

  // A question starts where its number does, at the heading's left, in the
  // heading's type: 1, then 2 and on, across pages.
  const starts: { index: number; number: number }[] = []
  for (const [index, line] of lines.entries()) {
    if (index <= heading.index) continue
    const run = line.runs[0]!
    const number = Number(QUESTION.exec(lineText(line.runs))?.[1])
    if (number === starts.length + 1 && near(run.x, heading.x) && near(run.size, heading.size, 0.5)) starts.push({ index, number })
  }

  // Above the first question: the title, in the largest type, then the
  // description. “Name”, “Date” and “Class” stand right of them.
  const firstPage = lines.filter((line) => line.pageIndex === 0)
  const nameColumn = Math.min(
    ...firstPage.flatMap((line) => line.runs.filter((run) => /^(Name|Date|Class)\s*$/.test(run.text)).map((run) => run.x)),
  )
  const header = lines
    .slice(heading.index + 1, starts[0]?.index ?? lines.length)
    .map((line) => line.runs.filter((run) => run.x < nameColumn - 2))
    .filter((runs) => runs.length && lineText(runs).trim())
  const titleSize = header.length ? Math.max(...header.map(sizeOf)) : 0
  const title = header.filter((runs) => near(sizeOf(runs), titleSize, 0.5))
  const description = header.filter((runs) => !near(sizeOf(runs), titleSize, 0.5))

  const questions = starts.map(({ index, number }, at) => {
    const next = starts[at + 1] && lines[starts[at + 1]!.index]!
    const until = next ? { pageIndex: next.pageIndex, y: next.y - heading.size } : { pageIndex: pages.length - 1, y: pages.at(-1)!.height }
    return readQuestion(number, lines.slice(index, starts[at + 1]?.index ?? lines.length), pages, heading.x, until)
  })
  // Where the page's edge cut the lines found cut, a question of one line
  // that reaches it was cut too.
  const edge = Math.min(...questions.filter((question) => question.cut && question.stemRight.length > 1).map((question) => Math.max(...question.stemRight)))
  for (const question of questions) {
    if (question.stemRight.some((end) => end >= edge - question.stemSize * 0.5)) question.cut = true
  }
  return { key: heading.key, title: joinLines(title), description: joinLines(description), questions }
}

const TRUE_FALSE = /^(true|false)$/i

function toQuestion(printed: Printed, key: boolean): ReaderQuestion | ImportIssue {
  const { number, stem, answers } = printed
  const leftOut = (code: string, why: string): ImportIssue => ({
    severity: 'error',
    code,
    message: `Question ${number}: ${why}`,
    ...(stem.trim() ? { excerpt: excerpt(stem) } : {}),
  })
  if (printed.cut) return leftOut('text-cut-off', 'its text runs past the edge of the page, so some of its words weren’t printed, and it was left out. Printed scaled down, it fits.')
  if (printed.answerCut) return leftOut('text-cut-off', 'one of its answers has a word too long for its column, which was cut short, so it was left out.')
  if (printed.picture) return leftOut('picture-missing', 'a picture in it is not text, so it was left out.')
  if (printed.equation) return leftOut('math-not-read', 'an equation in it can’t be read as text, so it was left out.')
  if (!answers.length) return leftOut('no-accepted-answers', 'Blooket doesn’t print a typing question’s accepted answers, so it was left out.')
  if (!key) return leftOut('no-answer-key', 'a Blooket worksheet doesn’t show which answer is right, so it was left out. Its answer key does.')
  if (answers.length < 2) return leftOut('unreadable-question', 'it shows only one answer, so it was left out.')
  const right = answers.filter((answer) => answer.right)
  if (!right.length) return leftOut('unreadable-question', 'no answer is marked right, so it was left out.')
  const base = { number, stem: plainBlocks(stem) }
  if (answers.length === 2 && right.length === 1 && answers.every((answer) => TRUE_FALSE.test(answer.text))) {
    return { ...base, kind: 'true-false', answer: right[0]!.text.toLowerCase() === 'true' }
  }
  const choices = answers.map((answer) => ({ content: plainBlocks(answer.text), correct: answer.right }))
  return right.length > 1 ? { ...base, kind: 'multiple-answer', choices } : { ...base, kind: 'multiple-choice', choices }
}

async function parse(input: FormatInput): Promise<ParseResult> {
  const pages = await input.pdf()
  const sheet = pages && readSheet(pages)
  if (!sheet) return { questions: [], issues: [], found: 0 }
  const questions: ReaderQuestion[] = []
  const issues: ImportIssue[] = []
  for (const printed of sheet.questions) {
    const result = toQuestion(printed, sheet.key)
    if ('kind' in result) questions.push(result)
    else issues.push(result)
  }
  return { questions, issues, found: sheet.questions.length, name: sheet.title, ...(sheet.description ? { description: sheet.description } : {}) }
}

async function detect(input: FormatInput): Promise<number> {
  const pages = await input.pdf()
  return pages && findHeading(pageLines(pages.slice(0, 1))) ? 0.98 : 0
}

export const blooketPrint: FormatSpec = { id: 'blooket-print', shape: 'pdf', detect, parse }
