import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { Ecu, autoloadStub } from "../src/ecu.js";
import { Equat } from "../src/equat.js";
import { serve } from "../tools/serve.js";

const SAMPLE = readFileSync(new URL("../docs/data/sapporo.equat", import.meta.url));
let folder, server, base;
before(async () => {
	folder = mkdtempSync(join(tmpdir(), "ecu-autoload-"));
	server = await serve(folder);
	base = `http://127.0.0.1:${server.address().port}/`;
	const b = Buffer.from(SAMPLE), at = Number(b.readBigUInt64LE(24)), length = Number(b.readBigUInt64LE(32));
	const meta = { ...JSON.parse(gunzipSync(b.subarray(at, at + length))),
		kind: "raster-dem", format: "hpxd", attribution: "DEM source" };
	const zip = gzipSync(JSON.stringify(meta));
	b.writeBigUInt64LE(BigInt(b.length), 24); b.writeBigUInt64LE(BigInt(zip.length), 32);
	writeFileSync(join(folder, "dem.equat"), Buffer.concat([b, zip]));
});
after(() => { server.close(); rmSync(folder, { recursive: true }); });

const file = { url: "dem.equat", kind: "raster-dem", meta: { kind: "raster-dem", format: "hpxd" }, attribution: "DEM source" };
const tick = () => new Promise((ok) => setImmediate(ok));

test("a kind bundle opens only when the page's table names its kind", async () => {
	await assert.rejects(Equat.open(base + "dem.equat", true), /raster-dem.*options\.autoload/);
	const e = await Equat.open(base + "dem.equat", true, { "raster-dem": { load: async () => ({}) } });
	assert.equal(e.kind, "raster-dem");
	assert.equal(e.meta.format, "hpxd");
	assert.equal(e.attribution, "DEM source");
});

test("a DEM bundle alone, and an unknown slot, are refused", async () => {
	await assert.rejects(
		Ecu.open({}, [base + "dem.equat"], { autoload: { "raster-dem": { load: async () => ({}) } } }),
		/no vector \.equat file/);
	await assert.rejects(
		Ecu.open({}, [base + "dem.equat"], { autoload: { "raster-dem": { slot: "labels", load: async () => ({}) } } }),
		/slot "labels".*not known/);
});

test("the stub waits, then delegates once the module arrives", async () => {
	let give;
	const stub = autoloadStub({ name: "relief", attribution: "Full credit",
		load: ({ canvas, url, kind, meta }) => {
			assert.deepEqual([canvas, url, kind, meta.format], ["cv", "dem.equat", "raster-dem", "hpxd"]);
			return new Promise((ok) => { give = ok; });
		} }, file, "cv");
	assert.deepEqual([stub.name, stub.attribution, stub.shown, stub.pending, stub.frame({}).pending],
		["relief", "DEM source; Full credit", 0, 1, 1]);
	assert.deepEqual(stub.stats(), { requests: 0, bytes: 0, loading: true });
	stub.start(); stub.start();   // once only
	await tick();
	give({ name: "relief", shown: 3, pending: 2, frame: () => ({ pending: 2 }),
		stats: () => ({ requests: 5, bytes: 7 }) });
	await tick();
	assert.deepEqual([stub.shown, stub.pending, stub.frame({}).pending], [3, 2, 2]);
	assert.deepEqual(stub.stats(), { requests: 5, bytes: 7 });
});

test("hatch mismatch and loader failure fail once, without retry", async () => {
	let called = 0;
	const wrong = autoloadStub({ hatch: 99, load: async () => { called++; return {}; } }, file, null);
	wrong.start();
	assert.equal(called, 0);
	assert.match(wrong.error.message, /hatch 99.*not hatch 1/);
	assert.deepEqual([wrong.pending, wrong.frame({}).pending, wrong.shown], [0, 0, 0]);
	assert.match(wrong.stats().error, /hatch 99/);

	const broken = autoloadStub({ load: async () => { throw new Error("no module"); } }, file, null);
	broken.start();
	await tick(); await tick();
	assert.equal(broken.error.message, "no module");
	assert.equal(broken.pending, 0);
	assert.equal(broken.stats().error, "no module");
});

test("close during load closes the module when it arrives, and draws nothing", async () => {
	let give, closed = 0, drawn = 0;
	const stub = autoloadStub({ load: () => new Promise((ok) => { give = ok; }) }, file, null);
	stub.start();
	await tick();
	stub.close();
	give({ draw: () => { drawn++; }, close: () => { closed++; } });
	await tick();
	stub.draw();
	assert.deepEqual([closed, drawn, stub.error], [1, 0, null]);
});
