import { ImportedGameConfigSchema, type GameConfig } from '../../core/schemas/config';
import { validate, type ValidationResult } from '../../core/schemas/validate';

/** Largest configuration file accepted, in characters. A real one is about 1,000. */
export const MAX_CONFIG_FILE_LENGTH = 100_000;

/** Reads the text of a configuration file. Every problem is reported; nothing is guessed. */
export function parseConfigText(text: string): ValidationResult<GameConfig> {
  if (text.length > MAX_CONFIG_FILE_LENGTH) return { ok: false, problems: ['The file is too large to be a configuration file.'] };

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (cause) {
    return { ok: false, problems: [`Not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`] };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, problems: ['A configuration file must contain a JSON object.'] };
  }
  return validate(ImportedGameConfigSchema, data);
}

/** The text of a configuration file for download. */
export function serializeConfig(config: GameConfig): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}
