# Decisions

Newest last. Each one says what and why.

1. **Cells are 256 to 512 CSS px wide.** `order = floor(log2(side of order 0 / (scale × 0.00028 × 512))) + 1`. Only the
   scale goes in. All cells of one view have one order.
2. **The range of scales comes from the files.** Coarsest: the lowest order of all at 256 px. Finest: 4 orders below the
   highest. The Sapporo sample goes from 1:44,411 to 1:174.
3. **Zoom became scale through the cell.** An order k tile of bvmap is a 512 px tile at zoom k + 2, so zoom 12, 16 and 20 are
   1:44,400, 1:2,780 and 1:173. This matches Web Mercator at 49° latitude. No latitude goes in.
4. (Replaced by 35.) **A cell is painted for the scale on the screen**, and again when the scale has changed and the hand rests for 120 ms.
   So lines keep their width in px. While the hand moves, the old picture is stretched. A cell is not square on the
   screen, so the pen is shaped to stay round there.
5. (Drawing: replaced by 35. The 64 px stay.) **Neighbours are drawn into each cell.** Buildings are stored whole in one tile and reach over its edge. ecu loads cells up
   to 64 px outside the screen for this. Lines are cut at the edge; their ends are made 1 px longer so no seam shows.
6. **WGS84 is used for GRS80 bundles too.** The difference is at most 0.1 mm.
7. **Road edges and rail tracks start at 1:5,550, not at zoom 17 and 16.** This is a change from nightsky. In the sample,
   order 14 has road edges in place of most centre lines (638 lines; order 13 has 8,174). With the source values the
   streets are gone from 1:5,550 to 1:1,390. **For hfu to confirm.**
8. **`yozora` is an option of `Ecu.open`.** Every file must be yozora (14), but the Sapporo sample has bvmap layers. The table
   for them belongs to the demo, so the library needs one place to plug it in. Bundles from mix do not need it.
9. **`map.on("error")` exists** next to `"settle"`. Without it a page cannot know that a tile failed.
10. **The library does not touch the page's address.** The `#S25000/43.0687/141.3508` form is in `docs/hash.js`. A part that
    lives in another page should not change that page's URL.
11. **A plain JavaScript port of the equat reader**, not a bundle of it. No build, and no pmtiles package inside.
    One request per tile; requests next to each other are not joined.
12. **Where a bundle has no tile at an order, the finest parent is drawn.** Where it has none at all, the ground stays plain.
13. **Sharpness stops at 2 device px per CSS px**, as in the EqualTiles viewer. A phone with 3 looks a little soft.
14. **Files lie over each other** (hfu, 2026-12-26; this replaces "one file" of the first brief). `Ecu.open(canvas, [bottom, …, top])`.
    All must be yozora, MLT and authalic. If one is not, nothing opens and the error names the file: a map with a missing
    part would look right and be wrong. A file is taken as "not yozora" when none of its layers is a yozora plane.
15. **The style is small** (hfu, 2026-12-26): ground, water, green, roads, rails, buildings, boundaries. Water has river centre lines
    too, or thin rivers would be gone. Roads have road edges and rails have tracks, because of 7. Left out: contours, waterlines,
    coastlines, settlement, works, zone outlines, ferries, road components.
16. **"Covers with no gap" is measured on the tile.** The files are read from the top down. When the land, water and landcover
    areas of a tile fill the cell (looked at in 16 × 16 points), the files under it are not read. The `coverage` box in the metadata
    is not used: it says what was baked, not that there is ground everywhere. The price is that the lower file waits for the
    upper tile where there is a gap.
17. **Where the upper file has a gap, both are drawn.** Roads of both then show. A town file should have a land area under it
    (notes/mix-requests.md, 4).
