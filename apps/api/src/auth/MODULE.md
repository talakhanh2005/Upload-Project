# Auth module

## Trách nhiệm

Xác thực credential cho admin/teacher/parent, cấp mã truy cập ngắn hạn cho student, đổi mật khẩu và cung cấp JWT/role guards.

## Luồng

- `POST /auth/login`: email + password; chỉ user active thuộc ADMIN/TEACHER/PARENT.
- `POST /auth/student/access`: student code; tìm không phân biệt hoa thường; token hết hạn 20 phút.
- `POST /auth/change-password`: ADMIN/TEACHER, cần mật khẩu hiện tại và mật khẩu mới khác mật khẩu cũ.

## Invariants bảo mật

- Password hash bằng bcrypt cost 12.
- `credentialHash` chỉ select trong service xác thực.
- Student không dùng password trong luồng hiện tại.
- `RolesGuard` chỉ kiểm tra role; ownership và enrollment vẫn phải kiểm tra trong service đích.
- Route riêng tư phải dùng cả `JwtAuthGuard` và `RolesGuard` khi có `@Roles`.

## File chính

- `auth.controller.ts`: endpoint.
- `auth.service.ts`: xác thực và ký token.
- `guards.ts`, `jwt.strategy.ts`, `current-user.ts`: guard/principal.
- `auth.dto.ts`: validation input.

## Phụ thuộc

Users schema, JWT config và enum Role.
