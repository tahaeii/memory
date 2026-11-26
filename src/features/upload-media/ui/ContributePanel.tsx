'use client';

import { useCallback, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { plural, t } from '@i18n';
import { CONTRIBUTION_LIMITS } from '@contracts/media';
import type { EventDto } from '@/entities/event';
import { formatBytes } from '@/shared/lib/format';
import { Field } from '@/shared/ui/Field';
import { Input, Textarea } from '@/shared/ui/Input';
import { Notice } from '@/shared/ui/Notice';
import { Select } from '@/shared/ui/select';
import { sendContribution } from '../api/upload-media';
import { useUploadQueue } from '../model/use-upload-queue';
import { DropZone } from './DropZone';
import { UploadList } from './UploadList';

interface ContributePanelProps {
  /** The events a sender can point at, so staff know where a photo belongs. */
  events: EventDto[];
  /** The largest file the server accepts, in bytes. */
  maxBytes: number;
}

/**
 * The visitors' side of uploading: files go to the admins, not to the gallery. Nothing here shows
 * what was sent afterwards — it is not the sender's to see until an admin has accepted it.
 */
export function ContributePanel({ events, maxBytes }: ContributePanelProps) {
  const [eventId, setEventId] = useState('');
  const [from, setFrom] = useState('');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(0);

  const send = useCallback(
    (file: File, onProgress: (ratio: number) => void) =>
      sendContribution(file, { eventId: eventId || null, from, note }, onProgress),
    [eventId, from, note],
  );
  const queue = useUploadQueue(
    send,
    useCallback((done: number) => setSent((count) => count + done), []),
  );

  return (
    <div className='grid gap-5 lg:grid-cols-[320px_1fr]'>
      <div className='border-line-soft bg-canvas space-y-5 self-start rounded-xl border p-4 sm:p-5'>
        <Field label={t('contribute.event.label')} as='group'>
          <Select
            label={t('contribute.event.label')}
            value={eventId}
            onChange={setEventId}
            options={[
              { value: '', label: t('contribute.event.none') },
              ...events.map((event) => ({ value: event.id, label: event.title })),
            ]}
          />
        </Field>
        <Field
          label={t('contribute.from.label')}
          hint={t('contribute.from.hint')}
          help={t('contribute.from.help')}>
          <Input
            name='from'
            value={from}
            maxLength={CONTRIBUTION_LIMITS.from}
            placeholder={t('contribute.from.placeholder')}
            onChange={(event) => setFrom(event.target.value)}
          />
        </Field>
        <Field label={t('contribute.note.label')} hint={t('contribute.note.hint')}>
          <Textarea
            name='note'
            rows={3}
            value={note}
            maxLength={CONTRIBUTION_LIMITS.note}
            placeholder={t('contribute.note.placeholder')}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <p className='border-line text-muted border-t pt-4 text-xs leading-relaxed text-pretty'>
          {t('contribute.limit', { size: formatBytes(maxBytes) })} {t('contribute.waiting')}
        </p>
      </div>

      <div className='min-w-0 space-y-5'>
        <DropZone onFiles={queue.addFiles} />
        {sent > 0 && (
          <Notice tone='success'>
            <span className='inline-flex items-center gap-2'>
              <CircleCheck className='size-4 shrink-0' aria-hidden />
              {plural('contribute.sent', sent)}
            </span>
          </Notice>
        )}
        {queue.items.length > 0 && <UploadList items={queue.items} onClearFinished={queue.clearFinished} />}
      </div>
    </div>
  );
}
