/**
 * build.mjs — puts the editing tool together: node tool/build.mjs <folder>
 * The tool runs as a Claude artifact. site/ inside it is the real page (css, js, template), so the preview is the page itself.
 * site-files.json = what the nominee page loads; run it again after `npm run build` when the page has changed, then publish the folder.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { seed } from "./seed.mjs";
const out = process.argv[2];
if (!out) throw new Error("node tool/build.mjs <folder>");
if (existsSync(out)) throw new Error(`${out} exists already, give a new folder`);
const copy = (from, to) => { mkdirSync(dirname(join(out, to)), { recursive: true }); cpSync(from, join(out, to)); };
["index.html", "app.css", "app.js", "schema.js", "zip.js"].forEach((file) => copy(`tool/${file}`, file));
["preview.html", "preview.js"].forEach((file) => copy(`tool/${file}`, `site/${file}`));
["text.woff2", "display.woff2"].forEach((file) => copy(`tool/fonts/${file}`, `site/fonts/${file}`));
copy("data/README.md", "site/HUONG-DAN.md");
copy("js/detail/template.js", "site/js/detail/template.js");
JSON.parse(readFileSync("tool/site-files.json", "utf8")).forEach((file) => copy(file, `site/${file}`));
writeFileSync(join(out, "site/shell.html"), readFileSync("detail.html"));
writeFileSync(join(out, "site/seed.json"), JSON.stringify(seed));
