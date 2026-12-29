import { useMemo } from 'react';
import { useContent } from '../app/providers/ContentProvider';
import { useAppStore } from '../application/store/appStore';
import { NeonLink } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { QuestionPreview } from '../components/quiz/QuestionPreview';
import { questionPoolFor } from '../core/character/questionPool';
import { localize } from '../core/schemas/localized';
import { PhaserStage } from '../game/PhaserStage';
import { useT } from '../localization/useT';

export function BattlePage() {
  const { t, language } = useT();
  const content = useContent();
  const selection = useAppStore((state) => state.selection);

  const player = content.characters.find((character) => character.id === selection.playerId);
  const opponent = content.characters.find((character) => character.id === selection.opponentId);
  const questions = useMemo(
    () => (player ? questionPoolFor(player, content.questionPacks) : []),
    [player, content.questionPacks],
  );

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

  const playerName = localize(player.name, language);
  const opponentName = localize(opponent.name, language);

  return (
    <PageShell title={t.battle.title} backTo="/select" wide>
      <div className="mb-3 flex items-center justify-between gap-3 text-lg font-extrabold sm:text-2xl">
        <span className="truncate text-neon-pink" data-testid="player-name">
          {playerName}
        </span>
        <span className="shrink-0 text-sm font-black tracking-widest text-neon-yellow">VS</span>
        <span className="truncate text-right text-neon-cyan" data-testid="opponent-name">
          {opponentName}
        </span>
      </div>

      <PhaserStage
        left={player.visual}
        right={opponent.visual}
        label={t.battle.stageLabel(playerName, opponentName)}
        loadingText={t.battle.stageLoading}
        errorText={t.battle.stageError}
        className="h-[34vh] min-h-52 w-full rounded-xl ring-1 ring-neon-pink/40 sm:h-[44vh]"
      />

      <p className="my-4 rounded-lg bg-neon-violet/15 px-4 py-3 text-sm text-violet-100 ring-1 ring-neon-violet/40">
        {t.battle.previewNote}
      </p>

      <QuestionPreview questions={questions} />
    </PageShell>
  );
}
