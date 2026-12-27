import { BadRequestException } from "@nestjs/common";
import type { VocabularyQuestion } from "./vocabulary.schema.js";

export function validateVocabularyQuestions(
  questions: VocabularyQuestion[],
  requireComplete = false,
) {
  if (requireComplete && questions.length === 0)
    throw new BadRequestException(
      "Add at least one question before publishing",
    );
  const questionIds = new Set<string>();
  for (const question of questions) {
    if (!question.id?.trim() || (requireComplete && !question.title?.trim()))
      throw new BadRequestException("Each question needs a title");
    if (questionIds.has(question.id))
      throw new BadRequestException("Duplicate question ID");
    questionIds.add(question.id);
    if (question.choices.length < 2 || question.choices.length > 6)
      throw new BadRequestException("Each question needs 2 to 6 choices");
    const choiceIds = new Set<string>();
    for (const choice of question.choices) {
      if (!choice.id?.trim() || (requireComplete && !choice.text?.trim()))
        throw new BadRequestException("Each choice needs text");
      if (choiceIds.has(choice.id))
        throw new BadRequestException("Duplicate choice ID");
      choiceIds.add(choice.id);
    }
    if (requireComplete && !choiceIds.has(question.correctChoiceId))
      throw new BadRequestException(
        "Choose one correct answer for every question",
      );
  }
}

export function studentQuestions(questions: VocabularyQuestion[]) {
  return questions.map(({ id, title, imageAssetId, choices }) => ({
    id,
    title,
    imageAssetId,
    choices: choices.map(({ id: choiceId, text }) => ({ id: choiceId, text })),
  }));
}
