// Makes a smaller .equat out of the sample, to try two files on each other. For the tests only. CC0-1.0.
import { gunzipSync, gzipSync } from "node:zlib";
import { faceToLonLat, interleave, lonLatToFace } from "../src/hpx.js";

const orderOf = (id) => { let k = 0; while (id >= 4 * (4 ** (k + 1) - 1)) k++; return k; };

/** Keep the tiles for which keep(order, nested number) is true */
export function cut(file, minOrder, maxOrder, keep = () => true, attribution) {
	const u64 = (o) => Number(file.readBigUInt64LE(o)), part = (o) => gunzipSync(file.subarray(u64(o), u64(o) + u64(o + 8)));
	const dir = part(8), n = [], out = [];
	for (let p = 0; p < dir.length;) { let v = 0, m = 1, c; do { c = dir[p++]; v += (c & 127) * m; m *= 128; } while (c > 127); n.push(v); }
	const count = n[0], data = [];
	let id = 0, end = 0, size = 0;
	for (let i = 1; i <= count; i++) {
		id += n[i];
		const length = n[2 * count + i], offset = n[3 * count + i] ? n[3 * count + i] - 1 : end, order = orderOf(id);
		end = offset + length;
		if (n[count + i] !== 1) throw new Error("runs are not supported");
		if (order < minOrder || order > maxOrder || !keep(order, id - 4 * (4 ** order - 1))) continue;
		out.push({ id, length, offset: size }); size += length;
		data.push(file.subarray(u64(56) + offset, u64(56) + end));
	}
	const bytes = [], varint = (v) => { while (v > 127) { bytes.push((v % 128) | 128); v = Math.floor(v / 128); } bytes.push(v); };
	varint(out.length);
	out.forEach((e, i) => varint(e.id - (i ? out[i - 1].id : 0)));
	out.forEach(() => varint(1)); out.forEach((e) => varint(e.length)); out.forEach((e) => varint(e.offset + 1));
	const root = gzipSync(Buffer.from(bytes)), meta = gzipSync(JSON.stringify({ ...JSON.parse(part(24)), minOrder, maxOrder, ...(attribution && { attribution }) }));
	const head = Buffer.from(file.subarray(0, 144));
	[144, root.length, 144 + root.length, meta.length, 0, 0, 144 + root.length + meta.length, size, out.length, out.length, out.length].forEach((v, i) => head.writeBigUInt64LE(BigInt(v), 8 + 8 * i));
	head[0x64] = minOrder; head[0x65] = maxOrder;
	return Buffer.concat([head, root, meta, ...data]);
}

/** Orders 11 and 12 of the sample as the wide map, and 13 and 14 under the 2 × 2 order 13 cells at Sapporo Station as the town. center: the middle of the town. */
export function pair(file) {
	const f = lonLatToFace(141.3508, 43.0687), n = 2 ** 13, ix = Math.floor(f.x * n), iy = Math.floor(f.y * n);
	const town = new Set([0, 1, 2, 3].map((i) => f.face * 4 ** 13 + interleave(ix - (i & 1), iy - (i >> 1))));
	return { center: faceToLonLat(f.face, ix / n, iy / n).map((v) => v * 180 / Math.PI), wide: cut(file, 11, 12, undefined, "Wide map (test)"), town: cut(file, 13, 14, (k, npix) => town.has(Math.floor(npix / 4 ** (k - 13)))) };
}
