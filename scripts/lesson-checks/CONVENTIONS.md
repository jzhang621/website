# Lesson layout conventions

## New lessons: start from the template

- Copy `public/lesson-template.html` to `public/<lesson>.html` and replace its slides. It has one of each slide kind: `content`, `check`, `tabs` and `free`.
- `public/lesson-kit.js` is the source of truth for the rules below. It owns the card, footer, Home pill, progress bar, the 40/60 rule and the transitions. Every number is in its `TOKENS` object. If a rule changes, change `TOKENS` (and this page), not the lesson.
- Open the lesson with `?dev` to run the kit's self-check after every slide settles. It checks lead lines, gaps, footer and Home pill clearance, and glide hand-off. A red banner and `console.error` mark each violation.
- `kind:'free'` opts a slide out of the 40/60 placement only. It must give a `reason`, and a dev run lists every reason at the end.
- `npm run check:lessons` finds every page that loads the kit, walks it with `?dev` at 390x667, 360x640, 820x1180 and 390x780, and fails if the kit reported a violation.
- A shared picture that should change shape during a glide opts in to morphing: it sets `node.lkState` (plain numbers, arrays and objects) and `node.lkMorph = { draw(node, state), ms?, mix? }`, and the kit blends the old state into the new one on every frame. `holdLead: true` on a slide keeps its lead from fading again when the lead is the same as on the previous slide. The full contract is at the top of `public/lesson-kit.js`; `public/linear-transformations.html` and `public/lt-board.js` are the worked example.
- `svd.html` and `svd-2.html` predate the kit and keep their own code (below).

## Existing lessons

The rules the phone-first lessons follow, as built in `public/svd.html` (Part 1) and `public/svd-2.html` (Part 2).
All numbers are px, measured at 390x780 unless noted. `lesson_checks.py` tests these.

## Where the rules live in code

| Rule | Part 1 (`svd.html`) | Part 2 (`svd-2.html`) |
| --- | --- | --- |
| Layout rule (text, visual, choices) | the `fit(i)` module near the end of the script | `fitLayout(s)`, `FIT = {gapMin:24, gapMax:48, above:0.4, footMin:24}` |
| Header progress bar | `#p1prog` (5 fixed chunks) | `#p2prog` (chunks built from section badges) |
| Home link | `public/lesson-home.js` (shared by all lessons) | same |
| Glide copies between slides | `gEl`/`place` inside the transitions block (`z-index:250`) | `ghost()`/`go()` (`z-index:40`) |
| Opt out of the rule | `NOFIT` map in `fit` | `fit:false` on the slide |

## Page

- Home pill: fixed, top 8 to 40 (32 tall, 44px tap target), left 8. A shared script, so every lesson matches.
- Header progress row: same strip as the pill (bar centre = pill centre), bar 8 tall, chunks 4 apart, 12 right of the pill, ends at the card's right edge. Display only, not tappable.
- Screens 500px and wider: the pill and bar line up with the card's left and right edges (card is 350 wide, centred).
- Card: starts 32 from the top. Phone height = `max(560, min(100dvh - 32 - max(24, safe-area-bottom), 780))`, so it ends 24 above the page bottom. Desktop top padding is 48.
- Footer: 80 tall, one primary button (46 tall), a quiet Back link at the left.

## Progress chunks

- One chunk per section, never one per slide (27 segments read as a grind; 5 chunks read as five things to do).
- Check slides belong to the section they follow. Intro slides are one chunk; playground and next-up are the last.
- The bar must move on every slide change, including slides reached by a glide transition.

## Text

- Sentence case for every heading, tab label and page title.
- The title starts 32 into the card (24 clear of the Home pill). The lead sits 12 under the title, four lines at most (three on check slides).
- A slide with no title starts its lead at 32.

## Visual placement (the 40/60 rule)

- Text to visual is at least 24 and at most 48. Spare room = (footer top - 24) - (text bottom + 24) - visual height. The visual sits `24 + min(24, 0.4 * spare)` under the text, so it takes 40% of the spare room above it and 60% below.
- The visual stays at least 24 from the footer.
- The visual's size counts everything drawn, including parts that fade in later, so nothing moves mid-slide.
- Check slides: the visual and its answer choices are one unit. Choices sit 24 under the visual, and the unit is placed by the rule above. Choices must not move after an answer.
- Tabbed visuals: tab row plus panel are one unit; the panel starts 24 under the tabs and keeps room for every tab, so switching tabs moves nothing.
- The rule runs on load, on resize and when fonts finish loading, not when content changes inside a slide.

## Transitions

- Timing: old content fades out for 300ms, then shared objects glide for 650ms with an ease-in-out curve (`cubic-bezier(.65,0,.35,1)`).
- A glide copy must carry no layout offset (`translate:none`), and at hand-off it sits at exactly 0 from the real element. Any offset shows as a blurry double image and a jump.
- The layout rule must count `visibility:hidden` elements (a glide hides the real element while its copy flies).
- Clicking Next must land every slide exactly where a direct load of that slide puts it.

## Known exceptions

Slides that opt out of the rule, and why, are listed in `LESSONS[...]['allow']` in `lesson_checks.py`. Part 1's playground does not fit a 667-tall phone. Part 2's `fit:false` slides place their visuals by hand.
