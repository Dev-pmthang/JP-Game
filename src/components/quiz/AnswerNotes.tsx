import type { Choice } from '../../core/quiz/QuizManager';
import { localize } from '../../core/schemas/localized';
import type { Question } from '../../core/schemas/question';
import { useT } from '../../localization/useT';

interface AnswerNotesProps {
  question: Question;
  /** Shown as "Correct answer: B. で". Omit when the player already chose it. */
  correctChoice?: Pick<Choice, 'label' | 'text'>;
  showExplanation: boolean;
}

/** What a learner reads after answering: the correct answer, why, and what the sentence means. */
export function AnswerNotes({ question, correctChoice, showExplanation }: AnswerNotesProps) {
  const { t, language } = useT();
  const explanation = localize(question.explanation, language);
  const meaning = localize(question.translation, language);

  return (
    <>
      {correctChoice && (
        <p className="mt-2 text-slate-200">
          {t.battle.correctAnswer}:{' '}
          <strong lang="ja" className="text-lg text-emerald-300">
            {correctChoice.label}. {correctChoice.text}
          </strong>
        </p>
      )}
      {showExplanation && explanation && (
        <p className="mt-2 text-slate-200">
          <span className="font-semibold text-slate-100">{t.battle.explanation}:</span> {explanation}
        </p>
      )}
      {showExplanation && meaning && (
        <p className="mt-1 text-slate-300">
          <span className="font-semibold text-slate-100">{t.battle.meaning}:</span> {meaning}
        </p>
      )}
    </>
  );
}
