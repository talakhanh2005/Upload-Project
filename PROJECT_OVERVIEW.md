# Tổng quan dự án Folio

## 1. Mục tiêu

Folio là hệ thống quản lý lớp học và nộp bài dành cho giáo viên, học sinh và quản trị viên. Hệ thống hỗ trợ ba loại assignment:

- **File upload**: học sinh nộp ảnh, PDF, tài liệu Office hoặc văn bản.
- **Interactive exercise**: bài tập tương tác gồm multiple choice, điền chỗ trống, ghép ảnh, sắp xếp câu và đọc thành tiếng.
- **Vocabulary Check**: bài luyện trắc nghiệm từng câu, có thời gian và lưu điểm cao nhất.

Giáo viên có thể kèm ảnh vào câu hỏi Vocabulary Check; học sinh nhận phản hồi tức thì và làm lại toàn bộ không giới hạn.

Mục tiêu hiện tại là cung cấp một luồng đơn giản: quản trị viên tạo giáo viên, giáo viên tạo hoặc tìm học sinh, tổ chức course và assignment, học sinh làm bài, sau đó giáo viên chấm và công bố phản hồi.

## 2. Kiến trúc kỹ thuật

| Thành phần | Công nghệ | Vai trò |
| --- | --- | --- |
| Frontend | Next.js 16, React 19, TypeScript | Giao diện student, teacher và admin |
| Backend | NestJS 12, TypeScript | REST API, phân quyền và business logic |
| Database | MongoDB, Mongoose | Lưu user, course, enrollment, assignment, submission và attempt |
| File storage | Local hoặc Google Drive | Lưu bài upload và audio |
| Image storage | Cloudinary khi được cấu hình | Lưu ảnh dùng trong interactive exercise |
| Production frontend | Vercel | Build và phục vụ ứng dụng Next.js |
| Production API | Render | Chạy NestJS API |

Monorepo sử dụng npm workspaces:

```text
apps/
├── api/   # NestJS API
└── web/   # Next.js frontend
docs/      # Tài liệu API và phân tích
```

## 3. Vai trò và quyền

### Học sinh

- Đăng nhập bằng student ID, không cần mật khẩu.
- Xem các course đang được enroll.
- Xem assignment và trạng thái nộp bài.
- Nộp hoặc làm lại bài trong giới hạn attempt do giáo viên cấu hình.
- Làm interactive exercise với autosave.
- Ghi âm câu đọc thành tiếng.
- Quay lại danh sách assignment sau khi hoàn tất.
- Xem phản hồi khi giáo viên đã publish.
- Luyện Vocabulary Check theo từng câu, xem điểm cao nhất và làm lại toàn bộ không giới hạn.

### Giáo viên

- Đăng nhập bằng email và mật khẩu.
- Tìm kiếm toàn bộ học sinh trên hệ thống.
- Nhận diện học sinh do mình tạo bằng nhãn và màu riêng.
- Chỉ sửa, ban hoặc restore hồ sơ học sinh do mình tạo.
- Enroll học sinh đang active vào course của mình.
- Tạo, sửa, archive course và quản lý roster.
- Tạo file-upload assignment hoặc interactive assignment.
- Tạo và publish Vocabulary Check trong tab riêng.
- Cấu hình tối đa 1–10 attempts khi tạo hoặc sau khi tạo assignment.
- Xây dựng, validate và publish interactive exercise.
- Xem bài nộp, tải file, chấm bài và publish feedback/result.

### Quản trị viên

- Quản lý danh sách giáo viên và học sinh toàn hệ thống.
- Tạo, deactivate, restore và reset mật khẩu giáo viên.
- Ban học sinh bằng soft delete; enrollment đang active sẽ bị đình chỉ.
- Restore học sinh bị ban và khôi phục enrollment đã đình chỉ.
- Xoá cứng học sinh đã bị ban sau bước xác nhận thứ hai.
- Khi xoá cứng, hệ thống dọn user, enrollment, submission, interactive attempt, Vocabulary Check attempt, asset và file lưu trữ liên quan.

## 4. Luồng nghiệp vụ chính

### File-upload assignment

