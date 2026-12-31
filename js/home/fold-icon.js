/**
 * fold-icon.js — Icon that folds and opens the ranking of the voting hero (Figma 1240:8803), redrawn along its arrow:
 * the arrow runs into the bar and both are gone, then the other arrow comes in and draws its three lines one after the other.
 * Opening plays the same backwards. As long as the ranking takes to move (--fold in _hero-vote.scss).
 */
const TIME = 800;
const SWITCH = 0.45; // share of the time that the first icon has
const FOLD = { bar: [[5, 4], [5, 16]], shaft: [[8.34, 10], [17, 10]], head: [[11.67, 6.66], [8.34, 10], [11.67, 13.33]] };
const OPEN = { head: [[3.16, 7], [6.16, 10], [3.16, 13]], lines: [[[10, 10], [17, 10]], [[7, 5], [17, 5]], [[7, 15], [17, 15]]] };

const clamp = (t) => Math.min(1, Math.max(0, t));
const ease = (t) => ((t = clamp(t)), t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const make = (name, parent) => parent.appendChild(document.createElementNS("http://www.w3.org/2000/svg", name));
const put = (el, points, opacity = 1) => {
  el.setAttribute("points", points.map((p) => p.map((v) => v.toFixed(2)).join()).join(" "));
  el.setAttribute("opacity", opacity);
};
const moved = (points, x) => points.map(([px, py]) => [px + x, py]);

/** svg: empty <svg viewBox="0 0 20 20">. Returns set(open, atOnce): open = the ranking is open, so the icon folds it */
export const foldIcon = (svg) => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const one = make("g", svg);
  one.setAttribute("class", "hero-vote__icon-fold");
  const two = make("g", svg);
  const bar = make("polyline", one);
  const shaft = make("polyline", one);
  const head = make("polyline", one);
  const head2 = make("polyline", two);
  const lines = OPEN.lines.map(() => make("polyline", two));

  // t: 0 = icon that folds, 1 = icon that opens
  const draw = (t) => {
    const a = ease(t / SWITCH);
    one.style.display = t < SWITCH ? "" : "none";
    two.style.display = t < SWITCH ? "none" : "";
    if (t < SWITCH) {
      const [[tip, y], [end]] = FOLD.shaft;
      put(head, moved(FOLD.head, (5 - tip) * a), clamp((1 - a) / 0.3));
      put(shaft, [[tip + (5 - tip) * a, y], [end + (5 - end) * a, y]]);
      const half = 6 * (1 - clamp((a - 0.5) * 2));
      put(bar, [[5, 10 - half], [5, 10 + half]]);
      return;
    }
    const b = (t - SWITCH) / (1 - SWITCH);
    put(head2, moved(OPEN.head, -3 * (1 - ease(b / 0.5))), clamp(b * 4));
    OPEN.lines.forEach(([[from, y], [to]], i) => {
      const length = ease((b - 0.15 - i * 0.13) / 0.55);
      put(lines[i], [[from, y], [from + (to - from) * length, y]], length ? 1 : 0);
    });
  };

  let at = 0;
  let goal = 0;
  let last = 0;
  let raf = 0;
  const frame = (now) => {
    const step = last ? (now - last) / TIME : 0;
    last = now;
    at = goal > at ? Math.min(goal, at + step) : Math.max(goal, at - step);
    draw(at);
    raf = at === goal ? 0 : requestAnimationFrame(frame);
  };
  draw(0);
  return (open, atOnce) => {
    goal = open ? 0 : 1;
    if (atOnce || still.matches) {
      at = goal;
      draw(at);
    } else if (!raf && at !== goal) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };
};
