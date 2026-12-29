/**
 * hero.js — Home: hero of the voting stage (Figma 907:8018, category list 907:10488, ranking folded 907:10793).
 *
 * The hero stays pinned under the nav while the page scrolls through the nominees (--step of scrolling each).
 * `at` = position in the list (0 = first nominee), follows the scroll softly. A card sits at slot = its index − at:
 *   slot 0 = zone 2 (active) · 1…4 = the staircase in zone 3 · 5 = waiting off the right edge · −1 = gone to the left, under zone 1
 */
import { heroDone, loader } from "../shared/intro-state.js";
import { LEAVE_HERO, scrollToTop, sectionTop } from "../shared/menu.js";
import { onPageScroll, pageScrollY } from "../shared/util.js";
import { cardPainter } from "./hero-cards.js";
import { CATEGORIES, nomineesOf } from "./nominees.js";

const FOLLOW = 6.5; // how quickly the cards catch up with the scroll (1/s)
const TOP_SPEED = 16; // cards per second at most, for jumps across the list
const BEND = { amount: 0.13, spring: 130, damping: 13 }; // softness: bend per card/s, and the spring that lets it settle
const DRAG = { side: 0.2, corner: 0.17 }; // how far (in slots) the right side / the top and bottom corners trail behind
const RUN_IN = 4.6; // slots the cards travel when a list opens
const SNAP_AFTER = 160; // ms without scrolling

// Figma, 960 × 943 zone: width, centre x, centre y measured from the bottom. The last two wait outside the frame.
const STAIRS = [
  [480, 240, 116.5],
  [360, 487, 259.65],
  [260, 682, 402.8],
  [200, 860, 576.2],
  [150, 1045, 730],
  [110, 1190, 850]
];
// Phones: shares of the screen width, x from the right edge of the active photo
const STAIRS_MOBILE = [
  [0.3, 0, 0.1875],
  [0.22, 0.14, 0.4],
  [0.155, 0.205, 0.58],
  [0.11, 0.25, 0.715],
  [0.08, 0.4, 0.8],
  [0.06, 0.52, 0.86]
];

const two = (n) => String(n).padStart(2, "0");
const short = (n) => (n < 1000 ? String(n) : `${+(n / 1000).toFixed(1)}k`);
const make = (tag, className, props = {}) => Object.assign(document.createElement(tag), { className, ...props });

