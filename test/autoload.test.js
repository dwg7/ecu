import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { Ecu, autoloadStub, lazyStub } from "../src/ecu.js";
import { demLazy } from "../src/dem.js";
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
	writeFileSync(join(folder, "vector.equat"), SAMPLE);
	const huge = Buffer.from(SAMPLE);
	huge.writeBigUInt64LE(BigInt(2 << 20), 32);   // metadata claims 2 MiB
	writeFileSync(join(folder, "huge.equat"), huge);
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

const wait = async (fn) => { for (let i = 0; i < 200 && !fn(); i++) await new Promise((ok) => setTimeout(ok, 5)); assert.ok(fn()); };

test("a lazy bundle becomes a stub when its kind is known; credit arrives with it", async () => {
	let loaded = null; const credits = [];
	const stub = lazyStub(base + "dem.equat",
		{ autoload: { "raster-dem": { name: "relief", attribution: "Method credit",
			load: async (args) => { loaded = args; return { name: "relief", shown: 0, pending: 0,
				stats: () => ({ requests: 2, bytes: 10 }) }; } } } }, "cv");
	stub.credit = (a) => credits.push(a);
	assert.deepEqual([stub.name, stub.attribution, stub.shown, stub.pending], ["dem.equat", "", 0, 1]);
	assert.equal(stub.stats().loading, true);
	stub.start();   // the map exists; the loader still waits for the kind
	await wait(() => loaded);
	assert.deepEqual([loaded.kind, loaded.meta.format, loaded.head.length > 0, typeof loaded.etag],
		["raster-dem", "hpxd", true, "string"]);
	assert.equal(stub.attribution, "DEM source; Method credit");
	assert.deepEqual(credits, ["DEM source; Method credit"]);
	assert.equal(stub.pending, 0);
	assert.ok(stub.stats().requests >= 3);   // core head read + module reads
	assert.equal(stub.error, null);
});

test("a lazy vector bundle, an unknown kind and a 404 fail once, pending 0", async () => {
	const table = { autoload: { "raster-dem": { load: async () => ({}) } } };
	const vector = lazyStub(base + "vector.equat", table, null);
	vector.start();
	await wait(() => vector.error);
	assert.match(vector.error.message, /turned out to be a vector bundle.*required bundle/);
	assert.deepEqual([vector.pending, vector.shown, vector.frame({}).pending], [0, 0, 0]);

	const unknown = lazyStub(base + "dem.equat", { autoload: {} }, null);
	await wait(() => unknown.error);
	assert.match(unknown.error.message, /holds "raster-dem"/);
	assert.equal(unknown.pending, 0);

	const missing = lazyStub(base + "nope.equat", table, null);
	await wait(() => missing.error);
	assert.match(missing.error.message, /HTTP 404/);
	assert.equal(missing.pending, 0);
	assert.match(missing.stats().error, /HTTP 404/);
});

test("all-lazy and lazy-only-DEM maps are refused at open", async () => {
	const table = { autoload: { "raster-dem": { load: async () => ({}) } } };
	await assert.rejects(Ecu.open({}, [{ url: base + "dem.equat", lazy: true }], table), /no vector \.equat file/);
	await assert.rejects(Ecu.open({}, [{ url: base + "vector.equat", lazy: true }], table), /no vector \.equat file/);
	await assert.rejects(Ecu.open({}, [base + "dem.equat", { url: base + "dem.equat", lazy: true }], table),
		/no vector \.equat file/);
});

