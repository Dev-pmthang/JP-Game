import { useEffect, useState, type ChangeEvent } from 'react';
import { useAudio } from '../app/providers/AudioProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { parseConfigText, serializeConfig } from '../application/services/configFile';
import { downloadText } from '../components/common/download';
import { NeonButton } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { applyDifficulty } from '../core/config/difficulty';
import { GameConfigSchema, type GameConfig } from '../core/schemas/config';
import { validate, type ValidationResult } from '../core/schemas/validate';
import { useT } from '../localization/useT';
import type { Dictionary } from '../localization';

type FieldKey = keyof Dictionary['settings']['field'];
type Section = 'battle' | 'damage' | 'game';

interface NumberField {
  section: Section;
  key: FieldKey;
  min: number;
  step: number;
}

/** The numeric settings a player can edit, in display order. The schema, not this table, decides what is valid. */
const NUMBER_FIELDS: readonly NumberField[] = [
  { section: 'battle', key: 'duration', min: 0, step: 10 },
  { section: 'battle', key: 'playerHP', min: 1, step: 50 },
  { section: 'battle', key: 'enemyHP', min: 1, step: 50 },
  { section: 'battle', key: 'maxQuestions', min: 0, step: 1 },
  { section: 'battle', key: 'questionTimeout', min: 1, step: 1 },
  { section: 'damage', key: 'baseDamage', min: 0, step: 5 },
  { section: 'damage', key: 'speedBonus', min: 0, step: 5 },
  { section: 'damage', key: 'minDamage', min: 0, step: 5 },
  { section: 'damage', key: 'maxDamage', min: 1, step: 5 },
  { section: 'damage', key: 'wrongAnswerPenalty', min: 0, step: 5 },
  { section: 'damage', key: 'timeoutPenalty', min: 0, step: 5 },
  { section: 'damage', key: 'specialEvery', min: 0, step: 1 },
  { section: 'damage', key: 'ultimateEvery', min: 0, step: 1 },
  { section: 'damage', key: 'criticalChance', min: 0, step: 0.01 },
  { section: 'damage', key: 'criticalMultiplier', min: 1, step: 0.1 },
  { section: 'damage', key: 'comboStep', min: 0, step: 0.05 },
  { section: 'damage', key: 'comboMaxMultiplier', min: 1, step: 0.1 },
  { section: 'game', key: 'battleSpeed', min: 0.5, step: 0.1 },
];

/** What is being edited. Numbers stay as typed text until saving, so a half-typed value is not lost. */
interface Draft {
  difficulty: GameConfig['difficulty'];
  numbers: Record<FieldKey, string>;
  shuffleAnswers: boolean;
  feedback: GameConfig['learning']['feedback'];
  sound: SoundDraft;
}

/** Loudness is edited in whole percent. */
interface SoundDraft {
  music: boolean;
  musicVolume: number;
  soundEffects: boolean;
  effectsVolume: number;
}

const soundOf = (config: GameConfig): SoundDraft => ({
  music: config.game.music,
  musicVolume: Math.round(config.game.musicVolume * 100),
  soundEffects: config.game.soundEffects,
  effectsVolume: Math.round(config.game.effectsVolume * 100),
});

const sectionOf = (config: GameConfig, section: Section): Record<string, unknown> => config[section];

function toDraft(config: GameConfig): Draft {
  const numbers = Object.fromEntries(
    NUMBER_FIELDS.map((field) => [field.key, String(sectionOf(config, field.section)[field.key])]),
  ) as Record<FieldKey, string>;
  return { difficulty: config.difficulty, numbers, shuffleAnswers: config.battle.shuffleAnswers, feedback: config.learning.feedback, sound: soundOf(config) };
}

/** The configuration the draft describes, checked by the same schema as a configuration file. */
function fromDraft(draft: Draft, base: GameConfig): ValidationResult<GameConfig> {
  // Start from the configuration in use, so settings this screen does not show are kept.
  const candidate = structuredClone(base);
  candidate.difficulty = draft.difficulty;
  candidate.battle.shuffleAnswers = draft.shuffleAnswers;
  candidate.learning.feedback = draft.feedback;
  candidate.game.music = draft.sound.music;
  candidate.game.musicVolume = draft.sound.musicVolume / 100;
  candidate.game.soundEffects = draft.sound.soundEffects;
  candidate.game.effectsVolume = draft.sound.effectsVolume / 100;
  for (const field of NUMBER_FIELDS) {
    const text = draft.numbers[field.key].trim();
    sectionOf(candidate, field.section)[field.key] = text === '' ? Number.NaN : Number(text);
  }
  return validate(GameConfigSchema, candidate);
}

type Message = { kind: 'done'; text: string } | { kind: 'problems'; title: string; problems: string[] };

