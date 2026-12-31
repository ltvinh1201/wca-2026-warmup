/**
 * opening.js — Mosaic opening of the nominee page: small cards built out of blocks (flat colour → coarse pixels → picture)
 * replace each other in the middle of a black screen, then the blocks spread over the whole screen and form the photo of scene 1.
 * The last frame is the photo exactly as the page shows it, so the canvas can be taken away without anything moving.
 *
 * Pictures: data-opening on .detail-page__bg (detail.html), 720 × 810, the face in the middle.
 * Colour of the blocks, also of every second picture: data-opening-color, "auto" = on every visit another colour found in the
 * pictures, or a fixed one ("#bbd085"). data-opening-colors = list to pick from, for pictures of another server or a page opened
 * from disk: there the browser does not let a script look at their colours. data-opening-speed: 1 = as designed, 0.5 … 2.
 * data-opening-color="gradient": instead of one colour every block is a soft gradient made of the colours of the picture that it
 * turns into. data-opening-gradients = those colours, for the same case as data-opening-colors: one group per picture and one
 * for the photo, "#…,#…,#… #…,#…".
 * All of it can be chosen by eye on detail.html?intro=edit (./opening-editor.js).
 */

const BEAT = 0.6; // s between two cards
const BUILD = 0.5; // s until a card is complete
const LEAD = 0.45; // s: the black screen has opened far enough for the first card
const SPREAD = 1.15; // s: blocks of the photo, from the middle to the corners
const SETTLE = 0.45; // s: the photo comes to rest afterwards
const MORPH = 0.55; // s: a block stretches wide, then tall (or the other way round) before it fits its place
const FPS = 12; // blocks and zoom of the cards jump in steps, like in a film
const COLS = 3; // blocks of a card; the picture reaches one block further on every side
const ROWS = 4;
const clamp = (v) => Math.min(1, Math.max(0, v));
const out = (v) => 1 - (1 - clamp(v)) ** 3;
export const speedOf = (value) => Math.min(2, Math.max(0.5, parseFloat(value) || 1));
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

// a row of "random" numbers that can be repeated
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

// the strongest of these colours and the one that differs most from it, bright enough to print a picture with
const brightest = (group) => {
  const all = group.map((hex) => {
    const [h, s, l] = toHsl(...toRgb(hex));
    return toRgb(toHex(h, s, Math.min(0.82, Math.max(0.62, l))));
  });
  const first = all.reduce((a, b) => (chroma(b) > chroma(a) ? b : a));
  const second = all.reduce((a, b) => (distance(b, first) > distance(a, first) ? b : a));
  return [first, second].map((c) => `rgb(${c.join(" ")})`);
};

// picture of a card, every second one in black + accent, or black + gradient
const print = (img, inks) => {
  const art = sheet(img.naturalWidth, img.naturalHeight);
  const c = art.getContext("2d");
  c.drawImage(img, 0, 0, art.width, art.height);
  if (inks) {
    const ink = c.createLinearGradient(0, 0, 0, art.height);
    inks.forEach((color, i) => ink.addColorStop(inks.length > 1 ? 0.2 + 0.6 * i : 0, color));
    [["saturation", "#808080"], ["overlay", "rgba(128, 128, 128, 0.35)"], ["multiply", ink]].forEach(([mode, color]) => {
      c.globalCompositeOperation = mode;
      c.fillStyle = color;
      c.fillRect(0, 0, art.width, art.height);
    });
  }
  return { art, pixels: Object.fromEntries([1, 2, 4, 8].map((n) => [n, coarse(art, (COLS + 2) * n, (ROWS + 2) * n)])) };
};

// An area of w × h blocks cut into wide, tall and square pieces at random. They end on half blocks, so that the coarse pixels
// inside them stay whole. size = usual surface, long = longest side.
const cutUp = (rnd, w, h, size, long) => {
  const done = [];
  const split = (b) => {
    const surface = b.w * b.h;
    if (Math.max(b.w, b.h) <= long && surface <= size * mix(0.4, 1.9, rnd())) return done.push(b);
    // mostly across the longer side; the other way makes the long narrow ones
    const upright = rnd() < 0.7 ? b.w >= b.h : b.w < b.h;
    for (const [at, len, other] of upright ? [["x", "w", "h"], ["y", "h", "w"]] : [["y", "h", "w"], ["x", "w", "h"]]) {
      const least = b[other] < 1 ? 1 : 0.5; // nothing smaller than half a block
      if (b[len] < least * 2) continue;
      const first = Math.min(b[len] - least, Math.max(least, Math.round(b[len] * mix(0.2, 0.8, rnd()) * 2) / 2));
      split({ ...b, [len]: first });
      return split({ ...b, [at]: b[at] + first, [len]: b[len] - first });
    }
    done.push(b);
  };
  split({ x: 0, y: 0, w, h });
  return done;
};

