/**
 * app.js — Editing tool for the nominee pages. Runs as a Claude artifact: shared database (db), pictures (assets), who is here (room).
 *   nominees/<id>                     name, category, colour, status, person in charge, progress
 *   nominees/<id>/sections/<section>  { kind, order, data, by, at } – one document per section, so people never overwrite one another
 *   nominees/<id>/versions/<time>     whole pages kept by hand or when the status moves on
 *   settings/fonts                    the two brand fonts for the preview
 */
import { KINDS, CATEGORIES, STATUS, FIXED_TOP, FIXED_END, DEFAULTS, FRAME, PARTS, missingOf, remarksOf, progressOf, assemble, takeApart, slugOf, hasFile, filled } from "./schema.js";
import { zip } from "./zip.js";

const $ = (selector, root = document) => root.querySelector(selector);
const app = $("#app");
const local = window.wcaLocal; // set only in the GitHub Pages version (local.js)
const FILES = local?.files || "/_blob/";
const blob = (id) => FILES + id;
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** h("div.class", { props }, ...children): texts are always text, never markup */
const h = (tag, props, ...children) => {
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(" ");
  if (props && (props.nodeType || typeof props !== "object" || Array.isArray(props))) children.unshift(props), (props = null);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "style") el.style.cssText = value;
    else if (key in el && !["list", "for"].includes(key) && typeof value !== "string") el[key] = value;
    else if (["value", "textContent"].includes(key)) el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat(3).filter((child) => child != null && child !== false));
  return el;
};
const ICONS = { up: "M8 13V3M4 7l4-4 4 4", down: "M8 3v10M4 9l4 4 4-4", bin: "M2.5 4.5h11M6 4V2.5h4V4M4 4.5l.7 9h6.6l.7-9", copy: "M5.5 5.5h8v8h-8zM10.500 5.500v-3h-8v8h3", close: "M3.500 3.500l9 9M12.500 3.500l-9 9" };
const icon = (name, title, onclick, disabled) => {
  const button = h("button.icon", { type: "button", title, "aria-label": title, onclick, disabled });
  button.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
  return button;
};
const ago = (time) => {
  if (!time) return "";
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return "vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} giờ trước`;
  return new Date(time).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
};
let toastTimer = 0;
const toast = (text, action, onclick) => {
  const el = $("#toast");
  el.replaceChildren(h("span", text), action ? h("button", { type: "button", onclick: () => { el.classList.remove("is-on"); onclick(); } }, action) : "");
  el.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-on"), action ? 9000 : 3500);
};
const dialog = (title, ...content) => {
  const before = document.activeElement;
  const close = () => { $("#layer").replaceChildren(); before?.focus?.(); };
  const box = h("div.box", { role: "dialog", "aria-modal": "true", "aria-label": title, tabIndex: -1 }, h("h2", title), ...content);
  const veil = h("div.veil", { onpointerdown: (e) => e.target === veil && close(), onkeydown: (e) => e.key === "Escape" && close() }, box);
  $("#layer").replaceChildren(veil);
  (box.querySelector("input, textarea, select, [contenteditable]") || box).focus();
  return { close, box };
};
const ask = (title, text, yes, onyes) => {
  const { close } = dialog(title, h("p", text), h("div.box__end", h("button.btn", { type: "button", onclick: () => close() }, "Để sau"), h("button.btn.btn--main", { type: "button", onclick: () => { close(); onyes(); } }, yes)));
};

// nothing is redrawn between pressing and letting go: the click or the drag would lose its target
let pressed = false;
const afterPress = new Set();
addEventListener("pointerdown", () => (pressed = true), true);
["pointerup", "pointercancel", "dragend"].forEach((type) => addEventListener(type, () => setTimeout(() => { pressed = false; const jobs = [...afterPress]; afterPress.clear(); jobs.forEach((job) => job()); }, 0), true));
const held = (job) => pressed && !!afterPress.add(job);

// ── state ──
let db, assets, user, room, downloads;
let me = { id: null, name: "" };
let canWrite = true;
let nominees = new Map(); // id → data
let loaded = false;
let fonts = {};
const filter = { text: "", category: "", status: "" };
let open = null; // { id, sections: Map, loaded, stop, section, device, mine: time I came to the section, force }
let profiles = {};
const pending = new Map(); // path → { patch, timer, running, make }

// ── saving ── one write at a time per document; only the fields that changed, so two people in one section do not undo each other
const savedNote = () => {
  const el = $("#saved");
  if (el.classList.contains("bad") && pending.size) return;
  el.classList.remove("bad");
  el.textContent = pending.size ? "Đang lưu…" : open ? "Đã lưu" : "";
};
const save = (path, patch, make, wait = 600) => {
  const job = pending.get(path) || { patch: {} };
  Object.assign(job.patch, patch);
  if (make) job.make = make;
  pending.set(path, job);
  savedNote();
  clearTimeout(job.timer);
  job.timer = setTimeout(() => write(path), wait);
};
const write = async (path) => {
  const job = pending.get(path);
  if (!job || job.running) return;
  clearTimeout(job.timer);
  const patch = job.patch;
  job.patch = {};
  job.sent = patch;
  job.running = true;
  const isSection = path.split("/").length === 4;
  const stamp = { by: me.id, at: Date.now() };
  const body = clone(isSection ? { data: patch, ...stamp } : { ...patch, ...stamp });
  try {
    if (job.make) {
      const base = job.make();
      job.make = null;
      if (base) await db.doc(path).set(clone(isSection ? { ...base, ...stamp, data: { ...base.data, ...patch } } : { ...base, ...body }));
      else await db.doc(path).update(body);
    } else await db.doc(path).update(body);
    job.tries = 0;
  } catch (error) {
    job.patch = { ...patch, ...job.patch };
    job.tries = (job.tries || 0) + 1;
    const el = $("#saved");
    el.classList.add("bad");
    el.textContent = error?.code === "invalid_argument" ? "Không lưu được: cần quyền sửa" : error?.code === "quota_exceeded" ? "Kho dữ liệu đã đầy" : "Mất kết nối, đang thử lại…";
    job.running = false;
    if (error?.code !== "invalid_argument" && error?.code !== "quota_exceeded") job.timer = setTimeout(() => write(path), Math.min(20000, 1500 * job.tries));
    return;
  }
  job.running = false;
  job.sent = null;
  if (Object.keys(job.patch).length) job.timer = setTimeout(() => write(path), 300);
  else pending.delete(path);
  $("#saved").classList.remove("bad");
  savedNote();
};
const flush = () => Promise.all([...pending.keys()].map(write));
addEventListener("visibilitychange", () => document.hidden && flush());
const overlay = (path, data) => {
  const job = pending.get(path);
  return job ? { ...data, ...job.sent, ...job.patch } : data;
};

const nomineeOf = (id) => overlay(`nominees/${id}`, nominees.get(id) || {});
const sectionPath = (id) => `nominees/${open.id}/sections/${id}`;
const sectionOf = (id) => {
  if (id === "info") return { id, kind: "info", data: nomineeOf(open.id) };
  const saved = open.sections.get(id);
  if (!saved && !KINDS[id]) return null;
  const kind = saved?.kind || id;
  return { id, kind, order: saved?.order || 0, by: saved?.by, at: saved?.at, data: overlay(sectionPath(id), saved?.data ?? clone(DEFAULTS[kind]) ?? {}) };
};
const allSections = () => {
  const ids = [...new Set(["cover", "intro", "video", "opening", ...open.sections.keys(), "press", "others"])];
  return ids.map(sectionOf).filter(Boolean);
};
const bodyOf = () => allSections().filter((one) => KINDS[one.kind].body).sort((a, b) => a.order - b.order);
const pageOf = () => assemble({ ...nomineeOf(open.id), id: open.id }, allSections());

