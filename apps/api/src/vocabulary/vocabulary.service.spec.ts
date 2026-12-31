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
import { AssignmentKind, CourseStatus, EditorStatus, Role } from "../common/domain.js";
import { VocabularyService } from "./vocabulary.service.js";
import { validateVocabularyQuestions } from "./vocabulary.validation.js";
import { parseVocabularyMarkdown } from "./vocabulary-markdown.parser.js";

const studentId = new Types.ObjectId();
const assignmentId = new Types.ObjectId();
const courseId = new Types.ObjectId();
const question = {
  id: "q1", title: "Meaning of bright?",
  choices: [{ id: "a", text: "Shiny" }, { id: "b", text: "Quiet" }],
  correctChoiceId: "a", explanation: "Bright means full of light.",
};
const student = { sub: studentId.toString(), role: Role.STUDENT };

function fixture(options: { enrolled?: boolean; editorStatus?: EditorStatus; teacherId?: Types.ObjectId } = {}) {
  const assignment = {
    _id: assignmentId, courseId, kind: AssignmentKind.VOCABULARY_CHECK,
    editorStatus: options.editorStatus ?? EditorStatus.PUBLISHED,
    isManuallyLocked: false, title: "Vocabulary", instructions: "Choose one", save: jest.fn(),
  };
  const attempt = {
    _id: new Types.ObjectId(), id: new Types.ObjectId().toString(),
    assignmentId, courseId, studentId, questions: [question], questionCount: 1,
    publishedRevision: 1, status: "IN_PROGRESS" as const, phase: "QUESTION" as const,
    currentIndex: 0, questionStartedAt: new Date(), score: 0, revision: 0,
  };
  const check = {
    draftQuestions: [question], publishedQuestions: [question], publishedRevision: 1,
    publishedAt: new Date(), save: jest.fn(),
  };
  const attempts = {
    findOne: jest.fn().mockResolvedValue(attempt),
    find: jest.fn(),
    create: jest.fn().mockResolvedValue(attempt),
    findOneAndUpdate: jest.fn(),
    findById: jest.fn(),
    aggregate: jest.fn().mockResolvedValue([]),
  };
  const checks = { findOne: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(check) }) };
  const service = new VocabularyService(
    { findOne: jest.fn().mockResolvedValue(assignment) } as never,
    { findById: jest.fn().mockResolvedValue({ status: CourseStatus.ACTIVE, teacherId: options.teacherId ?? studentId }) } as never,
    { exists: jest.fn().mockResolvedValue(options.enrolled === false ? null : { _id: studentId }) } as never,
    {} as never, checks as never, attempts as never,
  );
  return { service, assignment, attempt, attempts, checks, check };
}

