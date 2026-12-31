/**
 * detail.js — Nominee detail page (detail.html, scss/_detail-page.scss).
 */

import Lenis from "lenis";
import { loader } from "../shared/intro-state.js";
import { lockScroll } from "../shared/opening.js";
import { reveal } from "../shared/reveal.js";
import { onPageScroll } from "../shared/util.js";
import { colorsOf, lengthOf, prepareOpening, speedOf, tilesOf, tonesOf } from "./opening.js";

// ── Nominee detail page (detail.html, scss/_detail-page.scss) ──
// Opening: a black screen opens from the line of the preloader, the mosaic plays and turns into the photo (./opening.js),
// then the text of scene 1 comes in (.is-in).
// After that the scenes follow the scroll position; p counts screens scrolled:
//   0   → 1.6  AUTO  everything but the photo leaves, then the coloured block pushes the photo to the left and its lines
//                    rise out of their masks from top to bottom (phones: the block comes from below)
//   1.64 →           the first bit of scrolling makes the lines leave, nothing else moves
//   1.8 → 3.3        with the scroll: the coloured block spreads over the whole screen while that screen already shrinks into
//                    the top left corner and the video grows out of the bottom right one
//   3.7 → 4.7  AUTO  the video moves to one half, the credits come in on the other (phones: they come with the video)
//   5 → 6            nothing moves here any more, the article slides over it (phones: 3.7 → 4.7)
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
  const [slogan, awards, shade, bg, info, title, flood] = ["slogan", "awards", "shade", "bg", "info", "title", "flood"].map($);
  const hint = $("hint--first");
  const box = $("video");
  const video = box.querySelector("video");
  const play = $("play");
  const credits = $("credits");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches && !root.classList.contains("is-intro"); // is-intro: asked for with ?intro= (detail.html)
  const phone = matchMedia("(max-width: 767px)");
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const smooth = (v) => v * v * (3 - 2 * v);

  // ── text that comes in line by line ──
  // every word gets its own mask; --row = the line it stands in, counted through the whole block and again when lines wrap differently
  title.setAttribute("aria-label", title.innerHTML.replace(/<[^>]+>/g, " ").trim().replace(/\s+/g, " "));
  const texts = [...info.querySelectorAll("[data-lines], [data-line]")].map((el) => {
    if (el.matches("[data-line]")) return [el];
    const wrap = (word) => `<span class="detail-page__word"><span>${word}</span></span>`;
    el.innerHTML = el.innerHTML
      .split(/<br\s*\/?>/)
      .map((line) => line.trim().split(/\s+/).map(wrap).join(" "))
      .join("<br />");
    return [...el.querySelectorAll(".detail-page__word")];
  });
  const countRows = () => {
    let row = -1;
    texts.forEach((list) => {
      let top = -Infinity;
      list
        .map((el) => el.offsetTop)
        .forEach((y, i) => {
          if (y > top + 2) (row += 1), (top = y);
          list[i].style.setProperty("--row", row);
        });
    });
  };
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
  const steps = () => (phone.matches ? 5.7 : 7); // height of the track in screens (scss: --steps); the article lies over the last one
  const screenStep = () => track.offsetHeight / steps();
  const progress = () => Math.max(0, -track.getBoundingClientRect().top / screenStep());

  // ── the two passages that play by themselves ──
  const AUTO = [
    { from: 0, to: 1.6, time: 2.1 },
    { from: 3.7, to: 4.7, time: 1.2, desktop: true, easing: (t) => 1 - (1 - t) ** 2.4 } // reached while scrolling: goes on at that speed instead of starting from a stop
  ];
  let playing = false; // an automatic passage is running
  let touching = false;
  let lastP = 0;
  let direction = 1;
  let restTimer = 0;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  // finger: a new swipe starts here, so the end of one passage may be the start of the next. Otherwise the page has to have left that
  // resting place a little, or the passages would run into each other
  const autoPassage = (p, dir, finger = false) => {
    const gap = finger ? -0.02 : 0.02;
    return AUTO.find(({ from, to, desktop }) => !(desktop && phone.matches) && (dir > 0 ? p > from + (from ? gap : -0.02) && p < to - 0.02 : p > from + 0.02 && p < to - gap));
  };
  // The tail of a trackpad swipe or of a spun wheel goes on after a passage has arrived: it is swallowed until it is quiet
  let settling = false;
  let lastWheel = 0;
  addEventListener("wheel", (e) => {
    lastWheel = performance.now();
    if (!settling || e.ctrlKey || e.target.closest?.(".site-menu, .fancybox__container")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { passive: false, capture: true });
  const settle = (done) => {
    const start = performance.now();
    settling = true;
    const check = () => {
      const now = performance.now();
      if (now - lastWheel < 110 && now - start < 1200) return void setTimeout(check, 30);
      settling = false;
      done();
    };
    setTimeout(check, 120);
  };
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
      easing: passage.easing || ease,
      lock: true,
      force: true,
      onComplete: () => {
        clearTimeout(safety);
        settle(done);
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
          const passage = !playing && autoPassage(progress(), Math.sign(dy), true);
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
  // The file is loaded and its decoder started while scene 2 stands still, otherwise the page stutters when the video opens
  let warm = false;
  const warmUp = () => {
    if (warm) return;
    warm = true;
    video.preload = "auto";
    video.play().then(() => near || video.pause()).catch(() => {});
    article.querySelectorAll(".detail-article__intro img, .detail-article__row--open img, .detail-article__pop img").forEach((img) => {
      img.loading = "eager";
      img.decode().catch(() => {});
    });
  };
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
  box.addEventListener("click", toggle); // the button trails behind the mouse

  // The button rests in the middle of the visible video. While the film fills the screen it runs after the mouse, a little late;
  // the pointer itself stays visible
  const at = { x: 0, y: 0, scale: 0 }; // resting place
  let full = false; // the film fills the whole screen: only then the button runs after the mouse
  const lag = { x: 0, y: 0 }; // current distance from the resting place
  let mouse = null;
  let gliding = 0;
  const placeButton = () =>
    (play.style.transform = `translate3d(${at.x + lag.x}px, ${at.y + lag.y}px, 0) translate(-50%, -50%) scale(${at.scale})`);
  const glide = () => {
    const over = full && mouse;
    const goal = over ? { x: mouse.x - at.x, y: mouse.y - at.y } : { x: 0, y: 0 };
    lag.x += (goal.x - lag.x) * 0.085;
    lag.y += (goal.y - lag.y) * 0.085;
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

  // ── nav + bar ──
  // The nav stands over scene 1 from the start and makes room for the other scenes; in the article it hides while scrolling
  // down and comes back while scrolling up, on phones together with the bar. Transition: scss, .is-on
  const article = document.querySelector(".detail-article");
  const bar = article.querySelector(".detail-bar");
  let shown = false; // brought back by scrolling up
  let lastTop = 0;
  let travel = 0; // px in the current direction
  const drawBars = () => {
    const header = document.querySelector(".site-header");
    if (!header) return;
    const top = article.getBoundingClientRect().top;
    const moved = lastTop - top; // > 0: scrolling down
    lastTop = top;
    if (moved * travel < 0) travel = 0;
    travel += moved;
    if (root.classList.contains("is-menu-open")) return;
    if (top > -8 || travel > 12) shown = false;
    else if (travel < -28) shown = true;
    header.classList.toggle("is-on", shown || (progress() < 0.12 && stage.classList.contains("is-in")));
    bar.classList.toggle("is-on", shown && article.getBoundingClientRect().bottom > innerHeight * 0.6); // not over the other nominees and the footer
  };
  // Parallax of the pictures in the article that are not pinned: css scroll timelines do it (scss: detailParallax); browsers without them get it here
  const frames = [...article.querySelectorAll(".detail-article__photo, .detail-article__side, .detail-article__portrait")].filter((el) => !el.closest(".detail-article__row--open") || !el.matches(".detail-article__side"));
  const drawPictures = () => {
    frames.forEach((el) => {
      if (el.matches(".detail-article__side") && !phone.matches) return void (el.firstElementChild.style.transform = ""); // pinned: stands still
      const box = el.getBoundingClientRect();
      if (box.bottom < -100 || box.top > innerHeight + 100) return;
      const at01 = clamp((innerHeight - box.top) / (innerHeight + box.height));
      el.firstElementChild.style.transform = `translate3d(0, ${(at01 * 2 - 1) * 9.6}%, 0)`;
    });
  };
  // Picture that grows out of the page (scss: __pop) for browsers without scroll timelines
  const pop = article.querySelector(".detail-article__pop");
  const popFrame = pop.querySelector(".detail-article__pop-frame");
  const drawPop = () => {
    const top = pop.getBoundingClientRect().top;
    if (top > innerHeight * 1.1 || top < -innerHeight * 2) return;
    const t = phone.matches ? clamp((innerHeight - top) / (innerHeight * 0.7)) : clamp(1 - top / innerHeight);
    const small = parseFloat(getComputedStyle(popFrame).getPropertyValue("--small"));
    popFrame.style.transform = `translate3d(0, ${(1 - t) * 35}%, 0) scale(${small + (1 - small) * t})`;
  };
  const scripted = !calm && !CSS.supports("animation-timeline: view()");

  // ── first picture of the article ── it fills the screen, then moves to one side; the text comes up from below afterwards.
  // Phones: it stands in the text at its own proportions, nothing moves (scss)
  const opener = article.querySelector(".detail-article__row--open");
  const openerSide = opener.querySelector(".detail-article__side");
  const openerImg = openerSide.querySelector("img");
  const drawOpener = () => {
    if (phone.matches) return void (openerSide.style.clipPath = openerImg.style.transform = "");
    const row = opener.getBoundingClientRect();
    if (row.top > innerHeight || row.bottom < 0) return;
    const [w, h] = [openerSide.offsetWidth, openerSide.offsetHeight];
    const t = smooth(clamp((-row.top - h * 0.12) / (h * 0.75)));
    const vw = w * (1 - t * (1 - 0.4346));
    const ratio = openerImg.width / openerImg.height;
    // size: from "covers the screen" to "covers its part"
    const cover = (a, b) => Math.max(b, a / ratio);
    const tall = cover(w, h) + (cover(w * 0.4346, h) - cover(w, h)) * t;
    openerSide.style.clipPath = `inset(0 ${w - vw}px 0 0)`;
    openerImg.style.transform = `translate3d(${(vw - tall * ratio) / 2}px, ${-(tall - h) / 2}px, 0) scale(${tall / openerImg.offsetHeight})`;
  };

  // ── drawing ──
  const show = (el, opacity) => {
    el.style.opacity = opacity;
    el.style.visibility = opacity > 0 ? "" : "hidden";
  };
  const readFocus = () => Object.fromEntries(["x", "y"].map((axis) => [axis, parseFloat(getComputedStyle(bg).getPropertyValue(`--focus-${axis}`)) / 100 || 0.4]));
  let focus = readFocus();
  let last = "";
  let goneTimer = 0;
  const draw = () => {
    drawBars();
    drawOpener();
    if (scripted) drawPictures(), drawPop();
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
    if (p > steps() + 0.2) return; // the scenes are out of sight
    const seg = (a, b) => clamp((p - a) / (b - a));

    const mob = phone.matches;
    // scene 1 leaves to the left as one group: slogan, big rows and scroll hint
    const leave = smooth(seg(0, 0.75));
    [slogan, awards, hint].forEach((el) => {
      el.style.transform = `translate3d(${-leave * width * 1.05}px, 0, 0)`;
      el.style.visibility = leave < 1 ? "" : "hidden";
    });
    show(shade, 1 - leave);

    // scene 2: the block pushes, the photo gives way until it fills what is left; the face stays in the middle of its part
    const push = smooth(seg(0.55, 1.5));
    info.style.transform = mob ? `translate3d(0, ${(1 - push) * 100}%, 0)` : `translate3d(${(1 - push) * 100}%, 0, 0)`;
    info.style.visibility = push ? "visible" : "hidden";
    const room = mob ? { w: width, h: height - info.offsetHeight } : { w: width - info.offsetWidth, h: height };
    const pic = { x: photo.offsetLeft, y: photo.offsetTop, w: photo.offsetWidth, h: photo.offsetHeight };
    const size = Math.min(1, Math.max(room.w / pic.w, room.h / pic.h) * 1.004);
    const fit = (start, length, space, face, place = 0.47) => Math.min(-start * size, Math.max(space - (start + length) * size, space * place - face * size));
    const x = fit(pic.x, pic.w, room.w, focus.x * width);
    const y = fit(pic.y, pic.h, room.h, focus.y * height, mob ? 0.6 : 0.47);
    // scene 3: the colour goes on until it covers everything, the photo keeps giving way
    const spread = smooth(seg(1.8, 2.6));
    const [gx, gy] = mob ? [0, -spread * room.h * 0.5] : [-spread * room.w * 0.5, 0];
    bg.style.transform = push ? `translate3d(${x * push + gx}px, ${y * push + gy}px, 0) scale(${1 + (size - 1) * push})` : "";
    flood.style.visibility = spread ? "visible" : "hidden";
    flood.style.transform = mob ? `translate3d(0, ${room.h * (1 - spread)}px, 0)` : `translate3d(${room.w * (1 - spread)}px, 0, 0)`;

    if (p > 1.22) info.classList.add("is-rows");
    else if (p < 0.9) info.classList.remove("is-rows");
    if (p > 1.64 && direction > 0) info.classList.add("is-out");
    else if (p < 1.64 || (p < 1.9 && direction < 0)) info.classList.remove("is-out");

    if (p > 0.02) warmUp();

    const k = seg(1.8, 3.3); // share of the screen that belongs to the video
    panel.style.transform = k ? `scale(${1 - k})` : "";
    panel.style.visibility = k < 1 ? "" : "hidden";
    // what cannot be seen any more is not drawn either: every line of the text is a layer of its own
    const out = info.classList.contains("is-out");
    if (!out) {
      clearTimeout(goneTimer);
      goneTimer = 0;
      info.classList.remove("is-gone");
    } else goneTimer ||= setTimeout(() => info.classList.add("is-gone"), 2000); // once the last line has left
    photo.style.visibility = spread < 1 ? "" : "hidden";

    // the video keeps its size, the credits slide over it: left half on desktop.
    // Phones: the 16:9 video on top and the credits under it are one sheet that grows; the names run in once it is full
    const c = mob ? 0 : seg(3.7, 4.7);
    const film = mob ? (width * 9) / 16 : height;
    const part = 1 - c * 0.5;
    box.style.transform = `scale(${k})`;
    box.style.clipPath = mob ? `inset(0 0 ${height - film}px 0)` : ""; // desktop: the credits lie over the other half
    video.style.transform = c ? `translate3d(${-c * 24.6}%, 0, 0)` : "";
    credits.style.transform = mob ? `scale(${k})` : `translate3d(${(1 - c) * 100}%, 0, 0)`;
    credits.style.visibility = (mob ? k : c) ? "visible" : "hidden";
    if (mob ? k > 0.97 : c > 0.4) credits.classList.add("is-in");
    else if (mob ? k < 0.94 : c < 0.05) credits.classList.remove("is-in");

    full = !mob && k === 1 && c === 0 && p < steps() - 2;
    const left = width * (1 - k);
    const top = height * (1 - k);
    at.x = (left + (mob ? width : width * part)) / 2;
    at.y = (top + (mob ? top + film * k : height)) / 2;
    // phones: no button while the video grows, it fades in once the video is almost full
    const ripe = mob ? smooth(clamp((k - 0.88) / 0.12)) : 1;
    at.scale = mob ? 1 : clamp(k * 3);
    play.style.opacity = ripe;
    play.style.pointerEvents = ripe < 0.5 ? "none" : "";
    box.style.visibility = play.style.visibility = k ? "visible" : "hidden";
    if (mouse && k) follow();
    placeButton();
    const inSight = k > 0.1 && p < steps() - 1.02; // covered by the article
    if (inSight !== near) {
      near = inSight;
      syncVideo();
    }
  };
  let queued = 0;
  const update = () => (queued ||= requestAnimationFrame(() => ((queued = 0), draw())));
  onPageScroll(update);
  addEventListener("resize", update);
  document.addEventListener("htmlModulesLoaded", () => ((last = ""), update()));
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["class"] }); // menu opened / closed
  draw();

  // ── texts of the article appear when they are reached ──
  const a = (names) => names.split(" ").map((name) => `.detail-article__${name}`).join(", ");
  reveal(article, {
    words: `${a("title heading quote")}, .detail-article__facts h4, .detail-article__banner p`,
    lines: `${a("kicker lead")}, .detail-article__text p`,
    blocks: ".detail-article__facts li, .detail-article__banner footer, .detail-article__press h3, .detail-article__press li"
  });

  const others = document.querySelector(".detail-others");
  if (others) reveal(others, { words: ".detail-others__title", blocks: ".detail-others__item" });

  // ── sharing ── (Figma 1032:3317) phones open the share sheet of the system (Facebook, Zalo, messages…), elsewhere the link is copied
  document.querySelectorAll("[data-share]").forEach((button) => {
    const group = button.closest(".detail-page__cta");
    const tip = group.querySelector(".detail-page__tip");
    let tipTimer = 0;
    button.addEventListener("click", async () => {
      const url = location.origin + location.pathname;
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        try {
          return void (await navigator.share({ title: document.title, url }));
        } catch (error) {
          if (error.name === "AbortError") return; // closed by the visitor
        }
      }
      let text = "Đã sao chép liên kết";
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        text = "Không sao chép được";
      }
      tip.textContent = text;
      group.classList.add("is-tip");
      clearTimeout(tipTimer);
      tipTimer = setTimeout(() => group.classList.remove("is-tip"), 1800);
    });
  });

  // ── opening ──
  // The mosaic of ./opening.js ends in the photo, then the texts run in (times: scss, "opening").
  // Without its pictures: the photo comes up dim and a wide light opens from the face (--focus-x/y) over the whole picture.
  // phones: the two big rows take the full width between the margins
  const fitAwards = () => {
    awards.style.fontSize = "";
    if (!phone.matches) return;
    const room = stage.clientWidth - 2 * parseFloat(getComputedStyle(awards).left);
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

  if (!root.classList.contains("is-intro")) return stage.classList.add("is-in"), drawBars();
  const veil = document.createElement("div");
  veil.className = "detail-page__veil";
  const open = async (mosaic) => {
    const unlock = lockScroll();
    lenis?.stop();
    bg.append(veil);
    await loader.full;
    clearTimeout(window.WCA_INTRO_LIMIT); // safety net of detail.html: from here on nothing has to be waited for
    let wait = 850; // the texts come in while the light is still opening
    if (mosaic) {
      root.classList.add("is-mosaic");
      const played = mosaic();
      root.classList.add("is-hero-open");
      await played;
      wait = 0;
    } else root.classList.add("is-hero-open");
    await pause(wait);
    stage.classList.add("is-in");
    runSlogan();
    drawBars();
    await pause(1850);
    root.classList.remove("is-intro", "is-hero-open", "is-mosaic");
    veil.remove();
    unlock();
    lenis?.resize();
    lenis?.start();
  };

  // detail.html?intro=edit: panel to choose pictures and colour (./opening-editor.js), never loaded for visitors
  const replay = async (setup) => {
    const mosaic = await prepareOpening({ bg, photo }, setup);
    setup.onColor?.(mosaic?.color);
    lenis?.scrollTo(0, { immediate: true, force: true });
    stage.classList.remove("is-in");
    root.classList.add("is-intro");
    await open(mosaic);
  };
  // the editor tries another photo: { desk, mob, style } as in the page, see detail.html
  const setPhoto = async ({ desk, mob, style }) => {
    photo.parentElement.querySelector("source").srcset = mob;
    photo.src = desk;
    bg.setAttribute("style", style);
    await photo.decode().catch(() => {});
    focus = readFocus();
    last = "";
    draw();
  };
  const startEditor = async () => {
    if (!window.WCA_OPENING_EDITOR && !/[?&]intro=edit\b/.test(location.search)) return null;
    const start = window.WCA_OPENING_EDITOR || (await import(new URL(`js/detail/opening-editor.js?v=${window.WCA_VERSION}`, document.baseURI).href)).default;
    const pictures = [...new Set([...document.querySelectorAll(".detail-article img")].map((img) => img.currentSrc || img.src))].filter((src) => src && !/\.svg(\?|$)|^data:image\/svg/.test(src));
    return start({ bg, photo, setPhoto, replay, colorsOf, lengthOf, speedOf, tilesOf, tonesOf, pictures });
  };

  photo.decode().catch(() => {}).then(() => loader.step("data"));
  (async () => {
    const setup = await startEditor().catch((e) => console.warn(e));
    const mosaic = await prepareOpening({ bg, photo }, setup).catch(() => null);
    setup?.onColor?.(mosaic?.color);
    loader.step("art");
    await open(mosaic);
    setup?.onReady?.();
  })();
};
