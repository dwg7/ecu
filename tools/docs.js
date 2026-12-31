// Copies src/ and the licences to docs/ecu/, for GitHub Pages, and names the modules in the pages, so that a browser
// asks for all of them at once (documents/notes/modules.md). A page that imports a module a page chooses
// (relief.html) names that module's chain too. No build. CC0-1.0.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { modules } from "./modules.js";
const at = (p) => new URL("../" + p, import.meta.url);
rmSync(at("docs/ecu"), { recursive: true, force: true });
cpSync(at("src"), at("docs/ecu"), { recursive: true });
cpSync(at("LICENSES"), at("docs/ecu/LICENSES"), { recursive: true });
for (const f of readdirSync(at("docs/")).filter((f) => f.endsWith(".html"))) {
	const page = readFileSync(at("docs/" + f), "utf8").replace(/^<link rel="modulepreload".*\n/gm, "");
	const read = modules(at("docs/ecu/ecu.js"));
	for (const [, to] of page.matchAll(/from "(\.\/ecu\/[^"]+)";/g)) modules(new URL(to, at("docs/")), read);
	const tags = [...read].map((u) => `<link rel="modulepreload" href="${u.slice(at("docs/").href.length)}">\n`).join("");
	writeFileSync(at("docs/" + f), page.replace(/^<link rel="icon".*\n/m, (icon) => icon + tags));
}
