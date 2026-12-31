// Checks docs/ in a real Chromium. For development; `npm test` does not run it.
// Usage: node test/browser.mjs [folder for screenshots] [phone or desktop: only this one]   (needs Playwright)
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pair } from "./cut.js";
import { serve } from "../tools/serve.js";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const out = process.argv[2] ?? "/tmp/ecu-shots";
mkdirSync(out, { recursive: true });
// a copy of docs/ with two more files: a wide map, and a town to lay over it
const site = mkdtempSync(join(tmpdir(), "ecu-site-"));
cpSync(new URL("../docs", import.meta.url), site, { recursive: true });
const two = pair(readFileSync(join(site, "data/sapporo.equat")));
for (const name of ["wide", "town"]) writeFileSync(join(site, "data", name + ".equat"), two[name]);
const page0 = readFileSync(new URL("./sample.html", import.meta.url), "utf8");
writeFileSync(join(site, "sample.html"), page0);
writeFileSync(join(site, "two.html"), page0.replace('["data/sapporo.equat"]', '["data/wide.equat", "data/town.equat"]'));
const server = await serve(site), base = `http://127.0.0.1:${server.address().port}/`;
// same.html reads the published files of mix, so this test needs the network
const proxy = process.env.HTTPS_PROXY && { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1" };
const browser = await chromium.launch({ proxy, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const settled = (page) => page.waitForFunction(() => [window.maps ?? window.map].flat().every((m) => m?.stats && m.stats.settledMs !== null), null, { timeout: 20000 });
/** Wheel, then wait for the view to change and settle */
async function wheel(page, dy) {
	const old = await page.evaluate(() => map.view.scale);
	await page.mouse.wheel(0, dy);
	await page.waitForFunction((v) => map.view.scale !== v, old); await settled(page);
	return (await state(page)).scale;
}
const state = (page) => page.evaluate(() => ({ ...map.view, ...map.stats }));

for (const [name, options] of [["phone", devices["iPhone 13"]], ["desktop", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }]]) {
	if (process.argv[3] && process.argv[3] !== name) continue;
	const context = await browser.newContext(options), page = await context.newPage(), noise = [];
	// "GPU stall due to ReadPixels" is about taking screenshots, not about the page
	page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GPU stall due to ReadPixels/.test(m.text())) noise.push(m.text()); });
	page.on("pageerror", (e) => noise.push(e.stack));
	const { width, height } = page.viewportSize(), x = width / 2, y = height / 2;

	await page.goto(base + "?style=starlight");
	await page.waitForSelector("#places li");
	assert.match(await page.locator("#stack").getAttribute("href"), /stack\.html\?style=starlight$/);
	assert.ok(await page.locator("#places a").count() > 0);
	assert.equal(await page.locator("canvas").count(), 0, "the cover opens no map");
	const siteColors = () => page.evaluate(() => ["--sky", "--ground", "--text"].map((key) =>
		document.documentElement.style.getPropertyValue(key)));
	const coverColors = await siteColors();
	await page.screenshot({ path: `${out}/${name}-front.png` });
	await page.goto(base + "?style=starlight#S10000/59.4370/24.7454"); await settled(page);
	assert.deepEqual(await siteColors(), coverColors, "the cover and stack share the same palette");
	assert.equal(new URL(page.url()).pathname, "/stack.html", "old scale hashes open the stack");
	assert.match(new URL(page.url()).hash, /^#S10000\//);
	assert.deepEqual((await state(page)).center.map((v) => v.toFixed(4)), ["24.7454", "59.4370"]);


	for (const scale of [40000, 25000, 10000, 4000, 1000]) {
		await page.goto(`${base}sample.html?${scale}#S${scale}/43.0687/141.3508`); await settled(page);
		const s = await state(page);
		assert.equal(s.scale, scale);
		console.log(name, `1:${scale}`, `${s.cells} cells, ${s.requests} requests, ${s.bytes} bytes, ${s.settledMs} ms`);
		await page.screenshot({ path: `${out}/${name}-${scale}.png` });
	}

	await page.goto(`${base}sample.html#S10000/43.0687/141.3508`); await page.reload(); await settled(page);
	const a = await state(page);
	if (name === "phone") {
		const cdp = await context.newCDPSession(page), touch = (type, ...p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
		await touch("touchStart", [x, y]);
		for (let i = 1; i <= 10; i++) await touch("touchMove", [x + 10 * i, y]);
		await page.waitForTimeout(200);   // a hand that rests does not flick
		await touch("touchEnd"); await settled(page);
		const b = await state(page), metres = (a.center[0] - b.center[0]) * 111320 * Math.cos(43.0687 * Math.PI / 180);
		assert.ok(Math.abs(metres - 280) < 3, `100 px at 1:10,000 is 280 m, got ${metres}`);
		await touch("touchStart", [x - 40, y], [x + 40, y]);
		for (let i = 1; i <= 10; i++) await touch("touchMove", [x - 40 - 4 * i, y], [x + 40 + 4 * i, y]);
		await touch("touchEnd"); await settled(page);
		const c = await state(page);
		assert.ok(Math.abs(c.scale - 5000) < 30, `a pinch to twice the size gives 1:5,000, got ${c.scale}`);
	} else {
		await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 100, y, { steps: 10 }); await page.waitForTimeout(200); await page.mouse.up(); await settled(page);
		const b = await state(page), metres = (b.center[0] - a.center[0]) * 111320 * Math.cos(43.0687 * Math.PI / 180);
		assert.ok(Math.abs(metres - 280) < 3, `100 px at 1:10,000 is 280 m, got ${metres}`);
		await page.mouse.move(300, 200);
		assert.ok(await wheel(page, -400) < 9000);
		assert.ok(await wheel(page, 100000) < 44500, "the coarsest scale is kept");
		assert.ok(await wheel(page, -100000) > 173, "the finest scale is kept");
	}
	assert.match(page.url(), /#S\d+\/\d+\.\d+\/\d+\.\d+$/);

	// a flick: the map glides on, says "settle" once at the end, and stops at a touch. Our own events, for exact times.
	const flick = (stop) => page.evaluate(async (stop) => {
		const send = (type, x, ms) => { const e = new PointerEvent(type, { pointerId: 1, clientX: x, clientY: 200 }); Object.defineProperty(e, "timeStamp", { value: ms }); map.canvas.dispatchEvent(e); };
		const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), deg = 0.00028 * 10000 / (111320 * Math.cos(43.0687 * Math.PI / 180));
		let settles = 0, draws = 0; map.on("settle", () => settles++).on("draw", () => draws++);
		map.canvas.setPointerCapture = () => {};
		map.go({ scale: 10000, center: [141.3508, 43.0687] }); await wait(1500);
		settles = 0;
		send("pointerdown", 100, 0);
		for (let i = 1; i <= 5; i++) { send("pointermove", 100 + 20 * i, 10 * i); await new Promise(requestAnimationFrame); }
		const held = settles, at = map.view.center[0];
		send("pointerup", 200, 50);   // 2,000 px/s: MapLibre goes on for 240 px in 0.8 s
		if (stop) { while (map.view.center[0] === at) await new Promise(requestAnimationFrame); send("pointerdown", 200, 1000); send("pointerup", 200, 1100); }
		const early = map.view.center[0]; await wait(2500);
		const end = draws; await wait(300);
		delete map.canvas.setPointerCapture;
		return { held, settles, px: (at - map.view.center[0]) / deg, after: (early - map.view.center[0]) / deg, rest: draws - end };
	}, stop);
	const free = await flick(false), caught = await flick(true);
	console.log(name, "flick", JSON.stringify({ free, caught }));
	assert.ok(Math.abs(free.px - 240) < 2);
	assert.deepEqual([free.held, free.settles, free.rest, caught.held, caught.after, caught.rest], [0, 1, 0, 0, 0, 0]);
	assert.ok(caught.px > 0 && caught.px < 240);

	// the scale button
	const button = page.locator(".ecu-note button >> nth=1");
	await page.evaluate(() => map.go({ scale: 23456, center: [141.3508, 43.0687] })); await settled(page);
	assert.equal(await button.textContent(), "1:23,456");
	await page.screenshot({ path: `${out}/${name}-button.png` });
	await button.click(); await settled(page);
	assert.equal(await button.textContent(), "1:25,000");
	assert.match(page.url(), /#S25000\/43\.0687\d*\/141\.3508\d*$/);

	await page.evaluate(() => map.go({ scale: 10000, center: [141.3508, 43.0687] })); await settled(page);
	await page.setViewportSize({ width: height, height: width }); await page.waitForTimeout(100); await settled(page);
	assert.equal((await state(page)).scale, 10000);

	await page.evaluate(() => { const x = map.globe.gl.getExtension("WEBGL_lose_context"); x.loseContext(); setTimeout(() => x.restoreContext(), 100); });
	await page.waitForTimeout(300); await settled(page);
	await page.screenshot({ path: `${out}/${name}-restored.png` });

	// the numbers open and close with the dial; so does the attribution, with the i
	const note = page.locator(".ecu-note"), dial = page.locator(".ecu-note button >> nth=0");
	assert.match(await note.innerText(), /^\s*国土地理院[^]*1:10,000\s*$/);
	await dial.click(); await note.getByText("requests").waitFor();
	assert.match(await note.innerText(), /\d+ cells · \d+ requests · [\d,]+ kB · \d+ ms\s+国土地理院[^]*1:10,000\s*$/);
	await page.screenshot({ path: `${out}/${name}-open.png` });
	await dial.click();
	assert.doesNotMatch(await note.innerText(), /requests/);
	const info = page.locator(".ecu-note button >> nth=2"), place = await info.boundingBox();
	assert.deepEqual([place.width, place.height], [29, 29]);
	await info.click();
	assert.match(await note.innerText(), /^\s*1:10,000\s*$/);
	assert.equal(await info.getAttribute("aria-expanded"), "false");
	assert.deepEqual(await info.boundingBox(), place, "the buttons stay in place");
	await page.evaluate(() => map.go({ scale: 9000 })); await settled(page);
	assert.match(await note.innerText(), /^\s*1:9,000\s*$/, "a move does not open it");
	await page.screenshot({ path: `${out}/${name}-closed.png` });
	await info.click();
	assert.match(await note.innerText(), /国土地理院/);
	await page.evaluate(() => map.go({ scale: 10000 })); await settled(page);

	// the needle: use a fresh map so an earlier zoom cannot have cached the tiles to hold back.
	await page.reload(); await settled(page);
	const needle = () => dial.locator("[stroke-linecap]").evaluate((e) => e.style.transform), quiet = noise.length;
	let fail; const held = new Promise((ok) => (fail = ok));
	await page.route("**/*.equat", async (r) => { await held; await r.abort(); });
	await page.evaluate(() => map.go({ scale: 3000, center: [141.345, 43.066] }));
	await page.waitForFunction(() => /^[1-9]\d* cells loading/.test(document.querySelector(".ecu-note button").title));
	assert.notEqual(await needle(), "rotate(0deg)");
	await page.screenshot({ path: `${out}/${name}-loading.png` });
	fail(); await settled(page);
	assert.match(await dial.getAttribute("title"), /^Nothing loading.* failed$/);
	await page.screenshot({ path: `${out}/${name}-failed.png` });
	await page.unroute("**/*.equat");
	noise.length = quiet;   // the failures above are ours
	await page.evaluate(() => map.go({})); await settled(page);
	assert.match(await dial.getAttribute("title"), /^Nothing loading[^·]*$/);
	await page.waitForFunction(() => document.querySelector(".ecu-note [stroke-linecap]").style.transform === "rotate(0deg)");   // it swings back slowly
	// two files
	for (const [scale, on] of [[10000, "both"], [2000, "town"], [30000, "wide"]]) {
		await page.goto(`${base}two.html?${scale}#S${scale}/${two.center[1].toFixed(5)}/${two.center[0].toFixed(5)}`); await settled(page);
		const s = await state(page), [wide, town] = s.files;
		console.log(name, `two files 1:${scale}`, JSON.stringify({ cells: s.cells, requests: s.requests, bytes: s.bytes, files: s.files }));
		await page.screenshot({ path: `${out}/${name}-two-${scale}.png` });
		assert.deepEqual([wide.name, town.name, s.requests, s.bytes], ["wide.equat", "town.equat", wide.requests + town.requests, wide.bytes + town.bytes]);
		await dial.click(); await note.getByText("requests").waitFor();
		const text = await note.innerText();
		assert.match(text, /town\.equat · \d+ cells[^]*wide\.equat · \d+ cells/);
		assert.deepEqual([/Wide map \(test\)/, /国土地理院/].map((r) => r.test(text)), [on !== "town", on !== "wide"], "only the sources on the screen");
		if (on === "both") assert.ok(wide.cells > 0 && town.cells > 0 && wide.requests > 1);
		if (on === "town") assert.deepEqual([wide.cells, wide.requests], [0, 1], "nothing is read under the town, only the file's head");
		if (on === "wide") assert.deepEqual([town.cells, town.requests], [0, 1]);
	}
	await page.goto(`${base}sample.html#S10000/43.0687/141.3508`); await settled(page);

	// close, then open another map on the same canvas
	const reopened = await page.evaluate(async () => {
		const cv = map.canvas, { Ecu } = await import("./ecu/ecu.js"), { yozora } = await import("./bvmap.js");
		map.close();
		window.map = await Ecu.open(cv, ["data/town.equat"], { scale: 5000, center: map.view.center, yozora });
		await new Promise((ok) => map.on("settle", ok));
		return { error: map.globe.gl.getError(), lost: map.globe.gl.isContextLost(), town: map.stats.files[0].cells };
	});
	assert.ok(!reopened.lost && !reopened.error && reopened.town > 0, JSON.stringify(reopened));
	await page.screenshot({ path: `${out}/${name}-reopened.png` });

	await page.evaluate(() => map.close());
	assert.equal(await page.locator(".ecu-note").count(), 0);

	// two towns, one scale
	const towns = () => page.evaluate(() => maps.map((m) => ({ ...m.view, ...m.stats })));
	await page.goto(base + "same.html"); await settled(page);
	await page.screenshot({ path: `${out}/${name}-same.png` });
	const t0 = await towns();
	assert.deepEqual(t0.map((t) => t.scale), [5000, 5000]);
	assert.ok(t0.every((t) => t.files[0].cells === t.cells), "the files fill both screens");
	for (const text of await page.locator(".top").allInnerTexts()) assert.match(text, /[1-9]\d* cells of 0\.16 km² · [1-9]\d* requests · [1-9]\d* kB/);
	const still = await page.evaluate(async () => { let n = 0; for (const m of maps) m.on("draw", () => n++); await new Promise((ok) => setTimeout(ok, 300)); return n; });
	assert.equal(still, 0, "nothing is drawn while nothing moves");
	for (const [i, scale, want] of [[0, 3000, 3000], [1, 7000, 7000], [1, 20000, 11102.85], [0, 1, 173.48]]) {   // the last two: as far as both files go
		await page.evaluate(([i, scale]) => maps[i].go({ scale }), [i, scale]);
		await page.waitForFunction((v) => maps.every((m) => Math.abs(m.view.scale - v) < 0.01), want); await settled(page);
		// the numbers are of this view, also on the map that had to come back
		assert.ok(await page.evaluate(() => maps.every((m) => m.canvas.parentElement.querySelector(".top").textContent.includes(`N${m.stats.cells} cells`))));
	}
	await page.locator(".ecu-note button >> nth=1").click();
	await page.waitForFunction(() => maps.every((m) => m.view.scale === 200)); await settled(page);
	assert.deepEqual((await towns()).map((t) => t.center.map((v) => v.toFixed(6))), t0.map((t) => t.center.map((v) => v.toFixed(6))), "only the scale is linked");
	// names: some in both towns, level, and none that goes and comes back while the map moves
	await page.evaluate(() => { for (const m of maps) m.on("draw", () => m === window.moving && window.drawn()); });
	for (const i of [0, 1]) for (const kind of ["pan", "zoom"]) {
		await page.evaluate((i) => maps[i].go({ scale: 5000 }), i); await settled(page);
		const r = await page.evaluate(async ([i, kind]) => {
			const m = maps[i], { center: [lon, lat] } = m.view, { clientWidth: w, clientHeight: h } = m.canvas, g = document.querySelectorAll(".ecu-names")[i].getContext("2d"), fill = g.fillText, N = 60;
			let level = true, k = 0; const seen = new Map(), blinks = [];
			g.fillText = (s, x, y) => {
				const t = g.getTransform(), old = seen.get(s);
				level &&= t.b === 0 && t.c === 0;
				if (k - old > 1 && x > 60 && x < w - 60 && y > 30 && y < h - 30) blinks.push([s, old, k]);
				seen.set(s, k); fill.call(g, s, x, y);
			};
			// 16 ms a frame: without a GPU a frame takes longer than ecu's rest of 120 ms, and at a rest new names may come
			const t0 = performance.now();
			performance.now = () => t0 + k * 16;
			for (; k < N; k++) {
				const a = Math.sin(k / N * 2 * Math.PI);
				const drawn = new Promise((ok) => (window.drawn = ok));
				window.moving = m;
				m.go(kind === "pan" ? { center: [lon + 0.001 * a, lat + 0.0005 * a] } : { scale: 5000 * Math.exp(0.5 * a) });
				await drawn;
			}
			delete g.fillText; delete window.moving; delete performance.now;
			return { level, names: seen.size, blinks };
		}, [i, kind]);
		console.log(name, ["Sapporo", "Tallinn"][i], kind, `${r.names} names`);
		assert.ok(r.level && r.names > 3, JSON.stringify(r));
		assert.deepEqual(r.blinks, []);
		await settled(page);
	}

	// other colours: the next frame has them, and nothing is read, decoded or sent to the GPU again
	// each town link shows its town: the files of mix may change, and with them the scales that they have
	await page.goto(base + "stack.html"); await settled(page);
	for (const town of ["Sapporo", "Tallinn", "Helsinki"]) {
		await page.getByRole("link", { name: town }).click();
		await page.waitForFunction(() => map.stats.settledMs === null); await settled(page);
		assert.ok((await state(page)).files.slice(1).some((f) => f.cells), `no file of a town is drawn at the link ${town}`);
	}
	const heard = noise.length;
	await page.route("**/places.json", (r) => r.abort());
	await page.goto(base + "stack.html?alone"); await settled(page);
	assert.deepEqual([(await state(page)).files.length, await page.locator("#missing").innerText()], [1, "Some towns are unavailable."]);
	await page.unroute("**/places.json");
	noise.splice(heard);   // the errors were asked for
	await page.goto(base + "stack.html#S10000/59.4370/24.7454"); await settled(page);
	const look = () => page.evaluate(() => new Promise((ok) => {
		const g = map.globe, { add, draw } = g, n = { adds: 0, draws: 0 };
		g.add = (...a) => { n.adds++; add.apply(g, a); };
		g.draw = (...a) => { draw.apply(g, a); n.draws++; n.pixel = new Uint8Array(4); g.gl.readPixels(5, g.gl.drawingBufferHeight >> 1, 1, 1, g.gl.RGBA, g.gl.UNSIGNED_BYTE, n.pixel); };
		const { requests } = map.stats;
		document.getElementById("colors").click();
		setTimeout(() => { delete g.add; delete g.draw; ok({ ...n, pixel: Math.max(...n.pixel.slice(0, 3)), requests: map.stats.requests - requests, plate: getComputedStyle(document.querySelector(".ecu-note").lastChild).backgroundColor }); }, 500);
	}));
	await page.screenshot({ path: `${out}/${name}-nightsky.png` });
	const light = await look();
	await page.screenshot({ path: `${out}/${name}-starlight.png` });
	const dark = await look();
	console.log(name, "colours", JSON.stringify({ light, dark }));
	assert.deepEqual([light.adds, light.draws, light.requests, light.plate], [0, 1, 0, "rgb(255, 255, 255)"]);
	assert.deepEqual([dark.adds, dark.draws, dark.requests, dark.plate], [0, 1, 0, "rgb(47, 58, 48)"]);
	assert.ok(light.pixel > dark.pixel);
	await page.evaluate(() => { map.style = { ...map.style, sky: "red" }; }).then(() => assert.fail("a wrong colour is refused"), (e) => assert.match(e.message, /no rgb\(…\) colour for "sky"/));

	// the colours are those of mix, but for the three that are ecu's own
	const differ = await page.evaluate(async () => {
		const LAYER = { ground: "background", water: "1-zone-water", landcover: "1-zone-landcover", river: "3-stream-river", boundary: "4-boundary", line: "5-rail-L0", faint: "5-road-tunnel-L0", edge: "5-road-edge", building: "6-building-fill-L0", text: "9-label-text", halo: "9-label-text" };
		const out = [];
		for (const name of ["nightsky", "starlight"]) {
			const ours = (await import(`./ecu/${name}.js`))[name], { layers } = await (await fetch(`https://raw.githubusercontent.com/dwg7/mix/fc450b3/styles/yozora-${name}.json`)).json();
			for (const [key, id] of Object.entries(LAYER)) {
				const { type, paint } = layers.find((l) => l.id === id), theirs = paint[{ background: "background-color", fill: "fill-color", line: "line-color", symbol: key === "halo" ? "text-halo-color" : "text-color" }[type]];
				if (theirs !== ours[key]) out.push([name, key, ours[key], theirs]);
			}
		}
		return out;
	});
	assert.deepEqual(differ, []);

	// the part of the decoder for FastPFOR: read when a tile needs it, and not before
	const late = await page.evaluate(async () => {
		const read = () => performance.getEntriesByType("resource").filter((e) => e.name.endsWith("mlt-fastpfor.js")).length, before = read();
		const { decode } = await import("./ecu/cell.js"), tile = Uint8Array.from(atob("QAEGbGF5ZXIxQAEEBDABAQgAAAAAAAAAgjIBAQgAAAAAAAAAgTMBAQgAAAAAAAAAgxNBBgwAAAAAu+TolgAA5JQ="), (c) => c.charCodeAt(0));
		const both = await Promise.all([1, 2].map(() => decode(tile, () => ({ plane: "building" }))));
		return [before, read(), both.every((f) => f.building0.size === 1)];
	});
	assert.deepEqual(late, [0, 1, true]);

	// another renderer: the page gives a function, here one that wraps ecu's own and is ready later
	const calls = await page.evaluate(async () => {
		const cv = map.canvas, { Ecu } = await import("./ecu/ecu.js"), { Globe } = await import("./ecu/globe.js"), calls = new Set();
		map.close();
		const renderer = async (canvas, again) => new Proxy(new Globe(canvas, again), { get(g, k) { calls.add(k); const v = Reflect.get(g, k, g); return typeof v === "function" ? v.bind(g) : v; } });
		const { yozora } = await import("./bvmap.js");
		window.map = await Ecu.open(cv, ["data/sapporo.equat"], { scale: 10000, yozora, renderer });
		await new Promise((ok) => map.on("settle", ok));
		map.close();
		return [...calls].filter((k) => k !== "then").sort();
	});
	assert.deepEqual(calls, ["add", "close", "draw", "has", "lost"], "all that ecu uses of a renderer");
	assert.deepEqual(noise, []);
	await context.close();
}
await browser.close(); server.close(); rmSync(site, { recursive: true });
console.log("ok, screenshots in " + out);
