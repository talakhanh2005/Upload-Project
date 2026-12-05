# Admin portal module

## Trách nhiệm

`/admin` là giao diện quản trị teacher và student toàn hệ thống.

## Luồng chính

- Đăng nhập credential qua `/auth/login`, yêu cầu user role ADMIN.
- Lưu `adminSession` trong `sessionStorage`.
- Quản lý teacher: list, create, edit, deactivate, restore, reset password và xem Drive status.
- Quản lý student: list, create, ban, restore và permanent delete sau xác nhận mạnh.

## Invariants UI

- Permanent delete chỉ hiện/cho phép sau soft-delete và phải nêu rõ không thể phục hồi.
- Không hiển thị temporary password cũ; chỉ gửi password mới khi admin chủ động reset.
- Hiển thị lỗi API thay vì giả định mutation thành công.
- Drive status chỉ là trạng thái cấu hình, không thay thế kiểm tra storage health.

## File chính

- `page.tsx`: toàn bộ portal hiện tại.
- Backend: `teachers/MODULE.md`, `students/MODULE.md`, `auth/MODULE.md`.
