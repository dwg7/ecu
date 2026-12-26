import test from "node:test";
import assert from "node:assert/strict";
import { SIDE0, ecef, ecefToLonLat, faceToLonLat, interleave, lonLatToFace } from "../src/hpx.js";

// lon, lat, face, ix, iy, NESTED number at order 14, written by the EqualTiles viewer's own hpx.js (0d4c923)
const KNOWN = [
	[141.3508,43.0687,1,9503,7242,380707293],
	[24.746,59.4395,0,8688,13465,237098882],
	[0,0,4,8192,8192,1275068416],
	[-75,-12,7,8378,2917,1955229030],
	[179.9,66,1,16374,8016,402618132],
	[-135,89,2,16208,16208,805253888],
	[100,-70,9,777,6219,2458198219],
];

test("cells agree with EqualTiles", () => {
	for (const [lon, lat, face, ix, iy, nested] of KNOWN) {
		const f = lonLatToFace(lon, lat), n = 2 ** 14;
		assert.deepEqual([f.face, Math.floor(f.x * n), Math.floor(f.y * n)], [face, ix, iy]);
		assert.equal(face * 4 ** 14 + interleave(ix, iy), nested);
	}
	assert.ok(Math.abs(SIDE0 - 6519621.80475274) < 1e-6);
});

test("face coordinates and ECEF go there and back", () => {
	for (const [lon, lat] of KNOWN) {
		const f = lonLatToFace(lon, lat), [lo, la] = faceToLonLat(f.face, f.x, f.y), [x, y] = ecefToLonLat(ecef(lo, la));
		assert.ok(Math.abs(x - lon) < 1e-9 && Math.abs(y - lat) < 1e-9, `${lon} ${lat} -> ${x} ${y}`);
	}
});
