# Requests for mix

Notes only. ecu writes nothing to dwg7/mix. Each request has a reason and evidence.

1. **Publish bundles as MLT `.equat`.** ecu reads MLT only. Not checked yet what the published bundles hold:
   `data.source.coop` could not be reached from the work environment on 2026-12-26.
2. **An option for light bundles without the attributes ecu does not read.** ecu reads `plane`, `class`, `rank`, `level`,
   `state`, and later `name`. No measurement yet; stage 2 will add one.
3. **Keep road centre lines at the finest order.** In the Sapporo sample of hfu/equat, order 14 has 638 `RdCL` features and order
   13 has 8,174; road edges take their place. nightsky shows road edges only from zoom 17, so streets are missing just before that
   (DECISIONS.md, 7). Not checked yet in the bundles of mix.
