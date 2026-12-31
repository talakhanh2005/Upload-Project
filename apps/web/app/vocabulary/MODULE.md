# Student Vocabulary Check module

## Route

- `/vocabulary/[assignmentId]` mở bài luyện từng câu từ danh sách assignment.

## Luồng

- Dùng `studentSession`, gọi POST start/resume để nhận đúng một câu hiện tại và thời hạn do server cấp.
- Mỗi câu có tối đa 8 giây; một lựa chọn được ghi một lần. Hết giờ tự gửi answer trống. Hiện đúng/sai và giải thích trong 2 giây rồi tự gọi next.
- Cuối lượt hiện điểm và điểm cao nhất lưu tại server; có thể làm lại toàn bộ không giới hạn.
- `/vocabulary/[assignmentId]/history` liệt kê các lượt hoàn tất và đáp án từng câu từ snapshot ở chế độ chỉ đọc. Cho phép mở từ course card và màn kết quả.
- Ảnh private được fetch kèm JWT, tạo object URL và revoke khi đổi câu.

## Liên quan

- `app/page.tsx`: assignment card và điều hướng.
- `apps/api/src/vocabulary/MODULE.md`: quyền, dữ liệu và API.
