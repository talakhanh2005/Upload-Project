import { createHash } from "node:crypto";
import { ExerciseQuestionType } from "../common/domain.js";
import type {
  ExerciseQuestion,
  ExerciseSection,
  ValidationIssue,
} from "./exercise.types.js";
import { validateExercise } from "./exercise.validation.js";

function parseFrontMatter(source: string) {
  const metadata: Record<string, string> = {};
  const match = source.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  if (!match) return metadata;
  for (const line of match[1].split(/\r?\n/)) {
    const parts = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (parts)
      metadata[parts[1]] = parts[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return metadata;
}

const lineNumber = (source: string, index: number) =>
  source.slice(0, index).split(/\r?\n/).length;

function sectionBody(block: string, heading: string) {
  const match = block.match(
    new RegExp(
      `(?:^|\\r?\\n)###\\s+${heading}\\s*\\r?\\n([\\s\\S]*?)(?=\\r?\\n###\\s+|$)`,
      "i",
    ),
  );
  return match?.[1].replace(/^\s+|\s+$/g, "") ?? "";
}

function metadataValue(block: string, name: string) {
  return block.match(new RegExp(`^${name}:\\s*(.*)$`, "im"))?.[1].trim() ?? "";
}

function itemBlocks(body: string) {
  return [
    ...body.matchAll(
      /(?:^|\r?\n)####\s+([A-Za-z0-9_-]+)\s*\r?\n([\s\S]*?)(?=\r?\n####\s+|$)/g,
    ),
  ];
}

function parseReadingBlocks(source: string, errors: ValidationIssue[]) {
  const questions: ExerciseQuestion[] = [];
  const headers = [...source.matchAll(/^##\s+Exercise:\s*([^\r\n]+)\s*$/gim)];
  headers.forEach((header, order) => {
    const type = header[1].trim().toUpperCase();
    const start = header.index ?? 0;
    const end = headers[order + 1]?.index ?? source.length;
    const block = source.slice(start, end);
    const baseLine = lineNumber(source, start);
    if (
      type !== ExerciseQuestionType.READING_CLOZE &&
      type !== ExerciseQuestionType.READING_TRUE_FALSE
    ) {
      errors.push({
        path: "source",
        line: baseLine,
        message: `Unsupported reading exercise type: ${type}`,
      });
      return;
    }
    const passage = sectionBody(block, "Passage");
    const title = metadataValue(block, "Title");
    const instruction = metadataValue(block, "Instruction");
    const id = `reading-${order + 1}`;
    if (type === ExerciseQuestionType.READING_CLOZE) {
      const blanksBody = sectionBody(block, "Blanks");
      const blanks: Array<{
        id: string;
        options: Array<{ id: string; text: string }>;
      }> = [];
      const answerBlanks: Array<{
        id: string;
        correctOptionId: string;
        explanation?: string;
      }> = [];
      for (const item of itemBlocks(blanksBody)) {
        const blankId = item[1];
        const itemLine =
          baseLine + lineNumber(block, block.indexOf(item[0])) - 1;
        if (blanks.some((blank) => blank.id === blankId)) {
          errors.push({
            path: `questions.${id}.content.blanks`,
            line: itemLine,
            message: `Duplicate blank id: ${blankId}`,
          });
          continue;
        }
        const options = ["A", "B", "C"].flatMap((letter) => {
          const value = item[2]
            .match(new RegExp(`^${letter}\\.\\s*(.*)$`, "im"))?.[1]
            .trim();
          return value === undefined
            ? []
            : [{ id: `${blankId}-${letter.toLowerCase()}`, text: value }];
        });
        const answer =
          item[2]
            .match(/^Answer:\s*([^\r\n]*)$/im)?.[1]
            .trim()
            .toUpperCase() ?? "";
        const explanation = item[2]
          .match(/^Explanation:\s*(.*)$/im)?.[1]
          .trim();
        blanks.push({ id: blankId, options });
        answerBlanks.push({
          id: blankId,
          correctOptionId: /^[ABC]$/.test(answer)
            ? `${blankId}-${answer.toLowerCase()}`
            : answer,
          ...(explanation ? { explanation } : {}),
        });
      }
      questions.push({
        id,
        type,
        order,
        points: blanks.length || 1,
        prompt: instruction,
        content: { title, passage, blanks },
        answerKey: { blanks: answerBlanks },
      });
    } else {
      const statementsBody = sectionBody(block, "Statements");
      const statements: Array<{ id: string; text: string }> = [];
      const answerStatements: Array<{
        id: string;
        correctAnswer: boolean | string;
        explanation?: string;
      }> = [];
      for (const item of itemBlocks(statementsBody)) {
        const statementId = item[1];
        const itemLine =
          baseLine + lineNumber(block, block.indexOf(item[0])) - 1;
        if (statements.some((statement) => statement.id === statementId)) {
          errors.push({
            path: `questions.${id}.content.statements`,
            line: itemLine,
            message: `Duplicate statement id: ${statementId}`,
          });
          continue;
        }
        const text = item[2].match(/^Statement:\s*(.*)$/im)?.[1].trim() ?? "";
        const rawAnswer =
          item[2]
            .match(/^Answer:\s*([^\r\n]*)$/im)?.[1]
            .trim()
            .toLowerCase() ?? "";
        const explanation = item[2]
          .match(/^Explanation:\s*(.*)$/im)?.[1]
          .trim();
        statements.push({ id: statementId, text });
        answerStatements.push({
          id: statementId,
          correctAnswer:
            rawAnswer === "true"
              ? true
              : rawAnswer === "false"
                ? false
                : rawAnswer,
          ...(explanation ? { explanation } : {}),
        });
      }
      questions.push({
        id,
        type,
        order,
        points: statements.length || 1,
        prompt: instruction,
        content: { title, passage, statements },
        answerKey: { statements: answerStatements },
      });
    }
  });
  return questions;
}

export function parseExerciseImport(source: string) {
  source = source.replace(/^\uFEFF/, "");
  const metadata = parseFrontMatter(source);
  const errors: ValidationIssue[] = [];
  const questions: ExerciseQuestion[] = [];
  const hasReadingBlocks = /^##\s+Exercise:/im.test(source);
  const block = /```exercise\s*\r?\n([\s\S]*?)\r?\n```/g;
  for (const match of hasReadingBlocks ? [] : source.matchAll(block)) {
    const line = source.slice(0, match.index).split(/\r?\n/).length;
    try {
      const parsed = JSON.parse(match[1]) as ExerciseQuestion;
      if (!parsed || typeof parsed !== "object")
        throw new Error("Exercise block must contain a JSON object");
      parsed.order = Number.isFinite(parsed.order)
        ? parsed.order
        : questions.length;
      if (!Object.values(ExerciseQuestionType).includes(parsed.type))
        throw new Error(`Unsupported type: ${String(parsed.type)}`);
      questions.push(parsed);
    } catch (error) {
      errors.push({
        path: "source",
        line,
        message:
          error instanceof Error ? error.message : "Invalid exercise JSON",
      });
    }
  }
  if (hasReadingBlocks) questions.push(...parseReadingBlocks(source, errors));
  if (!questions.length && !errors.length)
    errors.push({
      path: "source",
      message: "No ```exercise blocks or ## Exercise: blocks found",
    });
  const sectionId = "section-1";
  const sections: ExerciseSection[] = [
    { id: sectionId, title: metadata.section || "Exercises", order: 0 },
  ];
  for (const question of questions)
    question.sectionId = question.sectionId || sectionId;
  const report = validateExercise(sections, questions);
  return {
    metadata,
    sections,
    questions,
    sha256: createHash("sha256").update(source).digest("hex"),
    valid: errors.length === 0 && report.valid,
    errors: [...errors, ...report.errors],
    warnings: report.warnings,
    totalPoints: report.totalPoints,
  };
}
