import { ExerciseQuestionType } from "../common/domain.js";
import { gradeExercise } from "./exercise.grading.js";
import { parseExerciseImport } from "./exercise-import.parser.js";
import type { ExerciseQuestion } from "./exercise.types.js";
import {
  sanitizeQuestions,
  validateExercise,
  validateReadingAnswer,
} from "./exercise.validation.js";

const questions: ExerciseQuestion[] = [
  {
    id: "mcq",
    type: ExerciseQuestionType.MULTIPLE_CHOICE,
    order: 0,
    points: 1,
    content: {
      options: [
        { id: "a", text: "Rice" },
        { id: "b", text: "Milk" },
      ],
    },
    answerKey: { correctOptionId: "b" },
    explanation: "Hidden",
  },
  {
    id: "fill",
    type: ExerciseQuestionType.FILL_BLANK,
    order: 1,
    points: 2,
    content: { template: "Drink [[b1]]" },
    answerKey: {
      blanks: [
        {
          id: "b1",
          acceptedAnswers: ["milk"],
          trim: true,
          caseSensitive: false,
          collapseWhitespace: true,
        },
      ],
    },
  },
  {
    id: "match",
    type: ExerciseQuestionType.IMAGE_MATCH,
    order: 2,
    points: 2,
    content: {
      pairs: [
        { id: "p1", imageAssetId: "asset-1", label: "Apple" },
        { id: "p2", imageAssetId: "asset-2", label: "Milk" },
      ],
    },
  },
  {
    id: "order",
    type: ExerciseQuestionType.SENTENCE_ORDER,
    order: 3,
    points: 2,
    content: {
      blocks: [
        { id: "t1", text: "She" },
        { id: "t2", text: "runs." },
      ],
    },
    answerKey: { correctBlockIds: ["t1", "t2"] },
  },
  {
    id: "voice",
    type: ExerciseQuestionType.READ_ALOUD,
    order: 4,
    points: 3,
    content: { passage: "Read this.", maxDurationSeconds: 30 },
  },
];

const readingQuestions: ExerciseQuestion[] = [
  {
    id: "cloze",
    type: ExerciseQuestionType.READING_CLOZE,
    order: 0,
    points: 6,
    prompt: "Choose",
    content: {
      title: "Breakfast",
      passage: "I eat [[B1]] and drink [[B2]].",
      blanks: [
        {
          id: "B1",
          options: [
            { id: "B1-a", text: "bread" },
            { id: "B1-b", text: "rice" },
            { id: "B1-c", text: "cake" },
          ],
        },
        {
          id: "B2",
          options: [
            { id: "B2-a", text: "tea" },
            { id: "B2-b", text: "milk" },
            { id: "B2-c", text: "water" },
          ],
        },
      ],
    },
    answerKey: {
      blanks: [
        { id: "B1", correctOptionId: "B1-a" },
        { id: "B2", correctOptionId: "B2-b" },
      ],
    },
  },
  {
    id: "tf",
    type: ExerciseQuestionType.READING_TRUE_FALSE,
    order: 1,
    points: 4,
    prompt: "True or False",
    content: {
      title: "Tom",
      passage: "Tom cooks rice.",
      statements: [
        { id: "Q1", text: "Tom cooks rice." },
        { id: "Q2", text: "Tom cooks pasta." },
      ],
    },
    answerKey: {
      statements: [
        { id: "Q1", correctAnswer: true },
        { id: "Q2", correctAnswer: false },
      ],
    },
  },
];

