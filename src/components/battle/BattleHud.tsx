import type { BattleSnapshot, SideSnapshot } from '../../core/battle/types';
import { isPausable } from '../../core/battle/stateMachine';
import { useT } from '../../localization/useT';

interface HpBarProps {
  name: string;
  side: SideSnapshot;
  label: string;
  align: 'left' | 'right';
}

function HpBar({ name, side, label, align }: HpBarProps) {
  const ratio = side.maxHp > 0 ? side.hp / side.maxHp : 0;
  const colour = ratio > 0.5 ? 'bg-emerald-400' : ratio > 0.2 ? 'bg-amber-400' : 'bg-rose-500';
  const mirrored = align === 'right';

  return (
    <div className={`min-w-0 flex-1 ${mirrored ? 'text-right' : ''}`}>
      <div className={`flex items-baseline justify-between gap-2 ${mirrored ? 'flex-row-reverse' : ''}`}>
        <span
          className={`truncate text-base font-extrabold sm:text-xl ${mirrored ? 'text-neon-cyan' : 'text-neon-pink'}`}
          data-testid={mirrored ? 'opponent-name' : 'player-name'}
        >
          {name}
        </span>
        <span
          className="shrink-0 text-xs font-semibold tabular-nums text-slate-200 sm:text-sm"
          data-testid={mirrored ? 'opponent-hp' : 'player-hp'}
        >
          {side.hp} / {side.maxHp}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={side.maxHp}
        aria-valuenow={side.hp}
        className="mt-1 h-3.5 overflow-hidden rounded-sm bg-slate-800 ring-1 ring-white/25 sm:h-4"
      >
        <div
          className={`h-full ${colour} transition-[width] duration-300 ease-out ${mirrored ? 'ml-auto' : ''}`}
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

interface BattleHudProps {
  snapshot: BattleSnapshot;
  playerName: string;
  opponentName: string;
  /** Omitted where a battle cannot be paused: with two players. */
  onPause?(): void;
}

/** Names, HP bars, the battle clock, the combo counter and the pause button. */
export function BattleHud({ snapshot, playerName, opponentName, onPause }: BattleHudProps) {
  const { t } = useT();
  const { left, right } = snapshot.sides;
  const lowTime = snapshot.battleRemainingMs !== null && snapshot.battleRemainingMs <= 15_000;

  return (
    <div className="mb-2">
      <div className="flex items-start gap-3">
        <HpBar name={playerName} side={left} label={t.battle.hp(playerName)} align="left" />
        <div className="shrink-0 text-center">
          <div
            role="timer"
            aria-label={t.battle.timeLeft}
            data-testid="battle-clock"
            className={`rounded-md px-2.5 py-1 text-lg font-black tabular-nums ring-1 sm:text-2xl ${
              lowTime ? 'bg-rose-600/30 text-rose-200 ring-rose-400' : 'bg-panel text-neon-yellow ring-neon-yellow/50'
            }`}
          >
            {snapshot.battleRemainingMs === null ? '∞' : formatClock(snapshot.battleRemainingMs)}
          </div>
        </div>
        <HpBar name={opponentName} side={right} label={t.battle.hp(opponentName)} align="right" />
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
