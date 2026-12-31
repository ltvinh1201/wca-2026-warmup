/**
 * opening-editor.js — Panel to choose the pictures and the colour of the mosaic opening: detail.html?intro=edit.
 * Loaded by js/detail/detail.js only with that address. Nothing is sent anywhere: the choice stays in this browser until it is
 * saved as a file ("Tải cấu hình"), which scripts/apply-opening.js puts into the page.
 */

const [W, H] = [720, 810];
const KEY = "wca-opening-2";
const OLD_KEY = "wca-opening"; // first version: saved a text that nobody had asked for
const MIN = 2;
const MAX = 10;

const CSS = `
.opening-editor { position: fixed; top: 16px; right: 16px; z-index: 9000; width: 320px; max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px);
  display: flex; flex-direction: column; background: #fff; color: #191919; font: 14px/1.4 system-ui, sans-serif; box-shadow: 0 8px 40px rgba(0,0,0,.35); transition: opacity .25s; }
.opening-editor.is-away { opacity: 0; visibility: hidden; pointer-events: none; }
.opening-editor [hidden] { display: none !important; }
.opening-editor * { box-sizing: border-box; }
.opening-editor button { font: inherit; color: inherit; cursor: pointer; border: 0; background: #eee; padding: 10px 12px; }
.opening-editor button:hover { background: #e2e2e2; }
.opening-editor button:disabled { opacity: .35; cursor: default; }
.opening-editor :focus-visible { outline: 2px solid #191919; outline-offset: 2px; }
.opening-editor header { display: flex; justify-content: space-between; align-items: center; padding: 6px 6px 6px 16px; border-bottom: 1px solid #e4e4e4; font-weight: 600; }
.opening-editor header button { background: none; font-weight: 400; }
.opening-editor__body { overflow-y: auto; overscroll-behavior: contain; padding: 0 16px 16px; }
.opening-editor.is-small .opening-editor__body, .opening-editor.is-small footer { display: none; }
.opening-editor h3 { margin: 16px 0 8px; font-size: 14px; font-weight: 600; }
.opening-editor p { margin: 8px 0 0; color: #666; font-size: 13px; }
.opening-editor__colors { display: flex; flex-wrap: wrap; gap: 8px; }
.opening-editor__colors button, .opening-editor__colors label { height: 40px; }
.opening-editor__auto { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; }
.opening-editor__auto i { width: 20px; height: 20px; background: #ccc; }
.opening-editor__swatch { width: 40px; padding: 0 !important; background: var(--c) !important; }
.opening-editor__own { display: flex; align-items: center; gap: 8px; padding: 0 12px; background: #eee; cursor: pointer; }
.opening-editor__own input { width: 24px; height: 24px; padding: 0; border: 0; background: none; cursor: pointer; }
.opening-editor .is-chosen { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #191919; }
.opening-editor__grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.opening-editor__item { position: relative; padding: 0 !important; aspect-ratio: 8 / 9; overflow: hidden; }
.opening-editor__item canvas, .opening-editor__item img { display: block; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
.opening-editor__item span { position: absolute; left: 0; top: 0; padding: 1px 6px; background: #191919; color: #fff; font-size: 12px; }
.opening-editor__tools { display: grid; grid-template-columns: 112px 1fr; gap: 12px; margin-top: 12px; }
.opening-editor__tools canvas { width: 112px; height: 126px; cursor: grab; touch-action: none; }
.opening-editor__tools div { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-content: start; }
.opening-editor__tools label, .opening-editor__tools .is-wide { grid-column: 1 / -1; }
.opening-editor__tools button { padding: 10px 4px; white-space: nowrap; }
.opening-editor__tools input { width: 100%; accent-color: #191919; }
.opening-editor__final { display: block; width: 100%; height: auto; margin-top: 8px; cursor: crosshair; }
.opening-editor__final.is-fixed { cursor: default; }
.opening-editor__grid--final { margin-top: 8px; }
.opening-editor__kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.opening-editor__pace { display: block; width: 100%; height: 24px; margin: 0; accent-color: #191919; }
.opening-editor__text { width: 100%; height: 40px; padding: 0 12px; border: 1px solid #aaa; border-radius: 0; background: #fff; color: inherit; font: inherit; font-size: 16px; }
.opening-editor__add { width: 100%; margin-top: 12px; }
.opening-editor footer { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 12px 16px; border-top: 1px solid #e4e4e4; }
.opening-editor .is-main { background: #191919; color: #fff; }
.opening-editor .is-main:hover { background: #333; }
.opening-editor .is-reset { grid-column: 1 / -1; padding: 4px; background: none; color: #666; font-size: 13px; }
@media (max-width: 767px) {
  .opening-editor { inset: auto 0 0; width: auto; max-height: 72vh; max-height: 72dvh; }
}`;

