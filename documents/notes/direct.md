# Lines and areas drawn straight on the globe, with WebGL2

2026-12-26. This was a trial beside the old way, in [PR 9](https://github.com/dwg7/ecu/pull/9). It is `src/globe.js` now (DECISIONS.md, 35).
"Today" below is the old way: a cell painted on a 2D canvas.

## The difference

Today a cell is painted on a 2D canvas and pasted on the globe. In a zoom it is stretched, and painted again after 120 ms of rest. The trial sends the
points of a tile to the GPU once and draws them at every frame, so widths are right during a zoom too.

| | Today | Trial |
|---|---|---|
| Library, gzip (limit 45,000) | 42,569 | about 43,200, without `globe.js` and the painter in `cell.js` |
| Renderers to keep | WebGL2 and 2D canvas | WebGL2 (names stay on their 2D canvas in both) |
| Pixels that differ by more than 64 of 255, 7 views from 1:1,000 to 1:30,000,000 | | at most 0.02% |

Checked in Chromium only: phone and desktop size, two files over each other, the globe, a lost and restored context, fast switching.

## Speed without a GPU

Without a GPU, in software, the trial is **slower**: a frame of a zoom or pan took 140 to 170 ms, today's 55 to 70 ms. Most of that is filling pixels
and triangles (a view at 1:10,000 has 124,000 triangles and 19,000 line segments), which is what a GPU is for. The JavaScript for a
frame took about 1 ms. So these numbers do not say how it is on a phone, and they do not say that it is fast.

## Known differences

- Line ends are round, not cut.
- The whole picture is drawn at every frame of a move. That may use more battery. At rest nothing is drawn, as today.
- Where the browser gives no multisampling, edges are rougher.

## On hfu's iPhone

About 17 ms a frame for both, on the compare page; the worst frame changed from try to try. 17 ms is the limit of a 60 Hz screen, so this says that both keep up,
not which one has more room.