export const heroVote = () => {
  const hero = document.querySelector(".hero-vote");
  if (!hero || hero.dataset.ready) return;
  hero.dataset.ready = "true";

  const $ = (name) => hero.querySelector(`.hero-vote__${name}`);
  const stage = $("stage");
  const photo = $("photo");
  const cardList = $("cards");
  const rankList = $("rank-list");
  const text = $("text");
  const title = $("title");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = matchMedia("(max-width: 767px), (max-width: 1199px) and (orientation: portrait)");

  let items = [];
  let cards = []; // { el, img }
  let rows = [];
  let active = -1;
  let painter = null;

  // ── geometry ──
  let slots = [];
  let tangents = [];
  let stageH = 0;
  const KEYS = ["x", "y", "w", "h"];

  const measure = () => {
    const s = stage.getBoundingClientRect();
    const p = photo.getBoundingClientRect();
    const box = { x: p.left - s.left, y: p.top - s.top, w: p.width, h: p.height };
    const right = box.x + box.w;
    if (narrow.matches) {
      const k = Math.min(1, box.h / (0.8 * s.width));
      slots = STAIRS_MOBILE.map(([w, x, cy]) => {
        const size = w * k * s.width;
        return { x: right + x * s.width, y: box.y + box.h - cy * k * s.width - size * 0.625, w: size, h: size * 1.25 };
      });
    } else {
      // scaled with the frame; what is left of the width is shared out, so the first card keeps to the left edge and the fourth to the right
      const zone = s.width - right;
      const k = Math.min(s.height / 943, (zone / 960) * 1.2);
      slots = STAIRS.map(([w, cx, cy], i) => ({
        x: Math.max(right + (cx - w / 2) * k + ((zone - 960 * k) * i) / 3, i > 3 ? s.width + 4 : 0), // the waiting ones stay outside
        y: s.height - cy * k - w * 0.625 * k,
        w: w * k,
        h: w * 1.25 * k
      }));
    }
    slots.unshift(box);
    tangents = slots.map((slot, i) => {
      const next = slots[i + 1] || slot;
      const before = slots[i - 1] || slot;
      return Object.fromEntries(KEYS.map((key) => [key, i ? (next[key] - before[key]) / 2 : 0]));
    });
    tangents[0].x = tangents[1].x; // no kink where a card passes the active place
    if (s.width !== measure.w || s.height !== measure.h) painter?.resize((measure.w = s.width), (measure.h = s.height));
    stageH = s.height;
  };

  // box at a (fractional) slot: a smooth curve through all places
  const boxAt = (d) => {
    if (d < 0) {
      const next = boxAt(d + 1); // pushed out by the card that takes over
      return { x: next.x - slots[0].w, y: slots[0].y, w: slots[0].w, h: slots[0].h };
    }
    const i = Math.min(slots.length - 2, Math.floor(d));
    const t = Math.min(1, d - i);
    const t2 = t * t;
    const t3 = t2 * t;
    const box = {};
    for (const key of KEYS) {
      box[key] =
        slots[i][key] * (2 * t3 - 3 * t2 + 1) + tangents[i][key] * (t3 - 2 * t2 + t) + slots[i + 1][key] * (3 * t2 - 2 * t3) + tangents[i + 1][key] * (t3 - t2);
    }
    return box;
  };

  // ── motion ──
  let at = 0;
  let goal = 0;
  let runIn = 0;
  let bend = 0;
  let bendSpeed = 0;
  let raf = 0;
  let last = 0;
  let visible = true;
  let moving = 0; // until then the layout itself is in transition (zone 1 folding)
  let frozen = false; // on the way to a section below: the cards stay as they are
  let touching = false;

  const draw = () => {
    const n = items.length;
    const q = at - runIn;
    const seen = new Set();
    painter?.clear();
    for (let k = Math.floor(q) + 6; k >= Math.floor(q); k--) {
      // the list goes round, so the staircase is never empty at its end
      if (k < 0 || (k >= n && n < 7)) continue;
      const d = k - q;
      if (d <= -1 || d > 5) continue;
      const i = k % n;
      const card = cards[i];
      const box = boxAt(d);
      seen.add(i);
      if (painter) {
        painter.card(items[i].photo, box.w / box.h, (u, v) =>
          bend ? boxAt(Math.max(-0.999, Math.min(slots.length - 1, d + bend * ((u - 0.5) * DRAG.side + ((2 * v - 1) ** 2 - 0.4) * DRAG.corner)))) : box
        );
      }
      const { style } = card.el;
      style.transform = `translate3d(${box.x.toFixed(2)}px, ${box.y.toFixed(2)}px, 0)`;
      style.width = `${box.w.toFixed(2)}px`;
      style.height = `${box.h.toFixed(2)}px`;
      style.zIndex = 10 - Math.ceil(d);
    }
    cards.forEach((card, i) => {
      if (card.el.hidden === seen.has(i)) card.el.hidden = !seen.has(i);
    });
    hero.style.setProperty("--done", ((Math.min(Math.max(at, 0), n - 1) + 1) / n).toFixed(4));
    show(Math.min(n - 1, Math.max(0, Math.round(at))));
  };

  const frame = (now) => {
    const sec = Math.min(0.05, (now - last) / 1000) || 0.016;
    last = now;
    const from = at - runIn;
    if (still) at = goal;
    else {
      const most = TOP_SPEED * sec;
      at += Math.max(-most, Math.min(most, (goal - at) * (1 - Math.exp(-FOLLOW * sec))));
      runIn *= Math.exp(-3.4 * sec);
      if (Math.abs(goal - at) < 0.0005) at = goal;
      if (runIn < 0.0005) runIn = 0;
      const speed = (at - runIn - from) / sec;
      const pull = Math.max(-1.1, Math.min(1.1, speed * BEND.amount));
      // small steps keep the spring stable on slow machines
      for (let i = 0; i < 4; i++) {
        bendSpeed += ((pull - bend) * BEND.spring - bendSpeed * BEND.damping) * (sec / 4);
        bend += bendSpeed * (sec / 4);
      }
      if (!speed && Math.abs(bend) < 0.002 && Math.abs(bendSpeed) < 0.02) bend = bendSpeed = 0;
    }
    if (now < moving) measure();
    draw();
    const busy = at !== goal || runIn || bend || now < moving;
    raf = busy && visible && !document.hidden ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => {
    if (raf || !visible || !items.length) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  // ── scroll ⇄ position ──
  // where the hero starts to be pinned, and the scroll distance per nominee
  const track = () => ({ start: sectionTop(hero), step: (hero.offsetHeight - stageH) / Math.max(1, items.length - 1) });
  const goTo = (i, instant) => {
    const { start, step } = track();
    // the stage is pinned, so the page may jump: the cards glide after it
    scrollToTop(start + i * step, "instant");
    goal = settled = i;
    if (instant) at = i;
    wake();
  };

  // Once the scrolling rests between two nominees, move on in the direction of the scroll: one notch of a wheel = one card
  let snapTimer = 0;
  let settled = 0;
  const snap = () => {
    if (touching || frozen || document.documentElement.classList.contains("is-scroll-locked")) return;
    const { start, step } = track();
    const pos = (pageScrollY() - start) / step;
    if (pos <= 0 || pos >= items.length - 1 || Math.abs(pos - Math.round(pos)) * step < 1) {
      settled = Math.max(0, Math.min(items.length - 1, Math.round(pos)));
      return;
    }
    const way = pos - settled;
    goTo(Math.abs(way) < 0.1 ? settled : way > 0 ? Math.ceil(pos - 0.1) : Math.floor(pos + 0.1));
  };
  const onScroll = (e) => {
    if (e && e.target !== document && !e.target.classList?.contains("home-layout")) return; // the ranking scrolls too
    if (frozen) return;
    const { start, step } = track();
    goal = Math.max(0, Math.min(items.length - 1, (pageScrollY() - start) / step));
    clearTimeout(snapTimer);
    snapTimer = setTimeout(snap, SNAP_AFTER);
    wake();
  };
  onPageScroll(onScroll);

  // Links to a section below: skip the rest of the nominees instead of running through all of them
  const leave = () => {
    const { start, step } = track();
    const end = start + (items.length - 1) * step;
    if (pageScrollY() >= end) return;
    frozen = true;
    clearTimeout(snapTimer);
    scrollToTop(end, "instant");
    setTimeout(() => {
      // the visitor may have stopped the scrolling half-way
      if (!frozen || !visible) return;
      frozen = false;
      onScroll();
    }, 2500);
  };
  document.addEventListener(LEAVE_HERO, leave);
  hero.addEventListener("click", (e) => {
    const link = e.target.closest("a[data-leave]");
    const target = link && document.querySelector(link.getAttribute("href"));
    if (!target) return;
    e.preventDefault();
    leave();
    scrollToTop(sectionTop(target), still ? "instant" : "smooth");
  });

  // ── texts, ranking ──
  const fitTitle = () => {
    const { name, lines } = items[active];
    title.textContent = name;
    title.classList.add("is-one-line");
    if (title.scrollWidth <= title.clientWidth + 1) return;
    title.classList.remove("is-one-line");
    title.replaceChildren(...lines.flatMap((line, i) => (i ? [document.createElement("br"), line] : [line])));
  };

  const show = (i) => {
    if (i === active) return;
    const item = items[i];
    const first = active < 0;
    active = i;
    fitTitle();
    $("desc").textContent = item.desc;
    $("votes").textContent = item.votes.toLocaleString("vi-VN");
    $("top").textContent = `Top ${i + 1}`;
    $("now").textContent = two(i + 1);
    if (!still && !first) {
      text.classList.remove("is-new");
      void text.offsetWidth;
      text.classList.add("is-new");
    }
    rows.forEach((row, r) => (r === i ? row.setAttribute("aria-current", "true") : row.removeAttribute("aria-current")));
    cards.forEach(({ el }, c) => {
      el.setAttribute("aria-label", c === i ? `Xem chi tiết: ${items[c].name}` : `Chọn ${items[c].name}`);
    });
    // keep the active row inside the visible part of the list
    const row = rows[i].parentElement;
    const top = row.offsetTop;
    const low = top + row.offsetHeight - rankList.clientHeight;
    if (top < rankList.scrollTop || low > rankList.scrollTop) {
      rankList.scrollTo({ top: Math.max(0, top - (rankList.clientHeight - row.offsetHeight) / 2), behavior: still ? "instant" : "smooth" });
    }
  };

  const fill = (category) => {
    items = nomineesOf(category);
    active = -1;
    hero.style.setProperty("--n", items.length);
    $("category").textContent = category;
    $("rank-title").textContent = category;
    $("total").textContent = `/${two(items.length)}`;

    cards = items.map((item, i) => {
      const el = make("a", "hero-vote__card", { href: item.link, draggable: false, hidden: true });
      const img = make("img", "", { alt: "", draggable: false, decoding: "async", crossOrigin: "anonymous" }); // WebGL needs CORS for a photo CDN
      img.setAttribute("src", item.photo);
      el.append(img);
      el.addEventListener("click", (e) => {
        if (i === active) return; // the active card opens the nominee
        e.preventDefault();
        goTo(i);
      });
      return { el, img };
    });
    cardList.replaceChildren(...cards.map((card) => card.el));

    rows = items.map((item, i) => {
      const row = make("button", "hero-vote__row", { type: "button" });
      const info = make("span", "hero-vote__row-info");
      const votes = make("span", "hero-vote__row-votes", { textContent: `${short(item.votes)} VOTE` });
      votes.append(make("img", "", { src: `skin/hero-vote/rank-${item.trend}.svg`, alt: item.trend === "up" ? "tăng hạng" : "giảm hạng" }));
      info.append(make("span", "hero-vote__row-name", { textContent: item.name }), votes);
      row.append(make("span", "hero-vote__row-no", { textContent: i + 1 }), info);
      row.addEventListener("click", () => {
        openRanking(false);
        goTo(i);
      });
      return row;
    });
    rankList.replaceChildren(
      ...rows.map((row) => {
        const li = make("li", "");
        li.append(row);
        return li;
      })
    );
    rankList.scrollTop = 0;
  };

  const loadPhotos = () => {
    const mine = cards;
    return mine.map(({ img }) =>
      img.decode().catch(() => {
        // host without CORS headers: load it as a plain picture
        img.removeAttribute("crossorigin");
        img.src = img.getAttribute("src");
        return img.decode().catch(() => {});
      }).then(() => {
        if (!painter || mine !== cards) return;
        try {
          painter.add(img);
          if (!raf) draw();
        } catch (error) {
          console.warn("[hero] photo without CORS headers: cards are shown without bending", error);
          painter.clear();
          painter = null;
          stage.classList.remove("is-soft");
        }
      })
    );
  };

  // ── category list ──
  const options = $("options");
  const listButton = $("list-btn");
  const openOptions = (on) => {
    stage.classList.toggle("is-choosing", on);
    listButton.setAttribute("aria-expanded", on);
    options.inert = !on;
  };
  const markOption = (category) =>
    options.querySelectorAll("button").forEach((b) => (b.textContent === category ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
  options.append(
    ...CATEGORIES.map((category) => {
      const li = make("li", "");
      const button = make("button", "hero-vote__option", { type: "button", textContent: category });
      button.addEventListener("click", () => {
        openOptions(false);
        if ($("category").textContent === category) return;
        fill(category);
        markOption(category);
        measure();
        goTo(0, true);
        runIn = still ? 0 : RUN_IN;
        draw();
        loadPhotos();
        wake();
      });
      li.append(button);
      return li;
    })
  );
  listButton.addEventListener("click", () => openOptions(!stage.classList.contains("is-choosing")));

  // ── zone 1: folds to a strip on desktop, is a sheet over the hero on phones ──
  const foldButton = $("fold-btn");
  const rank = $("rank");
  const syncRank = () => {
    const open = narrow.matches ? stage.classList.contains("is-rank-open") : !stage.classList.contains("is-folded");
    foldButton.setAttribute("aria-expanded", open);
    foldButton.setAttribute("aria-label", open ? "Thu gọn bảng xếp hạng" : "Mở bảng xếp hạng");
    rank.inert = narrow.matches && !open;
    $("rank-body").inert = !open;
    $("all").inert = !open;
    listButton.inert = !open;
  };
  const openRanking = (on) => {
    if (!narrow.matches) return;
    stage.classList.toggle("is-rank-open", on);
    syncRank();
  };
  foldButton.addEventListener("click", () => {
    openOptions(false);
    if (narrow.matches) return openRanking(false);
    stage.classList.toggle("is-folded");
    syncRank();
    moving = performance.now() + 900;
    wake();
  });
  $("open-rank").addEventListener("click", () => openRanking(true));

  document.addEventListener("click", (e) => {
    if (stage.classList.contains("is-choosing") && !rank.contains(e.target)) openOptions(false);
  });
  const isPinned = () => {
    const { start, step } = track();
    const y = pageScrollY();
    return y >= start - 2 && y <= start + step * (items.length - 1) + 2;
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      openOptions(false);
      openRanking(false);
    }
    const way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!way || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest("input, textarea, select, [contenteditable], .fancybox__container")) return;
    if (document.querySelector(".is-menu-open, .fancybox__container") || !isPinned()) return;
    e.preventDefault();
    goTo(Math.max(0, Math.min(items.length - 1, Math.round(goal) + way)));
  });

  // swipe sideways on touch screens (scrolling up and down works as everywhere)
  let swipe = null;
  let swiped = false;
  stage.addEventListener("touchstart", (e) => {
    touching = true;
    swiped = false;
    swipe = rank.contains(e.target) ? null : [e.touches[0].clientX, e.touches[0].clientY];
  }, { passive: true });
  const release = (e) => {
    touching = false;
    clearTimeout(snapTimer);
    snapTimer = setTimeout(snap, SNAP_AFTER);
    if (!swipe || e.type === "touchcancel") return;
    const dx = e.changedTouches[0].clientX - swipe[0];
    const dy = e.changedTouches[0].clientY - swipe[1];
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    swiped = true;
    goTo(Math.max(0, Math.min(items.length - 1, Math.round(goal) - Math.sign(dx))));
  };
  stage.addEventListener("touchend", release, { passive: true });
  stage.addEventListener("touchcancel", release, { passive: true });
  cardList.addEventListener("click", (e) => {
    if (!swiped) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // ── start ──
  fill(CATEGORIES[0]);
  markOption(CATEGORIES[0]);
  openOptions(false);
  syncRank();
  if (!still) painter = cardPainter($("canvas"));
  stage.classList.toggle("is-soft", !!painter);
  $("canvas").addEventListener("webglcontextlost", () => {
    painter = null;
    stage.classList.remove("is-soft");
    wake();
  });
  measure();

  const relayout = () => {
    measure();
    if (active >= 0) fitTitle();
    draw();
    wake();
  };
  const watch = new ResizeObserver(relayout);
  watch.observe(stage);
  watch.observe(photo);
  narrow.addEventListener("change", () => {
    stage.classList.remove("is-folded", "is-rank-open");
    syncRank();
    relayout();
  });
  document.fonts.ready.then(relayout);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible && frozen) {
      frozen = false;
      onScroll();
      at = goal;
    }
    wake();
  }).observe(stage);
  document.addEventListener("visibilitychange", wake);

  const opening = document.documentElement.classList.contains("is-intro");
  runIn = opening && !still ? RUN_IN : 0;
  onScroll();
  draw();
  loader.step("data");
  Promise.all(loadPhotos().slice(0, 5)).then(async () => {
    loader.step("art");
    if (opening) {
      // the cards wait on the right until the frame has opened far enough to see them run in
      cancelAnimationFrame(raf);
      raf = -1;
      await loader.full;
      await new Promise((resolve) => setTimeout(resolve, 350));
      raf = 0;
      wake();
      setTimeout(heroDone, 1300);
    } else heroDone();
  });
};
