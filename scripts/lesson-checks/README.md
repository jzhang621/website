# Lesson checks

Automated layout checks for the phone-first lessons. They measure real pages in a browser, so they catch layout
drift whenever lesson content changes.

```
pip install playwright && playwright install chromium     # once
python3 scripts/lesson-checks/lesson_checks.py all         # both SVD lessons, about 8 minutes
python3 scripts/lesson-checks/lesson_checks.py layout --lesson svd-2   # one check, one lesson
```

- `lesson_checks.py` runs the checks: `layout`, `header`, `walk`, or `all`. It serves `public/` itself and exits 1 if anything unexpected fails.
- `layout_shift_svd2.py` is an optional, slower check for Part 2 (after Emil Kowalski's layout-shift method): it loads each slide cold with 4x CPU throttling and flags anything that moves after it first shows, then compares resized layouts with fresh loads. Needs the lesson served at `LESSON_URL`.
- `CONVENTIONS.md` is the rule book and where each rule lives in code.
- `AUDIT_PROMPT.md` is a ready-made prompt for auditing another lesson (for example linear transformations).

To cover a new lesson, add an entry to `LESSONS` in `lesson_checks.py` (file, slide count, next button, options selector,
glide overlay z-index) and, if its page structure differs, a measuring script like `MEAS_P1` / `MEAS_P2`.
