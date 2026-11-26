import { t } from '@i18n';
import { ApiError } from '@/shared/api/http';
import type { MediaDto, Visibility } from '@/entities/media';

export interface UploadOptions {
  visibility: Visibility;
  eventId: string | null;
}

/** What a visitor sends along with a file: which event they think it is from, and who they are. */
export interface ContributeOptions {
  eventId: string | null;
  from: string;
  note: string;
}

/** What the server answers for an accepted file. A visitor only learns that it arrived. */
export interface StoredFile {
  id: string;
  kind: MediaDto['kind'];
}

/**
 * Sends one file as a raw request body (the server streams it straight to disk) and reports
 * progress from 0 to 1. `XMLHttpRequest` and not `fetch`, because only it reports upload progress.
 */
function sendFile(
  url: string,
  file: File,
  onProgress: (ratio: number) => void,
  tooLargeMessage: string,
): Promise<StoredFile> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      let data: { error?: string } | null = null;
      try {
        data = JSON.parse(request.responseText) as { error?: string };
      } catch {
        /* non-JSON error page, e.g. from a proxy */
      }
      if (request.status >= 200 && request.status < 300) resolve(data as unknown as StoredFile);
      else if (request.status === 413 && !data?.error) reject(new ApiError(tooLargeMessage, 413));
      else reject(new ApiError(data?.error ?? t('upload.errors.failed'), request.status));
    };
    request.onerror = () => reject(new ApiError(t('upload.errors.network'), 0));
    request.send(file);
  });
}

/** Staff upload: the file joins the library at once. */
export function uploadMedia(
  file: File,
  options: UploadOptions,
  onProgress: (ratio: number) => void,
): Promise<StoredFile> {
  const params = new URLSearchParams({
    name: file.name,
    visibility: options.visibility,
    takenAt: String(file.lastModified),
  });
  if (options.eventId) params.set('eventId', options.eventId);
  return sendFile('/api/media?' + params, file, onProgress, t('upload.errors.tooLarge'));
}

/** A visitor sends a file in: it waits for an admin and appears nowhere until one accepts it. */
export function sendContribution(
  file: File,
  options: ContributeOptions,
  onProgress: (ratio: number) => void,
): Promise<StoredFile> {
  const params = new URLSearchParams({ name: file.name, takenAt: String(file.lastModified) });
  if (options.eventId) params.set('eventId', options.eventId);
  if (options.from.trim()) params.set('from', options.from.trim());
  if (options.note.trim()) params.set('note', options.note.trim());
  return sendFile('/api/contributions?' + params, file, onProgress, t('upload.errors.tooLarge'));
}
