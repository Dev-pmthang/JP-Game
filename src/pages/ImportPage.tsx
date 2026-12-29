import { useMemo, useState, type ChangeEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { useQuestionFiles } from '../app/providers/QuestionFilesProvider';
import { useAppStore } from '../application/store/appStore';
import { NeonButton, NeonLink } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { DraftCard } from '../components/import/DraftCard';
import { draftsFromPack } from '../core/import/jsonPack';
import { emptyDraft, ImportError, SUPPORTED_LEVELS, type DraftQuestion, type ImportNotice } from '../core/import/types';
import {
  buildPack,
  checkPackDetails,
  countChecks,
  readLevel,
  suggestPackId,
  validateDrafts,
  type DraftCheck,
  type QuestionCategory,
} from '../core/import/validate';
import { localize, type LocalizedText } from '../core/schemas/localized';
import { isPlayable, QUESTION_CATEGORIES, type QuestionSet } from '../core/schemas/question';
import { useT } from '../localization/useT';
import { usePackLibrary } from './shared/usePackLibrary';

/** Questions shown at a time in the preview. */
export const PREVIEW_PAGE_SIZE = 20;

const INPUT = 'mt-1 min-h-11 w-full rounded-md bg-ink px-3 py-2 text-white ring-1 ring-white/20 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-rose-400';
const SMALL_BUTTON =
  'inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold text-neon-cyan ring-1 ring-neon-cyan/40 hover:bg-neon-cyan/15 disabled:cursor-not-allowed disabled:text-slate-500 disabled:ring-slate-600 disabled:hover:bg-transparent';

/** Imports a file, or — with `?edit=<pack id>` — reopens one of the player's packs for editing. */
export function ImportPage() {
  const { t } = useT();
  const [params] = useSearchParams();
  const { importedPacks } = usePlayerData();
  const editId = params.get('edit');
  const pack = editId === null ? undefined : importedPacks.find((candidate) => candidate.id === editId);
  // The pack is only the starting point: it must not restart the session when saving replaces it.
  const [initial] = useState(pack);

  if (editId !== null && !initial) {
    return (
      <PageShell title={t.importer.editTitle} backTo="/packs">
        <p role="alert" className="mb-4 text-lg text-amber-100">
          {t.importer.missingPack}
        </p>
        <NeonLink to="/packs" className="self-start">
          {t.importer.toPacks}
        </NeonLink>
      </PageShell>
    );
  }
  return <ImportSession key={editId ?? 'new'} stored={initial} />;
}

interface Source {
  /** Shown to the player and stored with the pack as where it came from. */
  name: string;
  format: string;
  notices: ImportNotice[];
}

interface Details {
  id: string;
  name: LocalizedText;
  level: string;
  defaultCategory: QuestionCategory;
  description?: LocalizedText;
  tags?: string[];
}

type Filter = 'all' | DraftCheck['status'];

function ImportSession({ stored }: { stored: QuestionSet | undefined }) {
  const { t, language } = useT();
  const text = t.importer;
  const files = useQuestionFiles();
  const { savePack } = usePlayerData();
  const library = usePackLibrary();
  const setPackEnabled = useAppStore((state) => state.setPackEnabled);

  const [source, setSource] = useState<Source | null>(() => (stored ? { name: stored.source, format: 'stored', notices: [] } : null));
  const [drafts, setDrafts] = useState<DraftQuestion[]>(() => (stored ? draftsFromPack(stored) : []));
  const [details, setDetails] = useState<Details>(() =>
    stored
      ? { id: stored.id, name: stored.name, level: stored.level, defaultCategory: 'other', description: stored.description, tags: stored.tags }
      : { id: '', name: '', level: 'N5', defaultCategory: 'other' },
  );
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<QuestionSet | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);

  const reservedIds = useMemo(() => new Set(library.bundled.map((pack) => pack.id)), [library.bundled]);
  const replaced = library.imported.find((pack) => pack.id === details.id);

  // IDs used by every pack other than the one being written.
  const otherIds = useMemo(() => {
    const ids = new Map<string, string>();
    for (const pack of [...library.bundled, ...library.imported]) {
      if (pack.id === details.id) continue;
      for (const question of pack.questions) if (!ids.has(question.id)) ids.set(question.id, localize(pack.name, language));
    }
    return ids;
  }, [library, details.id, language]);

  const checks = useMemo(() => validateDrafts(drafts, { packId: details.id, otherIds }), [drafts, details.id, otherIds]);
  const counts = countChecks(checks);
  const detailIssues = checkPackDetails({ ...details, source: source?.name ?? '' }, reservedIds);

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setReading(true);
    setProblem(null);
    try {
      const parsed = await files.read({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
      const givenId = parsed.meta.id;
      setSource({ name: file.name, format: parsed.format, notices: parsed.notices });
      setDrafts(parsed.drafts);
      setDetails({
        id: givenId !== undefined && /^[A-Za-z0-9_-]+$/.test(givenId) && !reservedIds.has(givenId) ? givenId : suggestPackId(file.name, reservedIds),
        name: parsed.meta.name ?? file.name.replace(/\.[^.]+$/, ''),
        level: readLevel(parsed.meta.level ?? '') ?? 'N5',
        defaultCategory: 'other',
        description: parsed.meta.description,
        tags: parsed.meta.tags,
      });
      setEditing(null);
      setFilter('all');
      setPage(0);
    } catch (cause) {
      if (cause instanceof ImportError) setProblem(text.errors[cause.code](cause.values));
      else {
        console.error('The file could not be read.', cause);
        setProblem(text.unexpectedError);
      }
    } finally {
      setReading(false);
      // Lets the same file be chosen again after it has been corrected.
      input.value = '';
    }
  };

  const change = (key: number, patch: Partial<DraftQuestion>): void =>
    setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));
  const remove = (keys: ReadonlySet<number>): void => {
    setDrafts((current) => current.filter((draft) => !keys.has(draft.key)));
    if (editing !== null && keys.has(editing)) setEditing(null);
  };
  const add = (): void => {
    const key = drafts.reduce((highest, draft) => Math.max(highest, draft.key), 0) + 1;
    const added = drafts.filter((draft) => draft.origin.kind === 'added').length + 1;
    setDrafts((current) => [...current, emptyDraft(key, { kind: 'added', index: added })]);
    setEditing(key);
    setFilter('all');
    setPage(Math.floor(drafts.length / PREVIEW_PAGE_SIZE));
  };

  const save = async (): Promise<void> => {
    if (!source) return;
    setSaving(true);
    setProblem(null);
    try {
      const pack = buildPack(
        { ...details, source: source.name, createdAt: replaced?.createdAt ?? stored?.createdAt },
        drafts,
        checks,
        new Date().toISOString(),
      );
      await savePack(pack);
      // A pack the player has just saved is one they want to use.
      setPackEnabled(pack.id, true);
      setSaved(pack);
    } catch (cause) {
      console.error('The pack could not be saved.', cause);
      setProblem(text.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const startOver = (): void => {
    setSource(null);
    setDrafts([]);
    setDetails({ id: '', name: '', level: 'N5', defaultCategory: 'other' });
    setSaved(null);
    setProblem(null);
  };

  const title = stored ? text.editTitle : text.title;

  if (saved) {
    const ready = saved.questions.filter(isPlayable).length;
    const waiting = saved.questions.length - ready;
    return (
      <PageShell title={title} backTo="/packs">
        <section className="panel flex flex-col items-start gap-3 rounded-xl p-6" data-testid="import-done">
          <h2 className="text-2xl font-bold text-emerald-300">{text.doneTitle}</h2>
          <p className="text-lg text-white">{text.doneSummary(localize(saved.name, language), ready, waiting)}</p>
          {waiting > 0 && <p className="text-slate-300">{text.doneWaiting}</p>}
          <div className="mt-2 flex flex-wrap gap-3">
            <NeonLink to="/packs">{text.toPacks}</NeonLink>
            {!stored && (
              <NeonButton variant="secondary" onClick={startOver}>
                {text.another}
              </NeonButton>
            )}
          </div>
        </section>
      </PageShell>
    );
  }

  const filePicker = (
    <label className="cut-corners inline-flex min-h-12 cursor-pointer items-center justify-center self-start bg-neon-pink-deep px-6 py-3 text-base font-bold uppercase tracking-wider text-white shadow-[0_0_24px_rgb(255_45_120/0.55)] focus-within:outline focus-within:outline-2 focus-within:outline-neon-yellow hover:brightness-90">
      {text.choose}
      <input
        type="file"
        accept=".json,.csv,.xlsx,.docx,.pdf,.txt"
        className="sr-only"
        disabled={reading}
        onChange={(event) => void chooseFile(event)}
      />
    </label>
  );

  const alert = problem && (
    <p role="alert" className="rounded-lg bg-rose-500/15 px-4 py-3 text-rose-100 ring-1 ring-rose-400/60">
      {problem}
    </p>
  );

  if (!source) {
    return (
      <PageShell title={title} backTo="/packs">
        <div className="flex flex-col gap-4">
          <p className="text-slate-300">{text.intro}</p>
          {filePicker}
          {reading && <p role="status">{text.reading}</p>}
          {alert}
          <section className="panel rounded-xl p-5">
            <h2 className="text-lg font-bold text-neon-cyan">{text.formatsTitle}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-200">
              {text.formats.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="mt-3 text-amber-100">{text.notSupported}</p>
            <p className="mt-3 text-slate-300">{text.noGuess}</p>
          </section>
        </div>
      </PageShell>
    );
  }

  const visible = drafts.map((draft, index) => ({ draft, check: checks[index] })).filter(
    (entry): entry is { draft: DraftQuestion; check: DraftCheck } => entry.check !== undefined && (filter === 'all' || entry.check.status === filter),
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PREVIEW_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const shown = visible.slice(currentPage * PREVIEW_PAGE_SIZE, (currentPage + 1) * PREVIEW_PAGE_SIZE);
  const invalidKeys = new Set(drafts.filter((_, index) => checks[index]?.status === 'invalid').map((draft) => draft.key));
  const blocked = counts.invalid > 0 ? text.saveBlocked : drafts.length === 0 ? text.nothingToSave : detailIssues.length > 0 ? text.packIssues[detailIssues[0] ?? 'idInvalid'] : '';

  const nameField = (value: LocalizedText) =>
    typeof value === 'string' ? (
      <label className="block">
        <span className="font-semibold text-slate-100">{text.packName}</span>
        <input
          className={INPUT}
          aria-invalid={detailIssues.includes('nameMissing')}
          value={value}
          onChange={(event) => setDetails((current) => ({ ...current, name: event.target.value }))}
        />
      </label>
    ) : (
      Object.keys(value).map((code) => (
        <label key={code} className="block">
          <span className="font-semibold text-slate-100">{text.fields.language(text.packName, code)}</span>
          <input
            className={INPUT}
            aria-invalid={detailIssues.includes('nameMissing')}
            value={value[code] ?? ''}
            onChange={(event) => setDetails((current) => ({ ...current, name: { ...value, [code]: event.target.value } }))}
          />
        </label>
      ))
    );

  return (
    <PageShell title={title} backTo="/packs">
      <div className="flex flex-col gap-5">
        {!stored && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="break-all font-semibold text-white" data-testid="import-file">
              {text.file(source.name, source.format)}
            </p>
            {filePicker}
            {reading && <p role="status">{text.reading}</p>}
          </div>
        )}

        {source.notices.length > 0 && (
          <section className="rounded-lg bg-amber-500/10 px-4 py-3 ring-1 ring-amber-400/40" aria-labelledby="import-notices">
            <h2 id="import-notices" className="font-bold text-amber-100">
              {text.noticesTitle}
            </h2>
            <ul className="mt-1 list-disc pl-5 text-sm text-amber-50">
              {source.notices.map((notice, index) => (
                <li key={index}>{text.notices[notice.code](notice.values ?? {})}</li>
              ))}
            </ul>
          </section>
        )}

        <fieldset className="panel rounded-xl p-5">
          <legend className="px-1 text-lg font-bold text-neon-cyan">{text.detailsTitle}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold text-slate-100">{text.packId}</span>
              <input
                className={INPUT}
                readOnly={stored !== undefined}
                aria-invalid={detailIssues.includes('idInvalid') || detailIssues.includes('idReserved')}
                value={details.id}
                onChange={(event) => setDetails((current) => ({ ...current, id: event.target.value.trim() }))}
              />
              {!stored && <span className="mt-1 block text-sm text-slate-400">{text.packIdHint}</span>}
            </label>
            {nameField(details.name)}
            <label className="block">
              <span className="font-semibold text-slate-100">{text.packLevel}</span>
              <select className={INPUT} value={details.level} onChange={(event) => setDetails((current) => ({ ...current, level: event.target.value }))}>
                {SUPPORTED_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
                {!readLevel(details.level) && <option value={details.level}>{details.level}</option>}
              </select>
              <span className="mt-1 block text-sm text-slate-400">{text.packLevelHint}</span>
            </label>
            <label className="block">
              <span className="font-semibold text-slate-100">{text.defaultCategory}</span>
              <select
                className={INPUT}
                value={details.defaultCategory}
                onChange={(event) => setDetails((current) => ({ ...current, defaultCategory: event.target.value as QuestionCategory }))}
              >
                {QUESTION_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {t.category[category]}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-sm text-slate-400">{text.defaultCategoryHint}</span>
            </label>
          </div>
          {detailIssues.length > 0 && (
            <ul className="mt-3 list-disc pl-5 text-sm text-rose-200" data-testid="pack-issues">
              {detailIssues.map((issue) => (
                <li key={issue}>{text.packIssues[issue]}</li>
              ))}
            </ul>
          )}
          {!stored && replaced && <p className="mt-3 text-sm text-amber-100">{text.replaces(localize(replaced.name, language))}</p>}
        </fieldset>

        <section aria-labelledby="import-questions" className="flex flex-col gap-3">
          <h2 id="import-questions" className="text-lg font-bold text-neon-cyan">
            {text.questionsTitle}
          </h2>
          <p role="status" className="font-semibold text-white" data-testid="import-summary">
            {text.summary(counts.ready, counts.needsReview, counts.invalid)}
          </p>
          <p className="text-sm text-slate-300">{text.noGuess}</p>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-200">
              {text.showOnly}
              <select
                className="min-h-10 rounded-md bg-ink px-3 text-white ring-1 ring-white/20"
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value as Filter);
                  setPage(0);
                }}
              >
                <option value="all">{`${text.filterAll} (${drafts.length})`}</option>
                <option value="invalid">{`${text.status.invalid} (${counts.invalid})`}</option>
                <option value="needsReview">{`${text.status.needsReview} (${counts.needsReview})`}</option>
                <option value="ready">{`${text.status.ready} (${counts.ready})`}</option>
              </select>
            </label>
            {counts.invalid > 0 && (
              <button type="button" className={SMALL_BUTTON} onClick={() => remove(invalidKeys)}>
                {text.removeInvalid(counts.invalid)}
              </button>
            )}
            <button type="button" className={SMALL_BUTTON} onClick={add}>
              {text.add}
            </button>
          </div>

          <ol className="grid gap-3">
            {shown.map(({ draft, check }) => (
              <DraftCard
                key={draft.key}
                draft={draft}
                check={check}
                editing={editing === draft.key}
                onEdit={(open) => setEditing(open ? draft.key : null)}
                onChange={(patch) => change(draft.key, patch)}
                onRemove={() => remove(new Set([draft.key]))}
              />
            ))}
          </ol>

          {pageCount > 1 && (
            <nav className="flex flex-wrap items-center gap-3" aria-label={text.page(currentPage + 1, pageCount)}>
              <button type="button" className={SMALL_BUTTON} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
                {text.previous}
              </button>
              <span className="text-sm tabular-nums text-slate-300">{text.page(currentPage + 1, pageCount)}</span>
              <button type="button" className={SMALL_BUTTON} disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>
                {text.next}
              </button>
            </nav>
          )}
        </section>

        {alert}
        <div className="flex flex-wrap items-center gap-3">
          <NeonButton disabled={blocked !== '' || saving} aria-describedby="save-hint" onClick={() => void save()}>
            {text.save(drafts.length)}
          </NeonButton>
          <NeonLink to="/packs" variant="secondary">
            {text.cancel}
          </NeonLink>
        </div>
        <p id="save-hint" className="min-h-5 text-sm text-amber-100" aria-live="polite">
          {blocked}
        </p>
      </div>
    </PageShell>
  );
}
