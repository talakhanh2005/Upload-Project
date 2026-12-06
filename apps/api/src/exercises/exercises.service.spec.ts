jest.mock("@nestjs/common", () => {
  class HttpException extends Error {}
  return {
    Injectable: () => (target: unknown) => target,
    BadRequestException: HttpException,
    ConflictException: HttpException,
    ForbiddenException: HttpException,
    NotFoundException: HttpException,
    ServiceUnavailableException: HttpException,
  };
});
jest.mock("@nestjs/mongoose", () => ({
  InjectModel: () => () => undefined,
  Prop: () => () => undefined,
  Schema: () => (target: unknown) => target,
  SchemaFactory: { createForClass: () => ({ index: jest.fn() }) },
}));
jest.mock("@nestjs/config", () => ({
  ConfigService: class {},
}));

import { Types } from "mongoose";
import {
  ExerciseAttemptStatus,
  ExerciseGradingStatus,
  Role,
} from "../common/domain.js";
import { ExercisesService } from "./exercises.service.js";

describe("ExercisesService student results", () => {
  const studentId = new Types.ObjectId();
  const attemptId = new Types.ObjectId();
  const assignmentId = new Types.ObjectId();
  const versionId = new Types.ObjectId();

  function serviceFor(gradingStatus: ExerciseGradingStatus) {
    const attempt = {
      id: attemptId.toString(),
      studentId,
      assignmentId,
      exerciseVersionId: versionId,
      attemptNumber: 1,
      status: ExerciseAttemptStatus.SUBMITTED,
      gradingStatus,
      autoPoints: 7,
      manualPoints: 2,
      teacherFeedback: "Good progress",
      questionScores: [],
    };
    return new ExercisesService(
      {
        findById: jest.fn().mockResolvedValue({ allowAnswerReview: false }),
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {
        findById: jest
          .fn()
          .mockResolvedValue({ questions: [{ id: "q1", points: 10 }] }),
      } as never,
      { findById: jest.fn().mockResolvedValue(attempt) } as never,
      {} as never,
      {} as never,
    );
  }

  it("does not disclose score or teacher feedback before publication", async () => {
    const result = await serviceFor(
      ExerciseGradingStatus.READY_TO_PUBLISH,
    ).result(attemptId.toString(), {
      sub: studentId.toString(),
      role: Role.STUDENT,
    });

    expect(result).not.toHaveProperty("totalPoints");
    expect(result).not.toHaveProperty("feedbackText");
  });

  it("returns the score, maximum, and teacher feedback after publication", async () => {
    const result = await serviceFor(ExerciseGradingStatus.PUBLISHED).result(
      attemptId.toString(),
      { sub: studentId.toString(), role: Role.STUDENT },
    );

    expect(result).toMatchObject({
      totalPoints: 9,
      maximumPoints: 10,
      feedbackText: "Good progress",
    });
  });
});
