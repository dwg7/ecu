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

## 2026-12-26, stage 2

### Cells on the screen, by latitude

`test/same.test.js`, on every `npm test`: 24 longitudes × 24 scales from 1:3,000 to 1:24,000 at each latitude. No network, no
drawing. Mean, and in brackets the least and the most:

| Latitude | Phone 390 × 664 | Desktop 1440 × 900 |
|---|---|---|
| 0° | 7.5 (4 to 10) | 20.8 (12 to 33) |
| 5° | 7.4 (4 to 11) | 20.8 (10 to 38) |
| 10° | 7.3 (4 to 11) | 20.9 (11 to 38) |
| 15° | 7.4 (4 to 13) | 20.9 (10 to 38) |
| 20° | 7.3 (4 to 13) | 21.1 (11 to 35) |
| 25° | 7.3 (4 to 12) | 21.2 (11 to 38) |
| 30° | 7.2 (4 to 13) | 21.1 (11 to 38) |
| 35° | 7.3 (4 to 13) | 21.4 (11 to 38) |
| 40° | 7.2 (4 to 12) | 21.6 (12 to 35) |
| 45° | 7.2 (3 to 12) | 21.8 (11 to 35) |
| 50° | 7.1 (3 to 13) | 21.5 (11 to 35) |
| 55° | 7.3 (3 to 12) | 21.7 (11 to 39) |
| 60° | 7.1 (3 to 12) | 21.5 (11 to 35) |
| 65° | 7.3 (3 to 13) | 21.6 (13 to 40) |
| 70° | 7.1 (3 to 14) | 21.4 (11 to 34) |
| 75° | 7.2 (3 to 12) | 21.3 (11 to 40) |
| 80° | 7.3 (3 to 13) | 21.2 (11 to 40) |
| **Most / least mean** | **1.051** | **1.045** |

The limit was 1.1. **Only the mean is the same.** One view can have three or four times the cells of another, because the scale runs
through one order (a factor of 4 in cells), and because of where the cell edges fall. At 1:3,000,000 to 1:24,000,000, where the
globe is round on the screen, the ratio was 1.06 (phone) and 1.02 (desktop), counted once, not in the test.

### Two towns at one scale

The same cell area does not mean the same transfer: that depends on how full the town is. First view of `docs/same.html`, each map
in half of the window, files of `docs/data/`. Head of the file (16 kB) included.

| Window | Scale | Sapporo: cells, requests, kB | Tallinn: cells, requests, kB |
|---|---|---|---|
| Phone | 1:8,000 | 4, 7, 173 | 4, 9, 190 |
| | 1:5,000 | 7, 8, 69 | 6, 9, 115 |
| | 1:2,500 | 6, 9, 36 | 8, 6, 87 |
| | 1:1,000 | 6, 5, 25 | 4, 2, 35 |
| Desktop | 1:5,000 | 16, 24, 181 | 16, 25, 195 |
| | 1:2,500 | 15, 25, 77 | 18, 8, 106 |
| | 1:1,000 | 13, 7, 31 | 12, 5, 78 |

From 1:2,780 the finest orders differ (Sapporo 15, Tallinn 14), so there the numbers compare the files, not only the towns.
From about 1:8,000 on a desktop the screen is larger than the towns.

### A town over Japan

`docs/stack.html`: `bvmap-japan-1.equat` (29 GB) below, `bvmap-sapporo-6.equat` on top, desktop.

| Scale | cells | Japan: cells, requests, kB | Sapporo: cells, requests, kB |
|---|---|---|---|
| 1:30,000,000 | 24 | 2, 4, 98 | 0, 1, 16 |
| 1:8,000 | 21 | 20, 25, 758 | 13, 13, 228 |
| 1:3,000 | 17 | 3, 6, 53 | 17, 19, 154 |
| 1:3,000, phone | 5 | 0, 1, 16 | 5, 7, 63 |

Inside the town nothing of Japan is read but the head of its file. At the rim both are read (notes/mix-requests.md, 4).

Times are still not measured: this machine has no GPU. hfu opened the first demo on a device of their own on 2026-12-26 and said it
works and starts fast. That is an impression, not a number.

Size of `src/`: 39,478 bytes with gzip (limit 40,000).

## 2026-12-26, stage 3

Size of `src/`: 41,521 bytes with gzip (limit 45,000). Names add about 2,000: `names.js` 1,643, the rest in `ecu.js` and `nightsky.js`.
They need no request of their own: the text was in the tiles already.

