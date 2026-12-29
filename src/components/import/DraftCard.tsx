import type { DraftQuestion } from '../../core/import/types';
import { readAnswerId, readCategory, readLevel, type DraftCheck, type DraftField } from '../../core/import/validate';
import { SUPPORTED_LEVELS } from '../../core/import/types';
import type { LocalizedText } from '../../core/schemas/localized';
import { ANSWER_IDS, QUESTION_CATEGORIES } from '../../core/schemas/question';
import { useT } from '../../localization/useT';

const INPUT = 'mt-1 min-h-11 w-full rounded-md bg-ink px-3 py-2 text-white ring-1 ring-white/20 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-rose-400';
const SMALL_BUTTON =
  'inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold text-neon-cyan ring-1 ring-neon-cyan/40 hover:bg-neon-cyan/15';
const ANSWER_FIELDS = ['answerA', 'answerB', 'answerC', 'answerD'] as const;

const STATUS_STYLE: Record<DraftCheck['status'], string> = {
  ready: 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/50',
  needsReview: 'bg-amber-500/20 text-amber-100 ring-amber-400/50',
  invalid: 'bg-rose-500/20 text-rose-100 ring-rose-400/60',
};

interface DraftCardProps {
  draft: DraftQuestion;
  check: DraftCheck;
  editing: boolean;
  onEdit(editing: boolean): void;
  onChange(patch: Partial<DraftQuestion>): void;
  onRemove(): void;
}

