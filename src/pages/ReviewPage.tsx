import { useCallback, useMemo } from 'react';
import { useContent } from '../app/providers/ContentProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { useAppStore } from '../application/store/appStore';
import { JapaneseText } from '../components/common/JapaneseText';
import { NeonButton, NeonLink } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { AnswerNotes } from '../components/quiz/AnswerNotes';
import { needsReview } from '../core/progress/progress';
import { useT } from '../localization/useT';
import { indexQuestions } from './shared/questions';
import { useLoaded } from './shared/useLoaded';

/** The questions the player has missed and not yet mastered, most-missed first. */
export function ReviewPage() {
  const { t } = useT();
  const content = useContent();
  const { storage, importedPacks } = usePlayerData();
  const showFurigana = useAppStore((state) => state.showFurigana);
  const questions = useMemo(() => indexQuestions([...content.questionPacks, ...importedPacks]), [content.questionPacks, importedPacks]);

  const load = useCallback(async () => (await storage.progress.listQuestionProgress()).filter(needsReview), [storage]);
  const { state, reload } = useLoaded(load);

  return (
    <PageShell title={t.review.title} backTo="/">
      <p className="mb-4 text-slate-300">{t.review.intro}</p>

      {state.status === 'loading' && <p role="status">{t.common.loading}</p>}
      {state.status === 'error' && (
        <div role="alert" className="panel flex flex-col items-start gap-3 rounded-xl p-5">
          <p>{t.storage.readError}</p>
          <NeonButton variant="secondary" onClick={reload}>
            {t.error.retry}
          </NeonButton>
        </div>
      )}
      {state.status === 'ready' &&
        (() => {
          // A question whose pack has since been removed cannot be shown, so it is left out.
          const items = state.data
            .flatMap((progress) => {
              const question = questions.get(progress.questionId);
              return question ? [{ progress, question }] : [];
            })
            .sort((a, b) => b.progress.incorrect + b.progress.timeouts - (a.progress.incorrect + a.progress.timeouts));

          if (items.length === 0) return <p className="text-lg font-semibold text-emerald-300">{t.review.empty}</p>;

          return (
            <>
              <NeonLink to="/practice?source=review" className="mb-4 self-start">
                {t.review.practice}
              </NeonLink>
              <ol className="flex flex-col gap-3">
                {items.map(({ progress, question }) => {
                  const correct = question.answers.find((answer) => answer.id === question.correctAnswer);
                  return (
                    <li key={question.id} className="panel rounded-lg p-4" data-question-id={question.id}>
                      <p className="text-xl font-bold leading-[2.1] text-white">
                        <JapaneseText text={question.question} furigana={question.furigana} showFurigana={showFurigana} />
                      </p>
                      <AnswerNotes question={question} correctChoice={correct && { label: correct.id, text: correct.text }} showExplanation />
                      <p className="mt-2 text-sm tabular-nums text-slate-400">
                        {t.review.counts(progress.incorrect, progress.timeouts, progress.correct)}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </>
          );
        })()}
    </PageShell>
  );
}
