// Derived from the vector part of EqualTiles site/viewer/sources.js (commit 0d4c923).
// Copyright (c) 2026 Kenji Yoshida. MIT License, see LICENSES/equaltiles-MIT.txt
// Changes for ecu: the yozora schema and nightsky style, widths in screen px, features of the neighbour cells.
//
// MLT bytes -> features sorted by style, and the painter that draws them on one cell's canvas.

import { decodeTile } from "./vendor/mlt.js";
import { BASE, STACK, keyOf } from "./nightsky.js";

const AREA = new Set(STACK.filter((s) => !s.width).map((s) => s.key));

/** MLT bytes -> { style key: Map(rank -> [{ box, parts, name }]) }. Coordinates are 0..1 over the tile, y to the north-west.
 *  `yozora(layer, props, type)` may turn other data into yozora properties (null drops the feature). */
export function decode(bytes, yozora) {
	const out = {};
	for (const table of decodeTile(bytes, undefined, true, true)) {
		const s = 1 / (table.extent || 4096);
		for (const f of table.getFeatures()) {
			const type = f.geometry.type % 3;   // 0 point, 1 line, 2 area (3..5 are the multi types)
			const p = yozora ? yozora(table.name, f.properties, type) : { plane: table.name, ...f.properties };
			const key = p && keyOf(p, type);
			if (!key) continue;
			const box = [Infinity, Infinity, -Infinity, -Infinity], parts = [];
			for (const ring of f.geometry.coordinates) {
				const a = new Float32Array(ring.length * 2);
				ring.forEach((c, i) => {
					const x = (a[2 * i] = c.x * s), y = (a[2 * i + 1] = c.y * s);
					box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
				});
				if (type === 2 && !AREA.has(key)) parts.push(...border(a)); else parts.push(a);
			}
			const rank = Math.round(Number(p.rank ?? 0.3) * 100) / 100, ranks = (out[key] ??= new Map());
			if (!ranks.has(rank)) ranks.set(rank, []);
			ranks.get(rank).push({ box, parts, name: p.name });
		}
	}
	return out;
}

/** The outline of an area as lines, without the parts that only follow the cut at the tile's edge */
function border(a) {
	const out = [], n = a.length / 2;
	let run = [];
	const flush = () => { if (run.length > 2) out.push(Float32Array.from(run)); run = []; };
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n, x = a[2 * i], y = a[2 * i + 1], u = a[2 * j], v = a[2 * j + 1];
		if ((x === u && (x === 0 || x === 1)) || (y === v && (y === 0 || y === 1))) { flush(); continue; }
		if (!run.length) run.push(x, y);
		run.push(u, v);
	}
	flush();
	return out;
}

/** Is the cell inside the areas of the ground on this tile, with no gap? Looks at 16 × 16 points. */
export function covers(tile, cell) {
	const S = 16, n = 2 ** (cell.order - tile.order), x0 = cell.ix / n - tile.ix, y0 = cell.iy / n - tile.iy, hit = new Uint8Array(S * S);
	for (const key of BASE) for (const f of [...(tile.features[key]?.values() ?? [])].flat()) for (let r = 0; r < S; r++) {
		const y = y0 + (r + 0.5) / S / n, xs = [];
		if (y < f.box[1] || y > f.box[3] || f.box[2] < x0 || f.box[0] > x0 + 1 / n) continue;
		for (const a of f.parts) for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
			if ((a[i + 1] > y) !== (a[j + 1] > y)) xs.push(a[i] + (a[j] - a[i]) * (y - a[i + 1]) / (a[j + 1] - a[i + 1]));
		}
		for (let q = 0; q < S; q++) { const x = x0 + (q + 0.5) / S / n; if (xs.filter((v) => v < x).length % 2) hit[r * S + q] = 1; }
	}
	return hit.every(Boolean);
}

/** Paint one cell. g: 2D context of an N × N canvas. row 0 is y = 0.
 *  stacks: one list of tiles [{ order, ix, iy, features }] per bundle, bottom first: the cell's own tile and its neighbours.
 *  pen: [a, b, c, d], the matrix from screen px to canvas px. It keeps a round pen round on the screen,
 *  because a HEALPix cell is not a square there. */
export function paint(g, N, cell, stacks, pen, scale, ground) {
	g.setTransform(1, 0, 0, 1, 0, 0);
	g.fillStyle = ground; g.fillRect(0, 0, N, N);
	g.lineJoin = "round"; g.lineCap = "butt";
	const over = Math.hypot(pen[0], pen[1]), far = 32 * Math.max(over, Math.hypot(pen[2], pen[3]));
	for (const tiles of stacks) one(g, N, cell, tiles, pen, scale, over, far);
}
function one(g, N, cell, tiles, pen, scale, over, far) {
	const from = tiles.map((t) => { const n = 2 ** (cell.order - t.order); return { t, s: n * N, x: (t.ix * n - cell.ix) * N, y: (t.iy * n - cell.iy) * N }; });
	const near = (m, f) => f.box[0] * m.s + m.x < N + far && f.box[2] * m.s + m.x > -far && f.box[1] * m.s + m.y < N + far && f.box[3] * m.s + m.y > -far;

	for (const st of STACK) {
		if (st.from < scale) continue;
		const ranks = new Set(from.flatMap((m) => [...(m.t.features[st.key]?.keys() ?? [])]));
		for (const rank of [...ranks].sort((a, b) => a - b)) {
			const width = st.width?.(rank, scale);
			if (width === 0) continue;
			if (width) g.beginPath();
			for (const m of from) for (const f of m.t.features[st.key]?.get(rank) ?? []) {
				if (!near(m, f)) continue;
				if (st.width) { for (const a of f.parts) trace(g, a, m, over); continue; }
				g.beginPath();
				for (const a of f.parts) { trace(g, a, m, 0); g.closePath(); }
				g.fillStyle = st.color; g.fill("evenodd");
			}
			if (!st.width) continue;
			// the path is in canvas px already; this transform shapes only the pen
			g.setTransform(...pen, 0, 0);
			g.strokeStyle = st.color; g.lineWidth = width;
			g.setLineDash(st.dash ? st.dash.map((d) => d * g.lineWidth) : []);
			g.stroke();
			g.setTransform(1, 0, 0, 1, 0, 0);
		}
	}
}

/** Add a line. An end that lies on the tile's edge was cut there: make it `over` px longer, so the two halves overlap. */
function trace(g, a, m, over) {
	const n = a.length;
	const end = (i, j) => {
		let x = a[i] * m.s + m.x, y = a[i + 1] * m.s + m.y;
		if (over && (a[i] === 0 || a[i] === 1 || a[i + 1] === 0 || a[i + 1] === 1)) {
			const dx = (a[i] - a[j]) * m.s, dy = (a[i + 1] - a[j + 1]) * m.s, l = Math.hypot(dx, dy) || 1;
			x += dx / l * over; y += dy / l * over;
		}
		return [x, y];
	};
	if (n < 4) return;
	g.moveTo(...end(0, 2));
	for (let i = 2; i < n - 2; i += 2) g.lineTo(a[i] * m.s + m.x, a[i + 1] * m.s + m.y);
	g.lineTo(...end(n - 2, n - 4));
}
