/**
 * edit.js — intro/edit.html: the panel of js/detail/opening-editor.js around the intro alone. "Tải file zip" gives the folder
 * intro/ with the chosen pictures, colours and speed, ready for another page.
 */
import { colorsOf, lengthOf, speedOf, tilesOf, tonesOf } from "../detail/opening.js";
import openEditor from "../detail/opening-editor.js";
import { play } from "./intro.js";
import { zip } from "./zip.js";

const FILES = INTRO_FILES; // the text files of intro/, put in by scripts/build-intro.js

const bytes = async (src) => {
  let data;
  if (src.startsWith("data:")) data = Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  else {
    const answer = await fetch(src);
    if (!answer.ok) throw new Error(`${src}: ${answer.status}`);
    data = new Uint8Array(await answer.arrayBuffer());
  }
  return { data, type: data[0] === 0xff && data[1] === 0xd8 ? "jpg" : "webp" };
};

const pack = async ({ color, speed, colors, tones, images, final }) => {
  const names = [...images.map((_, i) => `${i + 1}`), "final", "final-mob"];
  const pictures = (await Promise.all([...images, final.desk, final.mob].map(bytes))).map(({ data, type }, i) => ({ name: `images/${names[i]}.${type}`, data }));
  const [desk, mob] = pictures.slice(-2);
  const size = await createImageBitmap(new Blob([desk.data]));
  const percent = (v) => `${(v * 100).toFixed(1)}%`;
  let html = FILES["index.html"];
  const set = (name, value) => (html = html.replace(new RegExp(`( ${name}=")[^"]*`), (_, start) => start + value));
  if (final.x !== undefined) set("style", `--photo-x: ${percent(final.x)}; --photo-y: ${percent(final.y)}`);
  set("data-opening", pictures.slice(0, -2).map((p) => p.name).join(" "));
  set("data-opening-color", color);
  set("data-opening-colors", colors.join(" "));
  set("data-opening-gradients", tones.map((group) => group.join(",")).join(" "));
  set("data-opening-speed", speed);
  set("srcset", mob.name);
  set("src", desk.name); // the photo comes before the script
  set("width", size.width);
  set("height", size.height);
  const text = new TextEncoder();
  return zip([...Object.entries({ ...FILES, "index.html": html }).map(([name, value]) => ({ name, data: text.encode(value) })), ...pictures].map((f) => ({ ...f, name: `intro/${f.name}` })));
};

const el = document.querySelector(".mosaic-intro");
const photo = el.querySelector("img");
const setPhoto = async ({ desk, mob, style }) => {
  el.querySelector("source").srcset = mob;
  photo.src = desk;
  el.setAttribute("style", style);
  await photo.decode().catch(() => {});
};
// what was already chosen on detail.html?intro=edit
const earlier = () => {
  const old = JSON.parse(localStorage.getItem("wca-opening-2"));
  return old && { ...old, color: old.color === "auto" ? "gradient" : old.color, images: old.images.map((src) => (src.startsWith("assets/") ? `../${src}` : src)) };
};
const pictures = el.dataset.library.split(/\s+/).filter(Boolean).map((name) => (name.startsWith("data:") ? name : `../assets/images/detail/${name}`));
// as a Claude artifact the page may not start a download itself
const downloads = window.claude?.use?.("downloads");
const save = downloads && (async (blob, filename) => {
  const service = await downloads;
  if (!service) throw new Error("no downloads here");
  await service.save({ filename, data: blob });
});

(async () => {
  const setup = await openEditor({ bg: el, photo, setPhoto, replay: (choice) => play(el, choice), colorsOf, lengthOf, speedOf, tilesOf, tonesOf, key: "wca-intro-1", earlier, pictures, pack, save });
  await play(el, setup);
  setup.onReady();
})();
