# Dữ liệu trang chi tiết đề cử

Mỗi đề cử là một file `data/de-cu/<slug>.json`. `npm run de-cu` đọc tất cả file này và dựng ra trang `de-cu-<slug>.html` (Hồ Quang Cua là `detail.html`), cùng danh sách `data/de-cu/index.json`.
Markup nằm ở một chỗ duy nhất: `js/detail/template.js`. Tool biên tập dùng chính file đó để xem trước, nên trang thật giống hệt bản xem trước.

## Nhận bài từ tool

1. Trong tool bấm **Xuất cho dev**, tải file `.zip`.
2. Giải nén đè vào thư mục gốc của repo (`data/`, `assets/` ghép vào thư mục có sẵn).
3. `npm run build`. Xong: mỗi đề cử một trang.

Xuất lại lần sau cứ giải nén đè. File JSON có `updatedAt`, so sánh là biết bài nào đổi.

## Gắn vào CMS / backend

- Lưu nguyên JSON của một đề cử vào một bản ghi, khóa là `slug`. Không cần tách bảng cho từng mục.
- Server chạy Node: `import { renderMain, renderPage } from "./js/detail/template.js"`, truyền JSON vào là ra HTML, không cần thư viện.
- Server ngôn ngữ khác: dựng sẵn HTML bằng `npm run de-cu` mỗi khi bài đổi, hoặc viết lại `renderMain` theo template engine đang dùng (khoảng 200 dòng, không có logic ẩn).
- Số phiếu (`votes`) trong JSON chỉ là số mẫu, thay bằng số thật lúc trả trang.

## Cấu trúc

```
schema        1
slug          tên file và đường dẫn
name          tên đầy đủ (nav, thanh dưới trên mobile)
shortName     tên ngắn, để loại chính người này khỏi "Đề cử khác"
category      hạng mục, trùng tên trong js/home/nominees.js
votes         "1.123.323"
accent        "#bbd085" – màu riêng: block scene 2, mở đầu bài, quote
pageTitle, description    thẻ title và meta description
status, updatedAt         trạng thái trong tool, giờ sửa cuối (chỉ có khi xuất từ tool)

cover.photo         ảnh ngang mở đầu; x, y = vị trí khuôn mặt (%)
cover.photoMobile   ảnh dọc 820 × 1100 cho mobile
intro.title         tên lớn, mỗi dòng một hàng
intro.desc          một câu mô tả
intro.makers[]      { role, name } – người thực hiện bài (scene 2 và credit)
video.film, video.poster, video.crew[]
opening.title, opening.lead, opening.portrait

body[]              thứ tự các mục của bài, mỗi mục có id và type:
  photo      { image }                      ảnh tràn màn, tỉ lệ 3:2
  profile    { side, heading, text, factsTitle, facts[{ title, note }], outro, after }
  chapter    { side, heading, parts[] }     parts: { type: "text", text } | { type: "photo", image, wide } | { type: "quote", text }
  quote      { text, dark }                 quote lớn trên nền màu
  sideOnce   true = ảnh dọc bên trái không hiện trên mobile

press.links[]       { source, title, url }
others.title
```

Ảnh: `{ src, w, h, alt, x, y }`, `x`/`y` (%) là điểm giữ lại khi ảnh bị cắt.
Chữ: xuống dòng = `<br>`, dòng trống = đoạn mới, `**đậm**`, `*nghiêng*`. Mọi ký tự khác được escape trong template.
