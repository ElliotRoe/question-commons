# Blooket worksheet and answer key fixtures

Real Blooket output, made from sets built for these tests. What each set
holds, question by question, is `scripts/blooket-print/spec.ts`; the tests
check the printouts against it, and `printsFor` there lists every file here.

A set is printed from its Question Set Worksheet page
(`dashboard.blooket.com/set/<id>/print`, the set's ⋯ menu → Print): **Print
Worksheet** prints the questions, **Print Answer Key** prints them with each
right answer in bold with a check mark. The page has three switches, Show
description, Show images and Shuffle answers, all on by default, and lets the
teacher type over the title and description before printing. A Typing Answer
question prints as a blank line, in the answer key too: its accepted answers
are never printed.

1. `scripts/blooket-print/build.ts` writes, from `spec.ts`, each set's Blooket
   spreadsheet and the edits a spreadsheet can't carry.
2. Each set was made private in a test Blooket account (free, not Plus), its
   spreadsheet uploaded (Edit Set → Spreadsheet), and the edits made by hand
   in the set editor. Set ids, and where Blooket printed something other than
   the spec, are in `scripts/blooket-print/fixtures.json` (`deviations`).
3. Each print page was saved, as the signed-in teacher sees it at the moment
   Print Worksheet or Print Answer Key calls the browser's print, through
   `scripts/blooket-print/receiver.ts`, with the page's scripts removed. Those
   pages hold the account's name and are not kept.
4. `scripts/blooket-print/render.mjs` printed each saved page to PDF in
   Chromium on Letter paper: `<key>.worksheet.pdf`, `<key>.key.pdf`, and the
   same with a switch off (`.noshuffle`, `.nodescription`, `.noimages`).
   Answer keys of some sets are also on A4, scaled to 70%, with no margins,
   in landscape, and with Chrome's header and footer (`.headers`). Chrome's
   own print dialog can't be automated, so this stands in for Save as PDF.

Blooket limits what a set can hold, so the spec stays inside them: a multiple
choice question has two to four answers, a question at most 600 characters,
answers in one question differ, and audio or pictures and equations in
answers need Blooket Plus.

A couple of printouts a teacher saved by hand from Chrome's print dialog, and
one from a Plus account with answer pictures, should be added when available.