// blocks in the order in which they appear: a walk that starts somewhere and always goes on next to what is there
const walk = (rnd) => {
  const left = cutUp(rnd, COLS, ROWS, 1.3, 2.5);
  const touch = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
  const done = left.splice(Math.floor(rnd() * left.length), 1);
  while (left.length) {
    const near = left.filter((a) => done.some((b) => touch(a, b)));
    const next = near[Math.floor(rnd() * near.length)];
    left.splice(left.indexOf(next), 1);
    done.push(next);
  }
  return done;
};

// The shapes a block goes through: a line that grows, wide, tall, its own place; or tall first. reach = longest side.
const shapesOf = (rnd, b, reach) => {
  const long = (v) => Math.min(reach, Math.max(1.1, v * mix(1.5, 2.6, rnd())));
  const thin = (v) => Math.max(0.16, v * mix(0.22, 0.5, rnd()));
  // it grows out of a corner, an edge or the middle of its place
  const put = (w, h) => ({ x: b.x + (b.w - w) * (Math.floor(rnd() * 3) / 2), y: b.y + (b.h - h) * (Math.floor(rnd() * 3) / 2), w, h });
  const wide = put(long(b.w), thin(b.h));
  const tall = put(thin(b.w), long(b.h));
  const [one, two] = rnd() < 0.5 ? [wide, tall] : [tall, wide];
  const line = one === wide ? { ...one, x: one.x + (rnd() < 0.5 ? one.w : 0), w: 0 } : { ...one, y: one.y + (rnd() < 0.5 ? one.h : 0), h: 0 };
  return [line, one, two, { x: b.x, y: b.y, w: b.w, h: b.h }];
};
// shape after "own" seconds, kept inside the area left, top … right, bottom
const shapeAt = (b, own, [left, top, right, bottom]) => {
  const v = clamp(own / MORPH) * 3;
  if (v >= 3) return b;
  const i = Math.floor(v);
  const t = inOut(v - i);
  const [x, y, w, h] = ["x", "y", "w", "h"].map((k) => mix(b.shapes[i][k], b.shapes[i + 1][k], t));
  const [x0, y0, x1, y1] = [Math.max(left, x), Math.max(top, y), Math.min(right, x + w), Math.min(bottom, y + h)];
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
};

