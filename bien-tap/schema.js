/** schema.js — which sections a nominee page has, their fields, and how the saved pieces become the data of js/detail/template.js */
export const CATEGORIES = ["Nhân vật truyền cảm hứng", "Ca sĩ/ Rapper được yêu thích nhất", "Bài hát của năm", "Phim điện ảnh của năm", "Sự kiện âm nhạc/ Concert của năm", "Album/ EP của năm", "Nghệ sĩ có hoạt động nổi bật của năm", "Lễ hội của năm", "Cùng Việt Nam rực rỡ", "Rising Artist", "Young Face powered by VPBank Prime", "Young Space", "Dự án CSR Truyền Cảm Hứng", "Vươn mình ra biển lớn"];

export const STATUS = { todo: "Chưa làm", doing: "Đang làm", review: "Chờ duyệt", done: "Đã duyệt" };

const PEOPLE = [{ key: "role", label: "Vai trò", type: "line" }, { key: "name", label: "Tên", type: "line" }];
const SIDE = [
  { key: "side", label: "Ảnh dọc bên trái", type: "image", w: 1400, h: 1732, must: true, hint: "Đứng yên bên trái khi chữ cuộn (desktop)." },
  { key: "sideOnce", label: "Không hiện ảnh này trên mobile", type: "toggle", hint: "Bật khi ảnh đã dùng ở mục khác, để mobile không bị lặp." }
];

