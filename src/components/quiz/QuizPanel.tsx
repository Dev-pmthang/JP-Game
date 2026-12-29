import { useEffect, useRef } from 'react';
import type { AnswerResolution, BattleSnapshot } from '../../core/battle/types';
import { localize } from '../../core/schemas/localized';
import type { AnswerId } from '../../core/schemas/question';
import { useT } from '../../localization/useT';
import { JapaneseText } from '../common/JapaneseText';
import { NeonButton } from '../common/NeonButton';

interface QuizPanelProps {
  snapshot: BattleSnapshot;
  showFurigana: boolean;
  /** Whether the explanation and translation are shown after each answer. */
  showExplanations: boolean;
  onToggleFurigana(show: boolean): void;
  onAnswer(answerId: AnswerId): void;
  onContinue(): void;
}

function choiceStyle(choiceId: AnswerId, resolution: AnswerResolution | undefined, accepting: boolean): string {
  if (!resolution) {
    return accepting
      ? 'bg-panel-2 ring-neon-cyan/40 hover:bg-neon-cyan/15 hover:ring-neon-cyan active:translate-y-px'
      : 'bg-panel-2 opacity-60 ring-white/10';
  }
  if (choiceId === resolution.correctAnswerId) return 'bg-emerald-500/25 ring-2 ring-emerald-400';
  if (choiceId === resolution.chosenAnswerId) return 'bg-rose-500/25 ring-2 ring-rose-400';
  return 'bg-panel-2 opacity-45 ring-white/10';
}

/**
 * The question, its countdown, the four answers and the feedback after an
 * answer. It displays what the battle snapshot says and reports clicks; it
 * decides nothing about correctness or damage.
 */
export function QuizPanel({ snapshot, showFurigana, showExplanations, onToggleFurigana, onAnswer, onContinue }: QuizPanelProps) {
  const { t, language } = useT();
  const prepared = snapshot.question;
  const resolution = snapshot.roundResolutions.left;
  const accepting = snapshot.state === 'questionActive' && !resolution;
  const canContinue = snapshot.state === 'feedback';
  const answersRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  // Focus must never rest on an answer once it is locked: the same key press that
  // continues would otherwise land on that button and answer the next question.
  useEffect(() => {
    const focused = document.activeElement;
    if (!accepting && focused instanceof HTMLElement && answersRef.current?.contains(focused)) focused.blur();
  }, [accepting]);

  // When the player may continue, the Continue button takes focus unless they have moved elsewhere.
  useEffect(() => {
    if (canContinue && (document.activeElement === document.body || document.activeElement === null)) {
      continueRef.current?.focus();
    }
  }, [canContinue]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (accepting && prepared) {
        const byNumber = prepared.choices[Number(event.key) - 1];
        const byLetter = prepared.choices.find((choice) => choice.label.toLowerCase() === event.key.toLowerCase());
        const choice = byNumber ?? byLetter;
        if (choice) {
          event.preventDefault();
          onAnswer(choice.id);
        }
      } else if (canContinue && event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        onContinue();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [accepting, canContinue, prepared, onAnswer, onContinue]);

  if (!prepared) {
    return (
      <section className="panel grid min-h-56 place-items-center rounded-xl p-6" aria-live="polite">
        <p className="text-2xl font-black tracking-widest text-neon-yellow">{t.battle.getReady}</p>
      </section>
    );
  }

  const { question, choices } = prepared;
  const ratio = snapshot.questionLimitMs > 0 ? snapshot.questionRemainingMs / snapshot.questionLimitMs : 0;
  const secondsLeft = Math.ceil(snapshot.questionRemainingMs / 1000);
  const correctChoice = choices.find((choice) => choice.id === question.correctAnswer);
  const explanation = localize(question.explanation, language);
  const meaning = localize(question.translation, language);

  return (
    <section className="panel rounded-xl p-4 sm:p-5" aria-label={t.battle.round(snapshot.round)}>
      <div className="mb-3 flex items-center gap-3">
        <div
          role="progressbar"
          aria-label={t.battle.questionTime}
          aria-valuemin={0}
          aria-valuemax={Math.round(snapshot.questionLimitMs / 1000)}
          aria-valuenow={secondsLeft}
          className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800"
        >
          <div
            className={`h-full rounded-full ${ratio > 0.5 ? 'bg-neon-cyan' : ratio > 0.25 ? 'bg-amber-400' : 'bg-rose-500'}`}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
        <span className="w-9 text-right text-lg font-black tabular-nums text-white" data-testid="question-seconds">
          {secondsLeft}
        </span>
      </div>

      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span className="rounded bg-neon-violet/30 px-2 py-0.5 font-semibold text-violet-100">{t.category[question.category]}</span>
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-slate-200">
          <input
            type="checkbox"
            checked={showFurigana}
            onChange={(event) => onToggleFurigana(event.target.checked)}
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

      <div ref={answersRef} key={snapshot.round} role="group" aria-label={t.battle.answers} className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            disabled={!accepting}
            onClick={() => onAnswer(choice.id)}
            data-answer-id={choice.id}
            className={`flex min-h-14 items-center gap-3 rounded-lg px-3 py-2.5 text-left ring-1 transition disabled:cursor-default ${choiceStyle(
              choice.id,
              resolution,
              accepting,
            )}`}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-neon-cyan/20 text-sm font-black text-neon-cyan">
              {choice.label}
            </span>
            <span lang="ja" className="text-lg font-semibold text-white sm:text-xl">
              {choice.text}
            </span>
          </button>
        ))}
      </div>

      {resolution ? (
        <div className="mt-4 rounded-lg bg-ink/60 p-4 ring-1 ring-white/10" data-testid="feedback" data-outcome={resolution.outcome}>
          <p role="status" className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <strong className={`text-xl font-black ${resolution.outcome === 'correct' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {t.battle[resolution.outcome]}
            </strong>
            <span className="font-semibold text-slate-100">
              {resolution.outcome === 'correct' ? t.battle.dealt(resolution.hit.damage) : t.battle.taken(resolution.hit.hpLost)}
            </span>
            {resolution.hit.critical && <span className="font-black text-neon-yellow">{t.battle.critical}</span>}
            {resolution.hit.combo >= 2 && <span className="font-black text-neon-yellow">{t.battle.combo(resolution.hit.combo)}</span>}
          </p>

          {resolution.outcome !== 'correct' && correctChoice && (
            <p className="mt-2 text-slate-200">
              {t.battle.correctAnswer}:{' '}
              <strong lang="ja" className="text-lg text-emerald-300">
                {correctChoice.label}. {correctChoice.text}
              </strong>
            </p>
          )}
          {showExplanations && explanation && (
            <p className="mt-2 text-slate-200">
              <span className="font-semibold text-slate-100">{t.battle.explanation}:</span> {explanation}
            </p>
          )}
          {showExplanations && meaning && (
            <p className="mt-1 text-slate-300">
              <span className="font-semibold text-slate-100">{t.battle.meaning}:</span> {meaning}
            </p>
          )}

          <NeonButton ref={continueRef} variant="secondary" disabled={!canContinue} onClick={onContinue} className="mt-3">
            {t.battle.continue}
          </NeonButton>
        </div>
      ) : (
        <p className="mt-3 hidden text-xs text-slate-400 sm:block">{t.battle.keyboardHint}</p>
      )}
    </section>
  );
}
