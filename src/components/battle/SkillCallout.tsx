import { useEffect, useState } from 'react';
import type { SideId } from '../../core/battle/side';
import type { HitInfo } from '../../core/battle/types';
import { tierOf } from '../../core/character/moveTier';
import type { CharacterVisual } from '../../core/schemas/character';
import { localize } from '../../core/schemas/localized';
import { stripFurigana } from '../../core/util/furigana';
import { useT } from '../../localization/useT';

/** How long a move's name stays on the arena. */
export const CALLOUT_MS = 1600;

export interface Callout {
  hit: HitInfo;
  /** Changes with every blow, so two identical blows in a row are both announced. */
  id: number;
  /** How long until the stage shows the blow landing, in ms. The HP on screen waits for it. */
  landsInMs?: number;
}

/**
 * Names the move a fighter has just used, on that fighter's side of the
 * arena. A special move is announced more loudly. Penalty blows are not
 * moves and are not announced, except the finisher that ends the battle.
 */
interface SkillCalloutProps {
  callout: Callout | null;
  /** The fighters on the arena. A fighter that has paintings of its moves gets them shown with the name. */
  fighters?: Partial<Record<SideId, CharacterVisual>>;
}

export function SkillCallout({ callout, fighters }: SkillCalloutProps) {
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
  if (!hit.skill) return null;
  const tier = tierOf(hit.skill);
  // The blow that ends the battle is announced whoever lands it.
  if (hit.kind !== 'attack' && tier !== 'finisher') return null;
  const loud = tier !== 'normal' || hit.critical;
  // A lucky critical hit with an ordinary move is announced as such.
  const banner = tier === 'finisher' ? t.battle.finisher : tier === 'ultimate' ? t.battle.ultimate : tier === 'special' ? t.battle.special : hit.critical ? t.battle.critical : null;
  const name = localize(hit.skill.name, language);
  const japanese = typeof hit.skill.name === 'string' ? '' : stripFurigana(hit.skill.name.ja ?? '');
  const cutIns = hit.kind === 'attack' ? fighters?.[hit.attacker]?.cutIns : undefined;
  const big = tier === 'ultimate' || tier === 'finisher';
  return (
    <>
      {big && cutIns?.ultimate && (
        <div
          key={`painting-${callout.id}`}
          data-testid="move-painting"
          data-side={hit.attacker}
          aria-hidden="true"
          className="move-painting pointer-events-none absolute inset-0 z-[9] overflow-hidden rounded-[inherit]"
        >
          <div style={{ backgroundImage: `url("${cutIns.ultimate}")`, backgroundPositionX: `${cutIns.ultimateFocus}%` }} />
        </div>
      )}
      <div
        key={callout.id}
        data-testid="skill-callout"
        data-tier={tier}
        className={`skill-callout pointer-events-none absolute bottom-3 z-10 max-w-[46%] ${hit.attacker === 'left' ? 'left-3 text-left' : 'right-3 text-right'}`}
      >
        {tier === 'special' && cutIns?.skill && (
          <img
            src={cutIns.skill}
            alt=""
            data-testid="move-glimpse"
            className={`move-glimpse mb-1 h-16 w-28 rounded-md object-cover object-[50%_30%] ring-2 ring-neon-yellow/80 sm:h-24 sm:w-44 ${hit.attacker === 'left' ? '' : 'ml-auto'}`}
          />
        )}
        {banner && (
          <p
            className={`text-xs font-black uppercase tracking-[0.25em] sm:text-sm ${
              tier === 'ultimate' || tier === 'finisher'
                ? 'text-neon-pink drop-shadow-[0_0_10px_rgb(255_45_120/0.9)]'
                : 'text-neon-yellow drop-shadow-[0_0_10px_rgb(250_204_21/0.9)]'
            }`}
          >
            {banner}
          </p>
        )}
        <p
          className={`font-black leading-tight text-white drop-shadow-[0_2px_6px_rgb(0_0_0/0.9)] ${
            loud ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-2xl'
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
    </>
  );
}
