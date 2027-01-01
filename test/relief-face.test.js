// Face-boundary halo: edge maps, neighbour tiles, resampled seam.
import { test } from "node:test";
import assert from "node:assert/strict";
import { edgeMap, neighbourTile, assembleHaloFace, planResample, applyResample, isRotated } from "../src/relief-face.js";
import { faceToLonLat as gridFaceToLonLat, jacobianAt, diagonalJacobians, AUTHALIC_R } from "../src/relief-grid.js";
import { faceToLonLat, lonLatToFace } from "../src/hpx.js";
import { elevationGrid } from "../src/relief-elevation.js";
import { tileJacobian } from "../src/relief-grid.js";

const TILE = 512, ORDER = 9, H = 15;

test("edge maps agree with stepping across all 48 edges", () => {
  const R2D = 180 / Math.PI;
  const ll = (face, x, y) => { const [lon, lat] = faceToLonLat(face, x, y); return [lon * R2D, lat * R2D]; };
  let bad = 0, total = 0;
  for (let face = 0; face < 12; face++)
    for (const [dir, x, y, dx, dy] of [['E',1,.5,1,0],['W',0,.5,-1,0],['N',.5,1,0,1],['S',.5,0,0,-1]])
      for (const t of [.05, .25, .5, .75, .95]) {
        const px = dx ? x : t, py = dy ? y : t, e = 1e-6, inset = 1e-4;
        const ix = px - dx * inset, iy = py - dy * inset;
        const [lon0, lat0] = ll(face, px, py), [lona, lata] = ll(face, ix, iy);
        const [lonx, latx] = ll(face, ix + e, iy), [lony, laty] = ll(face, ix, iy + e);
        const wrap = d => d > 180 ? d - 360 : d < -180 ? d + 360 : d;
        const dlon = wrap(lonx - lona) / e * dx + wrap(lony - lona) / e * dy;
        const dlat = (latx - lata) / e * dx + (laty - lata) / e * dy;
        const n = lonLatToFace(lon0 + dlon * 1e-4, lat0 + dlat * 1e-4);
        const m = edgeMap(face, dir);
        const mx = m.M[0][0] * px + m.M[0][1] * py + m.T[0];
        const my = m.M[1][0] * px + m.M[1][1] * py + m.T[1];
        const err = Math.max(Math.abs(n.x - Math.min(1, Math.max(0, mx))),
                             Math.abs(n.y - Math.min(1, Math.max(0, my))));
        total++; if (n.face !== m.face || err > 0.01) bad++;
      }
  assert.equal(bad, 0, `${total - bad}/${total}`);
});

test("neighbourTile crosses edges, corner diagonal is null", () => {
  const e = neighbourTile(1, ORDER, 511, 256, 1, 0);
  assert.deepEqual([e.face, e.ix, e.iy], [2, 256, 511]);
  assert.ok(isRotated(e.M));
  const p = neighbourTile(5, ORDER, 511, 256, 1, 0);
  assert.deepEqual([p.face, p.ix, p.iy], [1, 0, 256]);
  assert.ok(!isRotated(p.M));
  assert.equal(neighbourTile(1, ORDER, 511, 0, 1, -1), null);
  const same = neighbourTile(7, ORDER, 10, 10, -1, 1);
  assert.deepEqual([same.face, same.ix, same.iy], [7, 9, 11]);
});

test("diagonal Jacobians on south polar faces, none on equatorial", () => {
  const s = diagonalJacobians(9, ORDER, 256, 255);
  assert.ok(s && s.low && s.high && s.polar === s.low && s.equatorial === s.high);
  const n = diagonalJacobians(1, ORDER, 256, 255);
  assert.ok(n && n.equatorial === n.low && n.polar === n.high);
  assert.equal(diagonalJacobians(5, ORDER, 256, 255), null);
  assert.equal(diagonalJacobians(1, ORDER, 256, 256), null);
});

// Analytic surface, as slice16: slope ~0.2-0.5.
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const d1 = norm([0.3, 0.8, 0.52]), d2 = norm([-0.7, 0.2, 0.68]);
function heightAt(lon, lat) {
  const u = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  const a = u[0] * d1[0] + u[1] * d1[1] + u[2] * d1[2];
  const b = u[0] * d2[0] + u[1] * d2[1] + u[2] * d2[2];
  return 1500 * (900 * a + 1400 * b * b + 250 * a * b);
}
const cache = new Map();
function synth(face, ix, iy) {
  const k = `${face}/${ix}/${iy}`;
  if (!cache.has(k)) {
    const Ns = TILE * 2 ** ORDER, data = new Float32Array(TILE * TILE);
    for (let sy = 0; sy < TILE; sy++) for (let sx = 0; sx < TILE; sx++) {
      const { lon, lat } = gridFaceToLonLat(face,
        (ix * TILE + sx + 0.5) / Ns, (iy * TILE + sy + 0.5) / Ns);
      data[sy * TILE + sx] = heightAt(lon, lat);
    }
    cache.set(k, data);
  }
  return cache.get(k);
}
function neighboursOf(face, ix, iy) {
  const out = {};
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nt = neighbourTile(face, ORDER, ix, iy, dx, dy);
    if (nt) out[`${dx},${dy}`] = { ...nt, data: synth(nt.face, nt.ix, nt.iy) };
  }
  return out;
}

