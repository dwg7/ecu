// The modules that a browser reads for one module: that one, and all it imports with `import … from`, not with import(). CC0-1.0.
import { readFileSync } from "node:fs";

/** URL of a module -> Set of URLs, itself first */
export function modules(url, seen = new Set()) {
	if (seen.has(String(url))) return seen;
	seen.add(String(url));
	for (const [, to] of readFileSync(url, "utf8").matchAll(/^import [^"\n]*"(\.[^"]+)";/gm)) modules(new URL(to, url), seen);
	return seen;
}
