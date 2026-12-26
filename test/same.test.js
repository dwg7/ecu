import test from "node:test";
import assert from "node:assert/strict";
import { camera, orderFor, select } from "../src/view.js";

const LONS = 24, SCALES = 24, OCTAVES = 3;
/** Mean, least and most cells on a screen at one latitude, over longitudes and scales that do not repeat */
function cellsAt(lat, [w, h]) {
	let sum = 0, min = Infinity, max = 0;
	for (let i = 0; i < LONS; i++) for (let j = 0; j < SCALES; j++) {
		// 0.618…: the longitudes and the scales take new values each time, and fill their ranges evenly
		const lon = -180 + 360 * ((i + ((j * 0.618034) % 1)) / LONS), scale = 3000 * 2 ** (OCTAVES * (j + ((i * 0.618034) % 1)) / SCALES);
		const n = select(camera({ scale, lon, lat }, w, h), orderFor(scale)).filter((c) => c.on).length;
		sum += n; min = Math.min(min, n); max = Math.max(max, n);
	}
	return { mean: sum / (LONS * SCALES), min, max };
}
const LATS = Array.from({ length: 17 }, (_, i) => i * 5), SCREENS = { phone: [390, 664], desktop: [1440, 900] };

for (const [name, size] of Object.entries(SCREENS)) test(`the same number of cells at every latitude, ${name}`, (t) => {
	const all = LATS.map((lat) => cellsAt(lat, size)), means = all.map((c) => c.mean), ratio = Math.max(...means) / Math.min(...means);
	t.diagnostic(`most / least of the means: ${ratio.toFixed(3)}`);
	all.forEach((c, i) => t.diagnostic(`${LATS[i]}°: ${c.mean.toFixed(1)} (${c.min} to ${c.max})`));
	assert.ok(ratio <= 1.1, `${ratio}: ${means.map((m) => m.toFixed(1))}`);
});
