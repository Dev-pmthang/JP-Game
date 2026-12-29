import { useCallback, useRef, useState } from 'react';
import { useContent } from '../app/providers/ContentProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { SkillCallout, type Callout } from '../components/battle/SkillCallout';
import { JapaneseText } from '../components/common/JapaneseText';
import { NeonButton } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { FighterPortrait } from '../components/menu/FighterPortrait';
import type { HitInfo } from '../core/battle/types';
import type { Character, Skill } from '../core/schemas/character';
import { localize } from '../core/schemas/localized';
import { hasFuriganaMarkup, stripFurigana } from '../core/util/furigana';
import { PhaserStage, type StageStatus } from '../game/PhaserStage';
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
    critical: skill.trigger === 'critical',
    combo: 0,
    skill,
    targetHpBefore: 1,
    targetHp: 1,
    ko: false,
  };
}

/** Every fighter with their moves, and a stage on which to try each move out. */
export function FightersPage() {
  const { t, language } = useT();
  const { characters } = useContent();
  const { config } = usePlayerData();
  const [chosenId, setChosenId] = useState(characters[0]?.id);
  const chosen = characters.find((character) => character.id === chosenId) ?? characters[0];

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
      <p className="mb-4 text-slate-300">{t.fighters.intro}</p>

      <div role="radiogroup" aria-label={t.fighters.choose} className="mb-5 flex flex-wrap gap-3">
        {characters.map((character) => {
          const selected = character.id === chosen.id;
          return (
            <button
              key={character.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setChosenId(character.id)}
              className={`panel flex min-h-14 items-center gap-3 rounded-xl py-2 pl-2 pr-4 text-left transition ${
                selected ? 'ring-2 ring-neon-pink shadow-[0_0_24px_rgb(255_45_120/0.45)]' : 'ring-1 ring-white/10 hover:ring-white/40'
              }`}
            >
              <FighterPortrait visual={character.visual} className="h-12 w-12 rounded-lg" />
              <span>
                <span className="block font-extrabold text-white">{localize(character.name, language)}</span>
                {character.title && <span className="block text-sm text-neon-cyan">{localize(character.title, language)}</span>}
              </span>
            </button>
          );
        })}
      </div>

      {/* A new fighter gets a new stage and a clean slate. */}
      <MoveTrial key={chosen.id} fighter={chosen} partner={partner} specialEvery={config.damage.specialEvery} />
    </PageShell>
  );
}

interface MoveTrialProps {
  fighter: Character;
  partner: Character;
  specialEvery: number;
}

function MoveTrial({ fighter, partner, specialEvery }: MoveTrialProps) {
  const { t, language } = useT();
  const stageRef = useRef<StageHandle | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [callout, setCallout] = useState<Callout | null>(null);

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
  };

  const name = localize(fighter.name, language);
  const when = (skill: Skill): string =>
    skill.trigger === 'critical'
      ? specialEvery > 0
        ? t.fighters.whenSpecial(specialEvery)
        : t.fighters.whenCritical
      : skill.trigger === 'combo'
        ? t.fighters.whenCombo
        : t.fighters.whenNormal;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>
        <div className="relative">
          <PhaserStage
            left={fighter.visual}
            right={partner.visual}
            label={t.fighters.stageLabel(name)}
            loadingText={t.battle.stageLoading}
            errorText={t.battle.stageError}
            className="h-[34vh] min-h-52 w-full rounded-xl ring-1 ring-neon-pink/40 sm:h-[44vh]"
            onStatusChange={onStageStatus}
            onAttackAnimationComplete={onMoveDone}
          />
          <SkillCallout callout={callout} />
        </div>
        {fighter.description && <p className="mt-3 text-slate-300">{localize(fighter.description, language)}</p>}
      </div>

      <section aria-labelledby="moves-heading" className="flex flex-col gap-3">
        <h2 id="moves-heading" className="text-lg font-bold uppercase tracking-widest text-neon-pink">
          {t.fighters.moves(name)}
        </h2>
        {fighter.visual.fullBody && (
          <img src={fighter.visual.fullBody} alt={t.fighters.fullBodyAlt(name)} className="max-h-80 self-center rounded-xl object-contain" />
        )}
        <ul className="flex flex-col gap-3">
          {fighter.skills.map((skill) => {
            const special = skill.trigger === 'critical';
            const moveName = localize(skill.name, language);
            const japanese = typeof skill.name === 'string' ? undefined : skill.name.ja;
            return (
              <li key={skill.id} className={`panel rounded-xl p-4 ring-1 ${special ? 'ring-neon-yellow/60' : 'ring-white/10'}`}>
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-lg font-extrabold text-white">{moveName}</span>
                  {special && (
                    <span className="rounded bg-neon-yellow px-1.5 text-xs font-black uppercase text-ink">{t.fighters.specialBadge}</span>
                  )}
                </div>
                {japanese && (
                  <JapaneseText
                    text={stripFurigana(japanese)}
                    furigana={hasFuriganaMarkup(japanese) ? japanese : undefined}
                    className="text-base font-bold text-slate-100"
                  />
                )}
                <p className="mt-1 text-sm text-slate-300">
                  {t.element[skill.element]} · {t.fighters.power(Number(skill.damageMultiplier.toFixed(2)))}
                </p>
                <p className="text-sm text-slate-300">{when(skill)}</p>
                <NeonButton
                  variant="secondary"
                  className="mt-3"
                  disabled={!ready || busy}
                  onClick={() => tryMove(skill)}
                  aria-label={t.fighters.tryMove(moveName)}
                >
                  {t.fighters.try}
                </NeonButton>
              </li>
            );
          })}
        </ul>
        <p className="min-h-5 text-sm text-slate-400" role="status">
          {ready ? '' : t.fighters.stageNeeded}
        </p>
      </section>
    </div>
  );
}
