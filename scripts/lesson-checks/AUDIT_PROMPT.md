# Prompt: audit a lesson against the layout conventions

Paste into a new chat, replacing the lesson file. For the linear transformations lesson use `public/basis-vectors.html`.

```
Audit the lesson public/basis-vectors.html in jzhang621/website against our lesson layout conventions.

Read these first: scripts/lesson-checks/CONVENTIONS.md (the rules and where they live in code), then
scripts/lesson-checks/lesson_checks.py (how they are measured), then public/svd.html and public/svd-2.html for
the implementations (fit() in Part 1, fitLayout in Part 2, #p1prog / #p2prog, public/lesson-home.js).

This lesson has a different layout feel (a square board stage, puzzle answers under the board), so it will not map
1:1. Apply the principles, and say where a rule does not fit and why.

Method: add a lesson adapter for it in lesson_checks.py (slide count, next button, options selector, glide overlay
if it has one) and run the layout, header and walk checks. Where the page structure differs so much that a rule
cannot be measured, measure it by hand with Playwright. Also check 390x667 and an 820x1180 iPad.

Deliverable: publish an artifact like "SVD part 1: layout audit". Classify every slide as fits, borderline,
needs fixing (spacing only) or needs fixing (content). For spacing-only fixes, show before and after screenshots, with
the before labelling which rule is violated and by how many px. List content-review slides first. Do not change the
lesson code yet. End with a proposed plan for porting the rules into code, the way fit() was ported into Part 1, and
wait for my go-ahead.
```
