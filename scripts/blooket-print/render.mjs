// Renders saved Blooket Question Set Worksheet pages to PDF, as Chrome's
// Save as PDF does from the page's Print Worksheet / Print Answer Key
// buttons. Needs Playwright, which this package doesn't depend on; Bun finds
// one installed elsewhere through NODE_PATH (Node's ES modules don't):
//   NODE_PATH=<dir>/node_modules bun scripts/blooket-print/render.mjs <saved-html-dir> test/fixtures/blooket-print
// ONLY=<regex> renders only the saved pages whose names match.
// The saved pages come from the signed-in dashboard (see receiver.ts), with
// their scripts removed; they hold the account's name and must never be
// committed. Only the PDFs are.
//
// Every saved page `<key>.<variant>.html` is printed on Letter paper as
// `<key>.<variant>.pdf`. The answer keys of the sets in VARIED (spec.ts) are
// also printed on A4, scaled to 70%, with no margins, in landscape and with
// Chrome's header and footer (date, title, address, page numbers).
import { chromium } from '@playwright/test'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const [htmlDir, outDir] = process.argv.slice(2)
const VARIED = new Set(['mc-basic', 'teacher-mix', 'tricky-text', 'huge-stem', 'long-set', 'media', 'multi-answer'])

const margin = (inches) => ({ top: inches, bottom: inches, left: inches, right: inches })
const tiny = 'font-size:8px;font-family:Arial;width:100%;display:flex;justify-content:space-between;padding:0 0.4in;'
const PLAIN = { format: 'Letter', margin: margin('0.4in') }
const VARIANTS = {
  headers: {
    format: 'Letter',
    displayHeaderFooter: true,
    headerTemplate: `<div style="${tiny}"><span class="date"></span><span class="title"></span><span></span></div>`,
    footerTemplate: `<div style="${tiny}"><span class="url"></span><span><span class="pageNumber"></span>/<span class="totalPages"></span></span></div>`,
    margin: margin('0.5in'),
  },
  a4: { format: 'A4', margin: margin('0.4in') },
  scaled: { format: 'Letter', scale: 0.7, margin: margin('0.4in') },
  nomargin: { format: 'Letter', margin: margin('0') },
  landscape: { format: 'Letter', landscape: true, margin: margin('0.4in') },
}

const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null
const browser = await chromium.launch()
for (const file of readdirSync(htmlDir).filter((name) => name.endsWith('.html')).sort()) {
  const name = file.slice(0, -5)
  if (only && !only.test(name)) continue
  const key = name.split('.')[0]
  const html = readFileSync(`${htmlDir}/${file}`, 'utf8')
  // The address Chrome's footer shows: the set's print page, as a teacher's would.
  const url = `https://dashboard.blooket.com/set/${key}/print`
  const context = await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York' })
  const page = await context.newPage()
  await page.route(url, (route) => route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }))
  // Nothing signed in leaves this machine: only Blooket's public asset hosts load.
  await page.route(/^https:\/\/(?!ac\.blooket\.com|media\.blooket\.com|res\.cloudinary\.com|fonts\.(googleapis|gstatic)\.com)/, (route) =>
    route.request().url() === url ? route.fallback() : route.abort(),
  )
  await page.goto(url, { waitUntil: 'networkidle' }).catch(() => {})
  await page.waitForTimeout(1000)
  writeFileSync(`${outDir}/${name}.pdf`, await page.pdf(PLAIN))
  if (VARIED.has(key) && name === `${key}.key`) {
    for (const [variant, options] of Object.entries(VARIANTS)) {
      writeFileSync(`${outDir}/${key}.key.${variant}.pdf`, await page.pdf(options))
    }
  }
  console.log(name)
  await context.close()
}
await browser.close()
