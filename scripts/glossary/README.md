# Visual linear algebra glossary

Unlisted pages at `/glossary-547397ce` (index) and `/glossary-547397ce/<page>`:
`rank-1-matrices`, `dot-product`, `transpose`, `matrix`, `change-of-basis`.

## Editing the text

Open any page with `?edit` added to the address. The first time on a device, use
`?edit=<edit key>`; the key is then remembered in that browser.

- Tap any text to edit it. Tap the open tab again to rename it.
- Toolbar: bold, italic, superscript, subscript, `→|` steps out of the current formatting,
  `Aa` removes formatting, colour presets from the page theme, `∑ αβ` opens the math keyboard
  (symbols, Greek, and building blocks such as a bold vector, transpose, inverse, entry),
  `↶` undo, `↺` back to the original text.
- Changes save on their own about half a second after you stop typing.

## Where edits live

- The pages in `public/glossary-547397ce/raw/` are the masters. Every editable block has a
  stable `data-ek` key. Layout changes go into these files.
- Text edits are stored per key in Upstash Redis (`glossary:edits:<page>`), the same
  database as the lesson stats. The page routes in `app/glossary-547397ce/` apply them
  on every request, so edits show up immediately.
- About 15 seconds after the last save, and when you tap Done, the editor copies all edits to
  `public/glossary-547397ce/edits.json` on GitHub. This needs a `GITHUB_TOKEN` environment
  variable in the Vercel project (fine-grained token, this repo only, Contents: read and write).
  Commits that only change `edits.json` skip the Vercel build (`vercel.json`).

## Keeping the claude.ai artifacts in step

```
git pull
python3 scripts/glossary/glossary.py bake public/glossary-547397ce/edits.json /tmp/baked
```

This writes artifact copies with the edits applied and the links pointed back at the
artifact URLs. Publish each file to its artifact.
