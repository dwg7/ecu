// The one style of ecu: ground, water, green, roads, rails, buildings, boundaries, names. CC0-1.0.
// Colours and widths are from nightsky, dwg7/mix styles/yozora-nightsky.json (commit c522b81, CC0-1.0).
// The other layers of nightsky are left out on purpose (documents/DECISIONS.md, 15).
//
// Zoom became scale. An order k cell is a 512 px tile at zoom k + 2 in the source style, so
// zoom 12, 16 and 20 are the scales 1:44,400, 1:2,780 and 1:173 at every latitude.

import { SIDE0 } from "./hpx.js";
import { CELL, PX } from "./view.js";

export const GROUND = [47, 58, 48], SKY = [12, 15, 20];
const zoom = (z) => SIDE0 / 2 ** (z - 2) / (PX * CELL);

const lerp = (x, stops) => {
	let i = 1;
	while (i < stops.length - 1 && x > stops[i][0]) i++;
	const [x0, y0] = stops[i - 1], [x1, y1] = stops[i];
	return y0 + (y1 - y0) * Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
};
/** "exponential 1.6" between zoom 12, 16 and 20, written for the scale */
const P = Math.log2(1.6);
const grow = (scale) => lerp((zoom(12) / scale) ** P, [[1, 0.35], [(zoom(12) / zoom(16)) ** P, 1], [(zoom(12) / zoom(20)) ** P, 8]]);
const byRank = (rank) => lerp(rank, [[0.1, 1], [0.5, 3], [0.9, 6], [1, 7]]);
const way = (times) => (rank, scale) => byRank(rank) * grow(scale) * times;
/** A road is one line while it is thin. From 3 to 5 px wide it opens into two edges (documents/DECISIONS.md, 31). */
const open = (w) => lerp(w, [[3, 0], [5, 1]]);
const edges = (rank, scale) => { const w = way(1)(rank, scale); return w + 1.6 * open(w); };
const inside = (rank, scale) => { const w = way(1)(rank, scale); return w * open(w); };
const px = (w) => () => w;

/** width 0 draws nothing; dash is in line widths; from is the coarsest scale that shows the line */
const line = (key, color, width, dash, from = Infinity) => ({ key, color, width, dash, from });

const LINE = "rgb(161,167,161)", ROAD_LINE = "rgb(122,130,123)", FAINT = "rgba(161,167,161,0.5)", DARK = "rgb(47,58,48)";
const level = (n) => [
	line("tunnel" + n, FAINT, way(1), [2, 2]),
	line("road" + n, ROAD_LINE, edges),
	line("road" + n, DARK, inside),
	line("subway" + n, FAINT, way(0.64), [3, 2]),
	line("rail" + n, LINE, way(0.64)),
	// The source style starts rail tracks at zoom 16 and road edges at 17. Here both start at 1:5,550, where the
	// order 14 cells begin: bvmap has them there in place of the centre lines (documents/DECISIONS.md, 7).
	...(n ? [] : [line("rail-track", LINE, px(1), null, zoom(15)), line("road-edge", "rgb(150,157,151)", px(1), null, zoom(15))]),
	{ key: "building" + n, color: "rgb(61,72,62)" },
];

/** Bottom to top: the planes of yozora, then level by level for roads, rails and buildings. No width: an area. */
export const STACK = [
	{ key: "land", color: DARK },
	{ key: "water", color: "rgb(30,40,43)" },
	{ key: "landcover", color: "rgb(54,67,55)" },
	line("river-centerline", "rgb(81,90,82)", px(1)),
	line("boundary", "rgb(203,208,203)", (rank) => lerp(rank, [[0.4, 0.8], [0.9, 2]])),
	...level(0), ...level(1), ...level(2),
];
/** Names, all in one size. Px. */
export const NAME = { size: 12, halo: 3, color: "rgb(234,237,234)", around: "rgb(38,48,39)" };
/** The coarsest scale for a name. Below rank 0.1 are house numbers. */
export const nameFrom = (rank) => rank < 0.1 ? zoom(17) : Infinity;
/** The areas that make a place fully covered */
export const BASE = ["land", "water", "landcover"];
/** The planes of yozora. A bundle with none of them is not yozora. */
export const PLANES = ["zone", "contour", "stream", "boundary", "transport", "building", "works", "zone-outline", "label"];

const ROAD = { tunnel: "tunnel", surface: "road", bridge: "road" }, RAIL = { tunnel: "subway", underground: "subway", surface: "rail", bridge: "rail" };
/** The STACK key of a yozora feature, or null when the style does not draw it. type: 0 point, 1 line, 2 area.
 *  level and state are optional in yozora. Number(): MLT gives 64 bit integers as BigInt. */
export function keyOf({ plane, class: c, state, level, name }, type) {
	const n = Math.min(2, Number(level ?? 0));
	if (plane === "label") return type === 0 && name ? "label" : null;
	if (type === 0 || n < 0) return null;
	if (plane === "zone") return type === 2 && BASE.includes(c) ? c : null;
	if (plane === "building") return type === 2 ? "building" + n : null;
	if (plane === "boundary") return "boundary";
	if (c === "road") return ROAD[state ?? "surface"]?.concat(n) ?? null;
	if (c === "rail") return RAIL[state ?? "surface"]?.concat(n) ?? null;
	return ["river-centerline", "rail-track", "road-edge"].includes(c) ? c : null;
}
