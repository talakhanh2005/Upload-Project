# Users data module

## Trách nhiệm

`User` là collection chung cho `ADMIN`, `TEACHER`, `STUDENT`, `PARENT`.

## Dữ liệu

- `name`, `role`, `active`, `deletedAt` dùng cho mọi role.
- `email` unique/sparse cho tài khoản credential.
- `credentialHash` mặc định không được select.
- `studentCode` unique/sparse và mặc định không được select.
- `createdByTeacherId` xác định teacher có quyền quản lý hồ sơ student.
- `description` là ghi chú ngắn về student.

## Invariants

- Không trả `credentialHash` qua presenter/API.
- Chỉ select `studentCode` khi service thực sự cần.
- Deactivate dùng `active=false` và `deletedAt`; permanent deletion thuộc Students module.
- Email được chuẩn hóa lowercase; student code lookup không phân biệt hoa thường.

## File chính

- `user.schema.ts`.
- Nghiệp vụ dùng schema này nằm ở Auth, Students, Teachers và Courses.