const STYLES = { mosaic: "Ghép khối", pixel: "Vỡ pixel", bands: "Dải ngang", slices: "Lát dọc", weave: "Ngang và dọc" };
const STRIPS = ["bands", "slices", "weave"];

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

const load = async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
};

const clamp = (v) => Math.min(1, Math.max(0, v));

// part of the picture that is shown: x, y = 0…1 (left/top … right/bottom), zoom from 1
const paint = (item, canvas) => {
  const { img, x, y, zoom } = item;
  const scale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight) * zoom;
  const [w, h] = [img.naturalWidth * scale, img.naturalHeight * scale];
  const c = canvas.getContext("2d");
  c.imageSmoothingQuality = "high";
  c.drawImage(img, (canvas.width - w) * x, (canvas.height - h) * y, w, h);
  return { w: w - canvas.width, h: h - canvas.height };
};

const encode = (canvas) => {
  const webp = canvas.toDataURL("image/webp", 0.8);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85); // Safari cannot write webp
};

export default async ({ bg, photo, setPhoto, replay, colorsOf, lengthOf, speedOf, unevenOf }) => {
  const defaults = { color: bg.dataset.openingColor || "auto", text: bg.dataset.openingText || "", speed: speedOf(bg.dataset.openingSpeed), uneven: unevenOf(bg.dataset.openingUneven), style: bg.dataset.openingStyle || "mosaic", images: (bg.dataset.opening || "").split(/\s+/).filter(Boolean) };
  const read = () => {
    try {
      const old = JSON.parse(localStorage.getItem(OLD_KEY));
      const saved = JSON.parse(localStorage.getItem(KEY)) || (old && { ...old, text: "" });
      return saved?.images?.length >= MIN ? saved : null;
    } catch {
      return null;
    }
  };

  let color;
  let text;
  let speed;
  let uneven; // thickness of the strips, 0 = all the same
  let final; // photo at the end = first photo of the page: null = the one in the page, or { desk, mob, w, h, x, y }, x/y = place of the face
  let style;
  let items;
  let chosen = -1;
  let found = [];
  const toItem = async (src) => ({ img: await load(src), src, x: 0.5, y: 0.5, zoom: 1 });
  const take = async (config) => {
    color = config.color;
    text = config.text ?? defaults.text;
    speed = speedOf(config.speed ?? defaults.speed);
    uneven = unevenOf(config.uneven ?? defaults.uneven);
    final = config.final || null;
    style = STYLES[config.style] ? config.style : defaults.style;
    items = (await Promise.all(config.images.map((src) => toItem(src).catch(() => null)))).filter(Boolean);
  };
  await take(read() || defaults);

  // an untouched picture that already has the right size stays the file it is, everything else is cut out
  const output = (item) => {
    const same = item.zoom === 1 && item.x === 0.5 && item.y === 0.5 && item.img.naturalWidth === W && item.img.naturalHeight === H;
    if (same && item.src) return item.src;
    if (item.cut) return item.cut;
    const canvas = make("canvas", { width: W, height: H });
    paint(item, canvas);
    return (item.cut = encode(canvas));
  };
  const config = () => ({ color, text, speed, style, uneven, final, images: items.map(output) });
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(config()));
    } catch {} // full or not allowed: the choice then only lasts until the page is closed
  };

  // ── panel ──
  document.head.append(make("style", { textContent: CSS }));
  const auto = make("button", { type: "button", className: "opening-editor__auto" }, make("i"), "Ngẫu nhiên, lấy từ ảnh");
  const own = make("input", { type: "color", value: "#bbd085" });
  const ownLabel = make("label", { className: "opening-editor__own" }, own, "Màu khác");
  const colors = make("div", { className: "opening-editor__colors" });
  const kinds = make("div", { className: "opening-editor__kinds" });
  const unevenBar = make("input", { type: "range", min: 0, max: 1, step: 0.05, className: "opening-editor__pace", ariaLabel: "Độ chênh kích thước dải" });
  const unevenNote = make("p");
  const unevenBox = make("div", {}, make("h3", { textContent: "Độ chênh kích thước dải" }), unevenBar, unevenNote);
  const drawUneven = () => {
    unevenBar.value = uneven;
    unevenNote.textContent = uneven ? `Dải to nhỏ khác nhau ${Math.round(uneven * 100)}%. Kéo về 0 là đều nhau.` : "Các dải đều nhau. Kéo sang phải để to nhỏ khác nhau.";
  };
  unevenBar.oninput = () => {
    uneven = unevenOf(unevenBar.value);
    drawUneven();
  };
  unevenBar.onchange = save;
  const drawKinds = () => {
    unevenBox.hidden = !STRIPS.includes(style);
    drawUneven();
    kinds.replaceChildren(
      ...Object.entries(STYLES).map(([key, name]) => {
        const el = make("button", { type: "button", textContent: name, onclick: () => ((style = key), drawKinds(), save()) });
        el.setAttribute("aria-pressed", key === style);
        el.classList.toggle("is-chosen", key === style);
        return el;
      })
    );
  };
  const pace = make("input", { type: "range", min: 0.5, max: 2, step: 0.1, className: "opening-editor__pace", ariaLabel: "Tốc độ" });
  const paceNote = make("p");
  const number = (n) => n.toLocaleString("vi", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const drawPace = () => {
    pace.value = speed;
    paceNote.textContent = `Nhanh gấp ${number(speed)} lần, intro dài khoảng ${number(lengthOf(items.length, speed))} giây.`;
  };
  pace.oninput = () => {
    speed = speedOf(pace.value);
    drawPace();
  };
  pace.onchange = save;
  const words = make("input", { type: "text", className: "opening-editor__text", maxLength: 40, placeholder: "Không có chữ", ariaLabel: "Chữ trong intro" });
  words.oninput = () => {
    text = words.value.replace(/["<>&]/g, "");
    save();
  };
  const grid = make("div", { className: "opening-editor__grid" });
  const tools = make("div", { className: "opening-editor__tools", hidden: true });
  const file = make("input", { type: "file", accept: "image/*", multiple: true, hidden: true });
  const add = make("button", { type: "button", className: "opening-editor__add", textContent: "Thêm ảnh từ máy", onclick: () => file.click() });
  // ── photo at the end ──
  const page = { desk: photo.getAttribute("src"), mob: photo.parentElement.querySelector("source").getAttribute("srcset"), style: bg.getAttribute("style") };
  // css shows the photo a little larger than the screen (scss: __photo), --focus counts from the screen
  const styleOf = ({ x, y }) => {
    const percent = (v) => `${(v * 100).toFixed(1)}%`;
    return `--focus-x: ${percent(x * 1.0495 - 0.0333)}; --focus-y: ${percent(y * 1.1932 - 0.0693)}; --photo-x: ${percent(x)}; --photo-y: ${percent(y)}`;
  };
  const applyFinal = () => setPhoto(final ? { desk: final.desk, mob: final.mob, style: styleOf(final) } : page);
  const shrinkTo = (img, side) => {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = make("canvas", { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
    const c = canvas.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  const finalView = make("canvas", { className: "opening-editor__final" });
  const finalNote = make("p", { role: "status" });
  const finalFile = make("input", { type: "file", accept: "image/*", hidden: true });
  const finalAdd = make("button", { type: "button", className: "opening-editor__add", textContent: "Chọn ảnh cuối từ máy", onclick: () => finalFile.click() });
  const finalBack = make("button", { type: "button", className: "opening-editor__add", textContent: "Dùng lại ảnh gốc của trang" });
  const finalGrid = make("div", { className: "opening-editor__grid opening-editor__grid--final" });
  let finalImg = null;
  const drawFinal = () => {
    const img = finalImg || photo;
    if (!img.naturalWidth) return;
    finalView.width = 576;
    finalView.height = Math.round((576 * img.naturalHeight) / img.naturalWidth);
    const c = finalView.getContext("2d");
    c.drawImage(img, 0, 0, finalView.width, finalView.height);
    finalBack.hidden = !final;
    finalView.classList.toggle("is-fixed", !final);
    if (!final) return void (finalNote.textContent = "Đang dùng ảnh gốc của trang.");
    const [x, y] = [final.x * finalView.width, final.y * finalView.height];
    [["#000", 10], ["#fff", 5]].forEach(([line, width]) => {
      c.strokeStyle = line;
      c.lineWidth = width;
      c.beginPath();
      c.arc(x, y, 34, 0, Math.PI * 2);
      c.stroke();
    });
    finalNote.textContent = `Bấm vào khuôn mặt trong ảnh để canh khung.${final.w < 1800 ? " Ảnh hơi nhỏ, lên màn hình lớn có thể mờ. Nên dùng ảnh ngang từ 2400 px." : ""}`;
  };
  const changeFinal = async () => {
    await applyFinal();
    drawFinal();
    found = colorsOf([...items.map((item) => item.img), photo]);
    drawColors();
    save();
  };
  const setFinal = async (src, name) => {
    let img;
    try {
      img = await load(src);
    } catch {
      return void (finalNote.textContent = `Không đọc được ${name}. Dùng ảnh JPG, PNG hoặc WebP.`);
    }
    const big = shrinkTo(img, 2400);
    final = { desk: encode(big), mob: encode(shrinkTo(img, 1650)), w: big.width, h: big.height, x: 0.5, y: 0.35 };
    finalImg = img;
    await changeFinal();
  };
  finalFile.onchange = () => {
    const [f] = finalFile.files;
    if (f) setFinal(URL.createObjectURL(f), f.name);
    finalFile.value = "";
  };
  finalBack.onclick = () => {
    final = finalImg = null;
    changeFinal();
  };
  finalView.onclick = (e) => {
    if (!final) return;
    const box = finalView.getBoundingClientRect();
    final = { ...final, x: +clamp((e.clientX - box.left) / box.width).toFixed(3), y: +clamp((e.clientY - box.top) / box.height).toFixed(3) };
    changeFinal();
  };
  if (final) {
    finalImg = await load(final.desk).catch(() => (final = null));
    if (final) await applyFinal();
  }

  const library = make("div", { className: "opening-editor__grid" });
  const note = make("p", { role: "status" });
  const fold = make("button", { type: "button", textContent: "Thu gọn" });
  const view = make("button", { type: "button", className: "is-main", textContent: "Xem intro" });
  const download = make("button", { type: "button", textContent: "Tải cấu hình" });
  const reset = make("button", { type: "button", className: "is-reset", textContent: "Về mặc định" });
  const panel = make(
    "aside",
    { className: "opening-editor is-away", ariaLabel: "Chỉnh intro" },
    make("header", {}, "Chỉnh intro", fold),
    make(
      "div",
      { className: "opening-editor__body" },
      make("h3", { textContent: "Kiểu chuyển động" }),
      kinds,
      unevenBox,
      make("h3", { textContent: "Tốc độ" }),
      pace,
      paceNote,
      make("h3", { textContent: "Màu khối" }),
      colors,
      make("h3", { textContent: "Ảnh trong intro" }),
      grid,
      tools,
      note,
      add,
      file,
      make("h3", { textContent: "Ảnh có sẵn trong bài" }),
      library,
      make("h3", { textContent: "Ảnh cuối cùng" }),
      make("p", { textContent: "Intro kết thúc bằng ảnh này. Nó cũng là ảnh đầu trang." }),
      finalView,
      finalNote,
      finalAdd,
      finalFile,
      finalBack,
      make("p", { textContent: "Hoặc lấy một ảnh có sẵn trong bài:" }),
      finalGrid,
      make("h3", { textContent: "Chữ trên ảnh số 2 (không bắt buộc)" }),
      words,
      make("p", { textContent: "Để trống là không có chữ. Gõ dấu / để xuống dòng." })
    ),
    make("footer", {}, view, download, reset)
  );
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    panel.querySelector(".opening-editor__body").prepend(make("p", { textContent: "Máy này đang tắt hiệu ứng chuyển động, nên trang bình thường sẽ không chạy intro. Ở đây vẫn xem được." }));
  }
  panel.setAttribute("data-lenis-prevent", "");
  document.body.append(panel);

  const drawColors = () => {
    const swatches = found.map((c) => {
      const el = make("button", { type: "button", className: "opening-editor__swatch", title: c, ariaLabel: `Màu ${c}`, onclick: () => setColor(c) });
      el.style.setProperty("--c", c);
      el.classList.toggle("is-chosen", c === color);
      return el;
    });
    auto.classList.toggle("is-chosen", color === "auto");
    ownLabel.classList.toggle("is-chosen", color !== "auto" && !found.includes(color));
    if (color !== "auto") own.value = color;
    colors.replaceChildren(auto, ...swatches, ownLabel);
  };
  const setColor = (value) => {
    color = value;
    drawColors();
    save();
  };
  auto.onclick = () => setColor("auto");
  own.oninput = () => {
    color = own.value;
    colors.querySelectorAll(".is-chosen").forEach((el) => el.classList.remove("is-chosen"));
    ownLabel.classList.add("is-chosen");
  };
  own.onchange = () => setColor(own.value);

  const changed = () => {
    found = colorsOf([...items.map((item) => item.img), photo]);
    drawColors();
    drawItems();
    drawPace();
    save();
  };
  const move = (step) => {
    const [item] = items.splice(chosen, 1);
    items.splice((chosen += step), 0, item);
    changed();
  };
  const drawTools = () => {
    const item = items[chosen];
    tools.hidden = !item;
    if (!item) return tools.replaceChildren();
    const canvas = make("canvas", { width: 224, height: 252 });
    const zoom = make("input", { type: "range", min: 1, max: 3, step: 0.02, value: item.zoom, ariaLabel: "Phóng to" });
    const small = () => grid.children[chosen].querySelector("canvas");
    let spare;
    const repaint = () => {
      item.cut = null;
      spare = paint(item, canvas);
      paint(item, small());
    };
    spare = paint(item, canvas);
    canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
    canvas.onpointermove = (e) => {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      if (spare.w > 0.5) item.x = clamp(item.x - (e.movementX * 2) / spare.w);
      if (spare.h > 0.5) item.y = clamp(item.y - (e.movementY * 2) / spare.h);
      repaint();
    };
    canvas.onpointerup = save;
    zoom.oninput = () => {
      item.zoom = +zoom.value;
      repaint();
    };
    zoom.onchange = save;
    const button = (text, disabled, onclick, className = "") => make("button", { type: "button", textContent: text, disabled, onclick, className });
    tools.replaceChildren(
      canvas,
      make(
        "div",
        {},
        make("label", {}, "Phóng to", zoom),
        button("← Trước", chosen === 0, () => move(-1)),
        button("Sau →", chosen === items.length - 1, () => move(1)),
        button("Bỏ ảnh này", items.length <= MIN, () => {
          items.splice(chosen, 1);
          chosen = -1;
          changed();
        }, "is-wide")
      )
    );
  };
  const drawItems = () => {
    grid.replaceChildren(
      ...items.map((item, i) => {
        const canvas = make("canvas", { width: 144, height: 162 });
        paint(item, canvas);
        const el = make("button", { type: "button", className: "opening-editor__item", ariaLabel: `Ảnh ${i + 1}`, onclick: () => ((chosen = chosen === i ? -1 : i), drawItems()) }, canvas, make("span", { textContent: i + 1 }));
        el.classList.toggle("is-chosen", i === chosen);
        return el;
      })
    );
    drawTools();
    const full = items.length >= MAX;
    add.disabled = full;
    note.textContent = full ? `Tối đa ${MAX} ảnh. Bỏ bớt một ảnh để thêm ảnh khác.` : chosen < 0 ? "Bấm vào ảnh để đổi thứ tự, canh khung hoặc bỏ." : "Kéo ảnh lớn để canh khung, mặt nên nằm giữa.";
  };
  const append = async (sources) => {
    const failed = [];
    for (const { src, name } of sources) {
      if (items.length >= MAX) break;
      try {
        items.push({ ...(await toItem(src)), y: 0.3 });
      } catch {
        failed.push(name);
      }
    }
    chosen = items.length - 1;
    changed();
    if (failed.length) note.textContent = `Không đọc được: ${failed.join(", ")}. Dùng ảnh JPG, PNG hoặc WebP.`;
  };
  file.onchange = () => {
    append([...file.files].map((f) => ({ src: URL.createObjectURL(f), name: f.name })));
    file.value = "";
  };

  const pictures = new Set([...document.querySelectorAll(".detail-article img")].map((img) => img.currentSrc || img.src).filter((src) => src && !/\.svg(\?|$)|^data:image\/svg/.test(src)));
  finalGrid.append(
    ...[...pictures].map((src, i) => make("button", { type: "button", className: "opening-editor__item", ariaLabel: `Dùng ảnh trong bài ${i + 1} làm ảnh cuối`, onclick: () => setFinal(src, `ảnh ${i + 1}`) }, make("img", { src, alt: "" })))
  );
  library.append(
    ...[...pictures].map((src, i) => make("button", { type: "button", className: "opening-editor__item", ariaLabel: `Thêm ảnh trong bài ${i + 1}`, onclick: () => append([{ src, name: `ảnh ${i + 1}` }]) }, make("img", { src, alt: "" })))
  );

  fold.onclick = () => (fold.textContent = panel.classList.toggle("is-small") ? "Mở ra" : "Thu gọn");
  const onColor = (c) => c && (auto.querySelector("i").style.background = c);
  // the panel is out of the way while the opening plays
  view.onclick = async () => {
    if (panel.classList.contains("is-away")) return;
    panel.classList.add("is-away");
    await replay({ urls: items.map(output), color, text, speed, style, uneven, onColor }).catch((e) => console.warn(e));
    panel.classList.remove("is-away");
  };
  download.onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(config())], { type: "application/json" }));
    make("a", { href: url, download: "intro-config.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  reset.onclick = async () => {
    await take(defaults);
    finalImg = null;
    await applyFinal();
    drawFinal();
    chosen = -1;
    words.value = text;
    drawKinds();
    changed();
  };

  words.value = text;
  drawKinds();
  drawPace();
  await photo.decode().catch(() => {});
  found = colorsOf([...items.map((item) => item.img), photo]);
  drawColors();
  drawItems();
  drawFinal();
  return { urls: items.map(output), color, text, speed, style, uneven, onColor, onReady: () => panel.classList.remove("is-away") };
};
