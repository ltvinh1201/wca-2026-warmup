/**
 * apply-opening.js — puts the choice made on detail.html?intro=edit into the page.
 * npm run opening -- intro-config.json, then npm run build
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const { color, text = "", speed = 1, style = "mosaic", images } = JSON.parse(readFileSync(process.argv[2], "utf8"));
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
if (!(speed >= 0.5 && speed <= 2) || !["mosaic", "pixel", "bands", "slices"].includes(style)) throw new Error("Unknown speed or style");
const page = readFileSync("detail.html", "utf8");
const next = page.replace(/data-opening="[^"]*" data-opening-color="[^"]*"( data-opening-(text|speed|style)="[^"]*")*/, () => `data-opening="${paths.join(" ")}" data-opening-color="${color}" data-opening-text="${text}" data-opening-speed="${speed}" data-opening-style="${style}"`);
if (next === page) console.log("nothing to change");
writeFileSync("detail.html", next);
console.log(`${paths.length} pictures, colour ${color}`);
