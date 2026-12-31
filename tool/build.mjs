/**
 * build.mjs — puts the editing tool together: node tool/build.mjs <folder> [--pages]
 * The tool runs as a Claude artifact; with --pages it runs on GitHub Pages and keeps the work in each browser (local.js, sw.js). site/ inside it is the real page (css, js, template), so the preview is the page itself.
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
if (process.argv.includes("--pages")) {
  copy("tool/local.js", "local.js");
  copy("tool/sw.js", "sw.js");
  const page = readFileSync("tool/index.html", "utf8")
    .replace("<claude-header id", "<header id").replace("</claude-header>", "</header>").replace(/<meta name="claude:search".*\n/, '<meta name="robots" content="noindex">\n')
    .replace('<script type="module" src="app.js">', '<script type="module" src="local.js"></script>\n<script type="module" src="app.js">');
  writeFileSync(join(out, "index.html"), page);
  writeFileSync(join(out, ".nojekyll"), "");
}