// must: counted for the progress · where "nominee": saved on the nominee itself, all else in its own section
export const KINDS = {
  info: { label: "Thông tin chung", where: "nominee", fields: [
    { key: "name", label: "Tên đầy đủ", type: "line", must: true, hint: "Hiện trên nav và thanh bình chọn mobile." },
    { key: "shortName", label: "Tên ngắn", type: "line", hint: "Chỉ tên riêng, ví dụ “Hồ Quang Cua”." },
    { key: "category", label: "Hạng mục", type: "select", options: CATEGORIES, must: true },
    { key: "accent", label: "Màu riêng của trang", type: "color", hint: "Dùng cho khối tên, mở đầu bài và quote. Chữ đen nên chọn màu sáng." },
    { key: "votes", label: "Số phiếu mẫu", type: "line", hint: "Dev sẽ thay bằng số thật." },
    { key: "slug", label: "Đường dẫn", type: "slug", must: true, hint: "Chữ thường không dấu, nối bằng gạch ngang." },
    { key: "pageTitle", label: "Tiêu đề khi chia sẻ", type: "line", hint: "Để trống sẽ dùng tên đầy đủ." },
    { key: "description", label: "Mô tả khi chia sẻ", type: "area", hint: "Để trống sẽ dùng tiêu đề bài viết." }
  ] },
  cover: { label: "Màn mở đầu", fields: [
    { key: "photo", label: "Ảnh mở đầu", type: "image", w: 2400, h: 1435, must: true, focus: true, hint: "Ảnh ngang, còn chỗ trống phía dưới cho chữ. Kéo chấm tròn vào giữa khuôn mặt." },
    { key: "photoMobile", label: "Ảnh mở đầu trên mobile", type: "image", w: 820, h: 1100, plain: true, from: "photo", hint: "Tool tự cắt từ ảnh trên theo vị trí khuôn mặt. Có thể thay bằng ảnh dọc riêng." }
  ] },
  intro: { label: "Tên và người thực hiện", fields: [
    { key: "title", label: "Tên lớn", type: "area", must: true, rows: 3, hint: "Mỗi dòng là một hàng chữ. Tốt nhất 3 hàng, mỗi hàng tối đa 17 ký tự." },
    { key: "desc", label: "Câu mô tả", type: "area", must: true, rows: 2 },
    { key: "makers", label: "Người thực hiện bài", type: "list", add: "Thêm người", item: PEOPLE, blank: { role: "", name: "" }, must: true, hint: "Hiện ở khối tên và ở phần credit cạnh video." }
  ] },
  video: { label: "Video và ê-kíp", fields: [
    { key: "film", label: "Video", type: "video", must: true, hint: "MP4 ngang 16:9, tối đa 32 MB. Phim nặng hơn thì gửi file riêng cho dev." },
    { key: "poster", label: "Ảnh bìa video", type: "image", w: 1920, h: 1080, plain: true, must: true },
    { key: "crew", label: "Ê-kíp làm phim", type: "list", add: "Thêm người", item: PEOPLE, blank: { role: "", name: "" } }
  ] },
  opening: { label: "Mở đầu bài viết", fields: [
    { key: "title", label: "Tiêu đề bài viết", type: "area", must: true, rows: 3 },
    { key: "lead", label: "Sapo", type: "area", must: true, rows: 6 },
    { key: "portrait", label: "Ảnh chân dung", type: "image", w: 900, h: 1160, must: true }
  ] },
  photo: { label: "Ảnh tràn màn", body: true, fields: [
    { key: "image", label: "Ảnh", type: "image", w: 2400, h: 1600, must: true, hint: "Ảnh ngang, phóng từ nhỏ ra kín màn hình." }
  ] },
  profile: { label: "Khung tiểu sử", body: true, fields: [
    ...SIDE,
    { key: "heading", label: "Tên trong khung", type: "line", must: true },
    { key: "text", label: "Tiểu sử", type: "rich", must: true, rows: 7 },
    { key: "factsTitle", label: "Tiêu đề phần thành tựu", type: "line" },
    { key: "facts", label: "Thành tựu", type: "list", add: "Thêm thành tựu", item: [{ key: "title", label: "Nội dung", type: "area", rows: 2 }, { key: "note", label: "Ghi chú, năm", type: "area", rows: 1 }], blank: { title: "", note: "" }, hint: "Xếp hai cột, nên có số chẵn." },
    { key: "outro", label: "Đoạn kết khung", type: "rich", rows: 5 },
    { key: "after", label: "Chữ bên dưới khung", type: "rich", rows: 8 }
  ] },
  chapter: { label: "Chương", body: true, fields: [
    ...SIDE,
    { key: "heading", label: "Tiêu đề chương", type: "line", must: true },
    { key: "parts", label: "Nội dung", type: "parts", must: true }
  ] },
  quote: { label: "Quote nền màu", body: true, fields: [
    { key: "text", label: "Quote", type: "area", must: true, rows: 8, hint: "Tối đa khoảng 350 ký tự để vừa một màn hình." },
    { key: "dark", label: "Chữ đen hẳn", type: "toggle", hint: "Tắt: chữ đen 80%." }
  ] },
  press: { label: "Báo chí viết", fields: [
    { key: "title", label: "Tiêu đề", type: "line" },
    { key: "links", label: "Bài báo", type: "list", add: "Thêm bài báo", item: [{ key: "source", label: "Tên báo", type: "line" }, { key: "title", label: "Tiêu đề bài", type: "area", rows: 2 }, { key: "url", label: "Link", type: "line" }], blank: { source: "", title: "", url: "" } }
  ] },
  others: { label: "Đề cử khác", fields: [
    { key: "title", label: "Tiêu đề", type: "area", rows: 2, hint: "Bốn thẻ bên cạnh tự lấy từ danh sách cùng hạng mục." }
  ] }
};
export const FIXED_TOP = ["info", "cover", "intro", "video", "opening"];
export const FIXED_END = ["press", "others"];
export const DEFAULTS = {
  intro: { makers: [{ role: "Bài viết", name: "" }, { role: "Ảnh", name: "" }, { role: "Thiết kế", name: "" }] },
  video: { crew: ["Đạo diễn", "Sản xuất", "Quay phim", "Dựng phim", "Motion Graphic"].map((role) => ({ role, name: "" })) },
  profile: { factsTitle: "Những danh hiệu & thành tựu nổi bật", facts: [{ title: "", note: "" }, { title: "", note: "" }] },
  chapter: { parts: [{ type: "text", text: "" }] },
  press: { title: "Báo chí viết về đề cử", links: [] },
  others: { title: "Đề cử khác\ncùng hạng mục" }
};
export const FRAME = ["photo", "profile", "photo", "chapter", "photo", "chapter", "quote", "photo", "chapter"];
export const PARTS = { text: "Đoạn chữ", photo: "Ảnh", quote: "Quote nhỏ" };

