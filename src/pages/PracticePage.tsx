import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useBattleEnvironment } from '../app/providers/BattleEnvironment';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { useAppStore } from '../application/store/appStore';
import { JapaneseText } from '../components/common/JapaneseText';
import { NeonButton, NeonLink } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { AnswerGrid } from '../components/quiz/AnswerGrid';
import { AnswerNotes } from '../components/quiz/AnswerNotes';
import { playableQuestions, practiceQuestions } from '../core/character/questionPool';
import { needsReview } from '../core/progress/progress';
import { evaluateAnswer, QuizManager, type PreparedQuestion } from '../core/quiz/QuizManager';
import type { AnswerId, PlayableQuestion } from '../core/schemas/question';
import { createRng } from '../core/util/rng';
import { useT } from '../localization/useT';
import { usePackLibrary } from './shared/usePackLibrary';
import { useLoaded } from './shared/useLoaded';

/** Questions in one practice session. A shorter pool is used whole. */
export const PRACTICE_LENGTH = 10;

type Source = 'all' | 'review';

/**
 * Untimed practice: no opponent, no HP, no clock. Each answer still counts
 * towards the player's per-question progress, so practising clears the review list.
 */
export function PracticePage() {
  const { t } = useT();
  const { storage } = usePlayerData();
  const [params] = useSearchParams();
  const source: Source = params.get('source') === 'review' ? 'review' : 'all';
  const [session, setSession] = useState(0);

  // "All questions" means the packs that are switched on. Mistakes are practised whichever pack they are in.
  const library = usePackLibrary();
  const playable = useMemo(
    () => (source === 'all' ? practiceQuestions(library).questions : playableQuestions([...library.bundled, ...library.imported])),
    [source, library],
  );

  const load = useCallback(async (): Promise<PlayableQuestion[]> => {
    if (source === 'all') return playable;
    const due = new Set((await storage.progress.listQuestionProgress()).filter(needsReview).map((progress) => progress.questionId));
    return playable.filter((question) => due.has(question.id));
  }, [source, playable, storage]);
  const { state, reload } = useLoaded(load);

  // A new session re-reads the review list, which the last session may have shortened.
  const startAgain = (): void => {
    setSession((value) => value + 1);
    reload();
  };

  const tab = (target: Source, label: string) => (
    <Link
      to={target === 'review' ? '/practice?source=review' : '/practice'}
      aria-current={source === target ? 'page' : undefined}
      className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ring-1 ${
        source === target ? 'bg-neon-cyan text-ink ring-neon-cyan' : 'text-neon-cyan ring-neon-cyan/40 hover:bg-neon-cyan/15'
      }`}
    >
      {label}
    </Link>
  );

  return (
    <PageShell title={t.practice.title} backTo="/">
      <p className="mb-3 text-slate-300">{t.practice.intro}</p>
      <nav className="mb-4 flex flex-wrap gap-2">
        {tab('all', t.practice.sourceAll)}
        {tab('review', t.practice.sourceReview)}
      </nav>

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
        (state.data.length === 0 ? (
          <p className="text-lg font-semibold text-emerald-300">{t.review.empty}</p>
        ) : (
          <PracticeSession key={`${source}-${session}`} pool={state.data} onAgain={startAgain} />
        ))}
    </PageShell>
  );
}

interface PracticeSessionProps {
  pool: readonly PlayableQuestion[];
  onAgain(): void;
}

function PracticeSession({ pool, onAgain }: PracticeSessionProps) {
  const { t } = useT();
  const { config, recordAnswers } = usePlayerData();
  const { nextSeed } = useBattleEnvironment();
  const showFurigana = useAppStore((state) => state.showFurigana);
  const setShowFurigana = useAppStore((state) => state.setShowFurigana);

  const [questions] = useState<PreparedQuestion[]>(() => {
    const quiz = new QuizManager(pool, {
      rng: createRng(nextSeed()),
      shuffleAnswers: config.battle.shuffleAnswers,
      defaultTimeLimitSec: config.battle.questionTimeout,
    });
    return Array.from({ length: Math.min(pool.length, PRACTICE_LENGTH) }, () => quiz.next());
  });
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<AnswerId | null>(null);
  const [correctCount, setCorrectCount] = useState(0);

  const current = questions[index];

  if (!current) {
    return (
      <section className="panel rounded-xl p-6" data-testid="practice-done">
        <h2 className="text-3xl font-black text-neon-yellow">{t.practice.doneTitle}</h2>
        <p className="mt-2 text-xl text-white">{t.practice.score(correctCount, questions.length)}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <NeonButton onClick={onAgain}>{t.practice.again}</NeonButton>
          <NeonLink to="/review" variant="secondary">
            {t.menu.review}
          </NeonLink>
          <NeonLink to="/" variant="secondary">
            {t.common.menu}
          </NeonLink>
        </div>
      </section>
    );
  }

  const { question, choices } = current;
  const answered = chosen !== null;
  const wasCorrect = answered && evaluateAnswer(question, chosen);

  const answer = (answerId: AnswerId): void => {
    if (answered) return;
    const correct = evaluateAnswer(question, answerId);
    setChosen(answerId);
    if (correct) setCorrectCount((value) => value + 1);
    void recordAnswers([{ questionId: question.id, outcome: correct ? 'correct' : 'incorrect' }]);
  };

  const next = (): void => {
    setChosen(null);
    setIndex((value) => value + 1);
  };

  return (
    <section className="panel rounded-xl p-4 sm:p-5" aria-label={t.practice.position(index + 1, questions.length)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-slate-200" data-testid="practice-position">
          {t.practice.position(index + 1, questions.length)}
        </span>
        <span className="rounded bg-neon-violet/30 px-2 py-0.5 font-semibold text-violet-100">{t.category[question.category]}</span>
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-slate-200">
          <input
            type="checkbox"
            checked={showFurigana}
            onChange={(event) => setShowFurigana(event.target.checked)}
            className="h-5 w-5 accent-cyan-400"
          />
          {t.battle.showFurigana}
        </label>
      </div>

      <p
        className="mb-4 text-[clamp(1.3rem,4.6vw,2rem)] font-bold leading-[2.1] text-white"
        data-testid="question-text"
        data-question-id={question.id}
      >
        <JapaneseText text={question.question} furigana={question.furigana} showFurigana={showFurigana} />
      </p>

      <AnswerGrid
        key={index}
        choices={choices}
        label={t.battle.answers}
        accepting={!answered}
        reveal={answered ? { correctId: question.correctAnswer, chosenId: chosen } : undefined}
        onAnswer={answer}
      />

      {answered && (
        <div className="mt-4 rounded-lg bg-ink/60 p-4 ring-1 ring-white/10" data-testid="feedback" data-outcome={wasCorrect ? 'correct' : 'incorrect'}>
          <p role="status">
            <strong className={`text-xl font-black ${wasCorrect ? 'text-emerald-300' : 'text-rose-300'}`}>
              {wasCorrect ? t.battle.correct : t.battle.incorrect}
            </strong>
          </p>
          <AnswerNotes
            question={question}
            correctChoice={wasCorrect ? undefined : choices.find((choice) => choice.id === question.correctAnswer)}
            showExplanation
          />
          <NeonButton variant="secondary" onClick={next} className="mt-3">
            {index + 1 === questions.length ? t.practice.finish : t.practice.next}
          </NeonButton>
        </div>
      )}
    </section>
  );
}
