import { z } from 'zod';
import { t } from '@i18n';
import { isBelievableMoment, MAX_DATE_GAP_SECONDS, MAX_DATE_SHIFT_SECONDS } from '@contracts/media';

const ISO_MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

/** When an item was taken, as an ISO timestamp (the form of `MediaDto.takenAt`). */
export const takenAtSchema = z
  .string()
  .regex(ISO_MOMENT, t('validation.takenAt.invalid'))
  .refine(isBelievableMoment, t('validation.takenAt.range'));

const toTakenAt = (value: { date: string; time: string }): string =>
  value.date + 'T' + value.time + ':00.000Z';

/** What an admin types: a day and a time of day, both as shown in the viewer (there is no time zone). */
export const takenAtInputSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, t('validation.takenAt.dateRequired')),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, t('validation.takenAt.timeRequired')),
  })
  .refine((value) => isBelievableMoment(toTakenAt(value)), {
    message: t('validation.takenAt.range'),
    path: ['date'],
  })
  .transform(toTakenAt);

/**
 * What the date editor asks the server to do with the selected items. `shift` keeps their order and
 * spacing (the fix for a camera set to the wrong clock); `spread` lays undated items out one by one.
 */
export const dateChangeSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('set'), at: takenAtSchema }),
  z.object({
    mode: z.literal('shift'),
    seconds: z
      .number()
      .int()
      .refine((value) => value !== 0, t('validation.takenAt.shiftZero'))
      .refine((value) => Math.abs(value) <= MAX_DATE_SHIFT_SECONDS, t('validation.takenAt.shiftRange')),
  }),
  z.object({
    mode: z.literal('spread'),
    from: takenAtSchema,
    gapSeconds: z
      .number()
      .int()
      .min(1, t('validation.takenAt.gapRange'))
      .max(MAX_DATE_GAP_SECONDS, t('validation.takenAt.gapRange')),
  }),
]);
