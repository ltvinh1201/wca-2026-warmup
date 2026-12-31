/**
 * ranking.js — Zone 1 of the voting hero: one list with all categories (Figma 1240:5025, phones 1294:17308).
 *
 * The bar above the list always names the category that the list has reached; this one shows its top 5, the ones below it only
 * their name. Once its nominees have scrolled away under the bar, the bar takes over the next name and that category opens in its
 * place. Categories that have been passed stay open above the view, so scrolling back finds everything where it was.
 */
import { scramble } from "../shared/scramble.js";

const TOP = 5; // nominees shown per category; the rest comes with "Xem thêm"
const OPEN = { duration: 550, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)" };

const short = (n) => (n < 1000 ? String(n) : `${+(n / 1000).toFixed(1)}k`);
const make = (tag, className, props = {}) => Object.assign(document.createElement(tag), { className, ...props });

const makeRow = (nominee, i) => {
  const el = make("a", "hero-vote__row", { href: nominee.link });
  const info = make("span", "hero-vote__row-info");
  const votes = make("span", "hero-vote__row-votes", { textContent: `${short(nominee.votes)} VOTE` });
  votes.append(make("img", "", { src: `skin/hero-vote/rank-${nominee.trend}.svg`, alt: nominee.trend === "up" ? "tăng hạng" : "giảm hạng" }));
  info.append(make("span", "hero-vote__row-name", { textContent: nominee.name }), votes);
  el.append(make("span", "hero-vote__row-no", { textContent: i + 1 }), info);
  return el;
};

const makeRows = (nominees, from, className) => {
  const ol = make("ol", className, { start: from + 1 });
  ol.append(
    ...nominees.map((nominee, i) => {
      const li = make("li", "");
      li.append(makeRow(nominee, from + i));
      return li;
    })
  );
  return ol;
};

/** parts: { list, name, thumb } · pick(category): its name was clicked */
export const nomineeRanking = ({ list, name, thumb }, categories, nomineesOf, pick) => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let now = -1;

  const sections = categories.map((category) => {
    const el = make("section", "hero-vote__rank-section");
    const title = make("h3", "hero-vote__rank-title");
    const link = make("button", "hero-vote__rank-link", { type: "button", textContent: category });
    link.setAttribute("aria-label", `Tới hạng mục ${category}`);
    link.addEventListener("click", () => pick(category));
    title.append(link);

    const nominees = nomineesOf(category);
    const body = make("div", "hero-vote__rank-rows");
    body.append(makeRows(nominees.slice(0, TOP), 0, "hero-vote__top-rows"));
    if (nominees.length > TOP) {
      // the rows after the top 5 roll open and shut: height in _hero-vote.scss, out of reach for keyboard and screen readers while shut
      const rest = make("div", "hero-vote__roll");
      const inner = make("div", "");
      inner.append(makeRows(nominees.slice(TOP), TOP, ""));
      rest.append(inner);
      const more = make("button", "hero-vote__row hero-vote__rank-more", { type: "button" });
      const label = make("span", "hero-vote__row-name");
      const box = make("span", "hero-vote__row-no");
      box.append(make("img", "", { src: "skin/hero-vote/chevron-more.svg", alt: "" }));
      more.append(box, label);
      const showAll = (on) => {
        rest.classList.toggle("is-open", on);
        rest.inert = !on;
        more.setAttribute("aria-expanded", on);
        label.textContent = on ? "Thu gọn" : "Xem thêm";
        more.setAttribute("aria-label", on ? `Chỉ xem top ${TOP}: ${category}` : `Xem thêm ${nominees.length - TOP} đề cử: ${category}`);
      };
      more.addEventListener("click", () => {
        const on = more.getAttribute("aria-expanded") !== "true";
        showAll(on);
        // closing above the view would leave the reader somewhere further down: back to the first nominee
        if (!on && list.scrollTop > el.offsetTop) list.scrollTo({ top: el.offsetTop, behavior: still.matches ? "auto" : "smooth" });
      });
      showAll(false);
      body.append(rest, more);
    }
    el.append(title, body);
    return { category, el, title, body };
  });
  const end = make("div", "hero-vote__rank-end"); // so that the last name can reach the bar as well
  list.replaceChildren(...sections.map(({ el }) => el), end);

  // own scrollbar: categories open on the way, a real one would jump
  const drawThumb = () => {
    const { el } = sections[now];
    const within = Math.min(1, Math.max(0, (list.scrollTop - el.offsetTop) / (el.offsetHeight || 1)));
    const done = Math.min(1, (now + within) / (sections.length - 1));
    thumb.style.transform = `translateY(${(done * (thumb.parentElement.offsetHeight - thumb.offsetHeight)).toFixed(1)}px)`;
  };
  const fit = () => {
    const { offsetHeight } = sections.at(-1).el;
    end.style.height = `${Math.max(0, list.clientHeight - offsetHeight)}px`;
  };

  // category i is the one in view; jump: the list goes to its beginning. Whatever changes its place glides there.
  const open = (i, jump) => {
    const first = now === -1;
    if (i === now && !jump) return;
    const before = first || still.matches ? null : sections.map(({ el }) => el.getBoundingClientRect().top);
    const opened = i > now;
    const changed = i !== now;
    now = i;
    sections.forEach(({ el, title, body }, k) => {
      el.classList.toggle("is-open", k <= i);
      title.inert = k <= i; // the bar has its name
      body.inert = k > i;
    });
    fit();
    if (jump) list.scrollTop = sections[i].el.offsetTop;
    if (before && list.offsetHeight) {
      const { top, bottom } = list.getBoundingClientRect();
      sections.forEach(({ el }, k) => {
        el.getAnimations().forEach((animation) => animation.id === "rank" && animation.cancel());
        const to = el.getBoundingClientRect().top;
        const way = before[k] - to;
        if (Math.abs(way) < 1 || Math.min(before[k], to) > bottom || Math.max(before[k], to) + el.offsetHeight < top) return;
        el.animate([{ transform: `translateY(${way}px)` }, { transform: "none" }], { ...OPEN, id: "rank" });
      });
      if (opened) sections[i].body.animate([{ opacity: 0 }, { opacity: 1 }], OPEN);
    }
    if (changed) {
      const to = sections[i].category;
      name.setAttribute("aria-label", `Hạng mục ${to}`);
      if (first) name.textContent = to;
      else scramble([{ el: name, to }], { hold: 80, settle: 260, step: 35 });
    }
    drawThumb();
  };

  const look = () => {
    // a name counts as reached when half of it has gone under the bar
    const line = list.scrollTop + sections[0].title.offsetHeight / 2;
    open(Math.max(0, sections.findLastIndex(({ el }) => el.offsetTop <= line)));
    drawThumb();
  };
  list.addEventListener("scroll", look, { passive: true });
  new ResizeObserver(() => {
    fit();
    drawThumb();
  }).observe(list);
  open(0);

  return {
    current: () => sections[now].category,
    go(category) {
      const i = categories.indexOf(category);
      if (i >= 0 && i !== now) open(i, true);
    },
    refresh: () => open(now, true)
  };
};
