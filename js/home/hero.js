/**
 * hero.js — Home: hero of the voting stage (Figma 907:8018, category list 907:10488, ranking folded 907:10793).
 *
 * The hero stays pinned under the nav while the page scrolls through the nominees (--step of scrolling each).
 * `at` = position in the list (0 = first nominee), follows the scroll softly. A card sits at slot = its index − at:
 * Phones ("narrow") have no scroll track: while the hero stands at the top, every swipe moves on by exactly one nominee,
 * and the page only scrolls on after the last one.
 * Zone 1 (ranking) stands on its own: scrolling the page and choosing a category there leave the other two zones alone.
 * Only a click on one of its rows brings that nominee (and its category) to zones 2 and 3.
 *   slot 0 = zone 2 (active) · 1…4 = the staircase in zone 3 · 5 = waiting off the right edge · −1 = gone to the left, under zone 1
 */
import { heroDone, loader } from "../shared/intro-state.js";
import { LEAVE_HERO, scrollToTop, sectionTop } from "../shared/menu.js";
import { scramble } from "../shared/scramble.js";
import { onPageScroll, pageScrollY } from "../shared/util.js";
import { cardPainter } from "./hero-cards.js";
import { cardHover, lean, stepHover } from "./hero-hover.js";
import { lineSlider, splitLines } from "./hero-text.js";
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
  [0.155, 0.205, 0.609],
  [0.11, 0.25, 0.732],
  [0.08, 0.4, 0.83],
  [0.06, 0.52, 0.89]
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
  const rank = $("rank");
  const options = $("options");
  const title = $("title");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = matchMedia("(max-width: 767px), (max-width: 1199px) and (orientation: portrait)");

  let items = []; // zones 2 and 3
  let stageCategory = "";
  let rankCategory = ""; // on top of zone 1, the other categories follow
  let cards = []; // { el, img, hover }
  let sections = []; // zone 1: { el, title, list, rows: [{ el, name, votes, trend }], category, ranked }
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
    // desktop: zone 3 never moves, so its edge is where the photo ends, also while zone 1 folds
    const right = narrow.matches ? box.x + box.w : $("info").getBoundingClientRect().left - s.left;
    box.w = right - box.x;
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
  let hovered = null; // card under the mouse

  const draw = () => {
    const n = items.length;
    const q = at - runIn;
    const seen = new Set();
    painter?.clear();
    for (let k = Math.floor(q) + 6; k >= Math.floor(q); k--) {
      if (k < 0 || k >= n) continue; // after the last nominee zone 3 is empty
      const d = k - q;
      if (d <= -1 || d > 5) continue;
      const card = cards[k];
      const box = boxAt(d);
      seen.add(k);
      if (painter) {
        const { hover } = card;
        const move = hover.x || hover.y ? lean(hover, box) : (point) => point;
        painter.card(items[k].photo, box.w / box.h, (u, v) => {
          const b = bend ? boxAt(Math.max(-0.999, Math.min(slots.length - 1, d + bend * ((u - 0.5) * DRAG.side + ((2 * v - 1) ** 2 - 0.4) * DRAG.corner)))) : box;
          return move([b.x + b.w * u, b.y + b.h * v]);
        });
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
    // no hover while the cards travel
    const calm = Math.abs(goal - at) < 0.02 && runIn < 0.02;
    let hovering = false;
    if (painter) cards.forEach((card) => (hovering = stepHover(card.hover, calm && card === hovered, sec) || hovering));
    draw();
    const busy = at !== goal || runIn || bend || now < moving || hovering;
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
    scrollToTop(narrow.matches ? start : start + i * step, "instant");
    goal = settled = i;
    if (instant) at = i;
    wake();
  };

  // Once the scrolling rests between two nominees, move on in the direction of the scroll: one notch of a wheel = one card
  let snapTimer = 0;
  let settled = 0;
  const snap = () => {
    if (narrow.matches || touching || frozen || document.documentElement.classList.contains("is-scroll-locked")) return;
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
    if (frozen || narrow.matches) return;
    const { start, step } = track();
    goal = Math.max(0, Math.min(items.length - 1, (pageScrollY() - start) / step));
    clearTimeout(snapTimer);
    snapTimer = setTimeout(snap, SNAP_AFTER);
    wake();
  };
  onPageScroll(onScroll);

  // Links to a section below: skip the rest of the nominees instead of running through all of them
  const leave = () => {
    if (narrow.matches) return;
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

  // ── zone 3: texts ──
  const slider = lineSlider(text, $("votes"), () => {
    const { name, lines, desc, votes, link } = items[active];
    $("detail").href = link;
    title.textContent = name;
    title.classList.add("is-one-line");
    const fits = title.scrollWidth <= title.clientWidth + 1;
    title.classList.toggle("is-one-line", fits);
    // break after the role; if that takes more than two lines, wrap the whole name when it then fits in two
    if (splitLines(title, fits ? [name] : lines) > 2 && splitLines(title, [name]) > 2) splitLines(title, lines);
    title.classList.toggle("is-long", title.children.length > 2);
    splitLines($("desc"), [desc]);
    $("votes").textContent = votes.toLocaleString("vi-VN");
  });

  const show = (i) => {
    if (i === active) return;
    const first = active === -1;
    active = i;
    $("top").textContent = `Top ${i + 1}`;
    $("now").textContent = two(i + 1);
    if (first) slider.refresh();
    else slider.change();
    cards.forEach(({ el }, c) => {
      el.setAttribute("aria-label", c === i ? `Xem chi tiết: ${items[c].name}` : `Chọn ${items[c].name}`);
    });
  };

  // ── zone 1: ranking ──
  // Figma 924:14591: one long list, the chosen category first and the others after it
  const openNominee = (category, i) => {
    if (category === stageCategory) {
      openRanking(false);
      return goTo(i);
    }
    fillStage(category);
    openRanking(false);
    measure();
    active = -2; // may be the same place, but another nominee
    goTo(i, true);
    runIn = still ? 0 : RUN_IN;
    draw();
    loadPhotos();
    wake();
  };

  const makeRow = (section, i) => {
    const el = make("button", "hero-vote__row", { type: "button" });
    const info = make("span", "hero-vote__row-info");
    const line = make("span", "hero-vote__row-votes");
    const name = make("span", "hero-vote__row-name");
    const votes = make("span", "");
    const trend = make("img", "", { alt: "" });
    line.append(votes, trend);
    info.append(name, line);
    el.append(make("span", "hero-vote__row-no", { textContent: i + 1 }), info);
    el.addEventListener("click", () => openNominee(section.category, i));
    return { el, name, votes, trend };
  };

  const makeSection = () => {
    const section = { el: make("section", "hero-vote__rank-section"), title: make("h3", "hero-vote__rank-title"), list: make("ol", ""), rows: [] };
    section.el.append(section.title, section.list);
    return section;
  };

  // phones: the bar names the category in view while the list is open, otherwise the one that zones 2 and 3 show
  let named = "";
  const nameRanking = () => {
    let name = stageCategory;
    if (stage.classList.contains("is-rank-open")) {
      const { top, height } = rankList.getBoundingClientRect();
      const line = top + height * 0.3;
      name = sections.findLast(({ el }) => el.getBoundingClientRect().top <= line)?.category || rankCategory;
    }
    if (name === named) return;
    const first = !named;
    named = name;
    const el = $("rank-now-name");
    if (first) el.textContent = name;
    else scramble([{ el, to: name }], { hold: 80, settle: 260, step: 35 });
  };
  rankList.addEventListener("scroll", nameRanking, { passive: true });

  const fillRanking = (category, animate) => {
    rankCategory = category;
    if (!sections.length) {
      sections = CATEGORIES.map(makeSection);
      rankList.append(...sections.map((section) => section.el));
    }
    rankList.scrollTop = 0;
    const first = CATEGORIES.indexOf(category);
    const { bottom } = rankList.getBoundingClientRect();
    const texts = [];
    sections.forEach((section, s) => {
      section.category = CATEGORIES[(first + s) % CATEGORIES.length];
      section.ranked = nomineesOf(section.category);
      // the rows and their numbers stay, only what stands in them changes
      if (section.rows.length !== section.ranked.length) {
        section.rows = section.ranked.map((_, i) => section.rows[i] || makeRow(section, i));
        section.list.replaceChildren(
          ...section.rows.map((row) => {
            const li = make("li", "");
            li.append(row.el);
            return li;
          })
        );
      }
      const put = (el, to, delay = 0) => {
        if (animate && el.getBoundingClientRect().top < bottom) texts.push({ el, to, delay }); // what is in view
        else el.textContent = to;
      };
      put(section.title, section.category);
      section.rows.forEach((row, i) => {
        put(row.name, section.ranked[i].name, i * 28);
        put(row.votes, `${short(section.ranked[i].votes)} VOTE`, i * 28);
      });
    });
    const trends = () =>
      category === rankCategory &&
      sections.forEach(({ rows, ranked }) =>
        rows.forEach(({ trend }, i) => {
          trend.setAttribute("src", `skin/hero-vote/rank-${ranked[i].trend}.svg`);
          trend.alt = ranked[i].trend === "up" ? "tăng hạng" : "giảm hạng";
        })
      );
    if (animate) scramble(texts, { done: trends });
    else trends();
    nameRanking();
  };

  // the wheel over zone 1 scrolls its list and never the nominees
  rank.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || stage.classList.contains("is-folded") || (narrow.matches && !stage.classList.contains("is-rank-open"))) return;
      const list = stage.classList.contains("is-choosing") ? options : rankList;
      if (list.contains(e.target) && list.scrollHeight > list.clientHeight) return; // scrolls by itself, see overscroll-behavior
      e.preventDefault();
      list.scrollTop += e.deltaY * (e.deltaMode ? 40 : 1);
    },
    { passive: false }
  );

  const fillStage = (category) => {
    stageCategory = category;
    items = nomineesOf(category);
    hero.style.setProperty("--n", items.length);
    $("category").textContent = category;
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
      const card = { el, img, hover: cardHover() };
      const follow = (e) => {
        if (e.pointerType !== "mouse") return;
        const box = el.getBoundingClientRect();
        card.hover.toX = Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1));
        card.hover.toY = Math.max(-1, Math.min(1, ((e.clientY - box.top) / box.height) * 2 - 1));
        hovered = card;
        wake();
      };
      el.addEventListener("pointerenter", follow);
      el.addEventListener("pointermove", follow);
      el.addEventListener("pointerleave", () => {
        if (hovered === card) hovered = null;
        wake();
      });
      return card;
    });
    hovered = null;
    cardList.replaceChildren(...cards.map((card) => card.el));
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
  const listButton = $("list-btn");
  const openOptions = (on) => {
    stage.classList.toggle("is-choosing", on);
    listButton.setAttribute("aria-expanded", on);
    options.inert = !on;
  };
  const markOption = (category) =>
    options.querySelectorAll("button").forEach((b, i) => (CATEGORIES[i] === category ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
  options.append(
    ...CATEGORIES.map((category) => {
      const li = make("li", "");
      const button = make("button", "hero-vote__option", { type: "button", textContent: category });
      button.addEventListener("click", () => {
        openOptions(false);
        if (rankCategory === category) return;
        fillRanking(category, true);
        markOption(category);
      });
      li.append(button);
      return li;
    })
  );

  // ── zone 1: folds to a strip on desktop, rolls down over the hero on phones ──
  const foldButton = $("fold-btn");
  const syncRank = () => {
    const folded = stage.classList.contains("is-folded");
    const open = narrow.matches ? stage.classList.contains("is-rank-open") : !folded;
    foldButton.setAttribute("aria-expanded", open);
    foldButton.setAttribute("aria-label", open ? "Thu gọn bảng xếp hạng" : "Mở bảng xếp hạng");
    listButton.setAttribute("aria-label", folded ? "Mở bảng xếp hạng" : "Chọn hạng mục");
    foldButton.inert = folded;
    $("rank-body").inert = !open;
    $("all").inert = !open;
  };
  const openRanking = (on) => {
    if (!narrow.matches) return;
    stage.classList.toggle("is-rank-open", on);
    if (!on) openOptions(false);
    syncRank();
    nameRanking();
  };
  const fold = (on) => {
    stage.classList.toggle("is-folded", on);
    openOptions(false);
    syncRank();
    moving = performance.now() + 900;
    wake();
  };
  foldButton.addEventListener("click", () => (narrow.matches ? openRanking(!stage.classList.contains("is-rank-open")) : fold(true)));
  // the list icon is what is left of a folded zone 1: there it opens it again
  listButton.addEventListener("click", () => {
    if (stage.classList.contains("is-folded")) return fold(false);
    const choosing = stage.classList.contains("is-choosing");
    openRanking(true);
    openOptions(!choosing);
  });
  $("rank-now").addEventListener("click", () => openRanking(!stage.classList.contains("is-rank-open")));

  document.addEventListener("click", (e) => {
    if (stage.classList.contains("is-choosing") && !rank.contains(e.target)) openOptions(false);
  });
  const isPinned = () => {
    const { start, step } = track();
    const y = pageScrollY();
    if (narrow.matches) return Math.abs(y - start) < 3;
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

  // ── touch ──
  // sideways: one nominee per swipe, everywhere · up and down: the same on phones, normal scrolling on larger screens
  let swipe = null; // { x, y, way: "" | "step" | "page" }
  let swiped = false;
  const inRanking = (e) => rank.contains(e.target) && (!narrow.matches || stage.classList.contains("is-rank-open"));
  // one step in the list; false when there is nothing more in that direction
  const stepBy = (way) => {
    const next = Math.round(goal) + way;
    if (next < 0 || next >= items.length) return false;
    goTo(next);
    return true;
  };
  stage.addEventListener("touchstart", (e) => {
    touching = true;
    swiped = false;
    swipe = e.touches.length > 1 || inRanking(e) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, way: "" };
  }, { passive: true });
  stage.addEventListener("touchmove", (e) => {
    if (!swipe) return;
    const dx = swipe.x - e.touches[0].clientX;
    const dy = swipe.y - e.touches[0].clientY;
    if (!swipe.way) {
      const sideways = Math.abs(dx) > Math.abs(dy);
      const next = Math.round(goal) + Math.sign(sideways ? dx : dy);
      const more = next >= 0 && next < items.length;
      swipe.sideways = sideways;
      swipe.way = sideways || (narrow.matches && more && isPinned()) ? "step" : "page";
    }
    if (swipe.way === "page") return;
    if (e.cancelable) e.preventDefault(); // the page stands still
    const distance = swipe.sideways ? dx : dy;
    if (swiped || Math.abs(distance) < 28) return;
    swiped = true;
    stepBy(Math.sign(distance));
  }, { passive: false });
  const release = () => {
    touching = false;
    swipe = null;
    clearTimeout(snapTimer);
    snapTimer = setTimeout(snap, SNAP_AFTER);
  };
  stage.addEventListener("touchend", release, { passive: true });
  stage.addEventListener("touchcancel", release, { passive: true });

  // narrow windows with a mouse: one nominee per turn of the wheel
  let wheelRest = 0;
  let wheelBusy = false;
  stage.addEventListener("wheel", (e) => {
    if (!narrow.matches || e.ctrlKey || inRanking(e) || !isPinned() || !e.deltaY) return;
    const next = Math.round(goal) + Math.sign(e.deltaY);
    if (!wheelBusy && (next < 0 || next >= items.length)) return;
    e.preventDefault();
    clearTimeout(wheelRest);
    wheelRest = setTimeout(() => (wheelBusy = false), 140);
    if (wheelBusy) return;
    wheelBusy = true;
    stepBy(Math.sign(e.deltaY));
  }, { passive: false });
  cardList.addEventListener("click", (e) => {
    if (!swiped) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // ── start ──
  fillStage(CATEGORIES[0]);
  fillRanking(CATEGORIES[0]);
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
    if (active >= 0) slider.refresh();
    draw();
    wake();
  };
  new ResizeObserver(relayout).observe(stage);
  // zone 1 folds: only the photo grows, the texts and zone 3 are left alone
  new ResizeObserver(() => {
    measure();
    draw();
  }).observe(photo);
  narrow.addEventListener("change", () => {
    stage.classList.remove("is-folded", "is-rank-open");
    syncRank();
    nameRanking();
    relayout();
    if (visible) goTo(Math.round(goal), true);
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
  if (opening) slider.hold(); // the texts slide in together with the cards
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
      slider.release();
      setTimeout(heroDone, 1300);
    } else heroDone();
  });
};
