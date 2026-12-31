// Draws the outlines of the cells of a map on a second canvas over it. Part of the demos, not of ecu. CC0-1.0.
import { F, ecef, faceToLonLat } from "./ecu/hpx.js";
import { camera, cellAt, orderFor, select, toScreen, touches } from "./ecu/view.js";

/** Call it on every "draw"; it does nothing when the view is the same. color(cell) gives a CSS colour. */
export function drawCells(map, over, color) {
	const { clientWidth: w, clientHeight: h } = map.canvas, dpr = Math.min(devicePixelRatio || 1, 2), { scale, center: [lon, lat] } = map.view, state = [w, h, dpr, scale, lon, lat].join();
	if (over.state === state) return;
	over.state = state;
	const cam = camera({ scale, lon, lat }, w, h);
	paint(over, cam, dpr, select(cam, orderFor(scale)), color);
}

function paint(over, cam, dpr, cells, color) {
	over.width = Math.round(cam.w * dpr); over.height = Math.round(cam.h * dpr);
	const g = over.getContext("2d");
	g.scale(dpr, dpr);
	for (const cell of cells) {
		g.strokeStyle = color(cell);
		g.beginPath();
		let pen = false;
		for (const P of edge(cell)) {
			const front = P[0] * (cam.C[0] - P[0]) + P[1] * (cam.C[1] - P[1]) + P[2] * (cam.C[2] - P[2]) / (1 - F) ** 2 > 0;
			if (front) g[pen ? "lineTo" : "moveTo"](...toScreen(cam, P));
			pen = front;   // the line stops at the horizon
		}
		g.stroke();
	}
}

/** The closed edge of a cell, ECEF. A large cell bends with the globe, so its sides have more points. */
function edge({ order, face, ix, iy }) {
	const n = Math.max(2, 32 >> order), s = 2 ** order, points = [];
	for (const [x, y, dx, dy] of [[0, 0, 1, 0], [1, 0, 0, 1], [1, 1, -1, 0], [0, 1, 0, -1]])
		for (let i = 0; i < n; i++) points.push(ecef(...faceToLonLat(face, (ix + x + dx * i / n) / s, (iy + y + dy * i / n) / s)));
	points.push(points[0]);
	return points;
}

/** The outlines of the tiles in the last frame, with any coarser ones kept while it loads.
 *  colors: one for each file, bottom first; null leaves a file out. Returns the orders on the screen, a Set for each file. */
export function drawTiles(map, over, colors) {
	const { clientWidth: w, clientHeight: h } = map.canvas, { scale, center: [lon, lat] } = map.view;
	const cam = camera({ scale, lon, lat }, w, h), cells = [];
	const orders = map.drawnTiles().map((tiles, file) => new Set(colors[file] ? tiles.flatMap((t) => {
		const cell = cellAt(t.order, t.face, t.ix, t.iy);
		if (!touches(cam, cell)) return [];
		cells.push({ ...cell, file });
		return t.order;
	}) : []));
	paint(over, cam, Math.min(devicePixelRatio || 1, 2), cells, (c) => colors[c.file]);
	return orders;
}

export function tileGrid(map, button, over, town) {
	const names = ["World", town];
	function draw() {
		if (over.hidden) return;
		const labels = drawTiles(map, over, ["rgb(112,178,220)", "rgb(231,170,83)"])
			.flatMap((orders, file) => (orders.size ? `${names[file]} ${[...orders].sort((a, b) => a - b).join(", ")}` : []));
		const label = labels.length ? `Grid · ${labels.join(" · ")}` : "Grid · loading";
		if (button.textContent !== label) button.textContent = label;
	}
	map.on("draw", draw);
	return (show) => {
		over.hidden = !show;
		button.setAttribute("aria-pressed", String(show));
		if (show) draw();
		else button.textContent = "Grid";
		const next = new URL(location.href);
		if (show) next.searchParams.set("grid", "1");
		else next.searchParams.delete("grid");
		history.replaceState(null, "", next);
	};
}
