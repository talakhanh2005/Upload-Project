# Vocabulary module

## Trách nhiệm

Quản lý nội dung và phản hồi tức thì cho assignment `VOCABULARY_CHECK`, tách khỏi Submissions và Exercises attempts.

## Dữ liệu và quyền

- `vocabulary_checks` lưu `draftQuestions`, `publishedQuestions`, `revision`, `publishedRevision` theo một assignment.
- Teacher sở hữu course hoặc admin mới được xem/sửa/publish draft. Save dùng `expectedRevision`; publish yêu cầu câu hỏi hợp lệ.
- Student phải enroll active, course ACTIVE, assignment đã publish và đang mở. GET chỉ trả tiêu đề, ảnh và lựa chọn; POST answer trả đúng/sai, đáp án đúng và giải thích cho câu được chọn.
- Student có thể làm lại không giới hạn. Không lưu lượt làm, điểm hoặc lịch sử chọn đáp án.
- Ảnh dùng exercise asset hiện có, phải thuộc cùng course và `CLEAN`. Stream vẫn qua endpoint có kiểm tra quyền.

## API

- `GET/PUT /assignments/:id/vocabulary/draft`
- `POST /assignments/:id/vocabulary/publish`
- `GET /assignments/:id/vocabulary`
- `POST /assignments/:id/vocabulary/answer`

## File chính

- `vocabulary.schema.ts`, `vocabulary.dto.ts`, `vocabulary.validation.ts`.
- `vocabulary.service.ts`, `vocabulary.controller.ts`, `vocabulary.module.ts`.
- `vocabulary.service.spec.ts`.
