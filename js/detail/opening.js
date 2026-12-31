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

const makeCard = (picture, index) => {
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
  const tiles = tones && tilesOf(tones);
  // the clock below runs faster or slower, the steps keep their pace for the eye
  const fps = Math.max(8, FPS / speed);
  const steps = (age) => Math.max(0, Math.floor(age * fps + 1e-6) / fps);
  const cards = pictures.map((img, i) => makeCard(print(img, i % 2 ? (tones ? brightest(tones[i]) : [accent]) : null), i));
  const spreadAt = LEAD + cards.length * BEAT;
  const end = spreadAt + SPREAD + SETTLE;

  const canvas = sheet(1, 1);
  canvas.className = "detail-page__mosaic";
  const c = canvas.getContext("2d", { alpha: false });
  let W, H, ratio, full, fullPixels, cells, size, rest;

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
    const rnd = random(5);
    const noise = Array.from({ length: (cols + 2) * (rows + 2) }, rnd);
    cells = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const far = Math.max(Math.abs((x + 0.5) / cols - 0.5), Math.abs((y + 0.5) / rows - 0.5)) * 2;
        const lump = noise[(y >> 1) * cols + (x >> 1)]; // neighbours come together
        cells.push({ x, y, at: SPREAD * 0.86 * clamp(far * 0.72 + lump * 0.28), flat: tiles ? (lump * 7) % 1 < 0.6 : rnd() < 0.45, lump });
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
  const look = (own, flat) => (own < flat ? "flat" : own < flat + 0.125 ? 2 : 0);

  // block of plain colour or a gradient; part = [column, row] of a gradient that spreads over 2 × 2 blocks
  const plain = (set, tile, x, y, w, h, part) => {
    if (w <= 0 || h <= 0) return;
    if (!tiles) {
      c.fillStyle = accent;
      return c.fillRect(x, y, w, h);
    }
    const from = tiles[set][tile % 6];
    if (part) c.drawImage(from, part[0] * 48, part[1] * 32, 48, 32, x, y, w, h);
    else c.drawImage(from, x, y, w, h);
  };
  // gradients stay a little longer, otherwise the eye only sees a flash
  const HOLD = tiles ? 2 : 1;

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
      // whole device pixels, otherwise hairlines show between the blocks
      const [x0, y0] = [Math.round(left + b.x * bw), Math.round(top + b.y * bh)];
      const [x1, y1] = [Math.round(left + (b.x + b.w) * bw), Math.round(top + (b.y + b.h) * bh)];
      const as = look(own, b.flat ? 0.085 * HOLD : 0);
      if (b === card.edge || as === "flat") {
        plain(card.index, Math.abs(Math.round(b.x * 5 + b.y * 3)), x0, y0, x1 - x0, y1 - y0);
        return;
      }
      if (as) {
        c.imageSmoothingEnabled = false;
        c.drawImage(card.pixels[as], (Math.max(-1, b.x) + 1) * as, (Math.max(-1, b.y) + 1) * as, as, as, x0, y0, x1 - x0, y1 - y0);
        c.imageSmoothingEnabled = true;
      } else c.drawImage(...from(card.art, b), x0, y0, x1 - x0, y1 - y0);
    };
    put(card.edge);
    card.blocks.forEach((b) => put(b));
    card.spill.forEach((b) => put(b));
    // flat block that runs ahead of the walk
    const next = card.blocks[Math.floor((step / BUILD) * card.blocks.length) + 2];
    if (next) {
      plain(card.index, next.x + next.y, Math.round(left + (next.x - (card.side < 0 ? 0.6 : 0)) * bw), Math.round(top + next.y * bh), Math.round(bw * 1.6), Math.round(bh));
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
    cells.forEach((b) => {
      const own = step - b.at;
      if (own < 0) return;
      const [x0, y0] = [Math.round(b.x * unit), Math.round(b.y * unit)];
      const w = Math.min(canvas.width, Math.round((b.x + 1) * unit)) - x0;
      const h = Math.min(canvas.height, Math.round((b.y + 1) * unit)) - y0;
      const as = look(own, b.flat ? 0.125 * HOLD : 0);
      if (as === "flat") {
        plain(cards.length, Math.floor(b.lump * 60), x0, y0, w, h, [b.x & 1, b.y & 1]);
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
