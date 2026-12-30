import { useCallback, useRef, useState } from 'react';
import { useAudio } from '../app/providers/AudioProvider';
import { useContent } from '../app/providers/ContentProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { SkillCallout, type Callout } from '../components/battle/SkillCallout';
import { JapaneseText } from '../components/common/JapaneseText';
import { PageShell } from '../components/common/PageShell';
import { FighterPortrait } from '../components/menu/FighterPortrait';
import type { HitInfo } from '../core/battle/types';
import { groupFighters } from '../core/character/groups';
import { tierOf, type MoveTier } from '../core/character/moveTier';
import type { Character, Skill } from '../core/schemas/character';
import { localize, type LocalizedText } from '../core/schemas/localized';
import { hasFuriganaMarkup, stripFurigana } from '../core/util/furigana';
import { BattleStage, type StageStatus } from '../game/BattleStage';
import type { StageHandle } from '../game/StageHandle';
import { useT } from '../localization/useT';

/**
 * A blow for the stage to act out. It carries no damage: nothing is being
 * fought here, so no number is shown and no rule is involved.
 */
function demoHit(skill: Skill): HitInfo {
  return {
    kind: 'attack',
    attacker: 'left',
    target: 'right',
    damage: 0,
    hpLost: 0,
    critical: skill.trigger === 'critical' || skill.trigger === 'ultimate',
    combo: 0,
    skill,
    targetHpBefore: 1,
    targetHp: 1,
    // Only shown: the partner gets up again once the finisher has played.
    ko: skill.trigger === 'finisher',
  };
}

/** Every fighter with their moves, and a stage on which to try each move out. */
export function FightersPage() {
  const { t, language } = useT();
  const { characters } = useContent();
  const { config } = usePlayerData();
  const [chosenId, setChosenId] = useState(characters[0]?.id);
  const chosen = characters.find((character) => character.id === chosenId) ?? characters[0];
  const trial = useRef<HTMLDivElement | null>(null);
  // The list of fighters is below the stage: bring the stage back into view for the one just picked.
  const choose = (id: string): void => {
    setChosenId(id);
    trial.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };

  if (!chosen) {
    return (
      <PageShell title={t.fighters.title} backTo="/">
        <p className="text-slate-300">{t.fighters.none}</p>
      </PageShell>
    );
  }
  // Someone to practise on: any other fighter, or a mirror match when there is only one.
  const partner = characters.find((character) => character.id !== chosen.id) ?? chosen;

  return (
    <PageShell title={t.fighters.title} backTo="/" wide>
      <p className="mb-3 text-slate-300">{t.fighters.intro}</p>

      {/* A new fighter gets a new stage and a clean slate. */}
      <div ref={trial} className="scroll-mt-2" />
      <MoveTrial
        key={chosen.id}
        fighter={chosen}
        partner={partner}
        specialEvery={config.damage.specialEvery}
        ultimateEvery={config.damage.ultimateEvery}
      />

      <div role="radiogroup" aria-label={t.fighters.choose} className="mt-6 flex flex-col gap-3">
        {groupFighters(characters).map((group, index) => (
          <div key={index} className="flex flex-wrap items-center gap-2">
            {group.name && (
              <p className="w-full text-sm font-bold uppercase tracking-widest text-neon-violet sm:w-44 sm:shrink-0">{localize(group.name, language)}</p>
            )}
            {group.fighters.map((character) => {
          const selected = character.id === chosen.id;
          return (
            <button
              key={character.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => choose(character.id)}
              className={`panel flex min-h-14 items-center gap-3 rounded-xl py-2 pl-2 pr-4 text-left transition ${
                selected ? 'ring-2 ring-neon-pink shadow-[0_0_24px_rgb(255_45_120/0.45)]' : 'ring-1 ring-white/10 hover:ring-white/40'
              }`}
            >
              <FighterPortrait visual={character.visual} className="h-12 w-12 rounded-lg object-cover" />
              <span>
                <span className="block font-extrabold text-white">{localize(character.name, language)}</span>
                {character.title && <span className="block text-sm text-neon-cyan">{localize(character.title, language)}</span>}
              </span>
            </button>
          );
        })}
          </div>
        ))}
      </div>
    </PageShell>
  );
}

interface MoveTrialProps {
  fighter: Character;
  partner: Character;
  specialEvery: number;
  ultimateEvery: number;
}

const BADGE: Record<MoveTier, string> = {
  normal: 'bg-slate-600 text-white',
  special: 'bg-neon-yellow text-ink',
  ultimate: 'bg-neon-pink-deep text-white',
  finisher: 'bg-violet-700 text-white',
};
const CARD_RING: Record<MoveTier, string> = {
  normal: 'ring-white/10',
  special: 'ring-neon-yellow/60',
  ultimate: 'ring-neon-pink/60',
  finisher: 'ring-violet-400/70',
};

