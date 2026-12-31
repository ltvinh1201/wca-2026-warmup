// A zip without compression (pictures are compressed already): [{ name, data: Uint8Array }] → Blob
const TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (data) => {
  let c = 0xffffffff;
  for (const byte of data) c = TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
// [value, bytes] one after the other, low byte first
const pack = (fields) => Uint8Array.from(fields.flatMap(([value, size]) => Array.from({ length: size }, (_, i) => Math.floor(value / 256 ** i) & 255)));

export const zip = (files) => {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const body = [];
  const list = [];
  let at = 0;
  files.forEach(({ name, data }) => {
    const title = new TextEncoder().encode(name);
    // version, names in utf-8, stored, time, day, checksum, size, size, length of the name, no extra field
    const common = [[20, 2], [0x800, 2], [0, 2], [time, 2], [day, 2], [crc(data), 4], [data.length, 4], [data.length, 4], [title.length, 2], [0, 2]];
    const head = pack([[0x04034b50, 4], ...common]);
    body.push(head, title, data);
    list.push(pack([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), title);
    at += head.length + title.length + data.length;
  });
  const size = list.reduce((sum, part) => sum + part.length, 0);
  return new Blob([...body, ...list, pack([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]])], { type: "application/zip" });
};
