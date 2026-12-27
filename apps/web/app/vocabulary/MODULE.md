# Student Vocabulary Check module

## Route

- `/vocabulary/[assignmentId]` mở bài luyện từng câu từ danh sách assignment.

## Luồng

- Dùng `studentSession`, gọi GET student-safe của Vocabulary module.
- Sau khi chọn, gọi POST answer rồi đánh dấu lựa chọn đúng/sai và hiện giải thích.
- Có thể thử lại câu hoặc chuyển câu tiếp. Cuối lượt có thể làm lại toàn bộ không giới hạn.
- Điểm cuối lượt chỉ là thống kê tại client của lần chọn đầu; không lưu lên server.
- Ảnh private được fetch kèm JWT, tạo object URL và revoke khi đổi câu.

## Liên quan

- `app/page.tsx`: assignment card và điều hướng.
- `apps/api/src/vocabulary/MODULE.md`: quyền, dữ liệu và API.