const setField = (id, key, value) => {
  if (id === "info") save(`nominees/${open.id}`, { [key]: value });
  else {
    const { kind } = sectionOf(id);
    const mine = open; // still the right one when the page has moved on to another nominee
    save(sectionPath(id), { [key]: value }, mine.sections.has(id) ? null : () => (mine.sections.has(id) ? null : { kind, order: 0, data: clone(DEFAULTS[kind]) ?? {} }));
  }
  touched();
};
// progress and "last edited" live on the nominee, so the list needs only one query
let touchTimer = 0;
const touched = () => {
  drawNav();
  preview.later();
  clearTimeout(touchTimer);
  const { id } = open;
  touchTimer = setTimeout(() => {
    if (open?.id !== id) return;
    const now = nomineeOf(id);
    const patch = { progress: progressOf(now, allSections()) };
    if ((now.status || "todo") === "todo") patch.status = "doing";
    const cover = sectionOf("opening").data.portrait || sectionOf("cover").data.photo || null;
    patch.thumb = hasFile(cover) ? { asset: cover.asset ?? null, src: cover.src ?? null } : null;
    save(`nominees/${id}`, patch);
  }, 1200);
};
// ── people ──
const loadPeople = async (ids) => {
  if (!user) return;
  const wanted = [...new Set(ids.filter(Boolean))];
  if (wanted.length) Object.assign(profiles, await user.profiles(wanted));
};
const nameOf = (id) => profiles[id]?.name || "Ai đó";
const face = (id) => h("img.face", { src: profiles[id]?.avatarUrl || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'%3E%3Cpath fill='%23bbb' d='M0 0h1v1H0z'/%3E%3C/svg%3E", alt: nameOf(id), title: nameOf(id) });
const others = () => (room ? room.peers().filter((peer) => !peer.sameTab && peer.kind === "viewer" && peer.presence?.n) : []);
const inNominee = (id) => [...new Set(others().filter((peer) => peer.presence.n === id && !peer.isMe).map((peer) => peer.by))];
const inSection = (section) => others().filter((peer) => open && peer.presence.n === open.id && peer.presence.s === section);
/** who came to this section before me */
const holder = (section) => (open.force === section ? null : inSection(section).filter((peer) => peer.presence.t < open.mine).sort((a, b) => a.presence.t - b.presence.t)[0]);
const tellRoom = () => room?.presence(open ? { n: open.id, s: open.section, t: open.mine } : { n: null, s: null, t: null }).catch(() => {});

// ── list ──
const statusSelect = (id, value) => {
  const select = h("select.status", { "aria-label": "Trạng thái", disabled: !canWrite, "data-v": value, onclick: (e) => e.stopPropagation(), onchange: () => setStatus(id, select.value) }, Object.entries(STATUS).map(([key, label]) => h("option", { value: key, selected: key === value }, label)));
  return select;
};
const setStatus = async (id, status) => {
  save(`nominees/${id}`, { status }, null, 0);
  open ? drawTop() : drawList();
  if (status === "review" || status === "done") keepVersion(id, STATUS[status]).catch(() => {});
};
const pickPerson = (id) => {
  const list = h("div.pick");
  const show = async (text) => {
    const hits = (await user?.search(text)) || [];
    hits.forEach((hit) => (profiles[hit.id] = hit));
    list.replaceChildren(...hits.map((hit) => h("button", { type: "button", onclick: () => choose(hit.id) }, h("img.face", { src: hit.avatarUrl, alt: "" }), h("span", hit.name), hit.isMe ? h("span", "bạn") : "")), hits.length ? "" : h("p.hint", "Không tìm thấy. Người phụ trách cần có tài khoản Claude trong cùng tổ chức."));
  };
  const { close } = dialog("Người phụ trách", h("input", { type: "text", id: "person", placeholder: "Gõ tên", oninput: (e) => show(e.target.value) }), list, h("div.box__end", h("button.btn", { type: "button", onclick: () => choose(null) }, "Bỏ phân công")));
  const choose = (who) => { close(); save(`nominees/${id}`, { owner: who }, null, 0); open ? drawTop() : drawList(); };
  show("");
};
const personButton = (id, who) => h("button.who", { type: "button", disabled: !canWrite, title: "Người phụ trách", onclick: (e) => { e.stopPropagation(); pickPerson(id); } }, who ? [face(who), h("span", nameOf(who))] : h("span", { style: "color:var(--soft)" }, canWrite ? "Phân công" : ""));

let listTimer = 0;
const drawList = () => {
  if (open || held(drawList)) return;
  clearTimeout(listTimer);
  listTimer = setTimeout(async () => {
    const all = [...nominees.keys()].map((id) => ({ id, ...nomineeOf(id) })).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || String(a.name).localeCompare(b.name, "vi"));
    await loadPeople([...all.map((one) => one.owner), ...all.flatMap((one) => inNominee(one.id))]);
    if (open || held(drawList)) return;
    $("#crumb").textContent = "";
    $("#tools").replaceChildren(...(local ? [h("button.btn", { type: "button", onclick: openFile }, "Mở file"), h("button.btn", { type: "button", disabled: !all.length, onclick: () => saveFile(all.filter((one) => (one.status || "todo") !== "todo").map((one) => one.id)) }, "Lưu ra file")] : []), h("button.btn", { type: "button", onclick: fontDialog }, "Font"));
    const word = filter.text.trim().toLowerCase();
    const inScope = all.filter((one) => (!filter.category || one.category === filter.category) && (!word || `${one.name} ${one.desc || ""}`.toLowerCase().includes(word)));
    const shown = inScope.filter((one) => !filter.status || (one.status || "todo") === filter.status);
    const count = (status) => inScope.filter((one) => (one.status || "todo") === status).length;
    const done = all.filter((one) => one.status === "done").length;
    if (!$(".list", app)) {
      app.replaceChildren(h("div.list",
        h("div.list__head", h("div", h("h1", "Trang chi tiết đề cử"), h("p", { id: "sum" })), h("div.list__acts", { id: "acts" })),
        h("div.filters",
          h("input", { type: "search", id: "find", placeholder: "Tìm tên đề cử", "aria-label": "Tìm", value: filter.text, oninput: (e) => { filter.text = e.target.value; drawList(); } }),
          h("select", { id: "category", "aria-label": "Hạng mục", onchange: (e) => { filter.category = e.target.value; drawList(); } }, h("option", { value: "" }, "Tất cả hạng mục"), CATEGORIES.map((name) => h("option", { value: name, selected: name === filter.category }, name))),
          h("div", { id: "chips" })),
        h("div", { id: "rows" })));
    }
    $("#sum").textContent = all.length ? `${done}/${all.length} bài đã duyệt` : "";
    $("#acts").replaceChildren(h("button.btn", { type: "button", disabled: !canWrite, onclick: newNominee }, "Thêm đề cử"), h("button.btn.btn--main", { type: "button", disabled: !all.length, onclick: exportDialog }, "Xuất cho dev"));
    $("#chips").replaceChildren(...[["", "Tất cả", inScope.length], ...Object.entries(STATUS).map(([key, label]) => [key, label, count(key)])].map(([key, label, n]) => h("button.chip", { type: "button", "aria-pressed": String(filter.status === key), onclick: () => { filter.status = key; drawList(); } }, label, h("b", String(n)))));
    $("#rows").replaceChildren(
      shown.length ? h("div.row.row--head", h("span"), h("span", "Đề cử"), h("span", "Trạng thái"), h("span", "Phụ trách"), h("span", "Nội dung"), h("span", "Sửa lần cuối")) : "",
      ...shown.map((one) => {
        const here = inNominee(one.id);
        const pic = hasFile(one.thumb) ? h("img.row__pic", { src: one.thumb.asset ? blob(one.thumb.asset) : "site/" + one.thumb.src, alt: "", loading: "lazy" }) : h("span.row__pic");
        return h("div.row", { onclick: () => (location.hash = one.id) }, pic,
          h("div", h("button.row__name", { type: "button" }, one.name || "Chưa có tên", here.length ? h("span.faces", { style: "margin-left:14px;vertical-align:middle" }, here.map(face)) : ""), h("p.row__sub", one.category || "Chưa chọn hạng mục")),
          statusSelect(one.id, one.status || "todo"), personButton(one.id, one.owner),
          h("div.bar", { title: "Phần nội dung bắt buộc đã điền" }, h("i", { style: `--p:${one.progress || 0}%` }), `${one.progress || 0}%`),
          h("span.row__time", one.at ? ago(one.at) : ""));
      }),
      shown.length ? "" : h("div.empty", all.length ? h("p", "Không có đề cử nào khớp bộ lọc.") : [h("p", "Chưa có đề cử nào."), canWrite ? h("button.btn.btn--main", { type: "button", onclick: loadSeed }, "Nạp 21 đề cử và bài mẫu Hồ Quang Cua") : ""]));
  }, 30);
};
/** first opening only: the button shows while there is no nominee at all (site/seed.json, made by tool/seed.mjs) */
const loadSeed = async (event) => {
  const button = event.target;
  button.disabled = true;
  try {
    const list = await (await fetch("site/seed.json")).json();
    // sections first and the nominees last, so the list fills only with complete ones
    list.sort((a, b) => b.path.split("/").length - a.path.split("/").length);
    for (const [i, { path, data }] of list.entries()) {
      if (button.isConnected) button.textContent = `Đang nạp ${i + 1}/${list.length}`;
      await db.doc(path).set({ ...data, ...(data.at ? { at: Date.now() } : {}) });
    }
    toast("Đã nạp 21 đề cử");
  } catch (error) { button.disabled = false; button.textContent = "Thử lại"; lostSave(error); }
};
// ── GitHub Pages version ── work goes from one person to another as a .wca file
const saveFile = async (ids) => {
  if (!ids.length) return toast("Chưa có bài nào đang làm để lưu ra file");
  toast("Đang gom chữ, ảnh và video…");
  try {
    await flush();
    await local.saveFile(ids, ids.length === 1 ? ids[0] : `de-cu-${new Date().toISOString().slice(0, 10)}`);
    toast(`Đã lưu ${ids.length} bài ra file .wca`);
  } catch (error) { console.error(error); toast("Chưa lưu được ra file, bạn thử lại nhé"); }
};
const openFile = () => {
  const input = h("input", { type: "file", accept: ".wca" });
  input.onchange = async () => {
    let read;
    try { read = await local.readFile(input.files[0]); } catch { return toast("File này không phải file .wca của tool"); }
    const names = read.nominees.map((one) => { const here = nominees.get(one.id); return h("li", one.name || one.id, here && (here.at || 0) > (one.at || 0) ? h("b", " (bản đang có trên máy này mới hơn)") : ""); });
    ask("Đưa bài trong file vào tool?", h("div", h("ul", { style: "padding-left:18px;list-style:disc" }, names), h("p.hint", "Các bài trên sẽ thay bài cùng tên trên máy này. Bản hiện tại được giữ trong Bản lưu.")), "Đưa vào", async () => {
      try {
        for (const { id } of read.nominees) if (nominees.has(id)) await keepVersion(id, "Trước khi mở file");
        await local.putIn(read);
        toast(`Đã đưa ${read.nominees.length} bài vào tool`);
      } catch (error) { lostSave(error); }
    });
  };
  input.click();
};
const newNominee = () => {
  const name = h("input", { type: "text", id: "new-name", placeholder: "Bác sĩ quân y Trần Văn Bản" });
  const category = h("select", { id: "new-category" }, CATEGORIES.map((one) => h("option", { value: one, selected: one === filter.category }, one)));
  const { close } = dialog("Thêm đề cử", h("div.field", h("label", { for: "new-name" }, "Tên đầy đủ"), name), h("div.field", h("label", { for: "new-category" }, "Hạng mục"), category),
    h("div.box__end", h("button.btn", { type: "button", onclick: () => close() }, "Hủy"), h("button.btn.btn--main", { type: "button", onclick: async () => {
      if (!name.value.trim()) return name.focus();
      let id = slugOf(name.value) || "de-cu";
      if (nominees.has(id)) id += "-" + uid().slice(0, 4);
      await db.doc(`nominees/${id}`).set({ name: name.value.trim(), shortName: "", category: category.value, slug: id, accent: "#bbd085", votes: "0", status: "todo", progress: 0, order: Math.max(0, ...[...nominees.values()].map((one) => one.order || 0)) + 1, by: me.id, at: Date.now() });
      close();
      location.hash = id;
    } }, "Tạo và mở")));
};

// ── one nominee ──
const openNominee = (id) => {
  closeNominee();
  open = { id, sections: new Map(), loaded: false, section: "info", mine: Date.now(), force: null, device: innerWidth < 700 ? "mobile" : "desktop" };
  app.replaceChildren(h("div.edit", h("nav.nav", { "aria-label": "Các mục" }), h("section.form"), preview.build()));
  open.stop = db.collection(`nominees/${id}/sections`).onSnapshot((snap) => {
    if (open?.id !== id) return;
    const before = open.loaded;
    open.sections = new Map(snap.docs.map((doc) => [doc.id, { ...doc.data() }]));
    open.loaded = true;
    if (open.section !== "info" && !sectionOf(open.section)) open.section = "info";
    drawNav();
    drawForm(!before);
    preview.later(before ? 900 : 0);
  }, () => lost());
  drawTop();
  tellRoom();
};
const closeNominee = () => {
  if (!open) return;
  flush();
  clearTimeout(touchTimer);
  open.stop?.();
  preview.stop();
  open = null;
  app.replaceChildren();
  $("#saved").textContent = "";
  tellRoom();
};
const drawTop = async () => {
  if (!open || held(drawTop)) return;
  const { id } = open;
  const nominee = nomineeOf(id);
  await loadPeople([nominee.owner]);
  if (open?.id !== id || held(drawTop)) return;
  $("#crumb").textContent = nominee.name || "Chưa có tên";
  $("#tools").replaceChildren(
    h("button.btn.swap", { type: "button", onclick: (e) => { const on = $(".edit").classList.toggle("is-view"); e.target.textContent = on ? "Sửa" : "Xem trước"; if (on) preview.later(0); } }, "Xem trước"),
    personButton(id, nominee.owner), statusSelect(id, nominee.status || "todo"),
    local ? h("button.btn", { type: "button", onclick: () => saveFile([open.id]) }, "Lưu ra file") : "",
    h("button.btn", { type: "button", onclick: versionDialog }, "Bản lưu"));
};
const select = (section, scroll = true) => {
  if (!open) return;
  if (open.section !== section) Object.assign(open, { section, mine: Date.now(), force: null });
  tellRoom();
  drawNav();
  drawForm(true);
  $(".form")?.scrollTo(0, 0);
  if (scroll) preview.go(section);
};
const navTitle = (one) => one.data.heading || (one.data.text || "").split("\n")[0] || one.data.image?.alt || "";
const drawNav = () => {
  if (held(drawNav)) return;
  const nav = open && $(".nav", app);
  if (!nav || !open.loaded) return;
  const item = (one, movable) => {
    const { label, fields } = KINDS[one.kind];
    const must = fields.filter((field) => field.must).length;
    const missing = missingOf(one.kind, one.data).length;
    const here = [...new Set(inSection(one.id).map((peer) => peer.by))];
    const sub = movable && navTitle(one);
    const button = h("button.nav__item", { type: "button", "aria-current": String(one.id === open.section), draggable: movable && canWrite, onclick: () => select(one.id) },
      h(`span.tick${!missing && (must || fields.some((field) => filled(field, one.data[field.key]) && field.type !== "line")) ? ".tick--full" : missing < must ? ".tick--half" : ""}`, { title: missing ? `Còn thiếu ${missing} phần` : must ? "Đủ nội dung" : "Không bắt buộc" }), h("span.nav__text", label, sub ? h("small", sub) : ""), here.length ? h("span.faces", here.map(face)) : "");
    if (movable && canWrite) {
      button.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", one.id); e.dataTransfer.effectAllowed = "move"; dragging = one.id; });
      button.addEventListener("dragover", (e) => { if (!dragging) return; e.preventDefault(); button.classList.add("is-over"); });
      button.addEventListener("dragleave", () => button.classList.remove("is-over"));
      button.addEventListener("drop", (e) => { e.preventDefault(); button.classList.remove("is-over"); if (dragging && dragging !== one.id) moveBefore(dragging, one.id); dragging = null; });
    }
    return button;
  };
  const body = bodyOf();
  const at = nav.scrollTop;
  nav.replaceChildren(h("h3", "Đầu trang"), ...FIXED_TOP.map((id) => item(sectionOf(id))),
    h("h3", "Thân bài"), ...body.map((one) => item(one, true)),
    canWrite ? h("div.nav__add", body.length ? h("button.btn", { type: "button", onclick: addDialog }, "Thêm mục") : h("button.btn.btn--main", { type: "button", onclick: makeFrame }, "Tạo khung bài mẫu"), h("button.btn", { type: "button", onclick: pasteDialog }, "Dán cả bài")) : "",
    h("h3", "Cuối trang"), ...FIXED_END.map((id) => item(sectionOf(id))));
  nav.scrollTop = at;
};
let dragging = null;

// ── order, add, remove ──
const put = (id, kind, order, data) => db.doc(sectionPath(id)).set({ kind, order, data: clone(data) ?? {}, by: me.id, at: Date.now() });
const setOrder = (id, order) => db.doc(sectionPath(id)).update({ order, by: me.id, at: Date.now() });
const moveBefore = (id, target) => {
  const list = bodyOf().filter((one) => one.id !== id);
  const i = target ? list.findIndex((one) => one.id === target) : list.length;
  const [a, b] = [list[i - 1]?.order ?? (list[i]?.order ?? 200) - 200, list[i]?.order ?? (list[i - 1]?.order ?? 0) + 200];
  setOrder(id, (a + b) / 2).catch(lostSave);
  touched();
};
const step = (id, by) => {
  const list = bodyOf();
  const i = list.findIndex((one) => one.id === id);
  by < 0 ? moveBefore(id, list[i - 1].id) : moveBefore(id, list[i + 2]?.id);
};
const addSection = async (kind) => {
  const list = bodyOf();
  const i = list.findIndex((one) => one.id === open.section);
  const [a, b] = i < 0 ? [list.at(-1)?.order ?? 0, (list.at(-1)?.order ?? 0) + 200] : [list[i].order, list[i + 1]?.order ?? list[i].order + 200];
  const id = "m" + uid();
  await put(id, kind, (a + b) / 2, DEFAULTS[kind]).catch(lostSave);
  select(id);
  touched();
};
const removeSection = async (one) => {
  const { id, kind, order, data } = sectionOf(one.id);
  const path = sectionPath(id);
  const job = pending.get(path);
  if (job) { clearTimeout(job.timer); pending.delete(path); savedNote(); }
  const list = bodyOf();
  const i = list.findIndex((each) => each.id === id);
  select((list[i + 1] || list[i - 1])?.id || "opening");
  await db.doc(path).delete().catch(lostSave);
  touched();
  toast(`Đã xóa mục ${KINDS[kind].label.toLowerCase()}`, "Hoàn tác", () => db.doc(path).set({ kind, order, data: clone(data), by: me.id, at: Date.now() }).then(() => select(id)).catch(lostSave));
};
const addDialog = () => {
  const what = { photo: "Một ảnh ngang phóng ra kín màn hình", chapter: "Tiêu đề, chữ, ảnh xen giữa, ảnh dọc bên trái", quote: "Chữ lớn trên nền màu, đậm dần khi cuộn", profile: "Khung xám: tiểu sử và thành tựu" };
  const { close } = dialog("Thêm mục", h("p", "Mục mới nằm ngay sau mục đang mở. Kéo trong danh sách để đổi thứ tự."), h("div.pick", Object.entries(what).map(([kind, text]) => h("button", { type: "button", onclick: () => { close(); addSection(kind); } }, h("span", KINDS[kind].label), h("span", text)))));
};
const makeFrame = async () => {
  const base = Date.now().toString(36);
  try { for (const [i, kind] of FRAME.entries()) await put(`m${base}${i}`, kind, (i + 1) * 100, DEFAULTS[kind]); } catch (error) { lostSave(error); }
  touched();
  toast("Đã tạo khung giống bài mẫu. Thay nội dung từng mục là xong.");
};
const lostSave = () => toast("Không lưu được. Kiểm tra mạng hoặc quyền sửa rồi thử lại.");

// ── paste a whole article (Word, Google Docs, web) ──
const readArticle = (box) => {
  const mark = (node) => {
    if (node.nodeType === 3) return node.data.replace(/\s+/g, " ");
    if (node.nodeType !== 1 || ["STYLE", "SCRIPT", "META", "TITLE", "XML"].includes(node.nodeName)) return "";
    if (node.nodeName === "BR") return "\n";
    const inner = [...node.childNodes].map(mark).join("");
    const weight = node.style?.fontWeight;
    const text = inner.trim();
    if (!text || text.includes("**")) return inner;
    if ((/^(B|STRONG)$/.test(node.nodeName) && weight !== "normal") || weight === "bold" || +weight >= 600) return inner.replace(text, `**${text}**`);
    if (/^(I|EM)$/.test(node.nodeName) || node.style?.fontStyle === "italic") return text.includes("*") ? inner : inner.replace(text, `*${text}*`);
    return inner;
  };
  const blocks = [];
  const BLOCK = "P,H1,H2,H3,H4,H5,H6,LI,DIV,BLOCKQUOTE,TR";
  const walk = (el) => {
    let run = "";
    const end = () => { run.split(/\n{2,}/).forEach((text) => text.trim() && blocks.push({ text: text.trim() })); run = ""; };
    for (const child of el.childNodes) {
      if (child.nodeType !== 1 || !(child.matches(BLOCK) || child.querySelector(BLOCK))) { run += mark(child); continue; }
      end();
      if (child.querySelector(BLOCK)) walk(child);
      else { const text = mark(child).trim(); if (text) blocks.push({ text, head: /^H[1-6]$/.test(child.nodeName) }); }
    }
    end();
  };
  walk(box);
  const chapters = [];
  for (const { text, head } of blocks) {
    const bare = text.replace(/\*+/g, "").replace(/^#+\s*/, "").trim();
    const bold = /^\*\*[^*]+\*\*$/.test(text);
    const isHead = bare.length < 90 && !text.includes("\n") && (head || text.startsWith("#") || (bold && !/[.…”"]$/.test(bare)));
    if (isHead) chapters.push({ heading: bare, texts: [] });
    else { if (!chapters.length) chapters.push({ heading: "", texts: [] }); chapters.at(-1).texts.push(text); }
  }
  return chapters.filter((one) => one.heading || one.texts.length);
};
const pasteDialog = () => {
  const found = h("ul.found", { hidden: true });
  const replace = h("input", { type: "checkbox", id: "paste-replace" });
  const go = h("button.btn.btn--main", { type: "button", disabled: true }, "Đưa vào bài");
  const read = () => {
    const chapters = readArticle(box);
    found.hidden = !chapters.length;
    go.disabled = !chapters.length;
    found.replaceChildren(...chapters.map((one) => h("li", one.heading || "Đoạn mở bài", h("span", `${one.texts.length} đoạn`))));
    return chapters;
  };
  const box = h("div.paste", { contentEditable: "true", id: "paste", role: "textbox", "aria-multiline": "true", "aria-label": "Bài viết", "data-hint": "Dán bài từ Word, Google Docs hoặc trang web vào đây", oninput: () => read() });
  box.addEventListener("paste", (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    const doc = html && new DOMParser().parseFromString(html, "text/html");
    const nodes = doc ? [...doc.body.childNodes] : text.split(/\r?\n/).filter((line) => line.trim()).map((line) => h("p", line));
    const safe = h("div");
    // only plain structure is shown: tags without attributes, except bold and italic
    const copy = (node) => {
      if (node.nodeType === 3) return document.createTextNode(node.data);
      if (node.nodeType !== 1 || ["STYLE", "SCRIPT", "META", "LINK", "TITLE", "IMG", "SVG", "IFRAME", "OBJECT"].includes(node.nodeName.toUpperCase())) return "";
      const el = document.createElement(/^(P|H[1-6]|LI|UL|OL|DIV|BR|B|STRONG|I|EM|BLOCKQUOTE)$/.test(node.nodeName) ? node.nodeName : "span");
      if (node.style?.fontWeight) el.style.fontWeight = node.style.fontWeight;
      if (node.style?.fontStyle) el.style.fontStyle = node.style.fontStyle;
      el.append(...[...node.childNodes].map(copy));
      return el;
    };
    safe.append(...nodes.map(copy));
    const range = getSelection().rangeCount && box.contains(getSelection().anchorNode) ? getSelection().getRangeAt(0) : null;
    if (range) { range.deleteContents(); range.insertNode(safe); range.collapse(false); } else box.append(safe);
    read();
  });
  const has = bodyOf().length > 0;
  const { close, box: frame } = dialog("Dán cả bài", h("p", "Tool tự tách bài thành chương theo tiêu đề (Heading hoặc dòng in đậm đứng riêng), chèn sẵn chỗ ảnh tràn màn giữa các chương."), box, found,
    has ? h("label.toggle", { style: "margin-top:16px" }, replace, h("span", h("b", "Thay toàn bộ thân bài hiện tại"), h("span.hint", "Tắt: thêm vào cuối. Bản hiện tại được giữ trong Bản lưu."))) : "",
    h("div.box__end", h("button.btn", { type: "button", onclick: () => close() }, "Hủy"), go));
  frame.classList.add("box--wide");
  go.onclick = async () => {
    const chapters = read();
    close();
    try {
      const old = bodyOf();
      if (has) await keepVersion(open.id, "Trước khi dán bài");
      let order = replace.checked ? 0 : old.at(-1)?.order ?? 0;
      const base = Date.now().toString(36);
      let n = 0, first = null;
      for (const one of chapters) {
        await put(`m${base}${n++}`, "photo", (order += 100), {});
        const id = `m${base}${n++}`;
        first ||= id;
        await put(id, "chapter", (order += 100), { heading: one.heading, parts: [{ type: "text", text: one.texts.join("\n\n") }] });
      }
      if (replace.checked) for (const one of old) await db.doc(sectionPath(one.id)).delete();
      select(first);
      touched();
      toast(`Đã đưa vào ${chapters.length} chương`);
    } catch (error) { lostSave(error); }
  };
};

// ── form ──
let shown = ""; // what the form shows, to tell my own echo from somebody else's change
let shownLock = "";
const redrawForm = () => drawForm(false);
const drawForm = (force) => {
  if (!force && held(redrawForm)) return;
  const form = open && $(".form", app);
  if (!form) return;
  if (!open.loaded) return form.replaceChildren(h("p.loading", "Đang mở…"));
  const one = sectionOf(open.section);
  if (!one) return;
  const kind = KINDS[one.kind];
  const holding = holder(one.id);
  const lock = holding ? holding.peer : "";
  const data = clone(Object.fromEntries(kind.fields.map(({ key }) => [key, one.data[key]])));
  const now = one.id + JSON.stringify(data);
  if (!force && now === shown && lock === shownLock) return;
  if (!force && lock === shownLock && form.contains(document.activeElement) && document.activeElement.matches("input, textarea")) return void (form.dataset.stale = "1"); // never under somebody's fingers
  shown = now;
  shownLock = lock;
  delete form.dataset.stale;
  const change = (key, value, redraw) => {
    data[key] = value;
    shown = one.id + JSON.stringify(data);
    setField(one.id, key, value);
    if (redraw) { const at = form.scrollTop; drawForm(true); form.scrollTop = at; }
  };
  const body = bodyOf();
  const i = body.findIndex((each) => each.id === one.id);
  form.replaceChildren(
    h("div.form__head", h("h2", kind.label), kind.body && canWrite ? h("div.form__acts", icon("up", "Đưa lên", () => step(one.id, -1), i <= 0), icon("down", "Đưa xuống", () => step(one.id, 1), i === body.length - 1), icon("bin", "Xóa mục", () => removeSection(one))) : ""),
    holding ? h("div.lock", face(holding.by), h("p", `${holding.isMe ? "Bạn đang mở mục này ở tab khác" : nameOf(holding.by) + " đang sửa mục này"}`), h("button.link", { type: "button", onclick: () => { open.force = one.id; drawForm(true); } }, "Vẫn sửa")) : "",
    h("fieldset", { disabled: !canWrite || !!holding }, kind.fields.map((field) => fieldOf(field, data, change, one))),
    one.at && one.id !== "info" ? h("p.hint", `Sửa lần cuối ${ago(one.at)}${one.by ? `, ${nameOf(one.by)}` : ""}`) : "");
  form.querySelectorAll("textarea").forEach(grow);
  if (one.by && !profiles[one.by]) loadPeople([one.by]).then(() => open && drawForm(false));
};
app.addEventListener("focusout", () => setTimeout(() => { const form = $(".form", app); if (form?.dataset.stale && !form.contains(document.activeElement)) drawForm(true); }, 50));

const grow = (area) => { area.style.height = "auto"; area.style.height = area.scrollHeight + 2 + "px"; };
const line = (id, value, oninput, more = {}) => h("input", { type: "text", id, value: value ?? "", oninput: (e) => oninput(e.target.value), ...more });
const area = (id, value, oninput, rows = 3, more = {}) => h("textarea", { id, rows, value: value ?? "", oninput: (e) => { grow(e.target); oninput(e.target.value); }, ...more });
/** B / I around the selected words */
const marks = (of) => h("div.marks", [["**", "B", "Đậm", "font-weight:600"], ["*", "I", "Nghiêng", "font-style:italic"]].map(([sign, letter, title, style]) => h("button", { type: "button", title, style, onpointerdown: (e) => e.preventDefault(), onclick: () => {
  const el = of();
  const { selectionStart: a, selectionEnd: b, value } = el;
  if (a === b) return toast("Bôi đen chữ cần định dạng trước");
  const text = value.slice(a, b);
  el.focus();
  el.setRangeText(text.startsWith(sign) && text.endsWith(sign) && text.length > 2 * sign.length ? text.slice(sign.length, -sign.length) : sign + text.trim() + sign + (/\s$/.test(text) ? " " : ""), a, b, "select");
  el.dispatchEvent(new Event("input", { bubbles: true }));
} }, letter)));

const fieldOf = (field, data, change, one) => {
  const id = `f-${field.key}`;
  const value = data[field.key];
  const set = (next, redraw) => change(field.key, next, redraw);
  const need = field.must && !filled(field, value) ? h("em", "cần có") : "";
  const hint = field.hint ? h("p.hint", field.hint) : "";
  const wrap = (...content) => h("div.field", h("label", { for: id }, field.label, need), ...content, hint);
  switch (field.type) {
    case "line": return wrap(line(id, value, set));
    case "slug": return wrap(line(id, value || open.id, (text) => set(slugOf(text)), { onblur: (e) => (e.target.value = slugOf(e.target.value) || open.id) }));
    case "area": return wrap(area(id, value, set, field.rows));
    case "rich": { const el = area(id, value, set, field.rows); return h("div.field", h("div.label", h("label", { for: id }, field.label, " ", need), marks(() => el)), el, h("p.hint", "Cách một dòng trống để tách đoạn.")); }
    case "select": return wrap(h("select", { id, onchange: (e) => set(e.target.value) }, value && !field.options.includes(value) ? h("option", { value, selected: true }, value) : "", field.options.map((name) => h("option", { value: name, selected: name === value }, name))));
    case "toggle": return h("div.field", h("label.toggle", h("input", { type: "checkbox", id, checked: !!value, onchange: (e) => set(e.target.checked) }), h("span", h("b", field.label), hint)));
    case "color": {
      const text = line(id, value || "#bbd085", (hex) => { if (/^#[0-9a-f]{6}$/i.test(hex)) { pick.value = hex; set(hex); } });
      const pick = h("input", { type: "color", value: value || "#bbd085", "aria-label": "Chọn màu", oninput: (e) => { text.value = e.target.value; set(e.target.value); } });
      return wrap(h("div.color", pick, text, ["#bbd085", "#f3c66a", "#f2a7a0", "#a9c8ec", "#c9b8ea", "#9fd3c4", "#e8e2d4"].map((hex) => h("button", { type: "button", style: `background:${hex}`, title: hex, onclick: () => { pick.value = text.value = hex; set(hex); } }))));
    }
    case "image": return h("div.field", h("div.label", h("span", field.label), need || h("em", `${field.w} × ${field.h}`)), ...imageField(field, value, set, one, data), hint, ...remarksOf(one.kind, { [field.key]: value }).filter((text) => text.startsWith(field.label)).map((text) => h("p.warn", text)));
    case "video": return h("div.field", h("div.label", h("span", field.label), need), ...videoField(value, set), hint);
    case "list": return h("div.field", h("div.label", h("span", field.label), need), listField(field, value || [], set), hint);
    case "parts": return h("div.field", h("div.label", h("span", field.label), need), partsField(value || [], set, one, data));
  }
};
const shift = (list, i, by) => { const next = [...list]; next.splice(i + by, 0, ...next.splice(i, 1)); return next; };
const rowTools = (list, i, set, cut = "Xóa") => h("div", icon("up", "Đưa lên", () => set(shift(list, i, -1), true), i === 0), icon("down", "Đưa xuống", () => set(shift(list, i, 1), true), i === list.length - 1), icon("bin", cut, () => { const old = list; set(list.filter((_, n) => n !== i), true); toast("Đã xóa", "Hoàn tác", () => set(old, true)); }));
const listField = (field, list, set) => {
  let rows = list;
  const put = (next, redraw) => { rows = next; set(next, redraw); };
  const pair = field.item.length === 2 && field.item.every((one) => one.type === "line");
  return h("div", h("div.items", rows.map((row, i) => {
    const inputs = field.item.map((one) => {
      const edit = (text) => put(rows.map((each, n) => (n === i ? { ...each, [one.key]: text } : each)));
      const more = { placeholder: one.label, "aria-label": one.label };
      return one.type === "area" ? area(`f-${field.key}-${i}-${one.key}`, row[one.key], edit, one.rows || 2, more) : line(`f-${field.key}-${i}-${one.key}`, row[one.key], edit, more);
    });
    return pair ? h("div.item.item--pair", inputs, h("div", { style: "display:flex" }, icon("up", "Đưa lên", () => put(shift(rows, i, -1), true), i === 0), icon("bin", "Xóa", () => put(rows.filter((_, n) => n !== i), true))))
      : h("div.item", h("div.item__top", String(i + 1), rowTools(rows, i, put)), h("div.item__fields", inputs));
  })), canWrite ? h("div.adds", h("button.btn", { type: "button", onclick: () => put([...rows, clone(field.blank)], true) }, field.add)) : "");
};
const partsField = (list, set, one) => {
  let rows = list;
  const put = (next, redraw) => { rows = next; set(next, redraw); };
  const edit = (i, patch, redraw) => put(rows.map((each, n) => (n === i ? { ...each, ...patch } : each)), redraw);
  return h("div", h("div.items", rows.map((part, i) => {
    const id = `f-part-${i}`;
    let content;
    let extra = "";
    if (part.type === "photo") {
      const spec = part.wide ? { label: "Ảnh", w: 1500, h: 1000 } : { label: "Ảnh", w: 834, h: 985 };
      content = [...imageField({ key: "image", ...spec }, part.image, (image, redraw) => edit(i, { image }, redraw), one), h("label.toggle", { style: "margin-top:6px" }, h("input", { type: "checkbox", checked: !!part.wide, onchange: (e) => edit(i, { wide: e.target.checked }, true) }), h("span", "Khung ngang 3:2 (tắt: khung đứng)"))];
    } else {
      const el = area(id, part.text, (text) => edit(i, { text }), part.type === "text" ? 6 : 3, { "aria-label": PARTS[part.type] });
      content = [el];
      extra = marks(() => el);
    }
    return h("div.item", h("div.item__top", PARTS[part.type], h("div", { style: "align-items:center" }, extra, rowTools(rows, i, put))), content);
  })), canWrite ? h("div.adds", Object.entries(PARTS).map(([type, label]) => h("button.btn", { type: "button", onclick: () => put([...rows, type === "photo" ? { type, image: null, wide: false } : { type, text: "" }], true) }, `Thêm ${label.toLowerCase()}`))) : "", h("p.hint", { style: "margin-top:8px" }, "Trong đoạn chữ: cách một dòng trống để tách đoạn."));
};

// ── pictures ── made smaller in the browser and saved as WebP before they go up
const FILE = { src: null, asset: null, w: null, h: null, alt: null, x: null, y: null, auto: null }; // all keys, because saving merges objects
const draw = (source, w, h, sx = 0, sy = 0, sw = source.width, sh = source.height) =>
  new Promise((done, fail) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((file) => (file?.type === "image/webp" ? done(file) : canvas.toBlob((jpg) => (jpg ? done(jpg) : fail(new Error("canvas"))), "image/jpeg", 0.88)), "image/webp", 0.86);
  });
const uploadError = (error) => toast({ too_large: "File quá nặng (tối đa 32 MB)", unsupported_type: "Định dạng này không dùng được. Hãy dùng JPG, PNG hoặc WebP", quota_or_state: "Kho ảnh đã đầy", rate_limited: "Tải lên quá nhanh, chờ một chút rồi thử lại" }[error?.code] || "Không tải lên được. Thử lại nhé");
const upload = async (file) => {
  if (!assets) throw { code: "no_assets" };
  try { return await assets.upload(file); } catch (error) { if (error?.code !== "store_unavailable") throw error; await new Promise((done) => setTimeout(done, 1500)); return assets.upload(file); }
};
const readPicture = async (file) => {
  try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw { code: "unsupported_type" }; }
};
const preparePicture = async (file, maxWidth) => {
  const bitmap = await readPicture(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const w = Math.round(bitmap.width * scale), height = Math.round(bitmap.height * scale);
  const { id } = await upload(await draw(bitmap, w, height));
  return { picture: { ...FILE, asset: id, w, h: height }, bitmap };
};
/** the phone version of the opening picture: 820 × 1100 around the face */
const cutForPhone = async (source, x, y) => {
  const ratio = 820 / 1100;
  const sw = Math.min(source.width, source.height * ratio), sh = sw / ratio;
  const sx = Math.min(source.width - sw, Math.max(0, (source.width * x) / 100 - sw * 0.47));
  const sy = Math.min(source.height - sh, Math.max(0, (source.height * y) / 100 - sh * 0.35));
  const { id } = await upload(await draw(source, 820, 1100, sx, sy, sw, sh));
  return { ...FILE, asset: id, w: 820, h: 1100, auto: true };
};
const fileUrl = (file) => (file.asset ? blob(file.asset) : "site/" + file.src);
const imageField = (field, value, set, one, data) => {
  const section = one.id;
  const picker = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true, onchange: () => picker.files[0] && take(picker.files[0]) });
  const frame = h("div.pic", { style: `aspect-ratio:${field.w}/${field.h};${field.w < field.h ? "max-width:240px" : ""}` });
  const busy = (text) => frame.append(h("div.pic__busy", text));
  const phone = async (source, x, y) => { if (field.focus && (!hasFile(data.photoMobile) || data.photoMobile.auto)) { const cut = await cutForPhone(source, x, y); data.photoMobile = cut; setField(section, "photoMobile", cut); } };
  const take = async (file) => {
    if (!canWrite) return;
    if (!assets) return toast("Bạn chưa có quyền tải ảnh. Nhờ người chia sẻ tool nâng quyền.");
    if (!file.type.startsWith("image/")) return toast("Đây không phải file ảnh");
    busy("Đang tải ảnh lên…");
    const mine = open?.id;
    try {
      const { picture, bitmap } = await preparePicture(file, field.w);
      if (open?.id !== mine) return toast("Bạn đã rời bài này nên ảnh chưa được gắn vào");
      const next = { ...picture, alt: value?.alt ?? null, x: field.focus ? 50 : null, y: field.focus ? 35 : null };
      if (field.focus) await phone(bitmap, 50, 35);
      set(next, open.section === section);
    } catch (error) { uploadError(error); $(".pic__busy", frame)?.remove(); }
  };
  frame.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); frame.classList.add("is-drop"); } });
  frame.addEventListener("dragleave", () => frame.classList.remove("is-drop"));
  frame.addEventListener("drop", (e) => { e.preventDefault(); frame.classList.remove("is-drop"); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); });
  if (!hasFile(value)) {
    frame.append(h("button.pic__empty", { type: "button", onclick: () => picker.click() }, "Chọn hoặc kéo ảnh vào đây", h("small", `${field.w > field.h ? "Ảnh ngang" : "Ảnh dọc"}, từ ${field.w} × ${field.h}`)));
    return [frame, picker];
  }
  const at = { x: value.x ?? 50, y: value.y ?? (field.focus ? 35 : 50) };
  const img = h("img", { src: fileUrl(value), alt: "", draggable: false, ondragstart: (e) => e.preventDefault(), style: field.focus ? "" : `object-position:${at.x}% ${at.y}%` });
  img.addEventListener("error", () => frame.append(h("div.pic__busy", "Không mở được ảnh")));
  frame.append(img);
  if (!field.plain) {
    const dot = h("button.pic__dot", { type: "button", title: field.focus ? "Kéo vào giữa khuôn mặt" : "Kéo tới phần ảnh cần giữ", "aria-label": "Điểm giữ lại của ảnh, dùng phím mũi tên để chỉnh" });
    const place = () => { dot.style.left = at.x + "%"; dot.style.top = at.y + "%"; if (!field.focus) img.style.objectPosition = `${at.x}% ${at.y}%`; };
    const done = async () => { value = { ...FILE, ...value, x: Math.round(at.x), y: Math.round(at.y) }; set(value); if (field.focus && data.photoMobile?.auto && img.naturalWidth) { try { await phone(await createImageBitmap(img), at.x, at.y); } catch (error) { uploadError(error); } } };
    dot.addEventListener("pointerdown", (e) => { if (!canWrite || dot.closest("fieldset").disabled) return; e.preventDefault(); dot.setPointerCapture(e.pointerId); const move = (m) => { const box = frame.getBoundingClientRect(); at.x = Math.min(100, Math.max(0, ((m.clientX - box.left) / box.width) * 100)); at.y = Math.min(100, Math.max(0, ((m.clientY - box.top) / box.height) * 100)); place(); }; dot.onpointermove = move; dot.onpointerup = dot.onpointercancel = () => { dot.onpointermove = dot.onpointerup = dot.onpointercancel = null; done(); }; });
    let keys = 0;
    dot.addEventListener("keydown", (e) => { const by = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]; if (!by) return; e.preventDefault(); at.x = Math.min(100, Math.max(0, at.x + by[0])); at.y = Math.min(100, Math.max(0, at.y + by[1])); place(); clearTimeout(keys); keys = setTimeout(done, 500); });
    place();
    frame.append(dot);
  }
  const alt = line(`f-${field.key}-alt-${uid()}`, value.alt, (text) => { value = { ...FILE, ...value, alt: text }; set(value); }, { placeholder: "Mô tả ảnh (cho người khiếm thị và Google)", "aria-label": "Mô tả ảnh" });
  return [frame, picker, h("div.pic__acts", canWrite ? h("button.link", { type: "button", onclick: () => picker.click() }, "Thay ảnh") : "", canWrite ? h("button.link", { type: "button", onclick: () => { const old = value; set(null, true); toast("Đã gỡ ảnh", "Hoàn tác", () => set({ ...FILE, ...old }, true)); } }, "Gỡ") : "", value.w ? `${value.w} × ${value.h}` : "", value.auto ? "tự cắt từ ảnh ngang" : ""), field.from ? "" : h("div.pic__alt", alt)];
};
const videoField = (value, set) => {
  const picker = h("input", { type: "file", accept: "video/mp4,video/webm", hidden: true, onchange: async () => {
    const file = picker.files[0];
    if (!file) return;
    if (!assets) return toast("Bạn chưa có quyền tải file. Nhờ người chia sẻ tool nâng quyền.");
    if (file.size > 32 * 1024 * 1024) return toast("Video quá 32 MB. Gửi file riêng cho dev, ở đây để trống.");
    frame.append(h("div.pic__busy", "Đang tải video lên…"));
    try { const { id } = await upload(file); set({ ...FILE, asset: id }, true); } catch (error) { uploadError(error); $(".pic__busy", frame)?.remove(); }
  } });
  const frame = h("div.pic", { style: "aspect-ratio:16/9" }, hasFile(value) ? h("video", { src: fileUrl(value), controls: true, muted: true, preload: "metadata" }) : h("button.pic__empty", { type: "button", onclick: () => picker.click() }, "Chọn video", h("small", "MP4 ngang 16:9, tối đa 32 MB")));
  return [frame, picker, hasFile(value) && canWrite ? h("div.pic__acts", h("button.link", { type: "button", onclick: () => picker.click() }, "Thay video"), h("button.link", { type: "button", onclick: () => set(null, true) }, "Gỡ")) : ""];
};

