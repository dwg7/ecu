// Copies src/ and the licences to docs/ecu/, for GitHub Pages. No build. CC0-1.0.
import { cpSync, rmSync } from "node:fs";
const at = (p) => new URL("../" + p, import.meta.url);
rmSync(at("docs/ecu"), { recursive: true, force: true });
cpSync(at("src"), at("docs/ecu"), { recursive: true });
cpSync(at("LICENSES"), at("docs/ecu/LICENSES"), { recursive: true });
