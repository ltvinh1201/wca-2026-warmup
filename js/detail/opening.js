/**
 * opening.js — Mosaic opening of the nominee page: small cards built out of blocks (flat colour → coarse pixels → picture)
 * replace each other in the middle of a black screen, then the blocks spread over the whole screen and form the photo of scene 1.
 * The last frame is the photo exactly as the page shows it, so the canvas can be taken away without anything moving.
 *
 * Pictures: data-opening on .detail-page__bg (detail.html), 720 × 810, the face in the middle.
 * Colour of the blocks, also of every second picture: data-opening-color, "auto" = on every visit another colour found in the
 * pictures, or a fixed one ("#bbd085"). Text on the second picture: data-opening-text, " / " = new line, none = no text.
 * data-opening-speed: 1 = as designed, 0.5 … 2. data-opening-style, how a picture comes in:
 *   mosaic  blocks: flat colour → coarse pixels → picture (the reference)
 *   pixel   the whole picture at once, from a few big pixels to sharp
 *   bands   horizontal strips, from the left and right in turn, colour first
 *   slices  vertical strips, from above and below in turn, colour first
 *   weave   both: areas with horizontal and areas with vertical strips next to each other
 * data-opening-uneven: how much the strips of the last three differ in thickness, 0 = all the same … 1.
 * All of it can be chosen by eye on detail.html?intro=edit (./opening-editor.js).
 */

const BEAT = 0.6; // s between two cards
const BUILD = 0.5; // s until a card is complete
const LEAD = 0.45; // s: the black screen has opened far enough for the first card
const SPREAD = 1.15; // s: blocks of the photo, from the middle to the corners
const SETTLE = 0.45; // s: the photo comes to rest afterwards
const FPS = 12; // blocks and zoom of the cards jump in steps, like in a film
const COLS = 3; // blocks of a card; the picture reaches one block further on every side
const ROWS = 4;
const TEXT_CARD = 1; // the text stands on the second picture and is put together out of the same blocks

const clamp = (v) => Math.min(1, Math.max(0, v));
const out = (v) => 1 - (1 - clamp(v)) ** 3;
export const STYLES = ["mosaic", "pixel", "bands", "slices", "weave"];
const FINE = 0.08; // s: "pixel" shows each fineness that long
const DELAY = 0.1; // s: strips: the picture runs that far behind the colour
export const speedOf = (value) => Math.min(2, Math.max(0.5, parseFloat(value) || 1));
export const unevenOf = (value) => clamp(Number.isNaN(parseFloat(value)) ? 0.7 : parseFloat(value));
/** s from the opening black screen to the resting photo */
export const lengthOf = (count, speed) => LEAD + (count * BEAT + SPREAD + SETTLE) / speed;

// Size of a card, 1 = when it comes in. It only ever gets smaller: with every new card it drops by a sixth at once and
// then sinks a little further.
const shrink = (step) => {
  const turns = Math.floor(step / BEAT + 1e-6);
  return 0.8 ** turns * (turns ? mix(1.04, 1, out((step - turns * BEAT) / 0.4)) : mix(1, 0.97, step / BEAT));
};
const inOut = (v) => ((v = clamp(v)), v < 0.5 ? 4 * v ** 3 : 1 - (2 - 2 * v) ** 3 / 2);
const mix = (a, b, t) => a + (b - a) * t;

// same "random" pattern on every visit
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const sheet = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

// average colours: halved again and again, a single big step would only pick a few pixels
const coarse = (source, cols, rows) => {
  let from = source;
  while (from.width > cols * 2 && from.height > rows * 2) {
    const half = sheet(from.width / 2, from.height / 2);
    half.getContext("2d").drawImage(from, 0, 0, half.width, half.height);
    from = half;
  }
  const small = sheet(cols, rows);
  small.getContext("2d").drawImage(from, 0, 0, cols, rows);
  return small;
};

const fitted = (img) => {
  const small = sheet(384, 432);
  small.getContext("2d").drawImage(img, 0, 0, 384, 432);
  return small;
};

