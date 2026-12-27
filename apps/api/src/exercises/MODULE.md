# Exercises module

## Trách nhiệm

Toàn bộ vòng đời interactive exercise: draft/version, import, validation, publish, student attempt/autosave, asset/audio, grading và result publication.

## Loại câu hỏi

- `MULTIPLE_CHOICE`: một option đúng.
- `FILL_BLANK`: nhập text theo marker `[[id]]`, hỗ trợ normalize.
- `IMAGE_MATCH`: ghép image ID với label ID.
- `SENTENCE_ORDER`: thứ tự block phải khớp toàn bộ.
- `READ_ALOUD`: ghi âm, giáo viên chấm thủ công.
- `READING_CLOZE`: passage có marker, mỗi blank đúng 3 option và chấm theo option ID.
- `READING_TRUE_FALSE`: passage + statements, đáp án boolean; `false` không phải câu bỏ trống.

## Vòng đời version

1. `draftFor()` lấy draft hiện tại hoặc tạo version draft mới từ version gần nhất.
2. Update draft dùng `expectedRevision`; sai revision trả conflict.
3. `validateExercise()` kiểm tra contract theo type.
4. Publish đổi draft thành `PUBLISHED`, tạo `contentHash`, gắn `assignment.activeExerciseVersionId`.
5. Attempt luôn trỏ vào `exerciseVersionId`; sửa đề sau đó không làm đổi kết quả cũ.

## Import

- Parser cũ: front matter + các block JSON `````exercise``.
- Reading parser: một hoặc nhiều block `## Exercise: READING_CLOZE|READING_TRUE_FALSE`.
- Preview chỉ parse/validate, chưa ghi database.
- Commit chỉ thực hiện khi toàn bộ file hợp lệ; không partial import.
- Hỗ trợ UTF-8 BOM, LF/CRLF; file DTO tối đa 1 MiB.

## Student attempt

- Chỉ student enroll active; start cần assignment/course đang mở và còn attempt.
- Presentation/shuffle sinh ổn định theo seed attempt và lưu trong attempt.
- `saveAnswers` dùng revision, question ID unique và validation payload theo type.
- Submit dùng snapshot version, chấm ở backend, tạo báo cáo lỗi theo từng ý và nhận xét nháp; đánh dấu `NEEDS_REVIEW` nếu có `READ_ALOUD`.
- Báo cáo chỉ dành cho teacher/admin trong review. Khi `SMTP_HOST` và `SMTP_FROM` được cấu hình, hệ thống gửi báo cáo tới email teacher; lỗi gửi mail không làm hỏng submit và trạng thái gửi hiển thị trong review.
- Câu bỏ trống được 0; mỗi sub-item chia đều điểm của question.

## An toàn dữ liệu

- `sanitizeQuestions()` loại `answerKey`, `explanation`, `grading` khỏi student payload.
- Image-match được chuyển từ pairs chứa label sang hai danh sách student-safe.
- Reading content chỉ chứa passage/options/statements; đáp án ở `answerKey`.
- Result chỉ trả answer key khi đã publish và assignment bật `allowAnswerReview`.
- Điểm và nhận xét giáo viên chỉ được trả cho student sau khi result đã publish.
- Asset/audio phải được kiểm tra ownership, enrollment và file signature.
- Course image assets còn được Vocabulary Check dùng cho ảnh câu hỏi; module Vocabulary kiểm tra ảnh cùng course và `CLEAN` trước khi lưu/publish, còn stream dùng endpoint bảo vệ hiện tại.

## Trạng thái chấm

- Không có câu manual: sau submit là `READY_TO_PUBLISH`.
- Có read-aloud: `NEEDS_REVIEW`; teacher nhập manual points rồi thành `READY_TO_PUBLISH`.
- Teacher publish result -> `PUBLISHED`.
- Teacher duyệt báo cáo, có thể sửa nhận xét nháp và lưu điểm trước khi publish.

## File chính

- `exercises.service.ts`, `exercises.controller.ts`.
- `exercise-version.schema.ts`, `exercise-attempt.schema.ts`, `exercise-asset.schema.ts`.
- `exercise.types.ts`, `exercise.validation.ts`, `exercise.grading.ts`.
- `exercise-import.parser.ts`.
- `exercise.validation.spec.ts`, `exercise-report.spec.ts`, `audio-signature.spec.ts`.

## Frontend liên quan

- Editor: `apps/web/app/teacher/exercises/[assignmentId]/page.tsx`.
- Review: `apps/web/app/teacher/exercises/[assignmentId]/review/page.tsx`.
- Player: `apps/web/app/exercise/[assignmentId]/page.tsx`.
- Đọc thêm `apps/web/app/teacher/MODULE.md` và `apps/web/app/exercise/MODULE.md`.
