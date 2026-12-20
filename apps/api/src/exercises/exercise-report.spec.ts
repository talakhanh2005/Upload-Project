import { ExerciseQuestionType } from "../common/domain.js";
import { gradeExercise } from "./exercise.grading.js";
import { buildExerciseReport } from "./exercise-report.js";
import type { ExerciseQuestion } from "./exercise.types.js";

describe("automatic review report", () => {
  it("identifies wrong subitems, preserves false as an answer, and flags audio for manual review", () => {
    const questions: ExerciseQuestion[] = [
      {
        id: "reading",
        order: 0,
        type: ExerciseQuestionType.READING_TRUE_FALSE,
        points: 2,
        content: {},
        answerKey: {
          statements: [
            { id: "a", correctAnswer: false },
            { id: "b", correctAnswer: true },
          ],
        },
      },
      {
        id: "voice",
        order: 1,
        type: ExerciseQuestionType.READ_ALOUD,
        points: 2,
        content: { passage: "Hello" },
      },
    ];
    const answers = [
      {
        questionId: "reading",
        payload: { statements: { a: false, b: false } },
      },
      { questionId: "voice", payload: { audioAssetId: "asset" } },
    ];
    const graded = gradeExercise(questions, answers);
    const report = buildExerciseReport(
      questions,
      answers,
      graded.questionScores,
    );
    expect(report.incorrectCount).toBe(1);
    expect(report.findings[0].issues).toEqual([
      "Nhận định 2: đánh giá chưa đúng.",
    ]);
    expect(report.needsVoiceReview).toBe(true);
    expect(report.suggestedFeedback).toContain("câu 1");
  });
});
