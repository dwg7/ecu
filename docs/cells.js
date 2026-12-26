// Draws the outlines of the cells of a map on a second canvas over it. Part of the demos, not of ecu. CC0-1.0.
import { camera, orderFor, outline, select, toScreen } from "./ecu/view.js";

/** Call it on every "draw"; it does nothing when the view is the same. color(cell) gives a CSS colour, or null to leave the cell out. */
export function drawCells(map, over, color) {
	const { clientWidth: w, clientHeight: h } = map.canvas, dpr = Math.min(devicePixelRatio || 1, 2), { scale, center: [lon, lat] } = map.view, state = [w, h, dpr, scale, lon, lat].join();
	if (over.state === state) return;
	over.state = state;
	over.width = Math.round(w * dpr); over.height = Math.round(h * dpr);
	const g = over.getContext("2d"), cam = camera({ scale, lon, lat }, w, h);
	g.scale(dpr, dpr);
	for (const cell of select(cam, orderFor(scale))) {
		g.strokeStyle = color(cell) ?? "transparent";
		g.beginPath();
		for (const P of outline(cell).slice(0, 8)) g.lineTo(...toScreen(cam, P));
		g.closePath(); g.stroke();
	}
}
