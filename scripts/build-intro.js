/** build-intro.js — intro/intro.js (for other pages) and intro/edit.js (the panel, which carries the text files of the zip). */
import { readFileSync } from "node:fs";
import { build } from "esbuild";

const options = { bundle: true, minify: true, charset: "utf8", target: "es2020" };
await build({ ...options, entryPoints: ["js/intro/embed.js"], outfile: "intro/intro.js", banner: { js: "/* Mosaic intro: HUONG-DAN.txt */" } });
const files = Object.fromEntries(["index.html", "intro.css", "intro.js", "HUONG-DAN.txt"].map((name) => [name, readFileSync(`intro/${name}`, "utf8")]));
await build({ ...options, entryPoints: ["js/intro/edit.js"], outfile: "intro/edit.js", define: { INTRO_FILES: JSON.stringify(files) } });
console.log("intro/intro.js, intro/edit.js");
