import { z } from 'zod';
import { t } from '@i18n';

const FIRST_YEAR = 1990;
const DAY_MS = 86_400_000;
const ISO_MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

/** A moment a photo could really have been taken: a day that exists, not before 1990, not in the future. */
function isBelievable(iso: string): boolean {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return false;
  const date = new Date(time);
  // 31 February would roll over into March: the day must stay the same.
  return (
    date.toISOString().slice(0, 10) === iso.slice(0, 10) &&
    date.getUTCFullYear() >= FIRST_YEAR &&
    time <= Date.now() + DAY_MS
  );
}

/** When an item was taken, as an ISO timestamp (the form of `MediaDto.takenAt`). */
export const takenAtSchema = z
  .string()
  .regex(ISO_MOMENT, t('validation.takenAt.invalid'))
  .refine(isBelievable, t('validation.takenAt.range'));

const toTakenAt = (value: { date: string; time: string }): string =>
  value.date + 'T' + value.time + ':00.000Z';

/** What an admin types: a day and a time of day, both as shown in the viewer (there is no time zone). */
export const takenAtInputSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, t('validation.takenAt.dateRequired')),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, t('validation.takenAt.timeRequired')),
  })
  .refine((value) => isBelievable(toTakenAt(value)), {
    message: t('validation.takenAt.range'),
    path: ['date'],
  })
  .transform(toTakenAt);
