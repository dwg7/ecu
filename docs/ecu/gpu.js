// Prototype. Draws the features of the tiles straight on the ellipsoid with WebGPU, at every frame.
// Areas: fans into the stencil (non-zero winding), then one cover. Lines: one instance per segment, width in screen px.
import { A, ecef, faceToLonLat } from "./hpx.js";
import { STACK } from "./nightsky.js";
import { PX, pick, toView } from "./view.js";

const SEG = 16, SLOT = 256, SAMPLES = 4;
const WGSL = /* wgsl */`
struct Frame { rot: mat3x3f, core: vec3f, k: f32, size: vec2f, r: f32 }   // k: focal length in device px
struct Style { color: vec4f, half: f32, on: f32, period: f32, perM: f32 }
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<uniform> off: vec3f;
@group(0) @binding(2) var<uniform> S: Style;
struct Pt { p: vec2f, seen: bool }
// a point behind the horizon goes to the horizon, so that areas keep their shape at the rim
fn place(a: vec3f) -> Pt {
	var v = F.rot * a + off; let n = normalize(v - F.core); let seen = dot(v, n) < 0;
	if (!seen) {
		let d = length(F.core); let u = -F.core / d; let c = F.r / d;
		v = F.core + F.r * (c * u + sqrt(1 - c * c) * normalize(n - dot(n, u) * u));
	}
	return Pt(v.xy * F.k / -v.z, seen);
}
fn clip(p: vec2f) -> vec4f { return vec4f(p * 2 / F.size, 0, 1); }
@vertex fn area(@location(0) a: vec4f) -> @builtin(position) vec4f { return clip(place(a.xyz).p); }
@fragment fn none() {}
@vertex fn all(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1) * 4 - 1, f32(i >> 1) * 4 - 1, 0, 1); }
@fragment fn flat() -> @location(0) vec4f { return S.color; }
@fragment fn globe(@builtin(position) q: vec4f) -> @location(0) vec4f {
	let d = normalize(vec3f(q.x - F.size.x / 2, F.size.y / 2 - q.y, -F.k)); let b = dot(d, F.core);
	if (length(F.core - b * d) > F.r) { discard; }
	return S.color;
}
struct Seg { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) len: f32, @location(2) @interpolate(flat) start: f32 }
@vertex fn line(@builtin(vertex_index) i: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> Seg {
	var o: Seg; let p = place(a.xyz); let q = place(b.xyz);
	if (b.w <= a.w || !(p.seen || q.seen)) { return o; }   // a new line starts here
	let d = q.p - p.p; let l = max(length(d), 1e-4); let t = d / l; let h = S.half + 0.5;
	let x = select(-h, l + h, (i & 1) == 1); let y = select(-h, h, i > 1);
	o.pos = clip(p.p + t * x + vec2f(-t.y, t.x) * y); o.q = vec2f(x, y); o.len = l; o.start = a.w * S.perM;
	return o;
}
@fragment fn stroke(s: Seg) -> @location(0) vec4f {
	let d = length(vec2f(s.q.x - clamp(s.q.x, 0, s.len), s.q.y)); var c = min(clamp(S.half - d + 0.5, 0, 1), S.half * 2);
	if (S.period > 0) {
		if (s.q.x < 0 || s.q.x > s.len) { discard; }
		let m = (s.start + s.q.x) % S.period; c *= clamp(min(m, S.on - m) + 0.5, 0, 1);
	}
	if (c <= 0) { discard; }
	return vec4f(S.color.rgb, c);
}`;

const rgba = (s) => { const v = s.match(/[\d.]+/g).map(Number); return [v[0] / 255, v[1] / 255, v[2] / 255, v[3] ?? 1]; };

