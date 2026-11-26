'use client';

import { useState } from 'react';
import { plural, t } from '@i18n';
import type { EventDto } from '@/entities/event';
import { useSession } from '@/entities/session';
import type { Visibility } from '@/entities/media';
import { useAsyncAction } from '@/shared/lib/use-async-action';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Modal } from '@/shared/ui/Modal';
import { NoticeSlot } from '@/shared/ui/NoticeSlot';
import { Select } from '@/shared/ui/select';
import { approveContributions } from '../api/review-api';

interface ApproveDialogProps {
  ids: readonly string[];
  events: EventDto[];
  open: boolean;
  onClose: () => void;
  onApproved: (count: number) => void;
}

/** Leaves each item in the event its sender suggested. */
const KEEP = 'keep';
/** Takes them out of every event. */
const NONE = 'none';

/**
 * What an admin decides before what a visitor sent in joins the gallery: who may see it and which
 * event it belongs to. Left alone, each item keeps the event its sender suggested and becomes
 * public, which is what nearly every contribution is meant to be.
 */
export function ApproveDialog({ ids, events, open, onClose, onApproved }: ApproveDialogProps) {
  const { privateAccess } = useSession();
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [event, setEvent] = useState<string>(KEEP);
  const { busy, error, run } = useAsyncAction();

  const confirm = async () => {
    let approved = 0;
    const ok = await run(async () => {
      const result = await approveContributions({
        ids: [...ids],
        visibility,
        eventId: event === KEEP ? undefined : event === NONE ? null : event,
      });
      approved = result.approved;
    });
    if (ok) onApproved(approved);
  };

  return (
    <Modal
      open={open}
      title={t('contribute.review.acceptTitle', { count: ids.length })}
      onClose={onClose}
      size='md'
      allowOverflow>
      <p className='text-muted mt-2 text-sm leading-relaxed'>{t('contribute.review.acceptBody')}</p>
      <div className='mt-4 space-y-4'>
        {privateAccess && (
          <Field label={t('contribute.review.audience')} as='group'>
            <Select
              label={t('contribute.review.audience')}
              value={visibility}
              onChange={setVisibility}
              options={[
                { value: 'public' as const, label: t('media.selection.makePublic') },
                { value: 'private' as const, label: t('media.selection.makePrivate') },
              ]}
            />
          </Field>
        )}
        <Field label={t('contribute.review.event')} as='group'>
          <Select
            label={t('contribute.review.event')}
            value={event}
            onChange={setEvent}
            options={[
              { value: KEEP, label: t('contribute.review.keepSuggested') },
              { value: NONE, label: t('contribute.review.noEvent') },
              ...events.map((entry) => ({ value: entry.id, label: entry.title })),
            ]}
          />
        </Field>
      </div>
      <NoticeSlot tone='error' message={error} />
      <div className='mt-6 flex justify-end gap-2'>
        <Button variant='ghost' onClick={onClose} disabled={busy}>
          {t('common.actions.cancel')}
        </Button>
        <Button loading={busy} onClick={() => void confirm()}>
          {plural('media.selection.count', ids.length) + ' · ' + t('contribute.review.accept')}
        </Button>
      </div>
    </Modal>
  );
}
