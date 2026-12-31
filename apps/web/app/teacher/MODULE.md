# Teacher frontend module

## Trách nhiệm

Teacher portal quản lý course, roster, assignment, submissions, interactive editor và grading.

## Route

- `/teacher`: login và dashboard course/assignment/student.
- Course và assignment mới nhất ở trên; Vocabulary Check có tab riêng khỏi bài upload file/interactive.
- `/teacher/exercises/[assignmentId]`: visual editor, import, validate, save draft, publish.
- `/teacher/exercises/[assignmentId]/review`: danh sách attempt, xem câu trả lời, chấm read-aloud và publish result.
- `/teacher/vocabulary/[assignmentId]`: tạo/sửa câu hỏi trắc nghiệm, upload ảnh, lưu draft và publish Vocabulary Check.

## Session và quyền

- Session key: `teacherSession`.
- Teacher chỉ thao tác course mình sở hữu; admin có endpoint tương đương nhưng portal này thiết kế cho teacher.
- UI dùng `canManage` từ student API để bật/tắt thao tác hồ sơ.

## Interactive editor

- State được chuẩn hóa qua `lib/exercise-builder.ts`.
- Save gửi `expectedRevision`; conflict phải reload/hiển thị thay vì ghi đè im lặng.
- Publish luôn save rồi validate ở backend; published version là snapshot.
- Import MD/TXT chỉ đưa vào draft sau preview hợp lệ.
- Reading Cloze tự đồng bộ marker–blank; xóa marker có xác nhận.
- Reading True/False hỗ trợ thêm/sửa/xóa/sắp xếp statement và chọn đáp án boolean.

## Review

- Teacher xem answer payload cùng snapshot version.
- Auto points không sửa ở client.
- Manual points chỉ dành cho tổng read-aloud và không vượt max.
- Nhận xét interactive được lưu nháp cùng bước chấm và công bố cùng result.
- Trang review hiện báo cáo lỗi từng câu và trạng thái gửi email; nhận xét nháp được tạo khi student submit. Giáo viên cần lưu mọi chỉnh sửa trước khi duyệt publish.
- Chỉ publish khi grading status sẵn sàng.
- Audio private phải fetch kèm token và revoke object URL.

## Vocabulary Check

- Draft có `revision` lạc quan; publish mới cập nhật bản học sinh thấy.
- Mỗi câu có 2–6 lựa chọn và đúng một đáp án. Có thể thêm ảnh từ exercise asset cùng course và giải thích sau khi chọn.
- Editor nhận file `.md` tối đa 1 MiB, preview câu hỏi từ checkbox hoặc bảng từ–nghĩa, rồi thêm vào draft đang mở. Giáo viên vẫn cần Save draft và Publish.
- Không có giới hạn attempt, review chấm điểm hoặc feedback publish cho loại này.

## File chính

- `page.tsx`.
- `exercises/[assignmentId]/page.tsx`.
- `exercises/[assignmentId]/review/page.tsx`.
- `apps/web/lib/exercise-builder.ts`.
- Backend docs: Courses, Assignments, Submissions, Exercises, Students.
