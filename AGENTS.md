# AI agent guide — Folio

Tài liệu này là điểm đọc đầu tiên cho mọi phiên làm việc với repository. Mục tiêu là hiểu nhanh nghiệp vụ, ranh giới module và nơi cần đọc tiếp mà không phải quét toàn bộ mã nguồn.

## Cách sử dụng tài liệu

1. Luôn đọc file này trước.
2. Xác định module bị tác động trong bảng “Bản đồ module”.
3. Đọc `MODULE.md` của module đó trước khi sửa mã.
4. Nếu thay đổi đi qua nhiều module, đọc tất cả tài liệu tương ứng và kiểm tra các invariants liên module bên dưới.
5. Sau khi thay đổi nghiệp vụ, schema, API, quyền hoặc luồng chính, cập nhật đồng thời file `MODULE.md` liên quan và file này nếu ảnh hưởng toàn hệ thống.

Tài liệu mô tả nghiệp vụ hiện hành; mã nguồn và test vẫn là nguồn xác thực cuối cùng khi có sai khác.

## Tổng quan hệ thống

Folio là nền tảng quản lý lớp học, giao bài và nộp bài cho quản trị viên, giáo viên và học sinh. Monorepo gồm:

- `apps/api`: NestJS 12, MongoDB/Mongoose, JWT và lớp storage.
- `apps/web`: Next.js 16, React 19, các portal Admin/Teacher/Student.
- `docs`: đặc tả API, phân tích và hướng dẫn import.

Ba nhóm assignment đang có luồng riêng:

- `FILE_UPLOAD`: học sinh nộp file; giáo viên review và công bố feedback.
- `INTERACTIVE`: giáo viên thiết kế phiên bản bài tương tác; học sinh làm attempt có autosave; backend tự chấm và giáo viên công bố kết quả.
- `VOCABULARY_CHECK`: giáo viên tạo câu hỏi trắc nghiệm và xuất bản; học sinh luyện từng câu, nhận phản hồi ngay và làm lại không giới hạn.

Enum còn có `MIXED` nhưng chưa có luồng nghiệp vụ hoàn chỉnh. Không giả định `MIXED` đã có đầy đủ UI/luồng nghiệp vụ nếu chưa kiểm tra mã.

## Vai trò và phạm vi quyền

| Vai trò   | Quyền chính                                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------------- |
| `ADMIN`   | Quản lý giáo viên/học sinh toàn hệ thống; truy cập tài nguyên giáo viên; xóa cứng học sinh đã soft-delete.              |
| `TEACHER` | Quản lý course mình sở hữu, roster, assignment, exercise và kết quả; chỉ quản lý hồ sơ học sinh trong phạm vi cho phép. |
| `STUDENT` | Đăng nhập bằng mã học sinh; chỉ xem course đang enroll active; nộp/làm bài của chính mình.                              |
| `PARENT`  | Có enum và credential login, nhưng workflow liên kết/phụ huynh chưa hoàn chỉnh.                                         |

Quy tắc bảo mật quan trọng:

- Guard theo role chỉ là lớp đầu; service phải tiếp tục kiểm tra ownership/enrollment.
- Không trả `answerKey`, đáp án đúng hoặc giải thích cho học sinh trước thời điểm policy cho phép.
- Student JWT chứa `sub`, `role`, `studentId` và hết hạn sau 20 phút.
- Không tin MIME từ client cho nội dung nhạy cảm; audio và ảnh exercise có kiểm tra signature.
- Không commit `.env`, token, credential, private key hay URL có secret.

## Luồng nghiệp vụ toàn hệ thống

### Khởi tạo dữ liệu học tập

1. Admin tạo teacher hoặc teacher đăng nhập bằng tài khoản có sẵn.
2. Admin/teacher tạo hoặc tìm student.
3. Teacher tạo course và enroll student active.
4. Teacher kích hoạt course và tạo assignment.

### Assignment nộp file

1. Teacher cấu hình deadline, cửa sổ mở/đóng, lock và `maxAttempts`.
2. Student upload 1–25 file, tối đa 25 MB/file và 100 MB tổng.
3. API kiểm tra enrollment, trạng thái course/assignment, loại file và số attempt.
4. Storage ghi file trước; database commit sau. Nếu commit lỗi phải dọn file mới.
5. Khi resubmit thành công, submission hiện tại và file cũ được thay thế.
6. Teacher review, lưu feedback nháp và publish feedback.

