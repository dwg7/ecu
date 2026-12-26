# Trial: lines and areas drawn straight on the globe, with WebGL2

2026-12-26. hfu said yes to a trial that can be compared with the present ecu on a phone. **It replaces nothing yet.**

Page: `docs/compare.html`. "Today" is `docs/ecu/`, "Trial" is `docs/direct/`: `vector.js` (new) and a changed copy of `ecu.js`. The rest is shared.
`docs/direct/ecu.js` does not follow later changes of `src/ecu.js`. When hfu has chosen, the trial goes into `src/` or away.

## The difference

Today a cell is painted on a 2D canvas and pasted on the globe. In a zoom it is stretched, and painted again after 120 ms of rest. The trial sends the
points of a tile to the GPU once and draws them at every frame, so widths are right during a zoom too.

| | Today | Trial |
|---|---|---|
| Library, gzip (limit 45,000) | 42,569 | about 43,200, without `globe.js` and the painter in `cell.js` |
| Renderers to keep | WebGL2 and 2D canvas | WebGL2 (names stay on their 2D canvas in both) |
| Pixels that differ by more than 64 of 255, 7 views from 1:1,000 to 1:30,000,000 | | at most 0.02% |

Checked in Chromium only: phone and desktop size, two files over each other, the globe, a lost and restored context, fast switching.

## Speed: a warning, and why a phone must tell

Without a GPU, in software, the trial is **slower**: a frame of a zoom or pan took 140 to 170 ms, today's 55 to 70 ms. Most of that is filling pixels
and triangles (a view at 1:10,000 has 124,000 triangles and 19,000 line segments), which is what a GPU is for. The JavaScript for a
frame took about 1 ms. So these numbers do not say how it is on a phone, and they do not say that it is fast. The page shows the time between frames after each move.
At 60 frames a second, 16 or 17 ms is the best possible.

## Known differences

- Line ends are round, not cut.
- The whole picture is drawn at every frame of a move. That may use more battery. At rest nothing is drawn, as today.
- Where the browser gives no multisampling, edges are rougher.

## To choose

If the trial is as smooth as today on hfu's phone, take it: the widths are right during a zoom, for about 600 bytes and one renderer less.
If not, keep today's way.
