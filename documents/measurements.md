# Measurements

## 2026-12-26, stage 1

Size of `src/` with gzip -9, each file by itself, comments included (limit 40 KB):

| File | Bytes |
|---|---|
| `vendor/mlt.js` | 18,719 |
| `ecu.js` | 5,374 |
| `view.js` | 2,408 |
| `equat.js` | 2,632 |
| `globe.js` | 2,483 |
| `cell.js` | 2,652 |
| `nightsky.js` | 1,806 |
| `hpx.js` | 1,675 |
| **Sum** | **37,749** |

First view of the Sapporo sample (`node test/browser.mjs`), Chromium 159, local server:

| Scale | Phone 390 × 664 | | | Desktop 1440 × 900 | | |
|---|---|---|---|---|---|---|
| | cells | requests | kB | cells | requests | kB |
| 1:40,000 | 11 | 6 | 235 | 30 | 6 | 235 |
| 1:25,000 | 6 | 6 | 235 | 14 | 6 | 235 |
| 1:10,000 | 10 | 14 | 402 | 25 | 31 | 902 |
| 1:4,000 | 7 | 10 | 72 | 22 | 24 | 171 |
| 1:1,000 | 7 | 2 | 23 | 21 | 6 | 45 |

At 1:40,000 and 1:25,000 the sample has only 5 cells to give, so these rows say nothing about a full bundle.

Two files on each other. The lower is orders 11 and 12 of the sample, the upper is orders 13 and 14 of 2 × 2 cells in the middle
(`test/cut.js`). Desktop size. The first request of each file (16 kB) reads its head.

| Scale | cells | lower: cells, requests, kB | upper: cells, requests, kB |
|---|---|---|---|
| 1:30,000 | 20 | 5, 6, 235 | 0, 1, 16 |
| 1:10,000 | 26 | 22, 10, 225 | 4, 5, 124 |
| 1:2,000 (inside the town) | 22 | 0, 1, 16 | 22, 13, 98 |

**Times are not measured yet.** This machine has no GPU. WebGL ran in software, and a first view took 0.1 to 0.6 s on the phone
size and 0.8 to 2.8 s on the desktop size at 2 device px per CSS px. Real devices will differ. Nobody has tried ecu on a
real phone yet.

Seams: looked at the corners of cells at 1:10,000 and 1:4,000, enlarged 4 times. No gaps and no double lines were seen.
What remains is under "Known limits" in [DECISIONS.md](DECISIONS.md).