export function SettingsPage() {
  const { t } = useT();
  const { config, defaults, hasOwnConfig, saveConfig, resetConfig } = usePlayerData();
  const [draft, setDraft] = useState<Draft>(() => toDraft(config));
  const [message, setMessage] = useState<Message | null>(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(config));
  const audio = useAudio();

  // What is being set is what is heard, before it is saved. Leaving the page goes back to the saved loudness.
  const { sound } = draft;
  useEffect(() => {
    audio.audition({ music: sound.music ? sound.musicVolume / 100 : 0, effects: sound.soundEffects ? sound.effectsVolume / 100 : 0 });
  }, [audio, sound.music, sound.musicVolume, sound.soundEffects, sound.effectsVolume]);
  useEffect(() => () => audio.audition(null), [audio]);

  const setSound = (change: Partial<SoundDraft>): void => {
    // Sound has nothing to do with difficulty, so the preset stays as it is.
    setDraft((current) => ({ ...current, sound: { ...current.sound, ...change } }));
    setMessage(null);
  };
  const sections: Section[] = ['battle', 'damage', 'game'];

  const setNumber = (key: FieldKey, value: string): void => {
    // Any hand-edited value means the result is no longer one of the presets.
    setDraft((current) => ({ ...current, difficulty: 'custom', numbers: { ...current.numbers, [key]: value } }));
    setMessage(null);
  };

  const chooseDifficulty = (difficulty: GameConfig['difficulty']): void => {
    setDraft((current) => (difficulty === 'custom' ? { ...current, difficulty } : { ...toDraft(applyDifficulty(defaults, difficulty)), shuffleAnswers: current.shuffleAnswers, feedback: current.feedback, sound: current.sound }));
    setMessage(null);
  };

  const store = async (next: GameConfig, done: string): Promise<void> => {
    try {
      await saveConfig(next);
      setDraft(toDraft(next));
      setMessage({ kind: 'done', text: done });
    } catch (cause) {
      console.error(cause);
      setMessage({ kind: 'problems', title: t.settings.saveError, problems: [] });
    }
  };

  const save = (): void => {
    const result = fromDraft(draft, config);
    if (result.ok) void store(result.data, t.settings.saved);
    else setMessage({ kind: 'problems', title: t.settings.invalidTitle, problems: result.problems });
  };

  const reset = async (): Promise<void> => {
    try {
      await resetConfig();
      setDraft(toDraft(defaults));
      setMessage({ kind: 'done', text: t.settings.resetDone });
    } catch (cause) {
      console.error(cause);
      setMessage({ kind: 'problems', title: t.settings.saveError, problems: [] });
    }
  };

  const exportFile = (): void => {
    const result = fromDraft(draft, config);
    if (result.ok) downloadText('japanese-quiz-battle-settings.json', serializeConfig(result.data));
    else setMessage({ kind: 'problems', title: t.settings.invalidTitle, problems: result.problems });
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const result = parseConfigText(await file.text());
    // Allow choosing the same file again after fixing it.
    input.value = '';
    if (result.ok) await store(result.data, t.settings.imported);
    else setMessage({ kind: 'problems', title: t.settings.importInvalidTitle, problems: result.problems });
  };

  return (
    <PageShell title={t.settings.title} backTo="/">
      <p className="mb-4 rounded-lg bg-neon-violet/15 px-4 py-3 text-sm text-violet-100 ring-1 ring-neon-violet/40">{t.storage.localOnly}</p>

      <form
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <section className="panel rounded-xl p-5">
          <label className="block max-w-xs">
            <span className="block text-lg font-bold text-neon-cyan">{t.settings.difficulty}</span>
            <select
              value={draft.difficulty}
              onChange={(event) => chooseDifficulty(event.target.value as GameConfig['difficulty'])}
              className="mt-2 min-h-11 w-full rounded-md bg-ink px-3 text-white ring-1 ring-white/20"
            >
              {(['easy', 'normal', 'hard', 'custom'] as const).map((option) => (
                <option key={option} value={option}>
                  {t.settings.difficultyOption[option]}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 text-sm text-slate-400">{t.settings.difficultyHint}</p>
        </section>

        {sections.map((section) => (
          <fieldset key={section} className="panel rounded-xl p-5">
            <legend className="px-1 text-lg font-bold text-neon-cyan">{t.settings.section[section]}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {NUMBER_FIELDS.filter((field) => field.section === section).map((field) => {
                const text = t.settings.field[field.key];
                return (
                  <label key={field.key} className="block">
                    <span className="block font-semibold text-slate-100">{text.label}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      name={field.key}
                      min={field.min}
                      step={field.step}
                      value={draft.numbers[field.key]}
                      onChange={(event) => setNumber(field.key, event.target.value)}
                      className="mt-1 min-h-11 w-full rounded-md bg-ink px-3 tabular-nums text-white ring-1 ring-white/20"
                    />
                    <span className="mt-1 block text-sm text-slate-400">{text.hint}</span>
                  </label>
                );
              })}
            </div>
            {section === 'battle' && (
              <label className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-3 text-slate-100">
                <input
                  type="checkbox"
                  checked={draft.shuffleAnswers}
                  onChange={(event) => {
                    setDraft((current) => ({ ...current, shuffleAnswers: event.target.checked }));
                    setMessage(null);
                  }}
                  className="h-5 w-5 accent-cyan-400"
                />
                {t.settings.shuffleAnswers}
              </label>
            )}
          </fieldset>
        ))}

        <section className="panel rounded-xl p-5">
          <label className="block max-w-sm">
            <span className="block text-lg font-bold text-neon-cyan">{t.settings.feedback}</span>
            <select
              value={draft.feedback}
              onChange={(event) => {
                setDraft((current) => ({ ...current, feedback: event.target.value as Draft['feedback'] }));
                setMessage(null);
              }}
              className="mt-2 min-h-11 w-full rounded-md bg-ink px-3 text-white ring-1 ring-white/20"
            >
              {(['immediate', 'afterBattle', 'none'] as const).map((option) => (
                <option key={option} value={option}>
                  {t.settings.feedbackOption[option]}
                </option>
              ))}
            </select>
          </label>
        </section>

        <fieldset className="panel rounded-xl p-5">
          <legend className="px-1 text-lg font-bold text-neon-cyan">{t.settings.sound.title}</legend>
          <p className="mb-4 text-sm text-slate-400">{t.settings.sound.hint}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {(
              [
                ['music', 'musicVolume', t.settings.sound.music, t.settings.sound.musicVolume],
                ['soundEffects', 'effectsVolume', t.settings.sound.effects, t.settings.sound.effectsVolume],
              ] as const
            ).map(([toggle, volume, toggleLabel, volumeLabel]) => (
              <div key={toggle} className="flex flex-col gap-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 font-semibold text-slate-100">
                  <input
                    type="checkbox"
                    name={toggle}
                    checked={draft.sound[toggle]}
                    onChange={(event) => setSound({ [toggle]: event.target.checked })}
                    className="h-5 w-5 accent-cyan-400"
                  />
                  {toggleLabel}
                </label>
                <label className="block">
                  <span className="flex justify-between text-sm text-slate-200">
                    <span>{volumeLabel}</span>
                    <span className="tabular-nums" aria-hidden="true">
                      {draft.sound[volume]}%
                    </span>
                  </span>
                  <input
                    type="range"
                    name={volume}
                    min={0}
                    max={100}
                    step={5}
                    value={draft.sound[volume]}
                    disabled={!draft.sound[toggle]}
                    aria-valuetext={`${draft.sound[volume]}%`}
                    onChange={(event) => setSound({ [volume]: Number(event.target.value) })}
                    className="mt-1 h-11 w-full accent-cyan-400 disabled:opacity-40"
                  />
                </label>
              </div>
            ))}
          </div>
          <NeonButton
            type="button"
            variant="secondary"
            className="mt-3"
            disabled={!draft.sound.soundEffects || draft.sound.effectsVolume === 0}
            onClick={() => {
              audio.play('correct');
              audio.play('skillHit');
            }}
          >
            {t.settings.sound.test}
          </NeonButton>
        </fieldset>

        {message?.kind === 'problems' && (
          <div role="alert" className="rounded-lg bg-rose-500/15 px-4 py-3 text-rose-100 ring-1 ring-rose-400/60">
            <p className="font-semibold">{message.title}</p>
            {message.problems.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-sm">
                {message.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <p role="status" className="min-h-6 text-sm text-slate-300" data-testid="settings-status">
          {message?.kind === 'done' ? message.text : dirty ? t.settings.unsaved : hasOwnConfig ? t.settings.usingOwn : t.settings.usingDefaults}
        </p>

        <div className="flex flex-wrap gap-3">
          <NeonButton type="submit">{t.settings.save}</NeonButton>
          <NeonButton variant="secondary" onClick={() => void reset()}>
            {t.settings.reset}
          </NeonButton>
          <NeonButton variant="secondary" onClick={exportFile}>
            {t.settings.export}
          </NeonButton>
          <label className="cut-corners inline-flex min-h-12 cursor-pointer items-center justify-center bg-panel-2 px-6 py-3 text-base font-bold uppercase tracking-wider text-neon-cyan ring-1 ring-inset ring-neon-cyan/50 focus-within:outline focus-within:outline-2 focus-within:outline-neon-yellow hover:bg-neon-cyan/15">
            {t.settings.import}
            <input type="file" accept=".json,application/json" className="sr-only" onChange={(event) => void importFile(event)} />
          </label>
        </div>
      </form>
    </PageShell>
  );
}
