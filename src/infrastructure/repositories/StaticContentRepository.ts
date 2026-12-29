import type { ContentRepository, GameContent } from '../../application/ports/ContentRepository';
import { checkContent } from '../../application/services/checkContent';
import { CharacterListSchema } from '../../core/schemas/character';
import { GameConfigSchema } from '../../core/schemas/config';
import { ContentManifestSchema } from '../../core/schemas/manifest';
import { QuestionSetSchema } from '../../core/schemas/question';
import { parseOrThrow, ValidationError } from '../../core/schemas/validate';

export type FetchLike = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export class ContentLoadError extends Error {
  constructor(
    readonly file: string,
    detail: string,
  ) {
    super(`Could not load ${file}: ${detail}`);
    this.name = 'ContentLoadError';
  }
}

/** Reads the content bundled with the site as static JSON and validates every file. */
export class StaticContentRepository implements ContentRepository {
  constructor(
    /** Folder the manifest paths are relative to, ending in "/". */
    private readonly baseUrl: string,
    private readonly fetchJson: FetchLike = (url) => fetch(url),
    private readonly manifestPath = 'data/manifest.json',
  ) {}

  async loadContent(): Promise<GameContent> {
    const manifest = parseOrThrow(ContentManifestSchema, await this.read(this.manifestPath), this.manifestPath);

    const [config, characters, questionPacks] = await Promise.all([
      this.read(manifest.config).then((data) => parseOrThrow(GameConfigSchema, data, manifest.config)),
      this.read(manifest.characters).then((data) => parseOrThrow(CharacterListSchema, data, manifest.characters)),
      Promise.all(
        manifest.questionPacks.map(async (path) => parseOrThrow(QuestionSetSchema, await this.read(path), path)),
      ),
    ]);

    const content: GameContent = { contentVersion: manifest.contentVersion, config, characters, questionPacks };
    const problems = checkContent(content);
    if (problems.length > 0) throw new ValidationError('Bundled content', problems);
    return content;
  }

  private async read(path: string): Promise<unknown> {
    let response: Awaited<ReturnType<FetchLike>>;
    try {
      response = await this.fetchJson(this.baseUrl + path);
    } catch (cause) {
      throw new ContentLoadError(path, cause instanceof Error ? cause.message : 'network error');
    }
    if (!response.ok) throw new ContentLoadError(path, `HTTP ${response.status}`);
    try {
      return await response.json();
    } catch {
      throw new ContentLoadError(path, 'the file is not valid JSON');
    }
  }
}
