import { z } from 'zod';

const RelativePath = z
  .string()
  .min(1)
  .refine((path) => !path.startsWith('/') && !path.includes('..') && !/^[a-z]+:/i.test(path), {
    message: 'Expected a path relative to the site root',
  });

/** Central list of the content files shipped with the game. */
export const ContentManifestSchema = z.object({
  schemaVersion: z.literal(1),
  /** Bumped whenever bundled content changes. */
  contentVersion: z.string().min(1),
  /** The default battle configuration. */
  config: RelativePath,
  characters: RelativePath,
  questionPacks: z.array(RelativePath).min(1, 'At least one question pack is required'),
});

export type ContentManifest = z.infer<typeof ContentManifestSchema>;
