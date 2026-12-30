/** zip.js — packs files into one .zip without compressing (pictures and films are compressed already) */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (bytes) => { let c = ~0; for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export const zip = (files) => {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], index = [];
  let at = 0;
  for (const { name, bytes } of files) {
    const path = new TextEncoder().encode(name);
    const head = (size, fields) => { const view = new DataView(new ArrayBuffer(size)); fields.forEach(([o, v, n]) => (n === 4 ? view.setUint32(o, v, true) : view.setUint16(o, v, true))); return new Uint8Array(view.buffer); };
    const sum = crc(bytes);
    const common = (o) => [[o, 20], [o + 2, 0x800], [o + 4, 0], [o + 6, time], [o + 8, date], [o + 10, sum, 4], [o + 14, bytes.length, 4], [o + 18, bytes.length, 4], [o + 22, path.length]];
    parts.push(head(30, [[0, 0x04034b50, 4], ...common(4)]), path, bytes);
    index.push(head(46, [[0, 0x02014b50, 4], [4, 20], ...common(6), [42, at, 4]]), path);
    at += 30 + path.length + bytes.length;
  }
  const size = index.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, files.length], [10, files.length], [12, size, 4], [16, at, 4]].forEach(([o, v, n]) => (n === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true)));
  return new Blob([...parts, ...index, new Uint8Array(end.buffer)], { type: "application/zip" });
};
