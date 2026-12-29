import type { Ref } from 'react';
import type { Choice } from '../../core/quiz/QuizManager';
import type { AnswerId } from '../../core/schemas/question';

export interface AnswerReveal {
  correctId: AnswerId;
  /** null when the player did not answer in time. */
  chosenId: AnswerId | null;
}

interface AnswerGridProps {
  choices: readonly Choice[];
  /** Accessible name of the group. */
  label: string;
  /** Whether an answer can be chosen now. */
  accepting: boolean;
  /** Once set, the correct answer and the player's choice are marked. */
  reveal?: AnswerReveal;
  onAnswer(answerId: AnswerId): void;
  ref?: Ref<HTMLDivElement>;
}

function choiceStyle(choiceId: AnswerId, reveal: AnswerReveal | undefined, accepting: boolean): string {
  if (!reveal) {
    return accepting
      ? 'bg-panel-2 ring-neon-cyan/40 hover:bg-neon-cyan/15 hover:ring-neon-cyan active:translate-y-px'
      : 'bg-panel-2 opacity-60 ring-white/10';
  }
  if (choiceId === reveal.correctId) return 'bg-emerald-500/25 ring-2 ring-emerald-400';
  if (choiceId === reveal.chosenId) return 'bg-rose-500/25 ring-2 ring-rose-400';
  return 'bg-panel-2 opacity-45 ring-white/10';
}

/** The four answers of a question, as buttons. It reports the choice; it does not judge it. */
export function AnswerGrid({ choices, label, accepting, reveal, onAnswer, ref }: AnswerGridProps) {
  return (
    <div ref={ref} role="group" aria-label={label} className="grid grid-cols-2 gap-2.5 sm:gap-3">
      {choices.map((choice) => (
        <button
          key={choice.id}
          type="button"
          disabled={!accepting}
          onClick={() => onAnswer(choice.id)}
          data-answer-id={choice.id}
          className={`flex min-h-14 items-center gap-3 rounded-lg px-3 py-2.5 text-left ring-1 transition disabled:cursor-default ${choiceStyle(
            choice.id,
            reveal,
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
  );
}
