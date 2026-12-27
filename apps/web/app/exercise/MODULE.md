# Student portal and exercise player module

## Trách nhiệm

Student vào hệ thống bằng student code, xem course/assignment, nộp file hoặc làm interactive exercise.
Vocabulary Check có player riêng tại `app/vocabulary`; không dùng state/autosave của interactive player.

## Route và session

- `/`: student access, course list, assignment list và file-upload flow.
- Course và assignment mới nhất ở trên; assignment và Vocabulary Check có tab riêng. Card Vocabulary Check hiện điểm cao nhất của student.
- `/exercise/[assignmentId]`: bắt đầu/resume interactive attempt.
- Session key: `studentSession`; token ngắn hạn do `/auth/student/access` cấp.

## File upload

- Gửi multipart tới `/assignments/:id/submissions`.
- Hiển thị attempt hiện tại/còn lại và feedback đã publish theo response API.
- Không mở interactive assignment bằng upload form.

## Interactive player

- Start endpoint trả student-safe version, attempt answers, revision và presentation.
- Local answer state scope theo `questionId`; autosave debounce khoảng 1 giây.
- Save gửi toàn bộ answer snapshot + `expectedRevision`.
- Audio upload save trước, rồi upload multipart và cập nhật revision trả về.
- Audio upload chờ autosave hoàn tất; nếu autosave lỗi thì không gửi bản ghi để tránh ghi đè revision.
- Submit có idempotency key; nếu còn activity chưa hoàn tất phải cảnh báo và cho phép quay lại.
- Có nút trở lại assignment ở đầu trang; sau submit thành công tự điều hướng về course.
- Assignment list hiển thị trạng thái attempt; điểm và nhận xét chỉ hiện sau khi teacher publish result.

## Quy tắc renderer

- Dùng presentation IDs để giữ shuffle ổn định.
- Không đánh dấu đúng/sai trước khi submit/publish.
- Reading Cloze submit option ID theo blank ID, không submit text/A-B-C.
- Reading True/False kiểm tra `hasOwnProperty`/sự tồn tại key; `false` là câu đã trả lời.
- Passage render bằng React text/segments, không dùng raw HTML.
- Mobile phải một cột khi cần, không tràn ngang và control dễ chạm.

## File chính

- `apps/web/app/page.tsx`.
- `[assignmentId]/page.tsx`.
- Backend docs: Auth, Courses, Assignments, Submissions, Exercises.