const makeCard = (picture, index, seed) => {
  const rnd = random(seed + index * 97);
  const blocks = walk(rnd).map((b, i, all) => ({ ...b, tile: Math.floor(rnd() * 6), at: (i / all.length) * BUILD, flat: rnd() < 0.5, shapes: shapesOf(rnd, b, 3) }));
  // blocks that stick out for a moment, wide, tall or only a narrow strip
  const some = (from, to) => Math.round(mix(from, to, rnd()) * 2) / 2;
  const spill = [0, 1, 2, 3].map((side) => {
    const thin = rnd() < 0.4 ? 0.34 : some(0.5, 1);
    const long = some(0.5, 2.5);
    const x = some(0, COLS - long);
    const y = some(0, ROWS - long);
    const place = [{ x, y: -thin, w: long, h: thin }, { x: COLS, y, w: thin, h: long }, { x, y: ROWS, w: long, h: thin }, { x: -thin, y, w: thin, h: long }][side];
    const at = BUILD * mix(0.25, 0.9, rnd());
    return { ...place, tile: side, at, until: at + mix(0.4, 0.7, rnd()), flat: rnd() < 0.5, shapes: shapesOf(rnd, place, 2.5) };
  });
  // strip of flat colour that stays at the outer edge
  const edge = { x: index % 2 ? COLS : -0.3, y: some(0.5, 2), w: 0.3, h: some(0.5, 2), tile: 4, at: BUILD * 0.8 };
  edge.shapes = shapesOf(rnd, edge, 2);
  return { ...picture, index, blocks, spill, edge, start: LEAD + index * BEAT, side: index % 2 ? 1 : -1 };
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

// ── gradients out of a picture: soft horizontal bands with a glow, now and then clouds ──
const TONES = 6;
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const distance = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const chroma = (c) => Math.max(...c) - Math.min(...c);

/** The main colours of every picture, dark and light ones too: [["#…", …], …] */
export const tonesOf = (images) =>
  images.map((img) => {
    const data = coarse(fitted(img), 24, 27).getContext("2d").getImageData(0, 0, 24, 27).data;
    const points = [];
    for (let i = 0; i < data.length; i += 4) points.push([data[i], data[i + 1], data[i + 2]]);
    // k-means that starts with colours far apart
    let centers = [points[0]];
    const near = (p) => Math.min(...centers.map((c) => distance(p, c)));
    while (centers.length < TONES) centers.push(points.reduce((a, b) => (near(b) > near(a) ? b : a)));
    for (let round = 0; round < 6; round++) {
      const groups = centers.map(() => []);
      points.forEach((p) => groups[centers.reduce((best, c, i) => (distance(p, c) < distance(p, centers[best]) ? i : best), 0)].push(p));
      centers = groups.map((group, i) => (group.length ? [0, 1, 2].map((k) => group.reduce((sum, p) => sum + p[k], 0) / group.length) : centers[i]));
    }
    // averages are paler than the picture looks
    return centers.map((c) => {
      const [h, s, l] = toHsl(...c);
      return toHex(h, Math.min(0.9, s * 1.35), l);
    });
  });

const makeTile = (rnd, tones, cloudy) => {
  const [w, h] = [96, 64];
  const all = tones.map(toRgb);
  const vivid = all.reduce((a, b) => (chroma(b) > chroma(a) ? b : a));
  const light = all.reduce((a, b) => (b[0] + b[1] + b[2] > a[0] + a[1] + a[2] ? b : a));
  const mixed = (list) => list.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const bands = mixed([vivid, ...mixed(all.filter((c) => c !== vivid)).slice(0, 3)]);
  const sizes = bands.map((c) => (c === vivid ? 0.9 : 0.3) + rnd() * 0.7);
  const sum = sizes.reduce((a, b) => a + b);
  let at = 0;
  const edges = sizes.slice(0, -1).map((v) => ({ at: (at += v / sum), soft: cloudy ? 0.22 : rnd() < 0.4 ? 0.06 : 0.1 + rnd() * 0.12 }));
  const glows = Array.from({ length: cloudy ? 5 : 1 }, (_, i) => ({ x: rnd() * (cloudy ? 1 : 0.6), y: rnd(), rx: cloudy ? 0.16 + rnd() * 0.16 : 0.4, ry: cloudy ? 0.1 + rnd() * 0.08 : 0.05, color: i % 2 ? vivid : light, power: cloudy ? 0.75 : 0.4 }));
  const canvas = sheet(w, h);
  const c = canvas.getContext("2d");
  const image = c.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const row = edges.reduce((color, edge, i) => {
      const t = clamp((v - edge.at + edge.soft) / (edge.soft * 2));
      return color.map((a, k) => mix(a, bands[i + 1][k], t * t * (3 - 2 * t)));
    }, bands[0]);
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const grain = (rnd() - 0.5) * 5;
      const color = glows.reduce((under, g) => {
        const t = g.power * Math.exp(-(((u - g.x) / g.rx) ** 2) - ((v - g.y) / g.ry) ** 2);
        return under.map((a, k) => mix(a, g.color[k], t));
      }, row);
      image.data.set([color[0] + grain, color[1] + grain, color[2] + grain, 255], (y * w + x) * 4);
    }
  }
  c.putImageData(image, 0, 0);
  return canvas;
};
/** Six gradients per group of colours. */
export const tilesOf = (tones) => tones.map((group, i) => Array.from({ length: 6 }, (_, k) => makeTile(random(i * 41 + k * 7 + 3), group, k % 4 === 3)));

let lastColor = "";
const anyColor = (images, given) => {
  let all = given;
  try {
    if (!all.length) all = colorsOf(images);
  } catch {} // pictures of another server: their colours cannot be read
  const list = all.length > 1 ? all.filter((color) => color !== lastColor) : all;
  return (lastColor = list[Math.floor(Math.random() * list.length)] || "");
};

