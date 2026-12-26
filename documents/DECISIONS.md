# Decisions

Newest last. Each one says what and why.

1. **Cells are 256 to 512 CSS px wide.** `order = floor(log2(side of order 0 / (scale × 0.00028 × 512))) + 1`. Only the
   scale goes in. All cells of one view have one order.
2. **The range of scales comes from the bundle.** Coarsest: its lowest order at 256 px. Finest: 4 orders below its highest
   order. The Sapporo sample goes from 1:44,411 to 1:174.
3. **Zoom became scale through the cell.** An order k tile of bvmap is a 512 px tile at zoom k + 2, so zoom 12, 16 and 20 are
   1:44,400, 1:2,780 and 1:173. This matches Web Mercator at 49° latitude. No latitude goes in.
4. **A cell is painted for the scale on the screen**, and again when the scale has changed and the hand rests for 120 ms.
   So lines keep their width in px. While the hand moves, the old picture is stretched. A cell is not square on the
   screen, so the pen is shaped to stay round there.
5. **Neighbours are drawn into each cell.** Buildings are stored whole in one tile and reach over its edge. ecu loads cells up
   to 64 px outside the screen for this. Lines are cut at the edge; their ends are made 1 px longer so no seam shows.
6. **WGS84 is used for GRS80 bundles too.** The difference is at most 0.1 mm.
7. **Road edges and rail tracks start at 1:5,550, not at zoom 17 and 16.** This is a change from nightsky. In the sample,
   order 14 has road edges in place of most centre lines (638 lines; order 13 has 8,174). With the source values the
   streets are gone from 1:5,550 to 1:1,390. **For hfu to confirm.**
8. **`yozora` is an option of `Ecu.open`.** The sample has bvmap layers and the table for them belongs to the demo, so the
   library needs one place to plug it in. Bundles from mix do not need it.
9. **`map.on("error")` exists** next to `"settle"`. Without it a page cannot know that a tile failed.
10. **The library does not touch the page's address.** The `#S25000/43.0687/141.3508` form is in `docs/hash.js`. A part that
    lives in another page should not change that page's URL.
11. **A plain JavaScript port of the equat reader**, not a bundle of it. No build, and no pmtiles package inside.
    One request per tile; requests next to each other are not joined.
12. **Where a bundle has no tile at an order, the finest parent is drawn.** Where it has none at all, the ground stays plain.
13. **Sharpness stops at 2 device px per CSS px**, as in the EqualTiles viewer. A phone with 3 looks a little soft.

## Known limits

- Dashes start again at each cell edge.
- Half-transparent lines (tunnels, subways) overlap for 1 px at a cell edge.
- A building that reaches more than 64 px into the screen from a cell outside it is cut until that cell is near.
- Buildings that cross the edge between two of the 12 HEALPix faces are cut there. The sample has no such edge.
- The sample's order 11 has 5 cells, so its outline at coarse scales is a set of diamonds. This is the data.
