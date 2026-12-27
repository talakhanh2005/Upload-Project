import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import {
  Assignment,
  type AssignmentDocument,
} from "../assignments/assignment.schema.js";
import {
  AssignmentKind,
  CourseStatus,
  EditorStatus,
  Role,
  type JwtPrincipal,
} from "../common/domain.js";
import { Course, type CourseDocument } from "../courses/course.schema.js";
import {
  Enrollment,
  type EnrollmentDocument,
} from "../courses/enrollment.schema.js";
import {
  ExerciseAsset,
  type ExerciseAssetDocument,
} from "../exercises/exercise-asset.schema.js";
import type {
  AnswerVocabularyDto,
  SaveVocabularyDto,
} from "./vocabulary.dto.js";
import {
  VocabularyCheck,
  type VocabularyCheckDocument,
  type VocabularyQuestion,
} from "./vocabulary.schema.js";
import {
  studentQuestions,
  validateVocabularyQuestions,
} from "./vocabulary.validation.js";

const asId = (id: string) => {
  if (!Types.ObjectId.isValid(id)) throw new BadRequestException("Invalid id");
  return new Types.ObjectId(id);
};

@Injectable()
export class VocabularyService {
  constructor(
    @InjectModel(Assignment.name)
    private assignments: Model<AssignmentDocument>,
    @InjectModel(Course.name) private courses: Model<CourseDocument>,
    @InjectModel(Enrollment.name)
    private enrollments: Model<EnrollmentDocument>,
    @InjectModel(ExerciseAsset.name)
    private assets: Model<ExerciseAssetDocument>,
    @InjectModel(VocabularyCheck.name)
    private checks: Model<VocabularyCheckDocument>,
  ) {}

  private async assignment(id: string) {
    const assignment = await this.assignments.findOne({
      _id: asId(id),
      deleted: false,
    });
    if (!assignment) throw new NotFoundException("Assignment not found");
    if (assignment.kind !== AssignmentKind.VOCABULARY_CHECK)
      throw new BadRequestException("Assignment is not a Vocabulary Check");
    return assignment;
  }

  private async teacherAssignment(id: string, user: JwtPrincipal) {
    const assignment = await this.assignment(id);
    const course = await this.courses.findById(assignment.courseId);
    if (!course) throw new NotFoundException("Course not found");
    if (
      user.role !== Role.ADMIN &&
      (user.role !== Role.TEACHER || course.teacherId.toString() !== user.sub)
    )
      throw new ForbiddenException();
    return assignment;
  }

  private async studentAssignment(id: string, user: JwtPrincipal) {
    if (user.role !== Role.STUDENT) throw new ForbiddenException();
    const assignment = await this.assignment(id);
    const [course, enrolled] = await Promise.all([
      this.courses.findById(assignment.courseId),
      this.enrollments.exists({
        courseId: assignment.courseId,
        studentId: asId(user.sub),
        active: true,
      }),
    ]);
    if (!enrolled) throw new ForbiddenException();
    if (assignment.editorStatus !== EditorStatus.PUBLISHED)
      throw new NotFoundException("Vocabulary Check is not published");
    const now = new Date();
    if (
      course?.status !== CourseStatus.ACTIVE ||
      assignment.isManuallyLocked ||
      (assignment.opensAt && now < assignment.opensAt) ||
      (assignment.closesAt && now > assignment.closesAt)
    )
      throw new ForbiddenException("Vocabulary Check is closed");
    return assignment;
  }

  async getDraft(id: string, user: JwtPrincipal) {
    const assignment = await this.teacherAssignment(id, user);
    const check = await this.checks
      .findOne({ assignmentId: assignment._id })
      .lean();
    return {
      assignmentId: id,
      courseId: assignment.courseId.toString(),
      revision: check?.revision ?? 0,
      publishedRevision: check?.publishedRevision ?? 0,
      questions: check?.draftQuestions ?? [],
    };
  }

