/** seed.mjs — first contents of the tool: the 21 nominees with their names and sentences, and the finished article of Hồ Quang Cua. Returns [{ path, data }], written to site/seed.json by build.mjs */
import { readFileSync } from "node:fs";
import { nomineesOf } from "../js/home/nominees.js";
import { takeApart, slugOf, progressOf, CATEGORIES } from "./schema.js";
const FILE = { src: null, asset: null, w: null, h: null, alt: null, x: null, y: null, auto: null };
const whole = (value) => (Array.isArray(value) ? value.map(whole) : value && typeof value === "object" ? (value.src ? { ...FILE, ...value } : Object.fromEntries(Object.entries(value).map(([key, one]) => [key, whole(one)]))) : value);
const now = 1; // stamped when it is loaded
const out = [];
const page = JSON.parse(readFileSync("data/de-cu/ho-quang-cua.json", "utf8"));
nomineesOf(CATEGORIES[0]).forEach(({ lines, desc }, i) => {
  const name = lines.join(" ").replace(/\s+/g, " ");
  const id = i ? slugOf(lines.at(-1)) : page.slug;
  if (!i) {
    const { nominee, sections } = takeApart(page);
    out.push({ path: `nominees/${id}`, data: { ...nominee, status: "review", progress: 100, order: 1, thumb: { src: page.opening.portrait.src, asset: null }, at: now } });
    sections.forEach((one) => out.push({ path: `nominees/${id}/sections/${one.id}`, data: { kind: one.kind, order: one.order, data: whole(one.data), at: now } }));
    return;
  }
  const nominee = { name, shortName: lines.at(-1), category: CATEGORIES[0], slug: id, accent: "#bbd085", votes: "0", status: "todo", order: i + 1, pageTitle: "", description: "" };
  const intro = { kind: "intro", order: 0, data: { title: lines.join("\n"), desc, makers: [{ role: "Bài viết", name: "" }, { role: "Ảnh", name: "" }, { role: "Thiết kế", name: "" }] } };
  out.push({ path: `nominees/${id}`, data: { ...nominee, progress: progressOf(nominee, [{ id: "intro", ...intro }]) } }, { path: `nominees/${id}/sections/intro`, data: intro });
});
export const seed = out;
