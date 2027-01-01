import { Ecu } from "./ecu/ecu.js";
import { nightsky } from "./ecu/nightsky.js";
import { PX } from "./ecu/view.js";
import { places, world } from "./catalog.js";
import { fromHash, toHash } from "./hash.js";
import { pagePalette } from "./page-palette.js";

const address = new URL(location.href);
const canvas = document.getElementById("map"), select = document.getElementById("place");
const colors = document.getElementById("colors"), error = document.getElementById("error");
let map;

async function color(light) {
	const style = light ? (await import("./ecu/starlight.js")).starlight : nightsky;
	document.body.classList.toggle("light", light);
	pagePalette(style);
	document.getElementById("home").href = light ? "./?style=starlight" : "./";
	colors.textContent = light ? "starlight" : "nightsky";
	colors.setAttribute("aria-label", light ? "Switch to nightsky" : "Switch to starlight");
	if (map) map.style = style;
	return style;
}

try {
	const id = address.searchParams.get("place");
	const style = await color(address.searchParams.get("style") === "starlight");
	const catalog = await places().catch((e) => {
		if (id) throw e;
		error.textContent = "The mix place list is unavailable.";
		return [];
	});
	for (const place of catalog) select.add(new Option(place.name, place.id));
	const place = id ? catalog.find((p) => p.id === id) : null;
	if (id && !place) throw new Error(`No place named ${id} in the mix catalog.`);
	const start = place ? {
		center: place.center,
		scale: 40075016.686 * Math.cos(place.center[1] * Math.PI / 180) / (512 * 2 ** place.zoom * PX),
	} : world;

	select.value = id ?? "";
	select.onchange = () => {
		const next = new URL(location.href);
		if (select.value) next.searchParams.set("place", select.value);
		else next.searchParams.delete("place");
		next.hash = "";
		location.assign(next);
	};
	const name = place?.name ?? world.name;
	document.title = `${name} · ecu`;
	canvas.setAttribute("aria-label", name);
	map = await Ecu.open(canvas, place ? [world.bundle, place.bundle] : [world.bundle],
		{ center: start.center, scale: start.scale, ...fromHash(address.hash), style });
	map.on("settle", () => history.replaceState(null, "", toHash(map.view)));
	// Touch gestures are a module this page chooses (DECISIONS 55):
	// loaded only where a coarse pointer exists, never awaited.
	if (matchMedia("(any-pointer: coarse)").matches)
		import("./ecu/gestures.js").then((m) => m.installGestures(canvas, map));
	map.on("error", (e) => console.warn(e.message));
	addEventListener("hashchange", () => {
		const view = fromHash(location.hash);
		if (view) map.go(view);
	});
	colors.onclick = async () => {
		const light = !document.body.classList.contains("light");
		await color(light);
		const next = new URL(location.href);
		next.searchParams.set("style", light ? "starlight" : "nightsky");
		history.replaceState(null, "", next);
	};
	const grid = document.getElementById("grid");
	let toggle;
	grid.onclick = async () => {
		toggle ??= (await import("./cells.js")).tileGrid(map, grid, document.getElementById("tile-grid"), name);
		toggle(grid.getAttribute("aria-pressed") !== "true");
	};
	if (address.searchParams.get("grid") === "1") await grid.onclick();
	window.map = map;
} catch (e) {
	error.textContent = e.message;
}
