# API application module

## Trách nhiệm

NestJS application cung cấp REST API, kết nối MongoDB và ghép các business module.

## Bootstrap

- `src/main.ts`: API prefix `/api`, validation pipe, Helmet/CORS. Package Swagger đã có nhưng bootstrap hiện chưa tạo Swagger document/route.
- `src/app.module.ts`: load environment, Mongo connection và import module.
- `src/health.controller.ts`: `GET /api/health` dùng cho local/deploy monitoring.

## Module graph

- Storage là global module.
- Auth cung cấp JWT/guards cho các module khác.
- Courses và Assignments định nghĩa phạm vi học tập.
- Submissions xử lý file-upload.
- Exercises xử lý interactive assignment.
- Vocabulary xử lý câu hỏi trắc nghiệm luyện tập với phản hồi tức thì và số lần làm không giới hạn.
- Students/Teachers xử lý quản trị user theo role.

## Quy tắc

- Controller mỏng; business rule ở service.
- DTO dùng `class-validator`; global whitelist/transform theo bootstrap hiện tại.
- Mọi query theo ID từ request phải xử lý ObjectId không hợp lệ thành lỗi 4xx phù hợp.
- Module mới phải được import vào `AppModule` và đăng ký schema qua `MongooseModule.forFeature`.
- Không truy cập storage adapter trực tiếp từ business module nếu `StorageService` đã cung cấp abstraction.

## Đọc tiếp

Xem bảng module trong `/AGENTS.md`, sau đó đọc `src/<module>/MODULE.md`.
