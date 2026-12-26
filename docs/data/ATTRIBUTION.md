# Data in this folder

`sapporo.equat` is `fixtures/sapporo/sapporo-station.equat` of [hfu/equat](https://github.com/hfu/equat)
(commit `d6a4d40`), byte for byte. It was made by `equat bake` from bvmap-koicha (dwg7), which is processed
from the vector tiles of the Geospatial Information Authority of Japan.

Credit: 国土地理院最適化ベクトルタイルを加工した bvmap-koicha(dwg7)

Check the terms of the source tiles before you use the data again. The CC0 of this repository does not cover it.

`bvmap-sapporo-6.equat` and `etak-tallinn-3.equat` are the files of the same names that dwg7/mix publishes at
`https://data.source.coop/smartmaps/foil4gr1/mix/` (read on 2026-12-26), turned from MVT into MLT with `tools/to-mlt.js`. The cells
and coordinates are the same. Attributes that ecu does not read were left out.

- Sapporo: Geospatial Information Authority of Japan, optimal vector tiles (bvmap), transcoded to yozora by mix
- Tallinn: Map data: Republic of Estonia Land and Spatial Development Board (ETAK, 2026-12-18), transcoded to yozora by mix

The terms of these sources hold for the files; the CC0 of this repository does not.
