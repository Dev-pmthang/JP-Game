import type { Question, QuestionSet } from '../../core/schemas/question';

/** Every question of the given packs by id. If two packs share an id, the first pack wins. */
export function indexQuestions(packs: readonly QuestionSet[]): Map<string, Question> {
  const index = new Map<string, Question>();
  for (const pack of packs) {
    for (const question of pack.questions) {
      if (!index.has(question.id)) index.set(question.id, question);
    }
  }
  return index;
}
