/**
 * hero-text.js — The two text effects of the voting hero.
 *   lineSlider: zone 3, texts change line by line, sliding down (as on a24.raviklaassens.com)
 *   scramble:   zone 1, texts turn into the new ones through random characters
 */
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const span = (className, content) => {
  const el = document.createElement("span");
  el.className = className;
  el.append(content);
  return el;
};

// Every line of a text gets its own window (.line, overflow hidden) with the moving part inside.
// `parts` = lines that are given; a part that is too long is split where the browser wraps it.
export const splitLines = (el, parts) => {
  const words = parts.map((part) => part.trim().split(/\s+/).map((word) => span("", word)));
  el.replaceChildren(...words.flatMap((list, i) => [...(i ? [document.createElement("br")] : []), ...list.flatMap((word) => [word, " "])]));
  const lines = [];
  let top = null;
  words.flat().forEach((word) => {
    if (top === null || Math.abs(word.offsetTop - top) > word.offsetHeight / 2) {
      lines.push([]);
      top = word.offsetTop;
    }
    lines.at(-1).push(word.textContent);
  });
  el.replaceChildren(...lines.map((line) => span("line", span("line__in", `${line.join(" ")} `))));
};

/**
 * root: block with the texts · render(): puts the current texts in (called while nothing is visible)
 * change() may be called at any time, also in the middle of a change: only the newest texts come in.
 */
export const lineSlider = (root, render) => {
  const OUT = { duration: 340, gap: 40, easing: "cubic-bezier(0.55, 0, 0.8, 0.4)" };
  const IN = { duration: 800, gap: 75, easing: "cubic-bezier(0.19, 1, 0.22, 1)" };
  let running = [];
  let leaving = false;
  let held = false;

  const lines = () => [...root.querySelectorAll(".line__in")];
  const slide = (frames, { duration, gap, easing }) => {
    const old = running;
    running = lines().map((line, i) => line.animate(frames(line), { duration, delay: i * gap, easing, fill: "both" }));
    old.forEach((animation) => animation.cancel());
    root.classList.add("is-sliding");
    const mine = running;
    return Promise.all(mine.map((animation) => animation.finished)).then(() => mine === running, () => false);
  };

  const enter = async () => {
    render();
    if (still()) return;
    const done = slide(() => [{ transform: "translateY(-102%)" }, { transform: "none" }], IN);
    if (held) running.forEach((animation) => animation.pause());
    if (!(await done)) return;
    running.forEach((animation) => animation.cancel());
    running = [];
    root.classList.remove("is-sliding");
  };

  return {
    // hidden until release(), for the opening of the page
    hold() {
      held = true;
      enter();
    },
    release() {
      held = false;
      running.forEach((animation) => animation.play());
    },
    async change() {
      if (still() || held) return enter();
      if (leaving) return;
      leaving = true;
      await slide((line) => [{ transform: getComputedStyle(line).transform }, { transform: "translateY(102%)" }], OUT);
      leaving = false;
      enter();
    },
    // new width: lines have to be split again
    refresh() {
      if (leaving) return;
      if (held) return enter();
      running.forEach((animation) => animation.cancel());
      running = [];
      root.classList.remove("is-sliding");
      render();
    }
  };
};

const LETTERS = "AĂÂBCDĐEÊGHIKLMNOÔƠPQRSTUƯVXY";
const SMALL = "aăâbcdđeêghiklmnoôơpqrstuưvxy";
const DIGITS = "0123456789";
const pick = (set) => set[Math.floor(Math.random() * set.length)];
const noise = (char) => {
  if (/\s/.test(char)) return char;
  if (/\d/.test(char)) return pick(DIGITS);
  return pick(char === char.toUpperCase() && char !== char.toLowerCase() ? LETTERS : SMALL);
};

/** list: [{ el, to, delay }] — `el` holds nothing but text. A new call takes over from a running one. */
let turn = 0;
export const scramble = (list, done) => {
  const mine = ++turn;
  if (still()) {
    list.forEach(({ el, to }) => (el.textContent = to));
    return done?.();
  }
  const HOLD = 220; // ms of pure noise before the new text settles from left to right
  const SETTLE = 520;
  const STEP = 45; // ms between two sets of random characters
  const jobs = list.map((job) => ({ ...job, from: job.el.textContent }));
  const start = performance.now();
  let last = -STEP;
  const frame = (now) => {
    if (mine !== turn) return;
    const time = now - start;
    if (time - last >= STEP) {
      last = time;
      let busy = false;
      jobs.forEach((job) => {
        const t = time - (job.delay || 0);
        if (job.ready) return;
        busy = true;
        if (t < 0) return;
        const settled = Math.max(0, Math.min(1, (t - HOLD) / SETTLE));
        if (settled === 1) {
          job.el.textContent = job.to;
          job.ready = true;
          return;
        }
        // the length runs from the old text to the new one as well
        const size = Math.round(job.from.length + (job.to.length - job.from.length) * Math.min(1, t / HOLD));
        const fixed = Math.floor(job.to.length * settled);
        const basis = job.to.padEnd(size, job.from.slice(job.to.length) || "a");
        job.el.textContent = job.to.slice(0, fixed) + [...basis.slice(fixed, size)].map(noise).join("");
      });
      if (!busy) return done?.();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};
