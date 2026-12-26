// Derived from EqualTiles site/viewer/globe.js (commit 0d4c923).
// Copyright (c) 2026 Kenji Yoshida. MIT License, see LICENSES/equaltiles-MIT.txt
// Changes for ecu: only the WebGL part is here; the ground is drawn first, then the textures on it; no depth buffer.
//
// Pastes one texture per cell on the ellipsoid. A cell is a 16 × 16 grid. Its points are kept relative
// to the cell's centre, and the centre relative to the camera (float64 on the CPU), so nothing shakes when close.

import { A, ecef, faceToLonLat } from "./hpx.js";
import { pick, toView } from "./view.js";

const SEG = 16;
const VS = `#version 300 es
in vec3 a_pos; in vec2 a_uv; uniform mat3 u_rot; uniform vec3 u_off; uniform mat4 u_proj; out vec2 v_uv;
void main() { v_uv = a_uv; gl_Position = u_proj * vec4(u_rot * a_pos + u_off, 1.0); }`;
const FS = `#version 300 es
precision highp float; in vec2 v_uv; uniform sampler2D u_tex; uniform vec3 u_ground; uniform bool u_has; out vec4 o;
void main() { o = vec4(u_has ? texture(u_tex, v_uv).rgb : u_ground, 1.0); }`;

export class Globe {
	constructor(canvas) {
		const gl = (this.gl = canvas.getContext("webgl2", { antialias: true, alpha: false, depth: false }));
		if (!gl) throw new Error("ecu: WebGL2 is not available in this browser.");
		this.meshes = new Map();
		const prog = gl.createProgram();
		for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
			const s = gl.createShader(type);
			gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
		}
		gl.bindAttribLocation(prog, 0, "a_pos"); gl.bindAttribLocation(prog, 1, "a_uv");
		gl.linkProgram(prog);
		if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("ecu: " + gl.getProgramInfoLog(prog));
		gl.useProgram(prog);
		this.loc = Object.fromEntries(["u_rot", "u_off", "u_proj", "u_ground", "u_has"].map((n) => [n, gl.getUniformLocation(prog, n)]));
		const idx = [];
		for (let r = 0; r < SEG; r++) for (let q = 0; q < SEG; q++) { const a = r * (SEG + 1) + q; idx.push(a, a + 1, a + SEG + 1, a + 1, a + SEG + 2, a + SEG + 1); }
		this.index = gl.createBuffer();
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
		gl.enable(gl.CULL_FACE);   // the far side of the globe
	}

	mesh(c) {
		const gl = this.gl;
		let m = this.meshes.get(c.key);
		if (m) { this.meshes.delete(c.key); this.meshes.set(c.key, m); return m; }
		const s = 2 ** c.order, pts = [];
		for (let r = 0; r <= SEG; r++) for (let q = 0; q <= SEG; q++) pts.push(ecef(...faceToLonLat(c.face, (c.ix + q / SEG) / s, (c.iy + r / SEG) / s)));
		const ctr = pts[(pts.length - 1) / 2], data = new Float32Array(pts.length * 5);
		pts.forEach((p, i) => data.set([p[0] - ctr[0], p[1] - ctr[1], p[2] - ctr[2], (i % (SEG + 1)) / SEG, Math.floor(i / (SEG + 1)) / SEG], i * 5));
		const vao = gl.createVertexArray(), buf = gl.createBuffer();
		gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
		gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
		m = { vao, buf, ctr };
		this.meshes.set(c.key, m);
		if (this.meshes.size > 1000) { const [k, old] = this.meshes.entries().next().value; gl.deleteBuffer(old.buf); gl.deleteVertexArray(old.vao); this.meshes.delete(k); }
		return m;
	}

	/** canvas -> texture (reuses `tex` when given) */
	upload(canvas, tex = this.gl.createTexture()) {
		const gl = this.gl;
		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
		for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
		return tex;
	}
	drop(tex) { if (tex) this.gl.deleteTexture(tex); }
	/** Free the memory but keep the canvas's context, so that another map can open on the same canvas */
	close() {
		const gl = this.gl;
		for (const m of this.meshes.values()) { gl.deleteBuffer(m.buf); gl.deleteVertexArray(m.vao); }
		this.meshes.clear();
		gl.deleteBuffer(this.index); gl.deleteProgram(gl.getParameter(gl.CURRENT_PROGRAM));
		gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
	}

	/** list: [cell, texture or null for plain ground], drawn in this order */
	draw(cam, list, ground, sky) {
		const gl = this.gl, { w, h, f, high, east: e, north: n, up: u } = cam;
		gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
		// where the ground fills the screen, clear with its colour: no hairline can show between cells
		const full = [[0, 0], [w, 0], [0, h], [w, h]].every(([x, y]) => pick(cam, x, y));
		gl.clearColor(...(full ? ground : sky).map((v) => v / 255), 1); gl.clear(gl.COLOR_BUFFER_BIT);
		const near = high * 0.05, far = high + 2.2 * A;
		gl.uniformMatrix4fv(this.loc.u_proj, false, [2 * f / w, 0, 0, 0, 0, 2 * f / h, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
		gl.uniformMatrix3fv(this.loc.u_rot, false, [e[0], n[0], u[0], e[1], n[1], u[1], e[2], n[2], u[2]]);
		gl.uniform3fv(this.loc.u_ground, ground.map((v) => v / 255));
		for (const [cell, tex] of list) {
			const m = this.mesh(cell);
			gl.uniform1i(this.loc.u_has, tex ? 1 : 0);
			gl.bindTexture(gl.TEXTURE_2D, tex);
			gl.uniform3fv(this.loc.u_off, toView(cam, m.ctr));
			gl.bindVertexArray(m.vao);
			gl.drawElements(gl.TRIANGLES, SEG * SEG * 6, gl.UNSIGNED_SHORT, 0);
		}
		gl.bindVertexArray(null);
	}
}
