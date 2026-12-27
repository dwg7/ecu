# How the modules of ecu come together

2026-12-27, asked by hfu: static build, loading in the browser, or a mix? Which fits ecu best?

**A mix, with no build of our own.** The source is what a browser runs.

1. **What every map needs** is joined with `import … from`. The limit of 45 KB counts these files, and only these.
2. **What a page chooses** (a style, a renderer) the page imports and hands over: `{ style: starlight }`.
3. **What a file needs** (now: FastPFOR; later perhaps images, elevation) ecu reads by itself with `import("./name.js")`, when it meets such a file.
   The name is always written out, never put together from parts, so that a bundler can find it.
4. A page names the modules of 1 in `<link rel="modulepreload">`. `npm run docs` writes these lines for our pages.

There is no registry and no plugin API. A site that has a bundler needs no setting: Vite 8.4.6 made one file and a separate one for FastPFOR out of `src/` as it is.

## Measured

`docs/index.html` with the Sapporo sample at 1:10,000, 390 × 700, Chromium, HTTP/2 on this machine, with 150 ms of delay and 1.6 Mbit/s set in the browser. Middle of 5 runs, ms from the start.
Rows 1 to 4 have the same source; row 1 is before FastPFOR was split off.

| | JS files | JS, kB | all code there | picture complete |
|---|---|---|---|---|
| 1. Modules, decoder in one piece | 14 | 46.1 | 868 | 3,507 |
| 2. Modules, FastPFOR split off | 14 | 40.7 | 839 | 3,482 |
| 3. As 2, and `ecu.js` imports the decoder itself | 14 | 40.7 | 786 | 3,411 |
| **4. As 2, and `modulepreload`** | 14 | 40.7 | 584 | 3,224 |
| 5. One file, minified with esbuild | 3 | 28.9 | 486 | 3,125 |

The size was the smaller part of the wait. The larger one was the chain: the page asks for `ecu.js`, which asks for `cell.js`, which asks for the decoder.
Naming the files ends the chain. A bundle wins 0.1 s more, because it is smaller (no comments, short names) and has fewer files. For that ecu would need a build, a second form of
each file, and a check that both are the same. A site that wants the 0.1 s can bundle.

Not measured: a real phone network, a CDN, Safari, Firefox.

## Others

- **Mapbox GL JS** loads its core always, and the parts for terrain, 3D and detail when the style needs them ([article](https://www.mapbox.com/blog/mapbox-gl-js-reduces-bundle-size-by-up-to-27-with-modular-rendering)): rule 3. It says that a core-only map reads 27% less.
- **Leaflet 2** is published as an ES module; the global `L` is gone from its core ([article](https://leafletjs.com/2025/05/18/leaflet-2.0.0-alpha.html)): rule 1.
- **Rolldown** (the bundler in Vite) says that files without a bundle are fine for small applications; the cost comes with deep chains and many files ([article](https://rolldown.rs/in-depth/why-bundlers)). ecu has 12.
- Philip Walton: no clear difference below about 100 modules, and `modulepreload` is the way to name them ([article](https://philipwalton.com/articles/using-native-javascript-modules-in-production-today/)).

## FastPFOR

MLT can pack integers in many ways. FastPFOR is the largest to decode. dwg7/mix does not use it: 0 of the 1,113 tiles of its four public files, 0 of 2,626 tiles made with the program
and settings of the next world map, and it is switched off there (mix, 2026-12-27). That map will use MORTON, DELTA, RLE and vertex dictionaries, so **those stay in the part that is always read**.

The decoder is synchronous. When it meets FastPFOR it stops, ecu reads `vendor/mlt-fastpfor.js` (6.0 KB), and decodes that tile again from the start. It happens once for each page.
`tools/mlt.js` makes both files from the package and changes one function of it; it stops when a new version has that function in another form.

Checked against the decoder in one piece: the same result for 770 tiles of [maplibre-tile-spec](https://github.com/maplibre/maplibre-tile-spec) (fcbe16c: `test/expected/0x01`, and `test/synthetic` without `0x02`).
