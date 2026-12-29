/**
 * scroll-effects.js — Reveal on scroll + parallax.
 */

import { onPageScroll } from "./util.js";

// ── Scroll effects: reveal elements as they enter the viewport + parallax on large images ──
const REVEAL_SELECTORS = [
  ".article-list--nominee .article-item",
  ".timeline__head",
  ".timeline-item",
  ".recap__inner",
  ".news__title",
  ".article-list--news .article-item"
];

// `amount` = fallback max shift (fraction of the frame height); the live value is read from the element's
// CSS custom property `--parallax` (per breakpoint) and must stay inside the over-scan defined in CSS
const PARALLAX_TARGETS = [
  { selector: ".timeline-item__img", amount: 0.16 },
  { selector: ".recap", amount: 0.16 }
];

// About belongs to the opening sequence (pageIntro), so it is registered only after the nav has appeared.
// Mobile: title → label → "scroll" hint → text + button. Desktop: head, then title.
const ABOUT_REVEAL = {
  mobile: [".about__title", ".about__label", ".about__scroll", ".about__content"],
  desktop: [".about__head", ".about__title"]
};
const ABOUT_STAGGER = { mobile: 0.3, desktop: 0.08 };

let revealObserver = null;
let isParallaxBound = false;
let parallaxFrame = 0;
const parallaxItems = new Map(); // el -> { amount (fallback), live (read from CSS) }

const finishReveal = (el) => {
  el.removeAttribute("data-reveal");
  el.classList.remove("is-in");
  el.style.removeProperty("--rd");
  el.dataset.revealDone = "1";
};

const showReveal = (el) => {
  revealObserver.unobserve(el);
  el.classList.add("is-in");
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    finishReveal(el);
  };
  el.addEventListener("transitionend", (e) => e.target === el && e.propertyName === "transform" && end());
  setTimeout(end, 2600); // fallback if transitionend never fires
};

const ensureRevealObserver = () => {
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => entries.forEach((en) => en.isIntersecting && showReveal(en.target)),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );
  }
};

export const revealAbout = () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  ensureRevealObserver();
  const mode = matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop";
  const els = ABOUT_REVEAL[mode].map((s) => document.querySelector(s)).filter(Boolean);
  els.forEach((el, i) => {
    el.style.setProperty("--rd", `${i * ABOUT_STAGGER[mode]}s`);
    el.setAttribute("data-reveal", "");
    revealObserver.observe(el);
  });
  // the stagger is only for the opening; what is reached later by scrolling shows at once
  setTimeout(() => els.forEach((el) => !el.classList.contains("is-in") && el.style.setProperty("--rd", "0s")), 1500);
};

const registerReveal = () => {
  ensureRevealObserver();

  for (const selector of REVEAL_SELECTORS) {
    document.querySelectorAll(selector).forEach((el) => {
      if (el.hasAttribute("data-reveal") || el.dataset.revealDone) return;
      const index = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
      el.style.setProperty("--rd", `${(index % 4) * 0.08}s`); // stagger siblings in a row
      el.setAttribute("data-reveal", "");
      revealObserver.observe(el);
    });
  }
};

// Nomination banner, the further back the slower: loose shapes (drawn faster in nominationCover) → copy 0.9× → artwork 0.8×.
// Values are the share of the scroll distance each layer falls behind the page.
const COVER_LAG = { copy: 0.1, artwork: 0.2 };
const COVER_OVERSCAN = 0.06; // the canvas is scaled 1.12 in _home.scss → 6% spare on each edge

const updateCoverParallax = (vh) => {
  const banner = document.querySelector(".nomination__cover");
  if (!banner) return;
  const r = banner.getBoundingClientRect();
  if (r.bottom < -100 || r.top > vh + 100) return;
  const dist = vh / 2 - (r.top + r.height / 2); // > 0: banner is above the viewport centre
  const spare = r.height * COVER_OVERSCAN;
  // never slide further than the spare artwork + the part of the banner that is off screen
  const down = spare + Math.max(0, -r.top);
  const up = spare + Math.max(0, r.bottom - vh);
  const artwork = Math.max(-up, Math.min(down, dist * COVER_LAG.artwork));
  banner.style.setProperty("--art-y", `${artwork.toFixed(1)}px`);
  banner.style.setProperty("--copy-y", `${(dist * COVER_LAG.copy).toFixed(1)}px`);
};

const updateParallax = () => {
  parallaxFrame = 0;
  const vh = window.innerHeight;
  updateCoverParallax(vh);
  parallaxItems.forEach(({ live }, el) => {
    const box = el.matches("img, canvas") ? el.parentElement : el;
    const r = box.getBoundingClientRect();
    if (r.bottom < -100 || r.top > vh + 100) return;
    // -1 (frame centre at the viewport bottom edge) … +1 (at the top edge)
    const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2)));
    el.style.setProperty("--py", `${(-p * r.height * live).toFixed(1)}px`);
  });
};

// per-breakpoint amplitude lives in CSS (--parallax) next to the over-scan it depends on
const readParallaxAmounts = () => {
  parallaxItems.forEach((item, el) => {
    const v = parseFloat(getComputedStyle(el).getPropertyValue("--parallax"));
    item.live = Number.isFinite(v) ? v : item.amount;
  });
};

const scheduleParallax = () => {
  if (!parallaxFrame) parallaxFrame = requestAnimationFrame(updateParallax);
};

const registerParallax = () => {
  for (const { selector, amount } of PARALLAX_TARGETS) {
    document.querySelectorAll(selector).forEach((el) => {
      if (!parallaxItems.has(el)) parallaxItems.set(el, { amount, live: amount });
    });
  }
  readParallaxAmounts();

  if (!isParallaxBound) {
    isParallaxBound = true;
    onPageScroll(scheduleParallax);
    window.addEventListener("resize", () => {
      readParallaxAmounts();
      scheduleParallax();
    });
  }
  scheduleParallax();
};

/**
 * Idempotent: initApp runs once on load and again after the HTML modules are injected,
 * so each call only picks up elements that were not registered yet.
 */
export const scrollEffects = () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  registerReveal();
  registerParallax();
};
