import { useState } from 'react';
import { localize } from '../../core/schemas/localized';
import type { PlayableQuestion } from '../../core/schemas/question';
import { useT } from '../../localization/useT';
import { JapaneseText } from '../common/JapaneseText';
import { NeonButton } from '../common/NeonButton';

interface QuestionPreviewProps {
  questions: readonly PlayableQuestion[];
}

/**
 * Read-only look at the questions a fighter will face. It shows the prompt and
 * the four choices but neither accepts an answer nor reveals the correct one:
 * answering belongs to the battle loop.
 */
export function QuestionPreview({ questions }: QuestionPreviewProps) {
  const { t, language } = useT();
  const [index, setIndex] = useState(0);
  const [showFurigana, setShowFurigana] = useState(true);
  const question = questions[index % questions.length];
  if (!question) return null;

  const meaning = localize(question.translation, language);

  return (
    <section aria-labelledby="preview-title" className="panel rounded-xl p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="preview-title" className="text-lg font-bold text-neon-cyan">
          {t.battle.sampleTitle}
        </h2>
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <span className="rounded bg-neon-violet/30 px-2 py-0.5 font-semibold text-violet-100">
            {t.category[question.category]}
          </span>
          <span>{t.battle.sampleCounter((index % questions.length) + 1, questions.length)}</span>
        </div>
      </div>

      <p className="mb-5 text-[clamp(1.35rem,4.6vw,2rem)] font-bold leading-[2.1] text-white" data-testid="question-text">
        <JapaneseText text={question.question} furigana={question.furigana} showFurigana={showFurigana} />
      </p>

      <ol className="mb-5 grid list-none gap-3 p-0 sm:grid-cols-2">
        {question.answers.map((answer) => (
          <li key={answer.id} className="flex items-center gap-3 rounded-lg bg-ink/60 px-4 py-3 ring-1 ring-white/10">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-neon-cyan/20 text-sm font-black text-neon-cyan">
              {answer.id}
            </span>
            <span lang="ja" className="text-xl font-semibold text-white">
              {answer.text}
            </span>
          </li>
        ))}
      </ol>

      {meaning && (
        <p className="mb-5 text-slate-300">
          <span className="font-semibold text-slate-100">{t.battle.meaning}:</span> {meaning}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-slate-200">
          <input
            type="checkbox"
            checked={showFurigana}
            onChange={(event) => setShowFurigana(event.target.checked)}
            className="h-5 w-5 accent-cyan-400"
          />
          {t.battle.showFurigana}
        </label>
        <NeonButton variant="secondary" onClick={() => setIndex((value) => (value + 1) % questions.length)}>
          {t.battle.nextSample}
        </NeonButton>
      </div>
    </section>
  );
}