// text over the lower part of a card, as wide as the card allows
const write = (art, { lines, family }) => {
  const c = art.getContext("2d");
  const card = { w: (art.width * COLS) / (COLS + 2), h: (art.height * ROWS) / (ROWS + 2) };
  c.font = `100px ${family}`;
  const widest = Math.max(...lines.map((line) => c.measureText(line).width));
  const size = Math.min((card.w * 0.86 * 100) / widest, (card.h * 0.4) / lines.length);
  c.font = `${size}px ${family}`;
  c.globalCompositeOperation = "source-over"; // the picture below may have been tinted
  c.fillStyle = "#f1ece0";
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  const bottom = (art.height + card.h) / 2 - card.h * 0.1;
  lines.forEach((line, i) => c.fillText(line, art.width / 2, bottom - (lines.length - 1 - i) * size * 1.08));
};

// picture of a card, every second one in black + accent
const print = (img, accent, text) => {
  const scale = text ? 2 : 1; // letters need more pixels than the picture has
  const art = sheet(img.naturalWidth * scale, img.naturalHeight * scale);
  const c = art.getContext("2d");
  c.drawImage(img, 0, 0, art.width, art.height);
  if (accent) {
    [["saturation", "#808080"], ["overlay", "rgba(128, 128, 128, 0.35)"], ["multiply", accent]].forEach(([mode, color]) => {
      c.globalCompositeOperation = mode;
      c.fillStyle = color;
      c.fillRect(0, 0, art.width, art.height);
    });
  }
  if (text) write(art, text);
  return { art, pixels: Object.fromEntries([1, 2, 4, 8].map((n) => [n, coarse(art, (COLS + 2) * n, (ROWS + 2) * n)])) };
};

// blocks in the order in which they appear: a walk that starts at one edge and always goes on next to what is there
const walk = (rnd) => {
  const left = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) left.push({ x, y });
  const done = left.splice(Math.floor(rnd() * left.length), 1);
  while (left.length) {
    const near = left.filter((a) => done.some((b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1));
    const next = near[Math.floor(rnd() * near.length)];
    left.splice(left.indexOf(next), 1);
    done.push(next);
  }
  return done;
};

// 0 … 1 cut into pieces: uneven = 1 gives thin and thick ones in one row, about 1 : 8
const cuts = (rnd, count, uneven) => {
  const sizes = Array.from({ length: count }, (_, i) => (i + rnd() * 0.6) / Math.max(1, count - 0.4));
  for (let i = count - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    [sizes[i], sizes[k]] = [sizes[k], sizes[i]];
  }
  const weights = sizes.map((v) => Math.exp(v * 2.1 * uneven));
  const sum = weights.reduce((a, b) => a + b);
  let at = 0;
  return [0, ...weights.map((w, i) => (i === count - 1 ? 1 : (at += w / sum)))];
};

// The strips that fill an area of w × h, about "thick" wide each; places in shares of the area.
// weave: the area is first cut into a few parts, neighbours get the other direction.
const layout = (rnd, { style, w, h, thick, parts, uneven }) => {
  const areas = [{ x0: 0, y0: 0, x1: 1, y1: 1, across: style === "weave" ? rnd() < 0.5 : style === "bands" }];
  while (style === "weave" && areas.length < parts) {
    const surface = (a) => (a.x1 - a.x0) * (a.y1 - a.y0);
    const a = areas.splice(areas.indexOf(areas.reduce((x, y) => (surface(y) > surface(x) ? y : x))), 1)[0];
    const share = 0.5 + (rnd() < 0.5 ? -1 : 1) * mix(0, 0.08 + rnd() * 0.12, uneven);
    const wide = (a.x1 - a.x0) * w > (a.y1 - a.y0) * h;
    const [from, to] = wide ? ["x0", "x1"] : ["y0", "y1"];
    const middle = mix(a[from], a[to], share);
    areas.push({ ...a, [to]: middle }, { ...a, [from]: middle, across: !a.across });
  }
  return areas.flatMap((a) => {
    const [from, to] = a.across ? ["y0", "y1"] : ["x0", "x1"];
    const count = Math.max(2, Math.round(((a[to] - a[from]) * (a.across ? h : w)) / thick));
    const edges = cuts(rnd, count, uneven).map((v) => (v === 1 ? a[to] : mix(a[from], a[to], v)));
    return edges.slice(1).map((edge, i) => ({ ...a, [from]: edges[i], [to]: edge, back: i % 2 === 1 }));
  });
};

