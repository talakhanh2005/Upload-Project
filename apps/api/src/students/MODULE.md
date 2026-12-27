# Students module

## Trách nhiệm

Tìm kiếm/tạo học sinh, phân quyền quản lý hồ sơ, ban/restore và xóa cứng toàn bộ dữ liệu học sinh.

## Quyền

- Admin xem và quản lý mọi student.
- Teacher có thể tìm student toàn hệ thống để enroll.
- Teacher quản lý được student do mình tạo (`createdByTeacherId`) hoặc legacy student không có creator nhưng đã liên quan tới course của mình theo rule trong service.
- Chỉ admin được permanent delete.

## Luồng

- Create sinh student code unique và lưu creator teacher nếu người tạo là teacher.
- Soft-delete đặt inactive/deletedAt và đình chỉ enrollment active bằng cờ `suspendedByStudentDeletion`.
- Restore kích hoạt hồ sơ và chỉ khôi phục enrollment có cờ đình chỉ do deletion.
- Permanent delete yêu cầu hồ sơ đã soft-delete, rồi dọn storage trước khi xóa submission, exercise attempt, Vocabulary Check attempt, asset, enrollment và user.

## Invariants

- Presenter phải trả `canManage` để UI không chỉ dựa vào role.
- Teacher không được sửa/xóa hồ sơ student ngoài phạm vi dù có thể nhìn thấy để enroll.
- Permanent deletion không thể hoàn tác và phải dọn cả file/asset vật lý.
- Nếu storage cleanup lỗi, không nên âm thầm xóa database làm mất dấu file orphan; giữ semantics hiện tại khi refactor.

## API chính

- `GET/POST /students`
- `DELETE /students/:id`
- `POST /students/:id/restore`
- `DELETE /students/:id/permanent`

## File chính

- `students.service.ts`, `students.controller.ts`, `students.dto.ts`.
- `students.service.spec.ts`.
