/**
 * Backups of the archive, which the owner switches on in Dashboard › Backups.
 *
 * Every backup is one ZIP file holding the catalogue — accounts, settings, events and one small
 * record per photo and video — and, if asked for, the photos and videos themselves. It is laid out
 * like the data folder, so restoring it is unpacking it over that folder.
 */

/** A backup that exists on disk. */
export interface BackupFileDto {
  /** File name, which is also how it is asked for: memory-backup-2026-12-02-0300.zip. */
  name: string;
  /** When it was written. */
  at: string;
  bytes: number;
  /** Whether the photos and videos are inside, or only the catalogue. */
  includesMedia: boolean;
}

/** How the last run went, so the dashboard can say so without reading the folder. */
export interface BackupRunDto {
  at: string;
  ok: boolean;
  /** The file it wrote, when it worked. */
  name: string | null;
  bytes: number;
  /** How many photos and videos it recorded. */
  items: number;
  /** What went wrong, when it did not work. */
  error: string | null;
}

export type BackupSettingsDto = {
  /** Nothing is written until the owner switches this on. */
  enabled: boolean;
  /** Hours between runs. */
  everyHours: number;
  /** How many of the newest backups to keep. Older ones are removed after each run. */
  keep: number;
  /** Pack the photos and videos too. Off by default: an archive keeps the catalogue small. */
  includeMedia: boolean;
};

export interface BackupStateDto {
  settings: BackupSettingsDto;
  files: BackupFileDto[];
  lastRun: BackupRunDto | null;
  /** When the next run is due, while it is switched on. */
  nextRunAt: string | null;
  /** Where the files are written, so the owner can copy them off the machine. */
  folder: string;
}

export const DEFAULT_BACKUP_SETTINGS: BackupSettingsDto = {
  enabled: false,
  everyHours: 24,
  keep: 7,
  includeMedia: false,
};

/** What the dashboard offers. Anything in between is accepted by the API all the same. */
export const BACKUP_INTERVALS = [6, 12, 24, 72, 168] as const;
export const BACKUP_LIMITS = { everyHours: { min: 1, max: 720 }, keep: { min: 1, max: 60 } } as const;

/** The only shape a backup file name may have, which is also what makes it safe to look up. */
export const BACKUP_NAME_PATTERN = /^memory-backup-\d{4}-\d{2}-\d{2}-\d{4}(-full)?\.zip$/;

/** What sits at the top of every archive, so a person can see what they have before restoring it. */
export interface BackupManifest {
  app: 'memory';
  /** The version of the application that wrote it. */
  version: string;
  createdAt: string;
  includesMedia: boolean;
  counts: { items: number; events: number; users: number };
  /** Every file in the archive with its size, so a short or half-written archive is obvious. */
  files: Array<{ path: string; bytes: number }>;
}
