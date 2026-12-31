/** sw.js — serves the pictures and videos kept in this browser at _blob/<id> (GitHub Pages version only) */
addEventListener("install", () => skipWaiting());
addEventListener("activate", (event) => event.waitUntil(clients.claim()));
const read = (id) => new Promise((done, fail) => {
  const ask = indexedDB.open("wca26-bien-tap", 1);
  ask.onupgradeneeded = () => { ask.result.createObjectStore("docs"); ask.result.createObjectStore("files"); };
  ask.onerror = () => fail(ask.error);
  ask.onsuccess = () => {
    const get = ask.result.transaction("files").objectStore("files").get(id);
    get.onsuccess = () => { ask.result.close(); done(get.result); };
    get.onerror = () => fail(get.error);
  };
});
const answer = async (request, id) => {
  const file = await read(id);
  if (!file) return new Response("", { status: 404 });
  const headers = { "Content-Type": file.type, "Accept-Ranges": "bytes" };
  const part = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") || "");
  if (!part) return new Response(file, { headers });
  // video players ask for pieces
  const from = part[1] ? +part[1] : Math.max(0, file.size - +part[2]);
  const to = part[1] && part[2] ? Math.min(+part[2], file.size - 1) : file.size - 1;
  if (from > to) return new Response("", { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });
  return new Response(file.slice(from, to + 1, file.type), { status: 206, headers: { ...headers, "Content-Range": `bytes ${from}-${to}/${file.size}` } });
};
addEventListener("fetch", (event) => {
  const { origin, href } = new URL(event.request.url);
  const base = registration.scope + "_blob/";
  if (origin === location.origin && href.startsWith(base)) event.respondWith(answer(event.request, href.slice(base.length).split(/[?#]/)[0]));
});
