import test from "node:test";
import assert from "node:assert/strict";
import { CELL, PX, camera, glide, orderFor, outline, pick, roundScale, scaleRange, select, toScreen } from "../src/view.js";
import { turn } from "../src/dial.js";
import { SIDE0, ecef, lonLatToFace } from "../src/hpx.js";

const near = (a, b, d) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`);

test("the middle of the view has the asked scale, at any window height and latitude", () => {
	for (const h of [300, 844, 2000]) for (const lat of [0, 43, 80]) {
		const cam = camera({ scale: 25000, lon: 10, lat }, 800, h), r = Math.PI / 180;
		const a = pick(cam, 390, h / 2), b = pick(cam, 410, h / 2), A = ecef(a[0] * r, a[1] * r), B = ecef(b[0] * r, b[1] * r);
		near(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) / 20, 25000 * PX, 0.001);
	}
});

test("pick and toScreen are inverse", () => {
	for (const scale of [200, 1e4, 1e7]) {
		const cam = camera({ scale, lon: 141.35, lat: 43.07 }, 1280, 800), [lon, lat] = pick(cam, 700, 300), r = Math.PI / 180;
		const [x, y] = toScreen(cam, ecef(lon * r, lat * r));
		near(x, 700, 0.01); near(y, 300, 0.01);
	}
});

test("a cell is half to one CELL wide, at every scale", () => {
	for (let s = 100; s < 9e7; s *= 1.1) {
		const px = SIDE0 / 2 ** orderFor(s) / (s * PX);
		assert.ok(px >= CELL / 2 - 1e-6 && px < CELL + 1e-6, `${s}: ${px}`);
	}
	const [fine, coarse] = scaleRange(11, 14);
	assert.equal(orderFor(coarse), 11);
	assert.equal(orderFor(fine), 18);
});

test("the cells cover the screen, also over the edges and corners of faces", () => {
	for (const [lon, lat] of [[141.35, 43.07], [0, 41.8103], [90, 60], [45, 0.001], [180, 41.81], [12, 89.9], [-30, -75], [0, 0]]) for (const scale of [5000, 3e5]) {
		const cam = camera({ scale, lon, lat }, 1280, 800), order = orderFor(scale), keys = new Set(select(cam, order).map((c) => c.key));
		for (let x = 1; x < 1280; x += 60) for (let y = 1; y < 800; y += 57) {
			const f = lonLatToFace(...pick(cam, x, y)), n = 2 ** order;
			assert.ok(keys.has(`${order}/${f.face}/${Math.floor(f.x * n)}/${Math.floor(f.y * n)}`), `${lon} ${lat} 1:${scale} at ${x},${y}`);
		}
	}
});

test("cells on the screen are marked, the margin is not", () => {
	const cam = camera({ scale: 10000, lon: 141.35, lat: 43.07 }, 1280, 800), cells = select(cam, orderFor(10000), 64), on = cells.filter((c) => c.on);
	assert.deepEqual(new Set(on.map((c) => c.key)), new Set(select(cam, orderFor(10000)).map((c) => c.key)));
	assert.ok(on.length < cells.length);
	assert.equal(outline(on[0]).length, 9);
});

test("the nearest round scale is 1, 2, 2.5 or 5 times a power of ten", () => {
	for (const [s, r] of [[25000, 25000], [23456, 25000], [22000, 20000], [36000, 50000], [35000, 25000], [8000, 10000], [174, 200], [1000, 1000]]) assert.equal(roundScale(s), r);
});

test("a flick glides as in MapLibre, and a hand that rests does not", () => {
	const moves = (px, n = 10) => Array.from({ length: n }, (_, i) => [i * 10, i * px, 0]);   // px each 10 ms
	const g = glide(moves(10), 90);   // 1,000 px/s: 300 px/s goes on, and stops in 0.4 s
	near(g.x, 60, 1e-9); near(g.ms, 400, 1e-9); assert.equal(g.y, 0);
	near(glide(moves(-500), 90).x, -(1400 ** 2) / 1500, 1e-6);   // never faster than 1,400 px/s
	assert.ok(glide(moves(10), 140).x < 60 / 2, "a short rest makes it slower");
	for (const [track, now] of [[moves(10), 300], [[], 0], [[[0, 5, 5]], 9], [[[0, 5, 5], [9, 5, 5]], 9]]) assert.equal(glide(track, now), null);
});

test("the needle goes from rest to full scale, and stops there", () => {
	assert.deepEqual([turn(0), turn(100), turn(500)], [0, 180, 180]);
	assert.ok(turn(20) > 110 && turn(20) < 125);
});

test("the horizon clamp's c stays under 1 at overzoom, at any latitude (56)", () => {
	// u_r is the surface radius at the centre: length(u_core) - cam.high.
	// body.a was past the surface at mid latitudes and sqrt(1-c*c) went NaN.
	for (const lat of [0, 42.82663, 80, -42.82663]) for (const scale of [347, 650, 25000, 20000000]) {
		const cam = camera({ scale, lon: 140.81147, lat }, 390, 700);
		const d = Math.hypot(...cam.C), c = (d - cam.high) / d;
		assert.ok(c < 1 && Number.isFinite(Math.sqrt(1 - c * c)), `${lat} 1:${scale} c=${c}`);
	}
	const cam = camera({ scale: 650, lon: 140.81147, lat: 42.82663 }, 390, 700);
	assert.ok(cam.body.a / Math.hypot(...cam.C) > 1);   // the old u_r, for the record
});
