import { z } from 'zod';
import { t } from '@i18n';
import {
  isBelievableMoment,
  MAX_DATE_GAP_SECONDS,
  MAX_DATE_SHIFT_SECONDS,
  type DateChange,
} from '@contracts/media';

/** The three ways the editor can change dates. One item only ever needs the first. */
export const DATE_MODES = ['set', 'shift', 'spread'] as const;
export type DateMode = (typeof DATE_MODES)[number];

export const SHIFT_UNITS = { minutes: 60, hours: 3600, days: 86_400 } as const;
export type ShiftUnit = keyof typeof SHIFT_UNITS;

export const GAP_UNITS = { seconds: 1, minutes: 60 } as const;
export type GapUnit = keyof typeof GAP_UNITS;

/**
 * Everything the form holds, as the fields themselves hold it. A type and not an interface, so it
 * still fits `useForm`, which takes any plain record of values.
 */
export type DateFormValues = {
  mode: DateMode;
  /** `set` and `spread`: the day, as `YYYY-MM-DD`. */
  date: string;
  /** `set` and `spread`: the time of day, as `HH:MM`. */
  time: string;
  direction: 'later' | 'earlier';
  /** `shift`: how far to move, in `unit`s. */
  amount: string;
  unit: ShiftUnit;
  /** `spread`: how far apart two items end up, in `gapUnit`s. */
  gap: string;
  gapUnit: GapUnit;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const WHOLE_NUMBER = /^\d{1,9}$/;

const moment = (values: DateFormValues): string => values.date + 'T' + values.time + ':00.000Z';

const shiftSeconds = (values: DateFormValues): number =>
  Number(values.amount) * SHIFT_UNITS[values.unit] * (values.direction === 'earlier' ? -1 : 1);

const gapSeconds = (values: DateFormValues): number => Number(values.gap) * GAP_UNITS[values.gapUnit];

/**
 * Checks only the fields the chosen mode uses, so a half-filled field of another mode never blocks
 * the button. Whether the new dates land in a believable range for the items being changed is
 * decided by the server, which is the only side that knows what their dates are now.
 */
function check(values: DateFormValues, ctx: z.RefinementCtx): void {
  const fail = (path: keyof DateFormValues, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });

  if (values.mode === 'set' || values.mode === 'spread') {
    if (!DAY.test(values.date)) return fail('date', t('validation.takenAt.dateRequired'));
    if (!TIME.test(values.time)) return fail('time', t('validation.takenAt.timeRequired'));
    if (!isBelievableMoment(moment(values))) return fail('date', t('validation.takenAt.range'));
  }
  if (values.mode === 'shift') {
    if (!WHOLE_NUMBER.test(values.amount) || Number(values.amount) === 0)
      return fail('amount', t('validation.takenAt.shiftZero'));
    if (Math.abs(shiftSeconds(values)) > MAX_DATE_SHIFT_SECONDS)
      return fail('amount', t('validation.takenAt.shiftRange'));
  }
  if (values.mode === 'spread') {
    if (!WHOLE_NUMBER.test(values.gap) || Number(values.gap) === 0)
      return fail('gap', t('validation.takenAt.gapRange'));
    if (gapSeconds(values) > MAX_DATE_GAP_SECONDS) return fail('gap', t('validation.takenAt.gapRange'));
  }
}

function toChange(values: DateFormValues): DateChange {
  if (values.mode === 'shift') return { mode: 'shift', seconds: shiftSeconds(values) };
  if (values.mode === 'spread')
    return { mode: 'spread', from: moment(values), gapSeconds: gapSeconds(values) };
  return { mode: 'set', at: moment(values) };
}

/** The form's own rules; the request it builds is validated again by `dateChangeSchema` on the server. */
export const dateChangeFormSchema = z
  .object({
    mode: z.enum(DATE_MODES),
    date: z.string(),
    time: z.string(),
    direction: z.enum(['later', 'earlier']),
    amount: z.string(),
    unit: z.enum(Object.keys(SHIFT_UNITS) as [ShiftUnit, ...ShiftUnit[]]),
    gap: z.string(),
    gapUnit: z.enum(Object.keys(GAP_UNITS) as [GapUnit, ...GapUnit[]]),
  })
  .superRefine(check)
  .transform(toChange);

/** Fields the dialog opens with: the item it was started from, and sensible amounts for the rest. */
export function initialDateValues(takenAt: string): DateFormValues {
  // Dates are shown in UTC (see shared/lib/format), so the fields start with what the viewer shows.
  const known = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(takenAt) ? takenAt : new Date().toISOString();
  return {
    mode: 'set',
    date: known.slice(0, 10),
    time: known.slice(11, 16),
    direction: 'later',
    amount: '1',
    unit: 'hours',
    gap: '1',
    gapUnit: 'minutes',
  };
}
