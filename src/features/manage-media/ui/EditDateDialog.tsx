'use client';

import { t } from '@i18n';
import { takenAtInputSchema } from '@contracts/schemas/media';
import { useForm } from '@/shared/lib/form';
import { Button } from '@/shared/ui/Button';
import { DatePicker } from '@/shared/ui/date-picker';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Modal } from '@/shared/ui/Modal';
import { NoticeSlot } from '@/shared/ui/NoticeSlot';
import { updateMedia } from '../api/media-mutations';

interface EditDateDialogProps {
  /** The items to change: the one open in the viewer, or the whole selection. */
  ids: string[];
  /** When the first of them was taken: the fields start from it. */
  takenAt: string;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/** The form lives inside the modal, which mounts it on every opening, so it always starts from the item. */
function EditDateForm({ ids, takenAt, onClose, onSaved }: Omit<EditDateDialogProps, 'open'>) {
  const form = useForm({
    schema: takenAtInputSchema,
    // Dates are shown in UTC (see shared/lib/format), so the fields start with what the viewer shows.
    initial: { date: takenAt.slice(0, 10), time: takenAt.slice(11, 16) },
    onSubmit: async (moment) => {
      await updateMedia(ids, { takenAt: moment });
      onSaved();
    },
  });
  const { values, errors } = form;

  return (
    <form onSubmit={form.submit} noValidate>
      <p className='text-muted mt-2 text-sm leading-relaxed'>
        {ids.length > 1 ? t('media.date.hintMany', { count: ids.length }) : t('media.date.hint')}
      </p>
      <div className='mt-4 grid gap-4 sm:grid-cols-[1fr_9rem]'>
        <Field label={t('media.date.day')} error={errors.date} as='group'>
          <DatePicker
            label={t('media.date.dayLabel')}
            value={values.date}
            onChange={(date) => form.set('date', date)}
          />
        </Field>
        <Field label={t('media.date.time')} error={errors.time}>
          <Input type='time' {...form.field('time')} />
        </Field>
      </div>
      <div className='mt-4'>
        <NoticeSlot tone='error' message={form.error} />
      </div>
      <div className='mt-6 flex justify-end gap-2'>
        <Button variant='ghost' onClick={onClose} disabled={form.pending}>
          {t('common.actions.cancel')}
        </Button>
        <Button type='submit' loading={form.pending}>
          {t('media.date.save')}
        </Button>
      </div>
    </form>
  );
}

/** Lets an admin set one day and time for a photo, a video or a whole selection when the files carry none. */
export function EditDateDialog({ ids, takenAt, open, onClose, onSaved }: EditDateDialogProps) {
  return (
    <Modal open={open} title={t('media.date.title')} onClose={onClose} size='md' allowOverflow>
      <EditDateForm ids={ids} takenAt={takenAt} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}
