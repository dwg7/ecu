# ecu site trial for mix

The map uses the four place IDs and the start views from the live mix
catalog. The world view opens one archive. A place opens the world
and one town. Both Tallinn sources were checked on their own.

## Map page

Chromium, 1,000 × 700 CSS px, at the catalog centre and MapLibre zoom 16.
The request and byte totals include archive headers. They are the same
in both palettes. Switching the palette added no tile requests.

| Place | ecu scale | Requests | Bytes | Difference from mix in width / height |
| --- | ---: | ---: | ---: | ---: |
| tallinn-etak | 1:2,169 | 12 | 157,497 | -0.25% / -0.07% |
| tallinn-overture | 1:2,169 | 20 | 161,922 | -0.25% / -0.07% |
| sapporo-bvmap | 1:3,116 | 13 | 123,799 | -0.15% / +0.20% |
| helsinki-mtk | 1:2,122 | 19 | 63,152 | -0.25% / -0.09% |

Compare width and height at the screen midlines using the two maps'
inverse projections. The small difference comes from using one
Mercator reference scale on a curved ellipsoid. ecu is north-up and
looks straight down. It does not reproduce MapLibre tilt or bearing.
Names come from points; there is no text along a road. The ecu drawing
list and road widths are its own. A similar extent does not make the
two drawings identical.

[Both palettes in all four town views](../img/mix-site-palettes.jpg).

## Grid

All 16 combinations of four places, two palettes and grid off/on used
the same request and byte totals as the table above. These are the
orders of the visible tiles at the catalog start view:

| Place | Town order drawn |
| --- | ---: |
| tallinn-etak | 14 |
| tallinn-overture | 15 |
| sapporo-bvmap | 14 |
| helsinki-mtk | 15 |

The world archive headers were read at open. The world supplied
no visible cells at these four start views. World coverage at
other views is labelled separately when drawn.

[Four places with the grid in both palettes](../img/mix-site-grid.jpg).
