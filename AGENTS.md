# AGENTS.md

For any agent that works here. What ecu is: [README.md](README.md). Why it is so: [documents/DECISIONS.md](documents/DECISIONS.md).

## Rules

- **Demo or die.** Only what works on the pages in `docs/` is done.
- **Take away, do not add.** The limits in the README are the design. When you want to add something, do not. Write the
  reason in DECISIONS.md and ask hfu.
- Small enough to put in `docs/vendor/` of dwg7/mix: 40 KB with gzip, 45 KB with labels. `npm test` checks this.
- Write and review as for an embedded device: every byte, request, timer and allocation needs a reason. No work while at rest.
- Plain ES modules. No build, no runtime packages.
- Work on a branch, open a PR. **hfu merges.** Commit author email: `18297+hfu@users.noreply.github.com`.
- One PR per stage. Do not start a stage before the last one works.
- Write nothing to dwg7/mix, hfu/equat or the EqualTiles repositories. Put requests in `documents/notes/mix-requests.md`.
- Ask hfu before: GitHub Pages settings, npm, releases, posts anywhere else.
- Do not read or copy ortho-earth (GPL-3.0).
- Files that come from the EqualTiles viewer stay MIT, with the header that says so.
- Say "fast" only with a measurement. Write bad results down too.
- Plans are claims. Check the real state first. Check pictures in a real browser (`node test/browser.mjs`).
- Simple English, short. Reports to hfu are in Japanese.
- After a change in `src/`, run `npm run docs`.

## Layout

`src/ecu.js` (API, loading, input), `equat.js` (the file), `view.js` (camera, which cells), `cell.js` (MLT to a picture of
one cell), `nightsky.js` (the one style), `names.js` (the text), `dial.js` (the tachometer), `globe.js` (WebGL), `hpx.js` (HEALPix), `vendor/mlt.js`.

## Progress

- [x] Stage 1: lines and areas, `docs/index.html`. Files can be laid over each other; the tests try it with two
- [x] Stage 2: the same everywhere, `docs/same.html`, and files over each other, `docs/stack.html`. The world map will come from
  dwg7/mix as an `.equat`; do not bake it here. Then it takes the place of the map of Japan in `stack.html`
- [x] Stage 3: names, on all three pages
- [ ] Trial: lines and areas drawn at every frame, `docs/compare.html` and `docs/direct/` (documents/notes/direct.md). hfu chooses; keep it out of `src/` until then
- [ ] After that: compare ways to take the place of the mix viewer, in `documents/notes/`
