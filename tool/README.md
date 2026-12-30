# Tool biên tập đề cử

Chạy dưới dạng artifact trên claude.ai (kho dữ liệu, ảnh, danh sách người dùng đều do artifact cung cấp), không chạy được từ GitHub Pages.

- `schema.js` – các mục của một trang và ô nhập của từng mục. Thêm ô mới: sửa ở đây và ở `js/detail/template.js`.
- `app.js` – danh sách, form, lưu, ai đang sửa, bản lưu, xuất ZIP.
- `preview.html`, `preview.js` – trang thật trong khung xem trước, dựng bằng `js/detail/template.js`.
- `seed.mjs` – dữ liệu ban đầu: 21 đề cử và bài Hồ Quang Cua.
- `fonts/` – font thay thế cho bản xem trước (Inter chỉnh theo bề rộng của SVN-FL Rare). Font thật tải lên trong tool, nút **Font**.

Đổi giao diện trang đề cử xong: `npm run build`, rồi `node tool/build.mjs <thư mục>` và đăng lại thư mục đó lên artifact. Dữ liệu đã nhập không bị ảnh hưởng.
Gói xuất cho dev: xem `data/README.md`.