  async saveDraft(id: string, dto: SaveVocabularyDto, user: JwtPrincipal) {
    const assignment = await this.teacherAssignment(id, user);
    const questions = dto.questions as VocabularyQuestion[];
    validateVocabularyQuestions(questions);
    await this.assertImages(assignment.courseId, questions);
    if (dto.expectedRevision === 0) {
      const existing = await this.checks.exists({
        assignmentId: assignment._id,
      });
      if (existing)
        throw new ConflictException("Draft changed. Reload and try again");
      try {
        await this.checks.create({
          assignmentId: assignment._id,
          draftQuestions: questions,
          revision: 1,
        });
      } catch (error) {
        if ((error as { code?: number }).code === 11000)
          throw new ConflictException("Draft changed. Reload and try again");
        throw error;
      }
    } else {
      const updated = await this.checks.findOneAndUpdate(
        { assignmentId: assignment._id, revision: dto.expectedRevision },
        { $set: { draftQuestions: questions }, $inc: { revision: 1 } },
        { new: true },
      );
      if (!updated)
        throw new ConflictException("Draft changed. Reload and try again");
    }
    return this.getDraft(id, user);
  }

  async publish(id: string, user: JwtPrincipal) {
    const assignment = await this.teacherAssignment(id, user);
    const check = await this.checks.findOne({ assignmentId: assignment._id });
    if (!check)
      throw new BadRequestException("Save questions before publishing");
    validateVocabularyQuestions(check.draftQuestions, true);
    await this.assertImages(assignment.courseId, check.draftQuestions);
    check.publishedQuestions = check.draftQuestions.map((question) => ({
      ...question,
      choices: question.choices.map((choice) => ({ ...choice })),
    }));
    check.publishedRevision += 1;
    check.publishedAt = new Date();
    await check.save();
    assignment.editorStatus = EditorStatus.PUBLISHED;
    await assignment.save();
    return {
      publishedRevision: check.publishedRevision,
      questionCount: check.publishedQuestions.length,
    };
  }

  private async assertImages(
    courseId: Types.ObjectId,
    questions: VocabularyQuestion[],
  ) {
    const ids = [
      ...new Set(
        questions
          .map((question) => question.imageAssetId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (!ids.length) return;
    const assets = await this.assets
      .find({
        _id: { $in: ids.map(asId) },
        courseId,
        kind: "IMAGE",
        scanStatus: "CLEAN",
      })
      .select("_id")
      .lean();
    if (assets.length !== ids.length)
      throw new BadRequestException(
        "A question image is unavailable in this course",
      );
  }

  async play(id: string, user: JwtPrincipal) {
    const assignment = await this.studentAssignment(id, user);
    const check = await this.checks
      .findOne({ assignmentId: assignment._id })
      .lean();
    if (!check?.publishedAt || !check.publishedQuestions.length)
      throw new NotFoundException("Vocabulary Check is not published");
    return {
      assignment: {
        id,
        title: assignment.title,
        instructions: assignment.instructions,
      },
      publishedRevision: check.publishedRevision,
      questions: studentQuestions(check.publishedQuestions),
    };
  }

  async answer(id: string, dto: AnswerVocabularyDto, user: JwtPrincipal) {
    const assignment = await this.studentAssignment(id, user);
    const check = await this.checks
      .findOne({ assignmentId: assignment._id })
      .lean();
    if (!check?.publishedAt)
      throw new NotFoundException("Vocabulary Check is not published");
    if (check.publishedRevision !== dto.publishedRevision)
      throw new ConflictException(
        "Questions changed. Reload the check to continue",
      );
    const question = check.publishedQuestions.find(
      (item) => item.id === dto.questionId,
    );
    if (
      !question ||
      !question.choices.some((choice) => choice.id === dto.choiceId)
    )
      throw new BadRequestException("Question or choice not found");
    return {
      questionId: question.id,
      choiceId: dto.choiceId,
      correct: question.correctChoiceId === dto.choiceId,
      correctChoiceId: question.correctChoiceId,
      explanation: question.explanation ?? "",
    };
  }
}
