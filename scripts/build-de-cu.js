/**
 * build-de-cu.js — one page per nominee: data/de-cu/<slug>.json → de-cu-<slug>.html (npm run de-cu, part of npm run build).
 * The markup comes from js/detail/template.js, the same file the editing tool uses for its preview.
 * detail.html is the page of the first nominee and at the same time the shell (head, preloader, scripts) of all the others.
 * Also writes data/de-cu/index.json: the list of all nominees, for the home page, "Đề cử khác" or a CMS import.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { renderPage, SCHEMA } from "../js/detail/template.js";

const DIR = "data/de-cu";
const FIRST = "ho-quang-cua";
const pageOf = (slug) => (slug === FIRST ? "detail.html" : `de-cu-${slug}.html`);
const imagesOf = (value) => (value && typeof value === "object" ? (typeof value.src === "string" && value.src ? [value.src] : []).concat(...Object.values(value).map(imagesOf)) : []);

const shell = readFileSync("detail.html", "utf8");
const list = readdirSync(DIR)
  .filter((file) => file.endsWith(".json") && file !== "index.json")
  .sort()
  .map((file) => {
    const data = JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));
    if (data.schema !== SCHEMA) throw new Error(`${file}: schema ${data.schema}, expected ${SCHEMA}`);
    if (`${data.slug}.json` !== file) throw new Error(`${file}: slug is "${data.slug}"`);
    const missing = [...new Set(imagesOf(data))].filter((src) => !/^https?:/.test(src) && !existsSync(src));
    if (missing.length) console.warn(`  ${file}: missing files\n    ${missing.join("\n    ")}`);
    writeFileSync(pageOf(data.slug), renderPage(shell, data));
    return { slug: data.slug, page: pageOf(data.slug), name: data.name, shortName: data.shortName, category: data.category, desc: data.intro?.desc ?? "", votes: data.votes, photo: data.opening?.portrait?.src || data.cover?.photo?.src || "" };
  });
writeFileSync(`${DIR}/index.json`, JSON.stringify(list, null, 2) + "\n");
console.log(`de-cu: ${list.length} page(s)`);