export class Gpu {
	/** null when this browser or this device has no WebGPU: then the canvas is still free for WebGL2 */
	static async open(canvas) {
		const adapter = await navigator.gpu?.requestAdapter().catch(() => null), device = await adapter?.requestDevice().catch(() => null);
		return device ? new Gpu(canvas, device) : null;
	}
	constructor(canvas, device) {
		this.device = device; this.tiles = new Map(); this.frame = 0;
		this.ctx = canvas.getContext("webgpu");
		const format = navigator.gpu.getPreferredCanvasFormat(), module = device.createShaderModule({ code: WGSL });
		this.ctx.configure({ device, format, alphaMode: "opaque" });
		const buffer = (hasDynamicOffset) => ({ type: "uniform", hasDynamicOffset }), visibility = 3;
		this.layout = device.createBindGroupLayout({ entries: [0, 1, 2].map((binding) => ({ binding, visibility, buffer: buffer(binding > 0) })) });
		const layout = device.createPipelineLayout({ bindGroupLayouts: [this.layout] });
		const pipe = (vs, fs, { buffers = [], color = true, blend, front = {}, back = front, a2c = false } = {}) => device.createRenderPipeline({
			layout, vertex: { module, entryPoint: vs, buffers },
			fragment: { module, entryPoint: fs, targets: fs === "none" ? [{ format, writeMask: 0 }] : [{ format, blend, writeMask: color ? 15 : 0 }] },
			primitive: { topology: vs === "line" ? "triangle-strip" : "triangle-list" },
			depthStencil: { format: "stencil8", stencilFront: front, stencilBack: back },
			multisample: { count: SAMPLES, alphaToCoverageEnabled: a2c },
		});
		const at = (shaderLocation, offset) => ({ shaderLocation, offset, format: "float32x4" });
		const seg = [0, 1].map((i) => ({ arrayStride: 16, stepMode: "instance", attributes: [at(i, 0)] }));   // the same buffer twice, one point apart
		const over = { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" };
		this.pipes = {
			globe: pipe("all", "globe"),
			fan: pipe("area", "none", { buffers: [{ arrayStride: 16, attributes: [at(0, 0)] }], front: { passOp: "increment-wrap" }, back: { passOp: "decrement-wrap" } }),
			line: pipe("line", "stroke", { buffers: seg, a2c: true }),
			mark: pipe("line", "stroke", { buffers: seg, a2c: true, color: false, front: { passOp: "replace" } }),
			cover: pipe("all", "flat", { blend: { color: over, alpha: over }, front: { compare: "not-equal", passOp: "zero" } }),
		};
	}

	/** One tile -> one vertex buffer, one index buffer, and where each style and rank is in them */
	build(t) {
		const n = 2 ** t.order, grid = [], W = SEG + 1;
		for (let r = 0; r < W; r++) for (let q = 0; q < W; q++) grid.push(ecef(...faceToLonLat(t.face, (t.ix + q / SEG) / n, (t.iy + r / SEG) / n)));
		const ctr = grid[(grid.length - 1) / 2], cut = t.order < 8 ? SEG : 0, side = Math.hypot(...[0, 1, 2].map((k) => grid[W * W - 1][k] - grid[0][k]));
		let points = 0;
		for (const ranks of Object.values(t.features)) for (const fs of ranks.values()) for (const f of fs) for (const a of f.parts) points += a.length / 2 + 1;
		let V = new Float32Array(points * 4), v = 0;
		const I = [], groups = {};
		const put = (x, y, d) => {
			if (v + 4 > V.length) { const o = V; V = new Float32Array(o.length * 2); V.set(o); }
			const gx = Math.max(0, Math.min(SEG - 1, Math.floor(x * SEG))), gy = Math.max(0, Math.min(SEG - 1, Math.floor(y * SEG))), fx = x * SEG - gx, fy = y * SEG - gy, i = gy * W + gx;
			const a = grid[i], b = grid[i + 1], c = grid[i + W], e = grid[i + W + 1], wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, we = fx * fy;
			for (let k = 0; k < 3; k++) V[v++] = a[k] * wa + b[k] * wb + c[k] * wc + e[k] * we - ctr[k];
			V[v++] = d;
		};
		/** a ring or line; edges are cut into short pieces where the ground is round */
		const run = (a, close) => {
			const m = a.length / 2;
			let d = 0;
			put(a[0], a[1], 0);
			for (let i = 1; i < m + close; i++) {
				const x0 = a[2 * i - 2], y0 = a[2 * i - 1], j = i % m, dx = a[2 * j] - x0, dy = a[2 * j + 1] - y0, l = Math.hypot(dx, dy), k = Math.max(1, Math.ceil(l * cut));
				for (let s = 1; s <= k; s++) put(x0 + dx * s / k, y0 + dy * s / k, d += l / k * side / Math.SQRT2);
			}
		};
		for (const { key, width } of STACK) {
			if (groups[key] || !t.features[key]) continue;
			groups[key] = new Map();
			for (const [rank, fs] of t.features[key]) {
				const first = width ? v / 4 : I.length;
				for (const f of fs) for (const a of f.parts) {
					if (a.length < 4) continue;
					const s = v / 4;
					run(a, !width);
					if (!width) for (let i = s + 1; i < v / 4 - 1; i++) I.push(s, i, i + 1);
				}
				groups[key].set(rank, [first, width ? v / 4 - first - 1 : I.length - first]);
			}
		}
		const make = (data, usage) => { const b = this.device.createBuffer({ size: Math.max(32, data.byteLength), usage: usage | GPUBufferUsage.COPY_DST }); this.device.queue.writeBuffer(b, 0, data); return b; };
		return { ctr, groups, V: make(V.subarray(0, v), GPUBufferUsage.VERTEX), I: make(Uint32Array.from(I), GPUBufferUsage.INDEX), bytes: v * 4 + I.length * 4 };
	}

	/** files: one list of tiles per .equat, bottom first */
	draw(cam, files, scale, dpr, ground, sky) {
		const { device } = this, cv = this.ctx.canvas, W = cv.width, H = cv.height;
		this.frame++;
		if (this.ms?.width !== W || this.ms?.height !== H) {
			this.ms?.destroy(); this.st?.destroy();
			const make = (format) => device.createTexture({ size: [W, H], format, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
			this.ms = make(navigator.gpu.getPreferredCanvasFormat()); this.st = make("stencil8");
		}
		const slots = [], slot = (...v) => slots.push(v) - 1;
		const { east: e, north: n, up: u } = cam, core = toView(cam, [0, 0, 0]);
		slot(e[0], n[0], u[0], 0, e[1], n[1], u[1], 0, e[2], n[2], u[2], 0, ...core, cam.f * dpr, W, H, A);
		const tint = (c, w = 0, dash) => slot(...c, w * dpr / 2, dash ? dash[0] * w * dpr : 0, dash ? (dash[0] + dash[1]) * w * dpr : 0, dpr / (scale * PX));
		const G = tint([...ground.map((x) => x / 255), 1]), cmds = [];   // [pipe, tile, tile slot, style slot, first, count]
		for (const tiles of files) {
			const on = tiles.map((t) => {
				let g = this.tiles.get(t);
				if (!g) this.tiles.set(t, (g = this.build(t)));
				g.used = this.frame;
				return [g, slot(...toView(cam, g.ctr))];
			});
			for (const st of STACK) {
				if (st.from < scale) continue;
				const color = rgba(st.color), ranks = [...new Set(on.flatMap(([g]) => [...(g.groups[st.key]?.keys() ?? [])]))].sort((a, b) => a - b);
				const each = st.width ? ranks : ranks.length ? [null] : [];
				for (const rank of each) {
					const s = tint(color, st.width?.(rank, scale), st.dash), pipe = !st.width ? "fan" : color[3] < 1 ? "mark" : "line";
					for (const [g, o] of on) for (const [r, [first, count]] of g.groups[st.key] ?? []) if ((rank === null || r === rank) && count > 0) cmds.push([pipe, g, o, s, first, count]);
					if (pipe !== "line") cmds.push(["cover", null, 0, s]);
				}
			}
		}
		const data = new Float32Array(slots.length * SLOT / 4);
		slots.forEach((s, i) => data.set(s, i * SLOT / 4));
		if (!(this.uni?.size >= data.byteLength)) {
			this.uni?.destroy();
			this.uni = device.createBuffer({ size: data.byteLength * 2, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
			this.group = device.createBindGroup({ layout: this.layout, entries: [80, 16, 32].map((size, binding) => ({ binding, resource: { buffer: this.uni, size } })) });
		}
		device.queue.writeBuffer(this.uni, 0, data);
		const full = [[0, 0], [cam.w, 0], [0, cam.h], [cam.w, cam.h]].every(([x, y]) => pick(cam, x, y)), c = (full ? ground : sky).map((x) => x / 255);
		const enc = device.createCommandEncoder(), pass = enc.beginRenderPass({
			colorAttachments: [{ view: this.ms.createView(), resolveTarget: this.ctx.getCurrentTexture().createView(), clearValue: [...c, 1], loadOp: "clear", storeOp: "discard" }],
			depthStencilAttachment: { view: this.st.createView(), stencilClearValue: 0, stencilLoadOp: "clear", stencilStoreOp: "discard" },
		});
		if (!full) cmds.unshift(["globe", null, 0, G]);
		let was, tile;
		for (const [pipe, g, o, s, first, count] of cmds) {
			if (pipe !== was) { pass.setPipeline(this.pipes[(was = pipe)]); pass.setStencilReference(pipe === "mark" ? 1 : 0); }
			pass.setBindGroup(0, this.group, [o * SLOT, s * SLOT]);
			if (g && g !== tile) { tile = g; pass.setVertexBuffer(0, g.V); pass.setVertexBuffer(1, g.V, 16); pass.setIndexBuffer(g.I, "uint32"); }
			if (pipe === "fan") pass.drawIndexed(count, 1, first); else if (g) pass.draw(4, count, 0, first); else pass.draw(3);
		}
		pass.end(); device.queue.submit([enc.finish()]);
		if (this.tiles.size > 150) for (const [t, g] of this.tiles) if (g.used < this.frame) { this.drop(g); this.tiles.delete(t); }
	}
	drop(g) { g.V.destroy(); g.I.destroy(); }
	close() { for (const g of this.tiles.values()) this.drop(g); this.tiles.clear(); this.device.destroy(); }
}
