import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { Ecu, lazyStub } from "../src/ecu.js";
import { Equat } from "../src/equat.js";
import { EARTH, bodyOf, ecef, ecefToLonLat, faceToLonLat, lonLatToFace } from "../src/hpx.js";
import { camera, orderFor, pick, scaleRange } from "../src/view.js";
import { demLazy } from "../src/dem.js";
import { stopsColour } from "../src/tint.js";
import { serve } from "../tools/serve.js";

const SAMPLE = readFileSync(new URL("../docs/data/sapporo.equat", import.meta.url));
let folder, server, base;
before(async () => {
	folder = mkdtempSync(join(tmpdir(), "ecu-bodies-")); server = await serve(folder);
	base = `http://127.0.0.1:${server.address().port}/`;
	const b = Buffer.from(SAMPLE), at = Number(b.readBigUInt64LE(24)), length = Number(b.readBigUInt64LE(32));
	const meta = { ...JSON.parse(gunzipSync(b.subarray(at, at + length))) };
	const put = (name, m) => {
		const c = Buffer.from(SAMPLE), zip = gzipSync(JSON.stringify({ ...meta, ...m }));
		c.writeBigUInt64LE(BigInt(c.length), 24); c.writeBigUInt64LE(BigInt(zip.length), 32);
		writeFileSync(join(folder, name), Buffer.concat([c, zip]));
	};
	put("earth.equat", { layers: ["zone", "transport"] });
	put("moon-dem.equat", { kind: "raster-dem", format: "hpxd", ellipsoid: "Moon", attribution: "Moon DEM" });
	put("moon-vector.equat", { ellipsoid: "MOON", layers: ["zone", "transport"] });
});
after(() => { server.close(); rmSync(folder, { recursive: true }); });
const wait = async (fn) => { for (let i = 0; i < 200 && !fn(); i++) await new Promise((ok) => setTimeout(ok, 5)); assert.ok(fn()); };
const table = { autoload: { "raster-dem": { load: async () => ({}) } } };

test("ellipsoid names name bodies; no name is Earth; unknown is null", () => {
	assert.equal(bodyOf(undefined), EARTH);
	assert.equal(bodyOf("GRS 80").key, "WGS84");   // one Earth, two names
	assert.equal(bodyOf("Moon").a, 1737400);
	assert.equal(bodyOf("MOON").f, 0);
	assert.equal(bodyOf("Mars").earth, false);
	assert.equal(bodyOf("Pluto"), null);
});

test("the scale denominator means the same on the Moon; the order follows the body", () => {
	const moon = bodyOf("Moon");
	// a metre is a metre: on the smaller body the same scale is a coarser
	// order, because its cells are smaller in metres at every order
	assert.ok(orderFor(89000, moon) < orderFor(89000, EARTH));
	const [fine, coarse] = scaleRange(0, 6, moon);
	assert.equal(orderFor(coarse, moon), 0);
	assert.equal(orderFor(fine, moon), 10);
	// face coordinates and ECEF go there and back on a sphere
	const f = lonLatToFace(30, 20, moon), [lo, la] = faceToLonLat(f.face, f.x, f.y, moon);
	const [lon, lat] = ecefToLonLat(ecef(lo, la, 0, moon), moon);
	assert.ok(Math.abs(lon - 30) < 1e-9 && Math.abs(lat - 20) < 1e-9);
	// pick at the centre returns the centre, at a Moon scale
	const cam = camera({ scale: 500000, lon: 10, lat: -5 }, 800, 600, moon);
	const [plon, plat] = pick(cam, 400, 300);
	assert.ok(Math.abs(plon - 10) < 1e-6 && Math.abs(plat + 5) < 1e-6);
});

test("a Moon bundle opens and names its body", async () => {
	const v = await Equat.open(base + "moon-vector.equat");
	assert.equal(v.body.key, "MOON");
	const d = await Equat.open(base + "moon-dem.equat", true, table.autoload);
	assert.equal(d.body.key, "MOON");
});

test("mixed bodies are refused at open; Earth DEM-only still is", async () => {
	await assert.rejects(Ecu.open({}, [base + "earth.equat", base + "moon-dem.equat"], table),
		/not one body \(WGS84, MOON\)/);
	await assert.rejects(Ecu.open({}, [base + "moon-vector.equat", base + "earth.equat"], table),
		/not one body/);
});

test("a lazy bundle of another body is one error, pending 0", async () => {
	const stub = lazyStub(base + "moon-dem.equat", table, null);
	stub.body = EARTH;
	stub.start();
	await wait(() => stub.error);
	assert.match(stub.error.message, /is MOON, and this map is WGS84.*dropped/);
	assert.deepEqual([stub.pending, stub.shown], [0, 0]);
});

test("demLazy takes a Moon bundle and carries its body", () => {
	const head = new Uint8Array(16384);
	head.set(new TextEncoder().encode("equat\0\0")); head[7] = 1;
	const dv = new DataView(head.buffer), u64 = (o, v) => dv.setBigUint64(o, BigInt(v), true);
	u64(8, 100000); u64(16, 10); u64(24, 200000); u64(32, 10);
	u64(40, 300000); u64(48, 10); u64(56, 400000); u64(64, 10);
	head[0x64] = 0; head[0x65] = 6;
	const meta = { kind: "raster-dem", format: "hpxd", lat: "authalic", ellipsoid: "Moon" };
	const drv = demLazy("https://example.invalid/moon.equat", { head, meta, etag: '"e1"' });
	assert.equal(drv.body.key, "MOON");
	assert.equal(drv.body.authalicR, 1737400);
	drv.close();
	assert.throws(() => demLazy("x", { head, meta: { ...meta, ellipsoid: "Pluto" } }), /not one ecu knows/);
});

test("tint stops are the page's: colour follows them, no water band", () => {
	const stops = [[-9000, [0, 0, 0]], [0, [128, 128, 128]], [10000, [255, 255, 255]]];
	assert.deepEqual(stopsColour(stops, -9000), [0, 0, 0]);
	assert.deepEqual(stopsColour(stops, 0), [128, 128, 128]);
	assert.deepEqual(stopsColour(stops, 5000), [192, 192, 192]);
	assert.deepEqual(stopsColour(stops, 99999), [255, 255, 255]);
});
