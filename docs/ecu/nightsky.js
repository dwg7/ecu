// The nightsky style for the yozora schema, as plain functions. CC0-1.0.
// Rewritten from dwg7/mix styles/yozora-nightsky.json (commit c522b81, CC0-1.0). Lines and areas only.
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
const way = (times, plus = 0) => (rank, scale) => byRank(rank) * grow(scale) * times + plus;
const px = (w) => () => w;

const fill = (key, color) => ({ key, color });
/** dash is in line widths; from is the coarsest scale that shows the line */
const line = (key, color, width, dash, from = Infinity) => ({ key, color, width, dash, from });

// The source style starts road edges at zoom 17 and rail tracks at 16. Here both start at 1:5,550, where the
// order 14 cells begin: bvmap has edges and tracks there in place of the centre lines (documents/DECISIONS.md, 7).
const LINE = "rgb(161,167,161)", FAINT = "rgba(161,167,161,0.5)", DARK = "rgb(47,58,48)";
const level = (n) => [
	line("tunnel" + n, FAINT, way(1), [2, 2]),
	line("road" + n, LINE, way(1, 1.6)),
	line("road" + n, DARK, way(1)),
	line("subway" + n, FAINT, way(0.64), [3, 2]),
	line("rail" + n, LINE, way(0.64)),
];
const building = (n) => fill("building" + n, "rgb(61,72,62)");

/** Bottom to top: the planes of yozora, then level by level for roads, rails and buildings */
export const STACK = [
	fill("land", DARK),
	fill("water", "rgb(30,40,43)"),
	fill("landcover", "rgb(54,67,55)"),
	fill("settlement", "rgb(56,63,58)"),
	line("landform-line", "rgb(116,124,117)", px(0.8)),
	line("contour", "rgb(110,118,110)", px(0.7)),
	line("depth-contour", "rgb(110,118,110)", px(0.7)),
	line("river-centerline", "rgb(81,90,82)", px(1)),
	line("waterline", "rgb(169,175,170)", px(1)),
	line("water-line-annotation", "rgb(169,175,170)", px(0.8)),
	line("coastline", LINE, px(1)),
	line("boundary", "rgb(203,208,203)", (rank) => lerp(rank, [[0.4, 0.8], [0.9, 2]])),
	...level(0),
	line("rail-track", LINE, px(1), null, zoom(15)),
	line("ferry", "rgb(169,175,170)", way(0.5), [4, 3]),
	line("road-edge", "rgb(150,157,151)", px(1), null, zoom(15)),
	line("road-component", "rgb(150,157,151)", px(0.8), null, zoom(17)),
	building(0),
	...level(1), building(1),
	...level(2), building(2),
	fill("structure-area", "rgb(116,124,116)"),
	line("structure-line", "rgb(116,124,116)", px(1.5)),
	line("power-line", "rgb(150,157,151)", px(0.6), [4, 3]),
	line("zone-outline", "rgb(117,125,118)", px(0.8)),
];

const PLAIN = {
	contour: ["landform-line", "contour", "depth-contour"],
	stream: ["river-centerline", "waterline", "water-line-annotation", "coastline"],
	transport: ["rail-track", "ferry", "road-edge", "road-component"],
	works: ["power-line"],
};
/** The STACK key of a yozora feature, or null when the style does not draw it. type: 0 point, 1 line, 2 area. */
export function keyOf(p, type) {
	const { plane, class: c, state } = p, n = Math.min(2, p.level ?? 0);
	if (type === 0 || n < 0) return null;
	switch (plane) {
		case "zone": return type === 2 && ["land", "water", "landcover", "settlement"].includes(c) ? c : null;
		case "building": return type === 2 ? "building" + n : null;
		case "boundary": case "zone-outline": return plane;
	}
	if (c === "road") return { tunnel: "tunnel", surface: "road", bridge: "road" }[state]?.concat(n) ?? null;
	if (c === "rail") return { tunnel: "subway", underground: "subway", surface: "rail", bridge: "rail" }[state]?.concat(n) ?? null;
	if (plane === "works" && c === "structure") return type === 2 ? "structure-area" : "structure-line";
	return PLAIN[plane]?.includes(c) ? c : null;
}
