// Makes src/vendor/mlt.js and src/vendor/mlt-fastpfor.js from the package @maplibre/mlt. CC0-1.0.
// Only for a new version of the decoder: ecu itself has no build.
//
//   npm install --no-save --ignore-scripts @maplibre/mlt@1.6.1 esbuild@0.28.2 && node tools/mlt.js
//
// Nothing in the decoder is changed but one function, decodeFastPfor. It goes to a file of its own, and in its place `extra` is
// thrown when a tile needs that file; src/cell.js reads it then.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const at = (p) => fileURLToPath(new URL("../" + p, import.meta.url)), pack = at("node_modules/@maplibre/mlt/");
const code = readFileSync(pack + "dist/index.mjs", "utf8"), { version } = JSON.parse(readFileSync(pack + "package.json", "utf8"));
const parts = code.split(/^function decodeFastPfor\([^]*?^}$/m);
if (parts.length !== 2) throw new Error("decodeFastPfor is not where it was: look at the new version.");
const make = (out, contents, note) => build({
	stdin: { contents, resolveDir: pack }, bundle: true, minify: true, format: "esm", target: "es2022", legalComments: "none", outfile: at("src/vendor/" + out),
	banner: { js: `// @maplibre/mlt ${version} (MIT OR Apache-2.0)${note}, bundled with esbuild by tools/mlt.js. Licenses: LICENSE-mlt.txt` },
});
const only = (text) => text.replace(/^export \{[^]*?\};?$/m, "");
await make("mlt.js", only(parts.join(`export const extra = {};
function decodeFastPfor(...a) { if (!extra.decodeFastPfor) throw extra; return extra.decodeFastPfor(...a); }`)) + "\nexport { decodeTile };", " with @mapbox/point-geometry (ISC), without FastPFOR");
await make("mlt-fastpfor.js", only(code.replace(/^import .*$/gm, "")) + "\nexport { decodeFastPfor };", ", FastPFOR only");
