/**
 * card-arrow.js — Arrow on the cards.
 */

// ── Card arrow: flies out and back in when the pointer enters / leaves the CTA button itself ──
let isCardArrowBound = false;

export const cardArrow = () => {
  if (isCardArrowBound) return;
  isCardArrowBound = true;

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const fly = (cta) => {
    const arrow = cta.querySelector("img");
    if (!arrow) return;
    arrow.classList.remove("fly");
    void arrow.offsetWidth;
    arrow.classList.add("fly");
  };

  const handler = (e) => {
    if (e.pointerType === "touch") return;
    const cta = e.target.closest(".article-card__cta");
    if (!cta || cta.contains(e.relatedTarget)) return;
    fly(cta);
  };

  document.addEventListener("pointerover", handler);
  document.addEventListener("pointerout", handler);
  // touch: js/shared/hold.js
  document.addEventListener("holdstart", handler);
  document.addEventListener("holdend", handler);
};
