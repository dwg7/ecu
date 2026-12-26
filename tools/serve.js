// Static server with HTTP Range, for local work and the tests. CC0-1.0.
// Usage: node tools/serve.js [folder] [port]
import http from "node:http";
import { createReadStream, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };

export function serve(folder, port = 0) {
	const root = resolve(folder);
	const server = http.createServer((req, res) => {
		const path = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
		const st = path.startsWith(root + sep) && statSync(path, { throwIfNoEntry: false });
		if (!st || !st.isFile()) { res.writeHead(404).end("not found"); return; }
		const head = { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "no-store", ETag: `"${st.size}-${st.mtimeMs}"` };
		const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? "");
		if (!m) { res.writeHead(200, { ...head, "Content-Length": st.size }); createReadStream(path).pipe(res); return; }
		const start = +m[1], end = Math.min(+m[2], st.size - 1);
		if (start > end) { res.writeHead(416, { "Content-Range": `bytes */${st.size}` }).end(); return; }
		res.writeHead(206, { ...head, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": end - start + 1 });
		createReadStream(path, { start, end }).pipe(res);
	});
	return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok(server)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	const server = await serve(process.argv[2] ?? "docs", Number(process.argv[3] ?? 8123));
	console.log(`http://localhost:${server.address().port}/`);
}
