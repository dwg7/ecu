// Draws the outlines of the cells of a map on a second canvas over it. Part of the demos, not of ecu. CC0-1.0.
import { camera, cellAt, orderFor, outline, select, toScreen, touches } from "./ecu/view.js";

/** Call it on every "draw"; it does nothing when the view is the same. color(cell) gives a CSS colour, or null to leave the cell out. */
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
		g.strokeStyle = color(cell) ?? "transparent";
		g.beginPath();
		for (const P of outline(cell).slice(0, 8)) g.lineTo(...toScreen(cam, P));
		g.closePath(); g.stroke();
	}
}

// Use the addresses from the frame, including any coarser tiles or files kept while it loads.
export function tileGrid(map, button, over, town) {
	const colors = ["rgb(112,178,220)", "rgb(231,170,83)"];
	const names = ["World", town];
	function draw() {
		if (over.hidden) return;
		const { clientWidth: w, clientHeight: h } = map.canvas;
		const { scale, center: [lon, lat] } = map.view;
		const dpr = Math.min(devicePixelRatio || 1, 2), cam = camera({ scale, lon, lat }, w, h);
		const cells = [], labels = [];
		for (const [file, tiles] of map.drawnTiles().entries()) {
			const orders = new Set();
			for (const tile of tiles) {
				const cell = cellAt(tile.order, tile.face, tile.ix, tile.iy);
				if (!touches(cam, cell)) continue;
				cells.push({ ...cell, file });
				orders.add(tile.order);
			}
			if (orders.size) labels.push(`${names[file]} ${[...orders].sort((a, b) => a - b).join(", ")}`);
		}
		const label = labels.length ? `Grid · ${labels.join(" · ")}` : "Grid · loading";
		if (button.textContent !== label) button.textContent = label;
		paint(over, cam, dpr, cells, (cell) => colors[cell.file]);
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