/** One question of an import: what was read, what is wrong with it, and the form to correct it. */
export function DraftCard({ draft, check, editing, onEdit, onChange, onRemove }: DraftCardProps) {
  const { t } = useT();
  const text = t.importer;
  const label = text.origin[draft.origin.kind](draft.origin.index);
  const invalid = (...fields: DraftField[]): boolean => check.issues.some((issue) => fields.includes(issue.field));
  const answer = readAnswerId(draft.correctAnswer);

  const localizedField = (name: 'translation' | 'explanation', title: string) => {
    const value: LocalizedText = draft[name];
    if (typeof value === 'string') {
      return (
        <label className="block sm:col-span-2">
          <span className="font-semibold text-slate-100">{title}</span>
          <textarea rows={2} className={INPUT} value={value} onChange={(event) => onChange({ [name]: event.target.value })} />
        </label>
      );
    }
    return Object.keys(value).map((language) => (
      <label key={language} className="block sm:col-span-2">
        <span className="font-semibold text-slate-100">{text.fields.language(title, language)}</span>
        <textarea
          rows={2}
          className={INPUT}
          value={value[language] ?? ''}
          onChange={(event) => onChange({ [name]: { ...value, [language]: event.target.value } })}
        />
      </label>
    ));
  };

  return (
    <li className="panel rounded-xl p-4" data-testid="draft" data-status={check.status} aria-label={label}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold text-white">{label}</span>
        <span className={`rounded-full px-3 py-0.5 text-sm font-semibold ring-1 ${STATUS_STYLE[check.status]}`}>{text.status[check.status]}</span>
        <span className="break-all text-sm text-slate-400">
          {draft.id.trim() === '' ? text.generatedId(check.id) : text.idLabel(check.id)}
        </span>
      </div>

      {(check.issues.length > 0 || draft.notes.length > 0 || check.sharedWith !== undefined) && (
        <ul className="mt-2 list-disc pl-5 text-sm">
          {check.issues.map((issue, index) => (
            <li key={`issue-${index}`} className="text-rose-200">
              {issue.field.startsWith('answer') && issue.field !== 'answers' ? `${text.fields.answer(issue.field.slice(-1))}: ` : ''}
              {text.issues[issue.code]}
            </li>
          ))}
          {draft.notes.map((note, index) => (
            <li key={`note-${index}`} className="text-amber-100">
              {text.notes[note.code](note.values ?? {})}
            </li>
          ))}
          {check.sharedWith !== undefined && <li className="text-amber-100">{text.sharedId(check.sharedWith)}</li>}
        </ul>
      )}

      {!editing && (
        <>
          <p lang="ja" className="mt-3 whitespace-pre-wrap text-lg font-semibold text-white">
            {draft.question || '—'}
          </p>
          <ol className="mt-2 grid gap-1 sm:grid-cols-2">
            {draft.answers.map((choice, index) => {
              const letter = ANSWER_IDS[index] ?? '';
              return (
                <li key={letter} lang="ja" className={`rounded-md px-3 py-1 ${answer === letter ? 'bg-emerald-500/15 ring-1 ring-emerald-400/60' : 'bg-ink/60'}`}>
                  <span className="mr-2 font-bold text-neon-cyan">{letter}</span>
                  <span className="whitespace-pre-wrap">{choice || '—'}</span>
                </li>
              );
            })}
          </ol>
          {draft.extraAnswers.length > 0 && (
            <p className="mt-2 text-sm text-rose-200">
              {text.extra} {draft.extraAnswers.join(' · ')}
            </p>
          )}
          <p className="mt-2 text-sm font-semibold text-slate-200">
            {draft.correctAnswer.trim() === '' ? text.notes.noAnswerKey() : text.correctIs(answer ?? draft.correctAnswer)}
          </p>
        </>
      )}

      {editing && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="font-semibold text-slate-100">{text.fields.question}</span>
            <textarea
              lang="ja"
              rows={2}
              className={INPUT}
              aria-invalid={invalid('question')}
              value={draft.question}
              onChange={(event) => onChange({ question: event.target.value })}
            />
          </label>

          {draft.answers.map((choice, index) => {
            const letter = ANSWER_IDS[index] ?? '';
            const field = ANSWER_FIELDS[index] ?? 'answers';
            return (
              <label key={letter} className="block">
                <span className="font-semibold text-slate-100">{text.fields.answer(letter)}</span>
                <input
                  lang="ja"
                  className={INPUT}
                  aria-invalid={invalid(field, 'answers')}
                  value={choice}
                  onChange={(event) => {
                    const answers: DraftQuestion['answers'] = [...draft.answers];
                    answers[index] = event.target.value;
                    onChange({ answers });
                  }}
                />
              </label>
            );
          })}

          {draft.extraAnswers.length > 0 && (
            <div className="sm:col-span-2">
              <p className="text-sm text-rose-200">
                {text.extra} {draft.extraAnswers.join(' · ')}
              </p>
              <button type="button" className={`${SMALL_BUTTON} mt-2`} onClick={() => onChange({ extraAnswers: [] })}>
                {text.dropExtra}
              </button>
            </div>
          )}

          <label className="block">
            <span className="font-semibold text-slate-100">{text.fields.correctAnswer}</span>
            <select
              className={INPUT}
              aria-invalid={invalid('correctAnswer')}
              value={answer ?? draft.correctAnswer}
              onChange={(event) => onChange({ correctAnswer: event.target.value })}
            >
              <option value="">{text.fields.noAnswer}</option>
              {ANSWER_IDS.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
              {draft.correctAnswer.trim() !== '' && !answer && <option value={draft.correctAnswer}>{text.fields.keep(draft.correctAnswer)}</option>}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold text-slate-100">{text.fields.id}</span>
            <input className={INPUT} aria-invalid={invalid('id')} value={draft.id} onChange={(event) => onChange({ id: event.target.value })} />
            <span className="mt-1 block text-sm text-slate-400">{text.fields.idHint}</span>
          </label>

          <label className="block">
            <span className="font-semibold text-slate-100">{text.fields.level}</span>
            <select
              className={INPUT}
              aria-invalid={invalid('level')}
              value={readLevel(draft.level) ?? draft.level}
              onChange={(event) => onChange({ level: event.target.value })}
            >
              <option value="">{text.fields.usePack}</option>
              {SUPPORTED_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
              {draft.level.trim() !== '' && !readLevel(draft.level) && <option value={draft.level}>{text.fields.keep(draft.level)}</option>}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold text-slate-100">{text.fields.category}</span>
            <select
              className={INPUT}
              aria-invalid={invalid('category')}
              value={readCategory(draft.category) ?? draft.category}
              onChange={(event) => onChange({ category: event.target.value })}
            >
              <option value="">{text.fields.usePack}</option>
              {QUESTION_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {t.category[category]}
                </option>
              ))}
              {draft.category.trim() !== '' && !readCategory(draft.category) && (
                <option value={draft.category}>{text.fields.keep(draft.category)}</option>
              )}
            </select>
          </label>

          <label className="block sm:col-span-2">
            <span className="font-semibold text-slate-100">{text.fields.furigana}</span>
            <input lang="ja" className={INPUT} value={draft.furigana} onChange={(event) => onChange({ furigana: event.target.value })} />
            <span lang="ja" className="mt-1 block text-sm text-slate-400">
              {text.fields.furiganaHint}
            </span>
          </label>

          {localizedField('translation', text.fields.translation)}
          {localizedField('explanation', text.fields.explanation)}

          <label className="block">
            <span className="font-semibold text-slate-100">{text.fields.difficulty}</span>
            <input
              inputMode="numeric"
              className={INPUT}
              aria-invalid={invalid('difficulty')}
              value={draft.difficulty}
              onChange={(event) => onChange({ difficulty: event.target.value })}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-slate-100">{text.fields.timeLimit}</span>
            <input
              inputMode="decimal"
              className={INPUT}
              aria-invalid={invalid('timeLimit')}
              value={draft.timeLimit}
              onChange={(event) => onChange({ timeLimit: event.target.value })}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="font-semibold text-slate-100">{text.fields.tags}</span>
            <input className={INPUT} value={draft.tags} onChange={(event) => onChange({ tags: event.target.value })} />
          </label>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={SMALL_BUTTON} aria-expanded={editing} onClick={() => onEdit(!editing)}>
          {editing ? text.done : text.edit}
        </button>
        <button type="button" className={SMALL_BUTTON} onClick={onRemove}>
          {text.remove}
        </button>
      </div>
    </li>
  );
}
