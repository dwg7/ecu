import { places } from "./catalog.js";
import { nightsky } from "./ecu/nightsky.js";
import { starlight } from "./ecu/starlight.js";
import { pagePalette } from "./page-palette.js";

const colors = document.getElementById("colors");
const world = document.getElementById("world"), stack = document.getElementById("stack");
const list = document.getElementById("places");
let light = document.documentElement.classList.contains("light");

function setLinks() {
	const style = light ? "starlight" : "nightsky";
	pagePalette(light ? starlight : nightsky);
	colors.textContent = style;
	colors.setAttribute("aria-label", light ? "Switch to nightsky" : "Switch to starlight");
	for (const link of [stack, world, ...list.querySelectorAll("a")]) {
		const url = new URL(link.href);
		url.searchParams.set("style", style);
		link.href = url;
	}
}

colors.onclick = () => {
	light = document.documentElement.classList.toggle("light");
	const next = new URL(location.href);
	next.searchParams.set("style", light ? "starlight" : "nightsky");
	history.replaceState(null, "", next);
	setLinks();
};
setLinks();

try {
	for (const place of await places()) {
		const item = list.appendChild(document.createElement("li"));
		const link = item.appendChild(document.createElement("a"));
		link.href = "map.html?" + new URLSearchParams({ place: place.id });
		link.textContent = place.name;
		const credit = item.appendChild(document.createElement("div"));
		credit.className = "credit";
		credit.textContent = place.attribution;
	}
	setLinks();
} catch {
	document.getElementById("error").textContent = "The mix place list is unavailable.";
}
