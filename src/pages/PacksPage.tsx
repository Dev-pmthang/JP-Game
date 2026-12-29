import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useContent } from '../app/providers/ContentProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { useQuestionFiles } from '../app/providers/QuestionFilesProvider';
import type { ExportFormat } from '../application/ports/QuestionFiles';
import { useAppStore } from '../application/store/appStore';
import { downloadFile } from '../components/common/download';
import { NeonButton, NeonLink } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { isLastUsablePack, selectBattlePacks } from '../core/character/questionPool';
import { localize } from '../core/schemas/localized';
import { isPlayable, type QuestionSet } from '../core/schemas/question';
import { useT } from '../localization/useT';
import { usePackLibrary } from './shared/usePackLibrary';

const EXPORTS: { format: ExportFormat; label: string }[] = [
  { format: 'json', label: 'JSON' },
  { format: 'csv', label: 'CSV' },
  { format: 'xlsx', label: 'XLSX' },
];

const TEMPLATES = [
  ['csv', 'question-pack-template.csv'],
  ['xlsx', 'question-pack-template.xlsx'],
  ['json', 'question-pack-example.json'],
  ['txt', 'sample-questions.txt'],
  ['docx', 'sample-questions.docx'],
  ['pdf', 'sample-questions.pdf'],
] as const;

const SMALL_BUTTON =
  'inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold text-neon-cyan ring-1 ring-neon-cyan/40 hover:bg-neon-cyan/15';

/** Every question pack the player has: which are in use, export, and — for their own — edit and delete. */
export function PacksPage() {
  const { t, language } = useT();
  const { characters } = useContent();
  const { removePack } = usePlayerData();
  const files = useQuestionFiles();
  const library = usePackLibrary();
  const setPackEnabled = useAppStore((state) => state.setPackEnabled);
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const players = characters.filter((character) => character.roles.includes('player'));
  const usingFallback = players.some((character) => selectBattlePacks(character, library).fallback);

  const toggle = (pack: QuestionSet, enabled: boolean): void => {
    if (!enabled && isLastUsablePack(pack.id, library, players)) {
      setProblem(t.packs.lastPack);
      return;
    }
    setProblem(null);
    setPackEnabled(pack.id, enabled);
  };

  const exportPack = async (pack: QuestionSet, format: ExportFormat): Promise<void> => {
    try {
      const file = await files.export(pack, format);
      downloadFile(file.name, file.data, file.type);
      setProblem(null);
    } catch (cause) {
      console.error('The pack could not be exported.', cause);
      setProblem(t.packs.exportFailed);
    }
  };

  const remove = async (pack: QuestionSet): Promise<void> => {
    try {
      await removePack(pack.id);
      // Forget the switch, so a pack imported later under the same ID starts switched on.
      setPackEnabled(pack.id, true);
      setProblem(null);
    } catch (cause) {
      console.error('The pack could not be deleted.', cause);
      setProblem(t.packs.deleteFailed);
    }
    setDeleting(null);
  };

  const card = (pack: QuestionSet, own: boolean) => {
    const name = localize(pack.name, language);
    const ready = pack.questions.filter(isPlayable).length;
    return (
      <li key={pack.id} className="panel rounded-xl p-5" data-pack-id={pack.id}>
        <h3 className="text-xl font-bold text-white">{name}</h3>
        <p className="mt-1 text-sm text-slate-300">
          {t.packs.level(pack.level)} · {t.packs.counts(ready, pack.questions.length - ready)}
        </p>
        {own && <p className="mt-1 break-all text-sm text-slate-400">{t.packs.source(pack.source)}</p>}

        <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-3 text-slate-100">
          <input
            type="checkbox"
            className="h-5 w-5 accent-cyan-400"
            checked={!library.disabledIds.includes(pack.id)}
            onChange={(event) => toggle(pack, event.target.checked)}
          />
          {t.packs.use}
        </label>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-300">{t.packs.exportLabel}</span>
          {EXPORTS.map(({ format, label }) => (
            <button
              key={format}
              type="button"
              className={SMALL_BUTTON}
              aria-label={t.packs.exportAs(label, name)}
              onClick={() => void exportPack(pack, format)}
            >
              {label}
            </button>
          ))}
        </div>

        {own && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link to={`/packs/import?edit=${encodeURIComponent(pack.id)}`} className={SMALL_BUTTON}>
              {t.packs.edit}
            </Link>
            {deleting === pack.id ? (
              <>
                <NeonButton onClick={() => void remove(pack)}>{t.packs.deleteConfirm}</NeonButton>
                <NeonButton variant="secondary" onClick={() => setDeleting(null)}>
                  {t.packs.deleteCancel}
                </NeonButton>
                <span className="text-sm text-slate-400">{t.packs.deleteNote}</span>
              </>
            ) : (
              <button type="button" className={SMALL_BUTTON} onClick={() => setDeleting(pack.id)}>
                {t.packs.delete}
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <PageShell title={t.packs.title} backTo="/">
      <p className="mb-4 text-slate-300">{t.packs.intro}</p>
      <p className="mb-4 rounded-lg bg-neon-violet/15 px-4 py-3 text-sm text-violet-100 ring-1 ring-neon-violet/40">{t.storage.localOnly}</p>

      {usingFallback && (
        <p role="status" className="mb-4 rounded-lg bg-amber-500/15 px-4 py-3 text-sm text-amber-100 ring-1 ring-amber-400/50">
          {t.packs.fallback}
        </p>
      )}
      {problem && (
        <p role="alert" className="mb-4 rounded-lg bg-rose-500/15 px-4 py-3 text-rose-100 ring-1 ring-rose-400/60">
          {problem}
        </p>
      )}

      <NeonLink to="/packs/import" className="mb-6 self-start">
        {t.packs.importLink}
      </NeonLink>

      <section aria-labelledby="own-packs" className="mb-8">
        <h2 id="own-packs" className="mb-3 text-lg font-bold uppercase tracking-widest text-neon-pink">
          {t.packs.importedTitle}
        </h2>
        {library.imported.length === 0 ? (
          <p className="text-slate-400">{t.packs.none}</p>
        ) : (
          <ul className="grid gap-3">{library.imported.map((pack) => card(pack, true))}</ul>
        )}
      </section>

      <section aria-labelledby="bundled-packs" className="mb-8">
        <h2 id="bundled-packs" className="mb-3 text-lg font-bold uppercase tracking-widest text-neon-cyan">
          {t.packs.bundledTitle}
        </h2>
        <ul className="grid gap-3">{library.bundled.map((pack) => card(pack, false))}</ul>
      </section>

      <section aria-labelledby="templates" className="panel rounded-xl p-5">
        <h2 id="templates" className="text-lg font-bold text-neon-cyan">
          {t.packs.templatesTitle}
        </h2>
        <p className="mt-1 text-sm text-slate-300">{t.packs.templatesIntro}</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {TEMPLATES.map(([kind, file]) => (
            <li key={kind}>
              <a href={`${import.meta.env.BASE_URL}templates/${file}`} download={file} className={SMALL_BUTTON}>
                {t.packs.templates[kind]}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
}
