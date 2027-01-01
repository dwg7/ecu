import test from "node:test";
import assert from "node:assert/strict";
import { installGestures } from "../src/gestures.js";
import { camera, pick } from "../src/view.js";

// A fake page: host (capture listeners) > canvas, and a map with
// only what the module may know: view, go, body. Reduced motion
// is on, so zooms land at once and ratios are exact.
function rig() {
	globalThis.matchMedia = () => ({ matches: true });
	globalThis.requestAnimationFrame = () => 1;
	globalThis.cancelAnimationFrame = () => {};
	const host = new EventTarget();
	const canvas = { parentElement: host, clientWidth: 900, clientHeight: 700,
		getBoundingClientRect: () => ({ left: 0, top: 0 }) };
	const map = { view: { scale: 89000, center: [140.81147, 42.82663] },
		go({ scale, center }) { this.view = { scale, center }; } };
	const g = installGestures(canvas, map);
	const fire = (type, id, x, y, t, pointerType = "touch") => {
		const e = new Event(type, { cancelable: true });
		Object.assign(e, { pointerId: id, clientX: x, clientY: y, pointerType });
		Object.defineProperty(e, "target", { value: canvas });
		Object.defineProperty(e, "timeStamp", { value: t });
		let stopped = false;
		e.stopPropagation = () => { stopped = true; };
		host.dispatchEvent(e);
		return { stopped, prevented: e.defaultPrevented };
	};
	const tap = (id, x, y, t) => { fire("pointerdown", id, x, y, t); fire("pointerup", id, x, y, t + 80); };
	// The ground under (x, y) in the current view.
	const under = (x, y) => pick(camera(
		{ scale: map.view.scale, lon: map.view.center[0], lat: map.view.center[1] },
		900, 700, map.body), x, y);
	return { host, canvas, map, g, fire, tap, under };
}

test("double-tap halves the scale denominator, anchored at the tap", () => {
	const { map, g, tap, under } = rig();
	const before = under(600, 200);
	tap(1, 600, 200, 0);
	tap(2, 600, 200, 200);
	assert.equal(map.view.scale, 44500);
	assert.equal(g.stats.doubleTap, 1);
	const after = under(600, 200);
	assert.ok(Math.abs(after[0] - before[0]) < 1e-5 && Math.abs(after[1] - before[1]) < 1e-5,
		`${before} -> ${after}`);
});

test("tap then drag up zooms in, down zooms out, monotonic and anchored", () => {
	for (const [dy, want] of [[-150, Math.exp(-144 * 0.0045)], [150, Math.exp(144 * 0.0045)]]) {
		const { map, g, fire, tap, under } = rig();
		const before = under(450, 350);
		tap(1, 450, 350, 0);
		fire("pointerdown", 2, 450, 350, 200);
		let last = map.view.scale;
		for (let i = 1; i <= 5; i++) {
			fire("pointermove", 2, 450, 350 + (dy * i) / 5, 200 + i * 30);
			assert.ok(dy < 0 ? map.view.scale < last : map.view.scale > last, "monotonic");
			last = map.view.scale;
		}
		fire("pointerup", 2, 450, 350 + dy, 400);
		assert.ok(Math.abs(map.view.scale / 89000 - want) < 1e-12, `${map.view.scale}`);
		assert.equal(g.stats.tapDrag, 1);
		assert.equal(g.stats.doubleTap, 0);
		const after = under(450, 350);
		assert.ok(Math.abs(after[0] - before[0]) < 1e-5 && Math.abs(after[1] - before[1]) < 1e-5);
	}
});

test("two-finger tap doubles the scale denominator around the middle", () => {
	const { map, g, fire, under } = rig();
	const before = under(450, 350);
	fire("pointerdown", 1, 400, 350, 0);
	fire("pointerdown", 2, 500, 350, 30);
	fire("pointerup", 1, 400, 350, 120);
	fire("pointerup", 2, 500, 350, 140);
	assert.equal(map.view.scale, 178000);
	assert.equal(g.stats.twoFingerTap, 1);
	const after = under(450, 350);
	assert.ok(Math.abs(after[0] - before[0]) < 1e-5 && Math.abs(after[1] - before[1]) < 1e-5);
});

test("ordinary touches and the mouse pass through to the core untouched", () => {
	const { map, fire } = rig();
	// A drag (pan) and a pinch: never stopped, never prevented.
	for (const [type, id, x, y, t] of [
		["pointerdown", 1, 300, 300, 0], ["pointermove", 1, 380, 320, 50],
		["pointerdown", 2, 500, 300, 60], ["pointermove", 2, 560, 300, 90],
		["pointerup", 1, 380, 320, 120], ["pointerup", 2, 560, 300, 130]]) {
		const r = fire(type, id, x, y, t);
		assert.deepEqual(r, { stopped: false, prevented: false }, type);
	}
	assert.equal(map.view.scale, 89000); // the module moved nothing
	// Mouse double-tap timing is not a gesture here; dblclick is the core's.
	fire("pointerdown", 3, 450, 350, 1000, "mouse");
	fire("pointerup", 3, 450, 350, 1080, "mouse");
	const r = fire("pointerdown", 3, 450, 350, 1200, "mouse");
	assert.equal(r.stopped, false);
	assert.equal(fire("dblclick", 3, 450, 350, 1280, "mouse").stopped, false);
});

test("the dblclick echo of a double-tap is swallowed once", () => {
	const { fire, tap } = rig();
	tap(1, 450, 350, 0);
	tap(2, 450, 350, 200);
	assert.equal(fire("dblclick", 9, 450, 350, 300).stopped, true);
	assert.equal(fire("dblclick", 9, 450, 350, 400).stopped, false);
});

test("dispose removes the listeners", () => {
	const { map, g, tap } = rig();
	g.dispose();
	tap(1, 450, 350, 0);
	tap(2, 450, 350, 200);
	assert.equal(map.view.scale, 89000);
	assert.deepEqual(g.stats, { doubleTap: 0, tapDrag: 0, twoFingerTap: 0 });
});
