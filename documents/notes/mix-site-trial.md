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

These rows are from before mix changed `tallinn-etak` to all of Estonia, with a start view in Tartu
(`etak-estonia-1`, 2026-12-27 19:08 JST). That view now takes 22 requests and 92,586 bytes, headers included.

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
| tallinn-etak | 14 (15 with `etak-estonia-1`) |
| tallinn-overture | 15 |
| sapporo-bvmap | 14 |
| helsinki-mtk | 15 |

The world archive headers were read at open. The world supplied
no visible cells at these four start views. World coverage at
other views is labelled separately when drawn.

[Four places with the grid in both palettes](../img/mix-site-grid.jpg).

## Front page and later work

The stack is the main entry. The world-only map and individual
source views are also linked. The front page reads the place
catalog once and opens no tile archives. A scale hash on the
old home address opens the stack at that view. In Chromium, the old
`#S10000/59.4370/24.7454` link opened the four-file stack at
1:10,000, preserving its centre and the selected palette.

[Front page in both palettes](../img/mix-site-front.jpg).

The planned coverage sequence after the France study is countrywide
Estonia, then Greater Helsinki. mix bakes and publishes the new
archives. ecu checks their drawing with the shared catalog.

**Pending:** A quieter world layer would help distinguish the town
from the base. A CSS filter on the current canvas changes both at once.
Separate canvases would lose the current shared loading and occlusion.
Revisit if the site can supply a small per-file colour change through
the existing renderer interface with the same draws and tile reads.

**Comparison view:** Keep the same renderer, palette, drawing order,
and widths across ecu map views. Use one ecu view when both sources
can be read and shown together. The current mix comparison uses
MapLibre, which shares the named palettes but differs in widths,
labels, and drawing order. A future comparison should demonstrate
which visual differences come from the data.
For a rendering report, use the same archive, cell order, centre, and scale
in each view. First compare the decoded geometry and yozora attributes at
the reported cell. Matching tiles with different pictures point to the
viewer. A mismatch already in the tiles points back to mapping or baking.
