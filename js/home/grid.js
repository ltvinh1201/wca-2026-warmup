/**
 * grid.js — Home: section 2 of the voting stage = the same nominees as a grid, all categories one below the other (Figma 907:11106).
 * It is what follows the hero when the page scrolls on, and also the second view of "Kiểu trình bày": the flight of the photos
 * between the two views is in js/home/hero.js.
 */
import { onPageScroll } from "../shared/util.js";
import { foldIcon } from "./fold-icon.js";

export const SHOWN = 8; // two rows on desktop; the rest comes with "Xem thêm đề cử"
const TOP = 3; // places with a number on the photo

// Banner artwork per category. Only this one is designed so far; the others show their name on black until theirs arrive.
const BANNERS = { "Young Face powered by VPBank Prime": "assets/images/hero/banner-young-face.webp" };

const make = (tag, className, props = {}) => Object.assign(document.createElement(tag), { className, ...props });

const makeCard = (nominee, i) => {
  const el = make("article", "vote-card");
  const thumb = make("a", "vote-card__thumb", { href: nominee.link, tabIndex: -1 });
  thumb.setAttribute("aria-hidden", "true"); // the name below is the same link
  const img = make("img", "", { alt: "", loading: "lazy", decoding: "async", draggable: false });
  img.src = nominee.photo;
  thumb.append(img);
  if (i < TOP) thumb.append(make("span", "vote-card__no", { textContent: i + 1 }));

  const info = make("div", "vote-card__info");
  const name = make("h3", "vote-card__name");
  name.append(make("a", "", { href: nominee.link, textContent: nominee.name }));
  const cta = make("div", "vote-card__cta");
  cta.innerHTML = `<a class="wca-btn wca-btn--pill" href="${nominee.link}">
      <span class="wca-btn__icon"><img src="skin/cta-arrow-white.svg" width="24" height="24" alt="" /></span>
      <span class="wca-btn__label">Bình chọn</span>
    </a>
    <p class="vote-card__count"><img src="skin/hero-vote/heart.svg" width="24" height="24" alt="Lượt bình chọn" />${nominee.votes.toLocaleString("vi-VN")}</p>`;
  cta.querySelector("a").setAttribute("aria-label", `Bình chọn: ${nominee.name}`);
  info.append(name, make("p", "vote-card__desc", { textContent: nominee.desc }), cta);
  el.append(thumb, info);
  return { el, thumb, img, info };
};

const makeBanner = (category) => {
  const el = make("header", "vote-grid__banner");
  const art = BANNERS[category];
  if (art) {
    el.append(make("img", "vote-grid__art", { src: art, alt: "", loading: "lazy", decoding: "async" }), make("h2", "sr-only", { textContent: category }));
  } else {
    const title = make("div", "vote-grid__title");
    title.append(make("img", "", { src: "skin/header-logo-mob-wca26.svg", alt: "" }), make("h2", "", { textContent: category }));
    el.append(title);
  }
  return el;
};

// "Kiểu trình bày" above the first banner, in the same place as in the hero; it scrolls away with the page.
// Phones: room for the ranking bar below it, which stays on top from there on. Until it takes its place, a picture of it stands in.
const makeBar = (category) => {
  const el = make("div", "vote-grid__bar");
  el.innerHTML = `<div class="hero-vote__views" role="group" aria-label="Kiểu trình bày"><span>Kiểu trình bày</span><span class="hero-vote__views-icons">
      <button class="hero-vote__view hero-vote__view--ribbon" type="button" data-view="ribbon" aria-label="Dạng ribbon" aria-pressed="false"></button>
      <button class="hero-vote__view hero-vote__view--list" type="button" data-view="grid" aria-label="Dạng lưới" aria-pressed="true"></button>
    </span></div>
    <div class="vote-grid__stand-in" aria-hidden="true"><p class="hero-vote__rank-now">BXH ${category}</p><svg class="hero-vote__fold-icon" viewBox="0 0 20 20"></svg></div>`;
  foldIcon(el.querySelector("svg"))(false, true);
  return el;
};

export const nomineeGrid = (root, categories, nomineesOf) => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const sections = categories.map((category) => {
    const el = make("section", "vote-grid__section");
    const banner = makeBanner(category);
    const list = make("div", "vote-grid__list");
    const cards = nomineesOf(category).map(makeCard);
    list.append(...cards.map((card) => card.el));
    el.append(banner, list);

    const section = { category, el, banner, cards, open: false };
    const button = make("button", "vote-grid__more", { type: "button" });
    section.expand = (on, animate) => {
      section.open = on;
      cards.forEach((card, i) => (card.el.hidden = !on && i >= SHOWN));
      button.textContent = on ? "Thu gọn" : "Xem thêm đề cử";
      button.setAttribute("aria-expanded", on);
      if (!on || !animate || still.matches) return;
      cards.slice(SHOWN).forEach((card, i) => {
        card.el.classList.add("is-in");
        card.el.animate([{ opacity: 0, transform: "translateY(48px)" }, { opacity: 1, transform: "none" }], { duration: 700, delay: i * 45, easing: "cubic-bezier(0.19, 1, 0.22, 1)", fill: "backwards" });
      });
    };
    if (cards.length > SHOWN) {
      el.append(button);
      button.addEventListener("click", () => {
        const before = button.getBoundingClientRect().top;
        section.expand(!section.open, true);
        // rows above the button went away: keep it under the pointer
        if (!section.open) (document.documentElement.classList.contains("is-frame-scroll") ? document.querySelector(".home-layout") : window).scrollBy({ top: button.getBoundingClientRect().top - before, behavior: "instant" });
      });
    }
    section.expand(false);
    return section;
  });
  root.replaceChildren(makeBar(categories[0]), ...sections.map((section) => section.el));

  // cards rise into place when the page scrolls to them
  if (!still.matches) {
    root.classList.add("is-rising");
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ isIntersecting, target }) => {
          if (!isIntersecting) return;
          target.classList.add("is-in");
          seen.unobserve(target);
        }),
      { rootMargin: "0px 0px -8% 0px" }
    );
    sections.forEach(({ cards }) => cards.forEach(({ el }) => seen.observe(el)));
  }

  // category at the upper part of the screen; null while the hero is still there
  const current = () => {
    const line = innerHeight * 0.45;
    return sections.findLast(({ el }) => el.getBoundingClientRect().top <= line) || null;
  };
  let last = null;
  const watchers = [];
  const look = () => {
    const now = current();
    if (now === last) return;
    last = now;
    watchers.forEach((tell) => tell(now));
  };
  onPageScroll(look);
  return { root, sections, current, onChange: (tell) => watchers.push(tell) };
};
