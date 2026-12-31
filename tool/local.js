/**
 * local.js — lets the tool run on GitHub Pages: the same db / assets / downloads / user interface, kept in this browser (IndexedDB).
 * There is no shared store here: work moves between people as files (saveFile / openFile). sw.js serves the uploaded pictures.
 */
const open = new Promise((done, fail) => {
  const ask = indexedDB.open("wca26-bien-tap", 1);
  ask.onupgradeneeded = () => { ask.result.createObjectStore("docs"); ask.result.createObjectStore("files"); };
  ask.onsuccess = () => done(ask.result);
  ask.onerror = () => fail(ask.error);
});
/** one transaction; run(store) returns a request or nothing */
const tx = async (name, mode, run) => {
  const base = await open;
  return new Promise((done, fail) => {
    const job = base.transaction(name, mode);
    const request = run(job.objectStore(name));
    job.oncomplete = () => done(request?.result);
    job.onerror = job.onabort = () => fail(job.error?.name === "QuotaExceededError" ? { code: "quota_exceeded" } : job.error || { code: "unavailable" });
  });
};
const range = (path) => IDBKeyRange.bound(path + "/", path + "/\uffff");
const get = (path) => tx("docs", "readonly", (store) => store.get(path));
const list = async (path) => {
  const [keys, values] = await Promise.all([tx("docs", "readonly", (s) => s.getAllKeys(range(path))), tx("docs", "readonly", (s) => s.getAll(range(path)))]);
  return keys.map((key, i) => [key.slice(path.length + 1), values[i]]).filter(([id]) => !id.includes("/"));
};
const plain = (value) => value && typeof value === "object" && !Array.isArray(value);
const merge = (into, from) => { for (const [key, value] of Object.entries(from)) into[key] = plain(value) && plain(into[key]) && !("asset" in value) ? merge(into[key], value) : value; return into; };

const watchers = new Set();
const channel = new BroadcastChannel("wca26-bien-tap"); // other tabs of the same browser
const changed = (path, tell = true) => { watchers.forEach((one) => one.hit(path) && one.run()); if (tell) channel.postMessage(path); };
channel.onmessage = ({ data }) => changed(data, false);
const watch = (hit, read, cb, fail) => {
  let turn = 0;
  const one = { hit, run: async () => { const mine = ++turn; try { const snap = await read(); if (mine === turn && watchers.has(one)) cb(snap); } catch (error) { fail?.(error); } } };
  watchers.add(one);
  one.run();
  return () => watchers.delete(one);
};
const snapOf = (path, data) => ({ id: path.split("/").pop(), exists: data !== undefined, data: () => data, metadata: { fromCache: false } });
const doc = (path) => ({
  get: async () => snapOf(path, await get(path)),
  set: async (data) => { await tx("docs", "readwrite", (store) => store.put(structuredClone(data), path)); changed(path); },
  update: async (patch) => {
    await tx("docs", "readwrite", (store) => { const ask = store.get(path); ask.onsuccess = () => store.put(merge(ask.result || {}, structuredClone(patch)), path); });
    changed(path);
  },
  delete: async () => { await tx("docs", "readwrite", (store) => { store.delete(path); }); changed(path); },
  onSnapshot: (cb, fail) => watch((it) => it === path, async () => snapOf(path, await get(path)), cb, fail)
});
const collection = (path, how = {}) => {
  const read = async () => {
    const rows = await list(path);
    if (how.by) rows.sort((a, b) => (a[1][how.by] - b[1][how.by]) * (how.dir === "desc" ? -1 : 1));
    return { docs: rows.slice(0, how.n || 1e6).map(([id, data]) => snapOf(id, data)), metadata: { fromCache: false } };
  };
  return { get: read, orderBy: (by, dir) => collection(path, { ...how, by, dir }), limit: (n) => collection(path, { ...how, n }), onSnapshot: (cb, fail) => watch((it) => it.slice(0, it.lastIndexOf("/")) === path, read, cb, fail) };
};
const putFile = (id, file) => tx("files", "readwrite", (store) => { store.put(file, id); });
const download = (name, data) => {
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(data), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
};

