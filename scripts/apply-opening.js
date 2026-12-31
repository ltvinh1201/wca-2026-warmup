/**
 * apply-opening.js — puts the choice made on detail.html?intro=edit into the page.
 * npm run opening -- intro-config.json, then npm run build
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const { color, text = "", speed = 1, style = "mosaic", uneven = 0.7, final = null, images } = JSON.parse(readFileSync(process.argv[2], "utf8"));
if (!/^(auto|#[0-9a-f]{6})$/i.test(color) || !Array.isArray(images) || images.length < 2) throw new Error("Not a file of the intro editor");
const DIR = "assets/images/detail/opening";
mkdirSync(DIR, { recursive: true });
const stamp = Date.now().toString(36);
const paths = images.map((image, i) => {
  const data = /^data:image\/(webp|jpeg);base64,(.+)$/.exec(image);
  if (!data) {
    if (!/^assets\/[\w./-]+$/.test(image) || image.includes("..")) throw new Error(`Unknown picture: ${image.slice(0, 80)}`);
    return image;
  }
  const path = `${DIR}/${stamp}-${i + 1}.${data[1] === "webp" ? "webp" : "jpg"}`;
  writeFileSync(path, Buffer.from(data[2], "base64"));
  return path;
});
if (typeof text !== "string" || text.length > 60 || /["<>&]/.test(text)) throw new Error("Text cannot be used");
if (!(speed >= 0.5 && speed <= 2) || !["mosaic", "pixel", "bands", "slices", "weave"].includes(style) || !(uneven >= 0 && uneven <= 1)) throw new Error("Unknown speed, style or unevenness");
const page = readFileSync("detail.html", "utf8");
let html = page;
if (final) {
  // photo at the end of the opening = first photo of the page
  const save = (image, name) => {
    const [, type, data] = /^data:image\/(webp|jpeg);base64,(.+)$/.exec(image);
    const path = `${DIR}/${stamp}-${name}.${type === "webp" ? "webp" : "jpg"}`;
    writeFileSync(path, Buffer.from(data, "base64"));
    return path;
  };
  const [x, y, w, h] = [final.x, final.y, final.w, final.h].map(Number);
  if (![x, y].every((v) => v >= 0 && v <= 1) || !(w > 0 && h > 0)) throw new Error("Unknown place of the face");
  const percent = (v) => `${(v * 100).toFixed(1)}%`;
  // same sums as styleOf in js/detail/opening-editor.js
  const place = `--focus-x: ${percent(x * 1.0495 - 0.0333)}; --focus-y: ${percent(y * 1.1932 - 0.0693)}; --photo-x: ${percent(x)}; --photo-y: ${percent(y)}`;
  const [desk, mob] = [save(final.desk, "final"), save(final.mob, "final-mob")];
  html = html
    .replace(/(<div class="detail-page__bg" style=")[^"]*/, (_, start) => start + place)
    .replace(/(<source media="\(max-width: 767px\)" srcset=")[^"]*("[^>]*>\s*<img class="detail-page__photo" src=")[^"]*(" width=")\d+(" height=")\d+/, (_, a, b, c, d) => a + mob + b + desk + c + w + d + h);
}
const next = html.replace(/data-opening="[^"]*" data-opening-color="[^"]*"( data-opening-(text|speed|style|uneven)="[^"]*")*/, () => `data-opening="${paths.join(" ")}" data-opening-color="${color}" data-opening-text="${text}" data-opening-speed="${speed}" data-opening-style="${style}" data-opening-uneven="${uneven}"`);
if (next === page) console.log("nothing to change");
writeFileSync("detail.html", next);
console.log(`${paths.length} pictures, colour ${color}`);
