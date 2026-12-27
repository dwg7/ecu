# Requests for mix

Notes only. Tile production is mix's (hfu, 2026-12-27); its next bakes are in mix, `documents/tile-production.md`. A prompt for mix made from this list was given to hfu on 2026-12-26. ecu writes nothing to dwg7/mix. Each request has a reason and evidence.
mix answered 1, 2, 4, 6 and 8 to 10 with `bvmap-sapporo-7`, `etak-tallinn-4`, `overture-tallinn-5` and `mtk-helsinki-5` (published 2026-12-26; what each one
has is in mix, `documents/runs/town-bundles-mlt.md`), and 5 with `osm-world-1`. The text below is as it was written, about the files before them.

1. **Publish the town bundles as MLT `.equat`.** ecu reads MLT only. Read on 2026-12-26: `bvmap-sapporo-6`, `etak-tallinn-3`,
   `mtk-helsinki-2`, `-3`, `-4` and `overture-tallinn-4` are all MVT (tile type 1). Only `bvmap-japan-1` is MLT.
2. **An option for light bundles without the attributes ecu does not read.** ecu reads `class`, `rank`, `level`, `state`, and
   `name`. **Keep `plane` too**, though it is only the name of
   the layer: the filters of nightsky ask for it, and without it the map page of mix draws nothing (tried on 2026-12-26 with the files
   in `docs/data/`). With it Sapporo and Tallinn look the same there as now, and the files grow by 1 to 2%. MLT alone does not make the files smaller; leaving attributes out does.
   Sum of the tiles in kB, gzip:

   | Bundle | MVT now | MLT, all attributes | MLT, light | light / now |
   |---|---|---|---|---|
   | `bvmap-sapporo-6` | 826 | 844 | 722 | 87% |
   | `etak-tallinn-3` | 1,039 | 1,030 | 563 | 54% |
   | `mtk-helsinki-2` | 505 | 521 | 305 | 60% |
   | `overture-tallinn-4` | 7,375 | 6,688 | 1,091 | 15% |
3. **Done: road centre lines at the finest order.** `bvmap-sapporo-6` has them at every order (2,160, 2,211 and 2,388 parts at orders 13,
   14 and 15; read on 2026-12-26). They are missing only in the Sapporo sample of hfu/equat (DECISIONS.md, 7).
4. **Put a land area under each town.** ecu skips the lower file only where land, water and landcover areas leave no gap. In the
   Sapporo sample 131 of 132 tiles do that. The tables for ETAK and MTK (`mappings/etak.csv`, `finland-mtk.csv`, commit `c522b81`)
   have no `zone/land` row, so in Tallinn and Helsinki the world map would be read and would show between the areas. Checked in
   the published bundles on 2026-12-26: `etak-tallinn-3` and `mtk-helsinki-2` have no land, and none of the 42 ETAK tiles covers
   its cell. `overture-tallinn-4` has land in every tile. In `bvmap-sapporo-6` 1 of 13 tiles of order 13 covers its cell, 15 of
   33 of order 14, 92 of 106 of order 15: the data stops inside the cells at the rim, so both files are read there. Whole cells
   at the rim would save those requests.
5. **The small-scale world map as one `.equat`**, yozora, MLT, authalic. hfu said on 2026-12-26 that mix will bake it.
   **Please put the sea in as `zone/water` areas.** Plain ground and `zone/land` have the same colour in nightsky, so without sea
   areas the coast cannot be seen. The base map that mix uses now (`equaltiles-osm-mlt`) has no sea areas at any order, and its land
   (`earth`) was not there at orders 10 and 12, so the sea must be made: the cell less the land. Seen on 2026-12-26 with the Tahiti fixture of hfu/equat, which has land areas but no sea.
6. **Write the attribution and the bounds into every bundle.** The first town bundles (`bvmap-sapporo-6`, `etak-tallinn-3`, `mtk-helsinki-2`,
   `overture-tallinn-4`) have an empty `attribution`, and their header says "the whole world" with the middle at 0, 0. ecu shows the
   attribution of the file and starts at its middle, so such a file would open in the sea without a credit. `mtk-helsinki-3` and
   `-4` have an attribution, but not the bounds.
7. **`bvmap-japan-1` works under a town in ecu**, with a table for its layers. A yozora version of it would need no table.
8. **Give names a `rank`.** Seen on 2026-12-26: in `bvmap-sapporo-6` none of the `label` features has one (`none` in `mappings/bvmap.csv`), so
   ecu cannot know that 札幌駅 matters more than a post office. The source has the kind of name in `vt_code`. `docs/bvmap.js` shows a small
   table that works: wards 1, stations 0.8, parts of town 0.5, the rest 0.3.
9. **More names for Tallinn.** `etak-tallinn-3` has 17 names (churches, monuments, trees), all on `symbol`; the other 119 points have
   none. No part of town has a name. The streets do, but on `transport/road`, not as points of `label`. `overture-tallinn-4` has thousands of places with ranks, but it is 7.4 MB, not 1.0.
10. **Numbers among the names.** `bvmap-sapporo-6` has `symbol-text` such as `22` (code 7201), which look like heights. On a map
    without symbols they read like road numbers. The plane `contour`, class `elevation-value`, seems the better place.
11. **List the world archive in `places.json`.** Give the catalog an entry for the authalic MLT `.equat` world map,
    with its name, URL and attribution. ecu can then replace its own world URL with the catalog entry.
