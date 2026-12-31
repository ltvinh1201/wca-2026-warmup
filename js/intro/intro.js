/**
 * intro.js — The mosaic opening on its own, for any page: one element with the photo in it, see intro/index.html.
 * Built to intro/intro.js by scripts/build-intro.js.
 */
import { prepareOpening } from "../detail/opening.js";

/** Plays the opening of an element; resolves when the photo stands. setup: see prepareOpening. */
export const play = async (el, setup) => {
  const photo = el.querySelector("img");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches && !setup && !window.MOSAIC_INTRO_ALWAYS;
  const run = calm ? null : await prepareOpening({ bg: el, photo }, setup).catch((e) => void console.warn(e));
  setup?.onColor?.(run?.color);
  const end = run?.(); // from here on the canvas covers the photo
  el.classList.add("is-shown");
  await end;
  el.dispatchEvent(new CustomEvent("mosaic-intro-end", { bubbles: true }));
};
