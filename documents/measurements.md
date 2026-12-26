# Measurements

## 2026-12-26, stage 1

Size of `src/` with gzip -9, each file by itself, comments included (limit 40 KB):

| File | Bytes |
|---|---|
| `vendor/mlt.js` | 18,719 |
| `ecu.js` | 4,814 |
| `view.js` | 2,408 |
| `equat.js` | 2,387 |
| `globe.js` | 2,364 |
| `cell.js` | 2,230 |
| `nightsky.js` | 1,891 |
| `hpx.js` | 1,675 |
| **Sum** | **36,488** |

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

**Times are not measured yet.** This machine has no GPU. WebGL ran in software, and a first view took 0.1 to 0.6 s on the phone
size and 0.8 to 2.8 s on the desktop size at 2 device px per CSS px. Real devices will differ. Nobody has tried ecu on a
real phone yet.

Seams: looked at the corners of cells at 1:10,000 and 1:4,000, enlarged 4 times. No gaps and no double lines were seen.
What remains is under "Known limits" in [DECISIONS.md](DECISIONS.md).
