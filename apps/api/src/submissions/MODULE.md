# Submissions module

## Trách nhiệm

Xử lý bài nộp file, resubmission, review, feedback và stream file có phân quyền.

## Luồng submit

1. Chỉ student có enrollment active và assignment không phải `INTERACTIVE`.
2. `submission.policy.ts` kiểm tra course/assignment đang mở, lock, file count/type/size.
3. Tính attempt kế tiếp; từ chối nếu vượt `maxAttempts`.
4. Upload tất cả file qua StorageService.
5. Commit submission theo điều kiện tránh race attempt.
6. Nếu upload/commit lỗi, dọn file mới; nếu thành công, dọn file attempt cũ.

## Giới hạn

- 1–25 file.
- 25 MB mỗi file; 100 MB tổng theo policy.
- MIME allowlist nằm trong `submission.policy.ts`.
- Submission hiện chỉ giữ bản nộp mới nhất cho cặp assignment–student.

## API chính

- `POST /assignments/:id/submissions`
- `GET /assignments/:id/my-submission`
- `GET /assignments/:id/submissions`
- `POST /submissions/:id/review`
- `PUT /submissions/:id/feedback`
- `POST /submissions/:id/feedback/publish`
- `GET /files/:submissionId/:index/content`

## Invariants

- Feedback chỉ được client công khai sau `PUBLISHED`; workflow Parent hiện chưa hoàn chỉnh và không được giả định là đã có endpoint đầy đủ.
- Stream file yêu cầu owner student còn enrollment active, teacher sở hữu course hoặc admin.
- Chỉ file `ScanStatus.CLEAN` được mở.
- Mọi mutation storage cần cleanup bù trừ.

## File chính

- `submissions.service.ts`, `submissions.controller.ts`.
- `submission.schema.ts`, `submission.policy.ts`.
- `submission.policy.spec.ts`.
