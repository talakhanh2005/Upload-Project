# Vocabulary module

## Trách nhiệm

Quản lý nội dung và phản hồi tức thì cho assignment `VOCABULARY_CHECK`, tách khỏi Submissions và Exercises attempts.

## Dữ liệu và quyền

- `vocabulary_checks` lưu `draftQuestions`, `publishedQuestions`, `revision`, `publishedRevision` theo một assignment.
- `vocabulary_attempts` lưu snapshot câu hỏi khi bắt đầu, câu hiện tại, pha QUESTION/FEEDBACK, thời hạn, điểm và trạng thái. Mỗi student chỉ có một attempt đang làm trên một assignment; sau khi hoàn tất có thể tạo attempt mới không giới hạn.
- Teacher sở hữu course hoặc admin mới được xem/sửa/publish draft. Save dùng `expectedRevision`; publish yêu cầu câu hỏi hợp lệ.
- Student phải enroll active, course ACTIVE, assignment đã publish và đang mở. GET chỉ trả metadata; start/resume chỉ trả một câu hiện tại, không lộ đáp án đúng trước khi trả lời.
- Mỗi câu có 8 giây tính theo đồng hồ server. Một câu chỉ nhận một lựa chọn, hết giờ tính sai; phản hồi đúng/sai và giải thích hiện trong 2 giây trước khi chuyển tiếp. Client gửi `questionId` để câu trả lời trễ không áp vào câu sau; revision của attempt chặn ghi kép.
- Điểm được tính ở server. Điểm cao nhất theo tỷ lệ đúng của các attempt hoàn tất (hòa thì ưu tiên số câu đúng) được trả về cho màn hình course. Student có thể làm lại toàn bộ sau khi hoàn tất.
- Ảnh dùng exercise asset hiện có, phải thuộc cùng course và `CLEAN`. Stream vẫn qua endpoint có kiểm tra quyền.

## API

- `GET/PUT /assignments/:id/vocabulary/draft`
- `POST /assignments/:id/vocabulary/publish`
- `GET /assignments/:id/vocabulary`
- `POST /assignments/:id/vocabulary/attempts`
- `GET /vocabulary-attempts/:id`
- `POST /vocabulary-attempts/:id/answer` với `questionId` và `choiceId` tùy chọn khi hết giờ
- `POST /vocabulary-attempts/:id/next`
- `GET /courses/:courseId/vocabulary/best-scores`

## File chính

- `vocabulary.schema.ts`, `vocabulary-attempt.schema.ts`, `vocabulary.dto.ts`, `vocabulary.validation.ts`.
- `vocabulary.service.ts`, `vocabulary.controller.ts`, `vocabulary.module.ts`.
- `vocabulary.service.spec.ts`.
