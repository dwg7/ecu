import test from "node:test";
import assert from "node:assert/strict";
import { createReliefScheduler } from "../src/relief-scheduler.js";

// A driver whose tiles never land: queued jobs stay queued, so the
// test reads standing (pending vs prefetchPending) only.
const hanging = () => createReliefScheduler({
	gl: { deleteTexture() {} },
	driver: { tile: () => new Promise(() => {}) },
});
const tile = (prefetch) => ({
	order: 9, face: 1, ix: 100, iy: 200,
	scaleDenominator: 89000, prefetch,
});

test("a prefetch job panned into view becomes visible work", () => {
	const s = hanging();
	s.request([tile(true)]);            // margin cell, prefetch only
	assert.equal(s.pending, 0);
	assert.equal(s.stats().prefetchPending, 1);
	s.request([tile(false)]);           // pan: same tile now visible
	assert.equal(s.pending, 1);         // was 0: pump never started,
	assert.equal(s.stats().prefetchPending, 0); // neighbour never loaded
	s.close();
});

test("a visible job panned out to the margin leaves pending", () => {
	const s = hanging();
	s.request([tile(false)]);
	assert.equal(s.pending, 1);
	s.request([tile(true)]);
	assert.equal(s.pending, 0);
	assert.equal(s.stats().prefetchPending, 1);
	s.close();
});