const makeCard = (picture, index, strips) => {
  const rnd = random(index * 97 + 11);
  const blocks = walk(rnd).map((b, i, all) => ({ ...b, w: 1, h: 1, at: (i / all.length) * BUILD, flat: rnd() < 0.4 }));
  // blocks that stick out for a moment, some of them only as a narrow strip
  const spill = [0, 1, 2, 3].map((side) => {
    const thin = rnd() < 0.5 ? 0.34 : 1;
    const x = Math.floor(rnd() * COLS);
    const y = Math.floor(rnd() * ROWS);
    const place = [{ x, y: -thin, w: 1, h: thin }, { x: COLS, y, w: thin, h: 1 }, { x, y: ROWS, w: 1, h: thin }, { x: -thin, y, w: thin, h: 1 }][side];
    const at = BUILD * mix(0.25, 0.9, rnd());
    return { ...place, at, until: at + mix(0.16, 0.4, rnd()), flat: rnd() < 0.5 };
  });
  // strip of flat colour that stays at the outer edge
  const edge = { x: index % 2 ? COLS : -0.3, y: 1 + Math.floor(rnd() * 2), w: 0.3, h: 1, at: BUILD * 0.8 };
  // card of 0.8 × 1
  const parts = strips ? layout(random(index * 53 + 7), { ...strips, w: 0.8, h: 1, thick: strips.style === "weave" ? 0.115 : 1 / 6, parts: 2 }) : [];
  parts.forEach((part, i) => (part.at = (i / parts.length) * 0.24));
  return { ...picture, parts, blocks, spill, edge, start: LEAD + index * BEAT, side: index % 2 ? 1 : -1 };
};

// ── colours that are really in the pictures ──
const toHsl = (r, g, b) => {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const l = max - d / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
};
const toHex = (h, s, l) => {
  const part = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return `#${[0, 8, 4].map((n) => part(n).toString(16).padStart(2, "0")).join("")}`;
};

/** The strongest colours of the pictures, no greys and no skin; dark ones are lifted so that the blocks stand out from black. */
export const colorsOf = (images) => {
  const found = [];
  images.forEach((img) => {
    const small = coarse(fitted(img), 48, 54);
    const data = small.getContext("2d").getImageData(0, 0, 48, 54).data;
    const bins = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const [h, s, l] = toHsl(data[i], data[i + 1], data[i + 2]);
      if (s < 0.22 || l < 0.15 || l > 0.9 || ((h < 34 || h > 335) && s < 0.75)) continue;
      const key = `${Math.floor(h / 24)} ${Math.floor(l * 3)}`;
      const bin = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      bin.n += s;
      ["r", "g", "b"].forEach((c, k) => (bin[c] += data[i + k] * s));
      bins.set(key, bin);
    }
    [...bins.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, 3)
      .filter((bin) => bin.n > 25)
      .forEach(({ n, r, g, b }) => {
        const [h, s, l] = toHsl(r / n, g / n, b / n);
        const color = { n, h, s, l: Math.min(0.82, Math.max(0.5, l)) };
        const twin = found.find((o) => Math.min(Math.abs(o.h - h), 360 - Math.abs(o.h - h)) < 16 && Math.abs(o.l - color.l) < 0.12);
        if (!twin) found.push(color);
        else if (n > twin.n) Object.assign(twin, color);
      });
  });
  return found.sort((a, b) => b.n - a.n).slice(0, 8).map(({ h, s, l }) => toHex(h, s, l));
};

let lastColor = "";
const anyColor = (images) => {
  const all = colorsOf(images);
  const list = all.length > 1 ? all.filter((color) => color !== lastColor) : all;
  return (lastColor = list[Math.floor(Math.random() * list.length)] || "");
};

/**
 * Loads the pictures; resolves with a function that plays the opening (its .color = colour of the blocks), or with null if
 * there is nothing to play. setup = { urls, color, text, speed, style, uneven } of the editor instead of the attributes in the page.
 */