test("close before the kind is known aborts the read and silences the stub", async () => {
	const realFetch = globalThis.fetch;
	globalThis.fetch = (url, opts) => new Promise((_, reject) =>
		opts.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
	try {
		const stub = lazyStub("https://example.invalid/slow.equat",
			{ autoload: { "raster-dem": { load: async () => ({}) } } }, null);
		assert.deepEqual(stub.stats(), { requests: 1, bytes: 0, loading: true });   // odometer turns first
		stub.close();
		await new Promise((ok) => setTimeout(ok, 20));
		assert.equal(stub.error, null);
	} finally { globalThis.fetch = realFetch; }
});

test("declared metadata past the cap is refused before reading it", async () => {
	await assert.rejects(Equat.open(base + "huge.equat", true), /metadata claims 2097152 bytes/);
	const head = new Uint8Array(16384);
	head.set(new TextEncoder().encode("equat\0\0")); head[7] = 1;
	const dv = new DataView(head.buffer), u64 = (o, v) => dv.setBigUint64(o, BigInt(v), true);
	u64(8, 100000); u64(16, 10); u64(24, 200000); u64(32, 2 << 20);
	u64(40, 300000); u64(48, 10); u64(56, 400000); u64(64, 10);
	head[0x64] = 0; head[0x65] = 13;
	assert.throws(() => demLazy("x", { head, meta: { kind: "raster-dem", format: "hpxd", lat: "authalic" } }),
		/caps are/);
});

test("demLazy validates at once, opens in the background, close aborts", async () => {
	const head = new Uint8Array(16384);
	head.set(new TextEncoder().encode("equat\0\0")); head[7] = 1;
	const dv = new DataView(head.buffer), u64 = (o, v) => dv.setBigUint64(o, BigInt(v), true);
	u64(8, 100000); u64(16, 10); u64(24, 200000); u64(32, 10);
	u64(40, 300000); u64(48, 10); u64(56, 400000); u64(64, 10);
	head[0x64] = 0; head[0x65] = 13;
	const meta = { kind: "raster-dem", format: "hpxd", lat: "authalic", attribution: "test credit" };
	assert.throws(() => demLazy("x", { head, meta: { ...meta, lat: "geodetic" } }), /want authalic/);

	const realFetch = globalThis.fetch;
	let calls = 0;
	globalThis.fetch = async () => { calls++;
		return { status: 500, headers: { get: () => null }, body: { cancel() {} },
			arrayBuffer: async () => new ArrayBuffer(0) }; };
	try {
		const drv = demLazy("https://example.invalid/x.equat", { head, meta, etag: '"e1"' });
		assert.deepEqual([drv.minOrder, drv.maxOrder, drv.attribution], [0, 13, "test credit"]);
		await assert.rejects(drv.ready, /HTTP 500/);
		await assert.rejects(drv.tile(1, 9, 0, 0, 89000), /HTTP 500/);
		assert.equal(calls, 1);   // root only: head/meta reused
		globalThis.fetch = (url, opts) => new Promise((_, reject) =>
			opts.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
		const drv2 = demLazy("https://example.invalid/x.equat", { head, meta });
		drv2.close();
		await assert.rejects(drv2.ready, /aborted/);
	} finally { globalThis.fetch = realFetch; }
});

test("ready failing before anything showed is a load failure; after, it is not", async () => {
	for (const [shown, fails] of [[0, true], [8, false]]) {
		let fail;
		const stub = autoloadStub({ load: async () => ({ shown, pending: 0,
			ready: new Promise((_, r) => { fail = r; }), stats: () => ({}), close() {} }) },
			{ ...file, requests: 1, bytes: 16384, head: new Uint8Array(8), etag: '"e"' }, null);
		assert.deepEqual(stub.stats(), { requests: 1, bytes: 16384, loading: true });
		stub.start();
		await tick(); await tick();
		fail(new Error("root read failed"));
		await tick(); await tick();
		assert.equal(stub.error?.message ?? null, fails ? "root read failed" : null);
		assert.equal(stub.pending, 0);
	}
});

test("a stub names its bundle's orders; the module's own win; failure withdraws them (56)", async () => {
	const f = { ...file, minOrder: 5, maxOrder: 13 };
	let give;
	const stub = autoloadStub({ load: () => new Promise((ok) => { give = ok; }) }, f, null);
	assert.deepEqual([stub.minOrder, stub.maxOrder], [5, 13]);   // from the head, before the module
	stub.start(); await tick();
	give({ minOrder: 6, maxOrder: 12 });
	await tick();
	assert.deepEqual([stub.minOrder, stub.maxOrder], [6, 12]);   // the module's own win

	const broken = autoloadStub({ load: async () => { throw new Error("no module"); } }, f, null);
	broken.start(); await tick(); await tick();
	assert.deepEqual([broken.minOrder, broken.maxOrder], [undefined, undefined]);

	// a lazy bundle: orders known once the head is read, gone if it fails
	const lazy = lazyStub(base + "dem.equat",
		{ autoload: { "raster-dem": { load: async () => ({ shown: 0, pending: 0 }) } } }, null);
	assert.equal(lazy.minOrder, undefined);
	await wait(() => lazy.minOrder !== undefined);
	assert.deepEqual([lazy.minOrder, lazy.maxOrder], [11, 14]);   // the sample bundle's head
	lazy.close();
	const vector = lazyStub(base + "vector.equat", { autoload: { "raster-dem": { load: async () => ({}) } } }, null);
	await wait(() => vector.error);
	assert.deepEqual([vector.minOrder, vector.maxOrder], [undefined, undefined]);
});
