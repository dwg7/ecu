# Where ecu can change a part

2026-12-27, asked by hfu. ecu will meet more kinds of content, more styles and more ways to draw. The core must not grow with them.

**The rule: count the calls.** Parts that talk often cost much. So each interface has a fixed number of calls, and none is made for each feature.
There is no plugin system and no registry: a part is an argument.

| Part | Calls | State |
|---|---|---|
| Content: bytes to shapes | one for each tile | MLT in the core; elevation as a module, below |
| Style: a table of colours | none; the table is handed over | in use: `nightsky.js`, `starlight.js` |
| Renderer | `draw` once for each frame, `add` once for each tile | in use: `globe.js`. A page can pass its own |
| Module: what a page adds | `frame` and `draw`, once each for each frame | in use: `relief.js` over `dem.js` and `hpxd.js` |
| Autoload: what a file asks for | `load` once for each such file | in use: `raster-dem` in `docs/relief.html` |

## Style

A flat table, 14 colours as `rgb(…)` or `rgba(…)`. `style.js` makes the drawing list from it. Decoded tiles and GPU buffers hold no colour, so a change needs one frame and nothing else.

## Renderer

`renderer(canvas, again)` returns this object, or a Promise of it. It is asked for once, in `Ecu.open`, after the files were checked.

| | |
|---|---|
| `lost` | true while it cannot draw |
| `has(tile)` | is the tile on the GPU? It may drop tiles by itself; ecu adds them again |
| `add(tile)` | `{ order, face, ix, iy, features }`, with `features` as `decode` in `cell.js` returns them |
| `draw(cam, files, scale, dpr, style, modules)` | one list of tiles for each file, bottom first; `style.stack` is what to draw, in order; `modules` go in the ground slot, below |
| `close()` | free the memory |

After a loss it makes itself ready again and calls `again()`.

The WebGPU prototype (webgpu.md) had nearly this form. It would come as one more file, read only when a page asks for it.

## Modules: the hatch

A page hands modules over: `Ecu.open(canvas, files, { modules: [relief({ canvas, driver })] })`.
The core imports none of them, and a map without modules reads and draws as before.
There is no registry and no plugin API: a module is an object, as a style is a table.
What a module may know is fixed here, so the core does not grow with each new one.

