# Common domain module

## Trách nhiệm

`domain.ts` định nghĩa vocabulary dùng xuyên backend: role, trạng thái course/assignment/editor/attempt/grading, loại câu hỏi và `JwtPrincipal`.

## Quy tắc

- Thêm enum mới phải kiểm tra mọi switch/router ở API, web, validation, grading và test.
- Không đổi giá trị string enum đã lưu nếu chưa có migration tương thích MongoDB.
- `JwtPrincipal.sub` là user ID; student token còn có `studentId`.
- `MIXED` tồn tại trong enum nhưng không đồng nghĩa mọi luồng đã hỗ trợ đầy đủ.
- `VOCABULARY_CHECK` là assignment kind riêng với module Vocabulary; không dùng ExerciseQuestionType hay exercise attempt.

## File chính

- `domain.ts`: contract enum và principal.
- Các consumer lớn: auth, courses, assignments, submissions, exercises và frontend types.
