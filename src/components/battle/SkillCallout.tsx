import { useEffect, useState } from 'react';
import type { HitInfo } from '../../core/battle/types';
import { localize } from '../../core/schemas/localized';
import { stripFurigana } from '../../core/util/furigana';
import { useT } from '../../localization/useT';

/** How long a move's name stays on the arena. */
export const CALLOUT_MS = 1600;

export interface Callout {
  hit: HitInfo;
  /** Changes with every blow, so two identical blows in a row are both announced. */
  id: number;
}

/**
 * Names the move a fighter has just used, on that fighter's side of the
 * arena. A special move is announced more loudly. Penalty blows are not
 * moves and are not announced.
 */
export function SkillCallout({ callout }: { callout: Callout | null }) {
  const { t, language } = useT();
  const [shownId, setShownId] = useState<number | null>(null);

  useEffect(() => {
    if (!callout) return;
    setShownId(callout.id);
    const timer = setTimeout(() => setShownId(null), CALLOUT_MS);
    return () => clearTimeout(timer);
  }, [callout]);

  if (!callout || shownId !== callout.id) return null;
  const { hit } = callout;
  if (hit.kind !== 'attack' || !hit.skill) return null;

  const name = localize(hit.skill.name, language);
  const japanese = typeof hit.skill.name === 'string' ? '' : stripFurigana(hit.skill.name.ja ?? '');
  return (
    <div
      key={callout.id}
      data-testid="skill-callout"
      data-special={hit.critical}
      className={`skill-callout pointer-events-none absolute bottom-3 z-10 max-w-[46%] ${hit.attacker === 'left' ? 'left-3 text-left' : 'right-3 text-right'}`}
    >
      {hit.critical && (
        <p className="text-xs font-black uppercase tracking-[0.25em] text-neon-yellow drop-shadow-[0_0_10px_rgb(250_204_21/0.9)] sm:text-sm">
          {t.battle.special}
        </p>
      )}
      <p
        className={`font-black leading-tight text-white drop-shadow-[0_2px_6px_rgb(0_0_0/0.9)] ${
          hit.critical ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-2xl'
        }`}
      >
        {name}
      </p>
      {japanese && japanese !== name && (
        <p lang="ja" className="text-sm font-bold text-slate-200 drop-shadow-[0_2px_4px_rgb(0_0_0/0.9)] sm:text-base">
          {japanese}
        </p>
      )}
    </div>
  );
}