// ── preview ── the new page loads out of sight and takes the place of the old one when it is ready
const preview = {
  timer: 0, frame: null, next: null, y: null, last: "",
  build() {
    const seg = (device, label) => h("button", { type: "button", "aria-pressed": String(open.device === device), onclick: () => { open.device = device; preview.y = null; preview.last = ""; el.querySelectorAll(".seg button").forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0) === (device === "desktop")))); preview.load(); } }, label);
    this.stageEl = h("div.stage", h("p", "Đang dựng trang…"));
    const el = h("section.view", { "aria-label": "Xem trước" }, h("div.view__top", h("p", "Bấm vào một phần của trang để sửa phần đó"), h("div.seg", seg("desktop", "Desktop"), seg("mobile", "Mobile"))), this.stageEl);
    this.observer = new ResizeObserver(() => { this.fit(this.frame); this.fit(this.next); });
    this.observer.observe(this.stageEl);
    return el;
  },
  stop() { clearTimeout(this.timer); this.observer?.disconnect(); this.frame = this.next = null; this.y = null; this.last = ""; },
  later(wait = 900) { clearTimeout(this.timer); this.timer = setTimeout(() => this.load(), wait); },
  fit(frame) {
    if (!frame || !this.stageEl) return;
    const { clientWidth: w, clientHeight: height } = this.stageEl;
    if (!w || !height) return;
    const phone = frame.dataset.device === "mobile";
    const width = phone ? 402 : 1440;
    const scale = phone ? Math.min(1, height / 874, w / 402) : w / width;
    Object.assign(frame.style, { width: width + "px", height: (phone ? 874 : Math.min(1000, height / scale)) + "px", transform: `scale(${scale}) translateX(-50%)` });
  },
  load() {
    if (!open?.loaded || !this.stageEl?.clientWidth) return;
    const page = pageOf();
    const key = JSON.stringify([page, open.device, fonts]);
    if (key === this.last) return;
    this.last = key;
    this.next?.remove();
    const frame = h("iframe.is-next", { src: "site/preview.html", title: "Trang xem trước", "data-device": open.device });
    this.next = frame;
    this.fit(frame);
    this.stageEl.append(frame);
  },
  go(section) { this.y = null; this.frame?.contentWindow.postMessage({ wca: true, go: section }, "*"); }
};
addEventListener("message", ({ source, data }) => {
  if (!data?.wca || !open) return;
  if (preview.next && source === preview.next.contentWindow) {
    if (data.boot) source.postMessage({ wca: true, page: pageOf(), urls: FILES, section: open.section, y: preview.y, fonts: { text: fonts.text && blob(fonts.text), display: fonts.display && blob(fonts.display) } }, "*");
    if (data.ready) {
      const old = preview.frame;
      preview.frame = preview.next;
      preview.next = null;
      preview.frame.classList.remove("is-next");
      preview.stageEl.querySelector("p")?.remove();
      setTimeout(() => old?.remove(), 60);
    }
  } else if (preview.frame && source === preview.frame.contentWindow) {
    if (typeof data.y === "number") preview.y = data.y;
    if (typeof data.pick === "string" && sectionOf(data.pick) && data.pick !== open.section) { select(data.pick, false); $(".edit").classList.remove("is-view"); }
  }
});