18. **A road or rail without `state` is drawn as `surface`.** `state` is optional in yozora; the nightsky filters would drop it.
19. **The scale on the map is a button, and links from maplibre-gl-scale-hash open** (hfu, 2026-12-26). Same rule as
    [maplibre-gl-scale-denominator-control](https://github.com/hfu/maplibre-gl-scale-denominator-control): a click goes to the nearest
    round scale, as far as the files allow. No option and no new API. The address stays with the page (10), so two maps
    on one page do not fight over it. Left out: zoom links and `dpi`. ecu has no zoom, and one px is 0.28 mm.
20. **A tachometer in place of the line of numbers** (hfu, 2026-12-26: the text at the bottom left was cluttered). The dial, its scale
    and its words follow [maplibre-gl-tile-tachometer-control](https://github.com/hfu/maplibre-gl-tile-tachometer-control); the needle has
    inertia as in [dwg7/tobe](https://github.com/dwg7/tobe), which uses the same control.
    It counts cells, waiting ones included, not requests. A phone has no tooltip, so a click on the dial opens the numbers,
    in total and for each file (14). The attribution did not hide; since 40 it can. Left out: themes and options.
21. **Library or site?** (hfu, 2026-12-26) What every ecu map needs, inside its own box, is the library: drawing, input, the dial, the scale
    button, the numbers, the attribution. What touches the rest of the page is the site: its address (10), other maps on it, layout,
    the choice of files, tables for other schemas (8). The line is the API: a site uses `view`, `go`, `stats`, `on` and nothing inside.
    It costs nothing: no plugin system, no extra request but `dial.js` itself.
    Test: the map page of dwg7/mix (c522b81). The scale button takes the place of its `ScaleControl`; it needs no code for the controls.
    That page keeps its place in `?place=`, not in a hash, so a hash inside ecu would only be in its way.
22. **One new event, `"draw"`**, for what a page lays over or beside a map (21): in the demos the link between two scales and the cell
    lines (`docs/cells.js`). Without it a page must look at `map.view` 60 times a second, also at rest. `go` with
    a new scale now waits for a rest before it paints again, as the hand does, so a linked map is as smooth as the first. Both: 108 bytes.
23. **The demos read the town files that mix publishes**, straight from data.source.coop. ecu gets no MVT decoder. Until mix published MLT
    (`bvmap-sapporo-7`, `etak-tallinn-4`, 2026-12-26) `docs/data/` held copies made by a tool; both are gone. So `same.html` and its test need the network now.
24. **`stack.html` lays three towns over mix's map of the world** (`osm-world-1`, orders 0 to 8; Sapporo, Tallinn and Helsinki), all in the
    yozora schema, so no table is needed. Before, mix's map of Japan was the lower file. To mark the cells of the towns the page asks
    `map.files`, which is inside the line of 21: a second reader would read the head of each file twice, and the API should not grow for one demo.
25. **The limit is 45 KB with names.** hfu's later message kept "40 KB" and the order of the stages. That is read as the limit of stage 1;
    the brief gives 45 KB for stage 3.
26. **Every point of the `label` plane with a `name` is drawn**, whatever its class. nightsky gives `symbol` no text, but all names of the
    Tallinn file are on `symbol`. One size (12 px) and one colour: ecu does not draw the symbols, so the text stands in the middle of its point.
    Below rank 0.1 (house numbers) from 1:1,390, zoom 17 in nightsky.
27. **When names touch**: the higher `rank`, then the one that is on the map already, then the first in the file. No rank counts as 0.3, as
    elsewhere. The middle rule is there because the Sapporo file has no ranks at all (notes/mix-requests.md, 8).
28. **Names do not blink.** A new name needs 6 px of air, one that stays needs 2. While the scale changes, names can only go, and new
    ones come after the same 120 ms of rest as the cells (4). At a new order the old names stay until the new picture is complete. Without
    the second rule 14 names came back within 20 frames in one slow zoom; with it none did.
29. **The plates under the numbers, the buttons and the attribution are solid**, so that names pass under them. Keeping names away
    from them would make names go and come at their edge.
30. **`docs/bvmap.js` gives ranks to names by their code** (wards, stations, parts of town, the rest). It is the choice of that demo; ecu
    knows nothing of it. Heights are left out there.
31. **A thin road is one line** (hfu, 2026-12-26: the double lines looked clumsy at small scales). nightsky puts 1.6 px of edge around every
    road, so a street of 0.7 px became two lines. Now a road up to 3 px wide is one line, and from 3 to 5 px it opens into two edges, so no
    step shows. Coarser than 1:21,000 every road is one line. The colour is darker than nightsky's: roads and rails would look alike
    without it. Tunnels, rails and the road edges of the data (7) are as before.
32. **A pan glides on** (hfu, 2026-12-26), with the numbers of MapLibre GL JS: the speed of the last 60 ms times 0.3, at most 1,400 px/s,
    slowed by 750 px/s². The curve is a cubic, close to its Bézier. A touch, the wheel or `go` stops it. No glide after a pinch, after a rest of
    the hand, or where the device asks for less motion. It runs inside the draw loop: no timer, and nothing at the end.
33. **`"settle"` waits for the hand and the glide.** Before, it fired at every frame of a pan (30 times in a drag of 30 steps), and the demo wrote
    the address each time. Safari refuses too many of those writes. `settledMs` counts from the release.
34. **The dial and the scale have the size of MapLibre's `NavigationControl`** (hfu, 2026-12-26: close to it, and quiet): 29 px high, one plate with
    round corners and a thin rim, a thin line between the two. **The map is the star, never the controls**: the plate has the colour of the
    ground, and its text is dimmer than the names on the map. White, as in MapLibre, would be the brightest thing on the screen.
35. **Lines and areas are drawn at every frame** (hfu compared both ways on an iPhone on 2026-12-26: about 17 ms a frame for each). Before, a cell was painted on a
    2D canvas and pasted on the globe; in a zoom it was stretched, and painted again at the rest. Now the points of a tile go to the GPU once, and
    the widths are right during a zoom too. One renderer less. Areas go through the stencil, so no triangulation. Each tile is drawn whole and once; a finer tile
    hides the coarser one of its file with a square of ground. Line ends are round. WebGPU gives nothing more here: notes/webgpu.md. The trial and its numbers: notes/direct.md.
36. **The colours can change, over the yozora schema** (hfu, 2026-12-27; this replaces "no choice of style" of the brief). A style is a table of 14 colours:
    `nightsky.js`, `starlight.js`. Order, widths and scales stay in `style.js`, because the two styles of dwg7/mix have the same 46 layers and differ in their colours
    only. The browser test compares the tables with mix. Three colours are ecu's own: `sky`, `road` (31) and `note`; those of starlight are **for hfu to confirm.**
37. **No MapLibre styles.** The expression evaluator of `@maplibre/maplibre-gl-style-spec` 27.7.0 alone is 24.3 KB with gzip, as much as all of ecu without its MLT decoder.
    A style may also ask for any property, and ecu drops all but `rank` and `name` when it decodes.
38. **The renderer can change, once, when a map opens** (hfu, 2026-12-27): `renderer(canvas, again)`. A canvas keeps its kind of context for life, so there is no later change.
    ecu ships one, `Globe` with WebGL2. WebGPU waits for work that needs compute shaders (notes/webgpu.md). A lost context is now the renderer's own matter.
39. **Tilted 3D and dorayaki belong to [maplibre-gl-equaltiles](https://github.com/dwg7/maplibre-gl-equaltiles), not to ecu**, for now (hfu, 2026-12-27). ecu looks straight down,
    has no depth buffer, and takes one order for one scale; its size comes from that. Other contents, such as images and elevation, have an interface on paper only: notes/interfaces.md.
40. **The attribution names only the sources on the screen, and a round i closes it** (hfu, 2026-12-27; this replaces "always show all"). A source is
    on the screen when its file has a tile for a cell there, as in the numbers (14); under a full cover nothing is read, so nothing is named. A new source
    shows as soon as its tile is there, and an old one goes when the new picture is complete. It starts open: only the reader closes it, and after that one click
    brings it back. The buttons are now the lowest row, so they stay in place when lines come and go. The state is not kept for the next visit.
41. **45 KB is what every map reads** (hfu, 2026-12-27): `ecu.js` and all it imports with `import … from`. What a page or a file asks for does not count (starlight, FastPFOR; later
    images, elevation, WebGPU).
42. **Modules come together in the browser, with no build** (hfu asked for the best way, 2026-12-27). Always needed: a static import. Chosen by a page: the page hands it over. Needed by a
    file: `import()` with the name written out. The pages name the first kind in `modulepreload`. Reasons and measurements: notes/modules.md.
43. **FastPFOR is a module of its own.** dwg7/mix does not use it, other makers of MLT do. This took 5.4 KB off every map: 39.1 KB now.

44. **The site reads the mix place catalog** (hfu, 2026-12-27). Both sites use the same names, default views and town files.
    The map opens the world and at most one town, so the two Tallinn sources each have their own view. The old catalog
    has no world archive entry, so one site constant supplies it. Convert the catalog zoom to a scale at the centre
    with a 512 px Mercator tile and the 0.28 mm reference pixel. Keep the camera hash in the page.
45. **The site's palette can be shared in a link** (hfu, 2026-12-27). The page uses the ecu colour tables, also for the controls.
    Changing the palette draws one frame with the same files.

46. **The site's grid follows drawn tile addresses** (hfu, 2026-12-27). A tile can come from a coarser order or
    the file below a town. `map.drawnTiles()` copies only the addresses handed to the renderer, one list per file.
    The library keeps the frame's existing lists and makes no copies unless called. The site draws the grid only
    while it is shown. The lines on the stack come from the same addresses. `same.html` still shows cells at its reference scale.

47. **The front page gives the world and the places in mix one entrance** (hfu, 2026-12-27).
    The stack is the main map entry. One-town and world-only views also use the same catalog. The front page
    lists credits and reads no tiles. Old links with a scale hash open the stack at the same view.

48. **The stack opens without the catalog of mix.** It is the main entry, so a missing catalog or a renamed place leaves out towns,
    not the world, and the page says so. Links to towns use a scale that the town file has: on 2026-12-27 mix changed `tallinn-etak` to
    all of Estonia (orders 14 and 15 only), and 1:8,000 showed no town. `test/browser.mjs` opens each link.

49. **Elevation is a module, through a hatch** (hfu, 2026-12-31). ecu is a lightweight
    EqualTiles-native map library by modularisation: the core stays light, a page hands
    modules over, and a module of high quality is part of ecu. The hatch is one ground
    slot in the stack (areas, then modules once each with the land stencil standing, then
    water again, then lines and names), with `frame` and `draw` once each per frame,
    pending counted by the dial and waited for by settle, requests and bytes counted in
    the numbers, and attribution shown while the module shows. No registry, no plugin
    API: a module is an argument, as a style is a table (interfaces.md). The first module
    is relief (Red Relief Image Map, or hypsometric tint) over `dem.js` and `hpxd.js`
    (versions 1 to 4). It was proved on a site of its own first; the site keeps the data
    and the page, ecu keeps the library. Face 1 only for now. Real-GPU frame time is not
    measured yet. One slot for the whole stack changes stacked drawing with a module:
    ground no longer covers another file's lines (interfaces.md).

50. **A file asks for its module: autoload** (hfu, 2026-12-31). A bundle that is not a
    vector bundle names its kind; the page's table (`options.autoload`) says what loads
    for that kind, and the core dispatches by name. Dynamic, lazy, delayed evaluation:
    loading a module, or the data under it, never blocks the first picture, and the dial
    may spin before anything shows. The stub counts as pending, settle waits for the one
    swap, failure is one error and a plain map. No default table, no DEM-only map, no
    timeout in the core, one slot (`ground`). Proved first on a site of its own
    (shiribeshi): the first picture came 1,738 ms earlier than with a static import, and
    the relief chain loaded only after it. Contract: notes/interfaces.md.

51. **A lazy bundle may arrive late** (hfu, 2027-01-01). Autoload (50) still waited for
    every bundle's head and metadata in `open`, and the relief loader then opened the
    DEM bundle again, re-reading both. Now a page may declare `{ url, lazy: true }`:
    that bundle's head and metadata are read in the background, a placeholder stub
    counts as pending with the odometer turning, and the first picture waits only for
    the required bundles. Atomicity is relaxed only where the page declares it: a
    required bundle that cannot be drawn still opens nothing, a map with no required
    vector bundle is still refused at open, and a lazy bundle that turns out to be a
    vector bundle is refused with one error, not stacked late. The loader also gets
    the head bytes and etag the core already read; `demLazy` returns at once and reads
    its root directory and tiles in the background, so DEM loading blocks neither
    `open` nor the swap. Declared metadata/root lengths are capped (1 MiB / 64 MiB,
    real bundles ~1 KB / ~0.3 KB) before reading. Contract: notes/interfaces.md.

52. **A queued job takes the latest standing** (2027-01-01). A relief margin tile
    queued as prefetch and then panned into view kept its prefetch flag, so pending
    stayed 0, the pump never started, and the neighbour cell never loaded (iPhone
    report, Yotei 1:89,000: shown 4, wanted 5, pending 0, flat ground 61,921 px
    headless). A kept queued job now takes the latest wanted/prefetch standing;
    the reverse demotes it out of pending. Regression tests in
    test/relief-scheduler.test.js. Prefetch baking still waits for visible work;
    only the grid fetch runs ahead.

53. **One map, one body** (hfu, 2027-01-01). ecu is to draw other bodies in time,
    the Moon first. A bundle names its ellipsoid; ecu holds the name-to-numbers table
    in the core (a bundle carries the name only). Mixed bodies refuse at `open`, a lazy
    bundle of another body is one error and is dropped, and an unknown name is refused
    by name. The scale denominator does not change with the body. On Earth a DEM-only
    map is still refused and the ground slot keeps its land stencil; on another body
    a required DEM alone opens and the ground is the whole disc, because there is no
    land to stencil by. Tint stops are injected by the page; ecu holds no body's
    colours. Contract: notes/interfaces.md.

54. **Relief crosses face edges** (2027-01-01). The face 1 limit is gone:
    all 12 faces draw. Crossing an edge is a rotation in face coordinates,
    never a reflection. Parallel edges (equatorial to polar) copy, because
    the sample lattice continues physically. Rotated edges (polar to polar)
    and the corner block at a three-face vertex resample at the physical
    positions the shading model assumes, reckoned from the nearest
    centre-tile pixel with its Jacobian; a copy there invents slope (seam
    max 22 to 65 levels of 255 on a synthetic surface, resampled max 1,
    interior max 1 to 2). The corner block's source tiles are fetched by
    position, the pole included. A face the bundle does not hold is missing
    halo in the mask, not a crash. The polar diagonal Jacobians cover all
    polar faces. Interior tiles assemble byte for byte as before, and the
    core does not grow: relief is a module. Not yet checked on a real
    multi-face bundle; that check belongs with the first one (a national
    bundle, or a published Moon bundle).

55. **Touch gestures are a module, as a hypothesis** (hfu, 2027-01-01). Double-tap,
    tap-then-vertical-drag and two-finger tap live in `src/gestures.js`, a module a
    page chooses (modules.md rule 2); the core does not import it and the 45 KB does
    not grow. Loading is the page's policy (the README shows coarse-pointer dynamic
    import; unconditional is also fine). The state machine is the shiribeshi page
    layer, whose feel hfu confirmed on a phone; it intercepts only the second touch
    of a tap sequence in the capture phase, so pan, glide and pinch stay the core's,
    and it anchors through `map.view` / `map.go` with the map's body. This is not a
    settlement: build it as a module, verify in real use, then judge returning it to
    the core on evidence. What would flip it to the core: (a) capture interception
    breaks when core input changes, or needs a core hook to stay correct; (b) the
    load window is seen in use — a first double-tap missed before the module
    arrives, on pages that load it lazily; (c) the install contract (`view` / `go`
    / `body` meanings) constrains a core change we otherwise want; (d) every real
    page loads it unconditionally, so the split buys nothing; (e) core headroom
    after a diet holds it (about 1.2-1.5 KB gzip) without raising the cap. What
    keeps it a module: none of the above observed, and desktop-only pages still pay
    nothing. Judged when one of (a)-(d) is observed, or at the next core input
    change, whichever comes first.

56. **The horizon clamp takes the surface radius here; a lazy bundle's orders
    widen the scale range when its head arrives** (2027-01-02). The vertex
    shaders pull points past the horizon onto the horizon circle with
    `sqrt(1-c*c)`, `c = u_r / length(u_core)`. `u_r` was the semi-major axis,
    but at latitude 42.8 the surface is about 10 km nearer the centre, so at
    low camera heights `c > 1` and the root was NaN: every land triangle
    holding a vertex past the horizon fell, and with it the land stencil, so
    relief vanished on overzoom while the ground stayed. `u_r` is now
    `length(u_core) - cam.high`, the surface radius at the centre, in
    `globe.js` and `relief-draw.js`; `c < 1` then always. Ordinary scales are
    pixel-identical (the clamp does not fire there). With that fixed, the
    overzoom floor a page held (1:650 in shiribeshi) can go: the range is
    reckoned from the files' and modules' orders as they are known now, the
    stubs expose the orders their bundle names in its head (the module's own
    orders win, a failed bundle's are withdrawn), and a scale asked before
    the head arrived is held and restored once, if the view has not moved.
    Hatch 1 stands: the two properties are optional and read-only, and no new
    declaration is asked of a bundle or a page. The floor then is the ecu
    rule, DEM maxOrder + EXTRA (1:347 for maxOrder 13). Not yet checked: a
    real GPU or phone, and the disc edge in frame at coarse scales.

## Known limits

- A name that is wider than the 64 px margin can come in at the edge of the screen when its cell does, and push out a name of lower rank.
- On a device that needs more than 120 ms for a frame, every frame of a zoom is a rest, so names can come and go during it.
- Two files that both draw a place (17) can both name it, if the names do not touch.
- The browser picks the shapes of Han characters from the language of the page: set `lang` on it.
- Dashes start again at each cell edge.
- Where the browser gives no multisampling, edges are rougher.
- A building that reaches more than 64 px into the screen from a cell outside it is cut until that cell is near.
- A gap thinner than 1/16 of a cell may be missed (16). It shows the plain ground.
- The sample's order 11 has 5 cells, so its outline at coarse scales is a set of diamonds. This is the data.
