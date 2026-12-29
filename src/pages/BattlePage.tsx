import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAudio, useBattleMusic } from '../app/providers/AudioProvider';
import { useContent } from '../app/providers/ContentProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { useAppStore } from '../application/store/appStore';
import { ARENA_HEADROOM, BattleHud } from '../components/battle/BattleHud';
import { PauseOverlay } from '../components/battle/PauseOverlay';
import { SkillCallout, type Callout } from '../components/battle/SkillCallout';
import { NeonLink } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { QuizPanel } from '../components/quiz/QuizPanel';
import { isPausable } from '../core/battle/stateMachine';
import { selectBattlePacks } from '../core/character/questionPool';
import type { BattleEvent, BattleResult } from '../core/battle/types';
import type { Character } from '../core/schemas/character';
import { localize } from '../core/schemas/localized';
import { BattleStage, type StageStatus } from '../game/BattleStage';
import type { StageHandle } from '../game/StageHandle';
import { useT } from '../localization/useT';
import { useBattle } from './battle/useBattle';
import { usePackLibrary } from './shared/usePackLibrary';

export function BattlePage() {
  const { t } = useT();
  const content = useContent();
  const selection = useAppStore((state) => state.selection);

  const player = content.characters.find((character) => character.id === selection.playerId);
  const opponent = content.characters.find((character) => character.id === selection.opponentId);

  if (!player || !opponent) {
    return (
      <PageShell title={t.battle.title} backTo="/">
        <div className="panel mx-auto mt-8 flex max-w-lg flex-col items-start gap-4 rounded-xl p-6">
          <h2 className="text-xl font-bold text-neon-yellow">{t.battle.noSelectionTitle}</h2>
          <p className="text-slate-300">{t.battle.noSelectionHint}</p>
          <NeonLink to="/select">{t.battle.goSelect}</NeonLink>
        </div>
      </PageShell>
    );
  }

  return <BattleArena player={player} opponent={opponent} />;
}

interface BattleArenaProps {
  player: Character;
  opponent: Character;
}

/** One battle from start to finish. Mounting it again starts a new battle. */
function BattleArena({ player, opponent }: BattleArenaProps) {
  const { t, language } = useT();
  const { config, recordBattle } = usePlayerData();
  const navigate = useNavigate();
  const showFurigana = useAppStore((state) => state.showFurigana);
  const setShowFurigana = useAppStore((state) => state.setShowFurigana);
  const setLastBattle = useAppStore((state) => state.setLastBattle);

  const stageRef = useRef<StageHandle | null>(null);
  // The battle waits for the stage, but a stage that fails must not block play.
  const [stageSettled, setStageSettled] = useState(false);
  const [stageFailed, setStageFailed] = useState(false);
  const onStageStatus = useCallback((status: StageStatus, stage: StageHandle | null) => {
    stageRef.current = stage;
    if (status !== 'loading') setStageSettled(true);
    setStageFailed(status === 'error');
  }, []);

  // Decided once, when the battle starts: the packs that are switched on, plus the player's own.
  const [callout, setCallout] = useState<Callout | null>(null);
  const audio = useAudio();
  useBattleMusic();
  const library = usePackLibrary();
  const [packs] = useState(() => selectBattlePacks(player, library));

  const battle = useBattle({
    player,
    opponent,
    questionPacks: packs.packs,
    extraPackIds: packs.extraPackIds,
    config,
    enabled: stageSettled,
    onEvent: (event: BattleEvent) => {
      stageRef.current?.handleEvent(event);
      if (event.type === 'answerResolved') {
        const { hit } = event.resolution;
        const landsInMs = stageRef.current?.impactDelayMs?.(hit) ?? 0;
        setCallout((last) => ({ hit, id: (last?.id ?? 0) + 1, landsInMs }));
        audio.playHit(hit, landsInMs);
      }
      if (event.type === 'battleEnded' && event.result.reason !== 'cancelled') audio.playResult(event.result.winner);
    },
    onFinished: (result: BattleResult) => {
      setLastBattle({ result, playerId: player.id, opponentId: opponent.id });
      // Not awaited: the results screen must not wait for, or depend on, storage.
      void recordBattle(result, player.id, opponent.id);
      void navigate('/result', { replace: true });
    },
  });
  const { snapshot, pause, resume } = battle;
  const paused = snapshot.state === 'paused';

  // Without a stage there is no animation to wait for, however long the move's film is.
  const { completeAnimation } = battle;
  useEffect(() => {
    if (stageFailed && snapshot.state === 'attackAnimation') completeAnimation();
  }, [stageFailed, snapshot.state, completeAnimation]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.repeat) return;
      if (paused) resume();
      else if (isPausable(snapshot.state)) pause();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, snapshot.state, pause, resume]);

  const quit = (): void => {
    battle.cancel();
    void navigate('/select');
  };

  const playerName = localize(player.name, language);
  const opponentName = localize(opponent.name, language);
  const ending =
    snapshot.result && snapshot.result.reason !== 'cancelled'
      ? snapshot.result.winner === 'left'
        ? t.result.victory
        : snapshot.result.winner === 'right'
          ? t.result.defeat
          : t.result.draw
      : null;

  return (
    <PageShell title={t.battle.title} backTo="/select" wide>
      <div data-testid="battle" data-battle-state={snapshot.state}>
        <p className="sr-only" aria-live="polite">
          {t.battle.state[snapshot.state]}
        </p>

        <BattleHud snapshot={snapshot} playerName={playerName} opponentName={opponentName} onPause={pause} blow={callout}>
          <BattleStage
            left={player.visual}
            right={opponent.visual}
            label={t.battle.stageLabel(playerName, opponentName)}
            loadingText={t.battle.stageLoading}
            errorText={t.battle.stageError}
            className="h-full w-full"
            headroom={ARENA_HEADROOM}
            onStatusChange={onStageStatus}
            onAttackAnimationComplete={battle.completeAnimation}
          />
          <SkillCallout callout={callout} fighters={{ left: player.visual, right: opponent.visual }} />
          {ending && (
            <p
              data-testid="ending"
              className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 text-center text-4xl font-black tracking-wider text-neon-yellow drop-shadow-[0_2px_10px_rgb(0_0_0/0.9)] sm:text-6xl"
            >
              {ending}
            </p>
          )}
        </BattleHud>

        {/* While paused the question is removed from the page, so a pause gives no extra reading time. */}
        {paused ? (
          <PauseOverlay onResume={resume} onQuit={quit} />
        ) : (
          <QuizPanel
            snapshot={snapshot}
            showFurigana={showFurigana}
            showExplanations={config.learning.feedback === 'immediate'}
            onToggleFurigana={setShowFurigana}
            onAnswer={battle.answer}
            onContinue={battle.skipFeedback}
          />
        )}
      </div>
    </PageShell>
  );
}
