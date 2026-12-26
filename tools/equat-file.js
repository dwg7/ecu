// Takes a small .equat file apart and puts one together, in memory. For tools and tests, not for the browser. CC0-1.0.
import { gunzipSync, gzipSync } from "node:zlib";

export const orderOf = (id) => { let k = 0; while (id >= 4 * (4 ** (k + 1) - 1)) k++; return k; };

/** -> { head, meta, tiles: [{ id, bytes }] }. The bytes are as stored (gzip). Files with runs or leaf directories are refused. */
export function unpack(file) {
	const u64 = (o) => Number(file.readBigUInt64LE(o)), part = (o) => gunzipSync(file.subarray(u64(o), u64(o) + u64(o + 8)));
	const dir = part(8), n = [], tiles = [];
	for (let p = 0; p < dir.length;) { let v = 0, m = 1, c; do { c = dir[p++]; v += (c & 127) * m; m *= 128; } while (c > 127); n.push(v); }
	const count = n[0];
	let id = 0, end = 0;
	for (let i = 1; i <= count; i++) {
		id += n[i];
		const length = n[2 * count + i], offset = n[3 * count + i] ? n[3 * count + i] - 1 : end;
		end = offset + length;
		if (n[count + i] !== 1) throw new Error("runs and leaf directories are not supported");
		tiles.push({ id, bytes: file.subarray(u64(56) + offset, u64(56) + end) });
	}
	return { head: Buffer.from(file.subarray(0, 144)), meta: JSON.parse(part(24)), tiles };
}

/** The other way. tiles are sorted by id. The orders are set from the tiles. */
export function pack({ head, meta, tiles }) {
	const bytes = [], varint = (v) => { while (v > 127) { bytes.push((v % 128) | 128); v = Math.floor(v / 128); } bytes.push(v); };
	const minOrder = orderOf(tiles[0].id), maxOrder = orderOf(tiles.at(-1).id), size = tiles.reduce((a, t) => a + t.bytes.length, 0);
	let offset = 0;
	varint(tiles.length);
	tiles.forEach((t, i) => varint(t.id - (i ? tiles[i - 1].id : 0)));
	tiles.forEach(() => varint(1)); tiles.forEach((t) => varint(t.bytes.length)); tiles.forEach((t) => { varint(offset + 1); offset += t.bytes.length; });
	const root = gzipSync(Buffer.from(bytes)), info = gzipSync(JSON.stringify({ ...meta, minOrder, maxOrder }));
	head = Buffer.from(head);
	[144, root.length, 144 + root.length, info.length, 0, 0, 144 + root.length + info.length, size, tiles.length, tiles.length, tiles.length].forEach((v, i) => head.writeBigUInt64LE(BigInt(v), 8 + 8 * i));
	head[0x64] = minOrder; head[0x65] = maxOrder;
	return Buffer.concat([head, root, info, ...tiles.map((t) => t.bytes)]);
}