/**
 * Loads the pictures; resolves with a function that plays the opening (its .color = colour of the blocks), or with null if
 * there is nothing to play. setup = { urls, color, speed } of the editor instead of the attributes in the page.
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
  const wish = setup?.color || bg.dataset.openingColor || "auto";
  let tones = null;
  if (wish === "gradient") {
    const given = (setup ? "" : bg.dataset.openingGradients || "").split(/\s+/).filter(Boolean).map((group) => group.split(","));
    try {
      // a picture that did not load leaves no gap: the groups are counted like the pictures
      tones = given.length === images.length + 1 ? given.filter((_, i) => i === images.length || images[i]) : tonesOf([...pictures, photo]);
    } catch {} // pictures of another server and no colours given: one colour then
  }
  const color = (wish === "auto" || wish === "gradient" ? anyColor([...pictures, photo], setup ? [] : (bg.dataset.openingColors || "").split(/\s+/).filter(Boolean)) : wish) || getComputedStyle(bg).getPropertyValue("--accent").trim() || "#bbd085";
  const speed = speedOf(setup?.speed ?? bg.dataset.openingSpeed);
  return Object.assign(() => play({ bg, photo, pictures, accent: color, speed, tones }), { color });
};

const play = ({ bg, photo, pictures, accent, speed, tones }) => {
  const seed = Math.floor(Math.random() * 1e9); // other blocks every time
  const tiles = tones && tilesOf(tones);
  // the clock below runs faster or slower, the steps keep their pace for the eye
  const fps = Math.max(8, FPS / speed);
  const steps = (age) => Math.max(0, Math.floor(age * fps + 1e-6) / fps);
  const cards = pictures.map((img, i) => makeCard(print(img, i % 2 ? (tones ? brightest(tones[i]) : [accent]) : null), i, seed));
  const spreadAt = LEAD + cards.length * BEAT;
  const end = spreadAt + SPREAD + SETTLE;

  const canvas = sheet(1, 1);
  canvas.className = "detail-page__mosaic";
  const c = canvas.getContext("2d", { alpha: false });
  let W, H, ratio, full, fullPixels, area, cells, size, rest;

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
    const cols = Math.ceil(W / size);
    const rows = Math.ceil(H / size);
    const rnd = random(seed); // the same blocks again when the window changes
    area = [0, 0, cols, rows];
    cells = cutUp(rnd, cols, rows, 2.4, 5).map((b) => {
      const far = Math.max(Math.abs((b.x + b.w / 2) / cols - 0.5), Math.abs((b.y + b.h / 2) / rows - 0.5)) * 2;
      return { ...b, at: SPREAD * 0.82 * clamp(far * 0.72 + rnd() * 0.28), flat: rnd() < (tiles ? 0.6 : 0.45), tile: Math.floor(rnd() * 6), shapes: shapesOf(rnd, b, 4.5) };
    });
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
  const look = (own, flat) => (own < flat ? "flat" : own < flat + 0.125 ? 2 : 0);

  // block of plain colour or a gradient
  const plain = (set, tile, x, y, w, h) => {
    if (w <= 0 || h <= 0) return;
    if (!tiles) {
      c.fillStyle = accent;
      return c.fillRect(x, y, w, h);
    }
    c.drawImage(tiles[set][tile], x, y, w, h);
  };
  const HOLD = 0.38; // s: colour, while the block changes its shape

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
    const put = (b) => {
      const own = step - b.at;
      if (own < 0 || own > (b.until ?? 99) - b.at) return;
      const { x, y, w, h } = shapeAt(b, age - b.at, [-1, -1, COLS + 1, ROWS + 1]);
      // whole device pixels, otherwise hairlines show between the blocks
      const [x0, y0] = [Math.round(left + x * bw), Math.round(top + y * bh)];
      const [x1, y1] = [Math.round(left + (x + w) * bw), Math.round(top + (y + h) * bh)];
      if (x1 <= x0 || y1 <= y0) return;
      const as = look(own, b.flat ? HOLD : 0);
      if (b === card.edge || as === "flat") {
        plain(card.index, b.tile, x0, y0, x1 - x0, y1 - y0);
        return;
      }
      if (as) {
        c.imageSmoothingEnabled = false;
        c.drawImage(card.pixels[as], (x + 1) * as, (y + 1) * as, w * as, h * as, x0, y0, x1 - x0, y1 - y0);
        c.imageSmoothingEnabled = true;
      } else c.drawImage(...from(card.art, { x, y, w, h }), x0, y0, x1 - x0, y1 - y0);
    };
    put(card.edge);
    card.blocks.forEach((b) => put(b));
    card.spill.forEach((b) => put(b));
  };

  const drawFull = (t) => {
    const age = t - spreadAt;
    if (age < 0) return;
    const step = steps(age);
    const zoom = mix(1.14, 1, out(age / (SPREAD + SETTLE)));
    const unit = size * ratio;
    const [fx, fy] = [canvas.width * 0.48, canvas.height * 0.35];
    const sharp = (x0, y0, w, h) => w > 0 && h > 0 && c.drawImage(full, fx + (x0 - fx) / zoom, fy + (y0 - fy) / zoom, w / zoom, h / zoom, x0, y0, w, h);
    cells.forEach((b) => {
      const own = step - b.at;
      if (own < 0) return;
      const now = shapeAt(b, age - b.at, area);
      const [x0, y0] = [Math.round(now.x * unit), Math.round(now.y * unit)];
      const w = Math.min(canvas.width, Math.round((now.x + now.w) * unit)) - x0;
      const h = Math.min(canvas.height, Math.round((now.y + now.h) * unit)) - y0;
      if (w <= 0 || h <= 0) return;
      const as = look(own, b.flat ? HOLD : 0);
      if (as === "flat") {
        plain(cards.length, b.tile, x0, y0, w, h);
      } else if (as) {
        c.imageSmoothingEnabled = false;
        c.drawImage(fullPixels[as], now.x * as, now.y * as, as * (w / unit), as * (h / unit), x0, y0, w, h);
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
        if (i > current || i < current - 3) return; // two stand, the others lie under the new ones until those are complete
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
