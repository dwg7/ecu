import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { BASE, STACK, keyOf } from "../src/nightsky.js";
import { fromHash, toHash } from "../docs/hash.js";

const src = new URL("../src/", import.meta.url), docs = new URL("../docs/ecu/", import.meta.url);
const files = readdirSync(src, { recursive: true }).filter((f) => f.endsWith(".js"));

test("docs/ecu is a copy of src (npm run docs)", () => {
	for (const f of files) assert.ok(readFileSync(new URL(f, src)).equals(readFileSync(new URL(f, docs))), f);
	assert.equal(readdirSync(docs, { recursive: true }).filter((f) => f.endsWith(".js")).length, files.length);
});

test("the library is at most 45 KB with gzip", (t) => {
	const sizes = files.map((f) => [f, gzipSync(readFileSync(new URL(f, src)), { level: 9 }).length]), sum = sizes.reduce((a, [, n]) => a + n, 0);
	t.diagnostic(JSON.stringify({ sum, ...Object.fromEntries(sizes) }));
	assert.ok(sum <= 45000, `${sum}`);
});

test("features find their place in the style", () => {
	const keys = new Set(STACK.map((s) => s.key));
	const of = (plane, c, more, type = 1) => keyOf({ plane, class: c, ...more }, type);
	assert.equal(of("transport", "road", { state: "surface" }), "road0");
	assert.equal(of("transport", "road", { state: "bridge", level: 5 }), "road2");
	assert.equal(of("transport", "rail", { state: "underground", level: 1n }), "subway1");
	assert.equal(of("transport", "road", { level: null }), "road0");
	assert.equal(of("building", "building-part", {}, 2), "building0");
	assert.equal(of("zone", "landcover", {}, 2), "landcover");
	assert.equal(of("label", "symbol", { name: "Oleviste kirik" }, 0), "label");
	assert.equal(of("label", "text", { name: "Pikk" }, 1), null);
	for (const [plane, c, type] of [["label", "text", 0], ["label", "text", 1], ["contour", "contour", 1], ["works", "structure", 2], ["zone", "settlement", 2], ["zone", "land", 1]]) assert.equal(of(plane, c, {}, type), null);
	for (const k of ["road0", "road2", "subway1", "building0", ...BASE, of("boundary", "admin-boundary"), of("stream", "river-centerline"), of("transport", "road-edge"), of("transport", "rail-track")]) assert.ok(keys.has(k), k);
});

test("the address keeps the view", () => {
	assert.deepEqual(fromHash("#S25000/43.0687/141.3508"), { scale: 25000, center: [141.3508, 43.0687] });
	assert.equal(toHash({ scale: 25000, center: [141.3508, 43.0687] }), "#S25000/43.06870/141.35080");
	assert.deepEqual(fromHash("#s25000/43.0687/141.3508/-12.5/60"), { scale: 25000, center: [141.3508, 43.0687] });
	for (const bad of ["", "#S25000/43/141/9", "#13/43/141", "#S0/1/2", "#Sx/1/2"]) assert.equal(fromHash(bad), null);
});
