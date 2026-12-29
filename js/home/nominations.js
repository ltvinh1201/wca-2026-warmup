/**
 * nominations.js — Home: category filter and "Xem thêm đề cử".
 */

// ── Nomination category filter ──
/**
 * Category tabs: marks the clicked tab as active (`is-active` + aria-current).
 * On mobile the tabs form a horizontal scroller, so the active tab is scrolled into view.
 * Note: only the tab state is handled here; feed filtering is wired by the data layer.
 */
export const nominationFilter = () => {
  const nav = document.querySelector(".nomination-filter");
  if (!nav || nav.dataset.ready === "true") return;
  nav.dataset.ready = "true";

  const list = nav.querySelector(".nomination-filter__list");
  const items = [...nav.querySelectorAll(".nomination-filter__item")];

  const scrollTabIntoView = (item) => {
    if (!list || list.scrollWidth <= list.clientWidth) return;
    const left = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
    list.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  };

  const activate = (item) => {
    items.forEach((el) => {
      const isActive = el === item;
      el.classList.toggle("is-active", isActive);
      const link = el.querySelector(".nomination-filter__link");
      if (isActive) link?.setAttribute("aria-current", "true");
      else link?.removeAttribute("aria-current");
    });
    scrollTabIntoView(item);
  };

  nav.addEventListener("click", (event) => {
    const link = event.target.closest(".nomination-filter__link");
    if (!link) return;
    event.preventDefault();
    activate(link.closest(".nomination-filter__item"));
  });

  // Mobile opens on the first tab ("Tất cả hạng mục"); desktop keeps the tab marked is-active in home.html
  const isMobile = matchMedia("(max-width: 767px)").matches;
  const current = isMobile ? items[0] : items.find((el) => el.classList.contains("is-active"));
  if (current) requestAnimationFrame(() => activate(current));
};

// ── "Xem thêm đề cử": the next 12 cards per click; the button goes once all are shown ──
export const nominationMore = () => {
  const feed = document.querySelector(".nomination-feed");
  const list = feed?.querySelector(".article-list--nominee");
  const cards = list ? [...list.querySelectorAll(":scope > .article-item")] : [];
  if (!cards.length || list.dataset.ready) return;
  list.dataset.ready = "true";

  const STEP = 12;
  const more = feed.querySelector(".nomination-feed__more");
  let shown = 0;
  const show = () => {
    shown += STEP;
    cards.forEach((card, i) => card.classList.toggle("is-waiting", i >= shown));
    more.hidden = shown >= cards.length;
  };
  more.querySelector("button").addEventListener("click", show);
  show();
};