// ── kept versions ──
const readPage = async (id) => {
  const snap = await db.collection(`nominees/${id}/sections`).limit(500).get();
  const sections = snap.docs.map((doc) => ({ id: doc.id, ...clone(doc.data()) }));
  return assemble({ ...nominees.get(id), id }, sections);
};
const keepVersion = async (id, note) => {
  await flush();
  await db.doc(`nominees/${id}/versions/v${Date.now()}`).set({ note, by: me.id, at: Date.now(), page: clone(await readPage(id)) });
};
const versionDialog = async () => {
  const { id } = open;
  const list = h("div.pick", h("p.hint", "Đang mở…"));
  const note = line("version-note", "", () => {}, { placeholder: "Ghi chú, ví dụ “trước khi sửa sapo”" });
  const { close } = dialog("Bản lưu", h("p", "Mỗi thay đổi đã tự lưu. Bản lưu giữ nguyên cả bài tại một thời điểm để quay lại khi cần; tool cũng tự giữ một bản mỗi khi bài chuyển sang chờ duyệt hoặc đã duyệt."),
    canWrite ? h("div", { style: "display:flex;gap:8px" }, note, h("button.btn.btn--main", { type: "button", onclick: async () => { try { await keepVersion(id, note.value.trim() || "Lưu tay"); close(); toast("Đã giữ một bản"); } catch (error) { lostSave(error); } } }, "Lưu bản này")) : "", list);
  const snap = await db.collection(`nominees/${id}/versions`).orderBy("at", "desc").limit(30).get().catch(() => null);
  const versions = snap?.docs.map((doc) => doc.data()) || [];
  await loadPeople(versions.map((one) => one.by));
  list.replaceChildren(...versions.map((one) => h("button", { type: "button", disabled: !canWrite, onclick: () => { close(); ask("Quay lại bản này?", `Nội dung hiện tại sẽ được giữ thành một bản lưu trước, rồi thay bằng bản “${one.note}”.`, "Quay lại bản này", () => restore(id, clone(one.page))); } }, face(one.by), h("span", one.note), h("span", new Date(one.at).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })))), versions.length ? "" : h("p.hint", "Chưa có bản lưu nào."));
};
const restore = async (id, page) => {
  try {
    await keepVersion(id, "Trước khi quay lại bản cũ");
    const { nominee, sections } = takeApart(page);
    const whole = (value) => (Array.isArray(value) ? value.map(whole) : value && typeof value === "object" ? (value.src || value.asset ? { ...FILE, ...value } : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, whole(v)]))) : value);
    const keep = new Set(sections.map((one) => one.id));
    for (const one of sections) await db.doc(`nominees/${id}/sections/${one.id}`).set({ kind: one.kind, order: one.order, data: whole(one.data), by: me.id, at: Date.now() });
    for (const old of [...open.sections.keys()]) if (!keep.has(old)) await db.doc(`nominees/${id}/sections/${old}`).delete();
    await db.doc(`nominees/${id}`).update({ ...nominee, by: me.id, at: Date.now() });
    touched();
    drawForm(true);
    toast("Đã quay lại bản lưu");
  } catch (error) { lostSave(error); }
};

