import type { ParsedImport } from '../../core/import/types';
import type { QuestionSet } from '../../core/schemas/question';

export interface PickedFile {
  name: string;
  bytes: Uint8Array;
}

export type ExportFormat = 'json' | 'csv' | 'xlsx';

export interface ExportedFile {
  name: string;
  type: string;
  data: string | Uint8Array;
}

/** Reading question files into a preview, and writing packs out as files. */
export interface QuestionFiles {
  /** Rejects with an ImportError that says why the file cannot be previewed. */
  read(file: PickedFile): Promise<ParsedImport>;
  export(pack: QuestionSet, format: ExportFormat): Promise<ExportedFile>;
}
