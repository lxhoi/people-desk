# UI feedback (dev only)

Khi chạy `npm run dev`, giữa cạnh dưới app có thanh **Chọn phần tử / Feedback**.

1. Bấm **Chọn phần tử** (hoặc `Alt+Shift+F`), rê chuột để highlight từng div/component.
   `↑`/`↓` chọn khối cha/con, click hoặc `Enter` để chọn. **Kéo chuột** để khoanh một vùng tự do.
   Lưu hoặc huỷ comment xong vẫn ở chế độ chọn, bấm `Esc` (khi không mở ô comment) để thoát.
2. Viết comment rồi **Lưu comment** (`⌘/Ctrl+Enter`). Dán ảnh chụp màn hình bằng `⌘/Ctrl+V`, kéo thả, hoặc bấm **Thêm ảnh** (tối đa 6 ảnh, mỗi ảnh ≤ 8 MB). Trên trang hiện ghim số ở phần tử đã comment.
3. Mở **Feedback** để xem, đánh dấu đã xử lý hoặc xoá.

Comment lưu ở `web/feedback/comments.json` qua API `/api/dev-feedback` (chỉ chạy ở dev, production trả 404).
Mỗi mục có `route`, `comment`, `selector` (CSS), `components` (tên React component gần nhất, trong ra ngoài),
`text`, `classes`, `rect`, `region` (vùng kéo chọn, toạ độ px tính từ góc trên trái của phần tử `selector`; không có nếu chọn cả phần tử), `images` (đường dẫn ảnh trong `web/feedback/images/`), `status` (`open` | `resolved`).

**Cho Claude:** đọc các mục `status: "open"`, tìm code theo `components` và `route`
(`grep -rn "function <Tên>" web/src`), xem ảnh trong `images` nếu có, sửa theo DS, rồi đổi `status` thành `resolved`.
