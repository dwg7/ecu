import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { Equat } from "../src/equat.js";
import { decode } from "../src/cell.js";
import { yozora } from "../docs/bvmap.js";
import { lonLatToFace } from "../src/hpx.js";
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
	const e = await Equat.open(base + "ok.equat");
	assert.deepEqual([e.minOrder, e.maxOrder, e.requests, e.bytes], [11, 14, 1, 16384]);
	assert.match(e.attribution, /bvmap-koicha/);
	const f = lonLatToFace(141.3508, 43.0687), n = 2 ** 13, entry = await e.find(13, f.face, Math.floor(f.x * n), Math.floor(f.y * n));
	const features = decode(await e.read(entry), yozora);
	assert.ok(features.road0.size > 1 && features.building0.get(0.3).length > 100);
	assert.equal(e.requests, 2);
	assert.equal(await e.find(13, 5, 0, 0), null);
});

const refuses = (name, bytes, why) => test("refuses " + name, async () => { put("bad.equat", bytes); await assert.rejects(Equat.open(base + "bad.equat"), why); });
refuses("MVT", change({}, { 0x63: 1 }), /the tiles are MVT.*MLT only/);
refuses("the geodetic latitude", change({ lat: "geodetic" }), /geodetic latitude.*authalic bundles only/);
refuses("a bundle that does not name its latitude", change({ lat: undefined }), /geodetic latitude/);
refuses("elevation", change({ kind: "raster-dem" }), /raster-dem.*vector bundles only/);
refuses("the Moon", change({ ellipsoid: "MOON" }), /MOON/);
refuses("PMTiles", Buffer.concat([Buffer.from("PMTiles"), Buffer.alloc(200)]), /PMTiles file/);
refuses("something else", Buffer.alloc(300), /not an \.equat file/);
test("takes GRS80", async () => { put("grs.equat", change({ ellipsoid: "GRS80" })); await Equat.open(base + "grs.equat"); });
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
