import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { createDecoder, parseHpxd } from "../src/hpxd.js";
import { orderForScale } from "../src/relief-order.js";
import { haloWidth, radiusForScale, tileJacobian } from "../src/relief-grid.js";

// One root tile, no prediction: heights are the residuals, zigzag varints.
function rootTile(version, heights, width, extra = []) {
	const bytes = [0x48, 0x44, version, 0, 0, width & 255, width >> 8, ...extra];
	for (const h of heights) {
		let v = h >= 0 ? 2 * h : -2 * h - 1;
		do { bytes.push((v & 127) | (v > 127 ? 128 : 0)); v = Math.floor(v / 128); } while (v);
	}
	return new Uint8Array(deflateRawSync(Uint8Array.from(bytes)));
}

test("hpxd v1 and v3 root tiles decode; an unknown version is refused", async () => {
	const heights = [0, 10, -20, 300];
	for (const [version, extra, step] of [[1, [], 1], [3, [0, 1], 1], [3, [-2, 2], 0.25]]) {
		const tile = rootTile(version, heights, 2, extra);
		assert.equal(parseHpxd(inflateRawSync(tile)).version, version);
		const dec = createDecoder({ read: async () => tile, rootOrder: 0 });
		const got = await dec.heights(0, 0, 0, 1);
		assert.deepEqual([...got.data], heights.map((h) => h * step));
	}
	assert.throws(() => parseHpxd(inflateRawSync(rootTile(9, heights, 2))), /unknown version 9/);
});

test("a missing tile stretches its ancestor; a held order is read", async () => {
	const tile = rootTile(3, [0, 10, -20, 300], 2, [0, 2]);
	const dec = createDecoder({
		read: async (face, order) => (order === 0 ? tile : null),
		minOrder: 0, rootOrder: 0, orderStep: 2,
	});
	const stretched = await dec.heights(1, 0, 0, 1);   // order 1 is not held
	assert.ok(stretched && stretched.data.length === 4);
});

test("relief order follows the scale, and the halo covers the radius", () => {
	assert.ok(orderForScale(89000).order < orderForScale(11000).order);
	assert.equal(orderForScale(89000, { density: 1 }).order, orderForScale(89000).order + 1);
	const { radiusM } = radiusForScale(89000, 9);
	assert.ok(haloWidth(radiusM, tileJacobian(1, 9, 292, 227)) > 0);
});

test("hpxd v2 step, a mask, and the width cap", async () => {
	// v2: div 4, so residuals are quarters of a metre
	const tile = rootTile(2, [0, 10, -20, 300], 2, [4]);
	const dec = createDecoder({ read: async () => tile, rootOrder: 0 });
	assert.deepEqual([...(await dec.heights(0, 0, 0, 1)).data], [0, 2.5, -5, 75]);
	// masked v1, width 4: only the valid pixels carry residuals
	const bytes = [0x48, 0x44, 1, 1, 0, 4, 0, 0b10101010, 0b01010101];
	for (let k = 0; k < 8; k++) bytes.push(2 * (k + 1));   // zigzag of 1..8
	const masked = parseHpxd(Uint8Array.from(bytes));
	assert.equal(masked.valid.reduce((a, b) => a + b, 0), 8);
	assert.deepEqual([...masked.q], [1, 2, 3, 4, 5, 6, 7, 8]);
	assert.throws(() => parseHpxd(Uint8Array.from([0x48, 0x44, 1, 0, 0, 0, 32])), /width 8192/);
});
