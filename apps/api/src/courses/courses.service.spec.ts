jest.mock("@nestjs/common", () => ({
  Injectable: () => (target: unknown) => target,
  ForbiddenException: class extends Error {},
  NotFoundException: class extends Error {},
}));
jest.mock("@nestjs/mongoose", () => ({
  InjectModel: () => () => undefined,
  Prop: () => () => undefined,
  Schema: () => (target: unknown) => target,
  SchemaFactory: { createForClass: () => ({ index: jest.fn() }) },
}));

import { CourseStatus, Role } from "../common/domain.js";
import { Types } from "mongoose";
import { UpdateCourseDto } from "./courses.dto.js";
import { CoursesService } from "./courses.service.js";

describe("CoursesService", () => {
  it("lists the newest courses first for students and teachers", async () => {
    const lean = jest.fn().mockResolvedValue([]);
    const sort = jest.fn().mockReturnValue({ lean });
    const service = new CoursesService(
      { find: jest.fn().mockReturnValue({ sort }) } as never,
      { find: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }) } as never,
      {} as never,
    );
    const studentId = new Types.ObjectId().toString();
    await service.list({ sub: studentId, role: Role.STUDENT });
    await service.list({ sub: "teacher-id", role: Role.TEACHER });
    expect(sort).toHaveBeenNthCalledWith(1, { createdAt: -1, _id: -1 });
    expect(sort).toHaveBeenNthCalledWith(2, { createdAt: -1, _id: -1 });
  });

  it("updates status without erasing optional course fields", async () => {
    const course = {
      _id: "course-id",
      name: "English 1",
      description: "Conversation class",
      status: CourseStatus.DRAFT,
      teacherId: { toString: () => "teacher-id" },
      archivedAt: null,
      save: jest.fn(function (this: object) {
        return Promise.resolve(this);
      }),
    };
    const service = new CoursesService(
      { findById: jest.fn().mockResolvedValue(course) } as never,
      {} as never,
      {} as never,
    );
    const dto = new UpdateCourseDto();
    dto.status = CourseStatus.ACTIVE;

    await service.update("course-id", dto, {
      sub: "teacher-id",
      role: Role.TEACHER,
    });

    expect(course.name).toBe("English 1");
    expect(course.description).toBe("Conversation class");
    expect(course.status).toBe(CourseStatus.ACTIVE);
    expect(course.save).toHaveBeenCalledTimes(1);
  });
});
