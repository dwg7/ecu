import { extra } from "../src/vendor/mlt.js";
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { Equat } from "../src/equat.js";
import { covers, decode } from "../src/cell.js";
import { yozora } from "../docs/bvmap.js";
import { lonLatToFace } from "../src/hpx.js";
import { pair } from "./cut.js";
import { serve } from "../tools/serve.js";

const SAMPLE = readFileSync(new URL("../docs/data/sapporo.equat", import.meta.url));
let folder, server, base;
before(async () => { folder = mkdtempSync(join(tmpdir(), "ecu-")); server = await serve(folder); base = `http://127.0.0.1:${server.address().port}/`; put("ok.equat", SAMPLE); });
after(() => { server.close(); rmSync(folder, { recursive: true }); });
const put = (name, bytes) => writeFileSync(join(folder, name), bytes);

/** The sample with other metadata (put at the end of the file) or header bytes */
function change(meta = {}, bytes = {}) {
	const b = Buffer.from(SAMPLE), at = Number(b.readBigUInt64LE(24)), length = Number(b.readBigUInt64LE(32));
	const zip = gzipSync(JSON.stringify({ ...JSON.parse(gunzipSync(b.subarray(at, at + length))), ...meta }));
	b.writeBigUInt64LE(BigInt(b.length), 24); b.writeBigUInt64LE(BigInt(zip.length), 32);
	for (const [o, v] of Object.entries(bytes)) b[o] = v;
	return Buffer.concat([b, zip]);
}

test("opens the sample with one request, and reads a tile", async () => {
	const e = await Equat.open(base + "ok.equat", true);
	assert.deepEqual([e.minOrder, e.maxOrder, e.requests, e.bytes], [11, 14, 1, 16384]);
	assert.match(e.attribution, /bvmap-koicha/);
	const f = lonLatToFace(141.3508, 43.0687), n = 2 ** 13, entry = await e.find(13, f.face, Math.floor(f.x * n), Math.floor(f.y * n));
	const features = await decode(await e.read(entry), yozora);
	assert.ok(features.road0.size > 1 && features.building0.get(0.3).length > 100);
	assert.equal(e.requests, 2);
	assert.equal(await e.find(13, 5, 0, 0), null);
});

const refuses = (name, bytes, why) => test("refuses " + name, async () => { put("bad.equat", bytes); await assert.rejects(Equat.open(base + "bad.equat"), (e) => why.test(e.message) && e.message.endsWith("(bad.equat)")); });
refuses("MVT", change({}, { 0x63: 1 }), /the tiles are MVT.*MLT only/);
refuses("the geodetic latitude", change({ lat: "geodetic" }), /geodetic latitude.*authalic bundles only/);
refuses("a bundle that does not name its latitude", change({ lat: undefined }), /geodetic latitude/);
refuses("elevation", change({ kind: "raster-dem" }), /raster-dem.*vector bundles only/);
refuses("an unknown ellipsoid", change({ ellipsoid: "PLUTO" }), /PLUTO.*not one ecu knows/);
refuses("layers that are not yozora", SAMPLE, /AdmArea.*not in the yozora schema/);
refuses("PMTiles", Buffer.concat([Buffer.from("PMTiles"), Buffer.alloc(200)]), /PMTiles file/);
refuses("something else", Buffer.alloc(300), /not an \.equat file/);
test("takes the Moon", async () => { put("moon.equat", change({ ellipsoid: "MOON", layers: ["zone", "transport"] })); const e = await Equat.open(base + "moon.equat"); assert.equal(e.body.key, "MOON"); });
test("takes GRS80", async () => { put("grs.equat", change({ ellipsoid: "GRS80", layers: ["zone", "transport"] })); await Equat.open(base + "grs.equat"); });
test("refuses the 12-file form", async () => {
	for (const u of ["bundle/", "bundle/index.json", "face1.pmtiles?x=1"]) await assert.rejects(Equat.open(base + u), /12 PMTiles files/);
});
test("says so when the file is missing or the server has no Range", async () => {
	await assert.rejects(Equat.open(base + "none.equat"), /HTTP 404/);
	const plain = http.createServer((q, r) => r.end(SAMPLE));
	await new Promise((ok) => plain.listen(0, "127.0.0.1", ok));
	await assert.rejects(Equat.open(`http://127.0.0.1:${plain.address().port}/a.equat`), /does not support HTTP Range/);
	plain.closeAllConnections(); plain.close();
});

test("a tile covers a cell only when its ground areas leave no gap", async () => {
	const square = (x0, y0, x1, y1) => ({ box: [x0, y0, x1, y1], parts: [Float32Array.from([x0, y0, x1, y0, x1, y1, x0, y1])] });
	const tile = (features) => ({ order: 5, ix: 8, iy: 4, features }), whole = { order: 5, ix: 8, iy: 4 }, child = (ix, iy) => ({ order: 6, ix: 16 + ix, iy: 8 + iy });
	const half = tile({ land: new Map([[0.3, [square(0, 0, 0.5, 1)]]]) });
	assert.equal(covers(half, whole), false);
	assert.deepEqual([covers(half, child(0, 0)), covers(half, child(0, 1)), covers(half, child(1, 0))], [true, true, false]);
	assert.equal(covers(tile({ land: half.features.land, water: new Map([[0.3, [square(0.5, 0, 1, 1)]]]) }), whole), true);
	assert.equal(covers(tile({ building0: new Map([[0.3, [square(0, 0, 1, 1)]]]) }), whole), false);

	put("town.equat", pair(SAMPLE).town);
	const e = await Equat.open(base + "town.equat", true), f = lonLatToFace(141.3508, 43.0687), n = 2 ** 14, ix = Math.floor(f.x * n), iy = Math.floor(f.y * n);
	const t = { order: 14, ix, iy, features: await decode(await e.read(await e.find(14, f.face, ix, iy)), yozora) };
	assert.equal(covers(t, { order: 14, ix, iy }), true);
});

test("a tile with FastPFOR gets that part of the decoder; the kinds that dwg7/mix writes do not", async () => {
	// from maplibre/maplibre-tile-spec test/synthetic/0x01 (commit fcbe16c): line_morton_curve_morton.mlt, poly_fpf.mlt
	const MORTON = "NgEGbGF5ZXIxQAEEBDACAQEBMgIBARAgLgQEAhABDwACFIYQEAUAAEBAQEBAQEBAQEBAQEBAQA==", FASTPFOR = "QAEGbGF5ZXIxQAEEBDABAQgAAAAAAAAAgjIBAQgAAAAAAAAAgTMBAQgAAAAAAAAAgxNBBgwAAAAAu+TolgAA5JQ=";
	const parts = async (text, plane, more) => [...Object.values(await decode(Buffer.from(text, "base64"), () => ({ plane, ...more })))[0].values()][0][0].parts;
	assert.equal((await parts(MORTON, "boundary"))[0].length, 32);
	assert.equal(extra.decodeFastPfor, undefined);
	assert.deepEqual([...(await parts(FASTPFOR, "building"))[0]].map((v) => v * 64), [11, 52, 61, 22, 71, 72, 11, 52]);
	assert.ok(extra.decodeFastPfor);
});
