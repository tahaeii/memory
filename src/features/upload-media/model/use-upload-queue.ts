'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '@i18n';
import type { MediaKind } from '@/entities/media';
import { messageOf } from '@/shared/lib/error-message';
import type { StoredFile } from '../api/upload-media';

export interface UploadItem {
  id: string;
  file: File;
  status: 'queued' | 'uploading' | 'done' | 'error';
  progress: number;
  /** What the server stored, once done. */
  kind?: MediaKind;
  error?: string;
}

/** How one file is sent. Staff upload straight into the library; visitors send in for review. */
export type SendFile = (file: File, onProgress: (ratio: number) => void) => Promise<StoredFile>;

const CONCURRENCY = 3;
/** Browsers often leave `file.type` empty for HEIC and less common video formats, so check the name too. */
const MEDIA_NAME =
  /\.(jpe?g|png|webp|avif|gif|tiff?|heic|heif|mp4|m4v|mov|webm|mkv|avi|wmv|asf|flv|3gp|3g2|mpe?g|ts|mts|m2ts|ogv)$/i;
let sequence = 0;

const isMedia = (file: File): boolean =>
  file.type.startsWith('image/') || file.type.startsWith('video/') || MEDIA_NAME.test(file.name);

/**
 * Uploads several files at once (3 in parallel) and tracks progress for each. How a file is sent
 * is passed in, so the same queue serves the dashboard's uploader and the visitors' page.
 */
export function useUploadQueue(send: SendFile, onFinished: (done: number) => void) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const sendRef = useRef(send);
  const finishedRef = useRef(onFinished);

  useEffect(() => {
    sendRef.current = send;
    finishedRef.current = onFinished;
  });

  const patch = useCallback((id: string, changes: Partial<UploadItem>) => {
    setItems((previous) => previous.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }, []);

  const addFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      const entries = files.map((file): UploadItem => {
        const id = 'upload-' + ++sequence;
        return isMedia(file)
          ? { id, file, status: 'queued', progress: 0 }
          : { id, file, status: 'error', progress: 0, error: t('upload.errors.notMedia') };
      });
      setItems((previous) => [...previous, ...entries]);

      const batch = entries.filter((entry) => entry.status === 'queued');
      if (batch.length === 0) return;
      // Captured now, so changing the form while a batch is in flight cannot change its destination.
      const sendThis = sendRef.current;
      let next = 0;
      let done = 0;
      const worker = async () => {
        while (next < batch.length) {
          const item = batch[next++];
          patch(item.id, { status: 'uploading' });
          try {
            const stored = await sendThis(item.file, (progress) => patch(item.id, { progress }));
            patch(item.id, { status: 'done', progress: 1, kind: stored.kind });
            done += 1;
          } catch (caught) {
            patch(item.id, { status: 'error', error: messageOf(caught, t('upload.errors.failed')) });
          }
        }
      };
      void Promise.all(Array.from({ length: Math.min(CONCURRENCY, batch.length) }, worker)).then(() =>
        finishedRef.current(done),
      );
    },
    [patch],
  );

  const clearFinished = useCallback(() => {
    setItems((previous) =>
      previous.filter((item) => item.status === 'queued' || item.status === 'uploading'),
    );
  }, []);

  return { items, addFiles, clearFinished };
}