### Assignment tương tác

1. Teacher tạo assignment `INTERACTIVE`, chỉnh draft bằng revision lạc quan.
2. Validate phải thành công trước khi publish; published version là snapshot bất biến.
3. Student bắt đầu attempt trên active version; presentation/shuffle ổn định theo attempt.
4. Câu trả lời autosave theo revision; request sai revision bị từ chối.
5. Submit chấm tự động, tạo báo cáo lỗi và nhận xét nháp; `READ_ALOUD` cần điểm thủ công. Nếu SMTP được cấu hình, báo cáo được gửi tới email teacher.
6. Teacher xem báo cáo trong review, sửa điểm/nhận xét và chủ động duyệt publish result; student thấy điểm/nhận xét sau publish, và chỉ thấy đáp án nếu assignment cho phép review.

### Vocabulary Check

1. Teacher tạo assignment `VOCABULARY_CHECK`, thêm câu hỏi, 2–6 đáp án và tùy chọn ảnh/giải thích trong bản nháp riêng; có thể preview import `.md` từ câu hỏi hoặc bảng từ–nghĩa rồi lưu draft.
2. Publish sao chép nội dung bản nháp sang bản học sinh thấy. Bản nháp sửa tiếp không tác động đến bản đã xuất bản.
3. Student đang enroll active trong course ACTIVE bắt đầu một Vocabulary Check attempt riêng, chỉ nhận một câu tại một thời điểm. Mỗi câu có tối đa 8 giây, chỉ được chọn một lần; hết giờ tính sai. Phản hồi đúng/sai hiện trong 2 giây rồi tự chuyển câu.
4. Attempt lưu điểm và đáp án từng câu ở backend; khi hoàn tất student có thể xem lại snapshot ở chế độ chỉ đọc và làm lại toàn bộ không giới hạn. Danh sách course hiển thị điểm cao nhất của student. Module không tạo submission hoặc exercise attempt và không có bước teacher duyệt điểm.

### Xóa học sinh

- Soft-delete/ban: đặt inactive, ghi `deletedAt`, đình chỉ enrollment active.
- Restore: kích hoạt lại hồ sơ và khôi phục enrollment bị đình chỉ bởi thao tác xóa.
- Permanent delete: chỉ admin, chỉ sau soft-delete; dọn submission, attempt, asset, enrollment, user và file storage liên quan. Đây là thao tác không thể phục hồi.

## Mô hình dữ liệu chính

| Collection          | Ý nghĩa                                                                        |
| ------------------- | ------------------------------------------------------------------------------ |
| `users`             | Admin, teacher, student, parent; credential và trạng thái tài khoản.           |
| `courses`           | Lớp học thuộc một teacher, có trạng thái `DRAFT/ACTIVE/ENDED`.                 |
| `enrollments`       | Quan hệ course–student và trạng thái active/suspended.                         |
| `assignments`       | Loại bài, thời gian, lock, attempts, policy review và active exercise version. |
| `submissions`       | Bài nộp file hiện tại của một student cho một assignment.                      |
| `exercise_versions` | Draft/published snapshot nội dung bài tương tác.                               |
| `exercise_attempts` | Câu trả lời, presentation, revision, điểm và trạng thái chấm.                  |
| `exercise_assets`   | Ảnh câu hỏi hoặc audio attempt, có owner/course/attempt scope.                 |
| `vocabulary_checks` | Bản nháp và bản xuất bản của Vocabulary Check, cùng revision.                  |
| `vocabulary_attempts` | Snapshot câu hỏi, thời gian, tiến độ và điểm từng lượt Vocabulary Check.     |

## Invariants liên module

