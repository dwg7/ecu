# Where ecu can change a part

2026-12-27, asked by hfu. ecu will meet more kinds of content, more styles and more ways to draw. The core must not grow with them.

**The rule: count the calls.** Parts that talk often cost much. So each interface has a fixed number of calls, and none is made for each feature.
There is no plugin system and no registry: a part is an argument.

| Part | Calls | State |
|---|---|---|
| Content: bytes to shapes | one for each tile | MLT only. Design below |
| Style: a table of colours | none; the table is handed over | in use: `nightsky.js`, `starlight.js` |
| Renderer | `draw` once for each frame, `add` once for each tile | in use: `globe.js`. A page can pass its own |

## Style

A flat table, 14 colours as `rgb(…)` or `rgba(…)`. `style.js` makes the drawing list from it. Decoded tiles and GPU buffers hold no colour, so a change needs one frame and nothing else.

## Renderer

`renderer(canvas, again)` returns this object, or a Promise of it. It is asked for once, in `Ecu.open`, after the files were checked.

| | |
|---|---|
| `lost` | true while it cannot draw |
| `has(tile)` | is the tile on the GPU? It may drop tiles by itself; ecu adds them again |
| `add(tile)` | `{ order, face, ix, iy, features }`, with `features` as `decode` in `cell.js` returns them |
| `draw(cam, files, scale, dpr, style)` | one list of tiles for each file, bottom first; `style.stack` is what to draw, in order |
| `close()` | free the memory |

After a loss it makes itself ready again and calls `again()`.

The WebGPU prototype (webgpu.md) had nearly this form. It would come as one more file, read only when a page asks for it.

## Content (design only)

To join every kind of content with every renderer would need a drawing routine for each pair. So there is a small set of **shapes** between them:

- now: areas, lines, points with a name
- next, when there is data: a **grid**, W × W pixels over one tile. Images are a grid. Elevation becomes one, by shading

Content knows no GPU. A renderer knows no file format. A new kind of content then needs:

1. `equat.js` to accept its `kind`. The metadata says what a file holds, not the tile type of the header (SPEC of EqualTiles, section 7).
2. a decoder: bytes to shapes, in a module of its own that is read only when a file of that kind is opened.
3. `covers` for it: does the tile hide the files under it?

Open points for elevation: an `hpxd` tile is stored as the difference from a coarser one, so its decoder must be able to ask for other tiles.
The decoder in the EqualTiles viewer is 3.3 KB with gzip. Shading needs the neighbours at the edges of a tile.

Until such a file exists, nothing of this is in `src/`.

## Outside

Tilted 3D and dorayaki do not fit behind these interfaces: they change the camera, need a depth buffer, and mix orders in one view. They belong to
[maplibre-gl-equaltiles](https://github.com/dwg7/maplibre-gl-equaltiles) for now (DECISIONS.md, 39).
