# Lesson kit rules

This repo has phone-first interactive lessons in `public/`.

## New lessons
- Start from `public/lesson-template.html`. Copy it to `public/<name>.html` and replace the slides.
- Use only the four slide kinds: content, check, tabs, free.
- Fill in the slots (title, lead, visual, choices). Never position them by hand, and never add your own footer, progress bar or Home button.
- Leads are 4 lines at most, 3 on check slides.
- Use the kit's colors (`var(--lk-*)`) so dark mode works.
- If a picture carries over between slides, give it the same `data-o` name on both so it glides.
- A free slide needs a written reason. Use one only when the layout rule truly can't work.

## Do not touch
- `public/lesson-kit.js` and its `TOKENS` (changing them changes every lesson at once).
- `svd.html`, `svd-2.html`, `basis-vectors.html` (older lessons with their own code).

## Before you say you're done
1. Open the lesson with `?dev` at 390x667, 360x640 and 820x1180. Fix every red-banner violation.
2. Run `npm run check:lessons`. It must pass.
3. Show screenshots of each slide kind used.

Open a PR and wait. Do not merge unless the user says to.

## Where the rules live
Full rules: `scripts/lesson-checks/CONVENTIONS.md`. The kit is the source of truth if the two ever disagree.