1. Giáo viên tạo assignment, deadline và số attempt.
2. Học sinh chọn file và submit.
3. API kiểm tra course, thời gian mở/đóng, dung lượng, MIME và attempt còn lại.
4. File được lưu vào storage trước khi submission được commit.
5. Nếu commit lỗi, file mới được dọn; nếu thành công, file của attempt trước được xoá.
6. Giáo viên review và publish feedback.

Giới hạn mặc định:

- Tối đa 25 file.
- Tối đa 25 MB mỗi file.
- Tối đa 100 MB tổng dung lượng.
- Assignment mới mặc định có 1 attempt.

### Interactive assignment

1. Giáo viên tạo assignment và mở question builder.
2. Draft được lưu theo revision để phát hiện xung đột chỉnh sửa.
3. Khi publish, hệ thống validate nội dung và đóng băng một exercise version.
4. Học sinh bắt đầu attempt; thứ tự câu trả lời được shuffle ổn định theo attempt.
5. Câu trả lời autosave theo revision.
6. Khi submit, câu tự động được chấm; câu đọc thành tiếng chuyển sang trạng thái cần giáo viên review.
7. Giáo viên hoàn tất điểm thủ công và publish result.

### Audio đọc thành tiếng

- Browser ghi âm bằng `MediaRecorder`.
- Backend nhận WebM, MP4/M4A, Ogg, WAV hoặc MP3.
- Loại file được xác định bằng signature bytes thay vì chỉ tin MIME từ browser.
- Sai số tối đa 0,75 giây được chấp nhận ở ngưỡng thời lượng do timer của browser.
- Với Google Workspace delegation, upload dùng email của giáo viên sở hữu course để chọn đúng Drive.

## 5. Mô hình dữ liệu chính

- `users`: admin, teacher, student, parent; trạng thái active và deletedAt.
- `courses`: thông tin lớp, giáo viên sở hữu và trạng thái.
- `enrollments`: quan hệ student–course và trạng thái đình chỉ.
- `assignments`: loại bài, deadline, trạng thái khoá, giới hạn file và maxAttempts.
- `submissions`: bài upload hiện tại, attemptNumber, file và feedback.
- `exercise_versions`: draft/published content theo version.
- `exercise_attempts`: câu trả lời, revision, điểm và trạng thái chấm.
- `exercise_assets`: ảnh hoặc audio riêng tư liên quan đến course/attempt.

## 6. API và bảo mật

- JWT được dùng cho mọi endpoint riêng tư.
- Role guard giới hạn quyền theo ADMIN, TEACHER, STUDENT và PARENT.
- Service kiểm tra ownership của course/assignment bên cạnh role guard.
- Student JWT có thời hạn 20 phút.
- Password được hash bằng bcrypt.
- Helmet và CORS được cấu hình trong API bootstrap.
- API documentation chi tiết nằm tại `docs/api.md` và Swagger `/docs`.

## 7. Chạy local

Yêu cầu Node.js 22 và MongoDB:

```bash
cp .env.example .env
docker compose up -d mongo
npm install
npm run seed --workspace @upload/api
npm run dev
```

- Web: `http://localhost:3000`
- API: `http://localhost:4000/api`
- Swagger: `http://localhost:4000/docs`

## 8. Kiểm thử và chất lượng

```bash
npm test
npm run build
npm run lint
```

Test hiện bao phủ authorization, course lifecycle, student deletion, submission policy, attempt limit, exercise validation và audio signature detection. Trước mỗi release cần chạy đủ test, build và lint cho cả hai workspace.

## 9. Deploy

- Branch `main` là production.
- Push lên `main` tự động trigger API trên Render và frontend trên Vercel.
- Frontend đọc `NEXT_PUBLIC_API_URL` từ Vercel production environment.
- API đọc MongoDB, JWT, storage và Cloudinary secrets từ Render environment.
- Production API hiện tại: `https://upload-project-38cr.onrender.com`.
- Health endpoint: `/health`; API prefix: `/api`.

Không commit `.env`, token, credential hoặc private key vào Git.

## 10. Giới hạn hiện tại

- Submission file-upload chỉ giữ bản nộp hiện tại; file attempt cũ được thay thế, dù `attemptNumber` vẫn được theo dõi.
- Local E2E cần Docker/MongoDB đang chạy.
- Parent workflow, notification worker, audit log và malware scanner production chưa hoàn chỉnh.
- Việc xoá cứng là không thể hoàn tác và chỉ dành cho admin.

