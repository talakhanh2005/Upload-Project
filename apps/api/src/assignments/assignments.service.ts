import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { Assignment, type AssignmentDocument } from "./assignment.schema.js";
import { Course, type CourseDocument } from "../courses/course.schema.js";
import {
  Enrollment,
  type EnrollmentDocument,
} from "../courses/enrollment.schema.js";
import { CreateAssignmentDto, UpdateAssignmentDto } from "./assignments.dto.js";
import {
  AssignmentKind,
  CourseStatus,
  EditorStatus,
  Role,
  type JwtPrincipal,
} from "../common/domain.js";
@Injectable()
export class AssignmentsService {
  constructor(
    @InjectModel(Assignment.name)
    private assignments: Model<AssignmentDocument>,
    @InjectModel(Course.name) private courses: Model<CourseDocument>,
    @InjectModel(Enrollment.name)
    private enrollments: Model<EnrollmentDocument>,
  ) {}
  async assertCourse(courseId: string, user: JwtPrincipal, write = false) {
    const c = await this.courses.findById(courseId);
    if (!c) throw new NotFoundException("Course not found");
    if (user.role === Role.STUDENT) {
      if (
        !(await this.enrollments.exists({
          courseId: new Types.ObjectId(courseId),
          studentId: new Types.ObjectId(user.sub),
          active: true,
        }))
      )
        throw new ForbiddenException();
    } else if (user.role === Role.TEACHER) {
      if (c.teacherId.toString() !== user.sub) throw new ForbiddenException();
    } else if (user.role !== Role.ADMIN) {
      throw new ForbiddenException();
    }
    if (write && user.role === Role.STUDENT) throw new ForbiddenException();
    return c;
  }
  async list(courseId: string, user: JwtPrincipal) {
    await this.assertCourse(courseId, user);
    return this.assignments
      .find({ courseId: new Types.ObjectId(courseId), deleted: false })
      .sort({ createdAt: -1, _id: -1 })
      .lean();
  }
  async create(courseId: string, dto: CreateAssignmentDto, user: JwtPrincipal) {
    const c = await this.assertCourse(courseId, user, true);
    if (c.status === CourseStatus.ENDED)
      throw new ForbiddenException("Course has ended");
    if (dto.kind === AssignmentKind.MIXED)
      throw new ForbiddenException(
        "Mixed assignments are reserved for a future release",
      );
    return this.assignments.create({
      ...dto,
      kind: dto.kind ?? AssignmentKind.FILE_UPLOAD,
      editorStatus:
        dto.kind === AssignmentKind.INTERACTIVE || dto.kind === AssignmentKind.VOCABULARY_CHECK
          ? EditorStatus.DRAFT
          : undefined,
      courseId: new Types.ObjectId(courseId),
      createdBy: new Types.ObjectId(user.sub),
    });
  }
  async update(id: string, dto: UpdateAssignmentDto, user: JwtPrincipal) {
    const a = await this.assignments.findById(id);
    if (!a) throw new NotFoundException();
    await this.assertCourse(a.courseId.toString(), user, true);
    Object.assign(a, dto);
    return a.save();
  }
  async remove(id: string, user: JwtPrincipal) {
    const assignment = await this.assignments.findById(id);
    if (!assignment || assignment.deleted)
      throw new NotFoundException("Assignment not found");
    await this.assertCourse(assignment.courseId.toString(), user, true);
    assignment.deleted = true;
    assignment.isManuallyLocked = true;
    await assignment.save();
    return { id: assignment.id, deleted: true };
  }
}
