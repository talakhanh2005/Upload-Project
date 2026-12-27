# Courses module

## Trách nhiệm

Quản lý vòng đời course và roster qua enrollment.

## Nghiệp vụ

- Teacher tạo và quản lý course mình sở hữu; admin có quyền hệ thống.
- Course có trạng thái `DRAFT`, `ACTIVE`, `ENDED`.
- Student chỉ nhìn thấy course đang enroll active.
- Danh sách course sắp theo thời điểm tạo giảm dần, `_id` giảm dần khi trùng thời điểm.
- Chỉ student active mới được enroll; cặp course–student phải unique.
- Xóa khỏi roster làm enrollment inactive, không xóa student.
- Xóa course theo service hiện hành phải bảo toàn các ràng buộc dữ liệu liên quan; kiểm tra service trước khi thay đổi semantics.

## API chính

- `GET/POST /courses`
- `PATCH/DELETE /courses/:id`
- `POST /courses/:id/enrollments`
- `DELETE /courses/:id/enrollments/:studentId`
- `GET /courses/:id/students`

## Invariants

- Mọi mutation teacher phải xác minh `course.teacherId === user.sub` trừ admin.
- Enrollment active là điều kiện truy cập assignment/submission/exercise của student.
- Khi student bị ban, enrollment bị đình chỉ; restore chỉ khôi phục enrollment bị đình chỉ bởi deletion workflow.

## File chính

- `course.schema.ts`, `enrollment.schema.ts`.
- `courses.service.ts`, `courses.controller.ts`, `courses.dto.ts`.
- `courses.service.spec.ts` cho lifecycle/authorization.
