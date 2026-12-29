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
//   0   → 1.6  AUTO  everything but the photo leaves, then the coloured block pushes the photo to the left and its lines
//                    rise out of their masks from top to bottom (phones: the block comes from below)
//   2.3 →            the lines leave, photo and colour stay
//   2.7 → 4.2        the panel shrinks into the top left corner while the video grows out of the bottom right one
//   4.6 → 5.6  AUTO  the video moves to one half, the credits come in on the other (phones: they come with the video)
//   6                the article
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
  const [logo, slogan, awards, shade, bg, info, title] = ["logo", "slogan", "awards", "shade", "bg", "info", "title"].map($);
  const hint = $("hint--first");
  const box = $("video");
  const video = box.querySelector("video");
  const play = $("play");
  const credits = $("credits");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = matchMedia("(max-width: 767px)");
  const clamp = (v) => Math.min(1, Math.max(0, v));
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
  const steps = () => (phone.matches ? 5.6 : 7); // height of the track in screens (scss: --steps)
  const screenStep = () => track.offsetHeight / steps();
  const progress = () => Math.max(0, -track.getBoundingClientRect().top / screenStep());

  // ── the two passages that play by themselves ──
  const AUTO = [
    { from: 0, to: 1.6, time: 2.1 },
    { from: 4.6, to: 5.6, time: 1.3 }
  ];
  let playing = false; // an automatic passage is running
  let touching = false;
  let lastP = 0;
  let direction = 1;
  let restTimer = 0;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const autoPassage = (p, dir) => AUTO.find(({ from, to }) => (!phone.matches || from < 4) && (dir > 0 ? p > from - 0.02 && p < to - 0.02 : p > from + 0.02 && p < to + 0.02));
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
  const focus = Object.fromEntries(["x", "y"].map((axis) => [axis, parseFloat(getComputedStyle(bg).getPropertyValue(`--focus-${axis}`)) / 100 || 0.4]));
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
    if (p > steps() + 0.2) return; // the scenes are out of sight
    const seg = (a, b) => clamp((p - a) / (b - a));

    const mob = phone.matches;
    // scene 1 leaves the way it stands: logo, slogan and the big rows to the left, the scroll hint to the right
    const leave = smooth(seg(0, 0.75));
    const out = -leave * width * 0.75;
    [logo, slogan, awards].forEach((el) => (el.style.transform = `translate3d(${out}px, 0, 0)`));
    hint.style.transform = `translate3d(${leave * width * 0.3}px, 0, 0)`;
    [logo, slogan, hint, awards].forEach((el) => (el.style.visibility = leave < 1 ? "" : "hidden"));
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
    bg.style.transform = push ? `translate3d(${x * push}px, ${y * push}px, 0) scale(${1 + (size - 1) * push})` : "";

    if (p > 1.22) info.classList.add("is-rows");
    else if (p < 0.9) info.classList.remove("is-rows");
    if (p > 2.3) info.classList.add("is-out");
    else if (p < 2.2) info.classList.remove("is-out");

    const k = seg(2.7, 4.2); // share of the screen that belongs to the video
    panel.style.transform = k ? `scale(${1 - k})` : "";
    panel.style.visibility = k < 1 ? "" : "hidden";

    // the video keeps its size, the credits push its edge aside: left half on desktop.
    // Phones: the 16:9 video on top and the credits under it are one sheet that grows; the names run in once it is full
    const c = mob ? 0 : seg(4.6, 5.6);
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

  // ── opening ──
  // Works with any photo: it comes up dim, a wide light opens from the face (--focus-x/y) over the whole picture
  // then the texts run in (times: scss, "opening").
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

  if (!root.classList.contains("is-intro")) return stage.classList.add("is-in");
  const veil = document.createElement("div");
  veil.className = "detail-page__veil";
  bg.append(veil);
  const unlock = lockScroll();
  lenis?.stop();
  photo.decode().catch(() => {}).then(() => {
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
