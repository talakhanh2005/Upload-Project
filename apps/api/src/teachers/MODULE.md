# Teachers module

## Trách nhiệm

Admin quản lý tài khoản giáo viên và xem trạng thái tích hợp Google Drive của từng tài khoản.

## Quyền và API

Toàn bộ controller yêu cầu `ADMIN`:

- `GET/POST /teachers`
- `PATCH/DELETE /teachers/:id`
- `POST /teachers/:id/restore`
- `POST /teachers/:id/reset-password`
- `GET /teachers/drive-policy`

## Nghiệp vụ

- Email chuẩn hóa lowercase và unique.
- Tạo/reset password hash bằng bcrypt cost 12.
- Deactivate là soft-delete tài khoản teacher; không tự xóa course/dữ liệu lịch sử.
- Restore yêu cầu account đã bị deactivate.
- Drive policy có ba trạng thái vận hành: Workspace delegation, shared OAuth Drive, hoặc unconfigured.
- Với Workspace delegation, teacher ngoài domain được báo `OAUTH_REQUIRED`; trong domain là `MANAGED`.

## Invariants

- Không trả credential hash.
- Không xóa course/assignment khi deactivate teacher nếu chưa có nghiệp vụ chuyển ownership.
- Thay đổi Drive policy phải đồng bộ với Storage module và biến môi trường deploy.

## File chính

- `teachers.service.ts`, `teachers.controller.ts`, `teachers.dto.ts`.