// ── fonts of the preview ──
const fontDialog = () => {
  const slot = (key, label) => {
    const picker = h("input", { type: "file", accept: ".otf,.ttf,.woff,.woff2", hidden: true, onchange: async () => {
      const file = picker.files[0];
      if (!file) return;
      const type = { otf: "font/otf", ttf: "font/ttf", woff: "font/woff", woff2: "font/woff2" }[file.name.split(".").pop().toLowerCase()];
      if (!type) return toast("Chọn file .otf, .ttf hoặc .woff2");
      button.textContent = "Đang tải…";
      try {
        const { id } = await assets.upload(file, { type });
        fonts = { ...fonts, [key]: id };
        await db.doc("settings/fonts").set({ text: fonts.text ?? null, display: fonts.display ?? null });
        button.textContent = "Thay file";
        state.textContent = "đã có";
      } catch (error) { button.textContent = "Chọn file"; uploadError(error); }
    } });
    const state = h("em", fonts[key] ? "đã có" : "đang dùng font thay thế");
    const button = h("button.btn", { type: "button", disabled: !canWrite || !assets, onclick: () => picker.click() }, fonts[key] ? "Thay file" : "Chọn file");
    return h("div.field", h("div.label", h("span", label), state), button, picker);
  };
  const { close } = dialog("Font của bản xem trước", h("p", "Tool không tự lấy được font SVN-FL Rare từ máy chủ của WeChoice. Tải hai file font lên một lần, mọi người đều thấy bản xem trước đúng chữ. Trang thật không bị ảnh hưởng."), slot("text", "SVN-FL Rare Text Regular"), slot("display", "SVN-FL Rare Display Medium"), h("div.box__end", h("button.btn", { type: "button", onclick: () => close() }, "Xong")));
};

