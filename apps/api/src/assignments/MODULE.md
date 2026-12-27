# Assignments module

## Trách nhiệm

Quản lý metadata và policy chung của bài tập trong course. Nội dung nộp file nằm ở Submissions; nội dung tương tác nằm ở Exercises.

## Dữ liệu quan trọng

- `kind`: `FILE_UPLOAD`, `INTERACTIVE`, `VOCABULARY_CHECK` hoặc `MIXED` (chưa triển khai).
- Deadline, `opensAt`, `closesAt`, `isManuallyLocked` quyết định có nhận bài hay không.
- `maxAttempts` giới hạn 1–10.
- `deleted` là soft-delete.
- `editorStatus` và `activeExerciseVersionId` nối với interactive exercise.
- `allowAnswerReview` quyết định student có thấy đáp án sau khi result được publish.

## API chính

- `GET/POST /courses/:courseId/assignments`
- `PATCH/DELETE /assignments/:id`

## Invariants

- Teacher mutation cần ownership course; admin được phép toàn hệ thống.
- Student chỉ list assignment của course đang enroll active.
- Danh sách assignment sắp theo thời điểm tạo giảm dần, `_id` giảm dần khi trùng thời điểm, để bài mới nằm trên.
- Assignment soft-deleted không được nhận submission/attempt mới.
- Đổi `maxAttempts` không được làm mất lịch sử; service phải kiểm tra giá trị hợp lệ.
- Interactive assignment chỉ hoạt động khi có published version active.
- Vocabulary Check chỉ mở cho student sau khi publish; `maxAttempts` không áp dụng cho luồng luyện tập này.

## File chính

- `assignment.schema.ts`, `assignments.dto.ts`.
- `assignments.service.ts`, `assignments.controller.ts`.
- `assignments.service.spec.ts`.
