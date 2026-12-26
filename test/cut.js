// Makes a smaller .equat out of the sample, to try two files on each other. For the tests only. CC0-1.0.
import { faceToLonLat, interleave, lonLatToFace } from "../src/hpx.js";
import { orderOf, pack, unpack } from "../tools/equat-file.js";

/** Keep the tiles for which keep(order, nested number) is true */
export function cut(file, minOrder, maxOrder, keep = () => true, attribution) {
	const { head, meta, tiles } = unpack(file);
	return pack({ head, meta: { ...meta, ...(attribution && { attribution }) }, tiles: tiles.filter(({ id }) => {
		const order = orderOf(id);
		return order >= minOrder && order <= maxOrder && keep(order, id - 4 * (4 ** order - 1));
	}) });
}

/** Orders 11 and 12 of the sample as the wide map, and 13 and 14 under the 2 × 2 order 13 cells at Sapporo Station as the town. center: the middle of the town. */
export function pair(file) {
	const f = lonLatToFace(141.3508, 43.0687), n = 2 ** 13, ix = Math.floor(f.x * n), iy = Math.floor(f.y * n);
	const town = new Set([0, 1, 2, 3].map((i) => f.face * 4 ** 13 + interleave(ix - (i & 1), iy - (i >> 1))));
	return { center: faceToLonLat(f.face, ix / n, iy / n).map((v) => v * 180 / Math.PI), wide: cut(file, 11, 12, undefined, "Wide map (test)"), town: cut(file, 13, 14, (k, npix) => town.has(Math.floor(npix / 4 ** (k - 13)))) };
}
