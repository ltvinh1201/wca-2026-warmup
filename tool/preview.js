/** preview.js — the real page inside the tool: gets the data from the tool, renders it with the shared template, then starts the page's own scripts */
import { renderMain } from "./js/detail/template.js";
const tell = (message) => parent.postMessage({ wca: true, ...message }, "*");
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const go = (section, y) => {
  if (typeof y === "number") return scrollTo(0, y);
  const screen = document.querySelector(".detail-page__stage").offsetHeight;
  const phone = innerWidth < 768;
  const scene = { info: 0, cover: 0, intro: 1.6, video: phone ? 3.4 : 4.75 }[section];
  if (scene !== undefined) return scrollTo(0, scene * screen);
  const el = document.querySelector(`.detail-article [data-s="${CSS.escape(section)}"], .detail-end [data-s="${CSS.escape(section)}"]`);
  if (!el) return;
  const extra = el.matches(".detail-article__press") ? -innerHeight * 0.3 : 2;
  scrollTo(0, el.getBoundingClientRect().top + scrollY + extra);
};

let started = false;
const start = async ({ page, urls, fonts, section, y }) => {
  started = true;
  if (fonts.text || fonts.display) {
    const face = (family, url) => (url ? `@font-face{font-family:"${family}";src:url("${url}")}` : "");
    document.getElementById("fonts").append(face("FLRareText-Regular", fonts.text) + face("FLRareDisplay-Medium", fonts.display));
  }
  Object.assign(document.body.dataset, { nominee: page.name || "", category: page.category || "", votes: page.votes || "" });
  const main = document.createElement("main");
  main.className = "home-layout wca2026-main detail-page";
  main.style.setProperty("--accent", /^#[0-9a-f]{6}$/i.test(page.accent) ? page.accent : "#bbd085");
  main.innerHTML = renderMain(page, { url: (file) => (file.asset ? urls + file.asset : file.src), blanks: true, marks: true });
  document.body.prepend(main);
  await import("./js/importHtml.js");
  await import("./js/init-dist.js");
  await Promise.race([Promise.all([document.fonts.ready, new Promise((done) => document.addEventListener("htmlModulesLoaded", done, { once: true }))]), pause(1500)]);
  go(section, y);
  await pause(120);
  tell({ ready: true });
};

addEventListener("message", ({ data, source }) => {
  if (source !== parent || !data?.wca) return;
  if (data.page && !started) start(data);
  else if (data.go) go(data.go);
});
let waiting = 0;
addEventListener("scroll", () => (waiting ||= requestAnimationFrame(() => ((waiting = 0), tell({ y: scrollY })))), { passive: true });
// a click picks the section; links and buttons of the page do nothing here, except play and the menu
addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (link) event.preventDefault();
  if (event.target.closest("button, .site-header")) return;
  let el = event.target.closest("[data-s]");
  if (!el && event.target.closest(".detail-page__stage")) el = document.querySelector('[data-s="cover"]');
  if (el) tell({ pick: el.dataset.s });
}, true);
tell({ boot: true });
