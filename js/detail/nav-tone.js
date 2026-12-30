/**
 * nav-tone.js — Keeps the see-through nav of the detail page readable (scss/_detail-nav.scss).
 * It looks at what lies below each part of the nav (flat colours, photos, the running film) and picks black or white,
 * whichever stands out more. Where neither is enough (a photo with bright and dark spots) a soft veil of the opposite tone is laid below.
 * Parts that lie over the same picture or colour are judged together, so the nav never splits a picture into a bright and a dark half.
 *   data-ink on the part   "dark" | "light" = colour of its text
 *   .site-header__veil     --alpha = strength, colour by data-ink
 */
const NEED = 6.8; // contrast wanted between text and background; more than the usual 4.5 because labels are drawn at 72%
const STICK = 1.25; // the other colour has to be this much better before it takes over, so nothing flickers

const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
const toBlend = (l) => l ** (1 / 2.2); // back to the scale in which layers are blended

// ── colour of a picture or film at a point of the window ── small copies, one per picture; films are copied anew
const W = 48;
const copies = new Map();
const copyOf = (media) => {
  const film = media.nodeName === "VIDEO";
  const key = film ? media : media.currentSrc;
  const old = copies.get(key);
  if (old && (!film || performance.now() - old.time < 350)) return old;
  const [w, h] = film ? [media.videoWidth, media.videoHeight] : [media.naturalWidth, media.naturalHeight];
  if (!w || (film ? media.readyState < 2 : !media.complete)) return old;
  try {
    const canvas = old?.canvas || document.createElement("canvas");
    canvas.width = W;
    canvas.height = Math.max(1, Math.round((W * h) / w));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(media, 0, 0, canvas.width, canvas.height);
    const copy = { canvas, w, h, width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data, time: performance.now() };
    copies.set(key, copy);
    return copy;
  } catch {
    return null; // picture from another server that does not allow reading
  }
};
const pictureColour = (media, x, y) => {
  const copy = copyOf(media);
  if (!copy) return null;
  const box = media.getBoundingClientRect();
  const [px, py] = getComputedStyle(media).objectPosition.split(" ").map((v) => parseFloat(v) / 100);
  const scale = Math.max(box.width / copy.w, box.height / copy.h); // object-fit: cover
  const at = (value, start, length, natural, place, cells) =>
    Math.min(cells - 1, Math.max(0, Math.floor(((value - start - (length - natural * scale) * place) / (natural * scale)) * cells)));
  const i = (at(y, box.top, box.height, copy.h, py, copy.height) * copy.width + at(x, box.left, box.width, copy.w, px, copy.width)) * 4;
  return [...copy.data.slice(i, i + 3)];
};

const colourAt = (x, y, header) => {
  let dim = 0; // darkening layers above the picture
  for (const el of document.elementsFromPoint(x, y)) {
    if (header.contains(el)) continue;
    let colour = null;
    if (el.matches(".detail-page__shade")) {
      if (matchMedia("(max-width: 767px)").matches) dim = 0.38 * getComputedStyle(el).opacity;
      continue;
    }
    if (el.matches("img, video")) colour = pictureColour(el, x, y);
    else {
      const [r, g, b, a = 1] = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      if (a > 0.5 && r !== undefined) colour = [r, g, b];
    }
    if (colour) return { source: el, light: luminance(colour.map((v) => v * (1 - dim))) };
  }
  return { source: null, light: 1 };
};

export const navTone = (header) => {
  const veils = ["start", "right"].map((side) => {
    const veil = document.createElement("i");
    veil.className = `site-header__veil site-header__veil--${side}`;
    veil.setAttribute("aria-hidden", "true");
    header.prepend(veil);
    return veil;
  });
  const parts = [
    { el: header.querySelector(".site-header__start"), look: ".site-header__menu-btn, .site-header__logo", veil: veils[0] },
    { el: header.querySelector(".site-nominee"), look: ".site-nominee__item p span", veil: veils[1] },
    { el: header.querySelector(".site-header__action"), look: ".site-nominee__cta, .site-header__avatar" }
  ].filter(({ el }) => el);

  const look = () => {
    const shift = header.getBoundingClientRect().top; // measured where the nav will stand, also while it slides in
    const grounds = new Map(); // what lies below → the parts over it, darkest and brightest place there
    parts.forEach((part) => {
      const spots = [];
      const range = { dark: 1, bright: 0 }; // of the word or button that stands worst
      part.el.querySelectorAll(part.look).forEach((item) => {
        const box = item.getBoundingClientRect();
        if (!box.width) return;
        const found = [];
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) found.push(colourAt(box.left + (box.width * (i + 0.5)) / 6, box.top - shift + (box.height * (j + 0.5)) / 3, header));
        const lights = found.map(({ light }) => light).sort((x, y) => x - y);
        range.dark = Math.min(range.dark, lights[3]); // single spots do not count
        range.bright = Math.max(range.bright, lights[14]);
        spots.push(...found);
      });
      if (!spots.length) return;
      const count = new Map();
      spots.forEach(({ source }) => count.set(source, (count.get(source) || 0) + 1));
      const main = [...count].sort((x, y) => y[1] - x[1])[0][0];
      const ground = grounds.get(main) || { parts: [], dark: 1, bright: 0 };
      ground.parts.push(part);
      ground.dark = Math.min(ground.dark, range.dark);
      ground.bright = Math.max(ground.bright, range.bright);
      grounds.set(main, ground);
    });
    header.classList.toggle("is-one-ground", grounds.size === 1);
    grounds.forEach(({ parts: over, dark, bright }) => {
      const contrast = { dark: (dark + 0.05) / 0.05, light: 1.05 / (bright + 0.05) };
      const now = over[0].el.dataset.ink || "dark";
      const other = now === "dark" ? "light" : "dark";
      // enough is enough: the present colour stays as long as it can be read
      const ink = contrast[now] < NEED && contrast[other] > contrast[now] * STICK ? other : now;
      let alpha = 0;
      if (contrast[ink] < NEED) {
        if (ink === "light") alpha = 1 - toBlend(1.05 / NEED - 0.05) / toBlend(bright);
        else alpha = (toBlend(NEED * 0.05 - 0.05) - toBlend(dark)) / (1 - toBlend(dark));
      }
      over.forEach(({ el, veil }) => {
        if (el.dataset.ink !== ink) el.dataset.ink = ink;
        if (!veil) return;
        veil.dataset.ink = ink;
        veil.style.setProperty("--alpha", Math.min(0.75, Math.max(0, alpha)).toFixed(2));
      });
    });
  };

  let last = 0;
  let timer = 0;
  /** call as often as you like: looks at most every 90 ms, the last call always counts */
  return (now = false) => {
    if (!header.classList.contains("is-on") && !now) return;
    const wait = now ? 0 : Math.max(0, 90 - (performance.now() - last));
    clearTimeout(timer);
    const run = () => ((last = performance.now()), look());
    if (wait) timer = setTimeout(run, wait);
    else run();
  };
};