- Course ownership quyết định quyền quản lý assignment, submission, exercise và asset.
- Student chỉ thao tác khi có enrollment `active: true` trong course tương ứng.
- Assignment bị soft-delete không được xuất hiện hoặc nhận bài mới.
- `INTERACTIVE` không đi qua `SubmissionsService`; `FILE_UPLOAD` không đi qua exercise player.
- `VOCABULARY_CHECK` không đi qua submissions hoặc exercise attempts; chỉ dùng exercise image asset có kiểm tra course và scan status.
- Vocabulary Check chỉ ghi một lựa chọn cho mỗi câu, chấm điểm và kiểm tra hạn 8 giây ở backend; chỉ lộ đáp án sau khi câu đã khóa. Attempt hoàn tất mới được tính điểm cao nhất.
- Lịch sử Vocabulary Check chỉ lộ đáp án của attempt `COMPLETED` thuộc chính student đang enroll active; vẫn xem được khi cửa sổ làm bài đã đóng.
- Danh sách course và assignment sắp mới nhất trước; Vocabulary Check ở tab riêng trong portal student/teacher.
- Draft exercise có thể đổi; published version đã gắn attempt không được sửa ngược.
- False là đáp án hợp lệ của True/False; phải kiểm tra sự tồn tại key, không dùng truthiness.
- Điểm interactive luôn được tính ở backend từ snapshot version và answer IDs, không nhận điểm/answer key từ client.
- Storage mutation phải có compensating cleanup khi database mutation thất bại.
- File/asset chỉ được stream sau khi kiểm tra owner/enrollment/course ownership và scan status.

## Bản đồ module

| Khu vực                          | Tài liệu cần đọc                                                |
| -------------------------------- | --------------------------------------------------------------- |
| API bootstrap/module graph       | `apps/api/MODULE.md`                                            |
| Auth/JWT/RBAC                    | `apps/api/src/auth/MODULE.md`                                   |
| User contract và enum dùng chung | `apps/api/src/users/MODULE.md`, `apps/api/src/common/MODULE.md` |
| Course và enrollment             | `apps/api/src/courses/MODULE.md`                                |
| Assignment                       | `apps/api/src/assignments/MODULE.md`                            |
| Nộp file và feedback             | `apps/api/src/submissions/MODULE.md`                            |
| Interactive exercise             | `apps/api/src/exercises/MODULE.md`                              |
| Vocabulary Check                 | `apps/api/src/vocabulary/MODULE.md`                             |
| Quản lý học sinh                 | `apps/api/src/students/MODULE.md`                               |
| Quản lý giáo viên                | `apps/api/src/teachers/MODULE.md`                               |
| Local/Drive/Cloudinary storage   | `apps/api/src/storage/MODULE.md`                                |
| Frontend tổng thể                | `apps/web/MODULE.md` và `apps/web/AGENTS.md`                    |
| Admin portal                     | `apps/web/app/admin/MODULE.md`                                  |
| Teacher portal/editor/review     | `apps/web/app/teacher/MODULE.md`                                |
| Student portal/exercise player   | `apps/web/app/exercise/MODULE.md`                               |
| Student Vocabulary Check         | `apps/web/app/vocabulary/MODULE.md`                             |

## Quy ước triển khai

- API prefix là `/api`; health check hiện tại là `GET /api/health`. Package Swagger đã có nhưng `main.ts` chưa cấu hình route tài liệu runtime, vì vậy không giả định `/docs` tồn tại.
- Controllers nhận DTO và role guard; business rule và ownership nằm trong service.
- Mongo schema dùng soft-delete nơi nghiệp vụ yêu cầu; không hard-delete ngoài luồng admin xác định.
- Web lưu session hiện tại trong `sessionStorage`: `teacherSession`, `adminSession`, `studentSession` tùy portal.
- Khi sửa Next.js, đọc `apps/web/AGENTS.md` và tài liệu Next 16 trong `node_modules/next/dist/docs/` phù hợp.
- Ưu tiên mở rộng contract hiện tại, không tạo luồng song song cho cùng một nghiệp vụ.

## Kiểm thử tối thiểu

Sau thay đổi backend/frontend:

```bash
npm test
npm run build
npm run lint
```

Test quan trọng nằm cạnh module (`*.spec.ts`). Với thay đổi authorization, grading, attempt, import hoặc deletion, bổ sung regression test cho invariant liên quan.

## Tài liệu bổ sung

- `PROJECT_OVERVIEW.md`: tổng quan vận hành/deploy.
- `docs/api.md`: hợp đồng API chi tiết.
- `docs/HUONG_DAN_TAO_BAI_TAP_IMPORT_MD.md`: import exercise JSON cũ.
- `docs/HUONG_DAN_IMPORT_READING.md`: import Reading Cloze/True-False.
- `system-analysis-en.md`: phân tích nền ban đầu; có thể chứa yêu cầu chưa triển khai.
