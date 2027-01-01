# ecu

**A lightweight .equat renderer**

ecu draws [`.equat`](https://github.com/hfu/equat) files on a WebGL2 globe, one over the other. EqualTiles cells go
straight onto the ellipsoid. Nothing is moved to Web Mercator.

It aims to be light like a built-in part, and to work the same way everywhere: at one scale, a cell covers the
same area of ground in Sapporo and in Tallinn.

![Sapporo Station at 1:10,000](documents/img/desktop-10000.jpg)

See it: [world and places](https://dwg7.github.io/ecu/), [two towns at one scale](https://dwg7.github.io/ecu/same.html),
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
[docs/map.html](docs/map.html) does. If your site has a bundler, such as Vite, it needs no setting and no such lines.

Give as many files as you like: the first is at the bottom, the last on top. Where the ground, water and green areas of a
file leave no gap, ecu does not read the files under it. If one file cannot be drawn, `open` fails and says which and why.

| | |
|---|---|
| `map.view` | `{ scale, center }`. The scale is 1:n at the middle of the screen, with one CSS px = 0.28 mm |
| `map.go({ scale, center })` | Move. Leave one out to keep it |
| `map.stats` | `{ cells, requests, bytes, settledMs, files }`, and `modules` when a page gave modules. `settledMs` is `null` until the picture is complete. `files` has `{ name, cells, requests, bytes }` for each file, bottom first. Module requests and bytes are in the totals |
| `map.drawnTiles()` | The last frame's tile addresses as `{ order, face, ix, iy }`, grouped by file, bottom first. The page can call it on `draw` to mark the cells |
| `map.on("draw", fn)` | The map was drawn: it moved, or a cell came in. For things on the page that follow the map |
| `map.on("settle", fn)` | The map is at rest and the picture is complete. `fn` gets the stats |
| `map.on("error", fn)` | A tile could not be read. ecu tries again at the next move |
| `map.close()` | Stop and free the memory |

On the map, at the bottom left:

- a small tachometer. The needle shows the cells still loading and the work modules still have, ⚠ says that some failed. A click shows the numbers of `map.stats`,
  in total, for each file and for each module.
- the scale, `1:23,456`. A click goes to the nearest round scale: 1, 2, 2.5 or 5 times a power of ten.
- a round i. A click closes or opens the attribution above it, which names the sources of the data on the screen, and only those. It is open at first.

`map.style = starlight` changes the colours at the next frame; nothing is read again. A style is a table of colours, and only that:
[nightsky.js](src/nightsky.js) (dark, used when you name none) and [starlight.js](src/starlight.js) (light). Give one at the start with `{ style: starlight }`. The button on
[towns over the world](https://dwg7.github.io/ecu/stack.html) shows it.

![Tallinn in nightsky and in starlight](documents/img/starlight.jpg)

Names come from the points of the `label` plane. Where two touch, the one with the higher `rank` stays. While the scale changes,
names only go; new ones come when the hand rests. They lie on a canvas of their own (`.ecu-names`) right after yours.

The address belongs to your page, not to ecu. To keep the view in it (`#S25000/43.0687/141.3508`), copy [docs/hash.js](docs/hash.js); [docs/map.js](docs/map.js)
shows the three lines it takes.

The layers of every file must follow the [yozora schema](https://github.com/dwg7/mix/blob/main/schema/yozora.md). For other
data, pass `yozora(layer, properties, type)`: it returns yozora properties, or `null` to leave the feature out.
[docs/bvmap.js](docs/bvmap.js) is an example.

The server must support HTTP Range requests (GitHub Pages does).

A page can hand over modules: parts ecu does not import, drawn once a frame in the ground
slot, between the areas and the lines. Elevation shading is the first one. A bundle that is
not a vector bundle names its kind (`raster-dem`); the page's autoload table says what loads
for that kind, lazily. Declared `{ url, lazy: true }`, even its head and metadata
are read in the background. The map never waits for elevation:

```html
<script type="module">
import { Ecu } from "./ecu/ecu.js";
const canvas = document.getElementById("map");
const map = await Ecu.open(canvas, ["world.equat", { url: "https://…/hokkaido.equat", lazy: true }], {
  autoload: { "raster-dem": { name: "relief", hatch: 1,
    load: async ({ canvas, url, meta, head, etag }) => {
      const [{ demLazy }, { relief }] = await Promise.all([
        import("./ecu/dem.js"), import("./ecu/relief.js")]);
      return relief({ canvas, driver: demLazy(url, { meta, head, etag }) });
    } } } });
</script>
```

Touch gestures a phone map is expected to have — double-tap to zoom in, tap then drag up or down for
one-finger zoom, two-finger tap to zoom out — are a module a page chooses, not part of the core.
Whether and when to load it is the page's policy; the core never asks:

```html
<script type="module">
if (matchMedia("(any-pointer: coarse)").matches)
  import("./ecu/gestures.js").then((m) => m.installGestures(canvas, map));
</script>
```

Drag pan and glide, pinch, wheel and dblclick are the core's, with or without it. `installGestures`
returns `{ dispose, stats }`. This is a hypothesis, with the evidence that would move it into the
core written in DECISIONS 55.

A map draws one body. A bundle names its ellipsoid (`WGS84`, `GRS80`, `Moon`, `Mars`,
`Mercury`, `Venus`; no name is Earth); mixed bodies are refused. The scale denominator
means the same on every body. On another body a required DEM bundle alone opens, and
the ground slot is the whole disc; on Earth a DEM still needs a vector bundle under it.

See it: [relief over Hokkaido](https://dwg7.github.io/ecu/relief.html). The hatch and what
a module may know: [documents/notes/interfaces.md](documents/notes/interfaces.md). The
elevation modules: [documents/notes/elevation.md](documents/notes/elevation.md).

## What it is not

ecu does few things, on purpose.

- Input: `.equat` files, vector, MLT, authalic latitude, one body at a time. Not the form with 12 PMTiles files, not MVT,
  images or elevation, not geodetic bundles. It refuses those and says why. Elevation comes as a module the
  page's autoload table names for its kind; without that table, the core refuses it as a file to draw.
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
The relief module's method is the Red Relief Image Map devised by Tatsuro Chiba (Asia Air Survey),
implemented here independently; its tint palette and the hpxd decoder come from
[dwg7/yotei](https://github.com/dwg7/yotei) (CC0), and hpxd versions 3 and 4 are written from the
EqualTiles [HPXD specification](https://github.com/kenjiyoshidahome2026-bit/equaltiles) (CC BY 4.0).

## License

What we wrote is [CC0-1.0](LICENSE). These parts keep their own license:

| Files | License |
|---|---|
| `src/hpx.js`, `src/view.js`, `src/globe.js`, `src/cell.js`, `src/ecu.js` | MIT, © 2026 Kenji Yoshida ([text](LICENSES/equaltiles-MIT.txt)) |
| `src/hpxd.js` | CC0-1.0, from dwg7/yotei; v3/v4 written from the EqualTiles HPXD specification (CC BY 4.0) |
| `src/tint.js` | CC0-1.0, palette from dwg7/yotei |
| `src/vendor/` | MIT or Apache-2.0, with an ISC part ([text](LICENSES/LICENSE-mlt.txt)) |
| `docs/data/` | See [ATTRIBUTION.md](docs/data/ATTRIBUTION.md) |

`docs/ecu/` is a copy of `src/`, with the same licenses.
