import { createWriteStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { t } from '@i18n';
import {
  BACKUP_NAME_PATTERN,
  type BackupFileDto,
  type BackupManifest,
  type BackupRunDto,
} from '@contracts/backup';
import { zipChunks, type ZipEntry } from '@server/archive/zip-writer';
import { appVersion } from '@server/config';
import { HttpError } from '@server/lib/errors';
import { ensureDir } from '@server/lib/fs';
import { Semaphore } from '@server/lib/semaphore';
import { singleton } from '@server/lib/singleton';
import { eventRepository } from '@server/events/event.repository';
import { mediaRepository } from '@server/media/media.repository';
import { userRepository } from '@server/users/user.repository';
import { recordBackupRun } from '@server/settings/settings.service';
import { backupsDir, eventsFile, logoPath, mediaDir, settingsFile, usersFile } from '@server/storage/paths';

/**
 * Writes one backup at a time, whether the schedule or a person asked for it. A second request
 * waits rather than writing a second archive beside the first.
 */
const slot = singleton('backup-slot', () => new Semaphore(1));

/**
 * "memory-backup-2026-12-02-0300.zip", or "…-0300-full.zip" when the photos are inside. The time
 * is in the name, so the folder sorts itself and the list never has to open an archive to say
 * what it is.
 */
function nameFor(at: Date, includeMedia: boolean): string {
  const iso = at.toISOString();
  const stamp = iso.slice(0, 10) + '-' + iso.slice(11, 13) + iso.slice(14, 16);
  return 'memory-backup-' + stamp + (includeMedia ? '-full' : '') + '.zip';
}

/** The moment in a backup's name, read back out of it. */
function describe(name: string): { at: string; includesMedia: boolean } | null {
  const match = /^memory-backup-(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})(-full)?\.zip$/.exec(name);
  if (!match) return null;
  return {
    at: match[1] + 'T' + match[2] + ':' + match[3] + ':00.000Z',
    includesMedia: match[4] !== undefined,
  };
}

/** Refuses anything that is not one of our own file names, so no path can be asked for. */
export function backupFilePath(name: string): string {
  if (!BACKUP_NAME_PATTERN.test(name)) throw new HttpError(404, t('errors.backup.notFound'));
  return path.join(backupsDir(), name);
}

/** Every backup on disk, newest first. */
export async function listBackups(): Promise<BackupFileDto[]> {
  await ensureDir(backupsDir());
  const names = await fs.readdir(backupsDir()).catch(() => []);
  const files = await Promise.all(
    names.map(async (name) => {
      const parsed = describe(name);
      if (!parsed) return null;
      const stat = await fs.stat(path.join(backupsDir(), name)).catch(() => null);
      if (!stat?.isFile()) return null;
      return { name, at: parsed.at, bytes: stat.size, includesMedia: parsed.includesMedia };
    }),
  );
  return files
    .filter((file): file is BackupFileDto => file !== null)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.name < b.name ? 1 : -1));
}

export async function removeBackup(name: string): Promise<boolean> {
  const file = backupFilePath(name);
  const existed = await fs
    .stat(file)
    .then((stat) => stat.isFile())
    .catch(() => false);
  if (!existed) return false;
  await fs.rm(file, { force: true });
  return true;
}

/** Keeps the newest `keep` archives and removes the rest. */
async function prune(keep: number): Promise<void> {
  const files = await listBackups();
  for (const file of files.slice(Math.max(keep, 1))) await removeBackup(file.name);
}

/** One entry of the archive, if the file is there. Missing files are simply left out. */
async function entry(file: string, inArchive: string): Promise<ZipEntry | null> {
  const stat = await fs.stat(file).catch(() => null);
  if (!stat?.isFile()) return null;
  return { name: inArchive, path: file, size: stat.size, modified: new Date(stat.mtimeMs) };
}

/**
 * Everything a backup holds, laid out exactly like the data folder, so restoring one is unpacking
 * it over that folder and nothing else. The catalogue is always there; the photos and videos only
 * when asked for, because they are what makes an archive enormous.
 */
async function collect(includeMedia: boolean): Promise<{ entries: ZipEntry[]; items: number }> {
  const entries: ZipEntry[] = [];
  const add = async (file: string, inArchive: string) => {
    const found = await entry(file, inArchive);
    if (found) entries.push(found);
  };

  await add(usersFile(), 'data/users.json');
  await add(settingsFile(), 'data/settings.json');
  await add(eventsFile(), 'data/events.json');
  await add(logoPath(), 'data/branding/logo.png');

  const records = await mediaRepository.all();
  for (const record of records) {
    const folder = 'data/photos/' + record.id + '/';
    const own = mediaDir(record.id);
    await add(path.join(own, 'meta.json'), folder + 'meta.json');
    if (!includeMedia) continue;
    // The item's own folder, whatever is in it: the original, the three sizes, the video copy.
    for (const name of await fs.readdir(own).catch(() => [])) {
      if (name !== 'meta.json') await add(path.join(own, name), folder + name);
    }
  }
  return { entries, items: records.length };
}

export interface BackupOptions {
  includeMedia: boolean;
  /** How many archives to keep afterwards. */
  keep: number;
}

/**
 * Writes one backup and says how the run went.
 *
 * The archive is written under a temporary name and renamed only once it is complete, so a
 * half-written file is never mistaken for a backup. It is readable by its owner alone, because it
 * holds the password hashes, the friends passcode and the cookie signing secret.
 */
export async function createBackup(options: BackupOptions): Promise<BackupRunDto> {
  return slot.run(async () => {
    const at = new Date();
    const name = nameFor(at, options.includeMedia);
    await ensureDir(backupsDir());
    await fs.chmod(backupsDir(), 0o700).catch(() => undefined);
    const target = path.join(backupsDir(), name);
    const temp = target + '.part';

    try {
      const { entries, items } = await collect(options.includeMedia);
      const manifest: BackupManifest = {
        app: 'memory',
        version: appVersion(),
        createdAt: at.toISOString(),
        includesMedia: options.includeMedia,
        counts: {
          items,
          events: (await eventRepository.all()).length,
          users: (await userRepository.all()).length,
        },
        files: entries.map((file) => ({ path: file.name, bytes: file.size ?? 0 })),
      };
      const described: ZipEntry = {
        name: 'manifest.json',
        data: Buffer.from(JSON.stringify(manifest, null, 2)),
        modified: at,
      };

      await pipeline(
        Readable.from(
          zipChunks([described, ...entries], (left, reason) =>
            console.error('[backup] left out ' + left.name, reason),
          ),
        ),
        createWriteStream(temp, { mode: 0o600 }),
      );
      await fs.rename(temp, target);

      const { size } = await fs.stat(target);
      await prune(options.keep);
      console.info('[backup] Wrote ' + name + ' (' + size + ' bytes, ' + items + ' items).');
      return { at: at.toISOString(), ok: true, name, bytes: size, items, error: null };
    } catch (error) {
      await fs.rm(temp, { force: true });
      console.error('[backup]', error);
      return {
        at: at.toISOString(),
        ok: false,
        name: null,
        bytes: 0,
        items: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });
}

/** Writes a backup and remembers how it went, which is what both the schedule and the API want. */
export async function runBackup(options: BackupOptions): Promise<BackupRunDto> {
  const run = await createBackup(options);
  await recordBackupRun(run);
  return run;
}
