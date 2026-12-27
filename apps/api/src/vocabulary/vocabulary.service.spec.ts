jest.mock("@nestjs/common", () => {
  class HttpException extends Error {}
  return {
    Injectable: () => (target: unknown) => target,
    BadRequestException: HttpException,
    ConflictException: HttpException,
    ForbiddenException: HttpException,
    NotFoundException: HttpException,
  };
});
jest.mock("@nestjs/mongoose", () => ({
  InjectModel: () => () => undefined,
  Prop: () => () => undefined,
  Schema: () => (target: unknown) => target,
  SchemaFactory: { createForClass: () => ({ index: jest.fn() }) },
}));

import { Types } from "mongoose";
import {
  AssignmentKind,
  CourseStatus,
  EditorStatus,
  Role,
} from "../common/domain.js";
import { VocabularyService } from "./vocabulary.service.js";
import {
  studentQuestions,
  validateVocabularyQuestions,
} from "./vocabulary.validation.js";

const studentId = new Types.ObjectId();
const assignmentId = new Types.ObjectId();
const courseId = new Types.ObjectId();
const question = {
  id: "q1",
  title: "Meaning of bright?",
  choices: [
    { id: "a", text: "Shiny" },
    { id: "b", text: "Quiet" },
  ],
  correctChoiceId: "a",
  explanation: "Bright means full of light.",
};
const student = { sub: studentId.toString(), role: Role.STUDENT };

function serviceFor(
  overrides: {
    enrolled?: boolean;
    status?: EditorStatus;
    revision?: number;
  } = {},
) {
  const assignment = {
    _id: assignmentId,
    courseId,
    kind: AssignmentKind.VOCABULARY_CHECK,
    editorStatus: overrides.status ?? EditorStatus.PUBLISHED,
    isManuallyLocked: false,
  };
  return new VocabularyService(
    { findOne: jest.fn().mockResolvedValue(assignment) } as never,
    {
      findById: jest.fn().mockResolvedValue({ status: CourseStatus.ACTIVE }),
    } as never,
    {
      exists: jest
        .fn()
        .mockResolvedValue(
          overrides.enrolled === false ? null : { _id: studentId },
        ),
    } as never,
    {} as never,
    {
      findOne: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          publishedAt: new Date(),
          publishedRevision: overrides.revision ?? 1,
          publishedQuestions: [question],
        }),
      }),
    } as never,
  );
}

describe("Vocabulary Check", () => {
  it("keeps the answer and explanation out of the student question payload", async () => {
    const result = await serviceFor().play(assignmentId.toString(), student);
    expect(result.questions[0]).toEqual({
      id: "q1",
      title: question.title,
      choices: question.choices,
    });
    expect(JSON.stringify(result)).not.toContain("correctChoiceId");
    expect(JSON.stringify(result)).not.toContain("Bright means");
  });

  it("returns instant feedback for a selected answer", async () => {
    const result = await serviceFor().answer(
      assignmentId.toString(),
      {
        questionId: "q1",
        choiceId: "b",
        publishedRevision: 1,
      },
      student,
    );
    expect(result).toMatchObject({
      correct: false,
      correctChoiceId: "a",
      explanation: question.explanation,
    });
  });

  it("rejects students outside the course and unpublished checks", async () => {
    await expect(
      serviceFor({ enrolled: false }).play(assignmentId.toString(), student),
    ).rejects.toThrow();
    await expect(
      serviceFor({ status: EditorStatus.DRAFT }).play(
        assignmentId.toString(),
        student,
      ),
    ).rejects.toThrow();
  });

  it("requires course ownership before a teacher can read the draft", async () => {
    const service = new VocabularyService(
      {
        findOne: jest
          .fn()
          .mockResolvedValue({
            _id: assignmentId,
            courseId,
            kind: AssignmentKind.VOCABULARY_CHECK,
          }),
      } as never,
      {
        findById: jest
          .fn()
          .mockResolvedValue({ teacherId: new Types.ObjectId() }),
      } as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.getDraft(assignmentId.toString(), {
        sub: studentId.toString(),
        role: Role.TEACHER,
      }),
    ).rejects.toThrow();
  });

  it("publishes a copy of the draft without changing the draft", async () => {
    const assignment = {
      _id: assignmentId,
      courseId,
      kind: AssignmentKind.VOCABULARY_CHECK,
      editorStatus: EditorStatus.DRAFT,
      save: jest.fn(),
    };
    const check = {
      draftQuestions: [question],
      publishedQuestions: [],
      publishedRevision: 0,
      publishedAt: undefined as Date | undefined,
      save: jest.fn(),
    };
    const service = new VocabularyService(
      { findOne: jest.fn().mockResolvedValue(assignment) } as never,
      {
        findById: jest.fn().mockResolvedValue({ teacherId: studentId }),
      } as never,
      {} as never,
      {} as never,
      { findOne: jest.fn().mockResolvedValue(check) } as never,
    );
    await service.publish(assignmentId.toString(), {
      sub: studentId.toString(),
      role: Role.TEACHER,
    });
    expect(check.publishedQuestions).toEqual([question]);
    expect(check.publishedQuestions[0]).not.toBe(question);
    expect(check.publishedRevision).toBe(1);
    expect(assignment.editorStatus).toBe(EditorStatus.PUBLISHED);
  });

  it("rejects answers to a stale published version", async () => {
    await expect(
      serviceFor({ revision: 2 }).answer(
        assignmentId.toString(),
        {
          questionId: "q1",
          choiceId: "a",
          publishedRevision: 1,
        },
        student,
      ),
    ).rejects.toThrow("Questions changed");
  });

  it("validates the correct choice before publication", () => {
    expect(() =>
      validateVocabularyQuestions(
        [{ ...question, correctChoiceId: "missing" }],
        true,
      ),
    ).toThrow();
    expect(studentQuestions([question])).not.toHaveProperty(
      "0.correctChoiceId",
    );
  });
});
