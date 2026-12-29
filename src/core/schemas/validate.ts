import type { z } from 'zod';

export class ValidationError extends Error {
  constructor(
    readonly source: string,
    readonly problems: string[],
  ) {
    super(`${source} is invalid:\n- ${problems.join('\n- ')}`);
    this.name = 'ValidationError';
  }
}

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; problems: string[] };

/** Validates unknown data and reports every problem as "path: message". */
export function validate<S extends z.ZodType>(schema: S, data: unknown): ValidationResult<z.output<S>> {
  const result = schema.safeParse(data);
  if (result.success) return { ok: true, data: result.data };
  return {
    ok: false,
    problems: result.error.issues.map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    }),
  };
}

/** Like `validate`, but throws a ValidationError naming the source file. */
export function parseOrThrow<S extends z.ZodType>(schema: S, data: unknown, source: string): z.output<S> {
  const result = validate(schema, data);
  if (!result.ok) throw new ValidationError(source, result.problems);
  return result.data;
}