export const prepareOpening = async ({ bg, photo }, setup) => {
  const urls = setup?.urls || (bg.dataset.opening || "").split(/\s+/).filter(Boolean);
  if (!urls.length) return null;
  const load = (src) => {
    const img = new Image();
    img.src = src;
    return img.decode().then(() => img, () => null);
  };
  const late = new Promise((resolve) => setTimeout(resolve, 6000, null)); // slow connection: go without that picture
  const [images] = await Promise.all([Promise.all(urls.map((src) => Promise.race([load(src), late]))), photo.decode().catch(() => {})]);
  const pictures = images.filter(Boolean);
  if (pictures.length < 2 || !photo.naturalWidth) return null;
  const lines = (setup?.text ?? bg.dataset.openingText ?? "").split("/").map((line) => line.trim().toLocaleUpperCase("vi")).filter(Boolean);
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-body").trim();
  // the letters are drawn once, so the font has to be there by then
  if (lines.length) await Promise.race([document.fonts.load(`100px ${family}`, lines.join("")).catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);
  const text = lines.length ? { lines, family } : null;
  const wish = setup?.color || bg.dataset.openingColor || "auto";
  const color = (wish === "auto" ? anyColor([...pictures, photo]) : wish) || getComputedStyle(bg).getPropertyValue("--accent").trim() || "#bbd085";
  const speed = speedOf(setup?.speed ?? bg.dataset.openingSpeed);
  const asked = setup?.style || bg.dataset.openingStyle;
  const style = STYLES.includes(asked) ? asked : STYLES[0];
  const uneven = unevenOf(setup?.uneven ?? bg.dataset.openingUneven);
  return Object.assign(() => play({ bg, photo, pictures, accent: color, text, speed, style, uneven }), { color });
};

const play = ({ bg, photo, pictures, accent, text, speed, style, uneven }) => {
  const strips = ["bands", "slices", "weave"].includes(style) && { style, uneven };
  // the clock below runs faster or slower, the steps keep their pace for the eye; strips glide, they do not jump
  const fps = Math.max(8, FPS / speed);
  const steps = (age) => (strips ? Math.max(0, age) : Math.max(0, Math.floor(age * fps + 1e-6) / fps));
  const cards = pictures.map((img, i) => makeCard(print(img, i % 2 ? accent : "", i === TEXT_CARD && text), i, strips));
  const spreadAt = LEAD + cards.length * BEAT;
  const end = spreadAt + SPREAD + SETTLE;

  const canvas = sheet(1, 1);
  canvas.className = "detail-page__mosaic";
  const c = canvas.getContext("2d", { alpha: false });
  let W, H, ratio, full, fullPixels, fullParts, cells, size, rest;

  // the photo as css shows it (object-fit: cover + object-position), drawn once at the size of the screen
  const measure = () => {
    W = bg.offsetWidth;
    H = bg.offsetHeight;
    ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * ratio);
    canvas.height = Math.round(H * ratio);
    const css = getComputedStyle(photo);
    const [px, py] = css.objectPosition.split(" ").map((v) => parseFloat(v) / 100);
    const box = { x: photo.offsetLeft, y: photo.offsetTop, w: photo.offsetWidth, h: photo.offsetHeight };
    const zoom = Math.max(box.w / photo.naturalWidth, box.h / photo.naturalHeight);
    const [w, h] = [photo.naturalWidth * zoom, photo.naturalHeight * zoom];
    full = sheet(canvas.width, canvas.height);
    const f = full.getContext("2d");
    f.imageSmoothingQuality = "high";
    f.drawImage(photo, (box.x + (box.w - w) * px) * ratio, (box.y + (box.h - h) * py) * ratio, w * ratio, h * ratio);

    rest = Math.min(H * 0.58, (W * 0.5) / 0.8); // height of a card when it comes in
    size = Math.max(W, H) / 12;
    if (strips) {
      const small = Math.min(W, H) < 600;
      fullParts = layout(random(23), { ...strips, w: W, h: H, thick: size * (style === "weave" ? 0.72 : 1.2), parts: small ? 3 : 4 });
      // from the middle outwards
      fullParts.forEach((p) => (p.at = Math.min(1, Math.hypot(p.x0 + p.x1 - 1, p.y0 + p.y1 - 1)) * 0.4));
    }
    const cols = Math.ceil(W / size);
    const rows = Math.ceil(H / size);
    const rnd = random(5);
    const noise = Array.from({ length: (cols + 2) * (rows + 2) }, rnd);
    cells = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const far = Math.max(Math.abs((x + 0.5) / cols - 0.5), Math.abs((y + 0.5) / rows - 0.5)) * 2;
        const lump = noise[(y >> 1) * cols + (x >> 1)]; // neighbours come together
        cells.push({ x, y, at: SPREAD * 0.86 * clamp(far * 0.72 + lump * 0.28), flat: rnd() < 0.45 });
      }
    }
    // whole pixels per block, so that the grid of colours fits the grid of blocks
    const grid = sheet(cols * 32, rows * 32);
    const k = 32 / (size * ratio);
    grid.getContext("2d").drawImage(full, 0, 0, full.width * k, full.height * k);
    // the last column / row can hang over the edge: stretch the photo's border into it
    const g = grid.getContext("2d");
    if (full.width * k < grid.width - 1) g.drawImage(full, full.width - 2, 0, 1, full.height, full.width * k - 1, 0, grid.width - full.width * k + 1, full.height * k);
    if (full.height * k < grid.height - 1) g.drawImage(grid, 0, full.height * k - 2, grid.width, 1, 0, full.height * k - 1, grid.width, grid.height - full.height * k + 1);
    fullPixels = Object.fromEntries([1, 2, 4, 8].map((n) => [n, coarse(grid, cols * n, rows * n)]));
  };

  // what a block shows: "flat", a number of coarse pixels per side, or 0 = the picture itself
  const look = (own, flat) => {
    if (style === "pixel") return [1, 2, 4, 8][Math.floor(own / FINE)] || 0;
    return own < flat ? "flat" : own < flat + 0.125 ? 2 : 0;
  };

  // strips of an area, colour ahead of the picture; paint(x0, y0, x1, y1) draws that part of the picture, all in shares of the area
  const drawStrips = (age, parts, time, area, paint) => {
    parts.forEach((part) => {
      const run = (v) => inOut(v / time);
      const [color, picture] = [run(age - part.at), run(age - part.at - DELAY)];
      const cut = (share) => {
        const edge = { ...part };
        const [from, to] = part.across ? ["x0", "x1"] : ["y0", "y1"];
        if (share < 1) edge[part.back ? from : to] = part.back ? mix(part[to], part[from], share) : mix(part[from], part[to], share);
        return [edge.x0, edge.y0, edge.x1, edge.y1];
      };
      if (color > 0 && picture < 1) {
        const [x0, y0, x1, y1] = cut(color).map((v, i) => Math.round(i % 2 ? area.y + v * area.h : area.x + v * area.w));
        c.fillStyle = accent;
        c.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
      if (picture > 0) paint(...cut(picture));
    });
  };

  const drawCard = (card, t, x, y, h) => {
    const age = t - card.start;
    if (age < 0) return;
    const step = steps(age);
    const bw = (h * 0.8) / COLS;
    const bh = h / ROWS;
    const left = x - (bw * COLS) / 2;
    const top = y - h / 2;
    // the picture starts close up and draws back while the card is built
    const zoom = mix(1.7, 1, out(step / 0.8));
    const from = (source, b) => {
      const u = ((b.x - COLS / 2) / zoom + COLS / 2 + 1) / (COLS + 2);
      const v = ((b.y - ROWS / 2) / zoom + ROWS / 2 + 1) / (ROWS + 2);
      return [source, u * source.width, v * source.height, (b.w / zoom / (COLS + 2)) * source.width, (b.h / zoom / (ROWS + 2)) * source.height];
    };
    const put = (b, now) => {
      const own = step - b.at;
      if (own < 0 || own > (b.until ?? 99) - b.at) return;
      // whole device pixels, otherwise hairlines show between the blocks
      const [x0, y0] = [Math.round(left + b.x * bw), Math.round(top + b.y * bh)];
      const [x1, y1] = [Math.round(left + (b.x + b.w) * bw), Math.round(top + (b.y + b.h) * bh)];
      const as = now === "sharp" ? 0 : look(own, b.flat ? 0.085 : 0);
      if (b === card.edge || as === "flat") {
        c.fillStyle = accent;
        c.fillRect(x0, y0, x1 - x0, y1 - y0);
        return;
      }
      if (as) {
        c.imageSmoothingEnabled = false;
        c.drawImage(card.pixels[as], (Math.max(-1, b.x) + 1) * as, (Math.max(-1, b.y) + 1) * as, as, as, x0, y0, x1 - x0, y1 - y0);
        c.imageSmoothingEnabled = true;
      } else c.drawImage(...from(card.art, b), x0, y0, x1 - x0, y1 - y0);
    };
    if (strips) {
      const area = { x: left, y: top, w: bw * COLS, h: bh * ROWS };
      return drawStrips(age, card.parts, 0.32, area, (px, py, qx, qy) => put({ x: px * COLS, y: py * ROWS, w: (qx - px) * COLS, h: (qy - py) * ROWS, at: 0 }, "sharp"));
    }
    if (style === "pixel") return card.blocks.forEach((b) => put({ ...b, at: b.at * 0.2 }));
    put(card.edge);
    card.blocks.forEach((b) => put(b));
    card.spill.forEach((b) => put(b));
    // flat block that runs ahead of the walk
    const next = card.blocks[Math.floor((step / BUILD) * card.blocks.length) + 2];
    if (next) {
      c.fillStyle = accent;
      c.fillRect(Math.round(left + (next.x - (card.side < 0 ? 0.6 : 0)) * bw), Math.round(top + next.y * bh), Math.round(bw * 1.6), Math.round(bh));
    }
  };

  const drawFull = (t) => {
    const age = t - spreadAt;
    if (age < 0) return;
    const step = steps(age);
    const zoom = mix(1.14, 1, out(age / (SPREAD + SETTLE)));
    const unit = size * ratio;
    const [fx, fy] = [canvas.width * 0.48, canvas.height * 0.35];
    const sharp = (x0, y0, w, h) => w > 0 && h > 0 && c.drawImage(full, fx + (x0 - fx) / zoom, fy + (y0 - fy) / zoom, w / zoom, h / zoom, x0, y0, w, h);
    if (strips) {
      const area = { x: 0, y: 0, w: canvas.width, h: canvas.height };
      return drawStrips(age, fullParts, 0.62, area, (px, py, qx, qy) => {
        const [x0, y0] = [Math.round(px * area.w), Math.round(py * area.h)];
        sharp(x0, y0, Math.round(qx * area.w) - x0, Math.round(qy * area.h) - y0);
      });
    }
    cells.forEach((b) => {
      const own = step - b.at;
      if (own < 0) return;
      const [x0, y0] = [Math.round(b.x * unit), Math.round(b.y * unit)];
      const w = Math.min(canvas.width, Math.round((b.x + 1) * unit)) - x0;
      const h = Math.min(canvas.height, Math.round((b.y + 1) * unit)) - y0;
      const as = look(own, b.flat ? 0.125 : 0);
      if (as === "flat") {
        c.fillStyle = accent;
        c.fillRect(x0, y0, w, h);
      } else if (as) {
        c.imageSmoothingEnabled = false;
        c.drawImage(fullPixels[as], b.x * as, b.y * as, as * (w / unit), as * (h / unit), x0, y0, w, h);
        c.imageSmoothingEnabled = true;
      } else sharp(x0, y0, w, h);
    });
  };

  const draw = (t) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, canvas.width, canvas.height);
    const beat = (t - LEAD) / BEAT;
    if (t < spreadAt + SPREAD) {
      // the first card stands in the middle, then the pair does
      const pair = inOut((t - LEAD - BEAT * 0.8) / 0.45);
      const h = rest * ratio;
      const w = h * 0.8;
      const current = Math.min(cards.length - 1, Math.floor(beat));
      cards.forEach((card, i) => {
        if (i > current || i < current - 2) return; // two stand, the third lies under the new one until that is complete
        // both keep touching in the middle
        const scale = shrink(steps(t - card.start));
        const x = canvas.width / 2 + card.side * w * scale * 0.498 * pair;
        drawCard(card, t, x, canvas.height / 2, h * scale);
      });
    }
    drawFull(t);
  };

  measure();
  draw(0);
  bg.append(canvas);
  addEventListener("resize", measure);

  return new Promise((resolve) => {
    const begin = performance.now();
    let ahead = 0; // s that have been skipped
    let last = 0;
    // a click, key or attempt to scroll goes straight to the photo
    const skip = () => {
      if (last < spreadAt) ahead += spreadAt - last;
    };
    const events = ["pointerdown", "wheel", "keydown"];
    events.forEach((type) => addEventListener(type, skip, { passive: true }));
    const finish = () => {
      removeEventListener("resize", measure);
      events.forEach((type) => removeEventListener(type, skip));
      canvas.remove();
      resolve();
    };
    const frame = () => {
      // the black screen opens at its own pace, the speed counts from the first card on
      const real = (performance.now() - begin) / 1000;
      last = (real < LEAD ? real : LEAD + (real - LEAD) * speed) + ahead;
      if (last >= end) return finish();
      draw(last);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
};
