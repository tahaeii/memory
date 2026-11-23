import { promises as fs } from 'node:fs';
import { t } from '@i18n';
import type { MediaKind, Visibility } from '@contracts/media';
import { canDownloadAlbums, isStaff } from '@server/auth/access';
import type { Viewer } from '@server/auth/viewer';
import { maxArchiveItems } from '@server/config';
import { eventRepository } from '@server/events/event.repository';
import { HttpError } from '@server/lib/errors';
import { slugify } from '@server/lib/ids';
import { Semaphore } from '@server/lib/semaphore';
import { singleton } from '@server/lib/singleton';
import { isVisibleTo } from '@server/media/media.access';
import { mediaRepository } from '@server/media/media.repository';
import type { MediaRecord } from '@server/media/media.types';
import { getSiteSettings } from '@server/settings/settings.service';
import { originalPath, variantPath, videoPath } from '@server/storage/paths';
import { uniqueNames, zipChunks, type ZipEntry } from './zip-writer';

/**
 * Two archives are built at a time at most. Each one reads every file it packs twice (once for its
 * checksum), so without a limit a handful of requests could take the disk for themselves.
 */
const building = singleton('archive-building', () => new Semaphore(2));

export interface ArchiveRequest {
  /** Exactly these items (what an admin has selected). */
  ids?: string[];
  /** Everything in one event, by its slug. */
  eventSlug?: string;
  year?: number;
  kind?: MediaKind;
  visibility?: Visibility;
}

export interface Archive {
  /** What the browser should call the downloaded file. */
  fileName: string;
  entries: ZipEntry[];
  /** How many items ended up in it, and how many bytes they add up to. */
  count: number;
  bytes: number;
}

/**
 * Which file of an item goes into the archive. Staff take the untouched original; everyone else
 * takes the web-sized copy, exactly as the single-item download already works. A video that has
 * not finished converting has no web copy yet, so it is left out for them.
 */
function fileOf(record: MediaRecord, staff: boolean): { path: string; name: string } | null {
  const stem = record.name.replace(/\.[^.]+$/, '');
  if (staff) return { path: originalPath(record.id, record.ext), name: record.name };
  if (record.kind === 'video') {
    return record.video?.status === 'ready' ? { path: videoPath(record.id), name: stem + '.mp4' } : null;
  }
  return { path: variantPath(record.id, 'large'), name: stem + '.webp' };
}

/** "2026-05-09_09-22-38" — in front of the name, so the archive lists itself in order. */
function timePrefix(takenAt: string): string {
  const [day, rest] = takenAt.split('T');
  return day + '_' + (rest ?? '').slice(0, 8).replace(/:/g, '-');
}

/** The items this viewer may put in an archive, newest first, as the gallery would list them. */
async function pick(request: ArchiveRequest, viewer: Viewer): Promise<MediaRecord[]> {
  const event = request.eventSlug ? await eventRepository.getBySlug(request.eventSlug) : null;
  if (request.eventSlug && !event) throw new HttpError(404, t('errors.events.notFound'));
  const wanted = request.ids ? new Set(request.ids) : null;

  return (await mediaRepository.all()).filter(
    (record) =>
      isVisibleTo(record, viewer) &&
      (!wanted || wanted.has(record.id)) &&
      (!event || record.eventId === event.id) &&
      (request.kind === undefined || record.kind === request.kind) &&
      (request.visibility === undefined || record.visibility === request.visibility) &&
      (request.year === undefined || record.takenAt.startsWith(String(request.year))),
  );
}

/** "acme-photos-summer-retreat.zip" */
async function archiveName(request: ArchiveRequest): Promise<string> {
  const event = request.eventSlug ? await eventRepository.getBySlug(request.eventSlug) : null;
  const parts = [
    event ? slugify(event.title) : request.ids ? 'selection' : 'gallery',
    request.year === undefined ? '' : String(request.year),
  ].filter(Boolean);
  return parts.join('-') + '.zip';
}

/**
 * Works out what an archive would contain, or says why it cannot be made. Nothing is read from
 * disk yet: the answer is what the route needs to stream it, or to refuse before it starts.
 */
export async function planArchive(request: ArchiveRequest, viewer: Viewer): Promise<Archive> {
  const { albumDownloads } = await getSiteSettings();
  if (!canDownloadAlbums(viewer, albumDownloads)) throw new HttpError(403, t('errors.archive.notAllowed'));

  const staff = isStaff(viewer);
  const records = await pick(request, viewer);
  const limit = maxArchiveItems();
  if (records.length > limit) throw new HttpError(413, t('errors.archive.tooMany', { limit }));

  // Oldest first, so the archive reads like the event did.
  const ordered = [...records].reverse();
  const chosen: Array<{ record: MediaRecord; file: { path: string; name: string } }> = [];
  for (const record of ordered) {
    const file = fileOf(record, staff);
    if (file) chosen.push({ record, file });
  }
  if (chosen.length === 0) throw new HttpError(404, t('errors.archive.empty'));

  const names = uniqueNames(chosen.map(({ record, file }) => timePrefix(record.takenAt) + '_' + file.name));
  const sizes = await Promise.all(
    chosen.map(({ file }) =>
      fs
        .stat(file.path)
        .then((stat) => stat.size)
        .catch(() => null),
    ),
  );

  const entries: ZipEntry[] = [];
  let bytes = 0;
  chosen.forEach(({ record }, index) => {
    const size = sizes[index];
    if (size === null) return; // the file is gone; the archive is better off without the entry
    entries.push({
      name: names[index],
      path: chosen[index].file.path,
      size,
      modified: new Date(record.takenAt),
    });
    bytes += size;
  });
  if (entries.length === 0) throw new HttpError(404, t('errors.archive.empty'));

  return { fileName: await archiveName(request), entries, count: entries.length, bytes };
}

/**
 * The archive's bytes, held back until one of the two slots is free and holding it until the last
 * byte has been handed over. A client on a slow line therefore keeps its slot, which is the point:
 * it is the reading that has to be rationed, not the request.
 */
export async function* archiveChunks(archive: Archive): AsyncGenerator<Buffer> {
  await building.acquire();
  try {
    yield* zipChunks(archive.entries, (entry, reason) => {
      console.error('[archive] left out ' + entry.name, reason);
    });
  } finally {
    building.release();
  }
}
