/**
 * button.js — CTA button .wca-btn.
 */

// ── CTA button (.wca-btn): arrow flies out and back in on hover / keyboard focus ──
// .hero-vote__all: same flight for its four corners, each in its own direction (scss/_hero-vote.scss)
const FLY_BTN = ".wca-btn, .about-page__choice, .hero-vote__all";
const FLY_ICON = ".wca-btn__icon img, .about-page__choice-icon img, .hero-vote__corner";
let isWcaBtnBound = false;

/**
 * Delegated on document, so buttons injected later (popups) work too.
 */
export const wcaButton = () => {
  if (isWcaBtnBound) return;
  isWcaBtnBound = true;

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const fly = (btn) => {
    if (btn.disabled) return;
    const icons = btn.querySelectorAll(FLY_ICON);
    icons.forEach((icon) => icon.classList.remove("fly"));
    void btn.offsetWidth;
    icons.forEach((icon) => icon.classList.add("fly"));
  };

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const btn = e.target.closest(FLY_BTN);
    if (!btn || btn.contains(e.relatedTarget)) return;
    fly(btn);
  });

  // same as the card arrow: it flies on the way out too
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType === "touch") return;
    const btn = e.target.closest(FLY_BTN);
    if (!btn || btn.contains(e.relatedTarget)) return;
    fly(btn);
  });

  document.addEventListener("focusin", (e) => {
    const btn = e.target.closest(FLY_BTN);
    if (btn && btn.matches(":focus-visible")) fly(btn);
  });
};
