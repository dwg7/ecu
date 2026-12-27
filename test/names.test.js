import test from "node:test";
import assert from "node:assert/strict";
import { choose, namesIn } from "../src/names.js";
import { faceToLonLat, ecefToLonLat } from "../src/hpx.js";

const name = (text, rank, x, y = 0) => ({ text, rank, x, y, w: 40 }), texts = (list, before = []) => choose(list, new Set(before), 12).map((a) => a.text);

test("of names that touch, the higher rank stays, then the one on the map, then the first", () => {
	assert.deepEqual(texts([name("a", 0.3, 0), name("b", 0.5, 20), name("c", 0.3, 100)]), ["b", "c"]);
	assert.deepEqual(texts([name("a", 0.3, 0), name("b", 0.3, 20)]), ["a"]);
	assert.deepEqual(texts([name("a", 0.3, 0), name("b", 0.3, 20)], ["b"]), ["b"]);
	assert.deepEqual(texts([name("a", 0.3, 0), name("b", 0.3, 0, 20)]), ["a", "b"]);
});

test("a name on the map does not blink when the gap trembles", () => {
	let before = new Set(["a", "b"]);
	for (const x of [46, 44, 46, 43, 47]) {
		before = new Set(choose([name("a", 0.3, 0), name("b", 0.3, x)], before, 12).map((a) => a.text));
		assert.equal(before.size, 2);
	}
	assert.deepEqual(texts([name("a", 0.3, 0), name("b", 0.3, 44)], ["a"]), ["a"], "a new one needs more air");
});

test("each cell over a coarse tile takes its own names, once, at their place", () => {
	const at = [[0.1, 0.1], [0.5, 0.2], [0.9, 0.9]], tile = { order: 5, ix: 8, iy: 4, features: { label: new Map([[0.3, at.map((p, i) => ({ name: "n" + i, parts: [Float32Array.from(p)] }))]]) } };
	const cells = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => ({ order: 6, face: 1, ix: 16 + x, iy: 8 + y }));
	assert.deepEqual(cells.map((c) => namesIn(tile, c).map((f) => f.name).join()), ["n0", "n1", "", "n2"]);
	const [f] = namesIn(tile, cells[0]), [lon, lat] = faceToLonLat(1, 8.1 / 32, 4.1 / 32).map((v) => v * 180 / Math.PI), p = ecefToLonLat(f.at);
	assert.ok(Math.abs(p[0] - lon) < 1e-6 && Math.abs(p[1] - lat) < 1e-6);
	assert.equal(namesIn(tile, { order: 5, face: 1, ix: 8, iy: 4 }).length, 3);
	assert.equal(namesIn({ ...tile, features: {} }, cells[0]).length, 0);
});
