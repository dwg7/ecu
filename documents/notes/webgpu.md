# Can ecu use WebGPU where it is there?

2026-12-26, asked by hfu: the script may grow to twice its size, the features stay as they are. Base: main at 8763375, before the thin roads and the glide.

**Yes, and it needs 13% more, not 100%.** But the gain comes from drawing the lines and areas on the GPU, not from WebGPU itself.
The same way of drawing should work in WebGL2, for every browser, with one renderer.

## What was tried

Commit [8c1d3b3](https://github.com/dwg7/ecu/commit/8c1d3b3) has a prototype: `src/gpu.js` and a few lines in `ecu.js`. It is not in main.
It does not change the API, `stats`, the names, the dial or the reading of files. Today a cell is painted on a 2D canvas and then pasted on the globe. The prototype
sends the points of each tile to the GPU once and draws them at every frame, with widths in screen px.

| | Today | With WebGPU |
|---|---|---|
| `src/`, gzip | 41,521 | 46,736 (limit asked: 83,000) |
| Read by a browser without WebGPU | 41,521 | about 230 more; `gpu.js` (4,983) is read only if the browser has the WebGPU API |
| A cell after a zoom | stretched, then painted again after 120 ms | right at every frame |
| Pixels that differ by more than 64 of 255, at 1:10,000, 1:4,000, 1:1,000 | | 0.03%, 0.01%, 0.00% |

Checked in Chromium 159: Sapporo at those scales, Sapporo over Japan at 1:8,000, the globe at 1:30,000,000. With no usable WebGPU the page
goes on with WebGL2 by itself. Small differences: line ends are round, not cut; lines are a little sharper.

**Speed is not measured.** This machine has no GPU. An earlier form of this note gave 1.0 s against 7.3 s for a zoom. That was wrong as a
comparison: the time of the prototype did not wait until the GPU had drawn. Preparing 20 tiles took 55 ms of CPU, once.

## What is not possible, and why

- **WebGPU alone.** Not on Firefox for Android, Firefox on Linux, iOS before 26, and some Android and Linux devices. WebGL2 must stay, so
  there are two renderers to keep the same, and every change of the style must be checked twice.
- **Going back to WebGL2 on the same canvas.** A canvas has one kind of context for life (tried: `null`). The choice is made once, at the
  start. When the device is lost later, ecu must ask for a new one, or put a new canvas in the page. The prototype does neither.
- **Faster loading.** Requests, unpacking and MLT decoding stay on the CPU. MLT is read in order, value by value, which does not suit a GPU.
- **Names.** Text stays on its 2D canvas. WebGPU has no text.

## Still open in the prototype

Loss of the device; a parent tile next to finer tiles of the same file (it is drawn whole, so the place is drawn twice); Safari and Firefox; memory on a phone (4 samples per px).

## Ways to go

1. **Draw this way in WebGL2 (recommended).** What the prototype uses is in WebGL2 too: instances, stencil, 4 samples, alpha to coverage. One
   renderer, all browsers, and the canvas painter can go, so the size may stay near today's. hfu said yes on 2026-12-26: see [direct.md](direct.md).
2. WebGPU over WebGL2, as in the prototype. Two renderers.
3. Leave it. hfu says that motion is smooth already.

WebGPU itself pays when there is work for compute shaders. ecu has none now.

Support was looked up on 2026-12-26: [implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status), [caniuse](https://caniuse.com/webgpu).
