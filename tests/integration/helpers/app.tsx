import { act, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { BattleEnvironmentProvider } from '../../../src/app/providers/BattleEnvironment';
import { ContentProvider } from '../../../src/app/providers/ContentProvider';
import { AppRoutes } from '../../../src/app/router/AppRoutes';
import type { ContentRepository } from '../../../src/application/ports/ContentRepository';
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
}

export function renderApp({ path = '/', repository = bundled, clock = manualClock(), seed = 7 }: RenderOptions = {}) {
  return render(
    <ContentProvider repository={repository}>
      <BattleEnvironmentProvider value={{ ticker: clock.ticker, nextSeed: () => seed }}>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </BattleEnvironmentProvider>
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
  });
}
