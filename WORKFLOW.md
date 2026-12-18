# Quy trình làm việc của dự án peopleDesk

Thực hiện đồng bộ các thay đổi trên Figma và cả trên codebase của app Next.js. Sau bất kì thay đổi gì cũng phải làm các việc sau:

1. Đọc file md này (`WORKFLOW.md`).
2. Commit and push lên GitHub repo dự án.
3. Báo cáo lại các thay đổi đã thực hiện.
4. Cập nhật file skills.

## Yêu cầu bắt buộc cho mọi màn (Figma và app)

- **Chỉ dùng DS:** màu, spacing, radius, kích thước, shadow, độ rộng layout đều lấy từ token/variable có sẵn của DS. Gặp giá trị viết thẳng thì thay bằng token gần nhất. Không bao giờ tạo màu mới.
- **Component DS, không tự dựng:** Modal, Form Item, Button, Tag, Alert, Checkbox, Dropdown... Chỉ tạo local component khi DS chắc chắn không có.
- **Không bao giờ detach component DS (kể cả Card, Card Content).** Component có slot `.Slot [Swap Me]` (Card, Tabs, Modal footer...) thì tạo một local component cho nội dung trên trang ❖ Local Components (gom các state thành variant `State=...`) rồi `swapComponent` vào slot. Kiểm tra cuối: không frame nào có `detachedInfo`.
- **Icon** dùng token màu icon (`colorIcon`, `colorIconHover`, màu trạng thái), không dùng token màu chữ.
- **Một nút chính và một điểm neo thông tin** trên mỗi màn.
- **Nhịp spacing theo thang 4/8:** trong nhóm nhỏ hơn giữa các nhóm.
- **Đủ màn trạng thái:** empty có hướng dẫn và CTA, loading là skeleton giống layout thật, error, dữ liệu dài hoặc tràn, hover/focus/disabled, lỗi tại field, hoàn tác sau khi xoá.
- **Tiếp cận:** tương phản WCAG AA (chữ 4.5:1, chữ lớn và icon 3:1), vùng bấm ít nhất 24×24px, không chỉ dựa vào màu để truyền ý.
- **Lưu version Figma** (`save_file_version`) trước khi sửa file.
- **Sau mọi thay đổi**, commit và push toàn bộ lên `main`, không cần hỏi lại.

## Tiêu chí một màn UI tốt

1. **Một mục tiêu chính:** người dùng hiểu ngay màn này để làm gì, và chỉ có một nút chính nổi bật nhất.
2. **Thứ bậc rõ:** mắt có điểm bắt đầu, thường là tiêu đề hoặc con số quan trọng, rồi đi theo thứ tự chủ đích. Thông tin giá trị nhất phải to và đậm nhất.
3. **Nhất quán:** cùng một vai trò thì dùng cùng component và biến thể, và token đúng DS.
4. **Spacing có nhịp:** khoảng cách bên trong nhóm nhỏ hơn khoảng cách giữa các nhóm, các phần căn theo lưới, không có khoảng trống vô nghĩa.
5. **Đủ trạng thái:** empty (có hướng dẫn và CTA), loading (skeleton giống layout thật), error, có dữ liệu, dữ liệu dài hoặc tràn, và các trạng thái hover/focus/disabled.
6. **Dễ đọc và dễ tiếp cận:** độ tương phản đạt AA, cỡ chữ đủ lớn, vùng bấm đủ to, không chỉ dựa vào màu để truyền ý.
7. **Ít nhiễu:** bớt viền, bớt lồng card trong card, và chỉ làm nổi những gì thật sự cần chú ý.

## Tiêu chí một flow user tốt

1. **Bắt đầu từ mục tiêu của người dùng**, không bắt đầu từ cấu trúc dữ liệu, và đi tới đích với ít bước nhất.
2. **Luôn biết mình đang ở đâu:** có tiêu đề, breadcrumb hoặc stepper, và biết bước tiếp theo là gì.
3. **Có phản hồi sau mỗi hành động:** lưu xong, lỗi hay đang xử lý đều phải hiện cho người dùng biết.
4. **Chống sai và sửa được sai:** validate ngay tại field, xác nhận trước khi xoá, cho hoàn tác và thoát giữa chừng không mất dữ liệu.
5. **Có lối ra ở mọi nhánh:** kể cả rẽ phụ, empty, lỗi hay không có quyền, người dùng vẫn biết làm gì tiếp.
6. **Nhất quán giữa các màn:** cùng một hành động thì cùng vị trí, cùng tên và cùng kiểu nút.
7. **Giảm việc phải nhớ:** điền sẵn giá trị mặc định hợp lý, gợi ý, và mang dữ liệu từ bước trước sang bước sau.

Khi review một tính năng, chấm từng màn theo 7 tiêu chí UI và cả flow theo 7 tiêu chí flow, ghi rõ đạt, chưa đạt và việc cần sửa.

## Chi tiết

- **Figma**
  - Working file: [UX-UI Working Ground - peopleDesk](https://www.figma.com/design/j9ctkfxxhslyFrXn7kBqo1/).
  - Design system: [peopleDesk - Design System](https://www.figma.com/design/TKehL0kvBk4RfqjJEDYjqk/).
  - Chỉ dùng component của design system. Chỉ tạo local component khi chắc chắn design system không có.
  - Mọi fill, stroke, padding, gap, radius đều gắn variable của DS (collections seed, alias, map, colors, components, responsive, static); chữ dùng text style, đổ bóng dùng effect style của DS.
- **Codebase:** app Next.js nằm trong `web/`. Mọi giá trị giao diện chỉ lấy từ token/variables của DS, không viết giá trị thẳng: màu (`--color-ds-*`), spacing và kích thước (`--spacing-ds-*`: `p-ds-sm`, `gap-ds-xs`, `h-ds-control`), radius (`--radius-ds-*`), cỡ chữ và line height (`--text-ds-*`), shadow (`--shadow-ds-*`), tất cả khai báo trong `web/src/app/globals.css`. Giá trị không có trong DS thì làm tròn về token gần nhất. Trước khi commit, chạy `npx tsc --noEmit` và `npx eslint` trong `web/`.
- **Commit và push:** push thẳng lên nhánh `main` của `github.com/lxhoi/people-desk`. Sau đó pull về máy chạy app (Mac mini, `~/Documents/people-desk`).
- **Báo cáo:** viết bằng tiếng Việt, ngắn gọn, chia theo từng yêu cầu hoặc comment. Ghi rõ:
  - commit,
  - component đã thay,
  - những gì đã kiểm tra.
- **Skills**
  - Các skill của dự án nằm ở `.claude/skills/`:
    - `figma-app-screens-from-ds`
    - `figma-design-checklist-review`
    - `figma-wcag-contrast-fix`
  - Khi một quy tắc hay cách làm thay đổi, cập nhật bản trong repo và cả bản trong tài khoản Claude.

## Feedback trực tiếp trên localhost

Khi chạy `npm run dev`, thanh **Chọn phần tử / Feedback** ở giữa cạnh dưới app cho phép hover, chọn từng div/component và comment. Comment lưu ở `web/feedback/comments.json` (cách dùng: `web/feedback/README.md`). Khi được nhờ "xử lý feedback", đọc các mục `status: "open"`, tìm code theo `components` và `route`, xem ảnh đính kèm trong `images` nếu có, sửa theo DS, rồi đổi `status` thành `resolved`.
