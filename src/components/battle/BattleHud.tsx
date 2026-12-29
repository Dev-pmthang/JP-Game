import { useEffect, useState, type ReactNode } from 'react';
import type { BattleSnapshot, SideSnapshot } from '../../core/battle/types';
import { isPausable } from '../../core/battle/stateMachine';
import { useT } from '../../localization/useT';
import type { Callout } from './SkillCallout';

interface HpBarProps {
  name: string;
  side: SideSnapshot;
  label: string;
  align: 'left' | 'right';
}

/** A fighter's card over the arena: name, HP and a life bar in that side's colour. */
function HpBar({ name, side, label, align }: HpBarProps) {
  const ratio = side.maxHp > 0 ? side.hp / side.maxHp : 0;
  const mirrored = align === 'right';
  const accent = ratio <= 0.2 ? 'from-rose-400 to-rose-600' : mirrored ? 'from-violet-300 to-violet-500' : 'from-pink-300 to-pink-500';

  return (
    <div
      className={`min-w-0 flex-1 rounded-xl bg-[#29162d]/90 px-2.5 py-1.5 shadow-lg ring-1 sm:max-w-xs sm:px-3.5 sm:py-2 ${
        mirrored ? 'text-right ring-violet-300/50' : 'ring-pink-300/50'
      }`}
    >
      <div className={`flex items-baseline justify-between gap-2 ${mirrored ? 'flex-row-reverse' : ''}`}>
        <span
          className={`truncate text-sm font-extrabold sm:text-lg ${mirrored ? 'text-violet-200' : 'text-pink-200'}`}
          data-testid={mirrored ? 'opponent-name' : 'player-name'}
        >
          {name}
        </span>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-white sm:text-sm">
          <span aria-hidden="true" className="hidden sm:inline">♥ </span>
          <span data-testid={mirrored ? 'opponent-hp' : 'player-hp'}>
            {side.hp} / {side.maxHp}
          </span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={side.maxHp}
        aria-valuenow={side.hp}
        className="mt-1 h-2.5 overflow-hidden rounded-full bg-[#4a2f52] sm:h-3.5"
      >
        <div
          className={`h-full rounded-full bg-gradient-to-b ${accent} transition-[width] duration-500 ease-out ${mirrored ? 'ml-auto' : ''}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}

function formatClock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** How close the player's streak is to the next special move: one pip per correct answer. */
interface StreakMeterProps {
  combo: number;
  every: number;
  label: string;
  testId: string;
  /** Classes of a pip that has been earned. */
  lit: string;
}

function StreakMeter({ combo, every, label, testId, lit }: StreakMeterProps) {
  const filled = combo > 0 && combo % every === 0 ? every : combo % every;
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={every}
      aria-valuenow={filled}
      data-testid={testId}
      className="flex items-center gap-1"
    >
      {Array.from({ length: every }, (_, index) => (
        <span
          key={index}
          data-lit={index < filled}
          className={`h-2.5 w-4 -skew-x-12 rounded-sm ${index < filled ? lit : 'bg-slate-700'}`}
        />
      ))}
    </span>
  );
}

/**
 * The HP a fighter is still shown with while a blow is on its way: the battle
 * has already taken it off, but the stage has not yet shown the blow landing.
 * Only what is displayed waits; the battle itself is never held up.
 */
function useHeldHp(blow: Callout | null): { side: SideSnapshot['side']; hp: number } | null {
  const [heldId, setHeldId] = useState<number | null>(null);
  useEffect(() => {
    if (!blow?.landsInMs) return;
    setHeldId(blow.id);
    const timer = setTimeout(() => setHeldId(null), blow.landsInMs);
    return () => clearTimeout(timer);
  }, [blow]);
  return blow && heldId === blow.id ? { side: blow.hit.target, hp: blow.hit.targetHpBefore } : null;
}

/** The share of the arena's height that the fighters' cards cover, for the stage to keep the fighters below them. */
export const ARENA_HEADROOM = 0.24;

interface BattleHudProps {
  snapshot: BattleSnapshot;
  playerName: string;
  opponentName: string;
  /** Omitted where a battle cannot be paused: with two players. */
  onPause?(): void;
  /** The latest blow. While the stage is still showing it on its way, the target's HP stays as it was. */
  blow?: Callout | null;
  /** The stage and whatever is laid over it. It fills the frame; the fighters' cards sit on top of it. */
  children: ReactNode;
}

/**
 * The arena in its frame, with both fighters' cards and the battle clock over
 * its top edge, and below it the round, the combo counter, the streak meters
 * and the pause button.
 */
export function BattleHud({ snapshot, playerName, opponentName, onPause, blow, children }: BattleHudProps) {
  const { t } = useT();
  const held = useHeldHp(blow ?? null);
  const shown = (side: SideSnapshot): SideSnapshot => (held && held.side === side.side ? { ...side, hp: held.hp } : side);
  const left = shown(snapshot.sides.left);
  const right = shown(snapshot.sides.right);
  const lowTime = snapshot.battleRemainingMs !== null && snapshot.battleRemainingMs <= 15_000;

  return (
    <div className="mb-2">
      <div className="arena-frame relative mx-auto w-full overflow-hidden rounded-2xl bg-[#2a143c] shadow-[0_10px_40px_rgb(0_0_0/0.5)] ring-2 ring-pink-200/40">
        {children}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 bg-gradient-to-b from-[#2a143c]/70 to-transparent p-2 sm:gap-3 sm:p-3">
          <HpBar name={playerName} side={left} label={t.battle.hp(playerName)} align="left" />
          <div className="shrink-0 text-center">
          <div
            role="timer"
            aria-label={t.battle.timeLeft}
            data-testid="battle-clock"
            className={`rounded-md px-2.5 py-1 text-lg font-black tabular-nums ring-1 sm:text-2xl ${
              lowTime ? 'bg-rose-950/90 text-rose-200 ring-rose-400' : 'bg-[#29162d]/90 text-neon-yellow ring-neon-yellow/50'
            }`}
          >
            {snapshot.battleRemainingMs === null ? '∞' : formatClock(snapshot.battleRemainingMs)}
          </div>
          </div>
          <HpBar name={opponentName} side={right} label={t.battle.hp(opponentName)} align="right" />
        </div>
      </div>

      <div className="mt-2 flex min-h-9 items-center justify-between gap-3">
        <span className="text-sm font-semibold text-slate-300">{snapshot.round > 0 ? t.battle.round(snapshot.round) : ''}</span>
        <span
          data-testid="combo"
          className={`text-lg font-black italic tracking-wide text-neon-yellow transition-opacity ${
            left.combo >= 2 ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden={left.combo < 2}
        >
          {t.battle.combo(left.combo)}
        </span>
        {snapshot.specialEvery > 0 && (
          <StreakMeter
            combo={left.combo}
            every={snapshot.specialEvery}
            label={t.battle.specialMeter}
            testId="special-meter"
            lit="bg-neon-yellow shadow-[0_0_8px_rgb(250_204_21/0.8)]"
          />
        )}
        {left.ultimateEvery > 0 && (
          <StreakMeter
            combo={left.combo}
            every={left.ultimateEvery}
            label={t.battle.ultimateMeter}
            testId="ultimate-meter"
            lit="bg-neon-pink shadow-[0_0_8px_rgb(255_45_120/0.8)]"
          />
        )}
        {onPause && (
        <button
          type="button"
          onClick={onPause}
          disabled={!isPausable(snapshot.state)}
          className="min-h-9 rounded-full px-4 text-sm font-semibold text-neon-cyan ring-1 ring-neon-cyan/40 enabled:hover:bg-neon-cyan/15 disabled:opacity-40"
        >
          {t.battle.pause}
        </button>
        )}
      </div>
    </div>
  );
}
