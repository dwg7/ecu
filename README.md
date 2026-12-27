# ecu

**A lightweight .equat renderer**

ecu draws [`.equat`](https://github.com/hfu/equat) files on a WebGL2 globe, one over the other. EqualTiles cells go
straight onto the ellipsoid. Nothing is moved to Web Mercator.

It aims to be light like a built-in part, and to work the same way everywhere: at one scale, a cell covers the
same area of ground in Sapporo and in Tallinn.

![Sapporo Station at 1:10,000](documents/img/desktop-10000.jpg)

See it: [Sapporo](https://dwg7.github.io/ecu/), [two towns at one scale](https://dwg7.github.io/ecu/same.html),
[towns over the world](https://dwg7.github.io/ecu/stack.html).

![Sapporo and Tallinn at 1:5,000, with the cells](documents/img/same.jpg)

## Use

Copy `src/` to your site. It is plain ES modules: no build, no packages.

```html
<canvas id="map" style="width: 100%; height: 400px"></canvas>
<script type="module">
import { Ecu } from "./ecu/ecu.js";
const map = await Ecu.open(document.getElementById("map"), ["world.equat", "town.equat"], { scale: 25000, center: [141.3508, 43.0687] });
</script>
```

A browser finds the modules one after the other. To save that time, name them in the head of your page with `<link rel="modulepreload">`, as
[docs/index.html](docs/index.html) does. If your site has a bundler, such as Vite, it needs no setting and no such lines.

Give as many files as you like: the first is at the bottom, the last on top. Where the ground, water and green areas of a
file leave no gap, ecu does not read the files under it. If one file cannot be drawn, `open` fails and says which and why.

| | |
|---|---|
| `map.view` | `{ scale, center }`. The scale is 1:n at the middle of the screen, with one CSS px = 0.28 mm |
| `map.go({ scale, center })` | Move. Leave one out to keep it |
| `map.stats` | `{ cells, requests, bytes, settledMs, files }`. `settledMs` is `null` until the picture is complete. `files` has `{ name, cells, requests, bytes }` for each file, bottom first |
| `map.drawnTiles()` | The last frame's tile addresses as `{ order, face, ix, iy }`, grouped by file, bottom first. The page can call it on `draw` to mark the cells |
| `map.on("draw", fn)` | The map was drawn: it moved, or a cell came in. For things on the page that follow the map |
| `map.on("settle", fn)` | The map is at rest and the picture is complete. `fn` gets the stats |
| `map.on("error", fn)` | A tile could not be read. ecu tries again at the next move |
| `map.close()` | Stop and free the memory |

On the map, at the bottom left:

- a small tachometer. The needle shows the cells still loading, ⚠ says that some failed. A click shows the numbers of `map.stats`,
  in total and for each file.
- the scale, `1:23,456`. A click goes to the nearest round scale: 1, 2, 2.5 or 5 times a power of ten.
- a round i. A click closes or opens the attribution above it, which names the sources of the data on the screen, and only those. It is open at first.

`map.style = starlight` changes the colours at the next frame; nothing is read again. A style is a table of colours, and only that:
[nightsky.js](src/nightsky.js) (dark, used when you name none) and [starlight.js](src/starlight.js) (light). Give one at the start with `{ style: starlight }`. The button on
[towns over the world](https://dwg7.github.io/ecu/stack.html) shows it.

![Tallinn in nightsky and in starlight](documents/img/starlight.jpg)

Names come from the points of the `label` plane. Where two touch, the one with the higher `rank` stays. While the scale changes,
names only go; new ones come when the hand rests. They lie on a canvas of their own (`.ecu-names`) right after yours.

The address belongs to your page, not to ecu. To keep the view in it (`#S25000/43.0687/141.3508`), copy [docs/hash.js](docs/hash.js); [docs/index.html](docs/index.html)
shows the three lines it takes.

The layers of every file must follow the [yozora schema](https://github.com/dwg7/mix/blob/main/schema/yozora.md). For other
data, pass `yozora(layer, properties, type)`: it returns yozora properties, or `null` to leave the feature out.
[docs/bvmap.js](docs/bvmap.js) is an example.

The server must support HTTP Range requests (GitHub Pages does).

## What it is not

ecu does few things, on purpose.

- Input: `.equat` files, vector, MLT, authalic latitude, WGS84 or GRS80. Not the form with 12 PMTiles files, not MVT,
  images or elevation, not geodetic bundles. It refuses those and says why.
- View: straight down, north up. No tilt, no rotation, no zoom levels, no Mercator. For tilted 3D,
  see [maplibre-gl-equaltiles](https://github.com/dwg7/maplibre-gl-equaltiles).
- Style: ground, water, green, roads, rails, buildings, boundaries and names. The colours can change; the order and the widths cannot. No MapLibre
  styles.
- Names: points only, level, in one size, in the fonts of the system. No text along a line, no icons, no vertical writing.

## Try and test

```sh
npm run serve           # http://localhost:8123/
npm test                # Node only
npm run docs            # copy src/ to docs/ecu/
node test/browser.mjs   # needs Playwright
```

Known limits are in [documents/DECISIONS.md](documents/DECISIONS.md), measurements in
[documents/measurements.md](documents/measurements.md).

## Thanks

ecu is an independent renderer for EqualTiles. The core of its drawing comes from the EqualTiles reference viewer
([kenjiyoshidahome2026-bit/equaltiles](https://github.com/kenjiyoshidahome2026-bit/equaltiles), Kenji Yoshida, MIT).
EqualTiles itself is described in its [SPEC](https://github.com/kenjiyoshidahome2026-bit/equaltiles/blob/main/SPEC.md).
The MLT decoder is [@maplibre/mlt](https://github.com/maplibre/maplibre-tile-spec). The file format and reader come from
[hfu/equat](https://github.com/hfu/equat), the schema and colours from [dwg7/mix](https://github.com/dwg7/mix).

## License

What we wrote is [CC0-1.0](LICENSE). These parts keep their own license:

| Files | License |
|---|---|
| `src/hpx.js`, `src/view.js`, `src/globe.js`, `src/cell.js`, `src/ecu.js` | MIT, © 2026 Kenji Yoshida ([text](LICENSES/equaltiles-MIT.txt)) |
| `src/vendor/` | MIT or Apache-2.0, with an ISC part ([text](LICENSES/LICENSE-mlt.txt)) |
| `docs/data/` | See [ATTRIBUTION.md](docs/data/ATTRIBUTION.md) |

`docs/ecu/` is a copy of `src/`, with the same licenses.
