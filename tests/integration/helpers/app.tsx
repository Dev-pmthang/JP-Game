import { AudioProvider } from '../../../src/app/providers/AudioProvider';
import { createSilentAudioPlayer, type AudioPlayer } from '../../../src/application/ports/AudioPlayer';
import { act, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { BattleEnvironmentProvider } from '../../../src/app/providers/BattleEnvironment';
import { ContentProvider } from '../../../src/app/providers/ContentProvider';
import { PlayerDataProvider } from '../../../src/app/providers/PlayerDataProvider';
import { AppRoutes } from '../../../src/app/router/AppRoutes';
import type { ContentRepository } from '../../../src/application/ports/ContentRepository';
import { PeerLinkProvider } from '../../../src/app/providers/PeerLinkProvider';
import { QuestionFilesProvider } from '../../../src/app/providers/QuestionFilesProvider';
import type { PeerLink } from '../../../src/application/ports/PeerLink';
import { memoryLink } from '../../helpers/memoryLink';
import type { QuestionFiles } from '../../../src/application/ports/QuestionFiles';
import type { AppStorage } from '../../../src/application/ports/Storage';
import { questionFilesForTests } from '../../helpers/questionFiles';
import { createMemoryStorage } from '../../../src/infrastructure/storage/memoryStorage';
import type { Ticker } from '../../../src/application/services/ticker';
import { useAppStore } from '../../../src/application/store/appStore';
import { GameConfigSchema } from '../../../src/core/schemas/config';
import { QuestionSetSchema, type Question } from '../../../src/core/schemas/question';
import { StaticContentRepository } from '../../../src/infrastructure/repositories/StaticContentRepository';
import type { z } from 'zod';

const publicDir = resolve(import.meta.dirname, '../../../public');
const readPublic = (path: string): unknown => JSON.parse(readFileSync(resolve(publicDir, path), 'utf8')) as unknown;

/** The real repository, reading the bundled files from disk instead of over HTTP. */
export const bundled: ContentRepository = new StaticContentRepository('./', async (url) => ({
  ok: true,
  status: 200,
  json: async () => readPublic(url.replace(/^\.\//, '')),
}));

/** The bundled content with some configuration values replaced. */
export function withConfig(overrides: z.input<typeof GameConfigSchema>): ContentRepository {
  return {
    loadContent: async () => ({ ...(await bundled.loadContent()), config: GameConfigSchema.parse(overrides) }),
  };
}

const pack = QuestionSetSchema.parse(readPublic('question-packs/n5-starter.json'));
export const questionsById = new Map<string, Question>(pack.questions.map((question) => [question.id, question]));

/** A clock the test moves by hand. */
export interface ManualClock {
  ticker: Ticker;
  /** Lets `ms` of battle time pass, in frame-sized steps. */
  advance(ms: number): void;
}

export function manualClock(): ManualClock {
  const listeners = new Set<(elapsedMs: number) => void>();
  return {
    ticker: (onTick) => {
      listeners.add(onTick);
      return () => listeners.delete(onTick);
    },
    advance(ms) {
      act(() => {
        for (let left = ms; left > 0; left -= 50) {
          for (const listener of [...listeners]) listener(Math.min(50, left));
        }
      });
    },
  };
}

export interface RenderOptions {
  path?: string;
  repository?: ContentRepository;
  clock?: ManualClock;
  seed?: number;
  /** The player's storage. Default: empty, and reported as persistent like a normal browser. */
  storage?: AppStorage;
  /** Default: the real readers and writers. */
  questionFiles?: QuestionFiles;
  /** Default: rooms that exist only inside the test. */
  peerLink?: PeerLink;
  /** Default: no sound, and nothing to observe. */
  audio?: AudioPlayer;
}

/** Empty storage that behaves like a working browser database. */
export function workingStorage(): AppStorage {
  return { ...createMemoryStorage(), persistent: true };
}

export function renderApp({
  path = '/',
  repository = bundled,
  clock = manualClock(),
  seed = 7,
  storage = workingStorage(),
  questionFiles = questionFilesForTests(),
  peerLink = memoryLink(),
  audio = createSilentAudioPlayer(),
}: RenderOptions = {}) {
  const openStorage = () => Promise.resolve(storage);
  return render(
    <ContentProvider repository={repository}>
      <PlayerDataProvider openStorage={openStorage}>
        <AudioProvider player={audio}>
        <QuestionFilesProvider value={questionFiles}>
          <BattleEnvironmentProvider value={{ ticker: clock.ticker, nextSeed: () => seed }}>
            <PeerLinkProvider value={peerLink}>
              <MemoryRouter initialEntries={[path]}>
                <AppRoutes />
              </MemoryRouter>
            </PeerLinkProvider>
          </BattleEnvironmentProvider>
        </QuestionFilesProvider>
        </AudioProvider>
      </PlayerDataProvider>
    </ContentProvider>,
  );
}

export function resetApp(): void {
  localStorage.clear();
  useAppStore.setState({
    language: 'vi',
    showFurigana: true,
    selection: { playerId: null, opponentId: null },
    lastBattle: null,
    disabledPackIds: [],
  });
}
