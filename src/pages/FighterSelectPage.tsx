import { useNavigate } from 'react-router-dom';
import { useContent } from '../app/providers/ContentProvider';
import { useAppStore } from '../application/store/appStore';
import { NeonButton } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { FighterCard } from '../components/menu/FighterCard';
import { questionPoolFor, selectBattlePacks } from '../core/character/questionPool';
import type { Character } from '../core/schemas/character';
import { localize } from '../core/schemas/localized';
import { useT } from '../localization/useT';
import { usePackLibrary } from './shared/usePackLibrary';

export function FighterSelectPage() {
  const { t, language } = useT();
  const navigate = useNavigate();
  const content = useContent();
  const library = usePackLibrary();
  const selection = useAppStore((state) => state.selection);
  const selectPlayer = useAppStore((state) => state.selectPlayer);
  const selectOpponent = useAppStore((state) => state.selectOpponent);

  const players = content.characters.filter((character) => character.roles.includes('player'));
  const opponents = content.characters.filter((character) => character.roles.includes('enemy'));
  const ready =
    players.some((character) => character.id === selection.playerId) &&
    opponents.some((character) => character.id === selection.opponentId);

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

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="pick-player">
          <h2 id="pick-player" className="mb-3 text-lg font-bold uppercase tracking-widest text-neon-pink">
            {t.select.you}
          </h2>
          <div role="radiogroup" aria-labelledby="pick-player" className="grid gap-3">
            {players.map((character) => (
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
        </section>

        <section aria-labelledby="pick-opponent">
          <h2 id="pick-opponent" className="mb-3 text-lg font-bold uppercase tracking-widest text-neon-cyan">
            {t.select.opponent}
          </h2>
          <div role="radiogroup" aria-labelledby="pick-opponent" className="grid gap-3">
            {opponents.map((character) => (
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