test("rotated edge: resampled halo fills, values follow the surface", () => {
  const face = 1, ix = 511, iy = 256;
  const tile = { face, ix, iy, data: synth(face, ix, iy) };
  const neighbours = neighboursOf(face, ix, iy);
  const win = assembleHaloFace(tile, neighbours, H);
  const size = win.size;
  // Right band is missing before resample (rotated neighbour not copied).
  assert.equal(win.missing[(256 + H) * size + TILE + H], 1);
  const plan = planResample(win, tile, neighbours, ORDER, AUTHALIC_R);
  assert.equal(plan.count, H * size);
  const sources = new Map(Object.values(neighbours)
    .map(nb => [`${nb.face}/${nb.ix}/${nb.iy}`, { data: nb.data }]));
  const { filled, dirComplete } = applyResample(win, plan, sources, ORDER);
  assert.equal(filled, plan.count);
  assert.ok(dirComplete.every(Boolean));
  assert.equal(win.missing.reduce((s, v) => s + v, 0), 0);
  // Halo heights are near the analytic surface at the model
  // positions: compare against the centre edge column trend --
  // no jump larger than the interior column-to-column steps allow.
  let maxJump = 0;
  for (let y = H; y < H + TILE; y += 16) {
    const edge = win.data[y * size + H + TILE - 1];
    const halo1 = win.data[y * size + H + TILE];
    const inner = win.data[y * size + H + TILE - 2];
    maxJump = Math.max(maxJump, Math.abs(halo1 - edge) - 2 * Math.abs(edge - inner));
  }
  assert.ok(maxJump < 50, `seam jump excess ${maxJump}`);
});

test("parallel edge: copy is exact, no resample planned", () => {
  const face = 5, ix = 511, iy = 256;
  const tile = { face, ix, iy, data: synth(face, ix, iy) };
  const neighbours = neighboursOf(face, ix, iy);
  const win = assembleHaloFace(tile, neighbours, H);
  assert.equal(win.missing.reduce((s, v) => s + v, 0), 0);
  const plan = planResample(win, tile, neighbours, ORDER, AUTHALIC_R);
  assert.equal(plan.count, 0);
  // First halo column equals the neighbour tile's first column.
  const nb = neighbours['1,0'];
  for (const y of [0, 100, 511])
    assert.equal(win.data[(y + H) * win.size + H + TILE], nb.data[y * TILE]);
});

test("corner tile: plan needs the third face, fills the corner block", () => {
  const face = 0, ix = 511, iy = 511;   // north pole corner
  const tile = { face, ix, iy, data: synth(face, ix, iy) };
  const neighbours = neighboursOf(face, ix, iy);
  const win = assembleHaloFace(tile, neighbours, H);
  const plan = planResample(win, tile, neighbours, ORDER, AUTHALIC_R);
  assert.ok(plan.count > 0);
  const sources = new Map();
  for (const t of plan.need) sources.set(`${t.face}/${t.ix}/${t.iy}`, { data: synth(t.face, t.ix, t.iy) });
  const { filled } = applyResample(win, plan, sources, ORDER);
  assert.equal(filled, plan.count);
  assert.equal(win.missing.reduce((s, v) => s + v, 0), 0);
});

test("elevationGrid on another face; missing face is missing halo", async () => {
  const driver = {
    body: { authalicR: AUTHALIC_R },
    async tile(face, order, ix, iy) {
      if (face !== 2) throw new Error(`tile ${face}/${ix}/${iy} missing`);
      return { heights: synth(face, ix, iy), valid: null,
               jacobian: tileJacobian(face, order, ix, iy) };
    },
  };
  // Face 2 tile on its N edge: halo across to face 1 is absent from
  // this bundle, so the mask marks it and the grid still returns.
  const grid = await elevationGrid(driver,
    { face: 2, order: ORDER, ix: 256, iy: 511, scaleDenominator: 89000 });
  assert.equal(grid.face, 2);
  assert.ok(grid.halo > 0);
  assert.notEqual(grid.neighbourMask, '1111x1111');
  assert.equal(grid.missingCentrePx, 0);
});
