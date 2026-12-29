import { useNavigate } from 'react-router-dom';
import { useAudio } from '../app/providers/AudioProvider';
import { useContent } from '../app/providers/ContentProvider';
import { useAppStore } from '../application/store/appStore';
import { NeonButton } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { FighterCard } from '../components/menu/FighterCard';
import { groupFighters } from '../core/character/groups';
import { questionPoolFor, selectBattlePacks } from '../core/character/questionPool';
import type { Character } from '../core/schemas/character';
import { localize } from '../core/schemas/localized';
import { BattleStage } from '../game/BattleStage';
import { useT } from '../localization/useT';
import { usePackLibrary } from './shared/usePackLibrary';

export function FighterSelectPage() {
  const { t, language } = useT();
  const navigate = useNavigate();
  const content = useContent();
  const library = usePackLibrary();
  const selection = useAppStore((state) => state.selection);
  const audio = useAudio();
  const choosePlayer = useAppStore((state) => state.selectPlayer);
  const chooseOpponent = useAppStore((state) => state.selectOpponent);
  const selectPlayer = (id: string): void => {
    audio.play('select');
    choosePlayer(id);
  };
  const selectOpponent = (id: string): void => {
    audio.play('select');
    chooseOpponent(id);
  };

  const players = content.characters.filter((character) => character.roles.includes('player'));
  const opponents = content.characters.filter((character) => character.roles.includes('enemy'));
  const chosenPlayer = players.find((character) => character.id === selection.playerId);
  const chosenOpponent = opponents.find((character) => character.id === selection.opponentId);
  const ready = chosenPlayer !== undefined && chosenOpponent !== undefined;

  // The packs a battle with this fighter would really use, as chosen on the question packs page.
  const packSummary = (character: Character): string => {
    const { packs, extraPackIds } = selectBattlePacks(character, library);
    const names = packs
      .filter((pack) => character.questionSetIds.includes(pack.id) || extraPackIds.includes(pack.id))
      .map((pack) => localize(pack.name, language));
    const count = questionPoolFor(character, packs, extraPackIds).length;
    return `${names.join(', ')} (${t.select.questionCount(count)})`;
  };

  return (
    <PageShell title={t.select.title} backTo="/">
      <p className="mb-1 text-slate-300">{t.select.subtitle}</p>
      <p className="mb-6 text-sm font-semibold text-neon-violet">{t.select.mode}</p>

      <MatchPreview
        player={chosenPlayer ?? players[0]}
        opponent={chosenOpponent ?? opponents.find((character) => character.id !== (chosenPlayer ?? players[0])?.id) ?? opponents[0]}
        playerChosen={chosenPlayer !== undefined}
        opponentChosen={chosenOpponent !== undefined}
      />

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="pick-player">
          <h2 id="pick-player" className="mb-3 text-lg font-bold uppercase tracking-widest text-neon-pink">
            {t.select.you}
          </h2>
          <div role="radiogroup" aria-labelledby="pick-player" className="grid gap-5">
            {groupFighters(players).map((group, index) => (
              <div key={index} className="grid gap-3">
                {group.name && <p className="text-sm font-bold uppercase tracking-widest text-neon-violet">{localize(group.name, language)}</p>}
                {group.fighters.map((character) => (
                  <FighterCard
                    key={character.id}
                    character={character}
                    accent="pink"
                    selected={selection.playerId === character.id}
                    onSelect={() => selectPlayer(character.id)}
                    packSummary={packSummary(character)}
                  />
                ))}
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="pick-opponent">
          <h2 id="pick-opponent" className="mb-3 text-lg font-bold uppercase tracking-widest text-neon-cyan">
            {t.select.opponent}
          </h2>
          <div role="radiogroup" aria-labelledby="pick-opponent" className="grid gap-5">
            {groupFighters(opponents).map((group, index) => (
              <div key={index} className="grid gap-3">
                {group.name && <p className="text-sm font-bold uppercase tracking-widest text-neon-violet">{localize(group.name, language)}</p>}
                {group.fighters.map((character) => (
                  <FighterCard
                    key={character.id}
                    character={character}
                    accent="cyan"
                    compact
                    selected={selection.opponentId === character.id}
                    onSelect={() => selectOpponent(character.id)}
                    packSummary={packSummary(character)}
                  />
                ))}
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-8 flex flex-col items-center gap-3">
        <NeonButton disabled={!ready} onClick={() => navigate('/battle')} aria-describedby="start-hint" className="w-full max-w-xs">
          {t.select.start}
        </NeonButton>
        <p id="start-hint" className="min-h-5 text-sm text-slate-400" aria-live="polite">
          {ready ? '' : t.select.needBoth}
        </p>
      </div>
    </PageShell>
  );
}

interface MatchPreviewProps {
  player: Character | undefined;
  opponent: Character | undefined;
  playerChosen: boolean;
  opponentChosen: boolean;
}

/**
 * The two fighters standing on the arena as they will in the battle. A side
 * that has not been chosen yet shows the fighter it would get and says so.
 */
function MatchPreview({ player, opponent, playerChosen, opponentChosen }: MatchPreviewProps) {
  const { t, language } = useT();
  if (!player || !opponent) return null;
  const playerName = localize(player.name, language);
  const opponentName = localize(opponent.name, language);

  const plate = (name: string, role: string, chosen: boolean, side: 'left' | 'right') => (
    <div
      data-testid={`preview-${side}`}
      data-chosen={chosen}
      className={`pointer-events-none absolute bottom-2 z-10 rounded-lg bg-[#29162d]/90 px-3 py-1.5 ring-1 sm:bottom-3 ${
        side === 'left' ? 'left-2 ring-pink-300/50 sm:left-3' : 'right-2 text-right ring-violet-300/50 sm:right-3'
      }`}
    >
      <p className={`text-xs font-bold uppercase tracking-widest ${side === 'left' ? 'text-pink-200' : 'text-violet-200'}`}>{role}</p>
      <p className="text-base font-extrabold text-white sm:text-xl">{name}</p>
      {!chosen && <p className="text-xs font-semibold text-neon-yellow">{t.select.notChosen}</p>}
    </div>
  );

  return (
    <div className="select-preview relative mx-auto mb-8 w-full overflow-hidden rounded-2xl bg-[#2a143c] shadow-[0_10px_40px_rgb(0_0_0/0.5)] ring-2 ring-pink-200/40">
      <BattleStage
        left={player.visual}
        right={opponent.visual}
        label={t.select.previewLabel(playerName, opponentName)}
        loadingText={t.battle.stageLoading}
        errorText={t.battle.stageError}
        className="h-full w-full"
      />
      {plate(playerName, t.select.you, playerChosen, 'left')}
      {plate(opponentName, t.select.opponent, opponentChosen, 'right')}
    </div>
  );
}
