/**
 * hero-hover.js — Hover of the photo cards (as the discs on a24.raviklaassens.com): the card leans towards the mouse and
 * draws back a little, and a pen line runs around it by hand. It trembles while it stands and is wiped away on leaving.
 */
import { LINE } from "./hero-cards.js";

const LEAN = 0.15; // rad at the edge of the card
const ROOM = 20; // px of the 1920 design between the old edge and the card, where the line runs
const TREMBLE = 130; // ms per drawing
const DRAWINGS = 5;

const random = (from, to) => from + Math.random() * (to - from);
const sketch = () => {
  const start = random(0, 1);
  const laps = random(1.22, 1.42);
  return Array.from({ length: DRAWINGS }, () => ({
    start: start + random(-0.02, 0.02),
    laps: laps + random(-0.06, 0.06),
    waves: [1, 2, 4, 7].map((n) => [n, random(0, 6.28), random(0.4, 1) / Math.sqrt(n)]),
    drift: random(4, 8) * (Math.random() < 0.5 ? -1 : 1)
  }));
};

export const cardHover = () => ({ on: false, amount: 0, x: 0, y: 0, toX: 0, toY: 0, pen: 0, wiped: 0, sketch: null });

/** one step in time; returns true while there is something to draw */
export const stepHover = (hover, on, sec) => {
  if (on && !hover.on) {
    hover.pen = hover.wiped = 0;
    hover.sketch = sketch();
  }
  hover.on = on;
  const ease = (rate) => 1 - Math.exp(-rate * sec);
  hover.amount += ((on ? 1 : 0) - hover.amount) * ease(9);
  hover.x += ((on ? hover.toX : 0) - hover.x) * ease(7);
  hover.y += ((on ? hover.toY : 0) - hover.y) * ease(7);
  if (on) hover.pen = Math.min(1, hover.pen + sec / 0.65);
  else hover.wiped = Math.min(1, hover.wiped + sec / 0.35);
  if (!on && hover.amount < 0.002 && Math.abs(hover.x) + Math.abs(hover.y) < 0.002) {
    hover.amount = hover.x = hover.y = 0;
    return hover.wiped < 1 && hover.pen > 0;
  }
  return true;
};

/** moves a point of the card: drawn back from its edge and leaning in space */
export const lean = (hover, box, unit) => {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const back = 2 * ROOM * unit * hover.amount;
  const sx = 1 - back / box.w;
  const sy = 1 - back / box.h;
  const far = Math.max(box.w, box.h) * 2.2;
  const ax = hover.x * LEAN;
  const ay = hover.y * LEAN;
  return ([px, py]) => {
    const x = (px - cx) * sx;
    const y = (py - cy) * sy;
    const depth = far / (far + x * Math.sin(ax) + y * Math.sin(ay)); // the side under the mouse goes down
    return [cx + x * Math.cos(ax) * depth, cy + y * Math.cos(ay) * depth];
  };
};

// point on a rectangle with round corners, t = 0…1 once around, plus the direction away from it
const around = (box, r, t) => {
  const w = box.w - 2 * r;
  const h = box.h - 2 * r;
  const arc = (Math.PI / 2) * r;
  let s = (((t % 1) + 1) % 1) * (2 * w + 2 * h + 4 * arc);
  const corners = [
    [w, 0, -1, box.x + r, box.y, 1, 0],
    [h, 1, 0, box.x + box.w, box.y + r, 0, 1],
    [w, 0, 1, box.x + box.w - r, box.y + box.h, -1, 0],
    [h, -1, 0, box.x, box.y + box.h - r, 0, -1]
  ];
  for (const [length, nx, ny, x, y, dx, dy] of corners) {
    if (s <= length) return [x + dx * s, y + dy * s, nx, ny];
    s -= length;
    if (s <= arc) {
      const a = Math.atan2(ny, nx) + s / r;
      const ox = x + dx * length - nx * r;
      const oy = y + dy * length - ny * r;
      return [ox + Math.cos(a) * r, oy + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
    }
    s -= arc;
  }
  return [box.x + r, box.y, 0, -1];
};

/** the pen line as [x, y, thickness] …, already leaning with the card */
export const penLine = (hover, box, unit, now) => {
  if (!hover.sketch || !hover.pen || hover.wiped >= 1) return [];
  const { start, laps, waves, drift } = hover.sketch[Math.floor(now / TREMBLE) % DRAWINGS];
  const smooth = (x) => x * x * (3 - 2 * x);
  const from = smooth(hover.wiped);
  const to = smooth(hover.pen);
  if (to <= from) return [];
  // the frame it follows lies between the card and its old edge; `move` draws it back together with the card
  const move = lean({ ...hover, amount: 0 }, box, unit);
  const inset = ROOM * 0.5 * unit;
  const frame = { x: box.x + inset, y: box.y + inset, w: box.w - 2 * inset, h: box.h - 2 * inset };
  const wild = Math.min(1, box.w / (420 * unit)) * 0.4 + 0.6;
  return Array.from({ length: LINE }, (_, i) => {
    const p = from + ((to - from) * i) / (LINE - 1);
    const lap = p * laps;
    const wave = waves.reduce((sum, [n, phase, size]) => sum + Math.sin(lap * 6.283 * n * 0.83 + phase) * size, 0);
    const [x, y, nx, ny] = around(frame, Math.min(34 * unit, box.w * 0.14), start + lap);
    const off = (wave * 4 + drift * (lap - laps / 2)) * unit * wild;
    const end = Math.min(1, (p - from) / 0.1, (to - p) / 0.1); // thin where the pen is put down and lifted
    const thick = (0.5 + 2.5 * Math.sqrt(Math.max(0, end)) + Math.sin(lap * 21 + waves[0][1]) * 0.45 * end) * Math.max(unit, 0.75);
    return [...move([x + nx * off, y + ny * off]), Math.max(0.3, thick)];
  });
};
