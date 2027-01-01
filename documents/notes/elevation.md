# Elevation modules: hpxd, dem, relief

The first modules through the hatch ([interfaces.md](interfaces.md)).
A page chooses them; the core imports none of them, and they do not count
in the 45 KB ([modules.md](modules.md) rule 2, DECISIONS.md 41 and 49).
A page that chooses relief reads about 40 KB gzip more.

```js
import { dem } from "./ecu/dem.js";
import { relief } from "./ecu/relief.js";
const driver = await dem("https://…/hokkaido.equat");
const map = await Ecu.open(canvas, ["world.equat"],
	{ modules: [relief({ canvas, driver })] });
```

Demo: `docs/relief.html`. Which bundles to read is the page's choice.

## The parts

| File | What |
|---|---|
| `hpxd.js` | Decodes hpxd tiles, versions 1 to 4. Bytes to heights, no GPU, no file format |
| `dem.js` | Opens one `raster-dem` `.equat` file by HTTP Range and gives a driver: `tile(face, order, ix, iy)`, `stats()`, `attribution` |
| `relief.js` | The module: order for the scale, scheduling, caches, baking, drawing in the ground slot |
| `relief-grid.js`, `relief-face.js`, `relief-order.js`, `relief-elevation.js`, `relief-driver.js` | Geometry (Jacobians, halo, radius, face edges), which order a scale asks for, the haloed elevation grid |
| `relief-scheduler.js`, `relief-texture.js`, `redequal.js`, `tint.js`, `tint-texture.js`, `relief-draw.js` | Byte-bounded caches, baking a texture once per tile, the shading, the tint palette, drawing |

The elevation side knows no GPU and returns a haloed grid. Textures are
baked once per tile, never per frame. Strength is overlay opacity
(`opacity`); the shading constants do not change.

## hpxd

Versions 1 to 4, mixed per tile in one bundle:

- v1: height step 1 m. v2: 1/div m. v3 and v4: 2^e m, with `gap`, the
  orders up to the prediction ancestor (1 to 4).
- Residuals are zigzag varints in v1 to v3, range-coded in v4.
- A catalogue may hold only every `orderStep`-th order above `rootOrder`.
  A missing tile, and an order that is not held, mean: stretch the
  ancestor. `dem.js` passes `rootOrder` and `orderStep` from the metadata.
- Row 0 is the south side, as in the rest of ecu. No flip.
- `lat` must be `"authalic"`. A bundle without it, or a geodetic one, is
  refused: it would be drawn up to 14 km off.
- The form with 12 PMTiles files and an `index.json` is not read here.
  Pack it as one `.equat` file first, as for vector bundles.

Provenance: the v1/v2 decoder is a plain port of the CC0 decoder vendored
in dwg7/yotei. v3/v4 (ancestor prediction with gap, range-coded residuals)
is written from the EqualTiles HPXD specification (CC BY 4.0), not copied
from an implementation. No GPL code.

Checked: synthetic v3/v4 round trips bit-exact (masks, escape, gap 1 to 3);
real chains decoded (an Earth v4 bundle to order 9, a Moon v3 bundle to
order 6); the v2 fixtures of the Hokkaido bundle still decode bit-exact
(168 files, 56 tiles). A masked real tile and a `.equat` v3/v4 bundle are
not checked yet; there is no such bundle at hand.

## Relief

Two modes, one scheduler and one halo-grid cache: `rrim` and `tint`,
toggled with `setMode()`. The old mode stays shown until the new textures
are ready, so there is no blank. `setDensity(d)` asks for a finer (+1) or
coarser (−1) order at the same scale; 0 shows a tile at 256 to 512 CSS px.
If the wanted tiles would pass the texture cache (64 MiB by default), the
order steps down and `capWarning` says so; coverage is kept.

Slope and openness are computed in face space with the Jacobian of the
face, so the openness radius is in metres at every latitude. The shear of
HEALPix is corrected, not hidden: the effective resolution is an ellipse,
the information is kept. Tiles on a polar face diagonal (about 41.8°
authalic on face 1) carry two Jacobians, chosen per pixel.

Red Relief Image Map was devised by Tatsuro Chiba (Asia Air Survey).
This is an independent implementation after the basic patents expired,
and it differs from Asia Air Survey's latest version. The tint palette is
from dwg7/yotei (CC0). Attribution for the data comes from the bundle
metadata; the method line is added by the module. A page can pass its own
`attribution`, and then it carries the method credit itself. The demo's
Hokkaido bundle metadata carries its data credits and notes that a
Survey Act usage approval is being applied for; the demo shows that line
as the bundle gives it.

All 12 faces. A tile on a face edge takes its halo across the edge:
parallel edges (equatorial to polar) copy, because the sample lattice
continues; rotated edges (polar to polar) and the corner block at a
three-face vertex are resampled at the physical positions the shading
model assumes, because there the lattice kinks and a copy invents
slope. On a synthetic surface the seam is at interior level (max 1
level of 255, mean 0.14 to 0.71, against 22 to 65 for a copy). A face
the bundle does not hold is missing halo, marked in the mask; the map
does not crash. A missing neighbour is marked in the halo mask. Sea elevation is valid, about 0 m, not missing:
the land stencil keeps relief off the sea, and water is painted again
after the ground slot so lakes stay water.

Caches are bounded: 64 MiB of textures (mipmaps counted) and 80 MiB of
grids by default. On top of those two caps sit the hpxd decoder cache
(32 leaves and 32 ancestors; a 512 px tile is about 1.3 MB decoded) and
the driver's compressed-tile and directory caches (256 and 128 entries).
Stale tiles stay as an underlay until the new
ones are ready. Margin cells become low-priority prefetch, so a pan's new
strip is already baked. Zooming out into a ring with no underlay can
still flash the flat ground for a frame or two.

Not measured: real-GPU frame time and bake time. The numbers so far are
from a headless browser with software rendering and from Node. v4 decode
of a 512 px tile took 30 to 170 ms in Node, ancestors included; on a real
device this wants measuring before the frame budget is trusted.
