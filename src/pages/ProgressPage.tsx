import { useCallback, useState } from 'react';
import { useContent } from '../app/providers/ContentProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { NeonButton, NeonLink } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { needsReview, overallStats } from '../core/progress/progress';
import { localize } from '../core/schemas/localized';
import { useT } from '../localization/useT';
import { useLoaded } from './shared/useLoaded';

/** How many past battles are listed. All of them count towards the totals. */
const HISTORY_LENGTH = 20;

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-ink/60 px-3 py-2.5 ring-1 ring-white/10">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-xl font-black tabular-nums text-white">{value}</dd>
    </div>
  );
}

const OUTCOME_COLOUR = { victory: 'text-neon-yellow', defeat: 'text-rose-400', draw: 'text-neon-cyan' } as const;

/** Totals over every recorded battle, the recent battles, and the way to delete it all. */
export function ProgressPage() {
  const { t, language } = useT();
  const content = useContent();
  const { storage } = usePlayerData();
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    async () => ({
      battles: await storage.progress.listBattles(),
      toReview: (await storage.progress.listQuestionProgress()).filter(needsReview).length,
    }),
    [storage],
  );
  const { state, reload } = useLoaded(load);

  const nameOf = (id: string): string => {
    const character = content.characters.find((candidate) => candidate.id === id);
    return character ? localize(character.name, language) : id;
  };

  const clear = async (): Promise<void> => {
    setConfirming(false);
    try {
      await storage.progress.clear();
      setNotice(t.progress.cleared);
      reload();
    } catch (cause) {
      console.error(cause);
      setNotice(t.progress.clearError);
    }
  };

  return (
    <PageShell title={t.progress.title} backTo="/">
      {state.status === 'loading' && <p role="status">{t.common.loading}</p>}
      {state.status === 'error' && (
        <div role="alert" className="panel flex flex-col items-start gap-3 rounded-xl p-5">
          <p>{t.storage.readError}</p>
          <NeonButton variant="secondary" onClick={reload}>
            {t.error.retry}
          </NeonButton>
        </div>
      )}
      {state.status === 'ready' &&
        (() => {
          const { battles, toReview } = state.data;
          const stats = overallStats(battles);
          return (
            <>
              <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" data-testid="overall-stats">
                <Stat label={t.progress.battles} value={stats.battles} />
                <Stat label={t.progress.victories} value={stats.victories} />
                <Stat label={t.progress.defeats} value={stats.defeats} />
                <Stat label={t.progress.draws} value={stats.draws} />
                <Stat label={t.progress.questions} value={stats.questions} />
                <Stat label={t.progress.accuracy} value={`${Math.round(stats.accuracy * 100)}%`} />
                <Stat label={t.progress.bestCombo} value={stats.bestCombo} />
              </dl>

              {toReview > 0 && (
                <NeonLink to="/review" variant="secondary" className="mt-4 self-start">
                  {t.progress.toReview(toReview)}
                </NeonLink>
              )}

              <h2 className="mb-2 mt-6 text-xl font-bold text-neon-cyan">{t.progress.history}</h2>
              {battles.length === 0 ? (
                <p className="text-slate-300">{t.progress.noBattles}</p>
              ) : (
                <ol className="flex flex-col gap-2" data-testid="battle-history">
                  {battles.slice(0, HISTORY_LENGTH).map((battle) => (
                    <li key={battle.id} className="panel flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg px-4 py-3">
                      <span className={`text-lg font-black ${OUTCOME_COLOUR[battle.outcome]}`}>{t.result[battle.outcome]}</span>
                      <span className="text-slate-100">{t.progress.versus(nameOf(battle.playerId), nameOf(battle.opponentId))}</span>
                      <span className="tabular-nums text-slate-300">{t.progress.correctOf(battle.correct, battle.questions)}</span>
                      <time dateTime={battle.finishedAt} className="text-sm tabular-nums text-slate-400">
                        {new Date(battle.finishedAt).toLocaleString(language)}
                      </time>
                    </li>
                  ))}
                </ol>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3">
                {confirming ? (
                  <>
                    <NeonButton onClick={() => void clear()}>{t.progress.clearConfirm}</NeonButton>
                    <NeonButton variant="secondary" onClick={() => setConfirming(false)}>
                      {t.progress.cancel}
                    </NeonButton>
                  </>
                ) : (
                  <NeonButton variant="secondary" disabled={battles.length === 0 && toReview === 0} onClick={() => setConfirming(true)}>
                    {t.progress.clear}
                  </NeonButton>
                )}
              </div>
            </>
          );
        })()}

      <p role="status" className="mt-3 min-h-6 text-sm text-slate-300">
        {notice}
      </p>
      <p className="mt-4 text-sm text-slate-400">{t.storage.localOnly}</p>
    </PageShell>
  );
}
