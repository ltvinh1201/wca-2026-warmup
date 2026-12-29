/**
 * hero-hover.js — Hover of the photo cards (as the discs on a24.raviklaassens.com): the card leans towards the mouse and
 * keeps its size.
 */
const LEAN = 0.15; // rad at the edge of the card

export const cardHover = () => ({ x: 0, y: 0, toX: 0, toY: 0 });

/** one step in time; returns true while the card moves */
export const stepHover = (hover, on, sec) => {
  const step = (key, to, rate) => {
    const left = to - hover[key];
    hover[key] = Math.abs(left) < 0.001 ? to : hover[key] + left * (1 - Math.exp(-rate * sec));
    return hover[key] !== to;
  };
  const moves = [step("x", on ? hover.toX : 0, 7), step("y", on ? hover.toY : 0, 7)];
  return moves.includes(true);
};

/** moves a point of the card: leaning in space */
export const lean = (hover, box) => {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const far = Math.max(box.w, box.h) * 2.2;
  const ax = hover.x * LEAN;
  const ay = hover.y * LEAN;
  return ([px, py]) => {
    const x = px - cx;
    const y = py - cy;
    const depth = far / (far + x * Math.sin(ax) + y * Math.sin(ay)); // the side under the mouse goes down
    return [cx + x * Math.cos(ax) * depth, cy + y * Math.cos(ay) * depth];
  };
};
