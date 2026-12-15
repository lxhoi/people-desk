# Quy trình làm việc của dự án peopleDesk

Thực hiện đồng bộ các thay đổi trên Figma và cả trên codebase của app Next.js. Sau bất kì thay đổi gì cũng phải làm các việc sau:

1. Đọc file md này (`WORKFLOW.md`).
2. Commit and push lên GitHub repo dự án.
3. Báo cáo lại các thay đổi đã thực hiện.
4. Cập nhật file skills.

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
