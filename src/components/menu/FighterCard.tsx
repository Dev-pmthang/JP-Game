import type { Character } from '../../core/schemas/character';
import { localize } from '../../core/schemas/localized';
import { hasFuriganaMarkup, stripFurigana } from '../../core/util/furigana';
import { useT } from '../../localization/useT';
import { JapaneseText } from '../common/JapaneseText';
import { FighterPortrait } from './FighterPortrait';

interface FighterCardProps {
  character: Character;
  selected: boolean;
  onSelect(): void;
  /** Name and number of questions of the packs this fighter uses. */
  packSummary: string;
  /** Short version without description and stats, for the opponent row. */
  compact?: boolean;
  accent: 'pink' | 'cyan';
}

function formatMultiplier(value: number): string {
  return `×${Number(value.toFixed(2))}`;
}

/** One selectable fighter. A radio button, so the keyboard and screen readers treat the row as a choice. */
export function FighterCard({ character, selected, onSelect, packSummary, compact = false, accent }: FighterCardProps) {
  const { t, language } = useT();
  const name = localize(character.name, language);
  const japaneseName = typeof character.name === 'string' ? undefined : character.name.ja;
  const skill = character.skills.find((candidate) => candidate.trigger === 'normal') ?? character.skills[0];
  const special = character.skills.find((candidate) => candidate.trigger === 'critical');
  const ultimate = character.skills.find((candidate) => candidate.trigger === 'ultimate');
  const finisher = character.skills.find((candidate) => candidate.trigger === 'finisher');
  const ring = accent === 'pink' ? 'ring-neon-pink shadow-[0_0_28px_rgb(255_45_120/0.5)]' : 'ring-neon-cyan shadow-[0_0_28px_rgb(34_211_238/0.45)]';
  const badge = accent === 'pink' ? 'bg-neon-pink-deep text-white' : 'bg-neon-cyan text-ink';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`panel relative flex w-full gap-4 rounded-xl p-4 text-left transition ${
        selected ? `ring-2 ${ring}` : 'ring-1 ring-white/10 hover:ring-white/40'
      }`}
    >
      <FighterPortrait
        visual={character.visual}
        className={`shrink-0 rounded-lg ring-1 ring-white/15 ${compact ? 'h-16 w-16' : 'h-24 w-24 sm:h-28 sm:w-28'}`}
      />

      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-xl font-extrabold text-white">{name}</span>
          {japaneseName && (
            <span lang="ja" className="text-sm font-semibold text-slate-300">
              {japaneseName}
            </span>
          )}
          <span className="rounded bg-neon-yellow px-1.5 text-xs font-black text-ink">
            <span className="sr-only">{t.select.level} </span>
            {character.level}
          </span>
        </span>

        {character.title && <span className="text-sm font-semibold text-neon-cyan">{localize(character.title, language)}</span>}

        {!compact && (
          <>
            {character.description && (
              <span className="text-sm text-slate-300">{localize(character.description, language)}</span>
            )}
            <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-200">
              <span>
                {t.select.hp} <strong className="text-white">{formatMultiplier(character.stats.hpMultiplier)}</strong>
              </span>
              <span>
                {t.select.attack}{' '}
                <strong className="text-white">{formatMultiplier(character.stats.attackMultiplier)}</strong>
              </span>
            </span>
            {skill && (
              <span className="text-sm text-slate-200">
                {t.select.skill}:{' '}
                {typeof skill.name !== 'string' && skill.name.ja && (
                  <JapaneseText
                    text={stripFurigana(skill.name.ja)}
                    furigana={hasFuriganaMarkup(skill.name.ja) ? skill.name.ja : undefined}
                    className="mr-1 text-base font-bold text-white"
                  />
                )}
                <span>
                  {localize(skill.name, language)} · {t.element[skill.element]}
                </span>
              </span>
            )}
            {special && (
              <span className="text-sm text-slate-200">
                {t.select.special}: <strong className="text-neon-yellow">{localize(special.name, language)}</strong> ·{' '}
                {t.element[special.element]}
              </span>
            )}
            {ultimate && (
              <span className="text-sm text-slate-200">
                {t.select.ultimate}: <strong className="text-neon-pink">{localize(ultimate.name, language)}</strong>
              </span>
            )}
            {finisher && (
              <span className="text-sm text-slate-200">
                {t.select.finisher}: <strong className="text-violet-300">{localize(finisher.name, language)}</strong>
              </span>
            )}
            <span className="text-sm text-slate-400">
              {t.select.questionPack}: {packSummary}
            </span>
          </>
        )}
      </span>

      {selected && (
        <span className={`absolute right-3 top-3 rounded-full px-2 py-0.5 text-xs font-bold ${badge}`}>
          {t.select.selected}
        </span>
      )}
    </button>
  );
}
