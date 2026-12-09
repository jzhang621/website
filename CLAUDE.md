# Lesson kit rules

This repo has phone-first interactive lessons in `public/`.

## New lessons
- Start from `public/lesson-template.html`. Copy it to `public/<name>.html` and replace the slides.
- Use only the four slide kinds: content, check, tabs, free.
- Fill in the slots (title, lead, visual, choices). Never position them by hand, and never add your own footer, progress bar or Home button.
- Leads are 4 lines at most, 3 on check slides.
- Use the kit's colors (`var(--lk-*)`) so dark mode works.
- If a picture carries over between slides, give it the same `data-o` name on both so it glides. If it should also change shape while it glides, give it `lkState` and `lkMorph` (see the top of `public/lesson-kit.js`). `public/linear-transformations.html` is the worked example.
- A free slide needs a written reason. Use one only when the layout rule truly can't work.

## Writing style for lesson text
These rules cover all text a learner reads: titles, leads, answer choices and feedback.
- Write in the style of a relatively dry technical textbook.
- Avoid "interesting" phrases and sentence structures. Spell things out straightforwardly.
- Avoid juxtaposition, such as "x rather than y" and "not x; y". Technical writers do not rely on it. State the point directly.
- Use simple language. Prefer a plain word to a fancy or technical one. The simpler, the better.

## Do not touch
- `public/lesson-kit.js` and its `TOKENS` (changing them changes every lesson at once).
- `svd.html`, `svd-2.html` (older lessons with their own code).

## Before you say you're done
1. Open the lesson with `?dev` at 390x667, 360x640 and 820x1180. Fix every red-banner violation.
2. Run `npm run check:lessons`. It must pass.
3. Show screenshots of each slide kind used.

Open a PR and wait. Do not merge unless the user says to.

## Where the rules live
Full rules: `scripts/lesson-checks/CONVENTIONS.md`. The kit is the source of truth if the two ever disagree.