const said = (value) => typeof value === "string" && !!value.trim();
export const hasFile = (file) => !!file && !!(file.src || file.asset);
export const filled = (field, value) => {
  if (field.type === "image" || field.type === "video") return hasFile(value);
  if (field.type === "list") return (value || []).some((row) => field.item.every(({ key }) => said(row[key])));
  if (field.type === "parts") return (value || []).some((part) => said(part.text));
  return said(value);
};
export const missingOf = (kind, data) => KINDS[kind].fields.filter((field) => field.must && !filled(field, data?.[field.key]));
/** share of the required fields that are filled, in % */
export const progressOf = (nominee, sections) => {
  let all = 0, done = 0;
  const list = [{ kind: "info", data: nominee }, ...["cover", "intro", "video", "opening"].map((id) => sections.find((one) => one.id === id) || { kind: id, data: DEFAULTS[id] }), ...sections.filter((one) => KINDS[one.kind].body)];
  for (const { kind, data } of list) {
    const must = KINDS[kind].fields.filter((field) => field.must).length;
    all += must;
    done += must - missingOf(kind, data).length;
  }
  if (!sections.some((one) => KINDS[one.kind].body)) all += 20; // no article yet
  return Math.round((done / all) * 100);
};
/** things that are worth a look before the page goes out */
export const remarksOf = (kind, data) => {
  const out = [];
  for (const field of KINDS[kind].fields) {
    const file = data?.[field.key];
    if (field.type !== "image" || !hasFile(file) || !file.w) continue;
    if (file.w < field.w * 0.6) out.push(`${field.label}: ảnh hơi nhỏ (${file.w} px, nên từ ${field.w} px)`);
    if (field.w > field.h !== file.w > file.h) out.push(`${field.label}: nên dùng ảnh ${field.w > field.h ? "ngang" : "dọc"}`);
  }
  if (kind === "intro") for (const row of (data?.title || "").split("\n")) if (row.trim().length > 17) out.push(`Tên lớn: hàng “${row.trim()}” dài ${row.trim().length} ký tự, có thể tràn khối`);
  if (kind === "quote" && (data?.text || "").length > 380) out.push("Quote dài, có thể không vừa một màn hình");
  return out;
};

const FILE = (file) => (hasFile(file) ? Object.fromEntries(Object.entries(file).filter(([key, value]) => value != null && !["auto", "size"].includes(key))) : null);
const clean = (kind, data = {}) => {
  const out = {};
  for (const field of KINDS[kind].fields) {
    const value = data[field.key];
    if (value == null) continue;
    if (field.type === "image" || field.type === "video") { const file = FILE(value); if (file) out[field.key] = file; }
    else if (field.type === "parts") out[field.key] = value.map((part) => (part.type === "photo" ? { type: "photo", image: FILE(part.image), wide: !!part.wide } : { type: part.type, text: part.text || "" }));
    else out[field.key] = value;
  }
  return out;
};
/** nominee document + its sections [{ id, kind, order, data }] → the JSON of one page */
export const assemble = (nominee, sections) => {
  const of = (kind) => clean(kind, sections.find((one) => one.id === kind)?.data ?? DEFAULTS[kind]);
  return {
    schema: 1, slug: nominee.slug || nominee.id, ...clean("info", nominee), slug: nominee.slug || nominee.id,
    cover: of("cover"), intro: of("intro"), video: of("video"), opening: of("opening"),
    body: sections.filter((one) => KINDS[one.kind]?.body).sort((a, b) => a.order - b.order).map((one) => ({ id: one.id, type: one.kind, ...clean(one.kind, one.data) })),
    press: of("press"), others: of("others"), status: nominee.status || "todo"
  };
};
/** the other way round, for the first import and for saved versions */
export const takeApart = (page) => {
  const sections = ["cover", "intro", "video", "opening", "press", "others"].filter((kind) => page[kind]).map((kind) => ({ id: kind, kind, order: 0, data: page[kind] }));
  (page.body || []).forEach(({ id, type, ...data }, i) => sections.push({ id, kind: type, order: (i + 1) * 100, data }));
  return { nominee: Object.fromEntries(KINDS.info.fields.map(({ key }) => [key, page[key] ?? ""])), sections };
};
export const slugOf = (text) => String(text).toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
