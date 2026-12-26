// ecu: draws .equat files, one over the other, on a WebGL2 globe.
// Loading, input and the draw loop follow EqualTiles site/viewer/globe.js and main.js (commit 0d4c923).
// Copyright (c) 2026 Kenji Yoshida. MIT License, see LICENSES/equaltiles-MIT.txt
//
//   const map = await Ecu.open(canvas, ["world.equat", "town.equat"], { scale: 25000, center: [141.35, 43.07] });
//   map.view, map.go({ scale, center }), map.stats, map.on("settle", fn), map.close()

import { Equat } from "./equat.js";
import { Globe } from "./globe.js";
import { covers, decode, paint } from "./cell.js";
import { dial } from "./dial.js";
import { names, namesIn } from "./names.js";
import { GROUND, SKY } from "./nightsky.js";
import { camera, glide, orderFor, outline, pick, roundScale, scaleRange, select, toScreen } from "./view.js";

const LOADS = 8;       // requests at one time
const MARGIN = 64;     // load cells this many px outside the screen: their buildings may reach into it
const REST = 120;      // ms without input before cells are painted again at a new scale
const BUDGET = 12;     // ms of painting per frame

export class Ecu {
	/** urls: .equat files, the first at the bottom. If one cannot be drawn, none is opened.
	 *  options: scale, center: [lon, lat], yozora(layer, props, type) for data that is not in the yozora schema */
	static async open(canvas, urls, options = {}) {
		return new Ecu(canvas, await Promise.all([urls].flat().map((u) => Equat.open(u, !!options.yozora))), options);
	}

	#cells = new Map();     // cell key -> { tiles, done, used }: the finest tile of each file, none under a full cover
	#tiles = new Map();     // tile key -> Promise of a decoded tile
	#paints = new Map();    // cell key -> { cell, tex, scale, dpr, from: Set of tiles, used }
	#shown = [];            // the last complete picture, kept under the new one while that loads
	#names = { order: -1, list: [] };   // the names to show, of one order
	#frame = 0; #timer = 0; #loading = 0; #count = 0; #visible = [];
	#start = 0; #moved = -Infinity; #zoomed = -Infinity; #settled = null; #failed = 0;
	#down = new Map(); #glide = null;   // the fingers on the map; the way left after a flick
	#on = {}; #off = new AbortController();

	constructor(canvas, files, { scale = 25000, center = files.at(-1)?.center, yozora } = {}) {
		if (!files.length) throw new Error("ecu: no .equat file was given.");
		this.canvas = canvas; this.files = files; this.yozora = yozora;
		this.range = scaleRange(Math.min(...files.map((f) => f.minOrder)), Math.max(...files.map((f) => f.maxOrder)));
		this.globe = new Globe(canvas);
		this.brush = document.createElement("canvas");
		this.pen = this.brush.getContext("2d", { alpha: false });
		this.names = names(canvas);
		this.#note();
		this.#input();
		this.go({ scale, center });
	}

