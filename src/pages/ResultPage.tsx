import { useState } from 'react';
import { useContent } from '../app/providers/ContentProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { useAppStore } from '../application/store/appStore';
import { JapaneseText } from '../components/common/JapaneseText';
import { NeonButton, NeonLink } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import type { AnswerResolution, BattleResult } from '../core/battle/types';
import { localize } from '../core/schemas/localized';
import { summarize } from '../core/stats/summary';
import { useT } from '../localization/useT';

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-ink/60 px-3 py-2.5 ring-1 ring-white/10">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-xl font-black tabular-nums text-white">{value}</dd>
    </div>
  );
}

interface MissedQuestionProps {
  resolution: AnswerResolution;
  showFurigana: boolean;
  showExplanation: boolean;
}

function MissedQuestion({ resolution, showFurigana, showExplanation }: MissedQuestionProps) {
  const { t, language } = useT();
  const { question } = resolution;
  const textOf = (id: string | null) => question.answers.find((answer) => answer.id === id);
  const chosen = textOf(resolution.chosenAnswerId);
  const correct = textOf(resolution.correctAnswerId);
  const explanation = localize(question.explanation, language);
  const meaning = localize(question.translation, language);

  return (
    <li className="rounded-lg bg-ink/60 p-4 ring-1 ring-white/10" data-question-id={question.id}>
      <p className="text-xl font-bold leading-[2.1] text-white">
        <JapaneseText text={question.question} furigana={question.furigana} showFurigana={showFurigana} />
      </p>
      <p className="mt-2 text-slate-200">
        {t.result.yourAnswer}:{' '}
        {chosen ? (
          <strong lang="ja" className="text-rose-300">
            {chosen.id}. {chosen.text}
          </strong>
        ) : (
          <strong className="text-rose-300">{t.result.noAnswer}</strong>
        )}
      </p>
      {correct && (
        <p className="text-slate-200">
          {t.battle.correctAnswer}:{' '}
          <strong lang="ja" className="text-emerald-300">
            {correct.id}. {correct.text}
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
    </li>
  );
}

function headline(result: BattleResult, t: ReturnType<typeof useT>['t']): { title: string; reason: string; colour: string } {
  const reason =
    result.reason === 'ko' ? (result.winner === 'left' ? t.result.reason.ko : t.result.reason.koLost) : t.result.reason[result.reason];
  if (result.winner === 'left') return { title: t.result.victory, reason, colour: 'text-neon-yellow' };
  if (result.winner === 'right') return { title: t.result.defeat, reason, colour: 'text-rose-400' };
  return { title: t.result.draw, reason, colour: 'text-neon-cyan' };
}

/** The outcome of the last battle, its figures, and the questions that were missed. */
export function ResultPage() {
  const { t, language } = useT();
  const content = useContent();
  const { config } = usePlayerData();
  const lastBattle = useAppStore((state) => state.lastBattle);
  const showFurigana = useAppStore((state) => state.showFurigana);
  const [reviewOpen, setReviewOpen] = useState(false);

  if (!lastBattle) {
    return (
      <PageShell title={t.result.title} backTo="/">
        <div className="panel mx-auto mt-8 flex max-w-lg flex-col items-start gap-4 rounded-xl p-6">
          <h2 className="text-xl font-bold text-neon-yellow">{t.result.noResultTitle}</h2>
          <p className="text-slate-300">{t.result.noResultHint}</p>
          <NeonLink to="/select">{t.battle.goSelect}</NeonLink>
        </div>
      </PageShell>
    );
  }

  const { result } = lastBattle;
  const nameOf = (id: string): string => {
    const character = content.characters.find((candidate) => candidate.id === id);
    return character ? localize(character.name, language) : id;
  };
  const { left, right } = result.sides;
  const summary = summarize(left.stats);
  const top = headline(result, t);
  const missed = result.history.filter((resolution) => resolution.side === 'left' && resolution.outcome !== 'correct');

  return (
    <PageShell title={t.result.title} backTo="/">
      <section className="panel rounded-xl p-5 sm:p-6">
        <h2 className={`text-4xl font-black tracking-wide sm:text-5xl ${top.colour}`} data-testid="result-headline">
          {top.title}
        </h2>
        <p className="mt-1 text-lg text-slate-200" data-testid="result-reason">
          {top.reason}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-2.5">
          <Stat label={`${t.result.finalHp} · ${nameOf(lastBattle.playerId)}`} value={`${left.hp} / ${left.maxHp}`} />
          <Stat label={`${t.result.finalHp} · ${nameOf(lastBattle.opponentId)}`} value={`${right.hp} / ${right.maxHp}`} />
        </dl>

        <dl className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3" data-testid="result-stats">
          <Stat label={t.result.questions} value={summary.questions} />
          <Stat label={t.result.correct} value={summary.correct} />
          <Stat label={t.result.incorrect} value={summary.incorrect} />
          <Stat label={t.result.timeouts} value={summary.timeouts} />
          <Stat label={t.result.accuracy} value={`${Math.round(summary.accuracy * 100)}%`} />
          <Stat
            label={t.result.averageTime}
            value={summary.averageResponseMs === null ? t.result.noAnswers : t.result.seconds((summary.averageResponseMs / 1000).toFixed(1))}
          />
          <Stat label={t.result.maxCombo} value={summary.maxCombo} />
          <Stat label={t.result.criticals} value={summary.criticals} />
          <Stat label={t.result.damageDealt} value={summary.damageDealt} />
          <Stat label={t.result.damageTaken} value={summary.damageTaken} />
        </dl>

        <div className="mt-5 flex flex-wrap gap-3">
          {lastBattle.mode === 'versus' ? (
            <NeonLink to="/versus">{t.versus.again}</NeonLink>
          ) : (
            <>
              <NeonLink to="/battle">{t.result.rematch}</NeonLink>
              <NeonLink to="/select" variant="secondary">
                {t.result.changeFighters}
              </NeonLink>
            </>
          )}
          <NeonLink to="/" variant="secondary">
            {t.common.menu}
          </NeonLink>
        </div>
      </section>

      <section className="mt-5">
        {missed.length === 0 ? (
          <p className="text-lg font-semibold text-emerald-300">{t.result.noMistakes}</p>
        ) : (
          <>
            <NeonButton variant="secondary" aria-expanded={reviewOpen} aria-controls="missed-questions" onClick={() => setReviewOpen((open) => !open)}>
              {reviewOpen ? t.result.hideReview : t.result.review(missed.length)}
            </NeonButton>
            {reviewOpen && (
              <ol id="missed-questions" className="mt-4 flex flex-col gap-3">
                {missed.map((resolution) => (
                  <MissedQuestion
                    key={resolution.round}
                    resolution={resolution}
                    showFurigana={showFurigana}
                    showExplanation={config.learning.feedback !== 'none'}
                  />
                ))}
              </ol>
            )}
          </>
        )}
      </section>
    </PageShell>
  );
}
