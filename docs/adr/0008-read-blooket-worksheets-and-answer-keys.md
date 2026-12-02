---
status: proposed
---

# Read Blooket worksheets and answer keys, and take the answer key's bold as the right answer

Teachers save a Blooket set as a PDF from its Question Set Worksheet page (the set's ⋯ menu → Print), as a worksheet or as an answer key. Like a Google Forms printout (ADR-0007) it is one tool's own layout, so it is a Format of the PDF Shape, read by rules alone from where each piece of text stands.

Unlike a Google Forms printout, an answer key does say which answer is right: it sets each right answer, label and all, in bold with a check mark. The check mark is drawn, not text, so the reader takes the bold: a right answer's label “)” is wider for its type size (0.358 of it) than a regular one's (0.317), which holds at any scale and needs no other answer to compare with. Bold is read as an answer key's mark only here, where the page's own heading says “Answer Key”; in a Word document it is still not read (the text formats read only text).

A worksheet shows no right answers, so its questions are left out, as a Google Forms printout's choice questions are (ADR-0003). So is a typing question in either: Blooket prints it as a blank line and never prints its accepted answers. A question showing a picture or an equation is left out too, as a Word document's is: the picture isn't text, and the equation is typeset math, not the source it was written as.

Blooket's print style sets a question's text 800px wide, wider than a Letter or A4 page prints, so on those pages a question longer than a line loses the last words of each line at the page's edge, and an answer with a word too long for its column is cut at the column's edge. Such a question is left out, saying so, rather than read with words missing. Printed scaled down, or on a landscape page, a long question fits and comes in.

## Consequences

- The fixtures are real Blooket output from sets built for the tests (`scripts/blooket-print/spec.ts`), printed from Chromium as Google Forms printouts are; one saved by hand from Chrome's print dialog, and one from a Plus account with pictures in answers, should be added when available.
- A cut-off question of one line can be told only by where other questions on the same printout were cut; with none, it comes in short.
- Blooket's print page shuffles answers unless its Shuffle answers switch is off, whatever a question's own Shuffle switch says, so a printout's answer order is not the set's.
