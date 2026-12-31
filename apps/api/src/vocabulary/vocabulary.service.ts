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
import { VocabularyAttempt, type VocabularyAttemptDocument } from "./vocabulary-attempt.schema.js";
import { parseVocabularyMarkdown } from "./vocabulary-markdown.parser.js";
import {
  studentQuestions,
  validateVocabularyQuestions,
} from "./vocabulary.validation.js";

const asId = (id: string) => {
  if (!Types.ObjectId.isValid(id)) throw new BadRequestException("Invalid id");
  return new Types.ObjectId(id);
};
const ANSWER_MS = 8_000;
const FEEDBACK_MS = 2_000;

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
    @InjectModel(VocabularyAttempt.name)
    private attempts: Model<VocabularyAttemptDocument>,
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

  async previewMarkdown(id: string, content: string, user: JwtPrincipal) {
    await this.teacherAssignment(id, user);
    return { questions: parseVocabularyMarkdown(content) };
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
      assignment: { id, title: assignment.title, instructions: assignment.instructions },
      publishedRevision: check.publishedRevision,
      questionCount: check.publishedQuestions.length,
    };
  }

  async start(id: string, user: JwtPrincipal) {
    const assignment = await this.studentAssignment(id, user);
    let attempt = await this.attempts.findOne({
      assignmentId: assignment._id, studentId: asId(user.sub), status: "IN_PROGRESS",
    });
    if (!attempt) {
      const check = await this.checks.findOne({ assignmentId: assignment._id }).lean();
      if (!check?.publishedAt || !check.publishedQuestions.length)
        throw new NotFoundException("Vocabulary Check is not published");
      try {
        attempt = await this.attempts.create({
          assignmentId: assignment._id, courseId: assignment.courseId, studentId: asId(user.sub),
          questions: check.publishedQuestions, publishedRevision: check.publishedRevision,
          questionCount: check.publishedQuestions.length, questionStartedAt: new Date(),
        });
      } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error;
        attempt = await this.attempts.findOne({
          assignmentId: assignment._id, studentId: asId(user.sub), status: "IN_PROGRESS",
        });
        if (!attempt) throw new ConflictException("Could not resume the active check");
      }
    }
    return this.present(await this.sync(attempt), assignment.title, assignment.instructions);
  }

  private async studentAttempt(id: string, user: JwtPrincipal) {
    if (user.role !== Role.STUDENT) throw new ForbiddenException();
    const attempt = await this.attempts.findOne({ _id: asId(id), studentId: asId(user.sub) });
    if (!attempt) throw new NotFoundException("Vocabulary attempt not found");
    const assignment = await this.studentAssignment(attempt.assignmentId.toString(), user);
    return { attempt, assignment };
  }

  private async reviewScope(id: string, user: JwtPrincipal) {
    if (user.role !== Role.STUDENT) throw new ForbiddenException();
    const assignment = await this.assignment(id);
    const enrolled = await this.enrollments.exists({
      courseId: assignment.courseId, studentId: asId(user.sub), active: true,
    });
    if (!enrolled) throw new ForbiddenException();
    return assignment;
  }

  async completedAttempts(id: string, user: JwtPrincipal) {
    const assignment = await this.reviewScope(id, user);
    const attempts = await this.attempts.find({
      assignmentId: assignment._id, studentId: asId(user.sub), status: "COMPLETED",
    }).sort({ completedAt: -1 }).lean();
    return {
      assignment: { title: assignment.title, courseId: assignment.courseId.toString() },
      attempts: attempts.map((attempt) => ({
        id: attempt._id.toString(), score: attempt.score,
        questionCount: attempt.questionCount, completedAt: attempt.completedAt,
        publishedRevision: attempt.publishedRevision,
      })),
    };
  }

  async reviewAttempt(id: string, user: JwtPrincipal) {
    if (user.role !== Role.STUDENT) throw new ForbiddenException();
    const attempt = await this.attempts.findOne({
      _id: asId(id), studentId: asId(user.sub), status: "COMPLETED",
    }).lean();
    if (!attempt) throw new NotFoundException("Completed Vocabulary attempt not found");
    const assignment = await this.reviewScope(attempt.assignmentId.toString(), user);
    const responses = new Map((attempt.responses ?? []).map((response) => [response.questionId, response]));
    return {
      id: attempt._id.toString(),
      assignment: { title: assignment.title, courseId: assignment.courseId.toString() },
      score: attempt.score, questionCount: attempt.questionCount,
      completedAt: attempt.completedAt, publishedRevision: attempt.publishedRevision,
      questions: attempt.questions.map((question) => ({
        ...studentQuestions([question])[0],
        correctChoiceId: question.correctChoiceId,
        explanation: question.explanation ?? "",
        selectedChoiceId: responses.get(question.id)?.selectedChoiceId ?? null,
        timedOut: responses.get(question.id)?.timedOut ?? false,
        isCorrect: responses.get(question.id)?.isCorrect ?? false,
        recorded: responses.has(question.id),
      })),
    };
  }

  async resume(id: string, user: JwtPrincipal) {
    const { attempt, assignment } = await this.studentAttempt(id, user);
    return this.present(await this.sync(attempt), assignment.title, assignment.instructions);
  }

  async answerAttempt(id: string, dto: AnswerVocabularyDto, user: JwtPrincipal) {
    const { attempt, assignment } = await this.studentAttempt(id, user);
    if (attempt.questions[attempt.currentIndex]?.id !== dto.questionId)
      return this.present(await this.sync(attempt), assignment.title, assignment.instructions);
    const current = attempt.phase === "QUESTION" && attempt.status === "IN_PROGRESS"
      ? await this.recordAnswer(attempt, dto.choiceId)
      : attempt;
    return this.present(current, assignment.title, assignment.instructions);
  }

  async next(id: string, user: JwtPrincipal) {
    const { attempt, assignment } = await this.studentAttempt(id, user);
    const current = await this.sync(attempt);
    return this.present(current, assignment.title, assignment.instructions);
  }

  private async sync(attempt: VocabularyAttemptDocument) {
    if (attempt.status === "COMPLETED") return attempt;
    const now = new Date();
    if (attempt.phase === "QUESTION" && now.getTime() >= attempt.questionStartedAt.getTime() + ANSWER_MS)
      return this.recordAnswer(attempt);
    if (attempt.phase === "FEEDBACK" && attempt.feedbackUntil && now >= attempt.feedbackUntil)
      return this.advance(attempt, now);
    return attempt;
  }

  private async recordAnswer(attempt: VocabularyAttemptDocument, choiceId?: string) {
    const now = new Date();
    const question = attempt.questions[attempt.currentIndex];
    const timedOut = !choiceId || now.getTime() >= attempt.questionStartedAt.getTime() + ANSWER_MS;
    if (!timedOut && !question.choices.some((choice) => choice.id === choiceId))
      throw new BadRequestException("Choice not found");
    const correct = !timedOut && choiceId === question.correctChoiceId;
    const updated = await this.attempts.findOneAndUpdate(
      { _id: attempt._id, studentId: attempt.studentId, status: "IN_PROGRESS", phase: "QUESTION", revision: attempt.revision },
      {
        $set: { phase: "FEEDBACK", feedbackUntil: new Date(now.getTime() + FEEDBACK_MS),
          selectedChoiceId: timedOut ? null : choiceId, timedOut, isCorrect: correct },
        $push: { responses: { questionId: question.id, selectedChoiceId: timedOut ? null : choiceId,
          timedOut, isCorrect: correct } },
        $inc: { revision: 1, score: correct ? 1 : 0 },
      },
      { new: true },
    );
    if (updated) return updated;
    const latest = await this.attempts.findById(attempt._id);
    if (!latest) throw new NotFoundException("Vocabulary attempt not found");
    return latest;
  }

  private async advance(attempt: VocabularyAttemptDocument, now: Date) {
    const last = attempt.currentIndex + 1 >= attempt.questionCount;
    const updated = await this.attempts.findOneAndUpdate(
      { _id: attempt._id, studentId: attempt.studentId, status: "IN_PROGRESS", phase: "FEEDBACK", revision: attempt.revision, feedbackUntil: { $lte: now } },
      last
        ? { $set: { status: "COMPLETED", completedAt: now }, $inc: { revision: 1 } }
        : { $set: { phase: "QUESTION", currentIndex: attempt.currentIndex + 1, questionStartedAt: now, timedOut: false, isCorrect: false },
            $unset: { feedbackUntil: 1, selectedChoiceId: 1 }, $inc: { revision: 1 } },
      { new: true },
    );
    if (updated) return updated;
    const latest = await this.attempts.findById(attempt._id);
    if (!latest) throw new NotFoundException("Vocabulary attempt not found");
    return latest;
  }

  private async present(attempt: VocabularyAttemptDocument, title: string, instructions?: string) {
    const base = {
      id: attempt.id, status: attempt.status, phase: attempt.phase,
      assignment: { title, instructions, courseId: attempt.courseId.toString() }, questionIndex: attempt.currentIndex,
      questionCount: attempt.questionCount, publishedRevision: attempt.publishedRevision,
      serverNow: new Date(),
    };
    if (attempt.status === "COMPLETED") return {
      ...base, score: attempt.score,
      best: await this.bestFor(attempt.assignmentId, attempt.studentId),
    };
    const question = attempt.questions[attempt.currentIndex];
    return {
      ...base, question: studentQuestions([question])[0],
      ...(attempt.phase === "QUESTION"
        ? { deadlineAt: new Date(attempt.questionStartedAt.getTime() + ANSWER_MS) }
        : { feedbackUntil: attempt.feedbackUntil, feedback: {
            selectedChoiceId: attempt.selectedChoiceId ?? null,
            correct: attempt.isCorrect, timedOut: attempt.timedOut,
            correctChoiceId: question.correctChoiceId, explanation: question.explanation ?? "",
          } }),
    };
  }

  private async bestFor(assignmentId: Types.ObjectId, studentId: Types.ObjectId) {
    const best = await this.bestByAssignments([assignmentId], studentId);
    return best[assignmentId.toString()] ?? null;
  }

  private async bestByAssignments(assignmentIds: Types.ObjectId[], studentId: Types.ObjectId) {
    if (!assignmentIds.length) return {} as Record<string, { score: number; questionCount: number; percent: number }>;
    const rows = await this.attempts.aggregate<{ _id: Types.ObjectId; score: number; questionCount: number; ratio: number }>([
      { $match: { assignmentId: { $in: assignmentIds }, studentId, status: "COMPLETED" } },
      { $addFields: { ratio: { $cond: [{ $gt: ["$questionCount", 0] }, { $divide: ["$score", "$questionCount"] }, 0] } } },
      { $sort: { ratio: -1, score: -1, completedAt: -1 } },
      { $group: { _id: "$assignmentId", score: { $first: "$score" }, questionCount: { $first: "$questionCount" }, ratio: { $first: "$ratio" } } },
    ]);
    return Object.fromEntries(rows.map((row) => [row._id.toString(), {
      score: row.score, questionCount: row.questionCount, percent: Math.round(row.ratio * 100),
    }]));
  }

  async bestScoresForCourse(courseId: string, user: JwtPrincipal) {
    if (user.role !== Role.STUDENT) throw new ForbiddenException();
    const courseObjectId = asId(courseId);
    const [course, enrolled] = await Promise.all([
      this.courses.findById(courseObjectId),
      this.enrollments.exists({ courseId: courseObjectId, studentId: asId(user.sub), active: true }),
    ]);
    if (!course) throw new NotFoundException("Course not found");
    if (!enrolled) throw new ForbiddenException();
    const assignments = await this.assignments.find({ courseId: courseObjectId, kind: AssignmentKind.VOCABULARY_CHECK, deleted: false }).select("_id").lean();
    return this.bestByAssignments(assignments.map((item) => item._id), asId(user.sub));
  }
}