| | |
|---|---|
| `name` | for the numbers. Optional |
| `frame({ scale, cells, on, order, gl })` | once for each frame, before drawing. `scale` is the denominator, `cells` the cells selected for the picture (the 64 px margin included; a cell may not be loaded yet), `on` those on the screen, `order` their order, `gl` the renderer's context when it exposes one. Do not change `cells`. Returns `{ pending }`, or the module has a `pending` number |
| `draw(gl, cam, scale, dpr)` | once for each frame, in the ground slot, below. Modules draw in array order. Optional |
| `pending` | work the picture still needs. The dial counts it, settle waits for it, and ecu draws another frame while it is not 0. Work the picture does not need (prefetch) is not counted here and may finish after settle; nothing else runs at rest |
| `stats()` | `{ requests, bytes, … }`. Requests and bytes are counted in the totals and named in the numbers. Optional |
| `attribution` | a source line, read at open (a lazy bundle's line is added when its kind is known). Optional |
| `shown` | how much of the module is on the picture now. The source line shows while it is not 0, and always when there is no `shown`. Optional |
| `close()` | free the memory. Called by `map.close()`. A module is not used again after close. Optional |

The **ground slot** is the one place a module draws. Land, water and green of every file
and order are drawn first. Then each module draws once, with the land stencil standing:
the stencil test is on, the stencil is not 0 on land, the viewport is the whole canvas,
the colour mask is all true and blending is off. Then water is painted again, so
lakes and rivers inside the land stay water, and lines, buildings and names follow.
On another body there is no land to stencil by, so no stencil stands and the module
draws on the whole disc; Earth keeps the stencil, land or no land (see Bodies).
A module restores the GL state it changes. It is drawn once, not once per file or order,
so nothing is blended twice and no finer ground paints over it.

Two consequences of one slot for the whole stack, accepted with it: with a drawing module,
the ground of a top file no longer covers the lines of a bottom file, and coarse water
painted again after the module can cover finer ground. The land stencil is the union over
files and orders, so a lake cut out of fine land but covered by coarse land is land to a
module unless a water area paints over it after. A style with no `land` gives modules
nothing to draw on.

A renderer that is given modules draws them in the ground slot or not at all; `frame`,
`pending` and the source lines run either way. A module that needs the context asks the
canvas for it before `open`, with the same attributes (`stencil: true`), or takes `gl`
from `frame` when the renderer exposes it. A lost context is the module's own matter,
as it is the renderer's: it listens on the canvas and makes itself ready again.

The core does not let a module crash the map: a throw in `frame`, `draw`, `stats` or
`close` is reported as an `error` event and the map goes on. A missing tile must not
crash the map either; errors are the module's to report in its `stats()`.
What the core guarantees is the call count: `frame` and `draw` once each per frame,
nothing for each tile, nothing at rest but counted pending work and prefetch.

## Autoload: a file asks for its module

A bundle that is not a vector bundle names its kind in its metadata (`raster-dem`).
The page hands over a table, kind to entry, and the core dispatches by that name:

```js
Ecu.open(canvas, [worldUrl, { url: demUrl, lazy: true }], {
  autoload: { "raster-dem": { name: "relief", hatch: 1, attribution: "…",
    load: async ({ canvas, url, kind, meta, head, etag }) => { /* import, open, return a module */ } } } })
```

The table is the page's allowlist. A bundle only names its kind; nothing in its metadata
is an instruction, and no URL in it is ever imported. The import names are written out by
the page (modules.md rule 3). There is no default table: a kind with no entry is refused,
as before, and a map with no vector bundle is refused too. The one slot is `ground`;
an entry may say `slot: "ground"`, any other slot is refused.

A plain URL is required: `open` reads its metadata, and if it cannot be drawn, none is
opened. `{ url, lazy: true }` may arrive late: the page declares that this bundle may be
late, the core still judges its kind. Its head and metadata are read in the background
from the start, and `open` returns as soon as the required bundles and the renderer are
ready; the first picture does not wait for a lazy bundle, however slow its server is.
A lazy bundle never counts as the vector bundle a map needs: with no required vector
bundle, `open` refuses, without waiting for any lazy kind. A lazy bundle that turns out
to be a vector bundle is refused with one `error` event ("declare it as a required
bundle"); it is not added to the stack late. The same one error, `pending` 0 and a plain
map settle follow a lazy bundle whose kind has no entry, or that cannot be read at all.
That asymmetry is what the declaration means. Declared metadata length is capped before reading (1 MiB; real bundles measure about
1 KB), expanded size included, and the root directory likewise where it is read
(64 MiB; real bundles about 0.3 KB), so a false claim cannot eat memory in the background.

Either way a stub module stands in the list after the page's own modules, in URL order.
Before a lazy bundle's kind is known the stub is a placeholder: `pending` 1 (the dial
counts it, settle waits), `shown` 0, no attribution yet, and `stats()` is the
head/metadata reads as they happen, so the odometer turns before anything shows.
`close()` then aborts those reads and silences it. When the kind is known the
placeholder becomes the stub below, and its source line (data credit, then the entry's
line) is added hidden, to show with the module and not before.

The loader runs once, after the map exists and the kind is known, and gets
`{ canvas, url, kind, meta, head, etag }` only: `head` and `etag` are the bytes and
validator the core already read for the kind check, so a module need not read them
again (`demLazy` in dem.js reuses them and returns at once, its root directory and
tiles following in the background). Page settings (mode, density) stay in the page's
closure. `hatch` is the hatch version the entry was written for, 1 now; a mismatch
fails without calling the loader. There is no timeout in the core.

The stub is a module like any other. While loading: `pending` 1, `shown` 0, `frame`
answers `{ pending: 1 }`, `draw` does nothing, `stats()` counts the core's kind-check
reads plus the module's own. Its attribution is the bundle's data credit, then the
entry's line, so the credit appears with the relief and not before. When the module
arrives the stub delegates, once; there is one swap. A module may swap in before its
data is open and say so with a `ready` promise: if that rejects before anything
showed, it is a load failure like any other. Failure (the loader rejects, the module
is not a module, the hatch differs, `ready` rejects early) is one `error` event on the
first frame after it, `pending` 0, and the map settles without the module. No retry.
`close()` during loading closes the module when it arrives and draws nothing.
Two bundles of one kind get two stubs and two loaders; the page owns that choice.

## Bodies

A map draws one body. A bundle names its ellipsoid in its metadata (`WGS84`, `GRS80`,
`Moon`, `Mars`, `Mercury`, `Venus`; no name is Earth), and ecu holds the table of
numbers (`hpx.js`). The required bundles name the map's body: required bundles of two
bodies refuse at `open`, and a lazy bundle that turns out to be another body is one
`error` and is dropped. A name ecu does not know is refused with its name in the error.
WGS84 and GRS80 are one body, Earth, drawn on WGS84 as before.

The scale denominator is the same on every body: a metre is a metre, and 1:25,000
means the same on the Moon. What changes is the order a scale asks for, because a
smaller body's cells are smaller in metres at every order. `cam.body` carries the
body to modules and the renderer.

A map with no vector bundle is refused on Earth, as before. On another body a
required module bundle alone (a Moon DEM, say) opens: there is no land to put under
it, and the ground slot is the whole disc, above. A lazy bundle still never counts:
it cannot name the body before its kind is known.

Tint stops are the page's knowledge of its body: `relief({ tintStops })` takes
`[[height, [r, g, b]], …]` and ecu only provides the port. Without stops, tint is
the yotei palette with its water band, as before.

## Content

To join every kind of content with every renderer would need a drawing routine for each pair. So there is a small set of **shapes** between them:

- now: areas, lines, points with a name
- a **grid**, W × W pixels over one tile. Images are a grid. Elevation becomes one, by shading

Content knows no GPU. A renderer knows no file format.

Elevation is the first grid, and it came as modules a page chooses (modules.md rule 2),
not as core: `hpxd.js` decodes, `dem.js` opens a `raster-dem` `.equat` file by Range,
`relief.js` shades and draws through the hatch. Such a bundle reaches the module through
autoload, above; without a table entry the core refuses it. Notes: [elevation.md](elevation.md).

A new kind of content then needs a decoder module of its own and, if it draws,
the ground slot. It does not need the core to change.

## Outside

Tilted 3D and dorayaki do not fit behind these interfaces: they change the camera, need a depth buffer, and mix orders in one view. They belong to
[maplibre-gl-equaltiles](https://github.com/dwg7/maplibre-gl-equaltiles) for now (DECISIONS.md, 39).