function MoveName({ name, badge, kind }: { name: LocalizedText; badge: string; kind: keyof typeof BADGE }) {
  const { language } = useT();
  const japanese = typeof name === 'string' ? undefined : name.ja;
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-lg font-extrabold text-white">{stripFurigana(localize(name, language))}</span>
        <span className={`rounded px-1.5 text-xs font-black uppercase ${BADGE[kind]}`}>{badge}</span>
      </div>
      {japanese && (
        <JapaneseText
          text={stripFurigana(japanese)}
          furigana={hasFuriganaMarkup(japanese) ? japanese : undefined}
          className="text-base font-bold text-slate-100"
        />
      )}
    </>
  );
}

function MoveTrial({ fighter, partner, specialEvery, ultimateEvery }: MoveTrialProps) {
  const { t, language } = useT();
  const stageRef = useRef<StageHandle | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [callout, setCallout] = useState<Callout | null>(null);
  const audio = useAudio();

  const onStageStatus = useCallback((status: StageStatus, stage: StageHandle | null) => {
    stageRef.current = stage;
    setReady(status === 'ready');
    if (status !== 'ready') setBusy(false);
  }, []);
  const onMoveDone = useCallback(() => setBusy(false), []);

  const tryMove = (skill: Skill): void => {
    if (!stageRef.current || busy) return;
    const hit = demoHit(skill);
    setBusy(true);
    setCallout((last) => ({ hit, id: (last?.id ?? 0) + 1 }));
    stageRef.current.handleEvent({ type: 'answerResolved', resolution: { hit } });
    // Nobody is answering here, so there is no chime: only the move itself.
    audio.playHit(hit, stageRef.current.impactDelayMs?.(hit) ?? 0, null);
  };

  const name = localize(fighter.name, language);
  const when = (skill: Skill): string => {
    switch (skill.trigger) {
      case 'finisher':
        return t.fighters.whenFinisher;
      case 'ultimate':
        return ultimateEvery > 0 ? t.fighters.whenUltimate(ultimateEvery) : t.fighters.whenOff;
      case 'critical':
        return specialEvery > 0 ? t.fighters.whenSpecial(specialEvery) : t.fighters.whenCritical;
      case 'combo':
        return t.fighters.whenCombo;
      default:
        return t.fighters.whenNormal;
    }
  };
  const badgeText: Record<MoveTier, string> = {
    normal: t.fighters.normalBadge,
    special: t.fighters.specialBadge,
    ultimate: t.fighters.ultimateBadge,
    finisher: t.fighters.finisherBadge,
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Sized by the height of the screen, so the stage and the row of moves under it are seen together. */}
      <div className="mx-auto w-full max-w-[max(27rem,calc((100dvh-17rem)*16/9))]">
        <div className="relative">
          <BattleStage
            left={fighter.visual}
            right={partner.visual}
            label={t.fighters.stageLabel(name)}
            loadingText={t.battle.stageLoading}
            errorText={t.battle.stageError}
            className="aspect-video w-full overflow-hidden rounded-2xl bg-[#2a143c] ring-2 ring-pink-200/40"
            onStatusChange={onStageStatus}
            onAttackAnimationComplete={onMoveDone}
          />
          <SkillCallout callout={callout} fighters={{ left: fighter.visual, right: partner.visual }} />
        </div>

        <section aria-labelledby="moves-heading" className="mt-3">
          <h2 id="moves-heading" className="sr-only">
            {t.fighters.moves(name)}
          </h2>
          <ul className="grid grid-cols-4 gap-2">
            {fighter.skills.map((skill) => {
              const tier = tierOf(skill);
              const moveName = stripFurigana(localize(skill.name, language));
              return (
                <li key={skill.id} data-tier={tier} className="flex">
                  <button
                    type="button"
                    disabled={!ready || busy}
                    onClick={() => tryMove(skill)}
                    aria-label={t.fighters.tryMove(moveName)}
                    className={`panel flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center ring-2 transition ${CARD_RING[tier]} enabled:hover:brightness-125 enabled:active:scale-95 disabled:opacity-50`}
                  >
                    <span className="text-sm font-extrabold leading-tight text-white sm:text-base">{moveName}</span>
                    <span className={`rounded px-1.5 text-[0.65rem] font-black uppercase sm:text-xs ${BADGE[tier]}`}>{badgeText[tier]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-1 min-h-5 text-sm text-slate-400" role="status">
            {ready ? '' : t.fighters.stageNeeded}
          </p>
        </section>
      </div>

      <section aria-labelledby="attributes-heading" className="panel rounded-xl p-4 ring-1 ring-white/10">
        <h2 id="attributes-heading" className="text-lg font-bold uppercase tracking-widest text-neon-pink">
          {t.fighters.attributes(name)}
        </h2>
        {fighter.description && <p className="mt-2 text-slate-300">{localize(fighter.description, language)}</p>}
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {fighter.skills.map((skill) => {
            const tier = tierOf(skill);
            return (
              <div key={skill.id}>
                <dt>
                  <MoveName name={skill.name} badge={badgeText[tier]} kind={tier} />
                </dt>
                <dd className="text-sm text-slate-300">
                  <p>
                    {t.element[skill.element]}
                    {tier !== 'finisher' && <> · {t.fighters.power(Number(skill.damageMultiplier.toFixed(2)))}</>}
                  </p>
                  <p>{when(skill)}</p>
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    </div>
  );
}
