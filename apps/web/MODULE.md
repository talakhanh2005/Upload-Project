# Web application module

## Trách nhiệm

Next.js App Router cung cấp ba trải nghiệm trong cùng ứng dụng:

- Student portal tại `/`, interactive player tại `/exercise/[assignmentId]`, Vocabulary Check tại `/vocabulary/[assignmentId]` và lịch sử chỉ đọc tại `/vocabulary/[assignmentId]/history`.
- Teacher portal tại `/teacher`, interactive editor/review và Vocabulary Check editor bên dưới.
- Admin portal tại `/admin`.

## Contract chung

- API base: `NEXT_PUBLIC_API_URL`, fallback `/api`.
- Session nằm trong `sessionStorage`; đây là client-side portal nên các page chính là Client Components.
- Request gửi JWT qua `Authorization: Bearer <token>`.
- UI có thể ẩn hành động theo role/capability nhưng backend vẫn là nơi quyết định quyền.
- Danh sách course và assignment ưu tiên bài mới nhất; student và teacher có tab Vocabulary Check riêng trong course.
- File/ảnh/audio private được fetch kèm Authorization rồi tạo object URL; phải revoke URL khi không dùng.

## Quy tắc Next.js

Đọc `apps/web/AGENTS.md` trước khi sửa. Phiên bản Next có thể khác kiến thức mặc định; đọc tài liệu phù hợp trong `node_modules/next/dist/docs/`.

## Styling

- Global CSS ở `app/styles.css`.
- Giữ responsive cho mobile; action target tối thiểu hợp lý và có focus-visible.
- Không render raw HTML từ passage/import; tách marker và render React node.

## Khu vực cần đọc tiếp

- `app/admin/MODULE.md`
- `app/teacher/MODULE.md`
- `app/exercise/MODULE.md`

Student landing/course/assignment list nằm ở `app/page.tsx` và được mô tả thêm trong student exercise module.
