# Requests for mix

Notes only. ecu writes nothing to dwg7/mix. Each request has a reason and evidence.

1. **Publish bundles as MLT `.equat`.** ecu reads MLT only. Not checked yet what the published bundles hold:
   `data.source.coop` could not be reached from the work environment on 2026-12-26.
2. **An option for light bundles without the attributes ecu does not read.** ecu reads `plane`, `class`, `rank`, `level`,
   `state`, and later `name`. No measurement yet; stage 2 will add one.
3. **Keep road centre lines at the finest order.** In the Sapporo sample of hfu/equat, order 14 has 638 `RdCL` features and order
   13 has 8,174; road edges take their place. nightsky shows road edges only from zoom 17, so streets are missing just before that
   (DECISIONS.md, 7). Not checked yet in the bundles of mix.
4. **Put a land area under each town.** ecu skips the lower file only where land, water and landcover areas leave no gap. In the
   Sapporo sample 131 of 132 tiles do that. The tables for ETAK and MTK (`mappings/etak.csv`, `finland-mtk.csv`, commit `c522b81`)
   have no `zone/land` row, so in Tallinn and Helsinki the world map would be read and would show between the areas. Not checked
   in the published bundles.
5. **The small-scale world map as one `.equat`**, yozora, MLT, authalic. hfu said on 2026-12-26 that mix will bake it.
   **Please put the sea in as `zone/water` areas.** Plain ground and `zone/land` have the same colour in nightsky, so without sea
   areas the coast cannot be seen. Seen on 2026-12-26 with the Tahiti fixture of hfu/equat, which has land areas but no sea.