describe("interactive exercise core", () => {
  it("validates all five supported question types", () =>
    expect(validateExercise([], questions)).toMatchObject({
      valid: true,
      totalPoints: 10,
    }));
  it("never exposes answer keys or explanations in student questions", () => {
    const result = sanitizeQuestions(questions);
    expect(result[0]).not.toHaveProperty("answerKey");
    expect(result[0]).not.toHaveProperty("explanation");
    expect(result[2].content).not.toHaveProperty("pairs");
  });
  it("grades deterministic questions with partial fill and match credit", () => {
    const result = gradeExercise(questions, [
      { questionId: "mcq", payload: { selectedOptionId: "b" } },
      { questionId: "fill", payload: { blanks: { b1: "  Milk " } } },
      { questionId: "match", payload: { matches: { p1: "p1", p2: "wrong" } } },
      { questionId: "order", payload: { selectedBlockIds: ["t1", "t2"] } },
    ]);
    expect(result.autoPoints).toBe(6);
    expect(result.needsReview).toBe(true);
  });
  it("parses strict exercise fences and reports source lines", () => {
    const imported = parseExerciseImport(
      `---\ntitle: Test\n---\n\n\`\`\`exercise\n${JSON.stringify(questions[0])}\n\`\`\``,
    );
    expect(imported.valid).toBe(true);
    expect(imported.metadata.title).toBe("Test");
    expect(imported.questions).toHaveLength(1);
  });
  it("does not strip Vietnamese diacritics while normalizing fill answers", () => {
    const vietnamese: ExerciseQuestion[] = [
      {
        ...questions[1],
        answerKey: {
          blanks: [
            { id: "b1", acceptedAnswers: ["sữa"], caseSensitive: false },
          ],
        },
      },
    ];
    expect(
      gradeExercise(vietnamese, [
        { questionId: "fill", payload: { blanks: { b1: "SỮA" } } },
      ]).autoPoints,
    ).toBe(2);
    expect(
      gradeExercise(vietnamese, [
        { questionId: "fill", payload: { blanks: { b1: "sua" } } },
      ]).autoPoints,
    ).toBe(0);
  });
  it("validates, sanitizes and partially grades both reading types", () => {
    expect(validateExercise([], readingQuestions)).toMatchObject({
      valid: true,
      totalPoints: 10,
    });
    expect(sanitizeQuestions(readingQuestions)[0]).not.toHaveProperty(
      "answerKey",
    );
    const result = gradeExercise(readingQuestions, [
      { questionId: "cloze", payload: { blanks: { B1: "B1-a", B2: "B2-a" } } },
      { questionId: "tf", payload: { statements: { Q1: true, Q2: true } } },
    ]);
    expect(result.autoPoints).toBe(5);
  });
  it("rejects cross-blank options and non-boolean true/false answers", () => {
    expect(
      validateReadingAnswer(readingQuestions[0], { blanks: { B1: "B2-b" } }),
    ).toContain("Invalid option");
    expect(
      validateReadingAnswer(readingQuestions[1], {
        statements: { Q1: "true" },
      }),
    ).toContain("Invalid answer");
  });
  it("imports multiple reading blocks and keeps the legacy importer compatible", () => {
    const imported = parseExerciseImport(
      `\uFEFF## Exercise: READING_CLOZE\r\n\r\nTitle: Breakfast\r\nInstruction: Choose.\r\n\r\n### Passage\r\nI eat [[B1]].\r\n\r\n### Blanks\r\n#### B1\r\nA. bread\r\nB. rice\r\nC. cake\r\nAnswer: A\r\n\r\n## Exercise: READING_TRUE_FALSE\r\n\r\nTitle: Tom\r\nInstruction: Read.\r\n\r\n### Passage\r\nTom cooks rice.\r\n\r\n### Statements\r\n#### Q1\r\nStatement: Tom cooks rice.\r\nAnswer: TRUE`,
    );
    expect(imported.valid).toBe(true);
    expect(imported.questions.map((question) => question.type)).toEqual([
      ExerciseQuestionType.READING_CLOZE,
      ExerciseQuestionType.READING_TRUE_FALSE,
    ]);
  });
  it("reports invalid reading configuration instead of silently repairing it", () => {
    const imported = parseExerciseImport(
      `## Exercise: READING_CLOZE\n\n### Passage\nChoose [[B1]].\n\n### Blanks\n#### B1\nA. same\nB. same\nAnswer: D`,
    );
    expect(imported.valid).toBe(false);
    expect(
      imported.errors.some((error) =>
        error.message.includes("exactly 3 unique"),
      ),
    ).toBe(true);
  });
});
