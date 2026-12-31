import { randomUUID } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
import type { VocabularyQuestion } from "./vocabulary.schema.js";
import { validateVocabularyQuestions } from "./vocabulary.validation.js";

const fail = (message: string) => { throw new BadRequestException(message); };

export function parseVocabularyMarkdown(content: string): VocabularyQuestion[] {
  if (Buffer.byteLength(content, "utf8") > 1_048_576) fail("Markdown file must be at most 1 MiB");
  const lines = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const questions: VocabularyQuestion[] = [];
  let current: VocabularyQuestion | undefined;
  const entries: { term: string; meaning: string }[] = [];
  let table = false;

  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("<!--")) continue;
    const heading = /^##\s+(?:Câu\s*\d+\s*[:.-]\s*|Question\s*\d+\s*[:.-]\s*)?(.+)$/i.exec(line);
    if (heading) {
      current = { id: randomUUID(), title: heading[1].trim(), choices: [], correctChoiceId: "" };
      questions.push(current);
      continue;
    }
    if (current) {
      const choice = /^[-*]\s+\[([ xX])\]\s+(.+)$/.exec(line);
      if (choice) {
        const id = randomUUID();
        current.choices.push({ id, text: choice[2].trim() });
        if (choice[1].toLowerCase() === "x") {
          if (current.correctChoiceId) fail(`Question at line ${index + 1} has multiple correct choices`);
          current.correctChoiceId = id;
        }
        continue;
      }
      const explanation = /^(?:Giải thích|Explanation)\s*:\s*(.+)$/i.exec(line);
      if (explanation) { current.explanation = explanation[1].trim(); continue; }
      if (/^#/.test(line)) continue;
      fail(`Unsupported question content at line ${index + 1}`);
    }
    const cells = line.startsWith("|") && line.endsWith("|")
      ? line.slice(1, -1).split("|").map((cell) => cell.trim())
      : [];
    if (cells.length === 2 && /^(word|term|từ|từ vựng)$/i.test(cells[0]) && /^(meaning|definition|nghĩa|định nghĩa)$/i.test(cells[1])) {
      table = true;
      continue;
    }
    if (table && cells.length === 2 && cells.every((cell) => /^:?-{3,}:?$/.test(cell))) continue;
    if (table && cells.length === 2) { entries.push({ term: cells[0], meaning: cells[1] }); continue; }
    if (table && line.startsWith("|")) fail(`Invalid vocabulary table row at line ${index + 1}`);
  }

  if (questions.length && entries.length) fail("Use either question blocks or a vocabulary table in one file");
  if (entries.length) {
    const meanings = [...new Set(entries.map((entry) => entry.meaning))];
    if (meanings.length < 2) fail("Vocabulary table needs at least two distinct meanings");
    for (const [index, entry] of entries.entries()) {
      const distractors = meanings.filter((meaning) => meaning !== entry.meaning);
      const shift = index % distractors.length;
      const options = [entry.meaning, ...distractors.slice(shift).concat(distractors.slice(0, shift)).slice(0, 3)];
      const offset = index % options.length;
      const rotated = options.slice(offset).concat(options.slice(0, offset));
      const choices = rotated.map((text) => ({ id: randomUUID(), text }));
      questions.push({ id: randomUUID(), title: `What does “${entry.term}” mean?`, choices,
        correctChoiceId: choices[(options.length - offset) % options.length].id });
    }
  }
  if (!questions.length) fail("No vocabulary questions or word–meaning table found");
  if (questions.length > 100) fail("A Vocabulary Check supports at most 100 questions");
  for (const question of questions) {
    if (question.title.length > 500 || (question.explanation?.length ?? 0) > 1000 || question.choices.some((choice) => choice.text.length > 300))
      fail("A question, choice or explanation is too long");
  }
  validateVocabularyQuestions(questions, true);
  return questions;
}