	get view() { return { scale: this.at.scale, center: [this.at.lon, this.at.lat] }; }
	/** cells on the screen, requests and bytes since open, ms from the last move to the complete picture (null until then).
	 *  files: the same for each file, bottom first; its cells are those it has a tile for. */
	get stats() {
		const files = this.files.map(({ name, requests, bytes }, i) => ({ name, cells: this.#visible.filter((c) => this.#cells.get(c.key)?.tiles[i]).length, requests, bytes }));
		const sum = (k) => files.reduce((a, f) => a + f[k], 0);
		return { cells: this.#visible.length, requests: sum("requests"), bytes: sum("bytes"), settledMs: this.#settled, files };
	}
	go({ scale = this.at?.scale, center = [this.at.lon, this.at.lat] }) {
		const [lon, lat] = center.map(Number);
		if (![+scale, lon, lat].every(Number.isFinite) || !(scale > 0)) throw new Error("ecu: scale and center must be numbers.");
		this.#glide = null;
		if (this.#failed) { this.#failed = 0; for (const [k, s] of this.#cells) if (s.failed) this.#cells.delete(k); }
		// however the scale changes, wait for a rest before painting again (a linked map gets its scale from a page)
		if (this.at && this.#clamp(+scale) !== this.at.scale) this.#moved = this.#zoomed = performance.now();
		this.at = { scale: this.#clamp(+scale), lon: wrap(lon), lat: Math.max(-89.9, Math.min(89.9, lat)) };
		this.#touch();
	}
	/** events: "draw" (nothing), "settle" (stats), "error" (Error) */
	on(name, fn) { (this.#on[name] ??= []).push(fn); return this; }
	close() {
		this.#off.abort(); this.sizes.disconnect(); this.note.remove(); this.names.close();
		cancelAnimationFrame(this.#frame); clearTimeout(this.#timer);
		for (const p of this.#paints.values()) this.globe.drop(p.tex);
		this.globe.close();
	}

	#emit(name, v) { for (const fn of this.#on[name] ?? []) fn(v); }
	#clamp(s) { return Math.max(this.range[0], Math.min(this.range[1], s)); }
	#touch() { this.#start = performance.now(); this.#settled = null; this.#draw(); }
	#draw() { if (!this.#off.signal.aborted) this.#frame ||= requestAnimationFrame(() => { this.#frame = 0; this.#render(); }); }

	#render() {
		const cv = this.canvas, w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2), gl = this.globe.gl;
		if (!w || !h || gl.isContextLost()) return;
		if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
		const now = performance.now();
		if (this.#glide) this.#slide(now);
		const { scale } = this.at, cam = camera(this.at, w, h), order = orderFor(scale), cells = select(cam, order, MARGIN), on = cells.filter((c) => c.on);
		this.#count++; this.#visible = on;

		for (const c of cells) {
			const s = this.#cells.get(c.key);
			if (s) s.used = this.#count;
			else if (this.#loading < LOADS) this.#load(c);
		}
		const zooming = now - this.#zoomed < REST;   // then there is one more frame, for the names
		let waiting = false, resting = zooming;
		const near = new Map(cells.map((c) => [c.key, c]));
		for (const c of on) {
			const p = this.#paints.get(c.key);
			if (p) p.used = this.#count;
			const from = this.#from(c, near);
			if (!from) { waiting = true; continue; }
			const old = p && (p.scale !== scale || p.dpr !== dpr), all = new Set(from.flat()), fresh = p && [...all].every((t) => p.from.has(t));
			if (fresh && !old) continue;
			if (fresh && now - this.#moved < REST) { resting = true; continue; }
			if (performance.now() - now > BUDGET) { waiting = true; this.#draw(); continue; }
			this.#paint(c, from, all, cam, scale, dpr, p);
		}

		const done = on.every((c) => this.#paints.has(c.key)), list = cells.map((c) => [c, null]);
		if (!done) for (const p of this.#shown) { p.used = this.#count; if (p.tex) list.push([p.cell, p.tex]); }
		const now_ = on.map((c) => this.#paints.get(c.key)).filter(Boolean);
		for (const p of now_) if (p.tex || !done) list.push([p.cell, p.tex]);
		this.globe.draw(cam, list, GROUND, SKY);
		if (done) this.#shown = now_;
		// at a new order the old names stay until the new picture is complete, like the picture itself
		if (done || order === this.#names.order) this.#names = { order, list: cells.flatMap((c) => (this.#cells.get(c.key)?.tiles ?? []).flatMap((t) => (t ? namesIn(t, c) : [])).reverse()) };
		this.names(cam, scale, dpr, this.#names.list, zooming);

		trim(this.#cells, 400, this.#count);
		trim(this.#paints, on.length + 40, this.#count, (p) => this.globe.drop(p.tex));
		if (resting) { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.#draw(), REST); }
		if (!waiting && !resting && !this.#down.size && !this.#glide && !this.#loading && this.#settled === null) {
			this.#settled = Math.round(performance.now() - this.#start);
			this.#emit("settle", this.stats);
		}
		this.#gauge(cells.filter((c) => !this.#cells.get(c.key)?.done).length);
		this.#emit("draw");   // last: the page may call go() here
	}

	/** Read what a cell needs, from the top file down. Under a tile that covers the whole cell nothing is read. */
	#load(c) {
		const s = { tiles: [], done: false, used: this.#count };
		this.#cells.set(c.key, s);
		this.#loading++;
		(async () => {
			for (let i = this.files.length - 1; i >= 0; i--) {
				const t = (s.tiles[i] = await this.#tile(i, c));
				if (t && i && covers(t, c)) break;
			}
		})().catch((e) => {
			// show the ground now, and try again at the next move
			s.failed = true; this.#failed++;
			if (this.#on.error) this.#emit("error", e); else console.error(e);
		}).finally(() => { s.done = true; this.#loading--; this.#draw(); });
	}
	/** The finest tile of file i over a cell, or null */
	async #tile(i, c) {
		const file = this.files[i];
		for (let k = Math.min(c.order, file.maxOrder); k >= file.minOrder; k--) {
			const n = 2 ** (c.order - k), ix = Math.floor(c.ix / n), iy = Math.floor(c.iy / n), key = `${i}/${k}/${c.face}/${ix}/${iy}`;
			if (!this.#tiles.has(key)) {
				const e = await file.find(k, c.face, ix, iy);
				if (!e) continue;
				// another cell may have asked for the same tile while we looked it up
				if (!this.#tiles.has(key)) {
					const t = file.read(e).then((b) => ({ order: k, ix, iy, features: decode(b, this.yozora) }));
					t.catch(() => this.#tiles.delete(key));
					this.#tiles.set(key, t);
					if (this.#tiles.size > 200) this.#tiles.delete(this.#tiles.keys().next().value);
				}
			}
			return this.#tiles.get(key);
		}
		return null;
	}

	/** The tiles to paint a cell from, one list per file: its own, and those of the neighbours on this face that are loaded too.
	 *  null: not all here yet. */
	#from(c, near) {
		const around = [];
		for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
			const key = `${c.order}/${c.face}/${c.ix + dx}/${c.iy + dy}`;
			if (!near.has(key)) continue;
			const s = this.#cells.get(key);
			if (!s?.done) return null;
			around.push(s.tiles);
		}
		const own = this.#cells.get(c.key).tiles;
		// a tile of another order would cover this cell a second time
		return this.files.map((_, i) => own[i] ? [...new Set(around.map((t) => t[i]).filter((t) => t?.order === own[i].order))] : []);
	}

	#paint(c, from, all, cam, scale, dpr, old) {
		let tex = old?.tex ?? null;
		if (all.size) {
			// the cell's x and y edges on the screen
			const s = outline(c).map((P) => toScreen(cam, P)), x = [s[3][0] - s[7][0], s[3][1] - s[7][1]], y = [s[5][0] - s[1][0], s[5][1] - s[1][1]];
			const N = Math.max(16, Math.min(2048, Math.ceil(Math.max(Math.hypot(...x), Math.hypot(...y)) * dpr)));
			const det = (x[0] * y[1] - x[1] * y[0]) / N;
			this.brush.width = this.brush.height = N;
			paint(this.pen, N, c, from, [y[1] / det, -x[1] / det, -y[0] / det, x[0] / det], scale, `rgb(${GROUND})`);
			tex = this.globe.upload(this.brush, tex ?? undefined);
		}
		// the same object again: #shown may hold it too, and only one of the two would be kept from trim
		this.#paints.set(c.key, Object.assign(old ?? {}, { cell: c, tex, scale, dpr, from: all, used: this.#count }));
	}

	/** Over the canvas: the numbers (open with the dial), the dial, the scale button, the attribution */
	#note() {
		// plates with no light through them: names of the map lie under them
		const plate = ";width:fit-content;border-radius:4px;background:rgb(" + GROUND + ")", box = (this.note = document.createElement("div")), parent = this.canvas.parentElement;
		if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
		box.className = "ecu-note";
		box.style.cssText = "position:absolute;left:0;right:0;bottom:0;padding:6px 8px;font:10px/1.5 system-ui,sans-serif;color:rgb(176,184,177);pointer-events:none";
		this.gauge = box.appendChild(document.createElement("div"));
		this.gauge.style.cssText = "padding:4px 8px;white-space:pre-line;font-variant-numeric:tabular-nums" + plate;
		this.gauge.hidden = true;
		const row = box.appendChild(document.createElement("div"));
		// the size of MapLibre's NavigationControl: 29 px, one plate, a thin line between the buttons. The colours stay under those of the map
		row.style.cssText = "display:flex;margin:6px 0;box-shadow:0 0 0 1px rgba(255,255,255,.12)" + plate;
		const button = (onclick) => {
			const b = row.appendChild(document.createElement("button"));
			b.type = "button"; b.onclick = onclick;
			b.style.cssText = "pointer-events:auto;cursor:pointer;height:29px;min-width:29px;padding:0;border:0;border-radius:4px;background:none;color:inherit;font:12px system-ui,sans-serif;font-variant-numeric:tabular-nums";
			return b;
		};
		this.dial = dial(button((e) => { e.currentTarget.ariaExpanded = !(this.gauge.hidden = !this.gauge.hidden); this.#draw(); }));
		this.button = button(() => this.go({ scale: roundScale(this.at.scale) }));
		this.button.title = "Go to the nearest round scale";
		this.button.style.cssText += "padding:0 8px;border-left:1px solid rgba(255,255,255,.12);border-radius:0 4px 4px 0";
		// some bundles write their attribution as HTML: show its text only
		const credit = box.appendChild(document.createElement("div"));
		credit.style.cssText = "padding:0 8px" + plate;
		for (const a of new Set(this.files.map((f) => f.attribution))) credit.appendChild(document.createElement("div")).textContent = new DOMParser().parseFromString(a, "text/html").body.textContent;
		this.canvas.nextSibling.after(box);
	}
	#gauge(waiting) {
		this.dial(waiting, this.#failed);
		this.button.textContent = "1:" + Math.round(this.at.scale).toLocaleString("en");
		if (this.gauge.hidden) return;
		const { settledMs, files, ...sum } = this.stats;
		const row = (s) => `${s.cells} cells · ${s.requests} requests · ${Math.round(s.bytes / 1000).toLocaleString("en")} kB`;
		this.gauge.textContent = [`${row(sum)} · ${settledMs ?? "…"} ms`, ...(files.length > 1 ? files.map((f) => `${f.name} · ${row(f)}`).reverse() : [])].join("\n");
	}

	/** Move the ground under px (x0, y0) to px (x1, y1), and multiply the scale by f */
	#drag(x0, y0, x1, y1, f = 1) {
		const { clientWidth: w, clientHeight: h } = this.canvas, a = pick(camera(this.at, w, h), x0, y0), scale = this.#clamp(this.at.scale * f);
		const b = pick(camera({ ...this.at, scale }, w, h), x1, y1);
		this.#moved = performance.now();
		this.go({ scale, center: a && b ? [this.at.lon + wrap(a[0] - b[0]), this.at.lat + a[1] - b[1]] : undefined });
	}
	/** One frame of a glide: fast first, then slower, and at the end nothing runs */
	#slide(now) {
		const g = this.#glide, t = Math.min(1, (now - g.start) / g.ms), k = 1 - (1 - t) ** 3, x = this.canvas.clientWidth / 2, y = this.canvas.clientHeight / 2;
		this.#drag(x, y, x + g.x * (k - g.k), y + g.y * (k - g.k));
		g.k = k;
		if (t < 1) this.#glide = g;   // go() has stopped it
	}
	#input() {
		let track = null;   // the last moves of one finger; none after a pinch
		const cv = this.canvas, down = this.#down, signal = this.#off.signal;
		const listen = (name, fn) => cv.addEventListener(name, fn, { signal, passive: false });
		cv.style.touchAction = "none";
		listen("pointerdown", (e) => {
			cv.setPointerCapture(e.pointerId); down.set(e.pointerId, [e.offsetX, e.offsetY]);
			track = down.size === 1 ? [[e.timeStamp, e.offsetX, e.offsetY]] : null;
			this.#glide = null;
		});
		listen("pointermove", (e) => {
			const p = down.get(e.pointerId), q = [e.offsetX, e.offsetY];
			if (!p) return;
			down.set(e.pointerId, q);
			if (track?.push([e.timeStamp, ...q]) > 32) track.shift();
			if (down.size === 1) this.#drag(...p, ...q);
			else if (down.size === 2) {
				const o = [...down].find(([id]) => id !== e.pointerId)[1], mid = (r) => [(r[0] + o[0]) / 2, (r[1] + o[1]) / 2], far = (r) => Math.max(1, Math.hypot(r[0] - o[0], r[1] - o[1]));
				this.#drag(...mid(p), ...mid(q), far(p) / far(q));
			}
		});
		for (const name of ["pointerup", "pointercancel"]) listen(name, (e) => {
			if (!down.delete(e.pointerId) || down.size) return;
			const g = name === "pointerup" && track && !matchMedia("(prefers-reduced-motion: reduce)").matches && glide(track, e.timeStamp);
			if (g) this.#glide = { ...g, start: performance.now(), k: 0 };
			this.#touch();
		});
		listen("wheel", (e) => { e.preventDefault(); this.#drag(e.offsetX, e.offsetY, e.offsetX, e.offsetY, Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.002))); });
		listen("dblclick", (e) => this.#drag(e.offsetX, e.offsetY, e.offsetX, e.offsetY, 0.5));
		listen("webglcontextlost", (e) => e.preventDefault());
		listen("webglcontextrestored", () => { this.globe = new Globe(cv); this.#paints.clear(); this.#shown = []; this.#touch(); });
		this.sizes = new ResizeObserver(() => this.#touch());
		this.sizes.observe(cv);
	}
}

const wrap = (lon) => (lon >= -180 && lon < 180 ? lon : ((lon + 540) % 360 + 360) % 360 - 180);
/** Forget the oldest entries that this frame did not use */
function trim(map, max, frame, drop) {
	if (map.size <= max) return;
	for (const [k, v] of [...map].filter(([, v]) => v.used < frame).sort((a, b) => a[1].used - b[1].used).slice(0, map.size - max)) { drop?.(v); map.delete(k); }
}