Do names blink? A name counts when it goes and comes back within 20 frames, well inside the screen. Desktop, Chromium.
Pan: 120 frames, a loop of about 330 m to each side. Zoom: 240 frames, scale × 2.5 and ÷ 2.5.

| Page | Names on the screen (pan) | Blinks, pan | Blinks, zoom |
|---|---|---|---|
| `index.html`, 1:10,000 | 67 | 0 | 0 |
| `index.html`, 1:4,000 | 103 | 0 | 0 |
| `same.html`, Sapporo | 67 | 0 | 0 |
| `same.html`, Tallinn | 12 | 0 | 0 |

The price: in a long zoom the map loses names on the way (from 67 to a mean of 29 at 1:10,000) and gets them back at the rest.
`test/browser.mjs` checks both towns, on phone and desktop, with the clock set to 16 ms a frame. With the real clock of this machine
and 2 device px per CSS px a frame took more than the 120 ms of a rest, and there 26 names of Sapporo came back during one zoom. Time per frame is not measured: this machine has no GPU.

## 2026-12-26, lines and areas at every frame

Size of `src/`: 43,129 bytes with gzip (limit 45,000); before, 42,569.

**Time between frames, the first numbers from a real device:** hfu's iPhone (model and browser not noted), Sapporo sample, read from the compare page of PR 9.
About 17 ms a frame for the old way and the new. The worst frame changed from try to try, for both. 17 ms is the limit of a 60 Hz screen: both keep
up, and this does not say which has more room. Battery is not measured. Without a GPU the new way is slower: notes/direct.md.

## 2026-12-26, the town files of mix

The demos read `bvmap-sapporo-7` and `etak-tallinn-4` from data.source.coop. First view of `docs/same.html` as in the table of stage 2,
now with whole cells at the rim, land under Tallinn, and names of streets:

| Window | Scale | Sapporo: cells, requests, kB | Tallinn: cells, requests, kB |
|---|---|---|---|
| Phone | 1:8,000 | 4, 7, 188 | 4, 9, 335 |
| | 1:5,000 | 7, 8, 71 | 6, 9, 122 |
| | 1:2,500 | 6, 9, 37 | 8, 6, 90 |
| | 1:1,000 | 6, 5, 26 | 4, 2, 35 |
| Desktop | 1:5,000 | 16, 24, 195 | 16, 25, 269 |
| | 1:2,500 | 15, 25, 80 | 18, 8, 111 |
| | 1:1,000 | 13, 7, 32 | 12, 5, 81 |

`docs/stack.html` at 1:8,000: on a phone nothing of Japan is read any more but its head (1 request, 16 kB); on a desktop 8 cells at the rim,
13 requests, 390 kB (before: 20 cells, 25 requests, 758 kB).

### Towns over the world

`docs/stack.html`: `osm-world-1` (1.07 GB) below `bvmap-sapporo-7`, `etak-tallinn-4` and `mtk-helsinki-5`. Measured with a local copy of the world map.
Each file costs one request of 16 kB at the start; the towns that are not on the screen cost nothing more.

| View | Phone: world cells, requests, kB | Phone: town | Desktop: world | Desktop: town |
|---|---|---|---|---|
| World, 1:60,000,000 | 9, 10, 66 | | 9, 10, 66 | |
| Gulf of Finland, 1:2,000,000 | 7, 7, 173 | | 20, 11, 254 | |
| Helsinki, 1:250,000 | 8, 11, 388 | | 19, 24, 638 | |
| Sapporo, 1:50,000 | 6, 4, 76 | | 14, 6, 101 | |
| Sapporo, 1:8,000 | 0, 1, 16 | 8, 10, 289 | 8, 3, 49 | 13, 14, 422 |
| Tallinn, 1:8,000 | 0, 1, 16 | 7, 10, 351 | 7, 3, 57 | 14, 16, 508 |
| Sapporo, 1:3,000 | 0, 1, 16 | 5, 7, 64 | 0, 1, 16 | 17, 19, 158 |
| Tallinn, 1:3,000 | 0, 1, 16 | 5, 8, 111 | 0, 1, 16 | 13, 18, 202 |

Under a town nothing of the world is read but its head. Between about 1:350,000 and the first cells of a town, order 8 is only enlarged: at 1:50,000 it still
reads as a map, at 1:8,000 (Helsinki, whose file starts at about 1:5,500) the coast is a rough polygon.