// ── export ──
const exportDialog = () => {
  const all = [...nominees.keys()].map((id) => ({ id, ...nomineeOf(id) })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const done = all.filter((one) => one.status === "done");
  const begun = all.filter((one) => (one.status || "todo") !== "todo");
  const sets = { done, begun };
  let which = done.length ? "done" : "begun";
  const issues = h("ul.issues");
  const progress = h("p.hint", { role: "status" });
  const go = h("button.btn.btn--main", { type: "button" }, "Tải gói .zip");
  let pages = null;
  let turn = 0;
  const check = async () => {
    const mine = ++turn;
    go.disabled = true;
    pages = null;
    progress.textContent = sets[which].length ? "Đang kiểm tra nội dung…" : which === "done" ? "Chưa có bài nào ở trạng thái Đã duyệt." : "Chưa có bài nào được sửa.";
    issues.replaceChildren();
    const out = [];
    try { await flush(); for (const one of sets[which]) { out.push(await readPage(one.id)); if (mine !== turn) return; } } catch { return void (progress.textContent = "Không đọc được dữ liệu. Thử mở lại hộp này."); }
    const slugs = out.map((page) => page.slug);
    const rows = out.map((page) => {
      const parts = [["info", page], ...["cover", "intro", "video", "opening"].map((kind) => [kind, page[kind]]), ...page.body.map((one) => [one.type, one])];
      const missing = parts.flatMap(([kind, data]) => missingOf(kind, data).map((field) => `${KINDS[kind].label}: thiếu ${field.label.toLowerCase()}`));
      if (!page.body.length) missing.push("Chưa có thân bài");
      if (slugs.filter((slug) => slug === page.slug).length > 1) missing.unshift(`Trùng đường dẫn “${page.slug}”`);
      return { page, notes: [...missing, ...parts.flatMap(([kind, data]) => remarksOf(kind, data))] };
    }).filter((row) => row.notes.length);
    issues.replaceChildren(...rows.map(({ page, notes }) => h("li", h("b", page.name), notes.slice(0, 6).map((text) => h("span", text)), notes.length > 6 ? h("span", `và ${notes.length - 6} điểm khác`) : "")));
    pages = out;
    const twice = new Set(slugs).size < slugs.length;
    progress.textContent = !out.length ? progress.textContent : twice ? "Có đường dẫn trùng nhau, sửa trước khi xuất." : rows.length ? `${rows.length} bài còn điểm cần xem. Vẫn xuất được.` : `${out.length} bài, đủ nội dung.`;
    go.disabled = !out.length || twice;
  };
  const option = (key, label) => h("label", h("input", { type: "radio", name: "set", checked: which === key, onchange: () => { which = key; check(); } }), h("span", label, " ", h("b", String(sets[key].length))));
  const { close, box } = dialog("Xuất cho dev", h("p", "Một file .zip gồm nội dung, ảnh, video và trang dựng sẵn của tất cả các bài được chọn."), h("div.opts", option("done", "Bài đã duyệt"), option("begun", "Mọi bài đã bắt đầu, kể cả chưa duyệt")), issues, h("div", { style: "margin:14px 0 18px" }, progress),
    h("ol.steps", h("li", "Gửi file .zip cho dev."), h("li", "Dev giải nén đè vào thư mục gốc của repo wca-2026-warmup."), h("li", "Chạy ", h("code", "npm run build"), ". Mỗi đề cử thành một trang riêng.")),
    h("div.box__end", h("button.btn", { type: "button", onclick: () => close() }, "Đóng"), go));
  box.classList.add("box--wide");
  go.onclick = async () => {
    if (!downloads) return toast("Trình duyệt này không tải file từ tool được. Mở tool trên máy tính nhé.");
    go.disabled = true;
    try {
      const file = await pack(pages, (text) => (progress.textContent = text));
      await downloads.save(file);
      progress.textContent = "Đã tải xong. File HUONG-DAN.md trong gói ghi rõ cấu trúc cho dev.";
    } catch (error) { progress.textContent = error?.code === "declined" ? "Bạn đã hủy tải." : `Không xuất được${error?.missing ? `: thiếu file ${error.missing}` : ""}. Thử lại nhé.`; }
    go.disabled = false;
  };
  check();
};
/** every page → { filename, data }: JSON, pictures, finished HTML and the guide */
const pack = async (pages, tell) => {
  const { renderPage } = await import("./site/js/detail/template.js");
  const text = (value) => new TextEncoder().encode(value);
  const shell = await (await fetch("site/shell.html")).text();
  const files = [{ name: "HUONG-DAN.md", bytes: text(await (await fetch("site/HUONG-DAN.md")).text()) }];
  const taken = new Set();
  const EXT = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "video/mp4": "mp4", "video/webm": "webm" };
  const rows = [];
  for (const [n, source] of pages.entries()) {
    const page = clone(source);
    tell(`Đang gom bài ${n + 1}/${pages.length}: ${page.name}`);
    const seen = new Map();
    const collect = async (value, name) => {
      if (Array.isArray(value)) { for (const [i, one] of value.entries()) await collect(one, `${name}-${one?.type ? one.type + "-" : ""}${i + 1}`); return; }
      if (!value || typeof value !== "object") return;
      if (value.asset) {
        if (!seen.has(value.asset)) {
          const answer = await fetch(blob(value.asset));
          if (!answer.ok) throw { missing: name };
          const type = (answer.headers.get("content-type") || "").split(";")[0];
          const path = `assets/${type.startsWith("video") ? "videos" : "images"}/de-cu/${page.slug}/${name.toLowerCase()}.${EXT[type] || "bin"}`;
          files.push({ name: path, bytes: new Uint8Array(await answer.arrayBuffer()) });
          seen.set(value.asset, path);
        }
        value.src = seen.get(value.asset);
        delete value.asset;
      } else if (value.src && !taken.has(value.src)) {
        taken.add(value.src);
        const answer = await fetch("site/" + value.src);
        if (answer.ok) files.push({ name: value.src, bytes: new Uint8Array(await answer.arrayBuffer()) });
      }
      for (const [key, child] of Object.entries(value)) if (child && typeof child === "object") await collect(child, name ? `${name}-${key}` : key);
    };
    await collect(page, "");
    page.updatedAt = new Date().toISOString();
    files.push({ name: `data/de-cu/${page.slug}.json`, bytes: text(JSON.stringify(page, null, 2) + "\n") });
    files.push({ name: page.slug === "ho-quang-cua" ? "detail.html" : `de-cu-${page.slug}.html`, bytes: text(renderPage(shell, page)) });
    rows.push([page.slug, page.name, page.category, STATUS[page.status] || "", page.intro?.desc || ""]);
  }
  const cell = (value) => `"${String(value).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
  files.push({ name: "danh-sach.csv", bytes: text("\ufeff" + [["Đường dẫn", "Tên", "Hạng mục", "Trạng thái", "Mô tả"], ...rows].map((row) => row.map(cell).join(",")).join("\r\n")) });
  tell("Đang đóng gói…");
  const day = new Date();
  return { filename: `wca26-de-cu-${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}.zip`, data: zip(files) };
};

// ── start ──
const lost = () => { const el = $("#saved"); el.classList.add("bad"); el.textContent = "Mất kết nối. Tải lại trang để tiếp tục."; };
const route = () => {
  let id = "";
  try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* not one of ours */ }
  if (!loaded) return;
  if (nominees.has(id)) { if (open?.id !== id) openNominee(id); } else { if (id && open?.id === id) return; closeNominee(); drawList(); }
};
$("#home").onclick = () => { if (location.hash) location.hash = ""; route(); };
addEventListener("hashchange", route);

(async () => {
  const use = (name) => (window.claude?.use ? window.claude.use(name).catch(() => null) : Promise.resolve(null));
  use("downloads").then((it) => (downloads = it));
  use("assets").then((it) => { assets = it; });
  const slow = setTimeout(() => { if (!loaded) app.replaceChildren(h("p.loading", "Kết nối hơi lâu. Tool vẫn đang thử, bạn chờ thêm chút nhé.")); }, 10000);
  [db, user] = await Promise.all([use("db"), use("user")]);
  if (!db) { clearTimeout(slow); return app.replaceChildren(h("div.empty", h("h2", "Chưa mở được dữ liệu"), h("p", { style: "margin-top:8px" }, "Tool cần bạn đăng nhập Claude và được người phụ trách chia sẻ quyền. Đăng nhập rồi tải lại trang."))); }
  if (user) {
    me = await user.me();
    canWrite = (await user.can("data.write")) !== false;
    if (me.id) await loadPeople([me.id]);
  }
  if (local) $("#top").after(h("p.note", "Bài được lưu trong trình duyệt của máy này, người khác không thấy. Để gửi bài hoặc giữ bản dự phòng, bấm “Lưu ra file”."));
  if (!canWrite) $("#top").after(h("p.note", "Bạn đang ở chế độ xem. Để sửa, nhờ người chia sẻ tool chuyển bạn sang quyền Contributor hoặc Editor."));
  db.doc("settings/fonts").onSnapshot((snap) => { fonts = snap.data() || {}; if (open) preview.later(200); }, () => {});
  db.collection("nominees").limit(1000).onSnapshot((snap) => {
    clearTimeout(slow);
    nominees = new Map(snap.docs.map((doc) => [doc.id, doc.data()]));
    if (!loaded) { if (snap.metadata.fromCache && !snap.docs.length) return; loaded = true; app.replaceChildren(); return route(); }
    if (!open) return drawList();
    if (!nominees.has(open.id)) return route();
    drawTop();
    if (open.section === "info") drawForm(false);
    preview.later();
  }, () => lost());
  use("room").then((it) => {
    room = it;
    if (!room) return;
    tellRoom();
    room.onPeers(async () => {
      await loadPeople(others().map((peer) => peer.by));
      if (open) { drawNav(); drawForm(false); } else if (loaded) drawList();
    }, () => { room = null; });
  });
})();
