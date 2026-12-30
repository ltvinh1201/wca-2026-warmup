/**
 * reveal.js — Text that appears when the visitor scrolls to it (after opportunity.waltonfamilyfoundation.org).
 *   words:  headlines, every word rises out of its own mask from left to right; long ones rise row by row
 *   lines:  running text, row by row: a small step up while it fades in
 *   blocks: anything else, moves as a whole; neighbours that arrive together follow one another
 * Each text plays once. It is only taken apart while it plays: afterwards the original nodes are back, so the page stays light
 * and the text can be selected, wrapped anew and read by screen readers as before.
 */
const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
const LONG = 20; // words: from here on a headline rises row by row

const plain = (el) => [...el.childNodes].every((node) => node.nodeType === Node.TEXT_NODE || node.nodeName === "BR");

// the rows of an element that holds nothing but text and <br>
const rowsOf = (el) => {
  const rows = [];
  let top = null;
  const range = document.createRange();
  el.childNodes.forEach((node) => {
    if (node.nodeName === "BR") return void (top = null);
    for (const { 0: word, index } of node.data.matchAll(/\S+/g)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const box = range.getClientRects()[0];
      if (!box) continue;
      if (top === null || box.top > top + box.height * 0.5) rows.push([]);
      top = box.top;
      rows.at(-1).push(word);
    }
  });
  return rows.map((words) => words.join(" "));
};

const make = (className, text) => Object.assign(document.createElement("span"), { className, textContent: text });
const masked = (className, text) => {
  const mask = make(`reveal-mask ${className}`, "");
  mask.append(make("", text));
  return mask;
};

// swaps the content for the pieces, plays them, puts the content back
const play = (el, pieces, movers, keyframes, duration, step) => {
  const nodes = [...el.childNodes];
  el.replaceChildren(...pieces);
  const runs = movers.map((mover, i) => mover.animate(keyframes, { duration, delay: i * step, easing: EASE, fill: "backwards" }));
  Promise.all(runs.map((run) => run.finished))
    .catch(() => {})
    .then(() => el.replaceChildren(...nodes));
};

const RISE = [{ transform: "translateY(155%)", opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: "none", opacity: 1 }];
const STEP_UP = [{ transform: "translateY(1.1em)", opacity: 0 }, { transform: "none", opacity: 1 }];

/** words that are masks already (span.reveal-mask > span) and stay: they rise row by row, each row from left to right */
export const riseWords = (masks) => {
  let row = -1;
  let column = 0;
  let last = null;
  const tops = masks.map((mask) => mask.getBoundingClientRect());
  masks.forEach((mask, i) => {
    const { top, height } = tops[i];
    if (last === null || top > last + height * 0.5) {
      row++;
      column = 0;
    }
    last = top;
    mask.firstChild
      .animate(RISE, { duration: 1000, delay: row * 90 + column++ * 18, easing: EASE, fill: "backwards" })
      .finished.catch(() => {})
      .then(() => mask.classList.remove("reveal-mask"));
  });
};

const words = (el) => {
  const count = el.textContent.trim().split(/\s+/).length;
  if (count > LONG) {
    const pieces = rowsOf(el).map((row) => masked("reveal-row", row));
    return play(el, pieces, pieces.map((mask) => mask.firstChild), RISE, 1000, 90);
  }
  const movers = [];
  const pieces = [...el.childNodes].flatMap((node) => {
    if (node.nodeName === "BR") return [node.cloneNode()];
    return node.data.split(/(\s+)/).map((word) => {
      if (!word.trim()) return word;
      const mask = masked("reveal-word", word);
      movers.push(mask.firstChild);
      return mask;
    });
  });
  play(el, pieces, movers, RISE, 950, Math.min(55, 800 / count));
};
const lines = (el) => {
  const pieces = rowsOf(el).map((row) => make("reveal-row", row));
  play(el, pieces, pieces, STEP_UP, 900, 75);
};
const block = (el, delay = 0) => el.animate([{ transform: "translateY(24px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 900, delay, easing: EASE, fill: "backwards" });

// picture that is uncovered from its upper edge down
const unveil = (el) => el.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)" }], { duration: 1100, easing: "cubic-bezier(0.6, 0, 0.2, 1)", fill: "backwards" });

/**
 * A screen whose contents come in one after the other, from top to bottom, on command.
 * items: [element, kind, wait] – kind "words" | "lines" | "blocks" | "unveil" or a function that plays the element, wait = ms after the start of the one before.
 * Returns the function that starts it (true = show everything at once). What is still below the window then waits until it is reached.
 */
export const sequence = (items) => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const kinds = { words, lines, blocks: block, unveil };
  items.forEach(([el]) => el.classList.add("reveal-wait"));
  let started = false;
  return (atOnce = false) => {
    if (started) return;
    started = true;
    let time = 0;
    const began = performance.now();
    items.forEach(([el, kind, wait]) => {
      const start = () => {
        el.classList.remove("reveal-wait");
        (kinds[kind] || kind)(el);
      };
      if (atOnce) return el.classList.remove("reveal-wait");
      time += wait;
      const time0 = time; // its turn, also when it comes into the window earlier
      if (el.getBoundingClientRect().top < innerHeight * 0.92 || !("IntersectionObserver" in window)) return setTimeout(start, time);
      const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && (observer.disconnect(), setTimeout(start, Math.max(0, time0 - (performance.now() - began)))), { rootMargin: "0px 0px -8% 0px" });
      observer.observe(el);
    });
  };
};

/** root: element that holds the texts; what: { words, lines, blocks } = selectors inside it */
export const reveal = (root, what) => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  const kinds = new Map();
  Object.entries(what).forEach(([kind, selector]) => root.querySelectorAll(selector).forEach((el) => kinds.has(el) || kinds.set(el, kind)));
  // texts wait until they are a little way in; blocks do not, the last one of a page would never get that far
  const [texts, blocks] = ["-12%", "0px"].map((edge) => new IntersectionObserver(
    (entries, observer) => {
      let late = 0;
      entries.forEach(({ target, isIntersecting, boundingClientRect }) => {
        const passed = boundingClientRect.bottom < 0;
        if (!isIntersecting && !passed) return;
        observer.unobserve(target);
        target.classList.remove("reveal-wait");
        if (passed) return; // jumped over
        const kind = kinds.get(target);
        if (kind === "blocks" || !plain(target)) block(target, 90 * late++);
        else (kind === "words" ? words : lines)(target);
      });
    },
    { rootMargin: `0px 0px ${edge} 0px` }
  ));
  kinds.forEach((kind, el) => {
    el.classList.add("reveal-wait");
    (kind === "blocks" ? blocks : texts).observe(el);
  });
};