// the service worker has to be in charge before the first picture is asked for
const ready = (async () => {
  if (!navigator.serviceWorker) return;
  await navigator.serviceWorker.register("sw.js");
  if (navigator.serviceWorker.controller) return;
  await Promise.race([new Promise((done) => navigator.serviceWorker.addEventListener("controllerchange", done, { once: true })), new Promise((done) => setTimeout(done, 2500))]);
  if (!navigator.serviceWorker.controller && !sessionStorage.getItem("sw")) { sessionStorage.setItem("sw", "1"); location.reload(); await new Promise(() => {}); }
})().catch(() => {});
navigator.storage?.persist?.().catch(() => {});

const me = { id: "me", name: "Bạn", isMe: true, avatarUrl: "" };
const parts = {
  db: { doc, collection },
  assets: { upload: async (file, { type } = {}) => { const id = crypto.randomUUID(); await putFile(id, new Blob([file], { type: type || file.type })); return { id }; } },
  downloads: { save: async ({ filename, data }) => { download(filename, data); return { status: "saved" }; } },
  user: { me: async () => me, can: async () => true, profiles: async (ids) => Object.fromEntries(ids.map((id) => [id, me])), search: async () => [me] },
  room: null
};
window.claude = { use: async (name) => { await ready; return parts[name] ?? null; } };

// ── files between people ──
const idsIn = (value, out = new Set()) => { if (value && typeof value === "object") { if (typeof value.asset === "string") out.add(value.asset); Object.values(value).forEach((one) => idsIn(one, out)); } return out; };
const toText = (file) => new Promise((done, fail) => { const reader = new FileReader(); reader.onload = () => done(reader.result); reader.onerror = () => fail(reader.error); reader.readAsDataURL(file); });
const GOOD = /^nominees\/[\w-]+(\/sections\/[\w-]+)?$/;
window.wcaLocal = {
  files: new URL("_blob/", location.href).href,
  /** the given nominees with their sections, pictures and videos → one .wca file */
  async saveFile(ids, name) {
    const docs = {};
    for (const id of ids) {
      docs[`nominees/${id}`] = await get(`nominees/${id}`);
      for (const [key, data] of await list(`nominees/${id}/sections`)) docs[`nominees/${id}/sections/${key}`] = data;
    }
    const files = {};
    for (const id of idsIn(docs)) { const file = await tx("files", "readonly", (store) => store.get(id)); if (file) files[id] = await toText(file); }
    download(`${name}.wca`, new Blob([JSON.stringify({ wca26: 1, at: Date.now(), docs, files })], { type: "application/octet-stream" }));
  },
  /** reads and checks a .wca file */
  async readFile(file) {
    const pack = JSON.parse(await file.text());
    if (pack?.wca26 !== 1 || !Object.keys(pack.docs || {}).length || !Object.keys(pack.docs).every((path) => GOOD.test(path)) || !Object.entries(pack.files || {}).every(([id, data]) => /^[\w-]+$/.test(id) && /^data:(image\/(webp|png|jpeg|gif|avif)|video\/[\w.+-]+)[;,]/.test(data))) throw new Error("not a .wca file");
    return { pack, nominees: Object.keys(pack.docs).filter((path) => path.split("/").length === 2).map((path) => ({ id: path.split("/")[1], ...pack.docs[path] })) };
  },
  /** puts the nominees of the file in place of the ones here */
  async putIn({ pack, nominees }) {
    for (const [id, data] of Object.entries(pack.files || {})) await putFile(id, await (await fetch(data)).blob());
    for (const { id } of nominees) for (const [key] of await list(`nominees/${id}/sections`)) if (!pack.docs[`nominees/${id}/sections/${key}`]) await doc(`nominees/${id}/sections/${key}`).delete();
    for (const [path, data] of Object.entries(pack.docs).sort((a, b) => b[0].length - a[0].length)) await doc(path).set(data);
  }
};
