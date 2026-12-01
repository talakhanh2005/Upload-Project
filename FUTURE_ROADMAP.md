# Gợi ý hướng phát triển tương lai

## Ưu tiên 1 — An toàn và vận hành production

### Quét malware và quarantine

Thêm bước kiểm tra content signature, antivirus và khu vực quarantine trước khi file được đánh dấu `CLEAN`. Không cho phép tải file khi scan chưa hoàn tất.

### Audit log bất biến

Ghi lại actor, action, target, thời gian, IP và metadata cho các thao tác quan trọng như ban/xoá học sinh, thay đổi điểm, publish bài và reset mật khẩu.

### Rate limiting và chống abuse

Áp dụng rate limit riêng cho login, student-code access, upload, audio và download. Bổ sung lockout ngắn hạn khi dò student ID hoặc mật khẩu.

### Backup và quy trình phục hồi

Thiết lập backup MongoDB, kiểm tra restore định kỳ và quy định retention cho file Google Drive/Cloudinary. Tạo runbook rollback cho API và frontend.

## Ưu tiên 2 — Hoàn thiện nghiệp vụ học tập

### Lịch sử đầy đủ của từng attempt

Thay vì thay thế file-upload submission, tạo collection `submission_attempts` để giữ toàn bộ phiên bản, file, timestamp và feedback theo từng lượt. Giáo viên có thể so sánh tiến bộ giữa các lần nộp.

### Ngân hàng câu hỏi

Cho phép giáo viên lưu câu hỏi thành template, gắn tag/chủ đề/độ khó, tìm kiếm và tái sử dụng giữa nhiều course.

### Rubric và chấm điểm chi tiết

Tạo rubric nhiều tiêu chí, hỗ trợ điểm lẻ, comment theo tiêu chí, chấm hàng loạt và export gradebook.

### Deadline linh hoạt

Hỗ trợ gia hạn cho từng học sinh, attempt bổ sung, late penalty, grace period và timezone theo trường học.

### Parent portal

Hoàn thiện liên kết phụ huynh–học sinh, dashboard tiến độ, phản hồi đã publish và tùy chọn thông báo.

## Ưu tiên 3 — Trải nghiệm người dùng

### Dashboard tiến độ

Hiển thị tỷ lệ hoàn thành, assignment sắp đến hạn, attempt còn lại, điểm trung bình và xu hướng tiến bộ cho từng vai trò.

### Accessibility và đa ngôn ngữ

Kiểm tra WCAG 2.2 AA, keyboard navigation, screen reader, contrast, transcript audio; bổ sung i18n tiếng Việt/Anh thay vì hard-code chuỗi UI.

### Upload bền vững

Thêm resumable/chunked upload, retry theo phần, checksum và trạng thái upload nền để hỗ trợ mạng trường học không ổn định.

### Audio nâng cao

Thêm waveform, kiểm tra microphone trước khi ghi, pause/resume, playback speed, transcript và cảnh báo tiếng quá nhỏ hoặc quá ồn.

## Ưu tiên 4 — Tự động hoá và tích hợp

### Notification service

Tách worker xử lý email/push notification cho deadline, bài đã chấm, course invitation và cảnh báo vận hành. Dùng queue để retry an toàn.

### Import/export

Hỗ trợ CSV roster, export điểm Excel/PDF, import câu hỏi chuẩn QTI và tích hợp Google Classroom/Microsoft Teams khi cần.

### Analytics dành cho giáo viên

Phân tích câu hỏi có tỷ lệ sai cao, thời gian làm bài, pattern bỏ câu và so sánh kết quả giữa các attempt mà không làm lộ dữ liệu không cần thiết.

## Ưu tiên 5 — Kiến trúc và khả năng mở rộng

### Tách xử lý file khỏi API request

Đưa scan, chuyển đổi định dạng, tạo thumbnail và notification sang background jobs. API trả trạng thái processing và client theo dõi qua polling hoặc realtime.

### Object storage chuyên dụng

Đánh giá S3-compatible storage với signed URL, lifecycle policy và CDN cho quy mô lớn; giữ abstraction `StorageAdapter` để migration không ảnh hưởng business logic.

### Observability

Thêm structured logging, error tracking, tracing, metrics về latency/error/upload failure, dashboard và alert theo SLO.

### Test automation

Xây dựng E2E Playwright chạy với database tách biệt trong CI, tạo fixture cho ba role, test upload/audio bằng file mẫu và kiểm tra migration trước deploy.

## Lộ trình đề xuất

### Giai đoạn 1 — Production hardening

1. Malware scanning và quarantine.
2. Audit log và rate limiting.
3. Backup/restore và monitoring.
4. E2E CI cho các luồng đăng nhập, nộp bài và xoá mềm/cứng.

### Giai đoạn 2 — Learning workflow

1. Lịch sử attempt đầy đủ.
2. Rubric và gradebook.
3. Gia hạn deadline theo học sinh.
4. Parent portal và notification worker.

### Giai đoạn 3 — Scale và integrations

1. Background jobs và resumable uploads.
2. Question bank và analytics.
3. Object storage/CDN.
4. Google Classroom, Teams và chuẩn QTI.

Mỗi giai đoạn nên có migration plan, feature flag, tiêu chí nghiệm thu, dashboard theo dõi và phương án rollback trước khi bật cho toàn bộ người dùng.
