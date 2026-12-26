// Turns a small MVT .equat of dwg7/mix into MLT, cell by cell: the same cells, the same coordinates. CC0-1.0.
// Only the attributes that ecu reads are kept. A stopgap for the demo until mix publishes MLT (documents/notes/mix-requests.md).
// Usage: node tools/to-mlt.js <built checkout of hfu/equat> <in.equat> <out.equat> <attribution>
//   (in that checkout: npm ci && npx tsc -b packages/core packages/reader packages/writer packages/bake)
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { faceToLonLat } from "../src/hpx.js";
import { orderOf, pack, unpack } from "./equat-file.js";

const KEEP = ["class", "rank", "level", "state", "name"];   // the plane is the name of the layer
const [equat, from, to, attribution] = process.argv.slice(2);
if (!attribution) throw new Error("usage: node tools/to-mlt.js <hfu/equat> <in.equat> <out.equat> <attribution>");
const load = (f) => import(pathToFileURL(resolve(equat, "packages/bake/dist", f)).href);
const [{ decodeSourceTile }, { encodeCell }] = [await load("decode.js"), await load("encode.js")];

const { head, meta, tiles } = unpack(readFileSync(from));
if (head[0x63] !== 1) throw new Error("the input is not MVT");
const pick = (p) => Object.fromEntries(KEEP.filter((k) => k in p).map((k) => [k, p[k]]));
const out = tiles.map(({ id, bytes }) => ({ id, bytes: gzipSync(encodeCell(decodeSourceTile(gunzipSync(bytes), "mvt").map((l) => ({
	name: l.name, extent: l.extent, features: l.features.map((f) => ({ type: f.kind, parts: f.parts, props: pick(f.props) })),
}))), { level: 9 }) }));

// the header of these files says "the whole world", so the box and the middle come from the coarsest cells
const box = [Infinity, Infinity, -Infinity, -Infinity], order = orderOf(tiles[0].id), n = 2 ** order;
for (const { id } of tiles.filter((t) => orderOf(t.id) === order)) {
	const npix = id - 4 * (4 ** order - 1), nested = npix % 4 ** order, face = Math.floor(npix / 4 ** order);
	let ix = 0, iy = 0;
	for (let b = 0; b < order; b++) { const two = Math.floor(nested / 4 ** b) % 4; ix += (two & 1) * 2 ** b; iy += (two >> 1) * 2 ** b; }
	for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
		const p = faceToLonLat(face, (ix + dx) / n, (iy + dy) / n).map((v) => v * 180 / Math.PI);
		for (const i of [0, 1]) { box[i] = Math.min(box[i], p[i]); box[i + 2] = Math.max(box[i + 2], p[i]); }
	}
}
const deg = (o, v) => head.writeInt32LE(Math.round(v * 1e7), o);
box.forEach((v, i) => deg(0x66 + 4 * i, v));
deg(0x77, (box[0] + box[2]) / 2); deg(0x7b, (box[1] + box[3]) / 2);
head[0x63] = 6; head[0x76] = order;

const { made, source, layers, extent, lat, ellipsoid } = meta;
writeFileSync(to, pack({ head, tiles: out, meta: {
	attribution, made, source, layers, format: "mlt", extent, lat, ellipsoid,
	vector_layers: meta.vector_layers.map((l) => ({ ...l, fields: pick(l.fields) })),
} }));
console.log(`${to}: ${out.length} tiles, orders ${order} to ${orderOf(tiles.at(-1).id)}, middle ${((box[0] + box[2]) / 2).toFixed(4)}, ${((box[1] + box[3]) / 2).toFixed(4)}`);
