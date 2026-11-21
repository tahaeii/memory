'use client';

import { useMemo } from 'react';
import { t } from '@i18n';
import { planDateChange, type DatedItem } from '@contracts/date-change';
import { useForm } from '@/shared/lib/form';
import { formatDateTime } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { DatePicker } from '@/shared/ui/date-picker';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Modal } from '@/shared/ui/Modal';
import { NoticeSlot } from '@/shared/ui/NoticeSlot';
import { Select } from '@/shared/ui/select';
import {
  dateChangeFormSchema,
  DATE_MODES,
  GAP_UNITS,
  initialDateValues,
  SHIFT_UNITS,
  type DateFormValues,
  type GapUnit,
  type ShiftUnit,
} from '../model/date-change-form';
import { updateMedia } from '../api/media-mutations';

interface EditDateDialogProps {
  /** The items to change: the one open in the viewer, or the whole selection. */
  items: readonly DatedItem[];
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const modeOptions = DATE_MODES.map((mode) => ({ value: mode, label: t(`media.date.modes.${mode}`) }));

const unitOptions = (Object.keys(SHIFT_UNITS) as ShiftUnit[]).map((unit) => ({
  value: unit,
  label: t(`media.date.units.${unit}`),
}));

const gapUnitOptions = (Object.keys(GAP_UNITS) as GapUnit[]).map((unit) => ({
  value: unit,
  label: t(`media.date.units.${unit}`),
}));

const directionOptions = [
  { value: 'later' as const, label: t('media.date.later') },
  { value: 'earlier' as const, label: t('media.date.earlier') },
];

/** Oldest first, so the dialog opens on the earliest item and the preview reads in order. */
function oldest(items: readonly DatedItem[]): DatedItem | null {
  return [...items].sort((a, b) => (a.takenAt < b.takenAt ? -1 : 1))[0] ?? null;
}

/**
 * What the chosen change would do, worked out with the same function the server uses, so the line
 * under the fields can never promise something else. Null when it would put an item outside a
 * believable range; the save button then says so before anything is sent.
 */
function useOutcome(items: readonly DatedItem[], values: DateFormValues) {
  return useMemo(() => {
    const parsed = dateChangeFormSchema.safeParse(values);
    if (!parsed.success || items.length === 0) return undefined;
    const dates = planDateChange(items, parsed.data);
    if (!dates) return null;
    const moments = [...dates.values()].sort();
    return { first: moments[0], last: moments[moments.length - 1] };
  }, [items, values]);
}

/** The form lives inside the modal, which mounts it on every opening, so it always starts fresh. */
function EditDateForm({ items, onClose, onSaved }: Omit<EditDateDialogProps, 'open'>) {
  const ids = useMemo(() => items.map((item) => item.id), [items]);
  const form = useForm({
    schema: dateChangeFormSchema,
    initial: initialDateValues(oldest(items)?.takenAt ?? ''),
    onSubmit: async (change) => {
      await updateMedia(ids, { date: change });
      onSaved();
    },
  });
  const { values, errors } = form;
  const many = items.length > 1;
  const outcome = useOutcome(items, values);

  return (
    <form onSubmit={form.submit} noValidate>
      <p className='text-muted mt-2 text-sm leading-relaxed'>
        {many ? t('media.date.hintMany', { count: items.length }) : t('media.date.hint')}
      </p>

      {many && (
        <div className='mt-4'>
          <Field label={t('media.date.mode')} as='group' help={t(`media.date.explain.${values.mode}`)}>
            <Select
              label={t('media.date.mode')}
              value={values.mode}
              onChange={(mode) => form.set('mode', mode)}
              options={modeOptions}
            />
          </Field>
        </div>
      )}

      {values.mode !== 'shift' && (
        <div className='mt-4 grid gap-4 sm:grid-cols-[1fr_9rem]'>
          <Field
            label={values.mode === 'spread' ? t('media.date.startDay') : t('media.date.day')}
            error={errors.date}
            as='group'>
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
      )}

      {values.mode === 'shift' && (
        <div className='mt-4 grid gap-4 sm:grid-cols-[1fr_6rem_1fr]'>
          <Field label={t('media.date.towards')} as='group'>
            <Select
              label={t('media.date.towards')}
              value={values.direction}
              onChange={(direction) => form.set('direction', direction)}
              options={directionOptions}
            />
          </Field>
          <Field label={t('media.date.amount')} error={errors.amount}>
            <Input inputMode='numeric' {...form.field('amount')} />
          </Field>
          <Field label={t('media.date.unit')} as='group'>
            <Select
              label={t('media.date.unit')}
              value={values.unit}
              onChange={(unit) => form.set('unit', unit)}
              options={unitOptions}
            />
          </Field>
        </div>
      )}

      {values.mode === 'spread' && (
        <div className='mt-4 grid gap-4 sm:grid-cols-[6rem_1fr]'>
          <Field label={t('media.date.gap')} error={errors.gap}>
            <Input inputMode='numeric' {...form.field('gap')} />
          </Field>
          <Field label={t('media.date.gapUnit')} as='group'>
            <Select
              label={t('media.date.gapUnit')}
              value={values.gapUnit}
              onChange={(gapUnit) => form.set('gapUnit', gapUnit)}
              options={gapUnitOptions}
            />
          </Field>
        </div>
      )}

      <div className='mt-4 min-h-10'>
        {outcome === null ? (
          <p className='text-danger text-sm'>{t('media.date.outOfRange')}</p>
        ) : (
          outcome && (
            <p className='text-muted bg-subtle rounded-lg px-3 py-2 text-sm tabular-nums'>
              {outcome.first === outcome.last
                ? t('media.date.resultOne', { moment: formatDateTime(outcome.first) })
                : t('media.date.resultRange', {
                    first: formatDateTime(outcome.first),
                    last: formatDateTime(outcome.last),
                  })}
            </p>
          )
        )}
      </div>

      <NoticeSlot tone='error' message={form.error} />

      <div className='mt-6 flex justify-end gap-2'>
        <Button variant='ghost' onClick={onClose} disabled={form.pending}>
          {t('common.actions.cancel')}
        </Button>
        <Button type='submit' loading={form.pending} disabled={outcome === null}>
          {t('media.date.save')}
        </Button>
      </div>
    </form>
  );
}

/**
 * Sets the day and time of one item, or of a whole selection at once: the same moment for all, the
 * same move for each (which keeps their order), or spread one gap apart for files that carried none.
 */
export function EditDateDialog({ items, open, onClose, onSaved }: EditDateDialogProps) {
  return (
    <Modal open={open} title={t('media.date.title')} onClose={onClose} size='md' allowOverflow>
      <EditDateForm items={items} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}
