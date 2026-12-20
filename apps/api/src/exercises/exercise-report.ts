import { ExerciseQuestionType } from "../common/domain.js";
import type { ExerciseAnswer, ExerciseQuestion } from "./exercise.types.js";

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const items = (value: unknown) =>
  Array.isArray(value) ? value.map(record) : [];
const normalized = (value: unknown, rule: Record<string, unknown>) => {
  let text = typeof value === "string" ? value.normalize("NFC") : "";
  if (rule.trim !== false) text = text.trim();
  if (rule.collapseWhitespace !== false) text = text.replace(/\s+/g, " ");
  if (rule.caseSensitive !== true) text = text.toLocaleLowerCase();
  return text;
};

export function buildExerciseReport(
  questions: ExerciseQuestion[],
  answers: ExerciseAnswer[],
  scores: Array<{ questionId: string; points: number; maxPoints: number }>,
) {
  const byQuestion = new Map(
    answers.map((answer) => [answer.questionId, answer.payload]),
  );
  const byScore = new Map(scores.map((score) => [score.questionId, score]));
  const findings = questions.map((question, index) => {
    const answer = record(byQuestion.get(question.id));
    const key = record(question.answerKey);
    const issues: string[] = [];
    if (
      question.type === ExerciseQuestionType.MULTIPLE_CHOICE &&
      answer.selectedOptionId !== key.correctOptionId
    )
      issues.push(
        answer.selectedOptionId
          ? "Chọn đáp án chưa đúng."
          : "Chưa chọn đáp án.",
      );
    if (question.type === ExerciseQuestionType.FILL_BLANK) {
      const values = record(answer.blanks);
      items(key.blanks).forEach((blank, blankIndex) => {
        const actual = values[String(blank.id)];
        const accepted = Array.isArray(blank.acceptedAnswers)
          ? blank.acceptedAnswers
          : [];
        if (
          !accepted.some(
            (value) => normalized(actual, blank) === normalized(value, blank),
          )
        )
          issues.push(
            `Ô ${blankIndex + 1}: ${actual ? "điền chưa đúng" : "chưa điền"}.`,
          );
      });
    }
    if (question.type === ExerciseQuestionType.IMAGE_MATCH) {
      const matches = record(answer.matches);
      items(question.content.pairs).forEach((pair, pairIndex) => {
        if (matches[String(pair.id)] !== pair.id)
          issues.push(
            `Cặp hình ${pairIndex + 1}: ${matches[String(pair.id)] ? "ghép chưa đúng" : "chưa ghép"}.`,
          );
      });
    }
    if (question.type === ExerciseQuestionType.SENTENCE_ORDER) {
      const selected = Array.isArray(answer.selectedBlockIds)
        ? answer.selectedBlockIds
        : [];
      const correct = Array.isArray(key.correctBlockIds)
        ? key.correctBlockIds
        : [];
      if (JSON.stringify(selected) !== JSON.stringify(correct))
        issues.push(
          selected.length ? "Thứ tự câu chưa đúng." : "Chưa sắp xếp câu.",
        );
    }
    if (question.type === ExerciseQuestionType.READING_CLOZE) {
      const values = record(answer.blanks);
      items(key.blanks).forEach((blank, blankIndex) => {
        if (values[String(blank.id)] !== blank.correctOptionId)
          issues.push(
            `Ô đọc hiểu ${blankIndex + 1}: ${values[String(blank.id)] ? "chọn chưa đúng" : "chưa chọn"}.`,
          );
      });
    }
    if (question.type === ExerciseQuestionType.READING_TRUE_FALSE) {
      const values = record(answer.statements);
      items(key.statements).forEach((statement, statementIndex) => {
        const id = String(statement.id);
        if (
          !Object.prototype.hasOwnProperty.call(values, id) ||
          values[id] !== statement.correctAnswer
        )
          issues.push(
            `Nhận định ${statementIndex + 1}: ${Object.prototype.hasOwnProperty.call(values, id) ? "đánh giá chưa đúng" : "chưa trả lời"}.`,
          );
      });
    }
    if (question.type === ExerciseQuestionType.READ_ALOUD)
      issues.push(
        answer.audioAssetId
          ? "Cần giáo viên nghe và chấm bản ghi âm."
          : "Chưa có bản ghi âm; cần giáo viên xem xét.",
      );
    return {
      questionId: question.id,
      questionNumber: index + 1,
      prompt: question.prompt ?? `Câu ${index + 1}`,
      points: byScore.get(question.id)?.points ?? 0,
      maxPoints: question.points,
      issues,
    };
  });
  const incorrect = findings.filter(
    (item) =>
      item.issues.length &&
      !questions.find(
        (q) =>
          q.id === item.questionId &&
          q.type === ExerciseQuestionType.READ_ALOUD,
      ),
  );
  const needsVoiceReview = findings.some((item) =>
    item.issues.some((issue) => issue.includes("bản ghi âm")),
  );
  const suggestedFeedback = incorrect.length
    ? `Em cần xem lại ${incorrect.map((item) => `câu ${item.questionNumber}`).join(", ")}. ${incorrect
        .flatMap((item) => item.issues)
        .slice(0, 3)
        .join(" ")}`
    : "Em đã hoàn thành đúng các câu được chấm tự động.";
  return {
    findings,
    incorrectCount: incorrect.length,
    needsVoiceReview,
    suggestedFeedback:
      `${suggestedFeedback}${needsVoiceReview ? " Phần đọc thành tiếng đang chờ giáo viên kiểm tra." : ""}`.slice(
        0,
        4000,
      ),
  };
}
