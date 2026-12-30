import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { nightsky } from "../src/nightsky.js";
import { starlight } from "../src/starlight.js";
import { style } from "../src/style.js";
import { AREA, BASE, keyOf } from "../src/yozora.js";
import { fromHash, toHash } from "../docs/hash.js";
import { modules } from "../tools/modules.js";

const src = new URL("../src/", import.meta.url), docs = new URL("../docs/ecu/", import.meta.url);
const files = readdirSync(src, { recursive: true }).filter((f) => f.endsWith(".js"));

test("docs/ecu is a copy of src (npm run docs)", () => {
	for (const f of files) assert.ok(readFileSync(new URL(f, src)).equals(readFileSync(new URL(f, docs))), f);
	assert.equal(readdirSync(docs, { recursive: true }).filter((f) => f.endsWith(".js")).length, files.length);
});

test("what every map reads is at most 45 KB with gzip; the other modules do not count", (t) => {
	const always = modules(new URL("ecu.js", src)), size = (f) => gzipSync(readFileSync(f), { level: 9 }).length;
	const sizes = [...always].map((u) => [u.slice(src.href.length), size(new URL(u))]), sum = sizes.reduce((a, [, n]) => a + n, 0);
	assert.deepEqual(files.filter((f) => !always.has(new URL(f, src).href)).sort(),
		["dem.js", "hpxd.js", "redequal.js", "relief-draw.js", "relief-driver.js", "relief-elevation.js", "relief-grid.js",
			"relief-order.js", "relief-scheduler.js", "relief-texture.js", "relief.js", "starlight.js",
			"tint-texture.js", "tint.js", "vendor/mlt-fastpfor.js"]);   // what a page or a file asks for (41)
	t.diagnostic(JSON.stringify({ sum, ...Object.fromEntries(sizes) }));
	assert.ok(sum <= 45000, `${sum}`);
});

test("the pages name every module that they read (npm run docs)", () => {
	const all = [...modules(new URL("ecu.js", docs))].map((u) => u.slice(new URL("../", docs).href.length));
	for (const page of ["index", "same", "stack"]) {
		const html = readFileSync(new URL(`../${page}.html`, docs), "utf8");
		assert.deepEqual([...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]), all, page);
	}
	// relief.html also names the chain of the modules it imports
	const read = modules(new URL("ecu.js", docs));
	for (const to of ["./ecu/dem.js", "./ecu/relief.js"]) modules(new URL(to, new URL("../", docs)), read);
	const want = [...read].map((u) => u.slice(new URL("../", docs).href.length));
	const html = readFileSync(new URL("../relief.html", docs), "utf8");
	assert.deepEqual([...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]), want, "relief");
});

test("styles differ in their colours only, and a colour that is missing is named", () => {
	const shape = (c) => style(c).stack.map(({ key, width, from }) => [key, width?.(0.5, 5000), from]);
	assert.deepEqual(Object.keys(starlight), Object.keys(nightsky));
	assert.deepEqual(shape(starlight), shape(nightsky));
	for (const { key, width } of style(nightsky).stack) assert.equal(AREA.test(key), !width, key);
	assert.throws(() => style({ ...nightsky, water: undefined }), /"water"/);
});

test("features find their place in the style", () => {
	const keys = new Set(style(nightsky).stack.map((s) => s.key));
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

test("a road is one line while it is thin, and two edges when it is wide", () => {
	const [edges, inside] = style(nightsky).stack.filter((s) => s.key === "road0").map((s) => s.width);
	for (const scale of [3e7, 1e5, 25000]) for (const rank of [0.1, 0.5, 1]) { assert.equal(inside(rank, scale), 0); assert.ok(edges(rank, scale) <= 3); }
	for (const rank of [0.3, 1]) assert.ok(Math.abs(edges(rank, 500) - inside(rank, 500) - 1.6) < 1e-9);
	for (let s = 30000, old = 0; s > 200; s /= 1.02) { const w = edges(0.9, s); assert.ok(w > old && inside(0.9, s) < w); old = w; }
});

test("the address keeps the view", () => {
	assert.deepEqual(fromHash("#S25000/43.0687/141.3508"), { scale: 25000, center: [141.3508, 43.0687] });
	assert.equal(toHash({ scale: 25000, center: [141.3508, 43.0687] }), "#S25000/43.06870/141.35080");
	assert.deepEqual(fromHash("#s25000/43.0687/141.3508/-12.5/60"), { scale: 25000, center: [141.3508, 43.0687] });
	for (const bad of ["", "#S25000/43/141/9", "#13/43/141", "#S0/1/2", "#Sx/1/2"]) assert.equal(fromHash(bad), null);
});
