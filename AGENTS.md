# AGENTS.md

For any agent that works here. What ecu is: [README.md](README.md). Why it is so: [documents/DECISIONS.md](documents/DECISIONS.md).

## Rules

- **Demo or die.** Only what works on the pages in `docs/` is done.
- **Take away, do not add.** The limits in the README are the design. When you want to add something, do not. Write the
  reason in DECISIONS.md and ask hfu.
- Small enough to put in `docs/vendor/` of dwg7/mix: 45 KB with gzip for what every map reads. Modules that a page or a file asks for do not count
  ([modules.md](documents/notes/modules.md)). `npm test` checks this.
- Write and review as for an embedded device: every byte, request, timer and allocation needs a reason. No work while at rest.
- Plain ES modules. No build, no runtime packages.
- Work on a branch, open a PR. **hfu merges.** Commit author email: `18297+hfu@users.noreply.github.com`.
- One PR per stage. Do not start a stage before the last one works.
- **ecu bakes no tiles.** dwg7/mix bakes them, and ecu reads what mix publishes (hfu, 2026-12-27; mix:
  [tile-production.md](https://github.com/dwg7/mix/blob/main/documents/tile-production.md)).
- Write nothing to dwg7/mix, hfu/equat or the EqualTiles repositories. Put requests in `documents/notes/mix-requests.md`.
- Ask hfu before: GitHub Pages settings, npm, releases, posts anywhere else.
- Do not read or copy ortho-earth (GPL-3.0).
- Files that come from the EqualTiles viewer stay MIT, with the header that says so.
- Say "fast" only with a measurement. Write bad results down too.
- Plans are claims. Check the real state first. Check pictures in a real browser (`node test/browser.mjs`).
- Simple English, short. Reports to hfu are in Japanese.
- After a change in `src/`, run `npm run docs`.

## Layout

`src/ecu.js` (API, loading, input), `equat.js` (the file), `view.js` (camera, which cells), `cell.js` (MLT to
features by kind), `yozora.js` (the schema), `style.js` (what is drawn, in which order, how wide), `nightsky.js` and `starlight.js` (colours), `names.js` (the text), `dial.js` (the tachometer), `globe.js` (lines and areas with WebGL), `hpx.js` (HEALPix), `vendor/mlt.js` (made by `tools/mlt.js`; `mlt-fastpfor.js` is read only when a tile needs it).

Where a part can be changed for another, and what each side may know: [documents/notes/interfaces.md](documents/notes/interfaces.md).

## Progress

- [x] Stage 1: lines and areas, `docs/index.html`. Files can be laid over each other; the tests try it with two
- [x] Stage 2: the same everywhere, `docs/same.html`, and files over each other, `docs/stack.html`: towns over the world map, dark or light.
  All these files are baked by dwg7/mix, not here
- [x] Stage 3: names, on all three pages
- [ ] After that: compare ways to take the place of the mix viewer, in `documents/notes/`