describe("Vocabulary Check", () => {
  it("never sends answer keys or explanations before a response", async () => {
    const { service } = fixture();
    const metadata = await service.play(assignmentId.toString(), student);
    const started = await service.start(assignmentId.toString(), student);
    expect(metadata).toMatchObject({ questionCount: 1 });
    expect(metadata).not.toHaveProperty("questions");
    expect(started).toMatchObject({ status: "IN_PROGRESS", questionIndex: 0 });
    expect(JSON.stringify(started)).not.toContain("correctChoiceId");
    expect(JSON.stringify(started)).not.toContain("Bright means full of light");
    expect(started).toHaveProperty("deadlineAt");
  });

  it("records a wrong choice once and prevents a second answer to the same question", async () => {
    const { service, attempt, attempts } = fixture();
    const feedbackAttempt = {
      ...attempt, phase: "FEEDBACK" as const, selectedChoiceId: "b", isCorrect: false,
      timedOut: false, feedbackUntil: new Date(Date.now() + 2000), revision: 1,
    };
    attempts.findOne.mockResolvedValueOnce(attempt).mockResolvedValueOnce(feedbackAttempt);
    attempts.findOneAndUpdate.mockResolvedValue(feedbackAttempt);
    const first = await service.answerAttempt(attempt._id.toString(), { questionId: "q1", choiceId: "b" }, student);
    const second = await service.answerAttempt(attempt._id.toString(), { questionId: "q1", choiceId: "a" }, student);
    expect(first).toMatchObject({ feedback: { correct: false, correctChoiceId: "a" } });
    expect(second).toMatchObject({ feedback: { correct: false } });
    expect(attempts.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(attempts.findOneAndUpdate.mock.calls[0][1].$inc.score).toBe(0);
    expect(attempts.findOneAndUpdate.mock.calls[0][1].$push.responses).toMatchObject({ questionId: "q1", selectedChoiceId: "b", isCorrect: false });
  });

  it("marks an answer after eight seconds as timed out with zero points", async () => {
    const { service, attempt, attempts } = fixture();
    attempt.questionStartedAt = new Date(Date.now() - 9000);
    attempts.findOneAndUpdate.mockResolvedValue({
      ...attempt, phase: "FEEDBACK", selectedChoiceId: null, isCorrect: false,
      timedOut: true, feedbackUntil: new Date(Date.now() + 2000),
    });
    const result = await service.answerAttempt(attempt._id.toString(), { questionId: "q1", choiceId: "a" }, student);
    expect(result).toMatchObject({ feedback: { timedOut: true, correct: false } });
    expect(attempts.findOneAndUpdate.mock.calls[0][1].$set.selectedChoiceId).toBeNull();
    expect(attempts.findOneAndUpdate.mock.calls[0][1].$inc.score).toBe(0);
  });

  it("does not apply a delayed answer to the next question", async () => {
    const { service, attempt, attempts } = fixture();
    attempt.questions = [question, { ...question, id: "q2" }];
    attempt.questionCount = 2;
    attempt.currentIndex = 1;
    const result = await service.answerAttempt(attempt._id.toString(), { questionId: "q1", choiceId: "a" }, student);
    expect(result).toMatchObject({ questionIndex: 1, question: { id: "q2" } });
    expect(attempts.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("waits through feedback before finishing and reports the server best score", async () => {
    const { service, attempt, attempts } = fixture();
    const feedback = { ...attempt, phase: "FEEDBACK" as const, feedbackUntil: new Date(Date.now() + 2000) };
    attempts.findOne.mockResolvedValueOnce(feedback).mockResolvedValueOnce({ ...feedback, feedbackUntil: new Date(Date.now() - 1000) });
    const early = await service.next(attempt._id.toString(), student);
    expect(early).toMatchObject({ phase: "FEEDBACK" });
    expect(attempts.findOneAndUpdate).not.toHaveBeenCalled();
    attempts.findOneAndUpdate.mockResolvedValue({ ...feedback, status: "COMPLETED", score: 1 });
    attempts.aggregate.mockResolvedValue([{ _id: assignmentId, score: 1, questionCount: 1, ratio: 1 }]);
    const done = await service.next(attempt._id.toString(), student);
    expect(done).toMatchObject({ status: "COMPLETED", score: 1, best: { percent: 100 } });
  });

  it("requires enrollment and publication for student access", async () => {
    await expect(fixture({ enrolled: false }).service.start(assignmentId.toString(), student)).rejects.toThrow();
    await expect(fixture({ editorStatus: EditorStatus.DRAFT }).service.start(assignmentId.toString(), student)).rejects.toThrow();
  });

  it("requires course ownership to edit and publishes a separate snapshot", async () => {
    await expect(fixture({ teacherId: new Types.ObjectId() }).service.getDraft(assignmentId.toString(), {
      sub: studentId.toString(), role: Role.TEACHER,
    })).rejects.toThrow();
    const { service, checks, check, assignment } = fixture();
    checks.findOne.mockReturnValue(check);
    await service.publish(assignmentId.toString(), { sub: studentId.toString(), role: Role.TEACHER });
    expect(check.publishedQuestions[0]).not.toBe(question);
    expect(check.publishedRevision).toBe(2);
    expect(assignment.editorStatus).toBe(EditorStatus.PUBLISHED);
  });

  it("validates the selected correct answer before publication", () => {
    expect(() => validateVocabularyQuestions([{ ...question, correctChoiceId: "missing" }], true)).toThrow();
  });

  it("previews structured Markdown and word tables without changing the draft", async () => {
    const { service, checks } = fixture();
    const teacher = { sub: studentId.toString(), role: Role.TEACHER };
    const structured = await service.previewMarkdown(assignmentId.toString(), "## What is bright?\n- [x] Full of light\n- [ ] Quiet\nExplanation: Bright describes light.", teacher);
    expect(structured.questions).toMatchObject([{ title: "What is bright?", explanation: "Bright describes light." }]);
    expect(structured.questions[0].choices.find((choice) => choice.id === structured.questions[0].correctChoiceId)?.text).toBe("Full of light");
    expect(checks.findOne).not.toHaveBeenCalled();
    const table = parseVocabularyMarkdown("| Word | Meaning |\n| --- | --- |\n| bright | full of light |\n| quiet | little noise |");
    expect(table).toHaveLength(2);
    expect(table[0].choices).toHaveLength(2);
    expect(table[1].choices.findIndex((choice) => choice.id === table[1].correctChoiceId)).toBe(1);
    expect(() => parseVocabularyMarkdown("## Broken\n- [x] A\n- [x] B")).toThrow();
  });

  it("limits Markdown preview to the course owner", async () => {
    await expect(fixture({ teacherId: new Types.ObjectId() }).service.previewMarkdown(assignmentId.toString(), "## Q\n- [x] A\n- [ ] B", { sub: studentId.toString(), role: Role.TEACHER })).rejects.toThrow();
  });

  it("shows only completed attempts owned by the enrolled student", async () => {
    const { service, attempt, attempts } = fixture();
    const completed = { ...attempt, status: "COMPLETED", score: 1,
      responses: [{ questionId: "q1", selectedChoiceId: "a", timedOut: false, isCorrect: true }] };
    attempts.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(completed) });
    const review = await service.reviewAttempt(attempt._id.toString(), student);
    expect(review.questions[0]).toMatchObject({ correctChoiceId: "a", selectedChoiceId: "a", recorded: true });
    expect(review.questions[0].explanation).toBe(question.explanation);
    attempts.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
    await expect(service.reviewAttempt(attempt._id.toString(), student)).rejects.toThrow();
    expect(attempts.findOne).toHaveBeenCalledWith({ _id: attempt._id, studentId, status: "COMPLETED" });
    const restricted = fixture({ enrolled: false });
    restricted.attempts.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(completed) });
    await expect(restricted.service.reviewAttempt(attempt._id.toString(), student)).rejects.toThrow();
  });

  it("lists completed checks after the practice window closes", async () => {
    const { service, assignment, attempts, attempt } = fixture();
    assignment.isManuallyLocked = true;
    attempts.find = jest.fn().mockReturnValue({ sort: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([
      { ...attempt, _id: attempt._id, score: 1, status: "COMPLETED" },
    ]) }) });
    const history = await service.completedAttempts(assignmentId.toString(), student);
    expect(history.attempts).toMatchObject([{ id: attempt._id.toString(), score: 1 }]);
    expect(attempts.find).toHaveBeenCalledWith({ assignmentId, studentId, status: "COMPLETED" });
  });
});
