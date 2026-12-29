/**
 * util.js — Small helpers used on every page: waiting for a frame, scroll position (iPhones scroll inside .home-layout).
 */

export const nextFrame = () => new Promise((resolve) => (document.hidden ? setTimeout(resolve, 16) : requestAnimationFrame(resolve)));

// ── Page scroll ──
// On iPhone the page scrolls inside .home-layout (html.is-frame-scroll), elsewhere it is the window.
export const pageScrollY = () =>
  document.documentElement.classList.contains("is-frame-scroll")
    ? document.querySelector(".home-layout")?.scrollTop || 0
    : window.scrollY;
// element scroll events do not bubble: capture catches both the window and the frame
export const onPageScroll = (fn) => document.addEventListener("scroll", fn, { passive: true, capture: true });
