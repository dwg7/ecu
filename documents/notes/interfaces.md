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
| `attribution` | a source line, read once at open. Optional |
| `shown` | how much of the module is on the picture now. The source line shows while it is not 0, and always when there is no `shown`. Optional |
| `close()` | free the memory. Called by `map.close()`. A module is not used again after close. Optional |

The **ground slot** is the one place a module draws. Land, water and green of every file
and order are drawn first. Then each module draws once, with the land stencil standing:
the stencil test is on, the stencil is not 0 on land, the viewport is the whole canvas,
the colour mask is all true and blending is off. Then water is painted again, so
lakes and rivers inside the land stay water, and lines, buildings and names follow.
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

## Content

To join every kind of content with every renderer would need a drawing routine for each pair. So there is a small set of **shapes** between them:

- now: areas, lines, points with a name
- a **grid**, W × W pixels over one tile. Images are a grid. Elevation becomes one, by shading

Content knows no GPU. A renderer knows no file format.

Elevation is the first grid, and it came as modules a page chooses (modules.md rule 2),
not as core: `hpxd.js` decodes, `dem.js` opens a `raster-dem` `.equat` file by Range,
`relief.js` shades and draws through the hatch. The core still refuses such a bundle
when it is given as a file to draw. Notes: [elevation.md](elevation.md).

A new kind of content then needs a decoder module of its own and, if it draws,
the ground slot. It does not need the core to change.

## Outside

Tilted 3D and dorayaki do not fit behind these interfaces: they change the camera, need a depth buffer, and mix orders in one view. They belong to
[maplibre-gl-equaltiles](https://github.com/dwg7/maplibre-gl-equaltiles) for now (DECISIONS.md, 39).
