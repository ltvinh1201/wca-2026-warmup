/**
 * detail.js — Nominee detail page (detail.html, scss/_detail-page.scss).
 */

import Lenis from "lenis";
import { loader } from "../shared/intro-state.js";
import { lockScroll } from "../shared/opening.js";
import { onPageScroll } from "../shared/util.js";

// ── Nominee detail page (detail.html, scss/_detail-page.scss) ──
// Opening: the photo opens from the line of the preloader, then the text of scene 1 comes in (.is-in).
// After that the scenes follow the scroll position; p counts screens scrolled:
//   0   → 1.45 AUTO  logo shrinks, texts leave, photo turns dark and blurred, category and a faint title appear
//   1.5 → 2.8        the title lights up word by word, then vote button and description
//   3.6 → 5.2        the panel shrinks into the top left corner while the video grows out of the bottom right one
//   5.4 → 6.4  AUTO  the video moves to one half, the credits come in on the other
//   6.8 →            the article
// AUTO: the first bit of scrolling is enough, the rest plays by itself (and back again when scrolling up).
export const detailPage = () => {
  const track = document.querySelector(".detail-page__track");
  if (!track || track.dataset.ready) return;
  track.dataset.ready = "true";

  const $ = (name) => track.querySelector(`.detail-page__${name}`);
  const root = document.documentElement;
  const stage = $("stage");
  const panel = $("panel");
  const photo = $("photo");
  const [logo, slogan, awards, shade, bg, info, vote, foot, title] = ["logo", "slogan", "awards", "shade", "bg", "info", "vote", "foot", "title"].map($);
  const hint = $("hint--first");
  const box = $("video");
  const video = box.querySelector("video");
  const play = $("play");
  const credits = $("credits");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = matchMedia("(max-width: 767px)");
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const smooth = (v) => v * v * (3 - 2 * v);

  // ── blurred versions of the photo, made here so that every nominee needs nothing but the photo itself ──
  // `sigma` in pixels of a picture 301 px high, `light` = brightness
  const BLUR_H = 301;
  const blurBox = (data, w, h, r) => {
    // three box blurs in each direction ≈ gaussian
    const size = 2 * r + 1;
    let from = data;
    let to = new Float32Array(data.length);
    for (let pass = 0; pass < 6; pass += 1) {
      const [n, m, step, line] = pass % 2 ? [w, h, w * 3, 3] : [h, w, 3, w * 3];
      for (let i = 0; i < n; i += 1)
        for (let c = 0; c < 3; c += 1) {
          const at0 = i * line + c;
          const last = at0 + (m - 1) * step;
          let sum = from[at0] * (r + 1);
          for (let k = 1; k <= r; k += 1) sum += from[Math.min(at0 + k * step, last)];
          for (let k = 0; k < m; k += 1) {
            const at1 = at0 + k * step;
            to[at1] = sum / size;
            sum += from[Math.min(at1 + (r + 1) * step, last)] - from[Math.max(at1 - r * step, at0)];
          }
        }
      [from, to] = [to, from];
    }
    return from;
  };
  const paintBlur = (canvas) => {
    if (!photo.naturalWidth) return;
    const { sigma, light } = canvas.dataset;
    const h = BLUR_H;
    const w = Math.round((h * photo.naturalWidth) / photo.naturalHeight);
    Object.assign(canvas, { width: w, height: h });
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    pen.imageSmoothingQuality = "high";
    pen.drawImage(photo, 0, 0, w, h);
    try {
      const image = pen.getImageData(0, 0, w, h);
      const px = new Float32Array(w * h * 3);
      for (let i = 0, k = 0; i < image.data.length; i += 1) if (i % 4 < 3) px[k++] = image.data[i];
      const out = blurBox(px, w, h, Math.max(1, Math.round(sigma * 0.98)));
      // a trace of noise keeps the soft gradients free of steps
      for (let i = 0, k = 0; i < image.data.length; i += 1) if (i % 4 < 3) image.data[i] = out[k++] * light + Math.random();
      pen.putImageData(image, 0, 0);
      canvas.style.filter = "";
    } catch {
      // photo from another domain without CORS: its pixels cannot be read, the browser blurs instead
      canvas.style.filter = `blur(calc(var(--screen) * ${sigma / h})) brightness(${light})`;
    }
  };
  const newBlur = (sigma, light) => {
    const canvas = document.createElement("canvas");
    canvas.className = "detail-page__blur";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.dataset, { sigma, light });
    bg.append(canvas);
    return canvas;
  };
  const blurs = [newBlur(3, 0.81), newBlur(10, 0.6)];
  const paintBlurs = () => bg.querySelectorAll("canvas").forEach(paintBlur);
  if (photo.complete) paintBlurs();
  photo.addEventListener("load", paintBlurs); // also when a phone is turned and the other picture is used

  // every word gets its own span; a <br> in the title is kept (desktop only, see the scss)
  const lines = title.innerHTML.split(/<br\s*\/?>/).map((line) => line.trim().split(/\s+/));
  title.setAttribute("aria-label", lines.flat().join(" "));
  const wrap = (word) => `<span class="detail-page__word" aria-hidden="true"><span>${word}</span></span>`;
  title.innerHTML = lines.map((line) => line.map(wrap).join(" ")).join(" <br />");
  const words = [...title.children].filter((el) => el.tagName === "SPAN");
  const desc = $("desc");
  const text = desc.textContent.trim().replace(/\s+/g, " ");
  desc.innerHTML = `<span class="sr-only">${text}</span>${text.split(" ").map(wrap).join(" ")}`;
  const descWords = [...desc.querySelectorAll(".detail-page__word")];
  // the text comes in row by row: --row = the row a word stands in, counted again when the lines wrap differently
  const countRows = () =>
    [words, descWords].forEach((list) => {
      let row = -1;
      let top = -Infinity;
      list
        .map((el) => el.offsetTop)
        .forEach((y, i) => {
          if (y > top + 2) (row += 1), (top = y);
          list[i].style.setProperty("--row", row);
        });
      list[0].parentElement.style.setProperty("--rows", row + 1);
      if (list === words) info.style.setProperty("--title-rows", row + 1);
    });
  countRows();
  document.fonts?.ready.then(countRows);
  addEventListener("resize", countRows);

  // ── smooth scrolling (Lenis); on iPhones the page scrolls inside .home-layout ──
  const frame = root.classList.contains("is-frame-scroll") && document.querySelector(".home-layout");
  const lenis = calm
    ? null
    : new Lenis({
        ...(frame && { wrapper: frame, content: frame.querySelector(".detail-page__content") }),
        lerp: 0.1,
        smoothKeyboard: true,
        autoRaf: true,
        prevent: (el) => !!el.closest?.(".site-menu, .fancybox__container, .fancybox__dialog")
      });
  // one screen of scrolling; does not change when the address bar of a phone comes and goes
  const steps = () => (phone.matches ? 6.7 : 7.8); // height of the track in screens (scss: --steps)
  const screenStep = () => track.offsetHeight / steps();
  const progress = () => Math.max(0, -track.getBoundingClientRect().top / screenStep());

  // ── the two passages that play by themselves ──
  const AUTO = [
    { from: 0, to: 1.45, time: 1.9 },
    { from: 5.4, to: 6.4, time: 1.3 }
  ];
  let playing = false; // an automatic passage is running
  let touching = false;
  let lastP = 0;
  let direction = 1;
  let restTimer = 0;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const autoPassage = (p, dir) => AUTO.find(({ from, to }) => (!phone.matches || from < 5) && (dir > 0 ? p > from - 0.02 && p < to - 0.02 : p > from + 0.02 && p < to + 0.02));
  const runPassage = (passage, dir) => {
    if (playing || !lenis) return;
    playing = true;
    const end = dir > 0 ? passage.to : passage.from;
    const left = Math.abs(end - progress()) / (passage.to - passage.from);
    const done = () => (playing = false);
    const duration = Math.max(0.6, passage.time * left);
    const safety = setTimeout(done, duration * 1000 + 400);
    lenis.scrollTo(end * screenStep(), {
      duration,
      easing: ease,
      lock: true,
      force: true,
      onComplete: () => {
        clearTimeout(safety);
        setTimeout(done, 120); // swallows the tail of a trackpad swipe
      }
    });
  };
  // Fingers move the page natively, that cannot be taken over half-way: decide at the first movement of the finger,
  // and once more when the page has come to rest inside a passage.
  if (lenis) {
    let startY = 0;
    let first = false;
    let held = false;
    addEventListener("touchstart", (e) => ((touching = true), (first = true), (held = false), (startY = e.touches[0].clientY)), { passive: true });
    addEventListener(
      "touchmove",
      (e) => {
        const dy = startY - e.touches[0].clientY;
        if (first && Math.abs(dy) > 2 && e.touches.length === 1 && !root.classList.contains("is-intro") && !root.classList.contains("is-menu-open")) {
          first = false;
          const passage = !playing && autoPassage(progress(), Math.sign(dy));
          if (passage) {
            held = true;
            runPassage(passage, Math.sign(dy));
          }
        }
        if ((held || playing) && e.cancelable) e.preventDefault();
      },
      { passive: false }
    );
    const lift = (e) => {
      touching = e.touches.length > 0;
      rest();
    };
    addEventListener("touchend", lift, { passive: true });
    addEventListener("touchcancel", lift, { passive: true });
  }
  // End / Home go all the way, straight through the passages
  let jumping = 0;
  addEventListener("keydown", (e) => {
    if (e.key !== "End" && e.key !== "Home") return;
    clearTimeout(jumping);
    jumping = setTimeout(() => (jumping = 0), 2500);
  }, { capture: true });
  let byTouch = false;
  addEventListener("pointerdown", (e) => (byTouch = e.pointerType === "touch"), { passive: true, capture: true });
  addEventListener("wheel", () => (byTouch = false), { passive: true, capture: true });
  const rest = () => {
    clearTimeout(restTimer);
    restTimer = setTimeout(() => {
      const passage = !touching && autoPassage(progress(), direction);
      if (passage && !(direction > 0 && progress() < 0.02)) runPassage(passage, direction);
    }, 140);
  };

  // ── video ──
  let wanted = true; // false once the visitor has paused it
  let near = false;
  const syncVideo = () => (near && wanted ? video.play().catch(() => {}) : video.pause());
  const label = () => {
    play.classList.toggle("is-playing", !video.paused);
    play.setAttribute("aria-label", video.paused ? "Phát video" : "Tạm dừng video");
  };
  const toggle = () => {
    wanted = video.paused;
    syncVideo();
  };
  video.addEventListener("play", label);
  video.addEventListener("pause", label);
  play.addEventListener("click", toggle);
  box.addEventListener("click", toggle); // the button trails a little behind the mouse

  // The button rests in the middle of the visible video and follows the mouse while it is over the video
  const at = { x: 0, y: 0, scale: 0 }; // resting place
  const area = { left: 0, top: 0, right: 0, bottom: 0 }; // visible part of the video, inside the stage
  const lag = { x: 0, y: 0 }; // current distance from the resting place
  let mouse = null;
  let gliding = 0;
  const placeButton = () =>
    (play.style.transform = `translate3d(${at.x + lag.x}px, ${at.y + lag.y}px, 0) translate(-50%, -50%) scale(${at.scale})`);
  const glide = () => {
    const over = mouse && mouse.x > area.left && mouse.x < area.right && mouse.y > area.top && mouse.y < area.bottom;
    box.classList.toggle("is-followed", !!over);
    const goal = over ? { x: mouse.x - at.x, y: mouse.y - at.y } : { x: 0, y: 0 };
    lag.x += (goal.x - lag.x) * 0.16;
    lag.y += (goal.y - lag.y) * 0.16;
    const still = Math.abs(goal.x - lag.x) + Math.abs(goal.y - lag.y) < 0.3;
    if (still) Object.assign(lag, goal);
    placeButton();
    gliding = still ? 0 : requestAnimationFrame(glide);
  };
  const follow = () => (gliding ||= requestAnimationFrame(glide));
  if (matchMedia("(hover: hover)").matches && !calm) {
    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const top = stage.getBoundingClientRect().top;
      mouse = { x: e.clientX, y: e.clientY - top };
      if (at.scale > 0 && near) follow();
    }, { passive: true });
    root.addEventListener("pointerleave", () => {
      mouse = null;
      follow();
    });
  }

  // ── nav + bar of the article ──
  // They arrive with the article, scroll away with it, and slide back in as soon as the visitor scrolls up.
  const article = document.querySelector(".detail-article");
  const bar = article.querySelector(".detail-bar");
  let shown = false; // brought back by scrolling up
  let lastTop = 0;
  // Phones: the finger scrolls ahead of any script, so nothing follows the page there; the bars lie over the page and
  // only slide in (scrolling up) or out (scrolling down), as a transition (scss: .is-on).
  let travel = 0; // px in the current direction
  const drawPhoneBars = (header, top) => {
    const moved = lastTop - top;
    lastTop = top;
    if (moved * travel < 0) travel = 0;
    travel += moved;
    if (root.classList.contains("is-menu-open")) return;
    if (top > -8 || travel > 12) shown = false;
    else if (travel < -28) shown = true;
    [header, bar].forEach((el) => {
      if (el.style.transform || el.style.visibility) el.style.transform = el.style.visibility = "";
      el.classList.toggle("is-on", shown);
    });
  };
  // Parallax of the pictures in the article: css scroll timelines do it (scss: detailParallax); browsers without them get it here
  const frames = [...article.querySelectorAll(".detail-article__photo, .detail-article__side")];
  const drawPictures = () => {
    frames.forEach((el) => {
      const sticky = el.matches(".detail-article__side") && !phone.matches;
      const box = el.getBoundingClientRect();
      if (!sticky && (box.bottom < -100 || box.top > innerHeight + 100)) return;
      const at01 = clamp((innerHeight - box.top) / (innerHeight + box.height));
      el.firstElementChild.style.transform = sticky ? "" : `translate3d(0, ${(at01 * 2 - 1) * 9.6}%, 0)`;
    });
  };
  const scripted = !calm && !CSS.supports("animation-timeline: view()");
  const drawBars = () => {
    const header = document.querySelector(".site-header");
    if (!header) return;
    const top = article.getBoundingClientRect().top;
    if (phone.matches) return drawPhoneBars(header, top);
    const height = header.offsetHeight + bar.offsetHeight;
    const moved = lastTop - top; // > 0: scrolling down
    lastTop = top;
    let y = top;
    if (top > 0) {
      shown = false;
      [header, bar].forEach((el) => el.classList.remove("is-gliding"));
    } else {
      if (Math.abs(moved) > 1) {
        const was = shown;
        shown = moved < 0;
        // away from the top of the article they glide; near it they simply move with the page
        if (was !== shown) [header, bar].forEach((el) => el.classList.toggle("is-gliding", shown || -top > height));
      }
      y = shown || root.classList.contains("is-menu-open") ? 0 : -Math.min(-top, height);
    }
    const visible = top < innerHeight;
    [header, bar].forEach((el) => {
      el.style.visibility = visible ? "visible" : "hidden";
      el.style.transform = y ? `translate3d(0, ${y}px, 0)` : "none";
    });
  };

  // ── drawing ──
  const show = (el, opacity) => {
    el.style.opacity = opacity;
    el.style.visibility = opacity > 0 ? "" : "hidden";
  };
  let last = "";
  const draw = () => {
    drawBars();
    if (scripted) drawPictures();
    const height = stage.offsetHeight;
    const width = stage.offsetWidth;
    const p = progress();
    const key = `${p.toFixed(4)} ${height} ${width}`;
    if (key === last) return;
    last = key;

    if (Math.abs(p - lastP) > 0.0005) {
      direction = p > lastP ? 1 : -1;
      lastP = p;
      if (!playing && !touching && !jumping && !root.classList.contains("is-intro")) {
        const passage = autoPassage(p, direction);
        if (passage) byTouch ? rest() : runPassage(passage, direction);
      }
    }
    if (p > 8) return; // the scenes are out of sight
    const seg = (a, b) => clamp((p - a) / (b - a));

    const mob = phone.matches;
    const leave = smooth(seg(0, 0.85));
    logo.style.transform = `scale(${1 - leave * (1 - 245 / 476)})`;
    slogan.style.transform = `translate3d(${-leave * 115}%, 0, 0)`;
    // the big rows and the scroll hint leave to the right as one group
    hint.style.transform = awards.style.transform = `translate3d(${leave * width * 1.04}px, 0, 0)`;
    [slogan, hint, awards].forEach((el) => (el.style.visibility = leave < 1 ? "" : "hidden"));

    const dark = seg(0.45, 1.25);
    bg.style.transform = `scale(${1 + 0.05 * smooth(seg(0, 1.3))})`;
    show(blurs[0], clamp(dark * 2));
    show(blurs[1], clamp(dark * 2 - 1));
    show(shade, 1 - dark);

    show(info, seg(0.72, 0.95));
    if (p > 0.95) info.classList.add("is-rows");
    else if (p < 0.72) info.classList.remove("is-rows");
    if (p > 2.9) desc.classList.add("is-rows");
    else if (p < 2.75) desc.classList.remove("is-rows");
    const lit = seg(1.5, 2.8) * words.length;
    words.forEach((word, i) => (word.style.opacity = 0.2 + 0.8 * clamp(lit - i)));
    const button = smooth(seg(2.7, 3));
    show(vote, button);
    vote.style.translate = `0 ${(1 - button) * 60}%`;
    const more = smooth(seg(2.85, 3.2));
    foot.style.setProperty("--more", more);

    const k = seg(3.6, 5.2); // share of the screen that belongs to the video
    panel.style.transform = k ? `scale(${1 - k})` : "";
    panel.style.visibility = k < 1 ? "" : "hidden";
    panel.style.setProperty("--fade", clamp(1 - k * 1.75));

    // the video keeps its size, the credits push its edge aside: left half on desktop.
    // Phones: the 16:9 video on top and the credits under it are one sheet that grows; the names run in once it is full
    const c = mob ? 0 : seg(5.4, 6.4);
    const film = mob ? (width * 9) / 16 : height;
    const part = 1 - c * 0.5;
    box.style.transform = `scale(${k})`;
    box.style.clipPath = mob ? `inset(0 0 ${height - film}px 0)` : c ? `inset(0 ${(1 - part) * 100}% 0 0)` : "";
    video.style.transform = c ? `translate3d(${-c * 24.6}%, 0, 0)` : "";
    credits.style.transform = mob ? `scale(${k})` : `translate3d(${(1 - c) * 100}%, 0, 0)`;
    credits.style.visibility = (mob ? k : c) ? "visible" : "hidden";
    if (mob ? k > 0.97 : c > 0.4) credits.classList.add("is-in");
    else if (mob ? k < 0.94 : c < 0.05) credits.classList.remove("is-in");

    Object.assign(area, { left: width * (1 - k), top: height * (1 - k), right: mob ? width : width * part, bottom: mob ? height * (1 - k) + film * k : height });
    at.x = (area.left + area.right) / 2;
    at.y = (area.top + area.bottom) / 2;
    // phones: no button while the video grows, it fades in once the video is almost full
    const ripe = mob ? smooth(clamp((k - 0.88) / 0.12)) : 1;
    at.scale = mob ? 1 : clamp(k * 3);
    play.style.opacity = ripe;
    play.style.pointerEvents = ripe < 0.5 ? "none" : "";
    box.style.visibility = play.style.visibility = k ? "visible" : "hidden";
    if (mouse && k) follow();
    placeButton();
    const inSight = k > 0.1 && p < steps() - 0.05;
    if (inSight !== near) {
      near = inSight;
      syncVideo();
    }
  };
  let queued = 0;
  const update = () => (queued ||= requestAnimationFrame(() => ((queued = 0), draw())));
  onPageScroll(update);
  addEventListener("resize", update);
  document.addEventListener("htmlModulesLoaded", update);
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["class"] }); // menu opened / closed
  draw();

  // ── sharing ──
  article.querySelector("[data-share=facebook]").addEventListener("click", () => {
    const url = encodeURIComponent(location.origin + location.pathname);
    open(`https://www.facebook.com/sharer/sharer.php?u=${url}`, "_blank", "noopener,width=640,height=560");
  });
  const copy = article.querySelector("[data-share=copy]");
  const tip = copy.querySelector(".detail-bar__tip");
  let tipTimer = 0;
  copy.addEventListener("click", async () => {
    let text = "Đã sao chép";
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname);
    } catch {
      text = "Không sao chép được";
    }
    tip.textContent = text;
    copy.classList.add("is-tip");
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => copy.classList.remove("is-tip"), 1800);
  });
  window.Fancybox?.bind("[data-zoom]", { hideScrollbar: false });

  // ── opening ──
  // Works with any photo: it comes up dim, a wide light opens from the face (--focus-x/y) over the whole picture
  // then the texts run in (times: scss, "opening").
  // phones: the two big rows take the full width between the margins
  const fitAwards = () => {
    awards.style.fontSize = "";
    if (!phone.matches) return;
    const room = stage.clientWidth - 2 * parseFloat(getComputedStyle(awards).right);
    awards.style.fontSize = `${(parseFloat(getComputedStyle(awards).fontSize) * room) / awards.offsetWidth}px`;
  };
  fitAwards();
  document.fonts?.ready.then(fitAwards);
  addEventListener("resize", fitAwards);

  // "→ Trái tim hát": both run in from the left close together; the arrow settles in its place, the text runs on to its own
  const runSlogan = () => {
    const arrow = slogan.querySelector("svg");
    const words3 = slogan.querySelector(".detail-page__slogan-text");
    const em = parseFloat(getComputedStyle(slogan).fontSize);
    const row = arrow.parentElement.getBoundingClientRect().left;
    const arrowEnd = arrow.getBoundingClientRect().right - row + em * 0.28;
    const box3 = words3.getBoundingClientRect();
    const rest3 = box3.left - row - arrowEnd; // way of the text after the arrow has stopped
    const start = arrowEnd + box3.width + em * 0.2;
    const soft = em * 0.45; // how gently the arrow lets go
    const N = 60;
    const frames = Array.from({ length: N + 1 }, (_, i) => {
      const s = -start + (start + rest3) * (1 - (1 - i / N) ** 2.4);
      return [i < N ? -soft * Math.log(1 + Math.exp(-s / soft)) : 0, s - rest3];
    });
    const timing = { duration: 900, delay: 250, fill: "backwards" };
    [arrow, words3].forEach((el, i) => el.animate(frames.map((f) => ({ transform: `translate3d(${f[i]}px, 0, 0)` })), timing));
  };

  if (!root.classList.contains("is-intro")) return stage.classList.add("is-in");
  const veil = document.createElement("div");
  veil.className = "detail-page__veil";
  bg.append(veil);
  const unlock = lockScroll();
  lenis?.stop();
  photo.decode().catch(() => {}).then(() => {
    paintBlurs();
    loader.step("data");
    loader.step("art");
  });
  loader.full.then(() => {
    root.classList.add("is-hero-open");
    setTimeout(() => {
      stage.classList.add("is-in");
      runSlogan();
    }, 850);
    setTimeout(() => {
      root.classList.remove("is-intro", "is-hero-open");
      veil.remove();
      unlock();
      lenis?.resize();
      lenis?.start();
    }, 2700);
  });
};
